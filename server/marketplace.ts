import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import type { IncomingMessage } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import type { Express, Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import {
  buildMegaStoreEmailHtml,
  dispatchTransactionalEmail,
  enqueueEmail,
  processEmailQueueBatch,
} from './email.ts';
import {
  estimatePaystackProcessorFee,
  initiatePaystackPayoutTransfer,
  initializePaystackPayment,
  isPaystackConfigured,
  refundPaystackPayment,
  verifyPaystackPayment,
} from './paystack.ts';
import {
  generateOpaqueToken,
  generateSixDigitOtp,
  hashPassword,
  hashToken,
  inspectProfileImageDataUrl,
  parseCookie,
  rateLimit,
  sanitizeText,
  validateSafeUploadDataUrl,
} from './security.ts';

export const SELLER_ORDER_STATUSES = [
  'Order Placed',
  'Order Received',
  'Order Confirmed',
  'Payment Pending',
  'Payment Confirmed',
  'New Orders',
  'Accepted Orders',
  'Rejected Orders',
  'Processing',
  'Preparing for Dispatch',
  'Ready for Dispatch',
  'Shipped',
  'Dispatched',
  'In Transit',
  'Arrived at Local Facility',
  'Out for Delivery',
  'Delivered',
  'Completed',
  'Cancelled',
  'Returned',
  'Refund Requested',
  'Refunded',
] as const;

export type SellerSuborderStatus = (typeof SELLER_ORDER_STATUSES)[number];

const ANNOUNCEMENT_MEDIA_ROOT = path.resolve(process.cwd(), 'storage', 'announcements');

export interface AuthedReq extends Request {
  authUser?: Record<string, unknown> & {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    role: string;
    business_name: string;
    vip_tier: string;
    affiliate_code: string | null;
    affiliate_fee_paid: number;
    affiliate_tier?: string;
    affiliate_earnings: number;
    seller_earnings: number;
    email_opt_out?: number;
    unsubscribe_token?: string;
  };
  isAdminSession?: boolean;
}

export interface WsBroadcaster {
  broadcastToUser: (userId: string, event: string, payload: unknown) => void;
  broadcastToAdmins: (event: string, payload: unknown) => void;
  broadcastTracking: (trackingCode: string, event: string, payload: unknown, includePrivateGps?: boolean) => void;
}

interface WsClientMeta {
  ws: WebSocket;
  userId: string | null;
  role: string | null;
  isAdmin: boolean;
  trackingSubs: Set<string>;
}

export function setupRealtimeWebSocketServer(httpServer: http.Server, db: DatabaseSync): WsBroadcaster {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WsClientMeta>();

  httpServer.on('upgrade', (request: IncomingMessage, socket, head) => {
    const rawUrl = request.url || '';
    if (!rawUrl.startsWith('/ws')) {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
    const queryToken = parsedUrl.searchParams.get('token') || '';
    const cookieHeader = req.headers.cookie || '';
    let cookieToken = '';
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      if (k === 'ms_admin_sid' || k === 'ms_sid') {
        cookieToken = decodeURIComponent(part.slice(idx + 1).trim());
        if (k === 'ms_admin_sid') break;
      }
    }

    const tokenToCheck = queryToken || cookieToken;
    let userId: string | null = null;
    let role: string | null = null;
    let isAdmin = false;

    if (tokenToCheck) {
      const row = db
        .prepare(
          `SELECT s.user_id, s.is_admin, s.expires_at, u.role
           FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ?`
        )
        .get(hashToken(tokenToCheck)) as
        | { user_id: string; is_admin: number; expires_at: number; role: string }
        | undefined;
      if (row && row.expires_at > Date.now()) {
        userId = row.user_id;
        role = row.role;
        isAdmin = Boolean(row.is_admin);
      }
    }

    const meta: WsClientMeta = {
      ws,
      userId,
      role,
      isAdmin,
      trackingSubs: new Set(),
    };
    const trackParam = parsedUrl.searchParams.get('track');
    if (trackParam) {
      meta.trackingSubs.add(trackParam.trim().toUpperCase());
    }
    clients.add(meta);

    ws.send(
      JSON.stringify({
        event: 'connected',
        payload: { authenticated: Boolean(userId), isAdmin },
      })
    );

    ws.on('message', (raw: RawData) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; trackingCode?: string };
        if (msg.type === 'subscribe:tracking' && typeof msg.trackingCode === 'string') {
          const code = msg.trackingCode.trim().toUpperCase().slice(0, 40);
          if (code) meta.trackingSubs.add(code);
        } else if (msg.type === 'unsubscribe:tracking' && typeof msg.trackingCode === 'string') {
          meta.trackingSubs.delete(msg.trackingCode.trim().toUpperCase());
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ event: 'pong', payload: Date.now() }));
        }
      } catch {
        // Ignore malformed WS message
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });
  });

  const safeSend = (ws: WebSocket, event: string, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
    }
  };

  return {
    broadcastToUser(userId: string, event: string, payload: unknown) {
      for (const c of clients) {
        if (c.userId === userId) {
          safeSend(c.ws, event, payload);
        }
      }
    },
    broadcastToAdmins(event: string, payload: unknown) {
      for (const c of clients) {
        if (c.isAdmin || c.userId === 'owner') {
          safeSend(c.ws, event, payload);
        }
      }
    },
    broadcastTracking(trackingCode: string, event: string, payload: unknown, includePrivateGps = false) {
      const codeUpper = trackingCode.toUpperCase();
      const shipment = db
        .prepare('SELECT customer_user_id, seller_id, courier_id FROM shipments WHERE UPPER(tracking_code) = ?')
        .get(codeUpper) as
        | { customer_user_id: string | null; seller_id: string; courier_id: string | null }
        | undefined;

      for (const c of clients) {
        if (!c.trackingSubs.has(codeUpper)) continue;
        if (includePrivateGps) {
          const allowedPrivate =
            c.isAdmin ||
            c.role === 'delivery_agent' ||
            (c.userId &&
              shipment &&
              (c.userId === shipment.customer_user_id ||
                c.userId === shipment.seller_id ||
                c.userId === shipment.courier_id));
          if (!allowedPrivate) {
            safeSend(c.ws, event, { trackingCode: codeUpper, statusOnly: true });
            continue;
          }
        }
        safeSend(c.ws, event, payload);
      }
    },
  };
}

export function createUserNotification(
  db: DatabaseSync,
  ws: WsBroadcaster | null,
  params: {
    userId: string;
    roleScope?: string;
    title: string;
    message: string;
    type?: string;
    linkTab?: string;
    relatedId?: string;
  }
): string {
  const id = `ntf-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, role_scope, title, message, type, link_tab, related_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    params.userId,
    params.roleScope || 'customer',
    params.title,
    params.message,
    params.type || 'info',
    params.linkTab || '',
    params.relatedId || '',
    createdAt
  );

  if (ws) {
    const payload = {
      id,
      userId: params.userId,
      roleScope: params.roleScope || 'customer',
      title: params.title,
      message: params.message,
      type: params.type || 'info',
      linkTab: params.linkTab || '',
      relatedId: params.relatedId || '',
      isRead: false,
      createdAt,
    };
    ws.broadcastToUser(params.userId, 'notification:new', payload);
    if (params.userId === 'owner') {
      ws.broadcastToAdmins('notification:new', payload);
    }
  }
  return id;
}

export interface CheckoutQuoteResult {
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
    weightKg: number;
    sellerId: string;
    sellerName: string;
    platformShare: number;
    affiliateCommission: number;
  }>;
  subtotal: number;
  totalWeightKg: number;
  deliveryFee: number;
  customerServiceFee: number;
  taxAmount: number;
  discount: number;
  total: number;
  estimatedProcessorFee: number;
  platformShareTotal: number;
  affiliateCommissionTotal: number;
  affiliateOwner: Record<string, unknown> | null;
  appliedPromoTitle?: string;
  appliedCharges: Array<{
    key: string;
    label: string;
    amount: number;
    description: string;
  }>;
}

export function getChargeRow(db: DatabaseSync, key: string) {
  return db.prepare('SELECT * FROM platform_charges WHERE key = ?').get(key) as
    | {
        key: string;
        label: string;
        category: string;
        enabled: number;
        mode: string;
        amount: number;
        currency: string;
        min_amount: number;
        max_amount: number;
        applies_when: string;
        description: string;
      }
    | undefined;
}

export function computeCheckoutQuote(
  db: DatabaseSync,
  params: {
    items: Array<{ productId?: string; quantity?: number }>;
    kogiZone: string;
    promoCode?: string;
    affiliateCode?: string;
    groupId?: string;
    user?: AuthedReq['authUser'];
  }
): { error?: string; quote?: CheckoutQuoteResult } {
  const sellerCommCharge = getChargeRow(db, 'seller_commission');
  const serviceFeeCharge = getChargeRow(db, 'customer_service_fee');
  const deliveryFeeCharge = getChargeRow(db, 'delivery_fee');

  const fallbackSellerPctRow = db.prepare("SELECT value FROM platform_settings WHERE key = 'platform_commission_pct'").get() as
    | { value: string }
    | undefined;
  const sellerCommPct =
    sellerCommCharge && sellerCommCharge.enabled
      ? Number(sellerCommCharge.amount)
      : sellerCommCharge && !sellerCommCharge.enabled
        ? 0
        : Number(fallbackSellerPctRow?.value || 10);

  const taxPctRow = db.prepare("SELECT value FROM platform_settings WHERE key = 'tax_pct'").get() as
    | { value: string }
    | undefined;
  const taxPct = Number(taxPctRow?.value || 0);

  const affiliateCodeClean = sanitizeText(params.affiliateCode, 40).toUpperCase();
  let affiliateOwner: (Record<string, unknown> & { id: string; affiliate_code: string; affiliate_tier?: string }) | undefined;
  if (affiliateCodeClean) {
    // Support either user affiliate_code or product-specific affiliate_links.tracking_code
    const linkRow = db
      .prepare("SELECT user_id FROM affiliate_links WHERE UPPER(tracking_code) = ? AND status = 'active'")
      .get(affiliateCodeClean) as { user_id: string } | undefined;
    if (linkRow) {
      affiliateOwner = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(linkRow.user_id) as typeof affiliateOwner;
    } else {
      affiliateOwner = db
        .prepare('SELECT * FROM users WHERE UPPER(affiliate_code) = ? AND (affiliate_fee_paid = 1 OR affiliate_tier != \'none\')')
        .get(affiliateCodeClean) as typeof affiliateOwner;
    }
    // Anti-self-referral enforcement
    if (affiliateOwner && params.user && affiliateOwner.id === params.user.id) {
      affiliateOwner = undefined;
    }
  }

  let groupBuyRow: { product_id: string; group_price: number } | undefined;
  if (params.groupId) {
    groupBuyRow = db
      .prepare("SELECT product_id, group_price FROM group_buys WHERE id = ? AND status = 'unlocked'")
      .get(sanitizeText(params.groupId, 80)) as typeof groupBuyRow;
  }

  const computedItems: CheckoutQuoteResult['items'] = [];
  for (const rawItem of params.items) {
    const pid = sanitizeText(rawItem.productId, 80);
    const qty = Math.max(1, Math.min(50, Number(rawItem.quantity) || 1));
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown> | undefined;
    if (!prod) continue;

    const stock = Number(prod.stock || 0);
    if (stock < qty) {
      return { error: `Insufficient stock for ${String(prod.name)} (${stock} left).` };
    }

    const unitPrice =
      groupBuyRow && groupBuyRow.product_id === pid ? Number(groupBuyRow.group_price) : Number(prod.price);
    const lineSub = unitPrice * qty;

    let pShare = 0;
    if (!sellerCommCharge || sellerCommCharge.enabled) {
      pShare =
        sellerCommCharge?.mode === 'fixed'
          ? Number(sellerCommCharge.amount) * qty
          : Number(((lineSub * sellerCommPct) / 100).toFixed(2));
    }

    // Affiliate bonus commission based on tier
    let tierBonus = 0;
    if (affiliateOwner) {
      const t = String(affiliateOwner.affiliate_tier || 'free');
      tierBonus = t === 'premium' ? 3 : t === 'standard' ? 1 : 0;
    }

    // Prevent affiliate earning commission on their own listed product
    const canEarnAffiliate = Boolean(affiliateOwner && String(prod.seller_id) !== affiliateOwner.id);
    const affPct = Math.min(35, Number(prod.affiliate_commission_pct || 8) + tierBonus);
    const aComm = canEarnAffiliate ? Number(((lineSub * affPct) / 100).toFixed(2)) : 0;

    computedItems.push({
      productId: pid,
      name: String(prod.name),
      price: unitPrice,
      quantity: qty,
      weightKg: Number(prod.weight_kg || 1) * qty,
      sellerId: String(prod.seller_id),
      sellerName: String(prod.seller_name),
      platformShare: pShare,
      affiliateCommission: aComm,
    });
  }

  if (computedItems.length === 0) {
    return { error: 'No valid catalog items in order.' };
  }

  const subtotal = Number(computedItems.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2));
  const totalWeightKg = Number(computedItems.reduce((s, i) => s + i.weightKg, 0).toFixed(2));

  const promoUpper = sanitizeText(params.promoCode, 30).toUpperCase();
  const nowIso = new Date().toISOString();
  const activePromos = db
    .prepare(
      `SELECT * FROM promotions
       WHERE is_active = 1 AND start_at <= ? AND end_at >= ?
       AND (usage_limit = 0 OR usage_count < usage_limit)`
    )
    .all(nowIso, nowIso) as Array<Record<string, unknown>>;

  let discount = 0;
  let appliedPromoTitle: string | undefined;

  if (promoUpper) {
    const matchedCoupon = activePromos.find(
      (p) => String(p.code || '').trim().toUpperCase() === promoUpper
    );
    if (matchedCoupon) {
      const minOrder = Number(matchedCoupon.min_order_amount || 0);
      if (subtotal >= minOrder) {
        const type = String(matchedCoupon.type);
        if (type === 'discount_fixed' || (Number(matchedCoupon.discount_amount) > 0 && Number(matchedCoupon.discount_pct) === 0)) {
          discount = Math.min(subtotal, Number(matchedCoupon.discount_amount || 0));
          appliedPromoTitle = String(matchedCoupon.title);
        } else if (Number(matchedCoupon.discount_pct) > 0) {
          discount = Number(((subtotal * Number(matchedCoupon.discount_pct)) / 100).toFixed(2));
          appliedPromoTitle = String(matchedCoupon.title);
        }
      }
    } else if (promoUpper === 'ALEX15' && subtotal >= 100) {
      discount = Number((subtotal * 0.15).toFixed(2));
      appliedPromoTitle = 'Welcome Coupon 15% Off';
    }
  }

  // Automatic Buy 2 Get 1 / BOGO / Holiday promo evaluation if no manual coupon applied
  if (discount === 0) {
    const prodCategoryMap = new Map<string, string>();
    for (const ci of computedItems) {
      const prow = db.prepare('SELECT category FROM products WHERE id = ?').get(ci.productId) as { category: string } | undefined;
      if (prow) prodCategoryMap.set(ci.productId, prow.category);
    }

    for (const p of activePromos) {
      const pType = String(p.type);
      const targetCat = String(p.target_category || '').trim().toLowerCase();
      if (pType === 'buy2get1' || pType === 'bogo') {
        const unitPrices: number[] = [];
        for (const ci of computedItems) {
          const itemCat = (prodCategoryMap.get(ci.productId) || '').toLowerCase();
          if (!targetCat || itemCat === targetCat) {
            for (let q = 0; q < ci.quantity; q++) {
              unitPrices.push(ci.price);
            }
          }
        }
        unitPrices.sort((a, b) => a - b);
        const groupSize = pType === 'buy2get1' ? 3 : 2;
        const freeCount = Math.floor(unitPrices.length / groupSize);
        if (freeCount > 0) {
          const pctOff = pType === 'buy2get1' ? 100 : Math.min(100, Number(p.discount_pct || 100));
          const candidateDisc = Number(
            (unitPrices.slice(0, freeCount).reduce((s, v) => s + v, 0) * (pctOff / 100)).toFixed(2)
          );
          if (candidateDisc > discount) {
            discount = candidateDisc;
            appliedPromoTitle = String(p.title);
          }
        }
      } else if ((pType === 'holiday' || pType === 'limited_time' || pType === 'discount_pct') && !String(p.code || '').trim()) {
        const minOrder = Number(p.min_order_amount || 0);
        if (subtotal >= minOrder && Number(p.discount_pct) > 0) {
          const candidateDisc = Number(((subtotal * Number(p.discount_pct)) / 100).toFixed(2));
          if (candidateDisc > discount) {
            discount = candidateDisc;
            appliedPromoTitle = String(p.title);
          }
        }
      }
    }
  }

  if (params.user) {
    const vipTier = params.user.vip_tier;
    const vipPct = vipTier === 'Platinum' ? 0.15 : vipTier === 'Gold' ? 0.1 : vipTier === 'Silver' ? 0.05 : 0;
    if (vipPct > 0) {
      const vipDisc = Number((subtotal * vipPct).toFixed(2));
      if (vipDisc > discount) {
        discount = vipDisc;
        appliedPromoTitle = `${vipTier} VIP Discount`;
      }
    }
  }

  // Zone-based delivery fee
  const zoneRow = db
    .prepare('SELECT base_fee, per_kg_fee, is_active FROM delivery_zones WHERE name = ?')
    .get(params.kogiZone) as { base_fee: number; per_kg_fee: number; is_active: number } | undefined;

  let deliveryFee = 0;
  if (!deliveryFeeCharge || deliveryFeeCharge.enabled) {
    const base = zoneRow ? Number(zoneRow.base_fee) : Number(deliveryFeeCharge?.amount || 4);
    const weightExtra = totalWeightKg > 2 ? (totalWeightKg - 2) * Number(zoneRow?.per_kg_fee || 0.5) : 0;
    deliveryFee = Number((base + weightExtra).toFixed(2));
    if (deliveryFeeCharge?.max_amount && deliveryFeeCharge.max_amount > 0) {
      deliveryFee = Math.min(deliveryFee, Number(deliveryFeeCharge.max_amount));
    }
    if (params.user?.vip_tier === 'Platinum') {
      deliveryFee = 0;
    }
  }

  // Customer Platform / Service Fee
  let customerServiceFee = 0;
  if (serviceFeeCharge && serviceFeeCharge.enabled) {
    const baseForFee = Math.max(0, subtotal - discount);
    let rawFee =
      serviceFeeCharge.mode === 'fixed'
        ? Number(serviceFeeCharge.amount)
        : (baseForFee * Number(serviceFeeCharge.amount)) / 100;
    if (serviceFeeCharge.min_amount > 0) rawFee = Math.max(Number(serviceFeeCharge.min_amount), rawFee);
    if (serviceFeeCharge.max_amount > 0) rawFee = Math.min(Number(serviceFeeCharge.max_amount), rawFee);
    customerServiceFee = Number(rawFee.toFixed(2));
  }

  const taxAmount = Number(((Math.max(0, subtotal - discount) * taxPct) / 100).toFixed(2));
  const total = Number(Math.max(0, subtotal - discount + deliveryFee + customerServiceFee + taxAmount).toFixed(2));
  const estimatedProcessorFee = estimatePaystackProcessorFee(total);
  const platformShareTotal = Number(computedItems.reduce((s, i) => s + i.platformShare, 0).toFixed(2));
  const affiliateCommissionTotal = Number(computedItems.reduce((s, i) => s + i.affiliateCommission, 0).toFixed(2));

  const appliedCharges: CheckoutQuoteResult['appliedCharges'] = [];
  if (customerServiceFee > 0 && serviceFeeCharge) {
    appliedCharges.push({
      key: 'customer_service_fee',
      label: serviceFeeCharge.label,
      amount: customerServiceFee,
      description: serviceFeeCharge.description,
    });
  }
  if (deliveryFee > 0) {
    appliedCharges.push({
      key: 'delivery_fee',
      label: `Delivery (${params.kogiZone})`,
      amount: deliveryFee,
      description: `Zone base + ${totalWeightKg}kg weight allowance`,
    });
  }

  return {
    quote: {
      items: computedItems,
      subtotal,
      totalWeightKg,
      deliveryFee,
      customerServiceFee,
      taxAmount,
      discount,
      total,
      estimatedProcessorFee,
      platformShareTotal,
      affiliateCommissionTotal,
      affiliateOwner: affiliateOwner || null,
      appliedPromoTitle,
      appliedCharges,
    },
  };
}

export function generateUniqueTrackingCode(db: DatabaseSync): string {
  for (let i = 0; i < 8; i++) {
    const code = `MEGA-2026-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const exists = db.prepare('SELECT 1 FROM shipments WHERE tracking_code = ?').get(code);
    if (!exists) return code;
  }
  return `MEGA-2026-${Date.now().toString(36).toUpperCase()}`;
}

export function serializeSubordersForScope(db: DatabaseSync, user?: AuthedReq['authUser'], isAdmin = false) {
  let rows: Array<Record<string, unknown>> = [];
  if (isAdmin) {
    rows = db
      .prepare(
        `SELECT ss.*, o.customer_name, o.customer_email, o.customer_phone, o.kogi_zone, o.shipping_address, o.payment_method, o.payment_status
         FROM seller_suborders ss
         JOIN orders o ON o.id = ss.order_id
         ORDER BY ss.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
  } else if (user) {
    rows = db
      .prepare(
        `SELECT ss.*, o.customer_name, o.customer_email, o.customer_phone, o.kogi_zone, o.shipping_address, o.payment_method, o.payment_status
         FROM seller_suborders ss
         JOIN orders o ON o.id = ss.order_id
         WHERE ss.seller_id = ? OR o.user_id = ? OR LOWER(o.customer_email) = LOWER(?) OR ss.courier_id = ? OR ? = 'delivery_agent'
         ORDER BY ss.created_at DESC`
      )
      .all(user.id, user.id, user.email, user.id, user.role) as Array<Record<string, unknown>>;
  }

  return rows.map((r) => {
    let items: Array<Record<string, unknown>> = [];
    try {
      items = JSON.parse(String(r.items_json || '[]'));
    } catch {
      items = [];
    }
    const shipment = r.tracking_code
      ? (db.prepare('SELECT id, gps_active, estimated_delivery_at, delivered_at FROM shipments WHERE tracking_code = ?').get(
          String(r.tracking_code)
        ) as Record<string, unknown> | undefined)
      : undefined;

    return {
      id: String(r.id),
      orderId: String(r.order_id),
      sellerId: String(r.seller_id),
      sellerName: String(r.seller_name),
      customerName: String(r.customer_name),
      customerEmail: String(r.customer_email),
      customerPhone: String(r.customer_phone),
      kogiZone: String(r.kogi_zone),
      shippingAddress: String(r.shipping_address),
      paymentMethod: r.payment_method === 'paystack' ? 'Paystack Card / Bank' : 'Pay on Delivery (Kogi State)',
      paymentStatus: String(r.payment_status),
      items,
      subtotal: Number(r.subtotal),
      deliveryFee: Number(r.delivery_fee || 0),
      platformCommission: Number(r.platform_commission || 0),
      sellerNet: Number(r.seller_net || 0),
      status: String(r.status),
      trackingCode: r.tracking_code ? String(r.tracking_code) : undefined,
      rejectionReason: String(r.rejection_reason || ''),
      courierId: r.courier_id ? String(r.courier_id) : undefined,
      courierName: String(r.courier_name || ''),
      gpsActive: shipment ? Boolean(shipment.gps_active) : false,
      shipmentId: shipment ? String(shipment.id) : undefined,
      estimatedDeliveryAt: shipment?.estimated_delivery_at ? String(shipment.estimated_delivery_at) : undefined,
      deliveredAt: shipment?.delivered_at ? String(shipment.delivered_at) : undefined,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });
}

function getSafeMarketingIntegrations(db: DatabaseSync) {
  const row = db.prepare("SELECT * FROM marketing_integrations WHERE id = 'default'").get() as
    | Record<string, unknown>
    | undefined;
  return {
    adsensePubId: row ? String(row.adsense_pub_id || '') : '',
    adsenseSlotId: row ? String(row.adsense_slot_id || '') : '',
    adsenseApproved: row ? Boolean(row.adsense_approved) : false,
    metaPixelId: row ? String(row.meta_pixel_id || '') : '',
    ga4Id: row ? String(row.ga4_id || '') : '',
    gtmId: row ? String(row.gtm_id || '') : '',
  };
}

export function getPublicMarketplaceBundle(db: DatabaseSync) {
  const charges = (db.prepare('SELECT * FROM platform_charges ORDER BY category, key').all() as Array<Record<string, unknown>>).map(
    (c) => ({
      key: String(c.key),
      label: String(c.label),
      category: String(c.category),
      enabled: Boolean(c.enabled),
      mode: String(c.mode),
      amount: Number(c.amount),
      currency: String(c.currency),
      minAmount: Number(c.min_amount),
      maxAmount: Number(c.max_amount),
      appliesWhen: String(c.applies_when),
      description: String(c.description),
      updatedAt: String(c.updated_at),
    })
  );

  const deliveryZones = (
    db.prepare('SELECT * FROM delivery_zones WHERE is_active = 1 ORDER BY base_fee ASC').all() as Array<Record<string, unknown>>
  ).map((z) => ({
    id: String(z.id),
    name: String(z.name),
    state: String(z.state),
    deliveryFee: Number(z.base_fee),
    perKgFee: Number(z.per_kg_fee),
    eta: String(z.eta),
    isActive: Boolean(z.is_active),
  }));

  const affiliatePlans = (
    db.prepare('SELECT * FROM affiliate_plans WHERE is_active = 1 ORDER BY price ASC').all() as Array<Record<string, unknown>>
  ).map((p) => ({
    id: String(p.id),
    name: String(p.name),
    tier: String(p.tier),
    price: Number(p.price),
    currency: String(p.currency),
    commissionBonusPct: Number(p.commission_bonus_pct),
    benefits: JSON.parse(String(p.benefits_json || '[]')) as string[],
    isActive: Boolean(p.is_active),
  }));

  const nowIso = new Date().toISOString();
  const flashAnnouncements = (
    db
      .prepare(
        `SELECT * FROM flash_announcements
         WHERE is_active = 1 AND publish_at <= ? AND (expiry_at IS NULL OR expiry_at = '' OR expiry_at >= ?)
         ORDER BY created_at DESC`
      )
      .all(nowIso, nowIso) as Array<Record<string, unknown>>
  ).map((a) => ({
    id: String(a.id),
    headline: String(a.headline),
    content: String(a.content),
    imageUrl: String(a.image_url || ''),
    ctaLabel: String(a.cta_label || ''),
    ctaUrl: String(a.cta_url || ''),
    audience: String(a.audience || 'all'),
    placement: String(a.placement || 'top_banner'),
    publishAt: String(a.publish_at),
    expiryAt: a.expiry_at ? String(a.expiry_at) : undefined,
    maxImpressionsPerUser: Number(a.max_impressions_per_user || 3),
    isActive: Boolean(a.is_active),
    createdAt: String(a.created_at),
  }));

  const adBanners = (
    db
      .prepare(
        `SELECT * FROM ad_banners
         WHERE is_active = 1 AND (expires_at IS NULL OR expires_at = '' OR expires_at >= ?)
         ORDER BY created_at DESC`
      )
      .all(nowIso) as Array<Record<string, unknown>>
  ).map((b) => ({
    id: String(b.id),
    title: String(b.title),
    subtitle: String(b.subtitle || ''),
    imageUrl: String(b.image_url || ''),
    ctaLabel: String(b.cta_label || 'Shop Now'),
    targetUrl: String(b.target_url || ''),
    placement: String(b.placement || 'homepage_banner'),
    sellerId: b.seller_id ? String(b.seller_id) : undefined,
    packageType: String(b.package_type || 'banner_slot'),
    feePaid: Number(b.fee_paid || 0),
    impressions: Number(b.impressions || 0),
    clicks: Number(b.clicks || 0),
    isActive: Boolean(b.is_active),
    expiresAt: b.expires_at ? String(b.expires_at) : undefined,
    createdAt: String(b.created_at),
  }));

  const categories = (
    db.prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC').all() as Array<
      Record<string, unknown>
    >
  ).map((cat) => ({
    id: String(cat.id),
    name: String(cat.name),
    slug: String(cat.slug),
    parentId: cat.parent_id ? String(cat.parent_id) : null,
    imageUrl: String(cat.image_url || ''),
    description: String(cat.description || ''),
    sortOrder: Number(cat.sort_order || 0),
    isActive: Boolean(cat.is_active),
    createdAt: String(cat.created_at),
  }));

  const promotions = (
    db
      .prepare(
        `SELECT * FROM promotions
         WHERE is_active = 1 AND start_at <= ? AND end_at >= ?
         ORDER BY created_at DESC`
      )
      .all(nowIso, nowIso) as Array<Record<string, unknown>>
  ).map((p) => ({
    id: String(p.id),
    title: String(p.title),
    subtitle: String(p.subtitle || ''),
    type: String(p.type),
    code: String(p.code || ''),
    discountPct: Number(p.discount_pct || 0),
    discountAmount: Number(p.discount_amount || 0),
    minOrderAmount: Number(p.min_order_amount || 0),
    targetCategory: String(p.target_category || ''),
    targetProductIds: (() => {
      try {
        return JSON.parse(String(p.target_product_ids_json || '[]')) as string[];
      } catch {
        return [];
      }
    })(),
    bannerImageUrl: String(p.banner_image_url || ''),
    startAt: String(p.start_at),
    endAt: String(p.end_at),
    usageLimit: Number(p.usage_limit || 0),
    usageCount: Number(p.usage_count || 0),
    isActive: Boolean(p.is_active),
    createdAt: String(p.created_at),
  }));

  const homepageSections = (
    db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>
  ).map((h) => ({
    sectionKey: String(h.section_key),
    title: String(h.title),
    subtitle: String(h.subtitle || ''),
    isEnabled: Boolean(h.is_enabled),
    sortOrder: Number(h.sort_order || 0),
    badgeText: String(h.badge_text || ''),
  }));

  return {
    charges,
    deliveryZones,
    affiliatePlans,
    flashAnnouncements,
    adBanners,
    marketingIntegrations: getSafeMarketingIntegrations(db),
    categories,
    promotions,
    homepageSections,
  };
}

function getUserNotifications(db: DatabaseSync, userId: string) {
  return (
    db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
      .all(userId) as Array<Record<string, unknown>>
  ).map((n) => ({
    id: String(n.id),
    userId: String(n.user_id),
    roleScope: String(n.role_scope),
    title: String(n.title),
    message: String(n.message),
    type: String(n.type),
    linkTab: String(n.link_tab || ''),
    relatedId: String(n.related_id || ''),
    isRead: Boolean(n.is_read),
    createdAt: String(n.created_at),
  }));
}

export function getNotificationsForReq(db: DatabaseSync, req: AuthedReq) {
  if (!req.authUser) return [];
  return getUserNotifications(db, req.authUser.id);
}

export function registerMarketplaceAndRevenueRoutes(params: {
  app: Express;
  db: DatabaseSync;
  getWs: () => WsBroadcaster | null;
  requireUser: (req: AuthedReq, res: Response, next: NextFunction) => void;
  requireAdmin: (req: AuthedReq, res: Response, next: NextFunction) => void;
  getAppBaseUrl: (req: Request) => string;
  logAudit: (actorId: string, actorEmail: string, action: string, details: string) => void;
}) {
  const { app, db, getWs, requireUser, requireAdmin, getAppBaseUrl, logAudit } = params;

  // ── 1. Public Marketplace Config & Authoritative Checkout Quote ──────────
  app.get('/api/marketplace/public-config', (_req: Request, res: Response) => {
    res.json(getPublicMarketplaceBundle(db));
  });

  app.post('/api/checkout/quote', (req: AuthedReq, res: Response) => {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const kogiZone = sanitizeText(req.body.kogiZone, 80) || 'Lokoja (State Capital)';
    const promoCode = sanitizeText(req.body.promoCode, 30);
    const affiliateCode = sanitizeText(req.body.affiliateCode, 30);
    const groupId = sanitizeText(req.body.groupId, 80);

    const { error, quote } = computeCheckoutQuote(db, {
      items,
      kogiZone,
      promoCode,
      affiliateCode,
      groupId,
      user: req.authUser,
    });
    if (error || !quote) {
      res.status(400).json({ error: error || 'Unable to compute checkout quote.' });
      return;
    }

    res.json({
      subtotal: quote.subtotal,
      totalWeightKg: quote.totalWeightKg,
      deliveryFee: quote.deliveryFee,
      customerServiceFee: quote.customerServiceFee,
      taxAmount: quote.taxAmount,
      discount: quote.discount,
      total: quote.total,
      estimatedProcessorFee: quote.estimatedProcessorFee,
      appliedPromoTitle: quote.appliedPromoTitle,
      appliedCharges: quote.appliedCharges,
    });
  });

  // ── 2. Notifications ─────────────────────────────────────────────────────
  app.get('/api/notifications', requireUser, (req: AuthedReq, res: Response) => {
    res.json({ notifications: getUserNotifications(db, req.authUser!.id) });
  });

  app.patch('/api/notifications/read', requireUser, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.body.id, 80);
    if (id) {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    } else {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
    }
    res.json({ ok: true, notifications: getUserNotifications(db, req.authUser!.id) });
  });

  // ── 3. Seller Suborder 11-Status Workflow, Tracking Code & Refund ────────
  app.patch('/api/seller/suborders/:id/status', requireUser, async (req: AuthedReq, res: Response) => {
    const subId = sanitizeText(req.params.id, 80);
    const nextStatus = sanitizeText(req.body.status, 40) as SellerSuborderStatus;
    const note = sanitizeText(req.body.note, 240);
    const rejectionReason = sanitizeText(req.body.rejectionReason, 240);
    const locationText = sanitizeText(req.body.locationText, 140);

    if (!SELLER_ORDER_STATUSES.includes(nextStatus)) {
      res.status(400).json({ error: 'Unsupported seller order status.' });
      return;
    }

    const sub = db.prepare('SELECT * FROM seller_suborders WHERE id = ?').get(subId) as Record<string, unknown> | undefined;
    if (!sub) {
      res.status(404).json({ error: 'Seller suborder not found.' });
      return;
    }

    const user = req.authUser!;
    const isAllowed =
      req.isAdminSession ||
      String(sub.seller_id) === user.id ||
      (user.role === 'delivery_agent' &&
        ['Shipped', 'Dispatched', 'In Transit', 'Arrived at Local Facility', 'Out for Delivery', 'Delivered', 'Completed'].includes(nextStatus));
    if (!isAllowed) {
      res.status(403).json({ error: 'Not authorized to manage this suborder.' });
      return;
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(String(sub.order_id)) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Parent order not found.' });
      return;
    }

    const now = new Date().toISOString();
    let trackingCode = sub.tracking_code ? String(sub.tracking_code) : '';
    let shipment = trackingCode
      ? (db.prepare('SELECT * FROM shipments WHERE tracking_code = ?').get(trackingCode) as
          | Record<string, unknown>
          | undefined)
      : undefined;

    // Issue tracking code upon confirmation/processing or any active shipping milestone
    const generatesTracking = [
      'Payment Confirmed',
      'Accepted Orders',
      'Processing',
      'Preparing for Dispatch',
      'Ready for Dispatch',
      'Shipped',
      'Dispatched',
      'In Transit',
      'Arrived at Local Facility',
      'Out for Delivery',
      'Delivered',
      'Completed',
    ].includes(nextStatus);

    if (generatesTracking && !trackingCode) {
      trackingCode = generateUniqueTrackingCode(db);
      const shipmentId = `shp-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const estimatedDeliveryAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      db.prepare(
        `INSERT INTO shipments (
          id, order_id, suborder_id, tracking_code, seller_id, customer_user_id, customer_email,
          kogi_zone, shipping_address, status, courier_id, courier_name, courier_phone,
          gps_active, estimated_delivery_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '+234 805 771 2201', 0, ?, ?, ?)`
      ).run(
        shipmentId,
        String(order.id),
        subId,
        trackingCode,
        String(sub.seller_id),
        order.user_id ? String(order.user_id) : null,
        String(order.customer_email),
        String(order.kogi_zone),
        String(order.shipping_address),
        nextStatus,
        order.delivery_agent_id ? String(order.delivery_agent_id) : 'agent-musa',
        String(order.delivery_partner || 'Mega Store Express'),
        estimatedDeliveryAt,
        now,
        now
      );

      db.prepare('UPDATE orders SET tracking_code = COALESCE(tracking_code, ?) WHERE id = ?').run(
        trackingCode,
        String(order.id)
      );

      const insEv = db.prepare(
        `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insEv.run(
        `te-${Date.now()}-1`,
        shipmentId,
        trackingCode,
        'order_placed',
        'Order Placed',
        String(order.kogi_zone),
        `Order #${String(order.id)} created`,
        'customer',
        String(order.customer_name),
        String(order.created_at)
      );
      if (order.payment_status === 'paid' || order.payment_method === 'pay_on_delivery') {
        insEv.run(
          `te-${Date.now()}-2`,
          shipmentId,
          trackingCode,
          'payment_confirmed',
          order.payment_method === 'pay_on_delivery' ? 'Delivery-Before-Pay Verified' : 'Payment Confirmed',
          String(order.kogi_zone),
          order.payment_method === 'pay_on_delivery' ? 'Approved for Kogi POD collection' : 'Verified digital settlement',
          'system',
          'Mega Store Billing',
          now
        );
      }

      shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId) as Record<string, unknown>;
    }

    // Handle Rejected / Cancelled / Refunded -> restore stock & refund Paystack if paid
    let refundMessage = '';
    const wasTerminated = ['Rejected Orders', 'Cancelled', 'Returned', 'Refunded'].includes(String(sub.status));
    const isNowRejectedOrCancelled =
      nextStatus === 'Rejected Orders' || nextStatus === 'Cancelled' || nextStatus === 'Refunded';

    if (isNowRejectedOrCancelled && !wasTerminated) {
      try {
        const subItems = JSON.parse(String(sub.items_json || '[]')) as Array<{
          productId: string;
          quantity: number;
          price: number;
        }>;
        for (const it of subItems) {
          db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(Number(it.quantity) || 1, it.productId);
        }
      } catch {
        // ignore JSON parse issues
      }

      // Mark affiliate commission reversed for this suborder
      db.prepare("UPDATE affiliate_commissions SET status = 'reversed' WHERE suborder_id = ?").run(subId);

      // Refund paid Paystack orders safely
      if (order.payment_method === 'paystack' && order.payment_status === 'paid' && order.payment_reference) {
        const refundAmt = Number((Number(sub.subtotal) + Number(sub.delivery_fee || 0)).toFixed(2));
        const refRes = await refundPaystackPayment(String(order.payment_reference), refundAmt);
        if (refRes.refunded) {
          refundMessage = `Automated Paystack refund initiated for ₦${refundAmt.toFixed(2)}.`;
          db.prepare("UPDATE orders SET payment_status = 'refunded' WHERE id = ?").run(String(order.id));
        } else {
          refundMessage = `Order marked for refund review (${refRes.error || 'Paystack refund pending'}).`;
          db.prepare("UPDATE orders SET payment_status = 'refund_pending' WHERE id = ?").run(String(order.id));
        }
      }
    }

    db.prepare(
      `UPDATE seller_suborders
       SET status = ?, tracking_code = COALESCE(NULLIF(?, ''), tracking_code),
           rejection_reason = CASE WHEN ? != '' THEN ? ELSE rejection_reason END,
           updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, trackingCode, rejectionReason, rejectionReason, now, subId);

    // Record shipment tracking step
    if (shipment) {
      const isDone = nextStatus === 'Delivered' || nextStatus === 'Completed';
      const gpsActiveVal = isDone || nextStatus === 'Cancelled' ? 0 : Number(shipment.gps_active || 0);
      db.prepare(
        `UPDATE shipments
         SET status = ?, gps_active = ?, delivered_at = CASE WHEN ? IN ('Delivered', 'Completed') THEN ? ELSE delivered_at END, updated_at = ?
         WHERE id = ?`
      ).run(nextStatus, gpsActiveVal, nextStatus, now, now, String(shipment.id));

      const stepMap: Record<string, { key: string; label: string }> = {
        'Order Received': { key: 'order_received', label: 'Order Received' },
        'Payment Pending': { key: 'payment_pending', label: 'Payment Pending' },
        'Payment Confirmed': { key: 'payment_confirmed', label: 'Payment Confirmed' },
        'Accepted Orders': { key: 'order_accepted', label: 'Order Accepted' },
        Processing: { key: 'processing', label: 'Processing & Packed' },
        'Preparing for Dispatch': { key: 'preparing_dispatch', label: 'Preparing for Dispatch' },
        'Ready for Dispatch': { key: 'ready_for_dispatch', label: 'Ready for Dispatch' },
        Shipped: { key: 'shipped', label: 'Shipped' },
        Dispatched: { key: 'dispatched', label: 'Dispatched from Hub' },
        'In Transit': { key: 'in_transit', label: 'In Transit' },
        'Arrived at Local Facility': { key: 'arrived_local_facility', label: 'Arrived at Local Facility' },
        'Out for Delivery': { key: 'out_for_delivery', label: 'Out for Delivery' },
        Delivered: { key: 'delivered', label: 'Delivered' },
        Completed: { key: 'completed', label: 'Completed' },
        'Rejected Orders': { key: 'rejected', label: 'Order Rejected by Seller' },
        Cancelled: { key: 'cancelled', label: 'Order Cancelled' },
        Returned: { key: 'returned', label: 'Package Returned' },
        'Refund Requested': { key: 'refund_requested', label: 'Refund Requested' },
        Refunded: { key: 'refunded', label: 'Refunded' },
      };
      const stepInfo = stepMap[nextStatus] || { key: nextStatus.toLowerCase().replace(/\s+/g, '_'), label: nextStatus };

      db.prepare(
        `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `te-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        String(shipment.id),
        trackingCode,
        stepInfo.key,
        stepInfo.label,
        locationText || String(order.kogi_zone),
        note || rejectionReason || `Status updated to ${nextStatus}`,
        req.isAdminSession ? 'admin' : user.role === 'delivery_agent' ? 'delivery_agent' : 'seller',
        user.business_name || user.full_name,
        now
      );
    }

    // Sync parent order aggregate status
    const siblingSubs = db
      .prepare('SELECT status FROM seller_suborders WHERE order_id = ?')
      .all(String(order.id)) as Array<{ status: string }>;
    const activeSubs = siblingSubs.filter(
      (s) => s.status !== 'Rejected Orders' && s.status !== 'Cancelled' && s.status !== 'Refunded'
    );
    if (activeSubs.length === 0) {
      db.prepare("UPDATE orders SET status = 'Cancelled' WHERE id = ?").run(String(order.id));
    } else if (activeSubs.every((s) => s.status === 'Delivered' || s.status === 'Completed')) {
      db.prepare("UPDATE orders SET status = 'Delivered & Paid', payment_status = 'paid' WHERE id = ?").run(
        String(order.id)
      );
    } else if (
      activeSubs.some((s) =>
        ['Shipped', 'Dispatched', 'In Transit', 'Arrived at Local Facility', 'Out for Delivery'].includes(s.status)
      )
    ) {
      db.prepare("UPDATE orders SET status = 'Out for Delivery (Kogi)' WHERE id = ?").run(String(order.id));
    }

    // On Delivered / Completed: make pending affiliate commissions available for withdrawal
    if (nextStatus === 'Delivered' || nextStatus === 'Completed') {
      db.prepare(
        "UPDATE affiliate_commissions SET status = 'available', approved_at = COALESCE(approved_at, ?) WHERE suborder_id = ? AND status = 'pending'"
      ).run(now, subId);
    }

    // Send customer notification + email
    const ws = getWs();
    if (order.user_id) {
      createUserNotification(db, ws, {
        userId: String(order.user_id),
        roleScope: 'customer',
        title: `Order #${String(order.id)}: ${nextStatus}`,
        message: trackingCode
          ? `${String(sub.seller_name)} updated your order to ${nextStatus}. Tracking Code: ${trackingCode}`
          : `${String(sub.seller_name)} updated your order to ${nextStatus}. ${refundMessage}`.trim(),
        type: nextStatus === 'Rejected Orders' ? 'warning' : nextStatus === 'Delivered' ? 'success' : 'info',
        linkTab: trackingCode ? 'track-order' : 'account-settings',
        relatedId: trackingCode || String(order.id),
      });
    }

    if (ws && trackingCode) {
      ws.broadcastTracking(trackingCode, 'shipment:updated', {
        trackingCode,
        status: nextStatus,
        updatedAt: now,
      });
    }

    await dispatchTransactionalEmail(db, {
      to: String(order.customer_email),
      subject: trackingCode
        ? `Mega Store Tracking ${trackingCode}: ${nextStatus}`
        : `Mega Store Order #${String(order.id)}: ${nextStatus}`,
      template: 'suborder_status',
      html: buildMegaStoreEmailHtml({
        heading: `Order #${String(order.id)} Update: ${nextStatus}`,
        bodyLines: [
          `Vendor: ${String(sub.seller_name)}`,
          `Zone: ${String(order.kogi_zone)}`,
          note || rejectionReason || `Your package is now in stage: ${nextStatus}.`,
          refundMessage,
        ].filter(Boolean),
        highlightBox: trackingCode ? `Tracking Code: ${trackingCode}` : undefined,
        ctaLabel: trackingCode ? 'Track My Order Live' : 'View Order History',
        ctaUrl: trackingCode
          ? `${getAppBaseUrl(req)}/?track=${encodeURIComponent(trackingCode)}`
          : getAppBaseUrl(req),
      }),
    });

    res.json({
      ok: true,
      status: nextStatus,
      trackingCode: trackingCode || undefined,
      refundMessage: refundMessage || undefined,
    });
  });

  // ── 4. Public / Scoped Order Tracking Endpoint ───────────────────────────
  app.get('/api/tracking/:code', (req: AuthedReq, res: Response) => {
    const code = sanitizeText(req.params.code, 40).toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Enter a valid Mega Store tracking code (e.g. MEGA-2026-1049KEMI).' });
      return;
    }

    const shipment = db
      .prepare('SELECT * FROM shipments WHERE UPPER(tracking_code) = ?')
      .get(code) as Record<string, unknown> | undefined;

    if (!shipment) {
      // Check if an order ID (MS-1050) was entered whose seller has not accepted yet
      const pendingSub = db
        .prepare(
          `SELECT ss.*, o.customer_email, o.user_id, o.kogi_zone, o.created_at as order_created_at
           FROM seller_suborders ss JOIN orders o ON o.id = ss.order_id
           WHERE UPPER(ss.order_id) = ? LIMIT 1`
        )
        .get(code) as Record<string, unknown> | undefined;
      if (pendingSub) {
        res.status(404).json({
          pendingAcceptance: true,
          error: `Order #${String(pendingSub.order_id)} is currently "${String(pendingSub.status)}". A tracking code is issued as soon as the seller accepts the order.`,
        });
        return;
      }
      res.status(404).json({ error: 'Tracking code not found. Confirm the code from your confirmation email.' });
      return;
    }

    const user = req.authUser;
    const isAuthorizedPrivate =
      Boolean(req.isAdminSession) ||
      Boolean(
        user &&
          (user.role === 'delivery_agent' ||
            user.id === shipment.seller_id ||
            user.id === shipment.customer_user_id ||
            user.email.toLowerCase() === String(shipment.customer_email).toLowerCase())
      );

    const events = (
      db
        .prepare('SELECT * FROM tracking_events WHERE shipment_id = ? ORDER BY created_at ASC')
        .all(String(shipment.id)) as Array<Record<string, unknown>>
    ).map((e) => ({
      id: String(e.id),
      stepKey: String(e.step_key),
      stepLabel: String(e.step_label),
      locationText: String(e.location_text || ''),
      note: String(e.note || ''),
      actorRole: String(e.actor_role || 'system'),
      actorName: String(e.actor_name || 'Mega Store'),
      createdAt: String(e.created_at),
    }));

    const sub = shipment.suborder_id
      ? (db.prepare('SELECT * FROM seller_suborders WHERE id = ?').get(String(shipment.suborder_id)) as
          | Record<string, unknown>
          | undefined)
      : undefined;

    let items: Array<Record<string, unknown>> = [];
    if (sub) {
      try {
        items = JSON.parse(String(sub.items_json || '[]'));
      } catch {
        items = [];
      }
    }

    let latestGps: Record<string, unknown> | null = null;
    if (isAuthorizedPrivate) {
      const gpsRow = db
        .prepare('SELECT * FROM gps_locations WHERE shipment_id = ? ORDER BY recorded_at DESC LIMIT 1')
        .get(String(shipment.id)) as Record<string, unknown> | undefined;
      if (gpsRow) {
        latestGps = {
          latitude: Number(gpsRow.latitude),
          longitude: Number(gpsRow.longitude),
          accuracyM: gpsRow.accuracy_m != null ? Number(gpsRow.accuracy_m) : undefined,
          heading: gpsRow.heading != null ? Number(gpsRow.heading) : undefined,
          speedMps: gpsRow.speed_mps != null ? Number(gpsRow.speed_mps) : undefined,
          recordedAt: String(gpsRow.recorded_at),
        };
      }
    }

    const parentOrder = db
      .prepare('SELECT payment_status, payment_method, invoice_number FROM orders WHERE id = ?')
      .get(String(shipment.order_id)) as Record<string, unknown> | undefined;

    res.json({
      trackingCode: String(shipment.tracking_code),
      parentOrderId: String(shipment.order_id),
      sellerName: sub ? String(sub.seller_name) : 'Mega Store Vendor',
      kogiZone: String(shipment.kogi_zone),
      shippingAddress: isAuthorizedPrivate ? String(shipment.shipping_address) : `${String(shipment.kogi_zone)} (Sign in for full street address)`,
      status: String(shipment.status),
      paymentStatus: parentOrder ? String(parentOrder.payment_status) : 'pending',
      estimatedDelivery: shipment.estimated_delivery_at ? String(shipment.estimated_delivery_at) : undefined,
      shipment: {
        id: String(shipment.id),
        orderId: String(shipment.order_id),
        suborderId: shipment.suborder_id ? String(shipment.suborder_id) : undefined,
        trackingCode: String(shipment.tracking_code),
        sellerId: String(shipment.seller_id),
        sellerName: sub ? String(sub.seller_name) : 'Mega Store Vendor',
        kogiZone: String(shipment.kogi_zone),
        shippingAddress: isAuthorizedPrivate ? String(shipment.shipping_address) : `${String(shipment.kogi_zone)} (Sign in for full street address)`,
        status: String(shipment.status),
        carrierName: String(shipment.courier_name),
        courierName: String(shipment.courier_name),
        courierPhone: isAuthorizedPrivate ? String(shipment.courier_phone) : 'Protected (Sign in as buyer)',
        gpsActive: Boolean(shipment.gps_active),
        liveGpsEnabled: Boolean(shipment.gps_active),
        liveLat: latestGps ? (latestGps.latitude as number) : undefined,
        liveLng: latestGps ? (latestGps.longitude as number) : undefined,
        estimatedDeliveryAt: shipment.estimated_delivery_at ? String(shipment.estimated_delivery_at) : undefined,
        deliveredAt: shipment.delivered_at ? String(shipment.delivered_at) : undefined,
        createdAt: String(shipment.created_at),
        updatedAt: String(shipment.updated_at),
      },
      items,
      events,
      latestGps,
      privacyRestricted: !isAuthorizedPrivate,
    });
  });

  // ── 5. Real-Time Delivery GPS (Mode A + Mode B) ────────────────────────
  app.post('/api/delivery/shipments/:id/gps', requireUser, (req: AuthedReq, res: Response) => {
    const shipmentId = sanitizeText(req.params.id, 80);
    const lat = Number(req.body.latitude);
    const lng = Number(req.body.longitude);
    const accuracyM = req.body.accuracyM != null ? Number(req.body.accuracyM) : null;
    const heading = req.body.heading != null ? Number(req.body.heading) : null;
    const speedMps = req.body.speedMps != null ? Number(req.body.speedMps) : null;

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
      return;
    }

    const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId) as
      | Record<string, unknown>
      | undefined;
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    const user = req.authUser!;
    const allowed =
      req.isAdminSession || user.role === 'delivery_agent' || String(shipment.seller_id) === user.id;
    if (!allowed) {
      res.status(403).json({ error: 'Only assigned couriers, sellers, or admin can stream GPS coordinates.' });
      return;
    }

    if (String(shipment.status) === 'Delivered' || String(shipment.status) === 'Cancelled') {
      db.prepare('UPDATE shipments SET gps_active = 0 WHERE id = ?').run(shipmentId);
      res.status(400).json({ error: 'Live GPS tracking automatically stops once shipment is delivered or cancelled.' });
      return;
    }

    const recordedAt = new Date().toISOString();
    const gpsId = `gps-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    db.prepare(
      `INSERT INTO gps_locations (id, shipment_id, tracking_code, courier_id, latitude, longitude, accuracy_m, heading, speed_mps, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      gpsId,
      shipmentId,
      String(shipment.tracking_code),
      user.id,
      lat,
      lng,
      accuracyM,
      heading,
      speedMps,
      recordedAt
    );

    db.prepare('UPDATE shipments SET gps_active = 1, updated_at = ? WHERE id = ?').run(recordedAt, shipmentId);

    const ws = getWs();
    if (ws) {
      ws.broadcastTracking(
        String(shipment.tracking_code),
        'gps:update',
        {
          trackingCode: String(shipment.tracking_code),
          shipmentId,
          latitude: lat,
          longitude: lng,
          accuracyM,
          heading,
          speedMps,
          recordedAt,
          gpsActive: true,
        },
        true
      );
    }

    res.json({ ok: true, recordedAt });
  });

  app.post('/api/delivery/shipments/:id/toggle-gps', requireUser, (req: AuthedReq, res: Response) => {
    const shipmentId = sanitizeText(req.params.id, 80);
    const active = req.body.active ? 1 : 0;
    const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId) as
      | Record<string, unknown>
      | undefined;
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }
    const user = req.authUser!;
    if (!req.isAdminSession && user.role !== 'delivery_agent' && String(shipment.seller_id) !== user.id) {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    db.prepare('UPDATE shipments SET gps_active = ?, updated_at = ? WHERE id = ?').run(
      active,
      new Date().toISOString(),
      shipmentId
    );
    res.json({ ok: true, gpsActive: Boolean(active) });
  });

  app.patch('/api/admin/shipments/:id/assign', requireAdmin, (req: AuthedReq, res: Response) => {
    const shipmentId = sanitizeText(req.params.id, 80);
    const courierId = sanitizeText(req.body.courierId, 80) || 'agent-musa';
    const courierName = sanitizeText(req.body.courierName, 100) || 'Mega Store Express';
    const courierPhone = sanitizeText(req.body.courierPhone, 40) || '+234 805 771 2201';
    const estimatedDeliveryAt = sanitizeText(req.body.estimatedDeliveryAt, 60);
    const note = sanitizeText(req.body.note, 200);

    const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId) as
      | Record<string, unknown>
      | undefined;
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE shipments SET courier_id = ?, courier_name = ?, courier_phone = ?,
       estimated_delivery_at = COALESCE(NULLIF(?, ''), estimated_delivery_at), updated_at = ? WHERE id = ?`
    ).run(courierId, courierName, courierPhone, estimatedDeliveryAt, now, shipmentId);

    if (shipment.suborder_id) {
      db.prepare('UPDATE seller_suborders SET courier_id = ?, courier_name = ?, updated_at = ? WHERE id = ?').run(
        courierId,
        courierName,
        now,
        String(shipment.suborder_id)
      );
    }

    if (note) {
      db.prepare(
        `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
         VALUES (?, ?, ?, 'admin_dispatch_note', 'Courier Updated', ?, ?, 'admin', 'Mega Store Control', ?)`
      ).run(`te-${Date.now()}`, shipmentId, String(shipment.tracking_code), String(shipment.kogi_zone), note, now);
    }

    logAudit('owner', 'owner@megastore.com', 'shipment_assign', `Assigned ${courierName} to ${String(shipment.tracking_code)}`);
    res.json({ ok: true });
  });

  // ── 6. Affiliate Network: Plans, Links, Clicks, Payouts & Invites ────────
  app.get('/api/affiliate/dashboard', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const linksRaw = db
      .prepare(
        `SELECT al.*, p.name as product_name, p.price as product_price, p.image_url, p.seller_name
         FROM affiliate_links al
         JOIN products p ON p.id = al.product_id
         WHERE al.user_id = ?
         ORDER BY al.created_at DESC`
      )
      .all(user.id) as Array<Record<string, unknown>>;

    const commissionsRaw = db
      .prepare(
        `SELECT ac.*, p.name as product_name
         FROM affiliate_commissions ac
         LEFT JOIN products p ON p.id = ac.product_id
         WHERE ac.affiliate_user_id = ?
         ORDER BY ac.created_at DESC`
      )
      .all(user.id) as Array<Record<string, unknown>>;

    const clicks7dRaw = db
      .prepare(
        `SELECT substr(created_at, 1, 10) as day, COUNT(*) as c
         FROM referral_clicks WHERE affiliate_user_id = ?
         GROUP BY day ORDER BY day DESC LIMIT 7`
      )
      .all(user.id) as Array<{ day: string; c: number }>;

    const withdrawalsRaw = db
      .prepare("SELECT * FROM withdrawals WHERE seller_id = ? AND payout_type = 'affiliate' ORDER BY created_at DESC")
      .all(user.id) as Array<Record<string, unknown>>;

    const totalClicks =
      linksRaw.reduce((s, l) => s + Number(l.clicks_count || 0), 0) +
      (
        db
          .prepare('SELECT COUNT(*) as c FROM referral_clicks WHERE affiliate_user_id = ?')
          .get(user.id) as { c: number }
      ).c;

    const totalConversions = commissionsRaw.filter((c) => c.status !== 'reversed').length;
    const pendingTotal = Number(
      commissionsRaw
        .filter((c) => c.status === 'pending')
        .reduce((s, c) => s + Number(c.amount), 0)
        .toFixed(2)
    );
    const availableFromComm = Number(
      commissionsRaw
        .filter((c) => c.status === 'available' || c.status === 'approved')
        .reduce((s, c) => s + Number(c.amount), 0)
        .toFixed(2)
    );
    const paidTotal = Number(
      commissionsRaw
        .filter((c) => c.status === 'paid')
        .reduce((s, c) => s + Number(c.amount), 0)
        .toFixed(2)
    );
    const availableTotal = Number(Math.max(availableFromComm, Number(user.affiliate_earnings || 0)).toFixed(2));
    const conversionRate = totalClicks > 0 ? Number(((totalConversions / totalClicks) * 100).toFixed(1)) : 0;

    res.json({
      tier: user.affiliate_tier || (user.affiliate_fee_paid ? 'standard' : 'free'),
      affiliateCode: user.affiliate_code,
      affiliateFeePaid: Boolean(user.affiliate_fee_paid),
      metrics: {
        totalClicks,
        totalConversions,
        conversionRate,
        pendingTotal,
        availableTotal,
        paidTotal,
      },
      clicksSeries: clicks7dRaw.reverse(),
      links: linksRaw.map((l) => ({
        id: String(l.id),
        productId: String(l.product_id),
        productName: String(l.product_name),
        productPrice: Number(l.product_price),
        imageUrl: String(l.image_url),
        sellerName: String(l.seller_name),
        trackingCode: String(l.tracking_code),
        commissionPct: Number(l.commission_pct),
        status: String(l.status),
        clicksCount: Number(l.clicks_count || 0),
        conversionsCount: Number(l.conversions_count || 0),
        createdAt: String(l.created_at),
      })),
      commissions: commissionsRaw.map((c) => ({
        id: String(c.id),
        orderId: String(c.order_id),
        productId: String(c.product_id),
        productName: c.product_name ? String(c.product_name) : 'Marketplace Item',
        orderTotal: Number(c.order_total),
        commissionPct: Number(c.commission_pct),
        amount: Number(c.amount),
        status: String(c.status),
        createdAt: String(c.created_at),
        paidAt: c.paid_at ? String(c.paid_at) : undefined,
      })),
      withdrawals: withdrawalsRaw.map((w) => ({
        id: String(w.id),
        amount: Number(w.amount),
        bankDetails: String(w.bank_details),
        status: String(w.status),
        payoutMethod: String(w.payout_method || 'manual'),
        createdAt: String(w.created_at),
      })),
    });
  });

  app.post('/api/affiliate/links', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const productId = sanitizeText(req.body.productId, 80);
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown> | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (String(prod.seller_id) === user.id) {
      res.status(400).json({ error: 'Anti-self-referral rule: sellers cannot generate affiliate links for their own products.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM affiliate_links WHERE user_id = ? AND product_id = ?')
      .get(user.id, productId) as Record<string, unknown> | undefined;
    if (existing) {
      res.json({
        link: {
          id: String(existing.id),
          productId,
          trackingCode: String(existing.tracking_code),
          commissionPct: Number(existing.commission_pct),
        },
      });
      return;
    }

    const tier = String(user.affiliate_tier || 'free');
    const bonus = tier === 'premium' ? 3 : tier === 'standard' ? 1 : 0;
    const pct = Math.min(35, Number(prod.affiliate_commission_pct || 8) + bonus);
    const trackingCode = `${user.affiliate_code || 'MEGA'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const id = `alink-${Date.now()}`;

    db.prepare(
      `INSERT INTO affiliate_links (id, user_id, product_id, tracking_code, commission_pct, status, clicks_count, conversions_count, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', 0, 0, ?)`
    ).run(id, user.id, productId, trackingCode, pct, new Date().toISOString());

    res.status(201).json({ link: { id, productId, trackingCode, commissionPct: pct } });
  });

  app.post('/api/affiliate/track-click', (req: AuthedReq, res: Response) => {
    const code = sanitizeText(req.body.code, 40).toUpperCase();
    const productId = sanitizeText(req.body.productId, 80);
    if (!code) {
      res.json({ tracked: false });
      return;
    }

    const linkRow = db
      .prepare('SELECT id, user_id, product_id FROM affiliate_links WHERE UPPER(tracking_code) = ?')
      .get(code) as { id: string; user_id: string; product_id: string } | undefined;

    const ownerRow = linkRow
      ? { id: linkRow.user_id }
      : (db.prepare('SELECT id FROM users WHERE UPPER(affiliate_code) = ?').get(code) as { id: string } | undefined);

    if (!ownerRow) {
      res.json({ tracked: false });
      return;
    }

    if (req.authUser && req.authUser.id === ownerRow.id) {
      res.json({ tracked: false, reason: 'self_click_ignored' });
      return;
    }

    const ipHash = hashToken(String(req.ip || req.socket.remoteAddress || 'anon')).slice(0, 16);
    db.prepare(
      `INSERT INTO referral_clicks (id, affiliate_user_id, affiliate_code, product_id, link_id, visitor_ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(`rc-${Date.now()}-${Math.floor(Math.random() * 999)}`, ownerRow.id, code, productId || linkRow?.product_id || null, linkRow?.id || null, ipHash, new Date().toISOString());

    if (linkRow) {
      db.prepare('UPDATE affiliate_links SET clicks_count = clicks_count + 1 WHERE id = ?').run(linkRow.id);
    }

    res.json({ tracked: true });
  });

  app.get('/api/r/:code', (req: Request, res: Response) => {
    const code = sanitizeText(req.params.code, 40).toUpperCase();
    const linkRow = db
      .prepare('SELECT id, user_id, product_id FROM affiliate_links WHERE UPPER(tracking_code) = ?')
      .get(code) as { id: string; user_id: string; product_id: string } | undefined;
    const ownerRow = linkRow
      ? { id: linkRow.user_id }
      : (db.prepare('SELECT id FROM users WHERE UPPER(affiliate_code) = ?').get(code) as { id: string } | undefined);

    if (ownerRow) {
      const ipHash = hashToken(String(req.ip || 'anon')).slice(0, 16);
      db.prepare(
        `INSERT INTO referral_clicks (id, affiliate_user_id, affiliate_code, product_id, link_id, visitor_ip_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(`rc-${Date.now()}`, ownerRow.id, code, linkRow?.product_id || null, linkRow?.id || null, ipHash, new Date().toISOString());
      if (linkRow) {
        db.prepare('UPDATE affiliate_links SET clicks_count = clicks_count + 1 WHERE id = ?').run(linkRow.id);
      }
    }

    const dest = linkRow?.product_id
      ? `/?ref=${encodeURIComponent(code)}&pid=${encodeURIComponent(linkRow.product_id)}`
      : `/?ref=${encodeURIComponent(code)}`;
    res.redirect(302, dest);
  });

  app.post('/api/affiliate/plan/checkout', requireUser, async (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const planId = sanitizeText(req.body.planId, 40);
    const plan = db.prepare('SELECT * FROM affiliate_plans WHERE id = ?').get(planId) as
      | { id: string; name: string; tier: string; price: number; currency: string }
      | undefined;

    if (!plan) {
      res.status(404).json({ error: 'Affiliate plan not found.' });
      return;
    }

    // Free starter tier activates immediately
    if (plan.price <= 0 || plan.tier === 'free') {
      db.prepare("UPDATE users SET affiliate_tier = 'free', affiliate_fee_paid = 1 WHERE id = ?").run(user.id);
      res.json({ activated: true, tier: 'free', paymentRequired: false });
      return;
    }

    // Paid Standard / Premium tier requires verified Paystack payment
    const chargeKey = plan.tier === 'premium' ? 'affiliate_premium_fee' : 'affiliate_registration_fee';
    const charge = getChargeRow(db, chargeKey);
    const price = charge && charge.enabled ? Number(charge.amount) : Number(plan.price);
    const ref = `MSAFF-${user.id}-${plan.tier}-${Date.now()}`;

    db.prepare(
      `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, 'paystack', 'pending', ?)`
    ).run(`txn-${Date.now()}`, user.id, chargeKey, price, ref, new Date().toISOString());

    const paystackInit = await initializePaystackPayment({
      email: user.email,
      amountUsdOrMajor: price,
      reference: ref,
      callbackUrl: `${getAppBaseUrl(req)}/?aff_ref=${encodeURIComponent(ref)}&plan_id=${encodeURIComponent(plan.id)}`,
      metadata: { userId: user.id, planId: plan.id, tier: plan.tier },
    });

    if (!paystackInit.configured || !paystackInit.authorizationUrl) {
      res.status(503).json({
        configured: paystackInit.configured,
        reference: ref,
        error:
          paystackInit.error ||
          'Paystack is not configured yet. Paid affiliate membership upgrades require live Paystack verification.',
      });
      return;
    }

    res.json({
      activated: false,
      paymentRequired: true,
      reference: ref,
      authorizationUrl: paystackInit.authorizationUrl,
      amount: price,
    });
  });

  app.get('/api/affiliate/plan/verify/:reference', requireUser, async (req: AuthedReq, res: Response) => {
    const reference = sanitizeText(req.params.reference, 120);
    const txn = db
      .prepare('SELECT * FROM transactions WHERE reference = ? AND user_id = ?')
      .get(reference, req.authUser!.id) as Record<string, unknown> | undefined;
    if (!txn) {
      res.status(404).json({ error: 'Affiliate payment reference not found.' });
      return;
    }

    const verification = await verifyPaystackPayment(reference, Number(txn.amount));
    if (!verification.verified) {
      res.status(400).json({ verified: false, error: verification.error || 'Payment not verified by Paystack.' });
      return;
    }

    const tier = String(txn.type) === 'affiliate_premium_fee' ? 'premium' : 'standard';
    const now = new Date().toISOString();
    db.prepare("UPDATE transactions SET status = 'success' WHERE id = ?").run(String(txn.id));
    db.prepare("UPDATE users SET affiliate_fee_paid = 1, affiliate_tier = ?, affiliate_paid_at = ? WHERE id = ?").run(
      tier,
      now,
      req.authUser!.id
    );

    res.json({ verified: true, tier });
  });

  app.post('/api/affiliate/withdrawals', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const amount = Number(req.body.amount) || 0;
    const bankDetails = sanitizeText(req.body.bankDetails, 200);
    const bankCode = sanitizeText(req.body.bankCode, 20);
    const accountNumber = sanitizeText(req.body.accountNumber, 24);
    const accountName = sanitizeText(req.body.accountName, 100);

    const availableComm = (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount), 0) as total FROM affiliate_commissions WHERE affiliate_user_id = ? AND status IN ('available', 'approved')"
        )
        .get(user.id) as { total: number }
    ).total;

    const maxEligible = Math.max(availableComm, Number(user.affiliate_earnings || 0));
    if (amount <= 0 || amount > maxEligible) {
      res.status(400).json({ error: `Requested amount exceeds available affiliate commission balance (₦${maxEligible.toFixed(2)}).` });
      return;
    }
    if (!bankDetails && (!accountNumber || !accountName)) {
      res.status(400).json({ error: 'Bank payout destination is required.' });
      return;
    }

    const id = `wd-aff-${Date.now()}`;
    db.prepare(
      `INSERT INTO withdrawals (
        id, seller_id, seller_name, amount, bank_details, status, payout_type,
        bank_code, account_number, account_name, created_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', 'affiliate', ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      user.full_name,
      amount,
      bankDetails || `${accountName} · ${accountNumber}`,
      bankCode,
      accountNumber,
      accountName,
      new Date().toISOString()
    );

    createUserNotification(db, getWs(), {
      userId: 'owner',
      roleScope: 'admin',
      title: 'Affiliate Payout Request',
      message: `${user.full_name} requested ₦${amount.toFixed(2)} affiliate commission payout.`,
      type: 'info',
      relatedId: id,
    });

    res.status(201).json({ ok: true, id });
  });

  app.post('/api/admin/affiliate-invites', requireAdmin, async (req: AuthedReq, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const invitedName = sanitizeText(req.body.invitedName, 100) || 'Partner';
    const productIds = Array.isArray(req.body.productIds)
      ? req.body.productIds.map((p: unknown) => sanitizeText(p, 80)).filter(Boolean)
      : [];
    const commissionPctOverride = req.body.commissionPct ? Number(req.body.commissionPct) : null;

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid marketer email address is required.' });
      return;
    }

    const id = `ainv-${Date.now()}`;
    const token = generateOpaqueToken(16);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO affiliate_invites (id, email, invited_name, product_ids_json, commission_pct_override, token, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'sent', ?)`
    ).run(id, email, invitedName, JSON.stringify(productIds), commissionPctOverride, token, now);

    // If user already exists, pre-create product tracking links immediately
    const existingUser = db.prepare('SELECT id, affiliate_code FROM users WHERE LOWER(email) = ?').get(email) as
      | { id: string; affiliate_code: string | null }
      | undefined;

    if (existingUser) {
      for (const pid of productIds) {
        const prod = db.prepare('SELECT affiliate_commission_pct FROM products WHERE id = ?').get(pid) as
          | { affiliate_commission_pct: number }
          | undefined;
        if (prod) {
          const code = `${existingUser.affiliate_code || 'MEGA'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          db.prepare(
            `INSERT OR IGNORE INTO affiliate_links (id, user_id, product_id, tracking_code, commission_pct, status, clicks_count, conversions_count, created_at)
             VALUES (?, ?, ?, ?, ?, 'active', 0, 0, ?)`
          ).run(`alink-${Date.now()}-${Math.floor(Math.random() * 999)}`, existingUser.id, pid, code, commissionPctOverride || prod.affiliate_commission_pct, now);
        }
      }
      db.prepare("UPDATE affiliate_invites SET status = 'accepted' WHERE id = ?").run(id);
    }

    const joinUrl = `${getAppBaseUrl(req)}/?aff_invite=${encodeURIComponent(token)}`;
    const emailResult = await dispatchTransactionalEmail(db, {
      to: email,
      subject: 'Invitation: Join the Mega Store Verified Affiliate Network',
      template: 'affiliate_invite',
      html: buildMegaStoreEmailHtml({
        heading: `You're Invited to Mega Store Affiliates, ${invitedName}`,
        bodyLines: [
          'Mega Store has invited you to join our verified affiliate marketing network and earn automated commissions on Kogi State & nationwide orders.',
          productIds.length > 0
            ? `You have ${productIds.length} featured product(s) pre-assigned to your referral dashboard.`
            : 'Promote top-selling products with real-time click & conversion tracking.',
        ],
        highlightBox: commissionPctOverride ? `Commission Tier: ${commissionPctOverride}%` : 'Verified Affiliate Access',
        ctaLabel: 'Accept Invitation & Activate',
        ctaUrl: joinUrl,
      }),
    });

    res.status(201).json({ ok: true, id, emailResult });
  });

  app.post('/api/admin/affiliate-commissions/:id/status', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const nextStatus = sanitizeText(req.body.status, 30);
    if (!['pending', 'approved', 'available', 'paid', 'reversed'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid commission status.' });
      return;
    }

    const comm = db.prepare('SELECT * FROM affiliate_commissions WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!comm) {
      res.status(404).json({ error: 'Commission record not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE affiliate_commissions
       SET status = ?,
           approved_at = CASE WHEN ? IN ('approved','available') THEN COALESCE(approved_at, ?) ELSE approved_at END,
           paid_at = CASE WHEN ? = 'paid' THEN ? ELSE paid_at END
       WHERE id = ?`
    ).run(nextStatus, nextStatus, now, nextStatus, now, id);

    if (nextStatus === 'reversed' && comm.status !== 'reversed') {
      db.prepare('UPDATE users SET affiliate_earnings = MAX(0, affiliate_earnings - ?) WHERE id = ?').run(
        Number(comm.amount),
        String(comm.affiliate_user_id)
      );
    }

    logAudit('owner', 'owner@megastore.com', 'affiliate_commission_status', `${id} -> ${nextStatus}`);
    res.json({ ok: true });
  });

  app.patch('/api/admin/withdrawals/:id/process', requireAdmin, async (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const action = sanitizeText(req.body.action, 30); // 'paystack' | 'manual_paid' | 'reject'
    const adminNote = sanitizeText(req.body.adminNote, 200);

    const wd = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!wd) {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }

    if (action === 'reject') {
      db.prepare("UPDATE withdrawals SET status = 'rejected', admin_note = ? WHERE id = ?").run(adminNote, id);
      createUserNotification(db, getWs(), {
        userId: String(wd.seller_id),
        roleScope: String(wd.payout_type || 'seller'),
        title: 'Withdrawal Request Rejected',
        message: adminNote || `Your withdrawal request #${id} could not be processed.`,
        type: 'warning',
      });
      res.json({ ok: true, status: 'rejected' });
      return;
    }

    let method = 'manual';
    let transferRef = sanitizeText(req.body.reference, 80) || `MANPAY-${Date.now()}`;
    let recipientCode = '';

    if (action === 'paystack') {
      if (!isPaystackConfigured()) {
        res.status(503).json({
          error: 'PAYSTACK_SECRET_KEY is not configured. Add it in Secrets or use Manual Verified Payout.',
        });
        return;
      }
      if (!wd.bank_code || !wd.account_number || !wd.account_name) {
        res.status(400).json({
          error: 'Paystack transfer requires bank code, account number, and account name on the withdrawal record.',
        });
        return;
      }
      const trf = await initiatePaystackPayoutTransfer({
        accountName: String(wd.account_name),
        accountNumber: String(wd.account_number),
        bankCode: String(wd.bank_code),
        amountMajor: Number(wd.amount),
        reference: `MSWD-${id}-${Date.now()}`,
        reason: `Mega Store ${String(wd.payout_type || 'seller')} payout`,
      });
      if (!trf.initiated) {
        res.status(400).json({ error: trf.error || 'Paystack transfer failed.' });
        return;
      }
      method = 'paystack';
      transferRef = trf.reference || transferRef;
      recipientCode = trf.recipientCode || '';
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE withdrawals
       SET status = 'paid', payout_method = ?, paystack_recipient_code = ?, paystack_transfer_ref = ?, admin_note = ?
       WHERE id = ?`
    ).run(method, recipientCode, transferRef, adminNote, id);

    if (wd.payout_type === 'affiliate') {
      db.prepare('UPDATE users SET affiliate_earnings = MAX(0, affiliate_earnings - ?) WHERE id = ?').run(
        Number(wd.amount),
        String(wd.seller_id)
      );
      db.prepare(
        "UPDATE affiliate_commissions SET status = 'paid', paid_at = ? WHERE affiliate_user_id = ? AND status IN ('available', 'approved')"
      ).run(now, String(wd.seller_id));
    } else {
      db.prepare('UPDATE users SET seller_earnings = MAX(0, seller_earnings - ?) WHERE id = ?').run(
        Number(wd.amount),
        String(wd.seller_id)
      );
    }

    db.prepare(
      `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'success', ?)`
    ).run(
      `txn-${Date.now()}`,
      String(wd.seller_id),
      wd.payout_type === 'affiliate' ? 'affiliate_payout' : 'seller_payout',
      Number(wd.amount),
      transferRef,
      method,
      now
    );

    createUserNotification(db, getWs(), {
      userId: String(wd.seller_id),
      roleScope: String(wd.payout_type || 'seller'),
      title: 'Payout Sent!',
      message: `Your ₦${Number(wd.amount).toFixed(2)} payout has been completed (${method.toUpperCase()} · Ref: ${transferRef}).`,
      type: 'success',
    });

    logAudit('owner', 'owner@megastore.com', 'withdrawal_paid', `${id} paid via ${method} (${transferRef})`);
    res.json({ ok: true, status: 'paid', reference: transferRef });
  });

  // ── 7. Admin Revenue & Charges Configuration + Analytics + CSV ───────────
  app.get('/api/admin/charges', requireAdmin, (_req: AuthedReq, res: Response) => {
    res.json(getPublicMarketplaceBundle(db));
  });

  app.put('/api/admin/charges', requireAdmin, (req: AuthedReq, res: Response) => {
    const charges = Array.isArray(req.body.charges) ? req.body.charges : [];
    const now = new Date().toISOString();

    const upd = db.prepare(
      `UPDATE platform_charges
       SET enabled = ?, mode = ?, amount = ?, currency = ?, min_amount = ?, max_amount = ?, applies_when = ?, updated_at = ?
       WHERE key = ?`
    );

    for (const c of charges) {
      const key = sanitizeText(c.key, 60);
      if (!key) continue;
      upd.run(
        c.enabled ? 1 : 0,
        c.mode === 'fixed' ? 'fixed' : 'percent',
        Math.max(0, Number(c.amount) || 0),
        sanitizeText(c.currency, 8) || 'NGN',
        Math.max(0, Number(c.minAmount) || 0),
        Math.max(0, Number(c.maxAmount) || 0),
        sanitizeText(c.appliesWhen, 60) || 'always',
        now,
        key
      );

      // Sync linked settings & plans cleanly
      if (key === 'seller_commission') {
        db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('platform_commission_pct', ?)").run(
          String(Number(c.amount) || 10)
        );
      } else if (key === 'affiliate_registration_fee') {
        db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('affiliate_activation_fee', ?)").run(
          String(Number(c.amount) || 15)
        );
        db.prepare("UPDATE affiliate_plans SET price = ? WHERE tier = 'standard'").run(Math.max(0, Number(c.amount) || 15));
      } else if (key === 'affiliate_premium_fee') {
        db.prepare("UPDATE affiliate_plans SET price = ? WHERE tier = 'premium'").run(Math.max(0, Number(c.amount) || 39));
      }
    }

    if (Array.isArray(req.body.deliveryZones)) {
      const updZ = db.prepare('UPDATE delivery_zones SET base_fee = ?, per_kg_fee = ?, eta = ?, is_active = ? WHERE id = ?');
      for (const z of req.body.deliveryZones) {
        updZ.run(
          Math.max(0, Number(z.deliveryFee) || 0),
          Math.max(0, Number(z.perKgFee) || 0.5),
          sanitizeText(z.eta, 60) || 'Same Day',
          z.isActive !== false ? 1 : 0,
          sanitizeText(z.id, 40)
        );
      }
    }

    logAudit('owner', 'owner@megastore.com', 'charges_updated', 'Updated platform fee schedule & delivery zones.');
    res.json({ ok: true, ...getPublicMarketplaceBundle(db) });
  });

  app.get('/api/admin/revenue-report', requireAdmin, (req: AuthedReq, res: Response) => {
    const from = sanitizeText(req.query.from, 40) || '2000-01-01';
    const to = sanitizeText(req.query.to, 40) || '2099-12-31';
    const format = sanitizeText(req.query.format, 10);

    const orders = db
      .prepare("SELECT * FROM orders WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ? AND status != 'Cancelled' ORDER BY created_at DESC")
      .all(from, to) as Array<Record<string, unknown>>;

    const txns = db
      .prepare('SELECT * FROM transactions WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ? ORDER BY created_at DESC')
      .all(from, to) as Array<Record<string, unknown>>;

    const grossSales = Number(orders.reduce((s, o) => s + Number(o.subtotal || 0), 0).toFixed(2));
    const sellerCommissionRevenue = Number(orders.reduce((s, o) => s + Number(o.platform_share_total || 0), 0).toFixed(2));
    const customerServiceFees = Number(orders.reduce((s, o) => s + Number(o.platform_service_fee || 0), 0).toFixed(2));
    const deliveryFees = Number(orders.reduce((s, o) => s + Number(o.delivery_fee || 0), 0).toFixed(2));
    const processorFees = Number(orders.reduce((s, o) => s + Number(o.payment_processor_fee || 0), 0).toFixed(2));

    const affiliateMembershipRevenue = Number(
      txns
        .filter((t) => ['affiliate_fee', 'affiliate_registration_fee', 'affiliate_premium_fee'].includes(String(t.type)) && t.status === 'success')
        .reduce((s, t) => s + Number(t.amount || 0), 0)
        .toFixed(2)
    );

    const adRevenueFromBanners = (
      db
        .prepare('SELECT COALESCE(SUM(fee_paid), 0) as total FROM ad_banners WHERE substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?')
        .get(from, to) as { total: number }
    ).total;
    const adRevenueFromCampaigns = (
      db
        .prepare("SELECT COALESCE(SUM(budget), 0) as total FROM ad_campaigns WHERE status = 'approved' AND substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?")
        .get(from, to) as { total: number }
    ).total;
    const advertisingRevenue = Number((adRevenueFromBanners + adRevenueFromCampaigns).toFixed(2));

    const affiliateCommissionsTotal = Number(orders.reduce((s, o) => s + Number(o.affiliate_commission_total || 0), 0).toFixed(2));
    const affiliatePayoutsPaid = Number(
      txns
        .filter((t) => t.type === 'affiliate_payout' && t.status === 'success')
        .reduce((s, t) => s + Number(t.amount || 0), 0)
        .toFixed(2)
    );
    const sellerEarningsNet = Number(Math.max(0, grossSales - sellerCommissionRevenue - affiliateCommissionsTotal).toFixed(2));
    const platformTotalRevenue = Number(
      (sellerCommissionRevenue + customerServiceFees + affiliateMembershipRevenue + advertisingRevenue).toFixed(2)
    );

    // Charge-by-charge generated breakdown
    const chargeBreakdown = [
      { key: 'customer_service_fee', label: 'Customer Platform / Service Fee', generated: customerServiceFees },
      { key: 'delivery_fee', label: 'Delivery Fees Collected', generated: deliveryFees },
      { key: 'seller_commission', label: 'Seller Commission Revenue', generated: sellerCommissionRevenue },
      { key: 'affiliate_registration_fee', label: 'Affiliate Memberships (Std + Pro)', generated: affiliateMembershipRevenue },
      { key: 'advertising_revenue', label: 'Sponsored & Banner Advertising Revenue', generated: advertisingRevenue },
      { key: 'payment_processor_fee', label: 'Paystack Processor Fees (Separate)', generated: processorFees },
    ];

    if (format === 'csv') {
      const csvRows = [
        ['Category', 'Record ID', 'User / Customer', 'Amount (NGN)', 'Status', 'Gateway', 'Date'].join(','),
        ...orders.map((o) =>
          [
            'Order',
            String(o.id),
            `"${String(o.customer_name).replace(/"/g, '""')}"`,
            Number(o.total).toFixed(2),
            String(o.payment_status),
            String(o.payment_method),
            String(o.created_at),
          ].join(',')
        ),
        ...txns.map((t) =>
          [
            String(t.type),
            String(t.id),
            String(t.user_id || 'guest'),
            Number(t.amount).toFixed(2),
            String(t.status),
            String(t.gateway),
            String(t.created_at),
          ].join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="mega-store-revenue-${from}-to-${to}.csv"`);
      res.send(csvRows.join('\n'));
      return;
    }

    res.json({
      range: { from, to },
      summary: {
        grossSales,
        platformTotalRevenue,
        totalPlatformRevenue: platformTotalRevenue,
        customerServiceFees,
        deliveryFees,
        sellerCommissionRevenue,
        affiliateMembershipRevenue,
        advertisingRevenue,
        adRevenue: advertisingRevenue,
        processorFees,
        paymentProcessorFees: processorFees,
        sellerEarningsNet,
        sellerNetEarnings: sellerEarningsNet,
        affiliateCommissionsTotal,
        affiliatePayoutsPaid,
      },
      chargeBreakdown,
      paymentRecords: txns.slice(0, 80),
      records: txns.slice(0, 80),
    });
  });

  // ── 8. Flash Announcements CMS & Safe Image Upload ───────────────────────
  app.post('/api/admin/media/upload', requireAdmin, (req: AuthedReq, res: Response) => {
    const check = inspectProfileImageDataUrl(String(req.body.imageDataUrl || ''), 5 * 1024 * 1024);
    if (!check.ok || !check.buffer || !check.ext) {
      res.status(400).json({ error: check.error || 'Unsupported image upload.' });
      return;
    }
    fs.mkdirSync(ANNOUNCEMENT_MEDIA_ROOT, { recursive: true });
    const filename = `media-${Date.now()}-${generateOpaqueToken(5)}.${check.ext}`;
    const dest = path.resolve(ANNOUNCEMENT_MEDIA_ROOT, filename);
    if (!dest.startsWith(ANNOUNCEMENT_MEDIA_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid target path.' });
      return;
    }
    fs.writeFileSync(dest, check.buffer);
    res.status(201).json({ imageUrl: `/api/media/announcements/${encodeURIComponent(filename)}` });
  });

  app.get('/api/media/announcements/:filename', (req: Request, res: Response) => {
    const filename = sanitizeText(req.params.filename, 140);
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(ANNOUNCEMENT_MEDIA_ROOT, filename);
    if (!resolved.startsWith(ANNOUNCEMENT_MEDIA_ROOT + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    res.setHeader('Content-Type', ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  app.get('/api/admin/announcements', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db.prepare('SELECT * FROM flash_announcements ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      announcements: rows.map((a) => ({
        id: String(a.id),
        headline: String(a.headline),
        content: String(a.content),
        imageUrl: String(a.image_url || ''),
        ctaLabel: String(a.cta_label || ''),
        ctaUrl: String(a.cta_url || ''),
        audience: String(a.audience || 'all'),
        placement: String(a.placement || 'top_banner'),
        publishAt: String(a.publish_at),
        expiryAt: a.expiry_at ? String(a.expiry_at) : '',
        maxImpressionsPerUser: Number(a.max_impressions_per_user || 3),
        isActive: Boolean(a.is_active),
        createdAt: String(a.created_at),
      })),
    });
  });

  app.post('/api/admin/announcements', requireAdmin, (req: AuthedReq, res: Response) => {
    const headline = sanitizeText(req.body.headline, 140);
    const content = sanitizeText(req.body.content, 600);
    if (!headline || !content) {
      res.status(400).json({ error: 'Headline and announcement content are required.' });
      return;
    }
    const id = `ann-${Date.now()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO flash_announcements (id, headline, content, image_url, cta_label, cta_url, audience, placement, publish_at, expiry_at, max_impressions_per_user, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      headline,
      content,
      sanitizeText(req.body.imageUrl, 300),
      sanitizeText(req.body.ctaLabel, 60),
      sanitizeText(req.body.ctaUrl, 300),
      sanitizeText(req.body.audience, 30) || 'all',
      sanitizeText(req.body.placement, 30) || 'top_banner',
      sanitizeText(req.body.publishAt, 60) || now,
      sanitizeText(req.body.expiryAt, 60) || null,
      Math.max(1, Math.min(20, Number(req.body.maxImpressionsPerUser) || 3)),
      req.body.isActive !== false ? 1 : 0,
      now
    );
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/admin/announcements/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT * FROM flash_announcements WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    db.prepare(
      `UPDATE flash_announcements
       SET headline = ?, content = ?, image_url = ?, cta_label = ?, cta_url = ?, audience = ?, placement = ?,
           publish_at = ?, expiry_at = ?, max_impressions_per_user = ?, is_active = ?
       WHERE id = ?`
    ).run([
      String(sanitizeText(req.body.headline, 140) || String(existing.headline)),
      String(sanitizeText(req.body.content, 600) || String(existing.content)),
      req.body.imageUrl !== undefined ? String(sanitizeText(req.body.imageUrl, 300)) : String(existing.image_url || ''),
      req.body.ctaLabel !== undefined ? String(sanitizeText(req.body.ctaLabel, 60)) : String(existing.cta_label || ''),
      req.body.ctaUrl !== undefined ? String(sanitizeText(req.body.ctaUrl, 300)) : String(existing.cta_url || ''),
      String(sanitizeText(req.body.audience, 30) || String(existing.audience)),
      String(sanitizeText(req.body.placement, 30) || String(existing.placement)),
      String(sanitizeText(req.body.publishAt, 60) || String(existing.publish_at)),
      req.body.expiryAt !== undefined ? (sanitizeText(req.body.expiryAt, 60) || null) : existing.expiry_at,
      Math.max(1, Math.min(20, Number(req.body.maxImpressionsPerUser ?? existing.max_impressions_per_user))),
      req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active),
      id
    ] as any);
    res.json({ ok: true });
  });

  app.delete('/api/admin/announcements/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    db.prepare('DELETE FROM flash_announcements WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  // ── 9. Advertising Banners, Events & Analytics ID Integrations ───────────
  app.get('/api/admin/advertising', requireAdmin, (_req: AuthedReq, res: Response) => {
    const banners = db.prepare('SELECT * FROM ad_banners ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      banners: banners.map((b) => ({
        id: String(b.id),
        title: String(b.title),
        subtitle: String(b.subtitle || ''),
        imageUrl: String(b.image_url || ''),
        ctaLabel: String(b.cta_label || 'Shop Now'),
        targetUrl: String(b.target_url || ''),
        placement: String(b.placement),
        sellerId: b.seller_id ? String(b.seller_id) : undefined,
        packageType: String(b.package_type),
        feePaid: Number(b.fee_paid || 0),
        impressions: Number(b.impressions || 0),
        clicks: Number(b.clicks || 0),
        isActive: Boolean(b.is_active),
        expiresAt: b.expires_at ? String(b.expires_at) : '',
        createdAt: String(b.created_at),
      })),
      integrations: getSafeMarketingIntegrations(db),
    });
  });

  app.post('/api/admin/ad-banners', requireAdmin, (req: AuthedReq, res: Response) => {
    const title = sanitizeText(req.body.title, 120);
    if (!title) {
      res.status(400).json({ error: 'Banner title is required.' });
      return;
    }
    const id = `ban-${Date.now()}`;
    db.prepare(
      `INSERT INTO ad_banners (id, title, subtitle, image_url, cta_label, target_url, placement, seller_id, package_type, fee_paid, is_active, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      title,
      sanitizeText(req.body.subtitle, 240),
      sanitizeText(req.body.imageUrl, 300),
      sanitizeText(req.body.ctaLabel, 60) || 'Shop Now',
      sanitizeText(req.body.targetUrl, 300),
      sanitizeText(req.body.placement, 40) || 'homepage_banner',
      sanitizeText(req.body.sellerId, 80) || 'owner',
      sanitizeText(req.body.packageType, 40) || 'promotional_banner',
      Math.max(0, Number(req.body.feePaid) || 0),
      req.body.isActive !== false ? 1 : 0,
      sanitizeText(req.body.expiresAt, 60) || new Date(Date.now() + 30 * 86400000).toISOString(),
      new Date().toISOString()
    );
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/admin/ad-banners/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    db.prepare('DELETE FROM ad_banners WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  app.post('/api/ads/event', (req: AuthedReq, res: Response) => {
    const adType = req.body.adType === 'campaign' ? 'campaign' : 'banner';
    const adId = sanitizeText(req.body.adId, 80);
    const eventType = req.body.eventType === 'click' ? 'click' : 'impression';
    if (!adId) {
      res.json({ ok: false });
      return;
    }

    db.prepare('INSERT INTO ad_events (id, ad_type, ad_id, event_type, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      `aev-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      adType,
      adId,
      eventType,
      req.authUser?.id || null,
      new Date().toISOString()
    );

    if (adType === 'banner') {
      const col = eventType === 'click' ? 'clicks' : 'impressions';
      db.prepare(`UPDATE ad_banners SET ${col} = ${col} + 1 WHERE id = ?`).run(adId);
    } else {
      const col = eventType === 'click' ? 'clicks' : 'impressions';
      db.prepare(`UPDATE ad_campaigns SET ${col} = ${col} + 1 WHERE id = ?`).run(adId);
    }

    res.json({ ok: true });
  });

  app.put('/api/admin/marketing-integrations', requireAdmin, (req: AuthedReq, res: Response) => {
    const adsensePubId = sanitizeText(req.body.adsensePubId, 40);
    const adsenseSlotId = sanitizeText(req.body.adsenseSlotId, 40);
    const adsenseApproved = req.body.adsenseApproved ? 1 : 0;
    const metaPixelId = sanitizeText(req.body.metaPixelId, 40);
    const ga4Id = sanitizeText(req.body.ga4Id, 40);
    const gtmId = sanitizeText(req.body.gtmId, 40);

    if (adsensePubId && !/^ca-pub-\d{10,20}$/.test(adsensePubId)) {
      res.status(400).json({ error: 'Google AdSense Publisher ID must match ca-pub-XXXXXXXXXXXXXXXX.' });
      return;
    }
    if (adsenseSlotId && !/^\d{6,20}$/.test(adsenseSlotId)) {
      res.status(400).json({ error: 'Google AdSense Slot ID must be numeric.' });
      return;
    }
    if (metaPixelId && !/^\d{8,20}$/.test(metaPixelId)) {
      res.status(400).json({ error: 'Meta Pixel ID must be numeric (8-20 digits).' });
      return;
    }
    if (ga4Id && !/^G-[A-Z0-9]{6,15}$/.test(ga4Id)) {
      res.status(400).json({ error: 'GA4 Measurement ID must match G-XXXXXXXXXX.' });
      return;
    }
    if (gtmId && !/^GTM-[A-Z0-9]{5,12}$/.test(gtmId)) {
      res.status(400).json({ error: 'Google Tag Manager ID must match GTM-XXXXXXX.' });
      return;
    }

    db.prepare(
      `INSERT OR REPLACE INTO marketing_integrations
       (id, adsense_pub_id, adsense_slot_id, adsense_approved, meta_pixel_id, ga4_id, gtm_id, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?, ?, ?)`
    ).run(adsensePubId, adsenseSlotId, adsenseApproved, metaPixelId, ga4Id, gtmId, new Date().toISOString());

    logAudit('owner', 'owner@megastore.com', 'marketing_integrations', 'Updated AdSense/Pixel/GA4/GTM IDs.');
    res.json({ ok: true, integrations: getSafeMarketingIntegrations(db) });
  });

  // ── 10. Email Campaigns, Queue & Unsubscribe ─────────────────────────────
  app.get('/api/admin/email-campaigns', requireAdmin, (_req: AuthedReq, res: Response) => {
    const campaigns = db.prepare('SELECT * FROM email_campaigns ORDER BY created_at DESC').all() as Array<
      Record<string, unknown>
    >;
    const queue = db.prepare('SELECT * FROM email_queue ORDER BY created_at DESC LIMIT 80').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      campaigns: campaigns.map((c) => ({
        id: String(c.id),
        subject: String(c.subject),
        heading: String(c.heading),
        bodyText: String(c.body_text),
        imageUrl: String(c.image_url || ''),
        ctaLabel: String(c.cta_label || ''),
        ctaUrl: String(c.cta_url || ''),
        audience: String(c.audience),
        status: String(c.status),
        sentCount: Number(c.sent_count || 0),
        failedCount: Number(c.failed_count || 0),
        createdAt: String(c.created_at),
      })),
      queue: queue.map((q) => ({
        id: String(q.id),
        recipientEmail: String(q.recipient_email),
        subject: String(q.subject),
        template: String(q.template),
        status: String(q.status),
        retryCount: Number(q.retry_count || 0),
        lastError: String(q.last_error || ''),
        createdAt: String(q.created_at),
        sentAt: q.sent_at ? String(q.sent_at) : undefined,
      })),
    });
  });

  app.post('/api/admin/email-campaigns', requireAdmin, async (req: AuthedReq, res: Response) => {
    const subject = sanitizeText(req.body.subject, 160);
    const heading = sanitizeText(req.body.heading, 160) || subject;
    const bodyText = sanitizeText(req.body.bodyText, 3000);
    const imageUrl = sanitizeText(req.body.imageUrl, 300);
    const ctaLabel = sanitizeText(req.body.ctaLabel, 60);
    const ctaUrl = sanitizeText(req.body.ctaUrl, 300) || getAppBaseUrl(req);
    const audience = sanitizeText(req.body.audience, 30) || 'all';
    const sendNow = req.body.sendNow !== false;

    if (!subject || !bodyText) {
      res.status(400).json({ error: 'Campaign subject and message body are required.' });
      return;
    }

    const campaignId = `cmp-${Date.now()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO email_campaigns (id, subject, heading, body_text, image_url, cta_label, cta_url, audience, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(campaignId, subject, heading, bodyText, imageUrl, ctaLabel, ctaUrl, audience, sendNow ? 'queued' : 'draft', now);

    let queuedCount = 0;
    if (sendNow) {
      const recipients = db
        .prepare("SELECT id, email, full_name, role, unsubscribe_token FROM users WHERE email_opt_out = 0 AND id != 'owner'")
        .all() as Array<{ id: string; email: string; full_name: string; role: string; unsubscribe_token: string | null }>;

      const filtered = recipients.filter((r) => {
        if (audience === 'sellers') return r.role === 'seller' || r.role === 'both';
        if (audience === 'affiliates') return r.role === 'affiliate' || r.role === 'both';
        if (audience === 'buyers') return r.role === 'buyer';
        return true;
      });

      const baseUrl = getAppBaseUrl(req);
      for (const r of filtered) {
        let tok = r.unsubscribe_token;
        if (!tok) {
          tok = generateOpaqueToken(16);
          db.prepare('UPDATE users SET unsubscribe_token = ? WHERE id = ?').run(tok, r.id);
        }
        const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(tok)}`;
        const html = buildMegaStoreEmailHtml({
          heading,
          bodyLines: [`Hi ${r.full_name},`, ...bodyText.split('\n').filter(Boolean)],
          imageUrl: imageUrl && imageUrl.startsWith('/') ? `${baseUrl}${imageUrl}` : imageUrl,
          ctaLabel: ctaLabel || 'Explore Mega Store',
          ctaUrl,
          unsubscribeUrl,
        });
        enqueueEmail(db, {
          to: r.email,
          userId: r.id,
          subject,
          template: 'admin_campaign',
          html,
          campaignId,
          isPromotional: true,
        });
        queuedCount += 1;
      }

      // Immediately process first batch
      await processEmailQueueBatch(db, 20);
      db.prepare("UPDATE email_campaigns SET status = 'processing' WHERE id = ?").run(campaignId);
    }

    res.status(201).json({ ok: true, id: campaignId, queuedCount });
  });

  app.get('/api/email/unsubscribe', (req: Request, res: Response) => {
    const token = sanitizeText(req.query.token, 128);
    if (!token) {
      res.status(400).send('<h2>Invalid unsubscribe link.</h2>');
      return;
    }
    const row = db.prepare('SELECT id, email FROM users WHERE unsubscribe_token = ?').get(token) as
      | { id: string; email: string }
      | undefined;
    if (row) {
      db.prepare('UPDATE users SET email_opt_out = 1 WHERE id = ?').run(row.id);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`
      <!doctype html>
      <html>
        <body style="font-family:Inter,sans-serif;background:#F4F6F9;color:#172033;padding:40px 16px;text-align:center;">
          <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:32px;">
            <div style="font-size:22px;font-weight:800;color:#102B50;margin-bottom:8px;">MEGA <span style="color:#F58220;">STORE</span></div>
            <h1 style="font-size:20px;color:#102B50;">Unsubscribed Successfully</h1>
            <p style="font-size:14px;color:#64748B;line-height:1.6;">You have been unsubscribed from promotional marketing emails. Essential order tracking and account verification emails remain active.</p>
            <a href="/" style="display:inline-block;margin-top:16px;padding:10px 22px;background:#F58220;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:700;">Return to Mega Store</a>
          </div>
        </body>
      </html>
    `);
  });

  app.patch('/api/account/email-preferences', requireUser, (req: AuthedReq, res: Response) => {
    const optOut = req.body.emailOptOut ? 1 : 0;
    db.prepare('UPDATE users SET email_opt_out = ? WHERE id = ?').run(optOut, req.authUser!.id);
    res.json({ ok: true, emailOptOut: Boolean(optOut) });
  });

  // ── 11. Product Search, Filter, Sort & Pagination ─────────────────────────
  app.get('/api/products', (req: Request, res: Response) => {
    const q = sanitizeText(req.query.q, 100).toLowerCase();
    const category = sanitizeText(req.query.category, 60).toLowerCase();
    const subcategory = sanitizeText(req.query.subcategory, 60).toLowerCase();
    const brand = sanitizeText(req.query.brand, 60).toLowerCase();
    const minPrice = req.query.minPrice != null ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice != null ? Number(req.query.maxPrice) : null;
    const minRating = req.query.minRating != null ? Number(req.query.minRating) : null;
    const sort = sanitizeText(req.query.sort, 30) || 'featured';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

    let rows = db
      .prepare(
        `SELECT p.*, COALESCE(u.seller_verified, 0) as seller_verified
         FROM products p LEFT JOIN users u ON u.id = p.seller_id`
      )
      .all() as Array<Record<string, unknown>>;

    rows = rows.filter((r) => {
      if (q) {
        const hay = `${String(r.name)} ${String(r.brand)} ${String(r.category)} ${String(r.description)} ${String(r.sku || '')} ${String(r.tags_json || '')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (category && category !== 'all') {
        if (!String(r.category).toLowerCase().includes(category) && !(r.subcategory && String(r.subcategory).toLowerCase().includes(category))) {
          return false;
        }
      }
      if (subcategory && String(r.subcategory || '').toLowerCase() !== subcategory) return false;
      if (brand && String(r.brand).toLowerCase() !== brand) return false;
      const p = Number(r.price);
      if (minPrice != null && Number.isFinite(minPrice) && p < minPrice) return false;
      if (maxPrice != null && Number.isFinite(maxPrice) && p > maxPrice) return false;
      if (minRating != null && Number.isFinite(minRating) && Number(r.rating) < minRating) return false;
      return true;
    });

    rows.sort((a, b) => {
      if (sort === 'price_asc') return Number(a.price) - Number(b.price);
      if (sort === 'price_desc') return Number(b.price) - Number(a.price);
      if (sort === 'rating') return Number(b.rating) - Number(a.rating);
      if (sort === 'best_selling') return Number(b.sales_count || 0) - Number(a.sales_count || 0);
      if (sort === 'newest') return String(b.created_at).localeCompare(String(a.created_at));
      return Number(b.is_sponsored || 0) - Number(a.is_sponsored || 0) || Number(b.sales_count || 0) - Number(a.sales_count || 0);
    });

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = rows.slice((page - 1) * limit, page * limit);
    res.json({
      items: sliced,
      total,
      page,
      limit,
      totalPages,
    });
  });

  // ── 12. Categories Management (Unlimited + Reorder + Image Upload) ──────
  app.get('/api/categories', (req: Request, res: Response) => {
    const includeInactive = req.query.all === '1';
    const rows = (
      db
        .prepare(
          includeInactive
            ? 'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
            : 'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
        )
        .all() as Array<Record<string, unknown>>
    ).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      slug: String(c.slug),
      parentId: c.parent_id ? String(c.parent_id) : null,
      imageUrl: String(c.image_url || ''),
      description: String(c.description || ''),
      sortOrder: Number(c.sort_order || 0),
      isActive: Boolean(c.is_active),
      createdAt: String(c.created_at),
    }));
    res.json({ categories: rows });
  });

  app.post('/api/admin/categories', requireAdmin, (req: AuthedReq, res: Response) => {
    const name = sanitizeText(req.body.name, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slugBase = (sanitizeText(req.body.slug, 80) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const slug = `${slugBase || 'cat'}-${Math.floor(10 + Math.random() * 89)}`;
    const parentId = req.body.parentId ? sanitizeText(req.body.parentId, 80) : null;
    let imageUrl = sanitizeText(req.body.imageUrl, 300);
    if (typeof req.body.imageDataUrl === 'string' && req.body.imageDataUrl.startsWith('data:')) {
      const check = validateSafeUploadDataUrl(req.body.imageDataUrl, 2_000_000);
      if (!check.ok) {
        res.status(400).json({ error: check.error || 'Invalid category image.' });
        return;
      }
      imageUrl = req.body.imageDataUrl;
    }
    const id = `cat-${Date.now()}`;
    const now = new Date().toISOString();
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM categories').get() as { m: number };
    const sortOrder = req.body.sortOrder != null ? Number(req.body.sortOrder) : maxOrderRow.m + 1;

    db.prepare(
      `INSERT INTO categories (id, name, slug, parent_id, image_url, description, sort_order, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      slug,
      parentId,
      imageUrl,
      sanitizeText(req.body.description, 300),
      sortOrder,
      req.body.isActive !== false ? 1 : 0,
      now
    );
    logAudit('owner', 'owner@megastore.com', 'category_create', `Created category ${name}`);
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/admin/categories/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    let imageUrl = req.body.imageUrl !== undefined ? sanitizeText(req.body.imageUrl, 300) : String(existing.image_url || '');
    if (typeof req.body.imageDataUrl === 'string' && req.body.imageDataUrl.startsWith('data:')) {
      const check = validateSafeUploadDataUrl(req.body.imageDataUrl, 2_000_000);
      if (!check.ok) {
        res.status(400).json({ error: check.error || 'Invalid category image.' });
        return;
      }
      imageUrl = req.body.imageDataUrl;
    }

    db.prepare(
      `UPDATE categories SET name = ?, parent_id = ?, image_url = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?`
    ).run(
      sanitizeText(req.body.name, 80) || String(existing.name),
      req.body.parentId !== undefined ? (req.body.parentId ? sanitizeText(req.body.parentId, 80) : null) : (existing.parent_id ? String(existing.parent_id) : null),
      imageUrl,
      req.body.description !== undefined ? sanitizeText(req.body.description, 300) : String(existing.description || ''),
      req.body.sortOrder != null ? Number(req.body.sortOrder) : Number(existing.sort_order),
      req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active),
      id
    );
    res.json({ ok: true });
  });

  app.post('/api/admin/categories/reorder', requireAdmin, (req: AuthedReq, res: Response) => {
    const orderedIds = Array.isArray(req.body.orderedIds) ? req.body.orderedIds : [];
    const upd = db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
    orderedIds.forEach((cid: unknown, idx: number) => {
      upd.run(idx + 1, sanitizeText(cid, 80));
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    db.prepare('DELETE FROM categories WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  // ── 13. Promotions, Flash Sales, BOGO, Buy 2 Get 1 & Coupons ────────────
  app.get('/api/promotions/active', (_req: Request, res: Response) => {
    const nowIso = new Date().toISOString();
    const rows = db
      .prepare('SELECT * FROM promotions WHERE is_active = 1 AND start_at <= ? AND end_at >= ? ORDER BY created_at DESC')
      .all(nowIso, nowIso) as Array<Record<string, unknown>>;
    res.json({
      promotions: rows.map((p) => ({
        id: String(p.id),
        title: String(p.title),
        subtitle: String(p.subtitle || ''),
        type: String(p.type),
        code: String(p.code || ''),
        discountPct: Number(p.discount_pct || 0),
        discountAmount: Number(p.discount_amount || 0),
        minOrderAmount: Number(p.min_order_amount || 0),
        targetCategory: String(p.target_category || ''),
        startAt: String(p.start_at),
        endAt: String(p.end_at),
        usageLimit: Number(p.usage_limit || 0),
        usageCount: Number(p.usage_count || 0),
        isActive: Boolean(p.is_active),
      })),
    });
  });

  app.get('/api/admin/promotions', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db.prepare('SELECT * FROM promotions ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    res.json({
      promotions: rows.map((p) => ({
        id: String(p.id),
        title: String(p.title),
        subtitle: String(p.subtitle || ''),
        type: String(p.type),
        code: String(p.code || ''),
        discountPct: Number(p.discount_pct || 0),
        discountAmount: Number(p.discount_amount || 0),
        minOrderAmount: Number(p.min_order_amount || 0),
        targetCategory: String(p.target_category || ''),
        startAt: String(p.start_at),
        endAt: String(p.end_at),
        usageLimit: Number(p.usage_limit || 0),
        usageCount: Number(p.usage_count || 0),
        isActive: Boolean(p.is_active),
        createdAt: String(p.created_at),
      })),
    });
  });

  app.post('/api/admin/promotions', requireAdmin, (req: AuthedReq, res: Response) => {
    const title = sanitizeText(req.body.title, 120);
    const type = sanitizeText(req.body.type, 40) || 'discount_pct';
    if (!title) {
      res.status(400).json({ error: 'Promotion title is required.' });
      return;
    }
    const id = `promo-${Date.now()}`;
    const now = new Date().toISOString();
    const startAt = sanitizeText(req.body.startAt, 60) || now;
    const endAt = sanitizeText(req.body.endAt, 60) || new Date(Date.now() + 14 * 86400000).toISOString();

    db.prepare(
      `INSERT INTO promotions (
        id, title, subtitle, type, code, discount_pct, discount_amount, min_order_amount,
        target_category, target_product_ids_json, banner_image_url, start_at, end_at, usage_limit, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      title,
      sanitizeText(req.body.subtitle, 220),
      type,
      sanitizeText(req.body.code, 30).toUpperCase(),
      Math.max(0, Number(req.body.discountPct) || 0),
      Math.max(0, Number(req.body.discountAmount) || 0),
      Math.max(0, Number(req.body.minOrderAmount) || 0),
      sanitizeText(req.body.targetCategory, 80),
      JSON.stringify(Array.isArray(req.body.targetProductIds) ? req.body.targetProductIds : []),
      sanitizeText(req.body.bannerImageUrl, 300),
      startAt,
      endAt,
      Math.max(0, Number(req.body.usageLimit) || 0),
      req.body.isActive !== false ? 1 : 0,
      now
    );
    logAudit('owner', 'owner@megastore.com', 'promotion_create', `Created promotion ${title} (${type})`);
    res.status(201).json({ ok: true, id });
  });

  app.put('/api/admin/promotions/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Promotion not found.' });
      return;
    }
    db.prepare(
      `UPDATE promotions SET title = ?, subtitle = ?, type = ?, code = ?, discount_pct = ?, discount_amount = ?,
       min_order_amount = ?, target_category = ?, start_at = ?, end_at = ?, usage_limit = ?, is_active = ? WHERE id = ?`
    ).run(
      sanitizeText(req.body.title, 120) || String(existing.title),
      req.body.subtitle !== undefined ? sanitizeText(req.body.subtitle, 220) : String(existing.subtitle || ''),
      sanitizeText(req.body.type, 40) || String(existing.type),
      req.body.code !== undefined ? sanitizeText(req.body.code, 30).toUpperCase() : String(existing.code || ''),
      req.body.discountPct != null ? Math.max(0, Number(req.body.discountPct)) : Number(existing.discount_pct),
      req.body.discountAmount != null ? Math.max(0, Number(req.body.discountAmount)) : Number(existing.discount_amount),
      req.body.minOrderAmount != null ? Math.max(0, Number(req.body.minOrderAmount)) : Number(existing.min_order_amount),
      req.body.targetCategory !== undefined ? sanitizeText(req.body.targetCategory, 80) : String(existing.target_category || ''),
      sanitizeText(req.body.startAt, 60) || String(existing.start_at),
      sanitizeText(req.body.endAt, 60) || String(existing.end_at),
      req.body.usageLimit != null ? Math.max(0, Number(req.body.usageLimit)) : Number(existing.usage_limit),
      req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active),
      id
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/promotions/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    db.prepare('DELETE FROM promotions WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  app.post('/api/coupons/validate', (req: AuthedReq, res: Response) => {
    const code = sanitizeText(req.body.code, 30).toUpperCase();
    const subtotal = Math.max(0, Number(req.body.subtotal) || 0);
    if (!code) {
      res.status(400).json({ valid: false, error: 'Enter a promo or coupon code.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const promo = db
      .prepare('SELECT * FROM promotions WHERE UPPER(code) = ? AND is_active = 1 AND start_at <= ? AND end_at >= ?')
      .get(code, nowIso, nowIso) as Record<string, unknown> | undefined;

    if (!promo) {
      if (code === 'ALEX15') {
        res.json({ valid: true, code: 'ALEX15', title: 'Welcome Coupon 15% Off', discountPct: 15, minOrderAmount: 100 });
        return;
      }
      res.status(404).json({ valid: false, error: 'Coupon code is invalid or expired.' });
      return;
    }
    if (Number(promo.usage_limit) > 0 && Number(promo.usage_count) >= Number(promo.usage_limit)) {
      res.status(400).json({ valid: false, error: 'Coupon usage limit reached.' });
      return;
    }
    if (subtotal > 0 && subtotal < Number(promo.min_order_amount || 0)) {
      res.status(400).json({ valid: false, error: `Minimum order of ₦${Number(promo.min_order_amount).toLocaleString()} required for ${code}.` });
      return;
    }
    res.json({
      valid: true,
      code: String(promo.code),
      title: String(promo.title),
      discountPct: Number(promo.discount_pct || 0),
      discountAmount: Number(promo.discount_amount || 0),
      minOrderAmount: Number(promo.min_order_amount || 0),
    });
  });

  // ── 14. Homepage Section Configuration CMS ──────────────────────────────
  app.get('/api/homepage-sections', (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC').all() as Array<Record<string, unknown>>;
    res.json({
      sections: rows.map((h) => ({
        sectionKey: String(h.section_key),
        title: String(h.title),
        subtitle: String(h.subtitle || ''),
        isEnabled: Boolean(h.is_enabled),
        sortOrder: Number(h.sort_order || 0),
        badgeText: String(h.badge_text || ''),
      })),
    });
  });

  app.put('/api/admin/homepage-sections', requireAdmin, (req: AuthedReq, res: Response) => {
    const sections = Array.isArray(req.body.sections) ? req.body.sections : [];
    const upd = db.prepare(
      `INSERT OR REPLACE INTO homepage_sections (section_key, title, subtitle, is_enabled, sort_order, badge_text)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    sections.forEach((s: Record<string, unknown>, idx: number) => {
      const key = sanitizeText(s.sectionKey, 60);
      if (!key) return;
      upd.run(
        key,
        sanitizeText(s.title, 100) || key,
        sanitizeText(s.subtitle, 200),
        s.isEnabled !== false ? 1 : 0,
        Number(s.sortOrder) || idx + 1,
        sanitizeText(s.badgeText, 30)
      );
    });
    logAudit('owner', 'owner@megastore.com', 'homepage_sections', 'Updated homepage storefront sections layout.');
    res.json({ ok: true });
  });

  // ── 15. Bank Transfer Payment Verification & Admin Order Confirmation ───
  app.post('/api/admin/orders/:id/verify-payment', requireAdmin, async (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const decision = req.body.decision === 'reject' ? 'reject' : 'approve';
    const note = sanitizeText(req.body.note, 200);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const now = new Date().toISOString();
    const adminActor = req.authUser?.email || 'owner@megastore.com';

    if (decision === 'approve') {
      db.prepare(
        `UPDATE orders SET payment_status = 'paid', payment_verified = 1, bank_verified_at = ?, bank_verified_by = ? WHERE id = ?`
      ).run(now, adminActor, orderId);

      db.prepare(
        `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
         VALUES (?, ?, ?, 'order_payment', ?, ?, 'bank_transfer', 'success', ?)`
      ).run(
        `txn-bt-${Date.now()}`,
        order.user_id ? String(order.user_id) : null,
        orderId,
        Number(order.total),
        String(order.bank_transfer_ref || order.payment_reference || `BT-${orderId}`),
        now
      );

      // Record payment_confirmed event on order shipments
      const orderShips = db.prepare('SELECT id, tracking_code FROM shipments WHERE order_id = ?').all(orderId) as Array<{
        id: string;
        tracking_code: string;
      }>;
      for (const sh of orderShips) {
        const hasPayEv = db
          .prepare("SELECT 1 FROM tracking_events WHERE shipment_id = ? AND step_key = 'payment_confirmed'")
          .get(sh.id);
        if (!hasPayEv) {
          db.prepare(
            `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
             VALUES (?, ?, ?, 'payment_confirmed', 'Payment Confirmed', ?, 'Bank transfer verified by Mega Store Administrator', 'admin', ?, ?)`
          ).run(`te-pay-${Date.now()}-${Math.floor(Math.random() * 999)}`, sh.id, sh.tracking_code, String(order.kogi_zone || 'Lokoja'), adminActor, now);
        }
        db.prepare(
          "UPDATE shipments SET status = CASE WHEN status IN ('Order Placed', 'Payment Pending') THEN 'Payment Confirmed' ELSE status END, updated_at = ? WHERE id = ?"
        ).run(now, sh.id);
      }
      db.prepare(
        "UPDATE seller_suborders SET status = CASE WHEN status IN ('Order Placed', 'New Orders', 'Payment Pending') THEN 'Payment Confirmed' ELSE status END, updated_at = ? WHERE order_id = ?"
      ).run(now, orderId);
    } else {
      db.prepare(
        `UPDATE orders SET payment_status = 'verification_failed', payment_verified = 0, bank_verified_at = ?, bank_verified_by = ? WHERE id = ?`
      ).run(now, adminActor, orderId);
    }

    if (order.user_id) {
      createUserNotification(db, getWs(), {
        userId: String(order.user_id),
        roleScope: 'customer',
        title: decision === 'approve' ? `Payment Verified for #${orderId}` : `Payment Check Needed for #${orderId}`,
        message:
          decision === 'approve'
            ? `Your transfer of ₦${Number(order.total).toLocaleString()} has been verified by Mega Store.`
            : note || 'Bank transfer proof could not be verified. Contact customer support or re-check transfer reference.',
        type: decision === 'approve' ? 'success' : 'warning',
        linkTab: 'account-settings',
        relatedId: orderId,
      });
    }

    await dispatchTransactionalEmail(db, {
      to: String(order.customer_email),
      subject: decision === 'approve' ? `Payment Verified: Order #${orderId}` : `Payment Verification Notice: Order #${orderId}`,
      template: 'bank_transfer_verification',
      html: buildMegaStoreEmailHtml({
        heading: decision === 'approve' ? `Payment Confirmed for Order #${orderId}` : `Transfer Verification Issue (#${orderId})`,
        bodyLines: [
          decision === 'approve'
            ? `Your bank transfer of ₦${Number(order.total).toFixed(2)} has been verified by Mega Store Admin.`
            : note || 'We could not confirm your bank transfer yet. Please verify your sender name & reference with support.',
        ],
      }),
    });

    logAudit('owner', adminActor, 'verify_payment', `Order #${orderId} -> ${decision} ${note}`);
    res.json({ ok: true, paymentStatus: decision === 'approve' ? 'paid' : 'verification_failed', paymentVerified: decision === 'approve' });
  });

  app.post('/api/admin/orders/:id/confirm', requireAdmin, (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const now = new Date().toISOString();
    const subs = db.prepare('SELECT * FROM seller_suborders WHERE order_id = ?').all(orderId) as Array<Record<string, unknown>>;
    const generatedCodes: string[] = [];

    for (const sub of subs) {
      let code = sub.tracking_code ? String(sub.tracking_code) : '';
      if (!code) {
        code = generateUniqueTrackingCode(db);
        const shpId = `shp-${Date.now()}-${Math.floor(Math.random() * 999)}`;
        const eta = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
        db.prepare(
          `INSERT INTO shipments (id, order_id, suborder_id, tracking_code, seller_id, customer_user_id, customer_email, kogi_zone, shipping_address, status, courier_id, courier_name, courier_phone, gps_active, estimated_delivery_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Accepted Orders', ?, ?, '+234 805 771 2201', 0, ?, ?, ?)`
        ).run(
          shpId,
          orderId,
          String(sub.id),
          code,
          String(sub.seller_id),
          order.user_id ? String(order.user_id) : null,
          String(order.customer_email),
          String(order.kogi_zone),
          String(order.shipping_address),
          order.delivery_agent_id ? String(order.delivery_agent_id) : 'agent-musa',
          String(order.delivery_partner || 'Mega Store Express'),
          eta,
          now,
          now
        );
        db.prepare(
          `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
           VALUES (?, ?, ?, 'order_accepted', 'Order Confirmed', ?, 'Order confirmed by Mega Store Admin & tracking issued', 'admin', 'Mega Store Admin', ?)`
        ).run(`te-${Date.now()}-${Math.floor(Math.random() * 999)}`, shpId, code, String(order.kogi_zone), now);

        db.prepare("UPDATE seller_suborders SET status = 'Accepted Orders', tracking_code = ?, updated_at = ? WHERE id = ?").run(
          code,
          now,
          String(sub.id)
        );
      }
      generatedCodes.push(code);
    }

    if (generatedCodes.length > 0 && !order.tracking_code) {
      db.prepare('UPDATE orders SET tracking_code = ? WHERE id = ?').run(generatedCodes[0], orderId);
    }

    if (order.user_id) {
      createUserNotification(db, getWs(), {
        userId: String(order.user_id),
        roleScope: 'customer',
        title: `Order #${orderId} Confirmed`,
        message: generatedCodes[0]
          ? `Your order is confirmed! Track live with code: ${generatedCodes[0]}`
          : `Your order #${orderId} has been confirmed for processing.`,
        type: 'success',
        linkTab: 'track-order',
        relatedId: generatedCodes[0] || orderId,
      });
    }

    logAudit('owner', req.authUser?.email || 'owner@megastore.com', 'order_confirm', `Confirmed order #${orderId}`);
    res.json({ ok: true, trackingCode: generatedCodes[0] || order.tracking_code });
  });

  app.get('/api/orders/:id/invoice', (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order invoice not found.' });
      return;
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) as Array<Record<string, unknown>>;
    const isAllowed =
      Boolean(req.isAdminSession) ||
      Boolean(
        req.authUser &&
          (req.authUser.id === order.user_id ||
            req.authUser.email.toLowerCase() === String(order.customer_email).toLowerCase() ||
            items.some((i) => String(i.seller_id) === req.authUser!.id))
      );
    // Also allow recently placed guest orders if invoice token matches or tracking matches
    const trackingQuery = sanitizeText(req.query.tracking, 40);
    if (!isAllowed && (!trackingQuery || trackingQuery !== String(order.tracking_code || ''))) {
      res.status(403).json({ error: 'Sign in as the order buyer or admin to view this invoice.' });
      return;
    }

    res.json({
      invoiceNumber: String(order.invoice_number || `INV-${orderId}`),
      orderId: String(order.id),
      trackingCode: order.tracking_code ? String(order.tracking_code) : undefined,
      customerName: String(order.customer_name),
      customerEmail: String(order.customer_email),
      customerPhone: String(order.customer_phone),
      kogiZone: String(order.kogi_zone),
      shippingAddress: String(order.shipping_address),
      paymentMethod:
        order.payment_method === 'paystack'
          ? 'Paystack Card / Bank'
          : order.payment_method === 'bank_transfer'
            ? 'Bank Transfer (Admin Verification)'
            : 'Pay on Delivery (Kogi State)',
      paymentStatus: String(order.payment_status),
      paymentVerified: Boolean(order.payment_verified),
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.delivery_fee),
      customerServiceFee: Number(order.platform_service_fee || 0),
      taxAmount: Number(order.tax_amount || 0),
      discount: Number(order.discount || 0),
      total: Number(order.total),
      currency: 'NGN',
      status: String(order.status),
      createdAt: String(order.created_at),
      items: items.map((i) => ({
        productId: String(i.product_id),
        name: String(i.name),
        price: Number(i.price),
        quantity: Number(i.quantity),
        sellerName: String(i.seller_name),
        lineTotal: Number((Number(i.price) * Number(i.quantity)).toFixed(2)),
      })),
    });
  });

  // ── 16. Customer Reviews Moderation & Pending Reviews ───────────────────
  app.get('/api/admin/reviews', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db
      .prepare(
        `SELECT r.*, p.name as product_name FROM reviews r LEFT JOIN products p ON p.id = r.product_id ORDER BY r.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({
      reviews: rows.map((r) => ({
        id: String(r.id),
        productId: String(r.product_id),
        productName: r.product_name ? String(r.product_name) : 'Product',
        userId: String(r.user_id),
        userName: String(r.user_name),
        rating: Number(r.rating),
        comment: String(r.comment),
        verifiedPurchase: Boolean(r.verified_purchase),
        createdAt: String(r.created_at),
      })),
    });
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const revId = sanitizeText(req.params.id, 80);
    const rev = db.prepare('SELECT product_id FROM reviews WHERE id = ?').get(revId) as { product_id: string } | undefined;
    db.prepare('DELETE FROM reviews WHERE id = ?').run(revId);
    if (rev) {
      const stats = db.prepare('SELECT COUNT(*) as c, AVG(rating) as avg_r FROM reviews WHERE product_id = ?').get(rev.product_id) as {
        c: number;
        avg_r: number | null;
      };
      db.prepare('UPDATE products SET review_count = ?, rating = ? WHERE id = ?').run(
        stats.c,
        stats.avg_r ? Number(stats.avg_r.toFixed(1)) : 4.8,
        rev.product_id
      );
    }
    res.json({ ok: true });
  });

  app.get('/api/account/pending-reviews', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const rows = db
      .prepare(
        `SELECT DISTINCT oi.product_id, oi.name, o.id as order_id, o.created_at as ordered_at, p.image_url
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE (o.user_id = ? OR LOWER(o.customer_email) = LOWER(?))
           AND o.status = 'Delivered & Paid'
           AND NOT EXISTS (
             SELECT 1 FROM reviews r WHERE r.product_id = oi.product_id AND r.user_id = ?
           )
         ORDER BY o.created_at DESC`
      )
      .all(user.id, user.email, user.id) as Array<Record<string, unknown>>;
    res.json({
      pendingReviews: rows.map((r) => ({
        productId: String(r.product_id),
        productName: String(r.name),
        orderId: String(r.order_id),
        orderedAt: String(r.ordered_at),
        imageUrl: r.image_url ? String(r.image_url) : '',
      })),
    });
  });

  // ── 17. Support Tickets, Newsletter & Cookie Preferences ────────────────
  app.get('/api/support-tickets', requireUser, (req: AuthedReq, res: Response) => {
    const rows = req.isAdminSession
      ? (db.prepare('SELECT * FROM support_tickets ORDER BY created_at DESC').all() as Array<Record<string, unknown>>)
      : (db
          .prepare('SELECT * FROM support_tickets WHERE user_id = ? OR LOWER(user_email) = LOWER(?) ORDER BY created_at DESC')
          .all(req.authUser!.id, req.authUser!.email) as Array<Record<string, unknown>>);
    res.json({
      tickets: rows.map((t) => ({
        id: String(t.id),
        userId: t.user_id ? String(t.user_id) : undefined,
        userName: String(t.user_name),
        userEmail: String(t.user_email),
        subject: String(t.subject),
        category: String(t.category),
        orderId: String(t.order_id || ''),
        message: String(t.message),
        adminReply: String(t.admin_reply || ''),
        status: String(t.status),
        createdAt: String(t.created_at),
        updatedAt: String(t.updated_at),
      })),
    });
  });

  app.post('/api/support-tickets', (req: AuthedReq, res: Response) => {
    const userName = sanitizeText(req.body.userName, 80) || req.authUser?.full_name || 'Guest Customer';
    const userEmail = sanitizeText(req.body.userEmail, 120).toLowerCase() || req.authUser?.email || '';
    const subject = sanitizeText(req.body.subject, 140);
    const category = sanitizeText(req.body.category, 40) || 'General';
    const orderId = sanitizeText(req.body.orderId, 40);
    const message = sanitizeText(req.body.message, 1500);
    if (!subject || !message || !userEmail) {
      res.status(400).json({ error: 'Subject, email, and message are required.' });
      return;
    }
    const id = `tkt-${Date.now()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO support_tickets (id, user_id, user_name, user_email, subject, category, order_id, message, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
    ).run(id, req.authUser?.id || null, userName, userEmail, subject, category, orderId, message, now, now);

    createUserNotification(db, getWs(), {
      userId: 'owner',
      roleScope: 'admin',
      title: `New Support Ticket: ${subject}`,
      message: `From ${userName} (${category})`,
      type: 'info',
      relatedId: id,
    });
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/admin/support-tickets/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const status = sanitizeText(req.body.status, 30) || 'resolved';
    const adminReply = sanitizeText(req.body.adminReply, 1500);
    const tkt = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!tkt) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    db.prepare('UPDATE support_tickets SET status = ?, admin_reply = ?, updated_at = ? WHERE id = ?').run(
      status,
      adminReply,
      new Date().toISOString(),
      id
    );
    if (tkt.user_id) {
      createUserNotification(db, getWs(), {
        userId: String(tkt.user_id),
        roleScope: 'customer',
        title: `Support Reply: ${String(tkt.subject)}`,
        message: adminReply || `Your ticket status changed to ${status}.`,
        type: 'info',
        linkTab: 'account-settings',
        relatedId: id,
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/newsletter/subscribe', async (req: AuthedReq, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const fullName = sanitizeText(req.body.fullName, 80);
    const source = sanitizeText(req.body.source, 40) || 'footer';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `nl-${Date.now()}`;
    db.prepare(
      `INSERT INTO newsletter_subscribers (id, email, full_name, source, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(email) DO UPDATE SET is_active = 1, full_name = COALESCE(NULLIF(excluded.full_name, ''), newsletter_subscribers.full_name)`
    ).run(id, email, fullName, source, now);

    await dispatchTransactionalEmail(db, {
      to: email,
      subject: 'Subscribed to Mega Store VIP Deals & Flash Alerts',
      template: 'newsletter_welcome',
      html: buildMegaStoreEmailHtml({
        heading: 'Welcome to Mega Store Insider Alerts',
        bodyLines: [
          'Thank you for subscribing! You will be first to receive Flash Sales, Buy 2 Get 1 deals, and Kogi same-day dispatch offers.',
          'Use code ALEX15 for 15% off eligible checkout orders.',
        ],
        highlightBox: 'Promo Code: ALEX15',
      }),
    });

    res.status(201).json({ ok: true, subscribed: true });
  });

  app.get('/api/admin/newsletter', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    res.json({
      subscribers: rows.map((s) => ({
        id: String(s.id),
        email: String(s.email),
        fullName: String(s.full_name || ''),
        source: String(s.source || 'footer'),
        isActive: Boolean(s.is_active),
        createdAt: String(s.created_at),
      })),
    });
  });

  app.get('/api/cookie-preferences', (req: AuthedReq, res: Response) => {
    const visitorId = req.authUser?.id || sanitizeText(req.query.visitorId, 80) || 'default';
    const row = db.prepare('SELECT * FROM cookie_preferences WHERE visitor_id = ?').get(visitorId) as
      | Record<string, unknown>
      | undefined;
    res.json({
      essential: true,
      analytics: row ? Boolean(row.analytics) : true,
      marketing: row ? Boolean(row.marketing) : true,
    });
  });

  app.post('/api/cookie-preferences', (req: AuthedReq, res: Response) => {
    const visitorId = req.authUser?.id || sanitizeText(req.body.visitorId, 80) || 'default';
    const analytics = req.body.analytics !== false ? 1 : 0;
    const marketing = req.body.marketing !== false ? 1 : 0;
    db.prepare(
      `INSERT OR REPLACE INTO cookie_preferences (visitor_id, essential, analytics, marketing, updated_at)
       VALUES (?, 1, ?, ?, ?)`
    ).run(visitorId, analytics, marketing, new Date().toISOString());
    res.json({ ok: true, essential: true, analytics: Boolean(analytics), marketing: Boolean(marketing) });
  });

  // ── Multiple Administrator Accounts & Role-Based Permissions (RBAC) ───────
  app.get('/api/admin/staff', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db
      .prepare("SELECT id, full_name, email, phone, admin_role, admin_permissions_json, created_at FROM users WHERE id = 'owner' OR admin_role != '' ORDER BY created_at ASC")
      .all() as Array<Record<string, unknown>>;

    res.json({
      staff: rows.map((r) => {
        let perms: string[] = [];
        try {
          perms = JSON.parse(String(r.admin_permissions_json || '[]'));
        } catch {
          perms = [];
        }
        return {
          id: String(r.id),
          fullName: String(r.full_name),
          email: String(r.email),
          phone: String(r.phone || ''),
          adminRole: String(r.admin_role || (r.id === 'owner' ? 'super_admin' : '')),
          adminPermissions: r.id === 'owner' ? ['*'] : perms,
          createdAt: String(r.created_at),
        };
      }),
    });
  });

  app.post('/api/admin/staff', requireAdmin, (req: AuthedReq, res: Response) => {
    const actor = req.authUser;
    const isSuperAdmin = actor && (actor.id === 'owner' || (actor as Record<string, unknown>).admin_role === 'super_admin');
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can create or assign administrator accounts.' });
      return;
    }

    const fullName = sanitizeText(req.body.fullName, 80);
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const phone = sanitizeText(req.body.phone, 40) || '+234 800 000 0000';
    const adminRole = sanitizeText(req.body.adminRole, 40) || 'operations_manager';
    const password = String(req.body.password || '');
    const permissions = Array.isArray(req.body.adminPermissions)
      ? req.body.adminPermissions.map((p: unknown) => sanitizeText(p, 40)).filter(Boolean)
      : ['orders', 'tracking', 'inventory'];

    if (!fullName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email are required.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) as
      | Record<string, unknown>
      | undefined;

    const now = new Date().toISOString();
    if (existing) {
      db.prepare('UPDATE users SET admin_role = ?, admin_permissions_json = ? WHERE id = ?').run(
        adminRole,
        JSON.stringify(adminRole === 'super_admin' ? ['*'] : permissions),
        String(existing.id)
      );
      logAudit(actor!.id, actor!.email, 'admin_staff_grant', `Granted ${adminRole} to ${email}`);
      res.status(200).json({ ok: true, id: String(existing.id), updated: true });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'New administrator password must be at least 8 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    const passwordHash = `${salt}:${derived}`;
    const newId = `adm-${Date.now()}-${Math.floor(Math.random() * 999)}`;

    db.prepare(
      `INSERT INTO users (
        id, full_name, email, phone, password_hash, role, email_verified,
        admin_role, admin_permissions_json, created_at
      ) VALUES (?, ?, ?, ?, ?, 'buyer', 1, ?, ?, ?)`
    ).run(
      newId,
      fullName,
      email,
      phone,
      passwordHash,
      adminRole,
      JSON.stringify(adminRole === 'super_admin' ? ['*'] : permissions),
      now
    );

    logAudit(actor!.id, actor!.email, 'admin_staff_create', `Created admin staff ${email} (${adminRole})`);
    res.status(201).json({ ok: true, id: newId });
  });

  app.patch('/api/admin/staff/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const actor = req.authUser;
    const isSuperAdmin = actor && (actor.id === 'owner' || (actor as Record<string, unknown>).admin_role === 'super_admin');
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can update administrator roles.' });
      return;
    }
    const id = sanitizeText(req.params.id, 80);
    if (id === 'owner') {
      res.status(400).json({ error: 'Primary owner account retains permanent Super Admin privileges.' });
      return;
    }
    const adminRole = sanitizeText(req.body.adminRole, 40) || 'operations_manager';
    const permissions = Array.isArray(req.body.adminPermissions)
      ? req.body.adminPermissions.map((p: unknown) => sanitizeText(p, 40)).filter(Boolean)
      : [];
    db.prepare('UPDATE users SET admin_role = ?, admin_permissions_json = ? WHERE id = ?').run(
      adminRole,
      JSON.stringify(adminRole === 'super_admin' ? ['*'] : permissions),
      id
    );
    logAudit(actor!.id, actor!.email, 'admin_staff_update', `Updated role ${adminRole} for staff ${id}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/staff/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const actor = req.authUser;
    const isSuperAdmin = actor && (actor.id === 'owner' || (actor as Record<string, unknown>).admin_role === 'super_admin');
    if (!isSuperAdmin) {
      res.status(403).json({ error: 'Only Super Admin can revoke administrator access.' });
      return;
    }
    const id = sanitizeText(req.params.id, 80);
    if (id === 'owner') {
      res.status(400).json({ error: 'Cannot revoke primary store owner.' });
      return;
    }
    db.prepare("UPDATE users SET admin_role = '', admin_permissions_json = '[]' WHERE id = ?").run(id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND is_admin = 1').run(id);
    logAudit(actor!.id, actor!.email, 'admin_staff_revoke', `Revoked admin privileges for ${id}`);
    res.json({ ok: true });
  });

  // ── 12. Customer Account-Based Order Tracking Center & Self-Service ─────
  function verifyCustomerOwnsOrder(user: NonNullable<AuthedReq['authUser']>, order: Record<string, unknown>): boolean {
    if (order.user_id && String(order.user_id) === user.id) return true;
    if (order.customer_email && String(order.customer_email).toLowerCase() === user.email.toLowerCase()) return true;
    return false;
  }

  app.get('/api/customer/orders-tracking', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const orderRows = db
      .prepare(
        `SELECT * FROM orders
         WHERE user_id = ? OR LOWER(customer_email) = LOWER(?)
         ORDER BY created_at DESC`
      )
      .all(user.id, user.email) as Array<Record<string, unknown>>;

    const entries = orderRows.map((o) => {
      const oid = String(o.id);
      const items = (
        db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(oid) as Array<Record<string, unknown>>
      ).map((it) => ({
        productId: String(it.product_id),
        name: String(it.name),
        price: Number(it.price),
        quantity: Number(it.quantity),
        sellerId: String(it.seller_id),
        sellerName: String(it.seller_name),
        platformShare: Number(it.platform_share || 0),
        affiliateCommission: Number(it.affiliate_commission || 0),
      }));

      const subs = db.prepare('SELECT * FROM seller_suborders WHERE order_id = ?').all(oid) as Array<
        Record<string, unknown>
      >;
      const shipments = db.prepare('SELECT * FROM shipments WHERE order_id = ?').all(oid) as Array<
        Record<string, unknown>
      >;
      const events = (
        db
          .prepare(
            `SELECT te.* FROM tracking_events te
             JOIN shipments s ON s.id = te.shipment_id
             WHERE s.order_id = ?
             ORDER BY te.created_at ASC`
          )
          .all(oid) as Array<Record<string, unknown>>
      ).map((ev) => ({
        id: String(ev.id),
        stepKey: String(ev.step_key),
        stepLabel: String(ev.step_label),
        locationText: String(ev.location_text || ''),
        note: String(ev.note || ''),
        actorRole: String(ev.actor_role || 'system'),
        actorName: String(ev.actor_name || 'Mega Store'),
        createdAt: String(ev.created_at),
      }));

      const issues = (
        db.prepare('SELECT * FROM order_issues WHERE order_id = ? ORDER BY created_at DESC').all(oid) as Array<
          Record<string, unknown>
        >
      ).map((iss) => ({
        id: String(iss.id),
        orderId: String(iss.order_id),
        suborderId: iss.suborder_id ? String(iss.suborder_id) : undefined,
        userId: String(iss.user_id),
        customerEmail: String(iss.customer_email),
        issueType: String(iss.issue_type),
        message: String(iss.message),
        status: String(iss.status),
        adminNote: String(iss.admin_note || ''),
        createdAt: String(iss.created_at),
        updatedAt: String(iss.updated_at),
      }));

      const primaryShipment = shipments[0];
      const latestGpsRow = primaryShipment
        ? (db
            .prepare('SELECT * FROM gps_locations WHERE shipment_id = ? ORDER BY recorded_at DESC LIMIT 1')
            .get(String(primaryShipment.id)) as Record<string, unknown> | undefined)
        : undefined;

      const subStatuses = subs.map((s) => String(s.status));
      const blockedCancelStatuses = [
        'Shipped',
        'Dispatched',
        'In Transit',
        'Arrived at Local Facility',
        'Out for Delivery',
        'Delivered',
        'Completed',
        'Cancelled',
        'Rejected Orders',
        'Refunded',
      ];
      const canCancel =
        String(o.status) !== 'Cancelled' &&
        String(o.status) !== 'Delivered & Paid' &&
        subStatuses.every((st) => !blockedCancelStatuses.includes(st));
      const canConfirmReceipt =
        subs.some((s) => ['Delivered', 'Out for Delivery', 'In Transit', 'Arrived at Local Facility'].includes(String(s.status))) &&
        !subs.every((s) => String(s.status) === 'Completed');

      return {
        order: {
          id: oid,
          invoiceNumber: o.invoice_number ? String(o.invoice_number) : `INV-${oid}`,
          userId: o.user_id ? String(o.user_id) : undefined,
          customerName: String(o.customer_name),
          customerEmail: String(o.customer_email),
          customerPhone: String(o.customer_phone),
          kogiZone: String(o.kogi_zone),
          shippingAddress: String(o.shipping_address),
          paymentMethod:
            o.payment_method === 'paystack'
              ? 'Paystack Card / Bank'
              : o.payment_method === 'bank_transfer'
                ? 'Bank Transfer (Admin Verification)'
                : 'Pay on Delivery (Kogi State)',
          paymentStatus: String(o.payment_status || 'pending'),
          paymentVerified: Boolean(o.payment_verified),
          items,
          subtotal: Number(o.subtotal),
          deliveryFee: Number(o.delivery_fee),
          taxAmount: Number(o.tax_amount || 0),
          discount: Number(o.discount || 0),
          total: Number(o.total),
          platformShareTotal: Number(o.platform_share_total || 0),
          affiliateCommissionTotal: Number(o.affiliate_commission_total || 0),
          status: String(o.status),
          deliveryOtp: String(o.delivery_otp || ''),
          trackingCode: o.tracking_code ? String(o.tracking_code) : primaryShipment ? String(primaryShipment.tracking_code) : undefined,
          createdAt: String(o.created_at),
        },
        suborders: subs.map((s) => ({
          id: String(s.id),
          orderId: oid,
          sellerId: String(s.seller_id),
          sellerName: String(s.seller_name),
          status: String(s.status),
          trackingCode: s.tracking_code ? String(s.tracking_code) : undefined,
          subtotal: Number(s.subtotal),
          courierName: String(s.courier_name || 'Mega Store Express'),
          updatedAt: String(s.updated_at),
          items: (() => {
            try {
              return JSON.parse(String(s.items_json || '[]'));
            } catch {
              return [];
            }
          })(),
        })),
        events,
        issues,
        estimatedDelivery: primaryShipment?.estimated_delivery_at ? String(primaryShipment.estimated_delivery_at) : undefined,
        deliveredAt: primaryShipment?.delivered_at ? String(primaryShipment.delivered_at) : undefined,
        courierName: primaryShipment?.courier_name ? String(primaryShipment.courier_name) : 'Mega Store Express',
        gpsActive: primaryShipment ? Boolean(primaryShipment.gps_active) : false,
        latestGps: latestGpsRow
          ? {
              latitude: Number(latestGpsRow.latitude),
              longitude: Number(latestGpsRow.longitude),
              recordedAt: String(latestGpsRow.recorded_at),
            }
          : null,
        canCancel,
        canConfirmReceipt,
      };
    });

    const unlinkedGuestCount = (
      db
        .prepare('SELECT COUNT(*) as c FROM orders WHERE user_id IS NULL AND LOWER(customer_email) = LOWER(?)')
        .get(user.email) as { c: number }
    ).c;

    res.json({ entries, unlinkedGuestCount });
  });

  app.post('/api/customer/orders/:id/confirm-receipt', requireUser, (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const user = req.authUser!;
    if (!verifyCustomerOwnsOrder(user, order)) {
      res.status(403).json({ error: 'You are only permitted to confirm receipt of your own orders.' });
      return;
    }
    if (String(order.status) === 'Cancelled') {
      res.status(400).json({ error: 'Cancelled orders cannot be marked as received.' });
      return;
    }

    const now = new Date().toISOString();
    const subs = db.prepare('SELECT * FROM seller_suborders WHERE order_id = ?').all(orderId) as Array<Record<string, unknown>>;
    const ships = db.prepare('SELECT * FROM shipments WHERE order_id = ?').all(orderId) as Array<Record<string, unknown>>;

    db.prepare("UPDATE seller_suborders SET status = 'Completed', updated_at = ? WHERE order_id = ? AND status NOT IN ('Cancelled', 'Rejected Orders', 'Refunded')").run(
      now,
      orderId
    );
    db.prepare("UPDATE shipments SET status = 'Completed', gps_active = 0, delivered_at = COALESCE(delivered_at, ?), updated_at = ? WHERE order_id = ?").run(
      now,
      now,
      orderId
    );
    db.prepare(
      "UPDATE orders SET status = 'Delivered & Paid', payment_status = CASE WHEN payment_status IN ('pending', 'pending_verification') AND payment_method = 'pay_on_delivery' THEN 'paid' ELSE payment_status END WHERE id = ?"
    ).run(orderId);
    db.prepare(
      "UPDATE affiliate_commissions SET status = 'available', approved_at = COALESCE(approved_at, ?) WHERE order_id = ? AND status = 'pending'"
    ).run(now, orderId);

    const ws = getWs();
    for (const sh of ships) {
      const code = String(sh.tracking_code || '');
      db.prepare(
        `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
         VALUES (?, ?, ?, 'completed', 'Completed', ?, 'Customer confirmed safe receipt of package', 'customer', ?, ?)`
      ).run(`te-rcpt-${Date.now()}-${Math.floor(Math.random() * 999)}`, String(sh.id), code, String(order.kogi_zone || 'Kogi State'), user.full_name, now);
      if (ws && code) {
        ws.broadcastTracking(code, 'shipment:updated', { trackingCode: code, status: 'Completed', updatedAt: now });
      }
    }

    for (const sub of subs) {
      createUserNotification(db, ws, {
        userId: String(sub.seller_id),
        roleScope: 'seller',
        title: `Customer Confirmed Delivery: #${orderId}`,
        message: `${user.full_name} confirmed receipt of package ${String(sub.tracking_code || orderId)}.`,
        type: 'success',
        linkTab: 'seller-hub',
        relatedId: orderId,
      });
    }
    createUserNotification(db, ws, {
      userId: 'owner',
      roleScope: 'admin',
      title: `Receipt Confirmed: #${orderId}`,
      message: `${user.full_name} confirmed receipt of order #${orderId}.`,
      type: 'success',
      relatedId: orderId,
    });

    res.json({ ok: true, status: 'Delivered & Paid' });
  });

  app.post('/api/customer/orders/:id/report-issue', requireUser, (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const user = req.authUser!;
    if (!verifyCustomerOwnsOrder(user, order)) {
      res.status(403).json({ error: 'You are only authorized to report issues on your own orders.' });
      return;
    }

    const issueType = sanitizeText(req.body.issueType, 40);
    const allowedTypes = [
      'delayed_delivery',
      'missing_product',
      'damaged_product',
      'delivery_assistance',
      'delivery_complaint',
      'other',
    ];
    if (!allowedTypes.includes(issueType)) {
      res.status(400).json({ error: 'Select a valid delivery issue category.' });
      return;
    }
    const message = sanitizeText(req.body.message, 800);
    if (!message || message.length < 5) {
      res.status(400).json({ error: 'Please provide details about the delivery issue.' });
      return;
    }
    const suborderId = sanitizeText(req.body.suborderId, 80) || null;
    const id = `iss-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const ticketId = `sup-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const now = new Date().toISOString();
    const label = issueType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    db.prepare(
      `INSERT INTO order_issues (id, order_id, suborder_id, user_id, customer_email, issue_type, message, status, admin_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?)`
    ).run(id, orderId, suborderId, user.id, user.email, issueType, message, now, now);

    db.prepare(
      `INSERT INTO support_tickets (id, user_id, user_name, user_email, subject, category, order_id, message, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'delivery_issue', ?, ?, 'open', ?, ?)`
    ).run(ticketId, user.id, user.full_name, user.email, `${label} — Order #${orderId}`, orderId, message, now, now);

    const ws = getWs();
    createUserNotification(db, ws, {
      userId: 'owner',
      roleScope: 'admin',
      title: `Delivery Issue (${label}): #${orderId}`,
      message: `${user.full_name}: ${message.slice(0, 120)}`,
      type: 'warning',
      relatedId: orderId,
    });
    const subs = db.prepare('SELECT DISTINCT seller_id FROM seller_suborders WHERE order_id = ?').all(orderId) as Array<{
      seller_id: string;
    }>;
    for (const s of subs) {
      if (s.seller_id !== 'owner') {
        createUserNotification(db, ws, {
          userId: s.seller_id,
          roleScope: 'seller',
          title: `Customer Issue on #${orderId}: ${label}`,
          message: message.slice(0, 140),
          type: 'warning',
          linkTab: 'seller-hub',
          relatedId: orderId,
        });
      }
    }

    res.status(201).json({
      ok: true,
      issue: {
        id,
        orderId,
        suborderId: suborderId || undefined,
        userId: user.id,
        customerEmail: user.email,
        issueType,
        message,
        status: 'open',
        adminNote: '',
        createdAt: now,
        updatedAt: now,
      },
      ticketId,
    });
  });

  app.post('/api/customer/orders/:id/cancel-request', requireUser, async (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const reason = sanitizeText(req.body.reason, 300) || 'Cancelled by customer prior to dispatch';
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const user = req.authUser!;
    if (!verifyCustomerOwnsOrder(user, order)) {
      res.status(403).json({ error: 'You can only request cancellation for your own orders.' });
      return;
    }

    const subs = db.prepare('SELECT * FROM seller_suborders WHERE order_id = ?').all(orderId) as Array<Record<string, unknown>>;
    const nonCancellable = subs.find((s) =>
      ['Shipped', 'Dispatched', 'In Transit', 'Arrived at Local Facility', 'Out for Delivery', 'Delivered', 'Completed'].includes(
        String(s.status)
      )
    );
    if (nonCancellable) {
      res.status(400).json({
        error: `Order #${orderId} is already in stage "${String(nonCancellable.status)}" and cannot be auto-cancelled. Submit a delivery assistance complaint instead.`,
      });
      return;
    }

    const now = new Date().toISOString();
    for (const s of subs) {
      if (!['Cancelled', 'Rejected Orders', 'Refunded'].includes(String(s.status))) {
        try {
          const items = JSON.parse(String(s.items_json || '[]')) as Array<{ productId: string; quantity: number }>;
          for (const it of items) {
            db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(Number(it.quantity) || 1, it.productId);
          }
        } catch {}
      }
      db.prepare("UPDATE seller_suborders SET status = 'Cancelled', rejection_reason = ?, updated_at = ? WHERE id = ?").run(
        reason,
        now,
        String(s.id)
      );
    }

    db.prepare("UPDATE affiliate_commissions SET status = 'reversed' WHERE order_id = ?").run(orderId);
    db.prepare("UPDATE shipments SET status = 'Cancelled', gps_active = 0, updated_at = ? WHERE order_id = ?").run(now, orderId);

    let refundNote = '';
    if (order.payment_method === 'paystack' && order.payment_status === 'paid' && order.payment_reference) {
      const refRes = await refundPaystackPayment(String(order.payment_reference), Number(order.total));
      if (refRes.refunded) {
        db.prepare("UPDATE orders SET status = 'Cancelled', payment_status = 'refunded' WHERE id = ?").run(orderId);
        refundNote = ' Automated Paystack refund triggered.';
      } else {
        db.prepare("UPDATE orders SET status = 'Cancelled', payment_status = 'refund_pending' WHERE id = ?").run(orderId);
        refundNote = ' Refund queued for admin review.';
      }
    } else {
      db.prepare("UPDATE orders SET status = 'Cancelled' WHERE id = ?").run(orderId);
    }

    const ships = db.prepare('SELECT id, tracking_code FROM shipments WHERE order_id = ?').all(orderId) as Array<{
      id: string;
      tracking_code: string;
    }>;
    const ws = getWs();
    for (const sh of ships) {
      db.prepare(
        `INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at)
         VALUES (?, ?, ?, 'cancelled', 'Order Cancelled', ?, ?, 'customer', ?, ?)`
      ).run(`te-can-${Date.now()}-${Math.floor(Math.random() * 999)}`, sh.id, sh.tracking_code, String(order.kogi_zone || 'Kogi State'), reason, user.full_name, now);
      if (ws && sh.tracking_code) {
        ws.broadcastTracking(sh.tracking_code, 'shipment:updated', { trackingCode: sh.tracking_code, status: 'Cancelled', updatedAt: now });
      }
    }

    createUserNotification(db, ws, {
      userId: 'owner',
      roleScope: 'admin',
      title: `Customer Cancelled #${orderId}`,
      message: `${user.full_name} cancelled before dispatch (${reason}).${refundNote}`,
      type: 'warning',
      relatedId: orderId,
    });

    res.json({ ok: true, status: 'Cancelled', message: `Order #${orderId} cancelled.${refundNote}` });
  });

  app.post('/api/customer/link-guest-orders', requireUser, (req: AuthedReq, res: Response) => {
    const user = req.authUser!;
    const verified = Boolean((user as Record<string, unknown>).email_verified);
    if (!verified) {
      res.status(403).json({ error: 'Verify your email address before linking prior guest orders.' });
      return;
    }
    const updOrders = db
      .prepare('UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = LOWER(?)')
      .run(user.id, user.email);
    db.prepare('UPDATE shipments SET customer_user_id = ? WHERE customer_user_id IS NULL AND LOWER(customer_email) = LOWER(?)').run(
      user.id,
      user.email
    );
    res.json({ ok: true, linkedCount: Number(updOrders.changes || 0) });
  });

  // ── 13. Secure Guest Order Tracking Verification (6-digit Email OTP) ────
  app.post('/api/tracking/guest/request-code', rateLimit(10, 15 * 60 * 1000), async (req: AuthedReq, res: Response) => {
    const query = sanitizeText(req.body.query, 60).toUpperCase();
    const emailOrPhone = sanitizeText(req.body.emailOrPhone, 120).toLowerCase();
    if (!query || !emailOrPhone) {
      res.status(400).json({ error: 'Enter both Order ID / Tracking Code and the checkout email or phone number.' });
      return;
    }

    const order = db
      .prepare(
        `SELECT o.* FROM orders o
         LEFT JOIN shipments s ON s.order_id = o.id
         WHERE (UPPER(o.id) = ? OR UPPER(o.tracking_code) = ? OR UPPER(s.tracking_code) = ?)
           AND (LOWER(o.customer_email) = ? OR REPLACE(LOWER(o.customer_phone), ' ', '') = REPLACE(?, ' ', ''))
         LIMIT 1`
      )
      .get(query, query, query, emailOrPhone, emailOrPhone) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'No matching order found for that Tracking Code / Order ID and email/phone.' });
      return;
    }

    const otpId = `gto-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const code = generateSixDigitOtp();
    const targetEmail = String(order.customer_email);
    const now = new Date().toISOString();
    const trackingCode = String(order.tracking_code || '');

    db.prepare('UPDATE guest_tracking_otps SET used = 1 WHERE order_id = ? AND used = 0').run(String(order.id));
    db.prepare(
      `INSERT INTO guest_tracking_otps (id, order_id, tracking_code, target_email, code, attempts, expires_at, used, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?)`
    ).run(otpId, String(order.id), trackingCode, targetEmail, code, Date.now() + 15 * 60 * 1000, now);

    const emailDispatch = await dispatchTransactionalEmail(db, {
      to: targetEmail,
      subject: `${code} — Mega Store Order #${String(order.id)} Tracking Verification`,
      template: 'guest_tracking_otp',
      html: buildMegaStoreEmailHtml({
        heading: `Verify Access to Order #${String(order.id)}`,
        bodyLines: [
          'Enter this 6-digit verification code on the Mega Store tracking page to view full shipment details and live delivery timeline:',
        ],
        highlightBox: `${code}`,
      }),
    });

    const [localPart, domain] = targetEmail.split('@');
    const maskedEmail = `${localPart.slice(0, 2)}***@${domain || 'mail'}`;
    res.json({
      sent: true,
      orderId: String(order.id),
      trackingCode: trackingCode || undefined,
      maskedEmail,
      emailDispatch,
    });
  });

  app.post('/api/tracking/guest/verify', rateLimit(20, 15 * 60 * 1000), (req: AuthedReq, res: Response) => {
    const query = sanitizeText(req.body.query, 60).toUpperCase();
    const code = sanitizeText(req.body.code, 16);
    if (!query || !code) {
      res.status(400).json({ error: 'Tracking reference and 6-digit code are required.' });
      return;
    }

    const otpRow = db
      .prepare(
        `SELECT * FROM guest_tracking_otps
         WHERE (UPPER(order_id) = ? OR UPPER(tracking_code) = ?) AND used = 0
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(query, query) as
      | {
          id: string;
          order_id: string;
          tracking_code: string;
          code: string;
          attempts: number;
          expires_at: number;
        }
      | undefined;

    if (!otpRow) {
      res.status(400).json({ error: 'No active verification code found. Request a new code.' });
      return;
    }
    if (otpRow.attempts >= 5) {
      res.status(429).json({ error: 'Too many incorrect attempts. Request a fresh tracking code.' });
      return;
    }
    if (otpRow.expires_at < Date.now()) {
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    if (otpRow.code !== code) {
      db.prepare('UPDATE guest_tracking_otps SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id);
      const rem = Math.max(0, 4 - otpRow.attempts);
      res.status(400).json({ error: `Incorrect 6-digit code. ${rem} attempt${rem === 1 ? '' : 's'} remaining.` });
      return;
    }

    db.prepare('UPDATE guest_tracking_otps SET used = 1 WHERE id = ?').run(otpRow.id);

    const shipment = db
      .prepare('SELECT * FROM shipments WHERE order_id = ? LIMIT 1')
      .get(otpRow.order_id) as Record<string, unknown> | undefined;
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(otpRow.order_id) as Record<string, unknown>;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(otpRow.order_id) as Array<Record<string, unknown>>;
    const events = shipment
      ? (db
          .prepare('SELECT * FROM tracking_events WHERE shipment_id = ? ORDER BY created_at ASC')
          .all(String(shipment.id)) as Array<Record<string, unknown>>)
      : [];

    res.json({
      verified: true,
      trackingCode: shipment ? String(shipment.tracking_code) : String(order.tracking_code || otpRow.order_id),
      parentOrderId: String(order.id),
      sellerName: items[0] ? String(items[0].seller_name) : 'Mega Store Vendor',
      kogiZone: String(order.kogi_zone),
      shippingAddress: String(order.shipping_address),
      status: shipment ? String(shipment.status) : String(order.status),
      paymentStatus: String(order.payment_status),
      estimatedDelivery: shipment?.estimated_delivery_at ? String(shipment.estimated_delivery_at) : undefined,
      items: items.map((i) => ({
        productId: String(i.product_id),
        name: String(i.name),
        price: Number(i.price),
        quantity: Number(i.quantity),
      })),
      events: events.map((e) => ({
        id: String(e.id),
        stepKey: String(e.step_key),
        stepLabel: String(e.step_label),
        locationText: String(e.location_text || ''),
        note: String(e.note || ''),
        actorRole: String(e.actor_role || 'system'),
        actorName: String(e.actor_name || 'Mega Store'),
        createdAt: String(e.created_at),
      })),
      privacyRestricted: false,
    });
  });

  // ── 14. Admin Guest Orders & Customer Delivery Issues Endpoints ─────────
  app.get('/api/admin/guest-orders', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM orders WHERE user_id IS NULL ORDER BY created_at DESC LIMIT 200')
      .all() as Array<Record<string, unknown>>;
    const guestOrders = rows.map((o) => {
      const items = db
        .prepare('SELECT name, quantity, price FROM order_items WHERE order_id = ?')
        .all(String(o.id)) as Array<Record<string, unknown>>;
      return {
        id: String(o.id),
        customerName: String(o.customer_name),
        customerEmail: String(o.customer_email),
        customerPhone: String(o.customer_phone),
        kogiZone: String(o.kogi_zone),
        total: Number(o.total),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        trackingCode: o.tracking_code ? String(o.tracking_code) : undefined,
        itemCount: items.reduce((s, it) => s + Number(it.quantity || 1), 0),
        createdAt: String(o.created_at),
      };
    });
    res.json({ guestOrders });
  });

  app.post('/api/admin/guest-orders/:id/convert', requireAdmin, (req: AuthedReq, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Guest order not found.' });
      return;
    }
    const email = String(order.customer_email).trim().toLowerCase();
    let user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as Record<string, unknown> | undefined;
    if (!user) {
      const userId = `user-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const now = new Date().toISOString();
      const affCode = `MEGA${Math.floor(1000 + Math.random() * 8999)}`;
      db.prepare(
        `INSERT INTO users (id, full_name, email, phone, password_hash, role, email_verified, affiliate_code, rewards_points, created_at)
         VALUES (?, ?, ?, ?, ?, 'buyer', 1, ?, 250, ?)`
      ).run(userId, String(order.customer_name), email, String(order.customer_phone), hashPassword(generateOpaqueToken(16)), affCode, now);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
    }
    const targetUserId = String(user.id);
    const linked = db
      .prepare('UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = ?')
      .run(targetUserId, email);
    db.prepare('UPDATE shipments SET customer_user_id = ? WHERE customer_user_id IS NULL AND LOWER(customer_email) = ?').run(
      targetUserId,
      email
    );
    logAudit(req.authUser?.id || 'owner', req.authUser?.email || 'owner@megastore.com', 'guest_convert', `Linked guest order #${orderId} (${email}) -> ${targetUserId}`);
    res.json({ ok: true, userId: targetUserId, linkedCount: Number(linked.changes || 0) });
  });

  app.get('/api/admin/order-issues', requireAdmin, (_req: AuthedReq, res: Response) => {
    const rows = db
      .prepare(
        `SELECT oi.*, o.customer_name, o.kogi_zone, o.tracking_code
         FROM order_issues oi
         LEFT JOIN orders o ON o.id = oi.order_id
         ORDER BY oi.created_at DESC
         LIMIT 200`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({
      issues: rows.map((r) => ({
        id: String(r.id),
        orderId: String(r.order_id),
        suborderId: r.suborder_id ? String(r.suborder_id) : undefined,
        userId: String(r.user_id),
        customerName: String(r.customer_name || ''),
        customerEmail: String(r.customer_email),
        kogiZone: String(r.kogi_zone || ''),
        trackingCode: r.tracking_code ? String(r.tracking_code) : undefined,
        issueType: String(r.issue_type),
        message: String(r.message),
        status: String(r.status),
        adminNote: String(r.admin_note || ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  });

  app.patch('/api/admin/order-issues/:id', requireAdmin, (req: AuthedReq, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const status = sanitizeText(req.body.status, 30) || 'resolved';
    const adminNote = sanitizeText(req.body.adminNote, 500);
    const row = db.prepare('SELECT * FROM order_issues WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order issue not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE order_issues SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?').run(status, adminNote, now, id);
    if (row.user_id) {
      createUserNotification(db, getWs(), {
        userId: String(row.user_id),
        roleScope: 'customer',
        title: `Update on Order #${String(row.order_id)} Issue`,
        message: adminNote || `Status updated to ${status.toUpperCase()}.`,
        type: status === 'resolved' ? 'success' : 'info',
        linkTab: 'account-settings',
        relatedId: String(row.order_id),
      });
    }
    res.json({ ok: true });
  });
}

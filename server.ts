import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { getDb } from './server/db.ts';
import {
  ADMIN_PASSCODE_RUNTIME,
  SESSION_TTL_MS,
  clearSessionCookie,
  generateOpaqueToken,
  generateSixDigitOtp,
  hashPassword,
  hashToken,
  inspectProfileImageDataUrl,
  parseCookie,
  rateLimit,
  sanitizeText,
  setSessionCookie,
  validateSafeUploadDataUrl,
  validateStrongPasswordServer,
  verifyCsrfOnCookieMutation,
  verifyPassword,
} from './server/security.ts';
import {
  buildMegaStoreEmailHtml,
  dispatchTransactionalEmail,
  getEmailProviderConfig,
  processEmailQueueBatch,
  retryEmailLog,
} from './server/email.ts';
import {
  initializePaystackPayment,
  isPaystackConfigured,
  recordIdempotentWebhookEvent,
  refundPaystackPayment,
  verifyPaystackPayment,
  verifyPaystackWebhookSignature,
} from './server/paystack.ts';
import { runMegaAiAssistant, runMegaVisualSearch } from './server/ai.ts';
import {
  computeCheckoutQuote,
  createUserNotification,
  generateUniqueTrackingCode,
  getNotificationsForReq,
  getPublicMarketplaceBundle,
  registerMarketplaceAndRevenueRoutes,
  serializeSubordersForScope,
  setupRealtimeWebSocketServer,
  type WsBroadcaster,
} from './server/marketplace.ts';

const PORT = Number(process.env.PORT || 3000);
const db = getDb();

interface DbUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: string;
  email_verified: number;
  avatar_url: string;
  delivery_addresses_json: string;
  business_name: string;
  seller_status: string;
  seller_verified: number;
  seller_bio: string;
  seller_plan: string;
  kyc_doc_name: string;
  kyc_doc_data: string;
  affiliate_code: string | null;
  affiliate_fee_paid: number;
  affiliate_earnings: number;
  seller_earnings: number;
  rewards_points: number;
  vip_tier: string;
  vip_subscription_plan: string;
  vip_expires_at: string | null;
  birthday_claimed: number;
  ai_privacy_consent: number;
  email_opt_out?: number;
  unsubscribe_token?: string;
  affiliate_tier?: string;
  admin_role?: string;
  admin_permissions_json?: string;
  created_at: string;
}

interface AuthedRequest extends Request {
  authUser?: DbUserRow;
  isAdminSession?: boolean;
}

let wsHub: WsBroadcaster | null = null;

function getAppBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0];
  const host = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).toString().split(',')[0];
  return `${proto}://${host}`;
}

function serializeUser(u: DbUserRow) {
  let addresses: string[] = [];
  try {
    addresses = JSON.parse(u.delivery_addresses_json || '[]') as string[];
  } catch {
    addresses = [];
  }
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    emailVerified: Boolean(u.email_verified),
    emailOptOut: Boolean(u.email_opt_out),
    avatarUrl: u.avatar_url || '',
    deliveryAddresses: addresses,
    businessName: u.business_name || undefined,
    sellerStatus: u.seller_status as 'none' | 'pending' | 'approved' | 'rejected',
    sellerVerified: Boolean(u.seller_verified),
    sellerBio: u.seller_bio || '',
    sellerPlan: u.seller_plan as 'free' | 'pro' | 'enterprise',
    kycDocName: u.kyc_doc_name || '',
    affiliateCode: u.affiliate_code || undefined,
    affiliateFeePaid: Boolean(u.affiliate_fee_paid),
    affiliateTier: u.affiliate_tier || (u.affiliate_fee_paid ? 'standard' : 'free'),
    affiliateEarnings: Number(u.affiliate_earnings || 0),
    sellerEarnings: Number(u.seller_earnings || 0),
    rewardsPoints: Number(u.rewards_points || 0),
    vipTier: u.vip_tier || 'Bronze',
    vipSubscriptionPlan: u.vip_subscription_plan || 'none',
    vipExpiresAt: u.vip_expires_at || undefined,
    birthdayClaimed: Boolean(u.birthday_claimed),
    aiPrivacyConsent: Boolean(u.ai_privacy_consent),
    adminRole: u.admin_role || (u.id === 'owner' ? 'super_admin' : ''),
    adminPermissions: safeJsonParse<string[]>(u.admin_permissions_json, u.id === 'owner' ? ['*'] : []),
    createdAt: u.created_at,
  };
}

function extractToken(req: Request, cookieName: string): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  return parseCookie(req, cookieName);
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const now = Date.now();
  const userToken = extractToken(req, 'ms_sid');
  if (userToken) {
    const row = db
      .prepare(
        `SELECT s.user_id, s.is_admin, s.expires_at, u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(hashToken(userToken)) as (DbUserRow & { is_admin: number; expires_at: number }) | undefined;
    if (row && row.expires_at > now) {
      req.authUser = row;
      if (row.is_admin) req.isAdminSession = true;
    }
  }

  const adminToken = extractToken(req, 'ms_admin_sid');
  if (adminToken) {
    const adminRow = db
      .prepare(
        `SELECT s.is_admin, s.expires_at, u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(hashToken(adminToken)) as (DbUserRow & { is_admin: number; expires_at: number }) | undefined;
    if (adminRow && adminRow.is_admin === 1 && adminRow.expires_at > now) {
      req.isAdminSession = true;
      if (!req.authUser) {
        req.authUser = adminRow;
      }
    }
  }

  next();
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const hasAdminRole = Boolean(req.authUser && (req.authUser.id === 'owner' || req.authUser.admin_role));
  if (!req.isAdminSession || !hasAdminRole) {
    res.status(403).json({ error: 'Administrator console authentication required.' });
    return;
  }
  next();
}

function triggerLowStockAlertsIfNeeded(productId: string, name: string, sellerId: string, stock: number): void {
  if (stock > 5) return;
  const nextAvail = stock <= 0 ? 'out_of_stock' : 'low_stock';
  try {
    db.prepare('UPDATE products SET availability = ? WHERE id = ?').run(nextAvail, productId);
  } catch {}
  const title = stock <= 0 ? `Out of Stock Alert: ${name}` : `Low Stock Alert (${stock} left): ${name}`;
  const msg = stock <= 0
    ? `${name} has sold out (0 remaining). Restock immediately.`
    : `${name} now has only ${stock} unit(s) remaining in inventory.`;
  const recipients = sellerId && sellerId !== 'owner' ? ['owner', sellerId] : ['owner'];
  for (const recipientId of recipients) {
    createUserNotification(db, wsHub, {
      userId: recipientId,
      roleScope: recipientId === 'owner' ? 'admin' : 'seller',
      title,
      message: msg,
      type: 'warning',
      linkTab: recipientId === 'owner' ? undefined : 'seller-hub',
      relatedId: productId,
    });
  }
}

function createSessionForUser(userId: string, isAdmin = false): string {
  const token = generateOpaqueToken(32);
  const now = new Date();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, is_admin, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(hashToken(token), userId, isAdmin ? 1 : 0, now.getTime() + SESSION_TTL_MS, now.toISOString());
  return token;
}

function logAudit(actorId: string, actorEmail: string, action: string, details: string): void {
  db.prepare(
    'INSERT INTO audit_logs (id, actor_id, actor_email, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(`aud-${Date.now()}-${Math.floor(Math.random() * 9999)}`, actorId, actorEmail, action, details, new Date().toISOString());
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    return raw ? (JSON.parse(String(raw)) as T) : fallback;
  } catch {
    return fallback;
  }
}

function serializeProduct(row: Record<string, unknown>) {
  const priceHistoryRows = db
    .prepare('SELECT price, recorded_at FROM price_history WHERE product_id = ? ORDER BY recorded_at ASC')
    .all(String(row.id)) as Array<{ price: number; recorded_at: string }>;

  const primaryImg = String(row.image_url || '');
  const extraImages = safeJsonParse<string[]>(row.images_json, []);
  const images = extraImages.length > 0 ? extraImages : primaryImg ? [primaryImg] : [];
  const stock = Number(row.stock || 0);
  const avail =
    String(row.availability || '') ||
    (stock <= 0 ? 'out_of_stock' : stock <= 5 ? 'low_stock' : 'in_stock');

  return {
    id: String(row.id),
    name: String(row.name),
    brand: String(row.brand),
    category: String(row.category),
    subcategory: String(row.subcategory || ''),
    sku: String(row.sku || `MS-${String(row.id).slice(-6).toUpperCase()}`),
    price: Number(row.price),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    description: String(row.description),
    stock,
    availability: avail,
    shippingInfo: String(row.shipping_info || 'Same-day dispatch across Kogi State · 1-3 days nationwide'),
    featuredSection: String(row.featured_section || 'catalog'),
    isFlashSale: Boolean(row.is_flash_sale),
    flashEndsAt: row.flash_ends_at ? String(row.flash_ends_at) : undefined,
    flashDiscountPct: Number(row.flash_discount_pct || 0),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    sellerVerified: Boolean(row.seller_verified),
    affiliateCommissionPct: Number(row.affiliate_commission_pct),
    platformSharePct: Number(row.platform_share_pct),
    artworkType: String(row.artwork_type || 'image'),
    imageUrl: primaryImg,
    images,
    videoUrl: String(row.video_url || ''),
    specs: safeJsonParse<Array<{ label: string; value: string }>>(row.specs_json, []),
    variations: safeJsonParse<Array<{ name: string; options: string[] }>>(row.variations_json, []),
    colors: safeJsonParse<string[]>(row.colors_json, []),
    sizes: safeJsonParse<string[]>(row.sizes_json, []),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    relatedProductIds: safeJsonParse<string[]>(row.related_ids_json, []),
    weightKg: Number(row.weight_kg || 1),
    isSponsored: Boolean(row.is_sponsored),
    isFeaturedStore: Boolean(row.is_featured_store),
    salesCount: Number(row.sales_count || 0),
    viewsCount: Number(row.views_count || 0),
    priceHistory: priceHistoryRows.map((p) => ({ price: p.price, recordedAt: p.recorded_at })),
    createdAt: String(row.created_at),
  };
}

function serializeOrdersForScope(user?: DbUserRow, isAdmin = false) {
  let orderRows: Array<Record<string, unknown>> = [];
  if (isAdmin) {
    orderRows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  } else if (user) {
    orderRows = db
      .prepare(
        `SELECT DISTINCT o.* FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
         WHERE o.user_id = ? OR LOWER(o.customer_email) = LOWER(?) OR oi.seller_id = ?
         OR o.affiliate_code = ? OR ? = 'delivery_agent'
         ORDER BY o.created_at DESC`
      )
      .all(user.id, user.email, user.id, user.affiliate_code || '__none__', user.role) as Array<Record<string, unknown>>;
  }

  return orderRows.map((o) => {
    const items = db
      .prepare('SELECT * FROM order_items WHERE order_id = ?')
      .all(String(o.id)) as Array<Record<string, unknown>>;
    return {
      id: String(o.id),
      invoiceNumber: o.invoice_number ? String(o.invoice_number) : `INV-${String(o.id)}`,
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
      paymentStatus: String(o.payment_status),
      paymentReference: o.payment_reference ? String(o.payment_reference) : undefined,
      paymentVerified: Boolean(o.payment_verified),
      bankTransferRef: o.bank_transfer_ref ? String(o.bank_transfer_ref) : undefined,
      bankTransferSender: o.bank_transfer_sender ? String(o.bank_transfer_sender) : undefined,
      bankTransferProof: o.bank_transfer_proof ? String(o.bank_transfer_proof) : undefined,
      bankVerifiedAt: o.bank_verified_at ? String(o.bank_verified_at) : undefined,
      bankVerifiedBy: o.bank_verified_by ? String(o.bank_verified_by) : undefined,
      trackingCode: o.tracking_code ? String(o.tracking_code) : undefined,
      subtotal: Number(o.subtotal),
      deliveryFee: Number(o.delivery_fee),
      taxAmount: Number(o.tax_amount || 0),
      discount: Number(o.discount || 0),
      total: Number(o.total),
      customerServiceFee: Number(o.platform_service_fee || 0),
      platformShareTotal: Number(o.platform_share_total || 0),
      affiliateCommissionTotal: Number(o.affiliate_commission_total || 0),
      affiliateCode: o.affiliate_code ? String(o.affiliate_code) : undefined,
      promoCode: o.promo_code ? String(o.promo_code) : undefined,
      status: String(o.status),
      deliveryOtp: isAdmin || (user && (user.id === o.user_id || user.role === 'delivery_agent')) ? String(o.delivery_otp || '') : undefined,
      deliveryPartner: String(o.delivery_partner || 'Mega Store Express'),
      proofOfDelivery: String(o.proof_of_delivery || ''),
      createdAt: String(o.created_at),
      items: items.map((i) => ({
        productId: String(i.product_id),
        name: String(i.name),
        price: Number(i.price),
        quantity: Number(i.quantity),
        sellerId: String(i.seller_id),
        sellerName: String(i.seller_name),
        platformShare: Number(i.platform_share),
        affiliateCommission: Number(i.affiliate_commission),
      })),
    };
  });
}

function getPlatformSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

const PROFILE_STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'profile-images');

function getPolicyTokenFromReq(req: Request): string | null {
  const hdr = req.headers['x-policy-token'];
  if (typeof hdr === 'string' && hdr.trim()) {
    return sanitizeText(hdr, 128);
  }
  return parseCookie(req, 'ms_policy_tok');
}

function getActivePolicyRow(): Record<string, unknown> | undefined {
  return db
    .prepare('SELECT * FROM policies WHERE is_active = 1 ORDER BY updated_at DESC LIMIT 1')
    .get() as Record<string, unknown> | undefined;
}

function serializePolicy(row: Record<string, unknown>) {
  let sections: Array<{ number: number; title: string; summary: string; body: string }> = [];
  try {
    sections = JSON.parse(String(row.sections_json || '[]'));
  } catch {
    sections = [];
  }
  return {
    id: String(row.id),
    version: String(row.version),
    title: String(row.title),
    subheading: String(row.subheading),
    sections,
    fullTerms: String(row.full_terms),
    fullPrivacy: String(row.full_privacy),
    isActive: Boolean(row.is_active),
    createdBy: String(row.created_by || 'owner'),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function getPolicyAcceptanceStatus(
  activePolicy: Record<string, unknown> | undefined,
  userId?: string,
  visitorToken?: string | null
): { accepted: boolean; acceptedAt: string | null } {
  if (!activePolicy) return { accepted: true, acceptedAt: null };
  const version = String(activePolicy.version);

  if (userId) {
    const byUser = db
      .prepare('SELECT accepted_at FROM policy_acceptances WHERE user_id = ? AND policy_version = ? ORDER BY accepted_at DESC LIMIT 1')
      .get(userId, version) as { accepted_at: string } | undefined;
    return byUser ? { accepted: true, acceptedAt: byUser.accepted_at } : { accepted: false, acceptedAt: null };
  }

  if (visitorToken) {
    const byVisitor = db
      .prepare('SELECT accepted_at FROM policy_acceptances WHERE visitor_token = ? AND policy_version = ? ORDER BY accepted_at DESC LIMIT 1')
      .get(visitorToken, version) as { accepted_at: string } | undefined;
    if (byVisitor) return { accepted: true, acceptedAt: byVisitor.accepted_at };
  }

  return { accepted: false, acceptedAt: null };
}

function linkVisitorPolicyAcceptanceToUser(userId: string, visitorToken: string | null): void {
  if (!visitorToken) return;
  const rows = db
    .prepare('SELECT id, policy_version FROM policy_acceptances WHERE visitor_token = ? AND user_id IS NULL')
    .all(visitorToken) as Array<{ id: string; policy_version: string }>;

  for (const r of rows) {
    const existsForUser = db
      .prepare('SELECT id FROM policy_acceptances WHERE user_id = ? AND policy_version = ?')
      .get(userId, r.policy_version);
    if (!existsForUser) {
      db.prepare('UPDATE policy_acceptances SET user_id = ? WHERE id = ?').run(userId, r.id);
    }
  }
}

function removeStoredAvatarFile(userId: string, avatarUrl: string): void {
  const prefix = `/api/profile-images/${encodeURIComponent(userId)}/`;
  if (!avatarUrl || !avatarUrl.startsWith(prefix)) return;
  const rawFilename = decodeURIComponent(avatarUrl.slice(prefix.length));
  if (!/^[a-zA-Z0-9._-]+$/.test(rawFilename)) return;
  const userDir = path.resolve(PROFILE_STORAGE_ROOT, userId);
  const resolved = path.resolve(userDir, rawFilename);
  if (!resolved.startsWith(userDir + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Non-fatal cleanup error
  }
}

function generateUniqueAffiliateCode(name: string): string {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'MEGA';
  for (let i = 0; i < 6; i++) {
    const candidate = `${base}${Math.floor(10 + Math.random() * 89)}`;
    const exists = db.prepare('SELECT id FROM users WHERE affiliate_code = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `${base}${Date.now().toString().slice(-4)}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw-body HMAC-SHA512 Paystack webhook MUST run before express.json()
  app.post('/api/webhooks/paystack', express.raw({ type: 'application/json' }), (req: Request, res: Response) => {
    const sig = typeof req.headers['x-paystack-signature'] === 'string' ? req.headers['x-paystack-signature'] : undefined;
    const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''), 'utf8');
    if (!verifyPaystackWebhookSignature(rawBuf, sig)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    try {
      const payload = JSON.parse(rawBuf.toString('utf8')) as {
        event?: string;
        data?: {
          id?: number | string;
          reference?: string;
          amount?: number;
          fees?: number;
          status?: string;
        };
      };
      const eventType = payload.event || 'unknown';
      const ref = payload.data?.reference || '';
      const eventId = `paystack-${payload.data?.id || ref}-${eventType}`;
      if (!recordIdempotentWebhookEvent(db, eventId, 'paystack', eventType, ref)) {
        res.json({ received: true, duplicate: true });
        return;
      }

      if (eventType === 'charge.success' && ref) {
        const orderRow = db.prepare('SELECT * FROM orders WHERE payment_reference = ?').get(ref) as
          | Record<string, unknown>
          | undefined;
        if (orderRow) {
          const feesMajor =
            typeof payload.data?.fees === 'number'
              ? Number((payload.data.fees / 100).toFixed(2))
              : Number(orderRow.payment_processor_fee || 0);
          db.prepare("UPDATE orders SET payment_status = 'paid', payment_processor_fee = ? WHERE id = ?").run(
            feesMajor,
            String(orderRow.id)
          );
          db.prepare(
            `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
             VALUES (?, ?, ?, 'order_payment', ?, ?, 'paystack', 'success', ?)`
          ).run(
            `txn-wh-${Date.now()}`,
            orderRow.user_id ? String(orderRow.user_id) : null,
            String(orderRow.id),
            Number(orderRow.total),
            ref,
            new Date().toISOString()
          );
          if (orderRow.user_id) {
            createUserNotification(db, wsHub, {
              userId: String(orderRow.user_id),
              title: `Payment Confirmed for #${String(orderRow.id)}`,
              message: 'Paystack confirmed your order payment.',
              type: 'success',
              relatedId: String(orderRow.id),
            });
          }
        } else {
          // Check affiliate tier upgrade transaction
          const affTxn = db.prepare('SELECT * FROM transactions WHERE reference = ?').get(ref) as
            | Record<string, unknown>
            | undefined;
          if (affTxn && affTxn.user_id) {
            const tier = String(affTxn.type) === 'affiliate_premium_fee' ? 'premium' : 'standard';
            db.prepare("UPDATE transactions SET status = 'success' WHERE id = ?").run(String(affTxn.id));
            db.prepare(
              "UPDATE users SET affiliate_fee_paid = 1, affiliate_tier = ?, affiliate_paid_at = ? WHERE id = ?"
            ).run(tier, new Date().toISOString(), String(affTxn.user_id));
          }
        }
      }

      res.json({ received: true });
    } catch {
      res.status(400).json({ error: 'Malformed webhook payload.' });
    }
  });

  app.use(express.json({ limit: '8mb' }));
  app.use(verifyCsrfOnCookieMutation);
  app.use(attachSession);

  // ── Service & Config Status (booleans only, never keys) ─────────────────
  app.get('/api/config/status', (req: Request, res: Response) => {
    const emailCfg = getEmailProviderConfig();
    const paystackConfigured = isPaystackConfigured();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const geminiConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      smtpConfigured: emailCfg.smtpConfigured,
      resendConfigured: emailCfg.resendConfigured,
      emailConfigured: emailCfg.anyConfigured,
      paystackConfigured,
      geminiConfigured,
      appUrl: getAppBaseUrl(req),
    });
  });

  // ── Bootstrap Live Marketplace State ────────────────────────────────────
  app.get('/api/bootstrap', (req: AuthedRequest, res: Response) => {
    const productRows = db
      .prepare(
        `SELECT p.*, COALESCE(u.seller_verified, 0) as seller_verified
         FROM products p
         LEFT JOIN users u ON u.id = p.seller_id
         ORDER BY p.is_sponsored DESC, p.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const groupBuysRaw = db
      .prepare(
        `SELECT gb.*, p.name as product_name, p.price as original_price, p.image_url, p.seller_name
         FROM group_buys gb
         JOIN products p ON p.id = gb.product_id
         ORDER BY gb.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const groupBuys = groupBuysRaw.map((g) => {
      const participants = db
        .prepare('SELECT user_id, user_name, joined_at FROM group_buy_participants WHERE group_id = ?')
        .all(String(g.id)) as Array<{ user_id: string; user_name: string; joined_at: string }>;
      return {
        id: String(g.id),
        productId: String(g.product_id),
        productName: String(g.product_name),
        originalPrice: Number(g.original_price),
        imageUrl: String(g.image_url),
        sellerName: String(g.seller_name),
        creatorId: String(g.creator_id),
        creatorName: String(g.creator_name),
        targetParticipants: Number(g.target_participants),
        groupPrice: Number(g.group_price),
        expiresAt: String(g.expires_at),
        status: String(g.status),
        participants: participants.map((pt) => ({
          userId: pt.user_id,
          userName: pt.user_name,
          joinedAt: pt.joined_at,
        })),
      };
    });

    const auctionsRaw = db
      .prepare(
        `SELECT a.*, p.name as product_name, p.image_url, p.category, p.seller_name
         FROM auctions a
         JOIN products p ON p.id = a.product_id
         ORDER BY a.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const auctions = auctionsRaw.map((a) => {
      const bids = db
        .prepare('SELECT id, user_name, amount, created_at FROM auction_bids WHERE auction_id = ? ORDER BY amount DESC LIMIT 10')
        .all(String(a.id)) as Array<{ id: string; user_name: string; amount: number; created_at: string }>;
      return {
        id: String(a.id),
        productId: String(a.product_id),
        productName: String(a.product_name),
        imageUrl: String(a.image_url),
        sellerId: String(a.seller_id),
        sellerName: String(a.seller_name),
        title: String(a.title),
        startPrice: Number(a.start_price),
        minIncrement: Number(a.min_increment),
        currentBid: Number(a.current_bid),
        highestBidderId: a.highest_bidder_id ? String(a.highest_bidder_id) : undefined,
        highestBidderName: a.highest_bidder_name ? String(a.highest_bidder_name) : undefined,
        endsAt: String(a.ends_at),
        status: String(a.status),
        bids: bids.map((b) => ({
          id: b.id,
          userName: b.user_name,
          amount: b.amount,
          createdAt: b.created_at,
        })),
      };
    });

    const liveRaw = db
      .prepare(
        `SELECT ls.*, p.name as product_name, p.price as product_price, p.image_url as product_image
         FROM live_sessions ls
         LEFT JOIN products p ON p.id = ls.featured_product_id
         ORDER BY ls.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const liveSessions = liveRaw.map((s) => {
      const comments = db
        .prepare('SELECT id, user_name, message, created_at FROM live_comments WHERE session_id = ? ORDER BY created_at DESC LIMIT 30')
        .all(String(s.id)) as Array<{ id: string; user_name: string; message: string; created_at: string }>;
      return {
        id: String(s.id),
        sellerId: String(s.seller_id),
        sellerName: String(s.seller_name),
        title: String(s.title),
        featuredProductId: String(s.featured_product_id),
        productName: s.product_name ? String(s.product_name) : 'Featured Item',
        productPrice: s.product_price ? Number(s.product_price) : 0,
        productImage: s.product_image ? String(s.product_image) : '',
        promoCode: String(s.promo_code || ''),
        streamUrl: String(s.stream_url || ''),
        viewerCount: Number(s.viewer_count || 1),
        status: String(s.status),
        comments: comments.reverse().map((c) => ({
          id: c.id,
          userName: c.user_name,
          message: c.message,
          createdAt: c.created_at,
        })),
      };
    });

    const sellerDirectory = (
      db
        .prepare(
          `SELECT id, full_name, business_name, seller_status, seller_verified, seller_bio, seller_plan
           FROM users WHERE role IN ('seller','both')`
        )
        .all() as Array<Record<string, unknown>>
    ).map((s) => {
      const followers = (
        db.prepare('SELECT COUNT(*) as c FROM seller_followers WHERE seller_id = ?').get(String(s.id)) as { c: number }
      ).c;
      return {
        id: String(s.id),
        name: String(s.business_name || s.full_name),
        verified: Boolean(s.seller_verified),
        status: String(s.seller_status),
        bio: String(s.seller_bio || ''),
        plan: String(s.seller_plan || 'free'),
        followersCount: followers,
      };
    });

    const vipPackages = (
      db.prepare('SELECT * FROM vip_packages ORDER BY price ASC').all() as Array<Record<string, unknown>>
    ).map((v) => ({
      id: String(v.id),
      name: String(v.name),
      price: Number(v.price),
      durationDays: Number(v.duration_days),
      benefits: JSON.parse(String(v.benefits_json || '[]')) as string[],
      freeDeliveryThreshold: Number(v.free_delivery_threshold || 0),
    }));

    const challenges = (
      db.prepare('SELECT * FROM reward_challenges').all() as Array<Record<string, unknown>>
    ).map((c) => ({
      id: String(c.id),
      title: String(c.title),
      description: String(c.description),
      pointsReward: Number(c.points_reward),
      targetOrders: Number(c.target_orders),
    }));

    const user = req.authUser;
    let cart: Array<{ productId: string; quantity: number; savedForLater: boolean }> = [];
    let wishlistIds: string[] = [];
    let orderMessages: Array<Record<string, unknown>> = [];
    let priceAlerts: Array<Record<string, unknown>> = [];
    let followedSellerIds: string[] = [];
    let sellerInbox: Array<Record<string, unknown>> = [];

    if (user) {
      cart = (
        db
          .prepare('SELECT product_id, quantity, saved_for_later FROM cart_items WHERE user_id = ?')
          .all(user.id) as Array<{ product_id: string; quantity: number; saved_for_later: number }>
      ).map((c) => ({
        productId: c.product_id,
        quantity: c.quantity,
        savedForLater: Boolean(c.saved_for_later),
      }));

      wishlistIds = (
        db.prepare('SELECT product_id FROM wishlists WHERE user_id = ?').all(user.id) as Array<{ product_id: string }>
      ).map((w) => w.product_id);

      orderMessages = (
        db
          .prepare('SELECT * FROM order_messages WHERE recipient_id = ? ORDER BY created_at DESC')
          .all(user.id) as Array<Record<string, unknown>>
      ).map((m) => ({
        id: String(m.id),
        orderId: String(m.order_id),
        recipientId: String(m.recipient_id),
        recipientName: String(m.recipient_name),
        buyerName: String(m.buyer_name),
        buyerPhone: String(m.buyer_phone),
        kogiZone: String(m.kogi_zone),
        deliveryAddress: String(m.delivery_address),
        summary: String(m.summary),
        productAmount: Number(m.product_amount),
        deliveryFee: Number(m.delivery_fee),
        totalDueOnDelivery: Number(m.total_due_on_delivery),
        platformShare: Number(m.platform_share),
        affiliateCode: m.affiliate_code ? String(m.affiliate_code) : undefined,
        read: Boolean(m.read),
        createdAt: String(m.created_at),
      }));

      priceAlerts = (
        db
          .prepare(
            `SELECT pa.*, p.name as product_name, p.price as current_price
             FROM price_alerts pa
             JOIN products p ON p.id = pa.product_id
             WHERE pa.user_id = ? ORDER BY pa.created_at DESC`
          )
          .all(user.id) as Array<Record<string, unknown>>
      ).map((a) => ({
        id: String(a.id),
        productId: String(a.product_id),
        productName: String(a.product_name),
        currentPrice: Number(a.current_price),
        targetPrice: Number(a.target_price),
        notifyRestock: Boolean(a.notify_restock),
        triggered: Boolean(a.triggered),
        createdAt: String(a.created_at),
      }));

      followedSellerIds = (
        db.prepare('SELECT seller_id FROM seller_followers WHERE user_id = ?').all(user.id) as Array<{ seller_id: string }>
      ).map((f) => f.seller_id);

      sellerInbox = (
        db
          .prepare('SELECT * FROM seller_messages WHERE seller_id = ? OR user_id = ? ORDER BY created_at DESC')
          .all(user.id, user.id) as Array<Record<string, unknown>>
      ).map((m) => ({
        id: String(m.id),
        sellerId: String(m.seller_id),
        userId: String(m.user_id),
        senderName: String(m.sender_name),
        message: String(m.message),
        createdAt: String(m.created_at),
      }));
    }

    const platformCommissionPct = Number(getPlatformSetting('platform_commission_pct', '10'));
    const affiliateActivationFee = Number(getPlatformSetting('affiliate_activation_fee', '15'));
    const heroAnnouncement = getPlatformSetting(
      'hero_announcement',
      'Delivery Before Pay Across Kogi State · Verified Multi-Vendor Marketplace'
    );

    const activePolicyRow = getActivePolicyRow();
    const policyStatus = getPolicyAcceptanceStatus(activePolicyRow, user?.id, getPolicyTokenFromReq(req));
    const marketplaceBundle = getPublicMarketplaceBundle(db);
    const emailCfg = getEmailProviderConfig();

    const settingsBank = {
      bankTransferBank: getPlatformSetting('bank_transfer_bank', 'Moniepoint Microfinance Bank / Zenith Bank'),
      bankTransferAccountName: getPlatformSetting('bank_transfer_account_name', 'Mega Store Official Marketplace'),
      bankTransferAccountNumber: getPlatformSetting('bank_transfer_account_number', '8025550199'),
      guestCheckoutEnabled: getPlatformSetting('guest_checkout_enabled', '1') !== '0',
      pwaInstallPromptEnabled: getPlatformSetting('pwa_install_prompt_enabled', '1') !== '0',
      pwaPromptTitle: getPlatformSetting('pwa_prompt_title', 'Enjoy a Better Shopping Experience!'),
      pwaPromptMessage: getPlatformSetting(
        'pwa_prompt_message',
        'Install the Mega Store app for instant deal alerts, live Kogi order tracking, and one-tap Naira checkout.'
      ),
      pwaPromoBanner: getPlatformSetting(
        'pwa_promo_banner',
        'Install Mega Store App for Faster Shopping & Instant Deal Alerts'
      ),
    };

    res.json({
      user: user ? serializeUser(user) : null,
      adminAuthenticated: Boolean(req.isAdminSession),
      activePolicy: activePolicyRow ? serializePolicy(activePolicyRow) : null,
      policyAccepted: policyStatus.accepted,
      policyAcceptedAt: policyStatus.acceptedAt,
      products: productRows.map(serializeProduct),
      cart,
      wishlistIds,
      orders: serializeOrdersForScope(user, Boolean(req.isAdminSession)),
      suborders: serializeSubordersForScope(db, user as never, Boolean(req.isAdminSession)),
      notifications: getNotificationsForReq(db, req as never),
      orderMessages,
      groupBuys,
      auctions,
      liveSessions,
      sellers: sellerDirectory,
      priceAlerts,
      followedSellerIds,
      sellerInbox,
      vipPackages,
      challenges,
      ...marketplaceBundle,
      settings: {
        platformCommissionPct,
        affiliateActivationFee,
        heroAnnouncement,
        ...settingsBank,
      },
      configStatus: {
        smtpConfigured: emailCfg.smtpConfigured,
        resendConfigured: emailCfg.resendConfigured,
        emailConfigured: emailCfg.anyConfigured,
        paystackConfigured: isPaystackConfigured(),
        geminiConfigured: Boolean(
          (process.env.GEMINI_API_KEY || '').trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
        ),
      },
    });
  });

  // ── Policy Acceptance & Retrieval ───────────────────────────────────────
  app.get('/api/policies/active', (req: AuthedRequest, res: Response) => {
    const activePolicyRow = getActivePolicyRow();
    const status = getPolicyAcceptanceStatus(activePolicyRow, req.authUser?.id, getPolicyTokenFromReq(req));
    res.json({
      policy: activePolicyRow ? serializePolicy(activePolicyRow) : null,
      accepted: status.accepted,
      acceptedAt: status.acceptedAt,
    });
  });

  app.post('/api/policies/accept', rateLimit(20, 10 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    if (req.body.agreed !== true) {
      res.status(400).json({ error: 'You must read and check the policy agreement box before continuing.' });
      return;
    }

    const activePolicyRow = getActivePolicyRow();
    if (!activePolicyRow) {
      res.status(404).json({ error: 'No active policy document is configured.' });
      return;
    }

    const requestedVersion = sanitizeText(req.body.policyVersion, 40);
    const activeVersion = String(activePolicyRow.version);
    if (requestedVersion && requestedVersion !== activeVersion) {
      res.status(409).json({ error: 'A newer policy version was published. Please review and accept the latest policy.' });
      return;
    }

    const visitorToken =
      sanitizeText(req.body.policyToken, 128) || getPolicyTokenFromReq(req) || generateOpaqueToken(24);
    const now = new Date().toISOString();
    const userId = req.authUser?.id || null;

    const existing = userId
      ? db
          .prepare('SELECT id, accepted_at FROM policy_acceptances WHERE user_id = ? AND policy_version = ?')
          .get(userId, activeVersion)
      : db
          .prepare('SELECT id, accepted_at FROM policy_acceptances WHERE visitor_token = ? AND policy_version = ?')
          .get(visitorToken, activeVersion);

    if (!existing) {
      const id = `pa-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
      const ipHint = sanitizeText(String(req.ip || req.socket.remoteAddress || ''), 60);
      const userAgent = sanitizeText(String(req.headers['user-agent'] || ''), 160);
      db.prepare(
        `INSERT INTO policy_acceptances (id, policy_id, policy_version, user_id, visitor_token, accepted_at, ip_hint, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, String(activePolicyRow.id), activeVersion, userId, visitorToken, now, ipHint, userAgent);
    }

    setSessionCookie(res, 'ms_policy_tok', visitorToken, 365 * 24 * 60 * 60 * 1000);
    res.json({
      ok: true,
      accepted: true,
      policyVersion: activeVersion,
      acceptedAt: existing ? String((existing as { accepted_at: string }).accepted_at) : now,
      policyToken: visitorToken,
    });
  });

  // ── Real Auth Endpoints ─────────────────────────────────────────────────
  app.post('/api/auth/register', rateLimit(12, 15 * 60 * 1000), async (req: AuthedRequest, res: Response) => {
    const fullName = sanitizeText(req.body.fullName, 80);
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const phone = sanitizeText(req.body.phone, 40);
    const password = String(req.body.password || '');
    const confirmPassword = req.body.confirmPassword !== undefined ? String(req.body.confirmPassword) : password;
    const roleRaw = sanitizeText(req.body.role, 20);
    const role = ['buyer', 'seller', 'affiliate', 'both', 'delivery_agent'].includes(roleRaw)
      ? roleRaw
      : 'buyer';
    const businessName = sanitizeText(req.body.businessName, 100);

    if (!fullName || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid full name and email address are required.' });
      return;
    }
    if (!validateStrongPasswordServer(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters with uppercase, lowercase, digit, and special character.',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const userId = `user-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const affiliateCode = generateUniqueAffiliateCode(fullName);
    const unsubToken = generateOpaqueToken(16);
    const createdAt = new Date().toISOString();
    const isSellerRole = role === 'seller' || role === 'both';

    db.prepare(
      `INSERT INTO users (
        id, full_name, email, phone, password_hash, role, email_verified,
        business_name, seller_status, seller_verified, affiliate_code, rewards_points,
        unsubscribe_token, affiliate_tier, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, 250, ?, 'free', ?)`
    ).run(
      userId,
      fullName,
      email,
      phone,
      hashPassword(password),
      role,
      businessName || (isSellerRole ? `${fullName} Store` : ''),
      isSellerRole ? 'pending' : 'none',
      affiliateCode,
      unsubToken,
      createdAt
    );

    const verifyToken = generateOpaqueToken(24);
    const verifyCode = generateSixDigitOtp();
    const otpTtlMs = 15 * 60 * 1000;
    db.prepare(
      `INSERT INTO email_tokens (token, user_id, type, target_email, code, expires_at, attempts, last_sent_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(verifyToken, userId, 'verify_email', email, verifyCode, Date.now() + otpTtlMs, Date.now(), createdAt);

    const verifyUrl = `${getAppBaseUrl(req)}/?verifyToken=${encodeURIComponent(verifyToken)}`;
    const emailResult = await dispatchTransactionalEmail(db, {
      to: email,
      subject: `${verifyCode} is your Mega Store verification code`,
      template: 'verify_email',
      html: buildMegaStoreEmailHtml({
        heading: `Welcome to Mega Store, ${fullName}!`,
        bodyLines: [
          'Use the 6-digit verification code below to verify your email address and unlock your Mega Store account. This code expires in 15 minutes.',
          'Never share your verification code with anyone.',
        ],
        highlightBox: `${verifyCode}`,
        ctaLabel: 'Or Click to Verify Instantly',
        ctaUrl: verifyUrl,
      }),
    });

    const token = createSessionForUser(userId, false);
    setSessionCookie(res, 'ms_sid', token);
    const visitorPolicyToken = getPolicyTokenFromReq(req) || sanitizeText(req.body.policyToken, 128) || null;
    linkVisitorPolicyAcceptanceToUser(userId, visitorPolicyToken);
    const activePolicyRow = getActivePolicyRow();
    const policyStatus = getPolicyAcceptanceStatus(activePolicyRow, userId, visitorPolicyToken);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;

    res.status(201).json({
      user: serializeUser(userRow),
      token,
      policyAccepted: policyStatus.accepted,
      verificationRequired: true,
      emailDispatch: emailResult,
    });
  });

  const handleEmailSignInStart = async (req: AuthedRequest, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const roleRaw = sanitizeText(req.body.role, 20);
    const role = ['buyer', 'seller', 'affiliate', 'both'].includes(roleRaw) ? roleRaw : 'buyer';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    let userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as DbUserRow | undefined;
    if (userRow && userRow.id === 'owner') {
      res.status(403).json({ error: 'Owner account requires password sign in.' });
      return;
    }

    const prev = db
      .prepare(
        "SELECT last_sent_at FROM email_tokens WHERE LOWER(target_email) = ? AND type = 'email_signin_otp' AND used = 0 ORDER BY created_at DESC LIMIT 1"
      )
      .get(email) as { last_sent_at?: number } | undefined;
    if (prev && prev.last_sent_at && Date.now() - prev.last_sent_at < 30_000) {
      const waitSec = Math.ceil((30_000 - (Date.now() - prev.last_sent_at)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting a new sign-in code.` });
      return;
    }

    let isNewAccount = false;
    if (!userRow) {
      isNewAccount = true;
      const rawName = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, ' ').trim();
      const prettyName = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : 'Mega Store Member';
      const userId = `user-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const affiliateCode = generateUniqueAffiliateCode(prettyName);
      const createdAt = new Date().toISOString();
      const isSellerRole = role === 'seller' || role === 'both';

      db.prepare(
        `INSERT INTO users (
          id, full_name, email, phone, password_hash, role, email_verified,
          business_name, seller_status, seller_verified, affiliate_code, rewards_points, created_at
        ) VALUES (?, ?, ?, '', ?, ?, 0, ?, ?, 0, ?, 250, ?)`
      ).run(
        userId,
        prettyName,
        email,
        hashPassword(generateOpaqueToken(16)),
        role,
        isSellerRole ? `${prettyName} Store` : '',
        isSellerRole ? 'pending' : 'none',
        affiliateCode,
        createdAt
      );
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    }

    // Invalidate older unused sign-in OTPs for this email
    db.prepare(
      "UPDATE email_tokens SET used = 1 WHERE LOWER(target_email) = ? AND type = 'email_signin_otp' AND used = 0"
    ).run(email);

    const otpToken = generateOpaqueToken(24);
    const otpCode = generateSixDigitOtp();
    const nowMs = Date.now();
    db.prepare(
      `INSERT INTO email_tokens (token, user_id, type, target_email, code, expires_at, attempts, last_sent_at, created_at)
       VALUES (?, ?, 'email_signin_otp', ?, ?, ?, 0, ?, ?)`
    ).run(otpToken, userRow.id, email, otpCode, nowMs + 15 * 60 * 1000, nowMs, new Date().toISOString());

    const emailDispatch = await dispatchTransactionalEmail(db, {
      to: email,
      subject: `${otpCode} is your Mega Store sign-in verification code`,
      template: 'email_signin_otp',
      html: buildMegaStoreEmailHtml({
        heading: `Verify your Mega Store sign-in`,
        bodyLines: [
          `Hi ${userRow.full_name}, enter the 6-digit verification code below to sign in securely and stay logged in for 15+ days.`,
          'This code expires in 15 minutes. If you did not request it, you can ignore this email.',
        ],
        highlightBox: `${otpCode}`,
      }),
    });

    res.json({
      verificationRequired: true,
      email,
      isNewAccount,
      emailDispatch,
      message:
        emailDispatch.status === 'sent'
          ? `We sent a 6-digit verification code to ${email}. Enter it below to complete sign-in.`
          : `Verification code generated for ${email}. Check email logs or configure email delivery in Admin Settings.`,
    });
  };

  app.post('/api/auth/email-signin/start', rateLimit(12, 15 * 60 * 1000), handleEmailSignInStart);
  // Legacy endpoint upgraded: ALWAYS requires 6-digit email OTP verification (no unverified session bypass)
  app.post('/api/auth/quick-email', rateLimit(12, 15 * 60 * 1000), handleEmailSignInStart);

  app.post('/api/auth/email-signin/verify', rateLimit(20, 15 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const code = sanitizeText(req.body.code, 16);
    if (!email || !code) {
      res.status(400).json({ error: 'Email and 6-digit verification code are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT token, user_id, target_email, code, expires_at, used, attempts
         FROM email_tokens
         WHERE LOWER(target_email) = ? AND type = 'email_signin_otp' AND used = 0
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(email) as
      | {
          token: string;
          user_id: string;
          target_email: string;
          code: string;
          expires_at: number;
          used: number;
          attempts: number;
        }
      | undefined;

    if (!row) {
      res.status(400).json({ error: 'No active sign-in code found. Request a fresh verification code.' });
      return;
    }
    if (row.attempts >= 5) {
      res.status(429).json({ error: 'Too many failed attempts. Please request a new verification code.' });
      return;
    }
    if (row.expires_at < Date.now()) {
      res.status(400).json({ error: 'Verification code expired. Request a new code.' });
      return;
    }
    if (row.code !== code) {
      db.prepare('UPDATE email_tokens SET attempts = attempts + 1 WHERE token = ?').run(row.token);
      const remaining = Math.max(0, 4 - row.attempts);
      res.status(400).json({
        error: `Incorrect 6-digit code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
      return;
    }

    db.prepare('UPDATE email_tokens SET used = 1 WHERE token = ?').run(row.token);
    db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(row.user_id);

    // Link any previous guest orders/shipments matching this verified email to the customer account
    db.prepare('UPDATE orders SET user_id = ? WHERE user_id IS NULL AND LOWER(customer_email) = ?').run(
      row.user_id,
      email
    );
    db.prepare('UPDATE shipments SET customer_user_id = ? WHERE customer_user_id IS NULL AND LOWER(customer_email) = ?').run(
      row.user_id,
      email
    );

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id) as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const token = createSessionForUser(userRow.id, false);
    setSessionCookie(res, 'ms_sid', token);
    const visitorPolicyToken = getPolicyTokenFromReq(req) || sanitizeText(req.body.policyToken, 128) || null;
    linkVisitorPolicyAcceptanceToUser(userRow.id, visitorPolicyToken);
    const policyStatus = getPolicyAcceptanceStatus(getActivePolicyRow(), userRow.id, visitorPolicyToken);
    res.json({
      user: serializeUser(userRow),
      token,
      policyAccepted: policyStatus.accepted,
      orders: serializeOrdersForScope(userRow, false),
      suborders: serializeSubordersForScope(db, userRow as never, false),
    });
  });

  const handleVerifyEmailOtp = (req: AuthedRequest, res: Response) => {
    const tokenInput = sanitizeText(req.body.token, 128);
    const codeInput = sanitizeText(req.body.code, 16);
    const emailInput = sanitizeText(req.body.email, 120).toLowerCase();
    const now = Date.now();

    if (tokenInput) {
      const row = db
        .prepare(
          `SELECT token, user_id, target_email, expires_at, used, attempts
           FROM email_tokens WHERE token = ? AND type = 'verify_email'`
        )
        .get(tokenInput) as
        | { token: string; user_id: string; target_email: string; expires_at: number; used: number; attempts: number }
        | undefined;
      if (!row || row.used || row.expires_at < now) {
        res.status(400).json({ error: 'Verification link is invalid or expired.' });
        return;
      }
      db.prepare('UPDATE users SET email_verified = 1, email = ? WHERE id = ?').run(row.target_email, row.user_id);
      db.prepare('UPDATE email_tokens SET used = 1 WHERE token = ?').run(row.token);
      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id) as unknown as DbUserRow;
      res.json({ verified: true, user: serializeUser(updatedUser) });
      return;
    }

    if (!codeInput) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }

    // Look up latest unused verification token for authenticated user OR provided email
    const latestToken = req.authUser
      ? (db
          .prepare(
            `SELECT token, user_id, target_email, code, expires_at, used, attempts
             FROM email_tokens WHERE user_id = ? AND type = 'verify_email' AND used = 0
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(req.authUser.id) as
          | { token: string; user_id: string; target_email: string; code: string; expires_at: number; used: number; attempts: number }
          | undefined)
      : emailInput
        ? (db
            .prepare(
              `SELECT token, user_id, target_email, code, expires_at, used, attempts
               FROM email_tokens WHERE LOWER(target_email) = ? AND type = 'verify_email' AND used = 0
               ORDER BY created_at DESC LIMIT 1`
            )
            .get(emailInput) as
            | { token: string; user_id: string; target_email: string; code: string; expires_at: number; used: number; attempts: number }
            | undefined)
        : undefined;

    if (!latestToken) {
      res.status(400).json({ error: 'No active verification code found. Request a new code.' });
      return;
    }
    if (latestToken.attempts >= 5) {
      res.status(429).json({ error: 'Too many failed attempts. Please request a fresh verification code.' });
      return;
    }
    if (latestToken.expires_at < now) {
      res.status(400).json({ error: 'Verification code expired (15m limit). Click Resend Code.' });
      return;
    }
    if (latestToken.code !== codeInput) {
      db.prepare('UPDATE email_tokens SET attempts = attempts + 1 WHERE token = ?').run(latestToken.token);
      const remaining = Math.max(0, 4 - latestToken.attempts);
      res.status(400).json({
        error: `Incorrect 6-digit code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
      return;
    }

    db.prepare('UPDATE users SET email_verified = 1, email = ? WHERE id = ?').run(
      latestToken.target_email,
      latestToken.user_id
    );
    db.prepare('UPDATE email_tokens SET used = 1 WHERE token = ?').run(latestToken.token);
    createUserNotification(db, wsHub, {
      userId: latestToken.user_id,
      title: 'Email Address Verified',
      message: 'Your email verification is complete and security alerts are active.',
      type: 'success',
    });

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(latestToken.user_id) as unknown as DbUserRow;
    res.json({ verified: true, user: serializeUser(updatedUser) });
  };

  app.post('/api/auth/verify-email', rateLimit(20, 15 * 60 * 1000), handleVerifyEmailOtp);
  app.post('/api/auth/verify-email-code', rateLimit(20, 15 * 60 * 1000), handleVerifyEmailOtp);

  app.post(
    '/api/auth/resend-verification',
    rateLimit(6, 10 * 60 * 1000),
    requireUser,
    async (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      if (user.email_verified) {
        res.json({ alreadyVerified: true, user: serializeUser(user) });
        return;
      }

      const prev = db
        .prepare(
          "SELECT last_sent_at FROM email_tokens WHERE user_id = ? AND type = 'verify_email' ORDER BY created_at DESC LIMIT 1"
        )
        .get(user.id) as { last_sent_at: number } | undefined;
      if (prev && prev.last_sent_at && Date.now() - prev.last_sent_at < 60_000) {
        const waitSec = Math.ceil((60_000 - (Date.now() - prev.last_sent_at)) / 1000);
        res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
        return;
      }

      // Invalidate older unused tokens
      db.prepare("UPDATE email_tokens SET used = 1 WHERE user_id = ? AND type = 'verify_email' AND used = 0").run(user.id);

      const verifyToken = generateOpaqueToken(24);
      const verifyCode = generateSixDigitOtp();
      const nowMs = Date.now();
      db.prepare(
        `INSERT INTO email_tokens (token, user_id, type, target_email, code, expires_at, attempts, last_sent_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(verifyToken, user.id, 'verify_email', user.email, verifyCode, nowMs + 15 * 60 * 1000, nowMs, new Date().toISOString());

      const verifyUrl = `${getAppBaseUrl(req)}/?verifyToken=${encodeURIComponent(verifyToken)}`;
      const emailDispatch = await dispatchTransactionalEmail(db, {
        to: user.email,
        subject: `${verifyCode} is your Mega Store verification code`,
        template: 'verify_email_resend',
        html: buildMegaStoreEmailHtml({
          heading: 'Verify your Mega Store email',
          bodyLines: ['Enter this 6-digit verification code (valid for 15 minutes) or click the button below:'],
          highlightBox: `${verifyCode}`,
          ctaLabel: 'Verify Email Now',
          ctaUrl: verifyUrl,
        }),
      });
      res.json({ emailDispatch, cooldownSeconds: 60 });
    }
  );

  app.post('/api/auth/login', rateLimit(20, 15 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as DbUserRow | undefined;

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionForUser(userRow.id, userRow.id === 'owner');
    setSessionCookie(res, 'ms_sid', token);
    const visitorPolicyToken = getPolicyTokenFromReq(req) || sanitizeText(req.body.policyToken, 128) || null;
    linkVisitorPolicyAcceptanceToUser(userRow.id, visitorPolicyToken);
    const policyStatus = getPolicyAcceptanceStatus(getActivePolicyRow(), userRow.id, visitorPolicyToken);
    res.json({ user: serializeUser(userRow), token, policyAccepted: policyStatus.accepted });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
    const token = extractToken(req, 'ms_sid');
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
    clearSessionCookie(res, 'ms_sid');
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser ? serializeUser(req.authUser) : null });
  });

  app.post('/api/auth/forgot-password', rateLimit(5, 15 * 60 * 1000), async (req: AuthedRequest, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as DbUserRow | undefined;

    if (!userRow) {
      // Never leak email existence unless helpful; still do not crash
      res.json({
        sent: true,
        message: 'If an account matches that email, a password reset link & code have been dispatched.',
      });
      return;
    }

    const resetToken = generateOpaqueToken(24);
    const resetCode = generateSixDigitOtp();
    db.prepare(
      'INSERT INTO email_tokens (token, user_id, type, target_email, code, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(resetToken, userRow.id, 'reset_password', userRow.email, resetCode, Date.now() + 60 * 60 * 1000, new Date().toISOString());

    const resetUrl = `${getAppBaseUrl(req)}/?resetToken=${encodeURIComponent(resetToken)}`;
    const emailDispatch = await dispatchTransactionalEmail(db, {
      to: userRow.email,
      subject: 'Mega Store Password Reset Code & Link',
      template: 'reset_password',
      html: buildMegaStoreEmailHtml({
        heading: 'Reset Your Mega Store Password',
        bodyLines: [
          'We received a password reset request for your Mega Store account. This link expires in 60 minutes.',
        ],
        highlightBox: `Reset Code: ${resetCode}`,
        ctaLabel: 'Reset Password',
        ctaUrl: resetUrl,
      }),
    });

    res.json({
      sent: true,
      emailDispatch,
      message:
        emailDispatch.status === 'sent'
          ? `Password reset email sent to ${userRow.email}. Check your inbox.`
          : 'Email delivery requires RESEND_API_KEY configuration in Settings > Secrets.',
    });
  });

  app.post('/api/auth/reset-password', (req: AuthedRequest, res: Response) => {
    const tokenInput = sanitizeText(req.body.token, 128);
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const codeInput = sanitizeText(req.body.code, 16);
    const newPassword = String(req.body.newPassword || '');

    if (!validateStrongPasswordServer(newPassword)) {
      res.status(400).json({
        error: 'New password must be 8+ chars with uppercase, lowercase, digit, and special character.',
      });
      return;
    }

    let row: { token: string; user_id: string; expires_at: number; used: number } | undefined;
    if (tokenInput) {
      row = db
        .prepare("SELECT token, user_id, expires_at, used FROM email_tokens WHERE token = ? AND type = 'reset_password'")
        .get(tokenInput) as typeof row;
    } else if (email && codeInput) {
      row = db
        .prepare(
          `SELECT token, user_id, expires_at, used FROM email_tokens
           WHERE LOWER(target_email) = ? AND code = ? AND type = 'reset_password'
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(email, codeInput) as typeof row;
    }

    if (!row || row.used || row.expires_at < Date.now()) {
      res.status(400).json({ error: 'Reset token or code is invalid or expired.' });
      return;
    }

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.user_id);
    db.prepare('UPDATE email_tokens SET used = 1 WHERE token = ?').run(row.token);
    res.json({ ok: true });
  });

  // ── Account Settings, Profile Image Storage & Security ──────────────────
  app.post('/api/account/avatar', requireUser, rateLimit(15, 10 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const check = inspectProfileImageDataUrl(String(req.body.imageDataUrl || ''), 5 * 1024 * 1024);
    if (!check.ok || !check.buffer || !check.ext) {
      res.status(400).json({ error: check.error || 'Invalid profile image.' });
      return;
    }

    const userDir = path.resolve(PROFILE_STORAGE_ROOT, user.id);
    if (!userDir.startsWith(PROFILE_STORAGE_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid user storage target.' });
      return;
    }

    fs.mkdirSync(userDir, { recursive: true });
    const filename = `avatar-${Date.now()}-${generateOpaqueToken(6)}.${check.ext}`;
    const targetPath = path.resolve(userDir, filename);
    if (!targetPath.startsWith(userDir + path.sep)) {
      res.status(400).json({ error: 'Invalid file destination.' });
      return;
    }

    const previousAvatarUrl = user.avatar_url || '';
    try {
      // 1. Write new image to private user bucket on disk first
      fs.writeFileSync(targetPath, check.buffer);
      const nextAvatarUrl = `/api/profile-images/${encodeURIComponent(user.id)}/${encodeURIComponent(filename)}`;

      // 2. Persist path in database
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(nextAvatarUrl, user.id);

      // 3. Delete previous file only after DB update succeeded
      if (previousAvatarUrl && previousAvatarUrl !== nextAvatarUrl) {
        removeStoredAvatarFile(user.id, previousAvatarUrl);
      }

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
      res.json({ user: serializeUser(updated), avatarUrl: nextAvatarUrl });
    } catch {
      try {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      } catch {
        // Ignore rollback unlink error
      }
      res.status(500).json({ error: 'Failed to save profile image safely. Please retry.' });
    }
  });

  app.delete('/api/account/avatar', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const previousAvatarUrl = user.avatar_url || '';
    db.prepare("UPDATE users SET avatar_url = '' WHERE id = ?").run(user.id);
    if (previousAvatarUrl) {
      removeStoredAvatarFile(user.id, previousAvatarUrl);
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.get('/api/profile-images/:userId/:filename', requireUser, (req: AuthedRequest, res: Response) => {
    const userId = sanitizeText(req.params.userId, 100);
    const filename = sanitizeText(req.params.filename, 140);

    if (req.authUser!.id !== userId && !req.isAdminSession) {
      res.status(403).json({ error: 'You are not authorized to access this profile image.' });
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid image path.' });
      return;
    }

    const userDir = path.resolve(PROFILE_STORAGE_ROOT, userId);
    const resolved = path.resolve(userDir, filename);
    if (!userDir.startsWith(PROFILE_STORAGE_ROOT + path.sep) || !resolved.startsWith(userDir + path.sep)) {
      res.status(403).json({ error: 'Forbidden path.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Profile image not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(resolved);
  });

  app.patch('/api/account/profile', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const fullName = sanitizeText(req.body.fullName, 80) || user.full_name;
    const phone = sanitizeText(req.body.phone, 40);
    const businessName = sanitizeText(req.body.businessName, 100);
    const sellerBio = sanitizeText(req.body.sellerBio, 400);
    const addressesRaw = Array.isArray(req.body.deliveryAddresses)
      ? req.body.deliveryAddresses.map((a: unknown) => sanitizeText(a, 180)).filter(Boolean).slice(0, 6)
      : null;

    db.prepare(
      `UPDATE users SET full_name = ?, phone = ?, business_name = ?, seller_bio = ?,
       delivery_addresses_json = COALESCE(?, delivery_addresses_json) WHERE id = ?`
    ).run(
      fullName,
      phone,
      businessName,
      sellerBio,
      addressesRaw ? JSON.stringify(addressesRaw) : null,
      user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.post('/api/account/change-password', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (!verifyPassword(currentPassword, user.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (!validateStrongPasswordServer(newPassword)) {
      res.status(400).json({
        error: 'New password must be 8+ chars with uppercase, lowercase, digit, and special character.',
      });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    res.json({ ok: true });
  });

  app.post('/api/account/change-email', requireUser, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const newEmail = sanitizeText(req.body.newEmail, 120).toLowerCase();
    if (!newEmail || !newEmail.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const taken = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(newEmail, user.id);
    if (taken) {
      res.status(409).json({ error: 'Email is already registered to another account.' });
      return;
    }

    const verifyToken = generateOpaqueToken(24);
    const verifyCode = generateSixDigitOtp();
    db.prepare(
      'INSERT INTO email_tokens (token, user_id, type, target_email, code, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(verifyToken, user.id, 'verify_email', newEmail, verifyCode, Date.now() + 24 * 3600 * 1000, new Date().toISOString());

    const verifyUrl = `${getAppBaseUrl(req)}/?verifyToken=${encodeURIComponent(verifyToken)}`;
    const emailDispatch = await dispatchTransactionalEmail(db, {
      to: newEmail,
      subject: 'Confirm your new Mega Store email address',
      template: 'change_email',
      html: buildMegaStoreEmailHtml({
        heading: 'Confirm Email Change',
        bodyLines: [`Click below or enter code ${verifyCode} to update your Mega Store email to ${newEmail}.`],
        highlightBox: `Code: ${verifyCode}`,
        ctaLabel: 'Confirm New Email',
        ctaUrl: verifyUrl,
      }),
    });
    res.json({ emailDispatch });
  });

  app.post('/api/account/privacy', requireUser, (req: AuthedRequest, res: Response) => {
    const consent = req.body.aiPrivacyConsent ? 1 : 0;
    db.prepare('UPDATE users SET ai_privacy_consent = ? WHERE id = ?').run(consent, req.authUser!.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  // ── Cart & Wishlist ─────────────────────────────────────────────────────
  app.put('/api/cart', requireUser, (req: AuthedRequest, res: Response) => {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const userId = req.authUser!.id;
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
    const insert = db.prepare(
      'INSERT OR REPLACE INTO cart_items (id, user_id, product_id, quantity, saved_for_later) VALUES (?, ?, ?, ?, ?)'
    );
    for (const item of items) {
      const productId = sanitizeText(item.productId, 80);
      const quantity = Math.max(1, Math.min(99, Number(item.quantity) || 1));
      const saved = item.savedForLater ? 1 : 0;
      const prodExists = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
      if (prodExists) {
        insert.run(`ci-${userId}-${productId}-${saved}`, userId, productId, quantity, saved);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/wishlist/toggle', requireUser, (req: AuthedRequest, res: Response) => {
    const productId = sanitizeText(req.body.productId, 80);
    const userId = req.authUser!.id;
    const exists = db.prepare('SELECT 1 FROM wishlists WHERE user_id = ? AND product_id = ?').get(userId, productId);
    if (exists) {
      db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(userId, productId);
    } else {
      db.prepare('INSERT INTO wishlists (user_id, product_id, created_at) VALUES (?, ?, ?)').run(
        userId,
        productId,
        new Date().toISOString()
      );
    }
    const all = (db.prepare('SELECT product_id FROM wishlists WHERE user_id = ?').all(userId) as Array<{ product_id: string }>).map(
      (w) => w.product_id
    );
    res.json({ wishlistIds: all });
  });

  // ── Orders, Kogi Delivery & Paystack ────────────────────────────────────
  const KOGI_FEES: Record<string, number> = {
    'Lokoja (State Capital)': 3,
    'Ajaokuta / Adogo': 4,
    'Obajana / Kabba-Bunu': 5,
    'Okene / Okehi / Ogori': 5,
    'Koton-Karfe (Kogi LGA)': 4,
    'Anyigba / Dekina': 5,
    'Idah / Igalamela': 6,
    'Ankpa / Omala / Olamaboro': 6,
    'Isanlu / Yagba East & West': 6,
    'Bassa / Oguma': 5,
  };

  app.post('/api/orders', async (req: AuthedRequest, res: Response) => {
    const guestEnabled = getPlatformSetting('guest_checkout_enabled', '1') !== '0';
    if (!req.authUser && !guestEnabled) {
      res.status(401).json({ error: 'Please sign in or verify your email before placing an order.' });
      return;
    }

    const customerName = sanitizeText(req.body.customerName, 100);
    const customerEmail = sanitizeText(req.body.customerEmail, 120).toLowerCase();
    const customerPhone = sanitizeText(req.body.customerPhone, 40);
    const kogiZone = sanitizeText(req.body.kogiZone, 80) || 'Lokoja (State Capital)';
    const address = sanitizeText(req.body.address, 240);
    const paymentMethod =
      req.body.paymentMethod === 'paystack'
        ? 'paystack'
        : req.body.paymentMethod === 'bank_transfer'
          ? 'bank_transfer'
          : 'pay_on_delivery';
    const bankTransferRef = sanitizeText(req.body.bankTransferRef, 120);
    const bankTransferSender = sanitizeText(req.body.bankTransferSender, 120);
    let bankTransferProof = '';
    if (typeof req.body.bankTransferProof === 'string' && req.body.bankTransferProof.startsWith('data:')) {
      const check = validateSafeUploadDataUrl(req.body.bankTransferProof, 2_500_000);
      if (!check.ok) {
        res.status(400).json({ error: check.error || 'Invalid bank transfer receipt upload.' });
        return;
      }
      bankTransferProof = req.body.bankTransferProof;
    } else if (typeof req.body.bankTransferProof === 'string') {
      bankTransferProof = sanitizeText(req.body.bankTransferProof, 300);
    }

    const promoCode = sanitizeText(req.body.promoCode, 30).toUpperCase();
    const affiliateCodeInput = sanitizeText(req.body.affiliateCode, 30).toUpperCase();
    const cartItems = Array.isArray(req.body.items) ? req.body.items : [];
    const groupId = sanitizeText(req.body.groupId, 80);

    if (!customerName || !customerEmail || !customerPhone || !address || cartItems.length === 0) {
      res.status(400).json({ error: 'Customer contact, Kogi address, and at least one item are required.' });
      return;
    }
    if (paymentMethod === 'bank_transfer' && !bankTransferRef && !bankTransferSender) {
      res.status(400).json({ error: 'Enter your bank transfer reference or sender name for administrator verification.' });
      return;
    }

    const { error: quoteErr, quote } = computeCheckoutQuote(db, {
      items: cartItems,
      kogiZone,
      promoCode,
      affiliateCode: affiliateCodeInput,
      groupId,
      user: req.authUser as never,
    });
    if (quoteErr || !quote) {
      res.status(400).json({ error: quoteErr || 'Unable to validate order items.' });
      return;
    }

    const {
      items: computedItems,
      subtotal,
      deliveryFee,
      customerServiceFee,
      taxAmount,
      discount,
      total,
      estimatedProcessorFee,
      platformShareTotal,
      affiliateCommissionTotal,
      affiliateOwner,
    } = quote;

    const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
    const orderId = `MS-${1051 + orderCount}`;
    const invoiceNumber = `INV-${orderId}`;
    const deliveryOtp = generateSixDigitOtp();
    const createdAt = new Date().toISOString();
    const sellerIds = Array.from(new Set(computedItems.map((i) => i.sellerId)));
    // Bank transfer is ALWAYS pending_verification & payment_verified = 0 until admin manually approves
    const initialPaymentStatus = paymentMethod === 'bank_transfer' ? 'pending_verification' : 'pending';

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO orders (
          id, user_id, customer_name, customer_email, customer_phone, kogi_zone, shipping_address,
          payment_method, payment_status, subtotal, delivery_fee, tax_amount, discount, total,
          platform_share_total, affiliate_commission_total, platform_service_fee, payment_processor_fee,
          affiliate_code, promo_code, status, delivery_otp, delivery_agent_id, delivery_partner,
          currency, invoice_number, bank_transfer_ref, bank_transfer_sender, bank_transfer_proof, payment_verified, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Confirmation', ?, 'agent-musa', 'Mega Store Express', 'NGN', ?, ?, ?, ?, 0, ?)`
      ).run(
        orderId,
        req.authUser?.id || null,
        customerName,
        customerEmail,
        customerPhone,
        kogiZone,
        address,
        paymentMethod,
        initialPaymentStatus,
        subtotal,
        deliveryFee,
        taxAmount,
        discount,
        total,
        platformShareTotal,
        affiliateCommissionTotal,
        customerServiceFee,
        paymentMethod === 'paystack' ? estimatedProcessorFee : 0,
        affiliateOwner ? String(affiliateOwner.affiliate_code || affiliateCodeInput) : null,
        discount > 0 ? promoCode || quote.appliedPromoTitle || 'PROMO' : null,
        deliveryOtp,
        invoiceNumber,
        bankTransferRef,
        bankTransferSender,
        bankTransferProof,
        createdAt
      );

      const insItem = db.prepare(
        `INSERT INTO order_items (id, order_id, product_id, name, price, quantity, seller_id, seller_name, platform_share, affiliate_commission)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const decStock = db.prepare(
        'UPDATE products SET stock = stock - ?, sales_count = sales_count + ? WHERE id = ? AND stock >= ?'
      );

      for (let idx = 0; idx < computedItems.length; idx++) {
        const it = computedItems[idx];
        const upd = decStock.run(it.quantity, it.quantity, it.productId, it.quantity);
        if (upd.changes === 0) {
          throw new Error(`Insufficient stock while reserving ${it.name}.`);
        }
        insItem.run(
          `oi-${orderId}-${idx}`,
          orderId,
          it.productId,
          it.name,
          it.price,
          it.quantity,
          it.sellerId,
          it.sellerName,
          it.platformShare,
          it.affiliateCommission
        );
      }

      // Split into Seller Suborders & AUTOMATICALLY generate unique tracking codes + shipment timelines immediately
      const insSub = db.prepare(
        `INSERT INTO seller_suborders (
          id, order_id, seller_id, seller_name, items_json, subtotal, delivery_fee,
          platform_commission, seller_net, status, tracking_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insShipment = db.prepare(
        `INSERT INTO shipments (
          id, order_id, suborder_id, tracking_code, seller_id, customer_user_id, customer_email,
          kogi_zone, shipping_address, status, courier_id, courier_name, courier_phone,
          gps_active, estimated_delivery_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'agent-musa', 'Mega Store Express', '+234 805 771 2201', 0, ?, ?, ?)`
      );
      const insTrackEv = db.prepare(
        `INSERT INTO tracking_events (
          id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insAffComm = db.prepare(
        `INSERT INTO affiliate_commissions (
          id, affiliate_user_id, order_id, suborder_id, product_id, order_total, commission_pct, amount, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      );

      const generatedCodes: string[] = [];
      const etaIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const initialSubStatus = paymentMethod === 'pay_on_delivery' ? 'Order Confirmed' : 'Order Placed';
      const deliveryPerSeller = Number((deliveryFee / Math.max(1, sellerIds.length)).toFixed(2));
      for (const sid of sellerIds) {
        const sItems = computedItems.filter((i) => i.sellerId === sid);
        const sGross = Number(sItems.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2));
        const sPlatformShare = Number(sItems.reduce((s, i) => s + i.platformShare, 0).toFixed(2));
        const sAffTotal = Number(sItems.reduce((s, i) => s + i.affiliateCommission, 0).toFixed(2));
        const net = Number(Math.max(0, sGross - sPlatformShare - sAffTotal).toFixed(2));
        const subId = `sub-${orderId}-${sid}`;
        const autoTrackingCode = generateUniqueTrackingCode(db);
        const shipmentId = `shp-${orderId}-${sid}`;
        generatedCodes.push(autoTrackingCode);

        insSub.run(
          subId,
          orderId,
          sid,
          sItems[0]?.sellerName || 'Mega Store Vendor',
          JSON.stringify(
            sItems.map((si) => ({
              productId: si.productId,
              name: si.name,
              price: si.price,
              quantity: si.quantity,
            }))
          ),
          sGross,
          deliveryPerSeller,
          sPlatformShare,
          net,
          initialSubStatus,
          autoTrackingCode,
          createdAt,
          createdAt
        );

        insShipment.run(
          shipmentId,
          orderId,
          subId,
          autoTrackingCode,
          sid,
          req.authUser?.id || null,
          customerEmail,
          kogiZone,
          address,
          initialSubStatus,
          etaIso,
          createdAt,
          createdAt
        );

        insTrackEv.run(
          `te-${orderId}-${sid}-1`,
          shipmentId,
          autoTrackingCode,
          'order_placed',
          'Order Placed',
          kogiZone,
          `Order #${orderId} placed for ${sItems[0]?.sellerName || 'Mega Store Vendor'}`,
          'customer',
          customerName,
          createdAt
        );

        if (paymentMethod === 'pay_on_delivery') {
          insTrackEv.run(
            `te-${orderId}-${sid}-2`,
            shipmentId,
            autoTrackingCode,
            'order_confirmed',
            'Order Confirmed',
            kogiZone,
            'Confirmed for Kogi State Delivery-Before-Pay processing',
            'system',
            'Mega Store Dispatch',
            createdAt
          );
        }

        db.prepare('UPDATE users SET seller_earnings = seller_earnings + ? WHERE id = ?').run(net, sid);

        if (affiliateOwner && sAffTotal > 0) {
          for (const si of sItems) {
            if (si.affiliateCommission > 0) {
              const lineSub = si.price * si.quantity;
              const pct = Number(((si.affiliateCommission / Math.max(0.01, lineSub)) * 100).toFixed(1));
              insAffComm.run(
                `acomm-${orderId}-${si.productId}-${Math.floor(Math.random() * 999)}`,
                String(affiliateOwner.id),
                orderId,
                subId,
                si.productId,
                lineSub,
                pct,
                si.affiliateCommission,
                createdAt
              );
            }
          }
        }
      }

      if (generatedCodes.length > 0) {
        db.prepare('UPDATE orders SET tracking_code = ? WHERE id = ?').run(generatedCodes[0], orderId);
      }

      if (affiliateOwner && affiliateCommissionTotal > 0) {
        db.prepare('UPDATE users SET affiliate_earnings = affiliate_earnings + ? WHERE id = ?').run(
          affiliateCommissionTotal,
          String(affiliateOwner.id)
        );
        if (affiliateCodeInput) {
          db.prepare('UPDATE affiliate_links SET conversions_count = conversions_count + 1 WHERE UPPER(tracking_code) = ?').run(
            affiliateCodeInput
          );
        }
      }

      if (req.authUser) {
        db.prepare('UPDATE users SET rewards_points = rewards_points + ? WHERE id = ?').run(
          Math.round(total * 10),
          req.authUser.id
        );
        db.prepare('DELETE FROM cart_items WHERE user_id = ? AND saved_for_later = 0').run(req.authUser.id);
      }

      if (promoCode) {
        db.prepare('UPDATE promotions SET usage_count = usage_count + 1 WHERE UPPER(code) = ?').run(promoCode);
      }

      const summary = `${computedItems.map((i) => `${i.quantity}x ${i.name}`).join(', ')} (₦${subtotal.toFixed(2)}) + ₦${deliveryFee.toFixed(2)} Delivery`;

      const insMsg = db.prepare(
        `INSERT INTO order_messages (
          id, order_id, recipient_id, recipient_name, buyer_name, buyer_phone, kogi_zone,
          delivery_address, summary, product_amount, delivery_fee, total_due_on_delivery,
          platform_share, affiliate_code, read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      );

      insMsg.run(
        `omsg-owner-${orderId}`,
        orderId,
        'owner',
        'Mega Store Owner',
        customerName,
        customerPhone,
        kogiZone,
        address,
        summary,
        subtotal,
        deliveryFee,
        total,
        platformShareTotal,
        affiliateOwner ? String(affiliateOwner.affiliate_code || '') : null,
        createdAt
      );

      for (const sid of sellerIds.filter((s) => s !== 'owner')) {
        const sItems = computedItems.filter((i) => i.sellerId === sid);
        const sAmt = sItems.reduce((s, i) => s + i.price * i.quantity, 0);
        const sShare = sItems.reduce((s, i) => s + i.platformShare, 0);
        insMsg.run(
          `omsg-${sid}-${orderId}`,
          orderId,
          sid,
          sItems[0]?.sellerName || 'Seller',
          customerName,
          customerPhone,
          kogiZone,
          address,
          `${sItems.map((i) => `${i.quantity}x ${i.name}`).join(', ')} (₦${sAmt.toFixed(2)})`,
          sAmt,
          deliveryPerSeller,
          total,
          sShare,
          affiliateOwner ? String(affiliateOwner.affiliate_code || '') : null,
          createdAt
        );
      }

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: txErr instanceof Error ? txErr.message : 'Unable to place order.' });
      return;
    }

    const summary = `${computedItems.map((i) => `${i.quantity}x ${i.name}`).join(', ')} (₦${subtotal.toFixed(2)})`;

    const createdOrderRow = db.prepare('SELECT tracking_code FROM orders WHERE id = ?').get(orderId) as
      | { tracking_code?: string }
      | undefined;
    const primaryTrackingCode = createdOrderRow?.tracking_code || '';

    if (req.authUser) {
      createUserNotification(db, wsHub, {
        userId: req.authUser.id,
        roleScope: 'customer',
        title: `Order #${orderId} Placed`,
        message:
          paymentMethod === 'bank_transfer'
            ? `Bank transfer receipt received. Tracking Code: ${primaryTrackingCode}`
            : `Order placed with ${sellerIds.length} vendor(s). Live Tracking Code: ${primaryTrackingCode}`,
        type: 'success',
        linkTab: 'track-order',
        relatedId: primaryTrackingCode || orderId,
      });
    }
    for (const sid of sellerIds) {
      createUserNotification(db, wsHub, {
        userId: sid,
        roleScope: 'seller',
        title: `New Order #${orderId} (₦${subtotal.toFixed(2)})`,
        message: `${customerName} ordered via ${kogiZone}. Process and prepare dispatch.`,
        type: 'order',
        linkTab: 'seller-hub',
        relatedId: orderId,
      });
    }
    if (!sellerIds.includes('owner') || paymentMethod === 'bank_transfer') {
      createUserNotification(db, wsHub, {
        userId: 'owner',
        roleScope: 'admin',
        title: paymentMethod === 'bank_transfer' ? `Bank Transfer Needs Verification: #${orderId}` : `Order #${orderId} Created`,
        message: `Total ₦${total.toFixed(2)} (${kogiZone}) · Platform commission ₦${platformShareTotal.toFixed(2)}`,
        type: paymentMethod === 'bank_transfer' ? 'warning' : 'order',
        relatedId: orderId,
      });
    }

    // Automatic low-stock notifications for owner & seller when stock drops to <= 5
    for (const it of computedItems) {
      const stockRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(it.productId) as
        | { stock: number }
        | undefined;
      if (stockRow) {
        triggerLowStockAlertsIfNeeded(it.productId, it.name, it.sellerId, Number(stockRow.stock));
      }
    }

    const emailDispatch = await dispatchTransactionalEmail(db, {
      to: customerEmail,
      subject: `Mega Store Order #${orderId} Confirmed · Track ${primaryTrackingCode}`,
      template: 'order_confirmation',
      html: buildMegaStoreEmailHtml({
        heading: `Order #${orderId} Confirmed`,
        bodyLines: [
          `Hi ${customerName}, thank you for shopping on Mega Store!`,
          `Items: ${summary}`,
          `Delivery Zone: ${kogiZone} (${address})`,
          `Subtotal: ₦${subtotal.toFixed(2)} · Delivery: ₦${deliveryFee.toFixed(2)} · Service Fee: ₦${customerServiceFee.toFixed(2)} · Total: ₦${total.toFixed(2)}`,
          `Payment Method: ${paymentMethod === 'paystack' ? 'Paystack Card / Bank' : paymentMethod === 'bank_transfer' ? 'Bank Transfer (Pending Admin Verification)' : 'Delivery Before Pay (Kogi State)'}`,
          `Automatic Tracking Code: ${primaryTrackingCode}`,
        ],
        highlightBox: `Tracking: ${primaryTrackingCode} · Delivery OTP: ${deliveryOtp} · Total: ₦${total.toFixed(2)}`,
        ctaLabel: 'Track My Order Live',
        ctaUrl: `${getAppBaseUrl(req)}/?track=${encodeURIComponent(primaryTrackingCode)}`,
      }),
    });

    await dispatchTransactionalEmail(db, {
      to: 'owner@megastore.com',
      subject: `New Order #${orderId} (₦${total.toFixed(2)}) · ${kogiZone}`,
      template: 'owner_order_alert',
      html: buildMegaStoreEmailHtml({
        heading: `New Order #${orderId}`,
        bodyLines: [
          `Buyer: ${customerName} (${customerPhone})`,
          `Tracking Code: ${primaryTrackingCode}`,
          `Summary: ${summary}`,
          `Payment Method: ${paymentMethod}`,
          `Address: ${address}`,
        ],
        highlightBox: `Platform Share: ₦${platformShareTotal.toFixed(2)} · Total: ₦${total.toFixed(2)}`,
      }),
    });

    let paystackInit = null;
    if (paymentMethod === 'paystack') {
      const ref = `MSPAY-${orderId}-${Date.now()}`;
      db.prepare('UPDATE orders SET payment_reference = ? WHERE id = ?').run(ref, orderId);
      paystackInit = await initializePaystackPayment({
        email: customerEmail,
        amountUsdOrMajor: total,
        reference: ref,
        callbackUrl: `${getAppBaseUrl(req)}/?paystack_ref=${encodeURIComponent(ref)}&order_id=${encodeURIComponent(orderId)}`,
        metadata: { orderId, kogiZone, trackingCode: primaryTrackingCode },
      });
    }

    const savedOrderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    const savedOrder = req.authUser
      ? serializeOrdersForScope(req.authUser, true).find((o) => o.id === orderId)
      : savedOrderRow
        ? {
            id: orderId,
            invoiceNumber,
            customerName,
            customerEmail,
            customerPhone,
            kogiZone,
            shippingAddress: address,
            paymentMethod:
              paymentMethod === 'paystack'
                ? 'Paystack Card / Bank'
                : paymentMethod === 'bank_transfer'
                  ? 'Bank Transfer (Admin Verification)'
                  : 'Pay on Delivery (Kogi State)',
            paymentStatus: initialPaymentStatus,
            paymentVerified: false,
            items: computedItems,
            subtotal,
            deliveryFee,
            taxAmount,
            discount,
            total,
            platformShareTotal,
            affiliateCommissionTotal,
            status: 'Pending Confirmation',
            deliveryOtp,
            trackingCode: primaryTrackingCode,
            createdAt,
          }
        : undefined;
    res.status(201).json({ order: savedOrder, trackingCode: primaryTrackingCode, emailDispatch, paystackInit });
  });

  app.post('/api/payments/paystack/initialize', async (req: AuthedRequest, res: Response) => {
    const orderId = sanitizeText(req.body.orderId, 40);
    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!orderRow) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const ref = `MSPAY-${orderId}-${Date.now()}`;
    db.prepare('UPDATE orders SET payment_reference = ? WHERE id = ?').run(ref, orderId);
    const result = await initializePaystackPayment({
      email: String(orderRow.customer_email),
      amountUsdOrMajor: Number(orderRow.total),
      reference: ref,
      callbackUrl: `${getAppBaseUrl(req)}/?paystack_ref=${encodeURIComponent(ref)}&order_id=${encodeURIComponent(orderId)}`,
      metadata: { orderId },
    });
    res.json(result);
  });

  app.get('/api/payments/paystack/verify/:reference', async (req: AuthedRequest, res: Response) => {
    const reference = sanitizeText(req.params.reference, 120);
    const orderRow = db
      .prepare('SELECT * FROM orders WHERE payment_reference = ?')
      .get(reference) as Record<string, unknown> | undefined;
    if (!orderRow) {
      res.status(404).json({ error: 'Payment reference not found on any Mega Store order.' });
      return;
    }

    const verification = await verifyPaystackPayment(reference, Number(orderRow.total));
    if (verification.verified) {
      db.prepare("UPDATE orders SET payment_status = 'paid' WHERE id = ?").run(String(orderRow.id));
      db.prepare(
        `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
         VALUES (?, ?, ?, 'order_payment', ?, ?, 'paystack', 'success', ?)`
      ).run(
        `txn-${Date.now()}`,
        orderRow.user_id ? String(orderRow.user_id) : null,
        String(orderRow.id),
        verification.amountMajor || Number(orderRow.total),
        reference,
        new Date().toISOString()
      );
    }

    res.json({
      verification,
      orderId: String(orderRow.id),
      paid: verification.verified,
    });
  });

  app.patch('/api/orders/:id/status', requireUser, async (req: AuthedRequest, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const nextStatus = sanitizeText(req.body.status, 50);
    const validStatuses = [
      'Pending Confirmation',
      'Out for Delivery (Kogi)',
      'Delivered & Paid',
      'Cancelled',
    ];
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const user = req.authUser!;
    const ownsItem = db
      .prepare('SELECT 1 FROM order_items WHERE order_id = ? AND seller_id = ?')
      .get(orderId, user.id);
    if (!req.isAdminSession && !ownsItem && user.role !== 'delivery_agent') {
      res.status(403).json({ error: 'Not authorized to update this order.' });
      return;
    }

    const payStatus = nextStatus === 'Delivered & Paid' ? 'paid' : undefined;
    if (payStatus) {
      db.prepare('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?').run(nextStatus, payStatus, orderId);
    } else {
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, orderId);
    }

    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (orderRow) {
      await dispatchTransactionalEmail(db, {
        to: String(orderRow.customer_email),
        subject: `Order #${orderId} Update: ${nextStatus}`,
        template: 'order_status',
        html: buildMegaStoreEmailHtml({
          heading: `Order #${orderId} Status Update`,
          bodyLines: [`Your order status is now: ${nextStatus}`, `Zone: ${String(orderRow.kogi_zone)}`],
        }),
      });
    }

    res.json({ ok: true, status: nextStatus });
  });

  app.post('/api/orders/:id/confirm-delivery-otp', requireUser, (req: AuthedRequest, res: Response) => {
    const orderId = sanitizeText(req.params.id, 40);
    const otp = sanitizeText(req.body.otp, 12);
    const proof = sanitizeText(req.body.proofNote, 200);
    const user = req.authUser!;
    if (!req.isAdminSession && user.role !== 'delivery_agent' && user.id !== 'owner') {
      res.status(403).json({ error: 'Only dispatch agents or owner can confirm delivery OTP.' });
      return;
    }

    const orderRow = db.prepare('SELECT delivery_otp FROM orders WHERE id = ?').get(orderId) as { delivery_otp: string } | undefined;
    if (!orderRow) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (orderRow.delivery_otp !== otp) {
      res.status(400).json({ error: 'Delivery confirmation OTP does not match.' });
      return;
    }

    db.prepare(
      "UPDATE orders SET status = 'Delivered & Paid', payment_status = 'paid', proof_of_delivery = ? WHERE id = ?"
    ).run(proof || `OTP Verified by ${user.full_name}`, orderId);

    res.json({ ok: true, status: 'Delivered & Paid' });
  });

  // ── Products CRUD & Price Alerts ────────────────────────────────────────
  app.post('/api/products', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!req.isAdminSession && user.role !== 'seller' && user.role !== 'both') {
      res.status(403).json({ error: 'Business / Seller account required to publish products.' });
      return;
    }

    const name = sanitizeText(req.body.name, 120);
    const brand = sanitizeText(req.body.brand, 80) || user.business_name || user.full_name;
    const category = sanitizeText(req.body.category, 60) || 'General';
    const price = Math.max(1, Number(req.body.price) || 29);
    const originalPrice = req.body.originalPrice ? Math.max(price, Number(req.body.originalPrice)) : null;
    const stock = Math.max(0, Number(req.body.stock) || 10);
    const description = sanitizeText(req.body.description, 600) || 'Available for Kogi State Delivery Before Pay.';
    const affiliateCommissionPct = Math.min(35, Math.max(1, Number(req.body.affiliateCommissionPct) || 8));
    const isFlashSale = req.body.isFlashSale ? 1 : 0;
    let imageUrl = sanitizeText(req.body.imageUrl, 300) || '/src/assets/images/prod_headphones_luxe_1796679022861.jpg';

    if (typeof req.body.imageDataUrl === 'string' && req.body.imageDataUrl.startsWith('data:')) {
      const check = validateSafeUploadDataUrl(req.body.imageDataUrl, 2_000_000);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      imageUrl = req.body.imageDataUrl;
    }

    if (!name) {
      res.status(400).json({ error: 'Product title is required.' });
      return;
    }

    const id = `prod-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const now = new Date().toISOString();
    const flashEndsAt = isFlashSale ? new Date(Date.now() + 36 * 3600 * 1000).toISOString() : null;
    const flashDiscPct = originalPrice && originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
    const sku = sanitizeText(req.body.sku, 40) || `MS-${Date.now().toString(36).toUpperCase()}`;
    const subcategory = sanitizeText(req.body.subcategory, 60);
    const imagesList = Array.isArray(req.body.images) ? req.body.images.filter((u: unknown) => typeof u === 'string' && u.trim()) : [imageUrl];
    const videoUrl = sanitizeText(req.body.videoUrl, 300);
    const specsJson = JSON.stringify(Array.isArray(req.body.specs) ? req.body.specs : []);
    const colorsJson = JSON.stringify(Array.isArray(req.body.colors) ? req.body.colors : []);
    const sizesJson = JSON.stringify(Array.isArray(req.body.sizes) ? req.body.sizes : []);
    const tagsJson = JSON.stringify(Array.isArray(req.body.tags) ? req.body.tags : []);
    const shippingInfo = sanitizeText(req.body.shippingInfo, 200) || 'Same-day dispatch across Kogi State · 1-3 days nationwide';
    const relatedJson = JSON.stringify(Array.isArray(req.body.relatedProductIds) ? req.body.relatedProductIds : []);
    const availability = sanitizeText(req.body.availability, 30) || (stock <= 0 ? 'out_of_stock' : 'in_stock');
    const isSponsored = req.body.isSponsored ? 1 : 0;
    const weightKg = Math.max(0.1, Number(req.body.weightKg) || 1.0);

    db.prepare(
      `INSERT INTO products (
        id, name, brand, category, subcategory, sku, price, original_price, rating, review_count, description, stock,
        availability, shipping_info, featured_section, is_flash_sale, flash_ends_at, flash_discount_pct, seller_id, seller_name,
        affiliate_commission_pct, platform_share_pct, artwork_type, image_url, images_json, video_url, specs_json, colors_json,
        sizes_json, tags_json, related_ids_json, weight_kg, is_sponsored, sales_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 4.8, 0, ?, ?, ?, ?, 'both', ?, ?, ?, ?, ?, ?, ?, 'image', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      id,
      name,
      brand,
      category,
      subcategory,
      sku,
      price,
      originalPrice,
      description,
      stock,
      availability,
      shippingInfo,
      isFlashSale,
      flashEndsAt,
      flashDiscPct,
      user.id,
      user.business_name || user.full_name,
      affiliateCommissionPct,
      Number(getPlatformSetting('platform_commission_pct', '10')),
      imageUrl,
      JSON.stringify(imagesList),
      videoUrl,
      specsJson,
      colorsJson,
      sizesJson,
      tagsJson,
      relatedJson,
      weightKg,
      isSponsored,
      now
    );

    db.prepare('INSERT INTO price_history (id, product_id, price, recorded_at) VALUES (?, ?, ?, ?)').run(
      `ph-${id}-${Date.now()}`,
      id,
      price,
      now
    );

    const row = db
      .prepare('SELECT p.*, u.seller_verified FROM products p LEFT JOIN users u ON u.id = p.seller_id WHERE p.id = ?')
      .get(id) as Record<string, unknown>;
    res.status(201).json({ product: serializeProduct(row) });
  });

  app.put('/api/products/:id', requireUser, async (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!req.isAdminSession && existing.seller_id !== req.authUser!.id) {
      res.status(403).json({ error: 'You can only edit your own products.' });
      return;
    }

    const name = sanitizeText(req.body.name, 120) || String(existing.name);
    const brand = sanitizeText(req.body.brand, 80) || String(existing.brand);
    const category = sanitizeText(req.body.category, 60) || String(existing.category);
    const subcategory = req.body.subcategory !== undefined ? sanitizeText(req.body.subcategory, 60) : String(existing.subcategory || '');
    const sku = req.body.sku !== undefined ? sanitizeText(req.body.sku, 40) : String(existing.sku || '');
    const price = Math.max(1, Number(req.body.price ?? existing.price));
    const originalPrice = req.body.originalPrice
      ? Number(req.body.originalPrice)
      : existing.original_price != null
        ? Number(existing.original_price)
        : null;
    const stock = Math.max(0, Number(req.body.stock ?? existing.stock));
    const description = sanitizeText(req.body.description, 600) || String(existing.description);
    const affiliateCommissionPct = Math.min(35, Math.max(1, Number(req.body.affiliateCommissionPct ?? existing.affiliate_commission_pct)));
    const isFlashSale = req.body.isFlashSale !== undefined ? (req.body.isFlashSale ? 1 : 0) : Number(existing.is_flash_sale);
    const isSponsored = req.body.isSponsored !== undefined ? (req.body.isSponsored ? 1 : 0) : Number(existing.is_sponsored || 0);
    const imageUrl = req.body.imageUrl ? sanitizeText(req.body.imageUrl, 300) : String(existing.image_url);
    const imagesJson = Array.isArray(req.body.images) ? JSON.stringify(req.body.images) : String(existing.images_json || '[]');
    const videoUrl = req.body.videoUrl !== undefined ? sanitizeText(req.body.videoUrl, 300) : String(existing.video_url || '');
    const specsJson = Array.isArray(req.body.specs) ? JSON.stringify(req.body.specs) : String(existing.specs_json || '[]');
    const colorsJson = Array.isArray(req.body.colors) ? JSON.stringify(req.body.colors) : String(existing.colors_json || '[]');
    const sizesJson = Array.isArray(req.body.sizes) ? JSON.stringify(req.body.sizes) : String(existing.sizes_json || '[]');
    const tagsJson = Array.isArray(req.body.tags) ? JSON.stringify(req.body.tags) : String(existing.tags_json || '[]');
    const relatedJson = Array.isArray(req.body.relatedProductIds) ? JSON.stringify(req.body.relatedProductIds) : String(existing.related_ids_json || '[]');
    const shippingInfo = req.body.shippingInfo !== undefined ? sanitizeText(req.body.shippingInfo, 200) : String(existing.shipping_info || '');
    const availability = req.body.availability !== undefined ? sanitizeText(req.body.availability, 30) : String(existing.availability || 'in_stock');

    db.prepare(
      `UPDATE products SET name = ?, brand = ?, category = ?, subcategory = ?, sku = ?, price = ?, original_price = ?, stock = ?,
       description = ?, affiliate_commission_pct = ?, is_flash_sale = ?, is_sponsored = ?, image_url = ?, images_json = ?,
       video_url = ?, specs_json = ?, colors_json = ?, sizes_json = ?, tags_json = ?, related_ids_json = ?, shipping_info = ?,
       availability = ? WHERE id = ?`
    ).run(
      name,
      brand,
      category,
      subcategory,
      sku,
      price,
      originalPrice,
      stock,
      description,
      affiliateCommissionPct,
      isFlashSale,
      isSponsored,
      imageUrl,
      imagesJson,
      videoUrl,
      specsJson,
      colorsJson,
      sizesJson,
      tagsJson,
      relatedJson,
      shippingInfo,
      availability,
      id
    );

    if (price !== Number(existing.price)) {
      db.prepare('INSERT INTO price_history (id, product_id, price, recorded_at) VALUES (?, ?, ?, ?)').run(
        `ph-${id}-${Date.now()}`,
        id,
        price,
        new Date().toISOString()
      );

      const alerts = db
        .prepare(
          `SELECT pa.id, u.email, u.full_name FROM price_alerts pa
           JOIN users u ON u.id = pa.user_id
           WHERE pa.product_id = ? AND pa.target_price >= ? AND pa.triggered = 0`
        )
        .all(id, price) as Array<{ id: string; email: string; full_name: string }>;
      for (const al of alerts) {
        db.prepare('UPDATE price_alerts SET triggered = 1 WHERE id = ?').run(al.id);
        await dispatchTransactionalEmail(db, {
          to: al.email,
          subject: `Mega Price Alert: ${name} dropped to ₦${price.toFixed(2)}`,
          template: 'price_alert',
          html: buildMegaStoreEmailHtml({
            heading: `Price Drop Alert: ${name}`,
            bodyLines: [
              `Hi ${al.full_name}, "${name}" is now ₦${price.toFixed(2)}, matching your target alert!`,
            ],
            ctaLabel: 'Shop Now on Mega Store',
            ctaUrl: getAppBaseUrl(req),
          }),
        });
      }
    }

    triggerLowStockAlertsIfNeeded(id, name, String(existing.seller_id), stock);

    const updated = db
      .prepare('SELECT p.*, u.seller_verified FROM products p LEFT JOIN users u ON u.id = p.seller_id WHERE p.id = ?')
      .get(id) as Record<string, unknown>;
    res.json({ product: serializeProduct(updated) });
  });

  app.delete('/api/products/:id', requireUser, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT seller_id FROM products WHERE id = ?').get(id) as { seller_id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!req.isAdminSession && existing.seller_id !== req.authUser!.id) {
      res.status(403).json({ error: 'You can only delete your own products.' });
      return;
    }
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // ── Reviews, Q&A, Price Alerts ──────────────────────────────────────────
  app.get('/api/products/:id/community', (req: Request, res: Response) => {
    const productId = sanitizeText(req.params.id, 80);
    const reviews = db
      .prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC')
      .all(productId) as Array<Record<string, unknown>>;
    const questions = db
      .prepare('SELECT * FROM product_questions WHERE product_id = ? ORDER BY created_at DESC')
      .all(productId) as Array<Record<string, unknown>>;

    res.json({
      reviews: reviews.map((r) => ({
        id: String(r.id),
        productId: String(r.product_id),
        userId: String(r.user_id),
        userName: String(r.user_name),
        rating: Number(r.rating),
        comment: String(r.comment),
        mediaUrl: String(r.media_url || ''),
        verifiedPurchase: Boolean(r.verified_purchase),
        createdAt: String(r.created_at),
      })),
      questions: questions.map((q) => ({
        id: String(q.id),
        productId: String(q.product_id),
        userName: String(q.user_name),
        question: String(q.question),
        answer: String(q.answer || ''),
        answeredBy: String(q.answered_by || ''),
        createdAt: String(q.created_at),
      })),
    });
  });

  app.post('/api/products/:id/reviews', requireUser, (req: AuthedRequest, res: Response) => {
    const productId = sanitizeText(req.params.id, 80);
    const rating = Math.min(5, Math.max(1, Number(req.body.rating) || 5));
    const comment = sanitizeText(req.body.comment, 500);
    const mediaUrl = sanitizeText(req.body.mediaUrl, 400);
    if (!comment) {
      res.status(400).json({ error: 'Review comment is required.' });
      return;
    }

    const bought = db
      .prepare(
        `SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE (o.user_id = ? OR LOWER(o.customer_email) = LOWER(?)) AND oi.product_id = ? LIMIT 1`
      )
      .get(req.authUser!.id, req.authUser!.email, productId);

    const revId = `rev-${Date.now()}`;
    db.prepare(
      `INSERT INTO reviews (id, product_id, user_id, user_name, rating, comment, media_url, verified_purchase, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      revId,
      productId,
      req.authUser!.id,
      req.authUser!.full_name,
      rating,
      comment,
      mediaUrl,
      bought ? 1 : 0,
      new Date().toISOString()
    );

    const stats = db
      .prepare('SELECT COUNT(*) as c, AVG(rating) as avg_r FROM reviews WHERE product_id = ?')
      .get(productId) as { c: number; avg_r: number };
    db.prepare('UPDATE products SET review_count = ?, rating = ? WHERE id = ?').run(
      stats.c,
      Number((stats.avg_r || rating).toFixed(1)),
      productId
    );

    res.status(201).json({ ok: true, id: revId });
  });

  app.post('/api/products/:id/questions', requireUser, (req: AuthedRequest, res: Response) => {
    const productId = sanitizeText(req.params.id, 80);
    const question = sanitizeText(req.body.question, 300);
    if (!question) {
      res.status(400).json({ error: 'Question cannot be empty.' });
      return;
    }
    const qid = `pq-${Date.now()}`;
    db.prepare(
      'INSERT INTO product_questions (id, product_id, user_id, user_name, question, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(qid, productId, req.authUser!.id, req.authUser!.full_name, question, new Date().toISOString());
    res.status(201).json({ ok: true, id: qid });
  });

  app.post('/api/questions/:id/answer', requireUser, (req: AuthedRequest, res: Response) => {
    const qid = sanitizeText(req.params.id, 80);
    const answer = sanitizeText(req.body.answer, 400);
    if (!answer) {
      res.status(400).json({ error: 'Answer cannot be empty.' });
      return;
    }
    db.prepare('UPDATE product_questions SET answer = ?, answered_by = ? WHERE id = ?').run(
      answer,
      req.authUser!.business_name || req.authUser!.full_name,
      qid
    );
    res.json({ ok: true });
  });

  app.post('/api/price-alerts', requireUser, (req: AuthedRequest, res: Response) => {
    const productId = sanitizeText(req.body.productId, 80);
    const targetPrice = Math.max(1, Number(req.body.targetPrice) || 50);
    const notifyRestock = req.body.notifyRestock !== false ? 1 : 0;
    const id = `pa-${Date.now()}`;
    db.prepare(
      'INSERT INTO price_alerts (id, user_id, product_id, target_price, notify_restock, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, req.authUser!.id, productId, targetPrice, notifyRestock, new Date().toISOString());
    res.status(201).json({ ok: true, id });
  });

  app.delete('/api/price-alerts/:id', requireUser, (req: AuthedRequest, res: Response) => {
    db.prepare('DELETE FROM price_alerts WHERE id = ? AND user_id = ?').run(
      sanitizeText(req.params.id, 80),
      req.authUser!.id
    );
    res.json({ ok: true });
  });

  // ── Seller KYC, Storefront, Withdrawals, Plans, Messaging, Affiliate ────
  app.get('/api/sellers/:id/storefront', (req: Request, res: Response) => {
    const sellerId = sanitizeText(req.params.id, 80);
    const seller = db
      .prepare('SELECT id, full_name, business_name, seller_status, seller_verified, seller_bio, seller_plan, created_at FROM users WHERE id = ?')
      .get(sellerId) as Record<string, unknown> | undefined;
    if (!seller) {
      res.status(404).json({ error: 'Seller storefront not found.' });
      return;
    }
    const products = (
      db
        .prepare('SELECT p.*, ? as seller_verified FROM products p WHERE p.seller_id = ? ORDER BY p.created_at DESC')
        .all(seller.seller_verified ? 1 : 0, sellerId) as Array<Record<string, unknown>>
    ).map(serializeProduct);
    const followers = (
      db.prepare('SELECT COUNT(*) as c FROM seller_followers WHERE seller_id = ?').get(sellerId) as { c: number }
    ).c;

    res.json({
      seller: {
        id: String(seller.id),
        name: String(seller.business_name || seller.full_name),
        verified: Boolean(seller.seller_verified),
        status: String(seller.seller_status),
        bio: String(seller.seller_bio || ''),
        plan: String(seller.seller_plan || 'free'),
        followersCount: followers,
        joinedAt: String(seller.created_at),
      },
      products,
    });
  });

  app.post('/api/sellers/:id/follow', requireUser, (req: AuthedRequest, res: Response) => {
    const sellerId = sanitizeText(req.params.id, 80);
    const userId = req.authUser!.id;
    const exists = db.prepare('SELECT 1 FROM seller_followers WHERE seller_id = ? AND user_id = ?').get(sellerId, userId);
    if (exists) {
      db.prepare('DELETE FROM seller_followers WHERE seller_id = ? AND user_id = ?').run(sellerId, userId);
      res.json({ following: false });
    } else {
      db.prepare('INSERT INTO seller_followers (seller_id, user_id, created_at) VALUES (?, ?, ?)').run(
        sellerId,
        userId,
        new Date().toISOString()
      );
      res.json({ following: true });
    }
  });

  app.post('/api/sellers/:id/message', requireUser, (req: AuthedRequest, res: Response) => {
    const sellerId = sanitizeText(req.params.id, 80);
    const message = sanitizeText(req.body.message, 500);
    if (!message) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    db.prepare(
      'INSERT INTO seller_messages (id, seller_id, user_id, sender_name, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(`smsg-${Date.now()}`, sellerId, req.authUser!.id, req.authUser!.full_name, message, new Date().toISOString());
    res.status(201).json({ ok: true });
  });

  app.post('/api/seller/kyc', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const businessName = sanitizeText(req.body.businessName, 100) || user.business_name || user.full_name;
    const docName = sanitizeText(req.body.docName, 120);
    const docData = String(req.body.docData || '');
    const check = validateSafeUploadDataUrl(docData, 2_500_000);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    db.prepare(
      "UPDATE users SET business_name = ?, seller_status = 'pending', kyc_doc_name = ?, kyc_doc_data = ? WHERE id = ?"
    ).run(businessName, docName || 'ID_Document', docData, user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.post('/api/seller/withdrawals', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const amount = Number(req.body.amount) || 0;
    const bankDetails = sanitizeText(req.body.bankDetails, 200);
    if (amount <= 0 || amount > user.seller_earnings + user.affiliate_earnings) {
      res.status(400).json({ error: 'Invalid withdrawal amount or insufficient balance.' });
      return;
    }
    if (!bankDetails) {
      res.status(400).json({ error: 'Bank account or payout destination is required.' });
      return;
    }
    const id = `wd-${Date.now()}`;
    db.prepare(
      "INSERT INTO withdrawals (id, seller_id, seller_name, amount, bank_details, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)"
    ).run(id, user.id, user.business_name || user.full_name, amount, bankDetails, new Date().toISOString());
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/seller/plan', requireUser, (req: AuthedRequest, res: Response) => {
    const plan = sanitizeText(req.body.plan, 20);
    if (!['free', 'pro', 'enterprise'].includes(plan)) {
      res.status(400).json({ error: 'Invalid seller subscription plan.' });
      return;
    }
    db.prepare('UPDATE users SET seller_plan = ? WHERE id = ?').run(plan, req.authUser!.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.post('/api/affiliate/activate', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const fee = Number(getPlatformSetting('affiliate_activation_fee', '15'));
    db.prepare('UPDATE users SET affiliate_fee_paid = 1 WHERE id = ?').run(user.id);
    db.prepare(
      `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
       VALUES (?, ?, NULL, 'affiliate_fee', ?, ?, 'platform_wallet', 'success', ?)`
    ).run(`txn-${Date.now()}`, user.id, fee, `AFF-${user.id}`, new Date().toISOString());
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  // ── Mega Together (Group Buy), Auction, Live, Ads, VIP, Rewards, Disputes
  app.post('/api/group-buys', requireUser, (req: AuthedRequest, res: Response) => {
    const productId = sanitizeText(req.body.productId, 80);
    const targetParticipants = Math.max(2, Math.min(20, Number(req.body.targetParticipants) || 3));
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown> | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const groupPrice = Number((Number(prod.price) * 0.8).toFixed(2));
    const id = `gb-${Date.now()}`;
    const now = new Date().toISOString();
    const expires = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    db.prepare(
      `INSERT INTO group_buys (id, product_id, creator_id, creator_name, target_participants, group_price, expires_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).run(id, productId, req.authUser!.id, req.authUser!.full_name, targetParticipants, groupPrice, expires, now);

    db.prepare(
      'INSERT INTO group_buy_participants (id, group_id, user_id, user_name, joined_at) VALUES (?, ?, ?, ?, ?)'
    ).run(`gbp-${Date.now()}`, id, req.authUser!.id, req.authUser!.full_name, now);

    res.status(201).json({ ok: true, id, groupPrice });
  });

  app.post('/api/group-buys/:id/join', requireUser, (req: AuthedRequest, res: Response) => {
    const groupId = sanitizeText(req.params.id, 80);
    const gb = db.prepare('SELECT * FROM group_buys WHERE id = ?').get(groupId) as Record<string, unknown> | undefined;
    if (!gb) {
      res.status(404).json({ error: 'Group buy campaign not found.' });
      return;
    }

    const already = db
      .prepare('SELECT 1 FROM group_buy_participants WHERE group_id = ? AND user_id = ?')
      .get(groupId, req.authUser!.id);
    if (!already) {
      db.prepare(
        'INSERT INTO group_buy_participants (id, group_id, user_id, user_name, joined_at) VALUES (?, ?, ?, ?, ?)'
      ).run(`gbp-${Date.now()}`, groupId, req.authUser!.id, req.authUser!.full_name, new Date().toISOString());
    }

    const count = (
      db.prepare('SELECT COUNT(*) as c FROM group_buy_participants WHERE group_id = ?').get(groupId) as { c: number }
    ).c;
    const unlocked = count >= Number(gb.target_participants);
    if (unlocked) {
      db.prepare("UPDATE group_buys SET status = 'unlocked' WHERE id = ?").run(groupId);
    }

    res.json({ ok: true, participantsCount: count, unlocked });
  });

  app.post('/api/auctions', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!req.isAdminSession && user.role !== 'seller' && user.role !== 'both') {
      res.status(403).json({ error: 'Seller account required to launch auctions.' });
      return;
    }
    const productId = sanitizeText(req.body.productId, 80);
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Record<string, unknown> | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const startPrice = Math.max(1, Number(req.body.startPrice) || Math.round(Number(prod.price) * 0.6));
    const minIncrement = Math.max(1, Number(req.body.minIncrement) || 10);
    const hours = Math.max(1, Math.min(168, Number(req.body.durationHours) || 24));
    const id = `auc-${Date.now()}`;
    db.prepare(
      `INSERT INTO auctions (id, product_id, seller_id, title, start_price, min_increment, current_bid, ends_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live', ?)`
    ).run(
      id,
      productId,
      user.id,
      sanitizeText(req.body.title, 120) || String(prod.name),
      startPrice,
      minIncrement,
      startPrice,
      new Date(Date.now() + hours * 3600 * 1000).toISOString(),
      new Date().toISOString()
    );
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/auctions/:id/bid', requireUser, (req: AuthedRequest, res: Response) => {
    const auctionId = sanitizeText(req.params.id, 80);
    const amount = Number(req.body.amount) || 0;
    const auc = db.prepare('SELECT * FROM auctions WHERE id = ?').get(auctionId) as Record<string, unknown> | undefined;
    if (!auc) {
      res.status(404).json({ error: 'Auction not found.' });
      return;
    }
    if (auc.seller_id === req.authUser!.id) {
      res.status(400).json({ error: 'Sellers cannot bid on their own auctions.' });
      return;
    }
    if (new Date(String(auc.ends_at)).getTime() < Date.now()) {
      res.status(400).json({ error: 'This auction has ended.' });
      return;
    }
    const minAllowed = Number(auc.current_bid) + Number(auc.min_increment);
    if (amount < minAllowed) {
      res.status(400).json({ error: `Bid must be at least ₦${minAllowed.toFixed(2)}.` });
      return;
    }

    db.prepare(
      'INSERT INTO auction_bids (id, auction_id, user_id, user_name, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(`bid-${Date.now()}`, auctionId, req.authUser!.id, req.authUser!.full_name, amount, new Date().toISOString());
    db.prepare(
      'UPDATE auctions SET current_bid = ?, highest_bidder_id = ?, highest_bidder_name = ? WHERE id = ?'
    ).run(amount, req.authUser!.id, req.authUser!.full_name, auctionId);

    res.json({ ok: true, currentBid: amount });
  });

  app.post('/api/live-sessions', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!req.isAdminSession && user.role !== 'seller' && user.role !== 'both') {
      res.status(403).json({ error: 'Seller account required to go live.' });
      return;
    }
    const title = sanitizeText(req.body.title, 120);
    const featuredProductId = sanitizeText(req.body.featuredProductId, 80);
    const promoCode = sanitizeText(req.body.promoCode, 20).toUpperCase();
    const streamUrl = sanitizeText(req.body.streamUrl, 300);
    const id = `live-${Date.now()}`;
    db.prepare(
      `INSERT INTO live_sessions (id, seller_id, seller_name, title, featured_product_id, promo_code, stream_url, viewer_count, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'live', ?)`
    ).run(
      id,
      user.id,
      user.business_name || user.full_name,
      title || 'Live Product Showcase',
      featuredProductId,
      promoCode,
      streamUrl,
      new Date().toISOString()
    );
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/live-sessions/:id/comments', requireUser, (req: AuthedRequest, res: Response) => {
    const sessionId = sanitizeText(req.params.id, 80);
    const message = sanitizeText(req.body.message, 250);
    if (!message) {
      res.status(400).json({ error: 'Comment cannot be empty.' });
      return;
    }
    db.prepare(
      'INSERT INTO live_comments (id, session_id, user_name, message, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(`lc-${Date.now()}`, sessionId, req.authUser!.full_name, message, new Date().toISOString());
    db.prepare('UPDATE live_sessions SET viewer_count = viewer_count + 1 WHERE id = ?').run(sessionId);
    res.status(201).json({ ok: true });
  });

  app.post('/api/live-sessions/:id/end', requireUser, (req: AuthedRequest, res: Response) => {
    const sessionId = sanitizeText(req.params.id, 80);
    db.prepare("UPDATE live_sessions SET status = 'ended' WHERE id = ? AND (seller_id = ? OR ? = 1)").run(
      sessionId,
      req.authUser!.id,
      req.isAdminSession ? 1 : 0
    );
    res.json({ ok: true });
  });

  app.post('/api/ads', requireUser, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const productId = sanitizeText(req.body.productId, 80);
    const placement = sanitizeText(req.body.placement, 40) || 'homepage';
    const budget = Math.max(10, Number(req.body.budget) || 50);
    const durationDays = Math.max(1, Math.min(90, Number(req.body.durationDays) || 7));
    const id = `ad-${Date.now()}`;
    db.prepare(
      `INSERT INTO ad_campaigns (id, seller_id, seller_name, product_id, placement, budget, duration_days, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(id, user.id, user.business_name || user.full_name, productId, placement, budget, durationDays, new Date().toISOString());
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/ads/:id/click', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    db.prepare('UPDATE ad_campaigns SET clicks = clicks + 1, impressions = impressions + 1 WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.post('/api/vip/subscribe', requireUser, (req: AuthedRequest, res: Response) => {
    const pkgId = sanitizeText(req.body.packageId, 40);
    const pkg = db.prepare('SELECT * FROM vip_packages WHERE id = ?').get(pkgId) as Record<string, unknown> | undefined;
    if (!pkg) {
      res.status(404).json({ error: 'VIP package not found.' });
      return;
    }
    const pkgName = String(pkg.name || '');
    const tier = pkgName.includes('Platinum')
      ? 'Platinum'
      : pkgName.includes('Gold')
        ? 'Gold'
        : 'Silver';
    const expires = new Date(Date.now() + Number(pkg.duration_days) * 24 * 3600 * 1000).toISOString();

    db.prepare(
      'UPDATE users SET vip_tier = ?, vip_subscription_plan = ?, vip_expires_at = ?, rewards_points = rewards_points + 200 WHERE id = ?'
    ).run(tier, pkgId, expires, req.authUser!.id);

    db.prepare(
      `INSERT INTO transactions (id, user_id, order_id, type, amount, reference, gateway, status, created_at)
       VALUES (?, ?, NULL, 'vip_membership', ?, ?, 'platform_wallet', 'success', ?)`
    ).run(`txn-${Date.now()}`, req.authUser!.id, Number(pkg.price), `VIP-${pkgId}`, new Date().toISOString());

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.post('/api/rewards/birthday', requireUser, (req: AuthedRequest, res: Response) => {
    if (req.authUser!.birthday_claimed) {
      res.status(400).json({ error: 'Birthday reward already claimed.' });
      return;
    }
    db.prepare('UPDATE users SET birthday_claimed = 1, rewards_points = rewards_points + 250 WHERE id = ?').run(
      req.authUser!.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as unknown as DbUserRow;
    res.json({ user: serializeUser(updated) });
  });

  app.post('/api/disputes', requireUser, (req: AuthedRequest, res: Response) => {
    const orderId = sanitizeText(req.body.orderId, 40);
    const reason = sanitizeText(req.body.reason, 400);
    if (!orderId || !reason) {
      res.status(400).json({ error: 'Order ID and dispute reason are required.' });
      return;
    }
    const id = `dsp-${Date.now()}`;
    db.prepare(
      "INSERT INTO disputes (id, order_id, user_id, user_name, reason, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)"
    ).run(id, orderId, req.authUser!.id, req.authUser!.full_name, reason, new Date().toISOString());
    res.status(201).json({ ok: true, id });
  });

  // ── Smart Personalized Recommendations Endpoint ─────────────────────────
  app.get('/api/recommendations', async (req: AuthedRequest, res: Response) => {
    const recentIdsRaw = sanitizeText(req.query.recent, 400);
    const recentIds = recentIdsRaw ? recentIdsRaw.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const allRows = db
      .prepare('SELECT p.*, u.seller_verified FROM products p LEFT JOIN users u ON u.id = p.seller_id')
      .all() as Array<Record<string, unknown>>;

    const preferredCats = new Set<string>();
    const excludedIds = new Set<string>();

    if (req.authUser) {
      const wl = db
        .prepare('SELECT p.category, p.id FROM wishlists w JOIN products p ON p.id = w.product_id WHERE w.user_id = ?')
        .all(req.authUser.id) as Array<{ category: string; id: string }>;
      wl.forEach((r) => preferredCats.add(r.category));

      const bought = db
        .prepare(
          `SELECT p.category, oi.product_id FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           JOIN products p ON p.id = oi.product_id
           WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 12`
        )
        .all(req.authUser.id) as Array<{ category: string; product_id: string }>;
      bought.forEach((b) => {
        preferredCats.add(b.category);
        excludedIds.add(b.product_id);
      });
    }

    for (const rId of recentIds) {
      const match = allRows.find((r) => String(r.id) === rId);
      if (match) preferredCats.add(String(match.category));
    }

    const scored = allRows
      .filter((r) => Number(r.stock || 0) > 0)
      .map((r) => {
        const catBoost = preferredCats.has(String(r.category)) ? 40 : 0;
        const freshBoost = excludedIds.has(String(r.id)) ? -10 : 8;
        const sponsorBoost = Number(r.is_sponsored || 0) ? 10 : 0;
        const score =
          catBoost +
          freshBoost +
          sponsorBoost +
          Number(r.rating || 4.5) * 6 +
          Math.min(25, Number(r.sales_count || 0));
        return { row: r, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((item) => serializeProduct(item.row));

    res.json({
      recommendations: scored,
      source: preferredCats.size > 0 ? 'personalized_affinity' : 'trending_catalog',
    });
  });

  // ── Gemini AI Endpoints (Server-Side @google/genai) ─────────────────────
  app.post('/api/ai/assistant', rateLimit(20, 5 * 60 * 1000), async (req: AuthedRequest, res: Response) => {
    const query = sanitizeText(req.body.query, 400);
    const budgetMax = req.body.budgetMax ? Number(req.body.budgetMax) : undefined;
    if (!query) {
      res.status(400).json({ error: 'Please ask a question or describe what you want to shop.' });
      return;
    }

    const products = db
      .prepare('SELECT id, name, brand, category, price, rating, stock, seller_name, description FROM products')
      .all() as Array<{
        id: string;
        name: string;
        brand: string;
        category: string;
        price: number;
        rating: number;
        stock: number;
        seller_name: string;
        description: string;
      }>;

    let historyText = '';
    if (req.authUser && req.authUser.ai_privacy_consent) {
      const recentOrders = db
        .prepare(
          `SELECT oi.name FROM order_items oi JOIN orders o ON o.id = oi.order_id
           WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 5`
        )
        .all(req.authUser.id) as Array<{ name: string }>;
      if (recentOrders.length > 0) {
        historyText = `Previous purchases: ${recentOrders.map((o) => o.name).join(', ')}`;
      }
    }

    try {
      const result = await runMegaAiAssistant({
        query,
        budgetMax,
        historyText,
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          brand: p.brand,
          category: p.category,
          price: p.price,
          rating: p.rating,
          stock: p.stock,
          sellerName: p.seller_name,
          description: p.description,
        })),
      });
      res.json(result);
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Service unavailable.',
      });
    }
  });

  app.post('/api/ai/visual-search', rateLimit(12, 5 * 60 * 1000), async (req: AuthedRequest, res: Response) => {
    const imageDataUrl = String(req.body.imageDataUrl || '');
    const check = validateSafeUploadDataUrl(imageDataUrl, 4_000_000);
    if (!check.ok || !check.base64 || !check.mime || !check.mime.startsWith('image/')) {
      res.status(400).json({ error: check.error || 'Valid image (PNG/JPG/WEBP) required for Visual Search.' });
      return;
    }

    const products = db
      .prepare('SELECT id, name, brand, category, price, rating, stock, seller_name, description FROM products')
      .all() as Array<{
        id: string;
        name: string;
        brand: string;
        category: string;
        price: number;
        rating: number;
        stock: number;
        seller_name: string;
        description: string;
      }>;

    try {
      const result = await runMegaVisualSearch({
        imageBase64: check.base64,
        mimeType: check.mime,
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          brand: p.brand,
          category: p.category,
          price: p.price,
          rating: p.rating,
          stock: p.stock,
          sellerName: p.seller_name,
          description: p.description,
        })),
      });
      res.json(result);
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Mega Visual Search unavailable.',
      });
    }
  });

  // ── Hidden Owner & Staff Admin Console (/api/admin/*) ────────────────────
  app.post('/api/admin/login', rateLimit(12, 15 * 60 * 1000), (req: AuthedRequest, res: Response) => {
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    const adminUser = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND (id = 'owner' OR admin_role != '')")
      .get(email) as DbUserRow | undefined;

    const validPass =
      adminUser &&
      (verifyPassword(password, adminUser.password_hash) ||
        (adminUser.id === 'owner' && ADMIN_PASSCODE_RUNTIME && password === ADMIN_PASSCODE_RUNTIME));

    if (!validPass || !adminUser) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const token = createSessionForUser(adminUser.id, true);
    setSessionCookie(res, 'ms_admin_sid', token);
    logAudit(adminUser.id, adminUser.email, 'admin_login', `Admin console unlocked (${adminUser.admin_role || 'super_admin'}).`);
    res.json({ ok: true, adminToken: token, user: serializeUser(adminUser) });
  });

  app.post('/api/admin/unlock-session', requireUser, (req: AuthedRequest, res: Response) => {
    const u = req.authUser!;
    if (u.id !== 'owner' && !u.admin_role && !req.isAdminSession) {
      res.status(403).json({ error: 'Only authorized administrators can unlock the admin console.' });
      return;
    }
    const token = createSessionForUser(u.id, true);
    setSessionCookie(res, 'ms_admin_sid', token);
    res.json({ ok: true, adminToken: token, adminAuthenticated: true, user: serializeUser(u) });
  });

  app.post('/api/admin/logout', (req: AuthedRequest, res: Response) => {
    const token = extractToken(req, 'ms_admin_sid');
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
    clearSessionCookie(res, 'ms_admin_sid');
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const users = (db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as DbUserRow[]).map(serializeUser);
    const orders = serializeOrdersForScope(undefined, true);
    const ownerOrderMessages = (
      db.prepare("SELECT * FROM order_messages WHERE recipient_id = 'owner' ORDER BY created_at DESC").all() as Array<
        Record<string, unknown>
      >
    ).map((m) => ({
      id: String(m.id),
      orderId: String(m.order_id),
      recipientId: String(m.recipient_id),
      recipientName: String(m.recipient_name),
      buyerName: String(m.buyer_name),
      buyerPhone: String(m.buyer_phone),
      kogiZone: String(m.kogi_zone),
      deliveryAddress: String(m.delivery_address),
      summary: String(m.summary),
      productAmount: Number(m.product_amount),
      deliveryFee: Number(m.delivery_fee),
      totalDueOnDelivery: Number(m.total_due_on_delivery),
      platformShare: Number(m.platform_share),
      affiliateCode: m.affiliate_code ? String(m.affiliate_code) : undefined,
      read: Boolean(m.read),
      createdAt: String(m.created_at),
    }));

    const withdrawals = db.prepare('SELECT * FROM withdrawals ORDER BY created_at DESC').all();
    const transactions = db.prepare('SELECT * FROM transactions ORDER BY created_at DESC LIMIT 50').all();
    const ads = db.prepare('SELECT * FROM ad_campaigns ORDER BY created_at DESC').all();
    const disputes = db.prepare('SELECT * FROM disputes ORDER BY created_at DESC').all();
    const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60').all();
    const emailLogs = db.prepare('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 60').all();
    const todos = (db.prepare('SELECT * FROM todos').all() as Array<Record<string, unknown>>).map((t) => ({
      id: String(t.id),
      title: String(t.title),
      tag: String(t.tag),
      completed: Boolean(t.completed),
      due: String(t.due),
    }));
    const adminMessages = (db.prepare('SELECT * FROM admin_messages').all() as Array<Record<string, unknown>>).map((m) => ({
      id: String(m.id),
      sender: String(m.sender),
      email: String(m.email),
      subject: String(m.subject),
      preview: String(m.preview),
      time: String(m.time),
      unread: Boolean(m.unread),
    }));

    const nonCancelled = orders.filter((o) => o.status !== 'Cancelled');
    const totalRevenue = Number(nonCancelled.reduce((s, o) => s + o.total, 0).toFixed(2));
    const totalPlatformShare = Number(nonCancelled.reduce((s, o) => s + o.platformShareTotal, 0).toFixed(2));
    const activeVendors = users.filter((u) => u.role === 'seller' || u.role === 'both').length;
    const affiliateFee = Number(getPlatformSetting('affiliate_activation_fee', '15'));
    const affiliateFeesCollected = users.filter((u) => u.affiliateFeePaid).length * affiliateFee;

    res.json({
      users,
      orders,
      ownerOrderMessages,
      withdrawals,
      transactions,
      ads,
      disputes,
      auditLogs,
      emailLogs,
      todos,
      adminMessages,
      metrics: {
        totalRevenue,
        totalPlatformShare,
        activeVendors,
        affiliateFeesCollected,
        totalOrders: orders.length,
        deliveredCount: orders.filter((o) => o.status === 'Delivered & Paid').length,
      },
    });
  });

  app.patch('/api/admin/sellers/:id/verify', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const sellerId = sanitizeText(req.params.id, 80);
    const status = req.body.status === 'approved' ? 'approved' : 'rejected';
    const verified = status === 'approved' ? 1 : 0;
    db.prepare('UPDATE users SET seller_status = ?, seller_verified = ? WHERE id = ?').run(status, verified, sellerId);

    const seller = db.prepare('SELECT email, full_name FROM users WHERE id = ?').get(sellerId) as
      | { email: string; full_name: string }
      | undefined;
    if (seller) {
      await dispatchTransactionalEmail(db, {
        to: seller.email,
        subject: `Mega Store Seller Verification: ${status.toUpperCase()}`,
        template: 'seller_verification',
        html: buildMegaStoreEmailHtml({
          heading: status === 'approved' ? 'Seller Account Verified!' : 'Seller KYC Needs Attention',
          bodyLines: [
            `Hi ${seller.full_name}, your Mega Store vendor verification status is now: ${status}.`,
          ],
        }),
      });
    }
    logAudit(req.authUser?.id || 'owner', req.authUser?.email || 'owner@megastore.com', 'seller_verify', `${sellerId} -> ${status}`);
    res.json({ ok: true, status });
  });

  app.patch('/api/admin/withdrawals/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const status = req.body.status === 'paid' ? 'paid' : 'rejected';
    const wd = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!wd) {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }
    db.prepare('UPDATE withdrawals SET status = ? WHERE id = ?').run(status, id);
    if (status === 'paid') {
      db.prepare('UPDATE users SET seller_earnings = MAX(0, seller_earnings - ?) WHERE id = ?').run(
        Number(wd.amount),
        String(wd.seller_id)
      );
    }
    logAudit('owner', 'owner@megastore.com', 'withdrawal_update', `${id} -> ${status}`);
    res.json({ ok: true });
  });

  app.patch('/api/admin/ads/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const status = req.body.status === 'approved' ? 'approved' : 'rejected';
    const ad = db.prepare('SELECT product_id FROM ad_campaigns WHERE id = ?').get(id) as { product_id: string } | undefined;
    db.prepare('UPDATE ad_campaigns SET status = ? WHERE id = ?').run(status, id);
    if (ad) {
      db.prepare('UPDATE products SET is_sponsored = ? WHERE id = ?').run(status === 'approved' ? 1 : 0, ad.product_id);
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/disputes/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const status = sanitizeText(req.body.status, 30) || 'resolved';
    const resolutionNote = sanitizeText(req.body.resolutionNote, 400);
    db.prepare('UPDATE disputes SET status = ?, resolution_note = ? WHERE id = ?').run(status, resolutionNote, id);
    res.json({ ok: true });
  });

  app.post('/api/admin/refunds/:orderId', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const orderId = sanitizeText(req.params.orderId, 40);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_method === 'paystack' && order.payment_reference) {
      const refResult = await refundPaystackPayment(String(order.payment_reference), Number(order.total));
      if (!refResult.refunded) {
        res.status(400).json({ error: refResult.error || 'Paystack refund failed.' });
        return;
      }
    }
    db.prepare("UPDATE orders SET status = 'Cancelled', payment_status = 'refunded' WHERE id = ?").run(orderId);
    logAudit('owner', 'owner@megastore.com', 'refund', `Refunded order #${orderId}`);
    res.json({ ok: true });
  });

  app.post('/api/admin/emails/:id/retry', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const result = await retryEmailLog(db, sanitizeText(req.params.id, 80));
    res.json(result);
  });

  app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
    const upsert = db.prepare('INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?, ?)');
    if (req.body.platformCommissionPct !== undefined) {
      upsert.run('platform_commission_pct', String(Number(req.body.platformCommissionPct) || 10));
    }
    if (req.body.affiliateActivationFee !== undefined) {
      upsert.run('affiliate_activation_fee', String(Number(req.body.affiliateActivationFee) || 15));
    }
    if (req.body.heroAnnouncement !== undefined) {
      upsert.run('hero_announcement', sanitizeText(req.body.heroAnnouncement, 220));
    }
    if (req.body.bankTransferBank !== undefined) {
      upsert.run('bank_transfer_bank', sanitizeText(req.body.bankTransferBank, 120));
    }
    if (req.body.bankTransferAccountName !== undefined) {
      upsert.run('bank_transfer_account_name', sanitizeText(req.body.bankTransferAccountName, 120));
    }
    if (req.body.bankTransferAccountNumber !== undefined) {
      upsert.run('bank_transfer_account_number', sanitizeText(req.body.bankTransferAccountNumber, 40));
    }
    if (req.body.guestCheckoutEnabled !== undefined) {
      upsert.run('guest_checkout_enabled', req.body.guestCheckoutEnabled ? '1' : '0');
    }
    if (req.body.pwaInstallPromptEnabled !== undefined) {
      upsert.run('pwa_install_prompt_enabled', req.body.pwaInstallPromptEnabled ? '1' : '0');
    }
    if (req.body.pwaPromptTitle !== undefined) {
      upsert.run('pwa_prompt_title', sanitizeText(req.body.pwaPromptTitle, 120));
    }
    if (req.body.pwaPromptMessage !== undefined) {
      upsert.run('pwa_prompt_message', sanitizeText(req.body.pwaPromptMessage, 280));
    }
    if (req.body.pwaPromoBanner !== undefined) {
      upsert.run('pwa_promo_banner', sanitizeText(req.body.pwaPromoBanner, 180));
    }
    logAudit('owner', 'owner@megastore.com', 'settings_update', 'Updated platform commission & settings.');
    res.json({ ok: true });
  });

  app.post('/api/admin/vip-packages', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.body.id, 40) || `vip-${Date.now()}`;
    const name = sanitizeText(req.body.name, 80);
    const price = Math.max(1, Number(req.body.price) || 19.99);
    const durationDays = Math.max(7, Number(req.body.durationDays) || 30);
    const benefits = Array.isArray(req.body.benefits)
      ? req.body.benefits.map((b: unknown) => sanitizeText(b, 80)).filter(Boolean)
      : ['Exclusive VIP Member Discounts'];
    const freeDeliveryThreshold = Math.max(0, Number(req.body.freeDeliveryThreshold) || 0);
    db.prepare(
      'INSERT OR REPLACE INTO vip_packages (id, name, price, duration_days, benefits_json, free_delivery_threshold) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, name, price, durationDays, JSON.stringify(benefits), freeDeliveryThreshold);
    res.json({ ok: true });
  });

  app.post('/api/admin/todos', requireAdmin, (req: AuthedRequest, res: Response) => {
    const title = sanitizeText(req.body.title, 200);
    const tag = sanitizeText(req.body.tag, 30) || 'Orders';
    if (!title) {
      res.status(400).json({ error: 'Todo title required.' });
      return;
    }
    const id = `todo-${Date.now()}`;
    db.prepare('INSERT INTO todos (id, title, tag, completed, due) VALUES (?, ?, ?, 0, ?)').run(
      id,
      title,
      tag,
      'Today'
    );
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/admin/todos/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    db.prepare('UPDATE todos SET completed = CASE WHEN completed = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.patch('/api/admin/messages/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    db.prepare('UPDATE admin_messages SET unread = 0 WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  app.patch('/api/admin/order-messages/:id/read', requireUser, (req: AuthedRequest, res: Response) => {
    db.prepare('UPDATE order_messages SET read = 1 WHERE id = ?').run(sanitizeText(req.params.id, 80));
    res.json({ ok: true });
  });

  // ── Admin Policy Versioning & Acceptance Audit ──────────────────────────
  app.get('/api/admin/policies', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const policyRows = db
      .prepare('SELECT * FROM policies ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    const policies = policyRows.map(serializePolicy);
    const active = policies.find((p) => p.isActive) || policies[0] || null;

    const acceptancesRaw = db
      .prepare(
        `SELECT pa.*, u.full_name, u.email, u.role
         FROM policy_acceptances pa
         LEFT JOIN users u ON u.id = pa.user_id
         ORDER BY pa.accepted_at DESC
         LIMIT 200`
      )
      .all() as Array<Record<string, unknown>>;

    const acceptances = acceptancesRaw.map((a) => ({
      id: String(a.id),
      policyId: String(a.policy_id),
      policyVersion: String(a.policy_version),
      userId: a.user_id ? String(a.user_id) : null,
      userName: a.full_name ? String(a.full_name) : 'Guest / Pre-Sign-In Visitor',
      userEmail: a.email ? String(a.email) : null,
      userRole: a.role ? String(a.role) : 'visitor',
      visitorTokenHint: a.visitor_token ? `${String(a.visitor_token).slice(0, 8)}…` : null,
      acceptedAt: String(a.accepted_at),
      ipHint: String(a.ip_hint || ''),
    }));

    const allUsers = db
      .prepare("SELECT id, full_name, email, role, created_at FROM users WHERE id != 'owner' ORDER BY created_at DESC")
      .all() as Array<{ id: string; full_name: string; email: string; role: string; created_at: string }>;

    const acceptedUserIdsForActive = new Set(
      active
        ? (
            db
              .prepare('SELECT user_id FROM policy_acceptances WHERE policy_version = ? AND user_id IS NOT NULL')
              .all(active.version) as Array<{ user_id: string }>
          ).map((r) => r.user_id)
        : []
    );

    const pendingCustomers = allUsers
      .filter((u) => !acceptedUserIdsForActive.has(u.id))
      .map((u) => ({
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        createdAt: u.created_at,
      }));

    res.json({
      policies,
      activeVersion: active?.version || null,
      acceptances,
      pendingCustomers,
      stats: {
        totalRegisteredCustomers: allUsers.length,
        acceptedCurrentCount: acceptedUserIdsForActive.size,
        pendingCurrentCount: pendingCustomers.length,
        totalAcceptanceEvents: acceptances.length,
      },
    });
  });

  app.post('/api/admin/policies', requireAdmin, (req: AuthedRequest, res: Response) => {
    const version = sanitizeText(req.body.version, 40);
    const title = sanitizeText(req.body.title, 140) || 'Welcome to Mega Store';
    const subheading =
      sanitizeText(req.body.subheading, 240) || 'Please read and accept our policies before continuing.';
    const fullTerms = sanitizeText(req.body.fullTerms, 12000);
    const fullPrivacy = sanitizeText(req.body.fullPrivacy, 12000);
    const publishNow = req.body.publishNow !== false;

    const rawSections = Array.isArray(req.body.sections) ? req.body.sections : [];
    const sections = rawSections
      .slice(0, 20)
      .map((s: Record<string, unknown>, idx: number) => ({
        number: Number(s.number) || idx + 1,
        title: sanitizeText(s.title, 120),
        summary: sanitizeText(s.summary, 280),
        body: sanitizeText(s.body, 2500),
      }))
      .filter((s: { title: string; body: string }) => s.title && s.body);

    if (!version || sections.length === 0 || !fullTerms || !fullPrivacy) {
      res.status(400).json({ error: 'Version, policy sections, full Terms, and full Privacy Policy are required.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM policies WHERE version = ?').get(version);
    if (exists) {
      res.status(409).json({ error: `Policy version ${version} already exists. Use a new version number.` });
      return;
    }

    const id = `pol-${Date.now()}`;
    const now = new Date().toISOString();

    if (publishNow) {
      db.prepare('UPDATE policies SET is_active = 0').run();
    }

    db.prepare(
      `INSERT INTO policies (id, version, title, subheading, sections_json, full_terms, full_privacy, is_active, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      version,
      title,
      subheading,
      JSON.stringify(sections),
      fullTerms,
      fullPrivacy,
      publishNow ? 1 : 0,
      req.authUser?.email || 'owner@megastore.com',
      now,
      now
    );

    logAudit(
      req.authUser?.id || 'owner',
      req.authUser?.email || 'owner@megastore.com',
      'policy_create',
      `Created policy v${version} (${publishNow ? 'Published Active' : 'Draft'})`
    );

    const created = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ policy: serializePolicy(created) });
  });

  app.put('/api/admin/policies/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Policy version not found.' });
      return;
    }

    const title = sanitizeText(req.body.title, 140) || String(existing.title);
    const subheading = sanitizeText(req.body.subheading, 240) || String(existing.subheading);
    const fullTerms = sanitizeText(req.body.fullTerms, 12000) || String(existing.full_terms);
    const fullPrivacy = sanitizeText(req.body.fullPrivacy, 12000) || String(existing.full_privacy);
    const publishNow = req.body.isActive !== undefined ? Boolean(req.body.isActive) : Boolean(existing.is_active);

    let sectionsJson = String(existing.sections_json);
    if (Array.isArray(req.body.sections) && req.body.sections.length > 0) {
      const cleaned = req.body.sections
        .slice(0, 20)
        .map((s: Record<string, unknown>, idx: number) => ({
          number: Number(s.number) || idx + 1,
          title: sanitizeText(s.title, 120),
          summary: sanitizeText(s.summary, 280),
          body: sanitizeText(s.body, 2500),
        }))
        .filter((s: { title: string; body: string }) => s.title && s.body);
      if (cleaned.length > 0) {
        sectionsJson = JSON.stringify(cleaned);
      }
    }

    if (publishNow) {
      db.prepare('UPDATE policies SET is_active = 0').run();
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE policies SET title = ?, subheading = ?, sections_json = ?, full_terms = ?, full_privacy = ?, is_active = ?, updated_at = ? WHERE id = ?`
    ).run(title, subheading, sectionsJson, fullTerms, fullPrivacy, publishNow ? 1 : 0, now, id);

    logAudit(
      req.authUser?.id || 'owner',
      req.authUser?.email || 'owner@megastore.com',
      'policy_update',
      `Updated policy v${String(existing.version)} (${publishNow ? 'Published Active' : 'Draft'})`
    );

    const updated = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ policy: serializePolicy(updated) });
  });

  // Register modular Revenue, Affiliate Network, Tracking, GPS, Ads & Email Campaign endpoints
  registerMarketplaceAndRevenueRoutes({
    app,
    db,
    getWs: () => wsHub,
    requireUser: requireUser as never,
    requireAdmin: requireAdmin as never,
    getAppBaseUrl,
    logAudit,
  });

  // ── Mount Vite Middleware in Dev / Dist in Prod ─────────────────────────
  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    try {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      if (hasDist) {
        app.use(express.static(distDir));
        app.get('*', (_req, res) => {
          res.sendFile(path.join(distDir, 'index.html'));
        });
      } else {
        app.use(express.static(path.resolve(process.cwd())));
        app.get('*', (_req, res) => {
          res.sendFile(path.resolve(process.cwd(), 'index.html'));
        });
      }
    }
  } else {
    if (hasDist) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.use(express.static(path.resolve(process.cwd())));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(process.cwd(), 'index.html'));
      });
    }
  }

  const httpServer = http.createServer(app);
  wsHub = setupRealtimeWebSocketServer(httpServer, db);

  // Background email queue worker (processes queued promotional/campaign emails safely)
  setInterval(() => {
    void processEmailQueueBatch(db, 15).catch(() => {});
  }, 25_000);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mega Store full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mega Store server:', err);
  process.exit(1);
});

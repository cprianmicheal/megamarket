import {
  INITIAL_ACCOUNTS,
  INITIAL_MESSAGES,
  INITIAL_ORDERS,
  INITIAL_ORDER_MESSAGES,
  INITIAL_PRODUCTS,
  INITIAL_TODOS,
  KOGI_DELIVERY_ZONES,
} from '../data/initialStoreData';
import type {
  AdBanner,
  AffiliatePlan,
  AuctionItem,
  CartItem,
  DeliveryZone,
  FlashAnnouncement,
  GroupBuyCampaign,
  LiveSession,
  MarketingIntegration,
  Order,
  OrderMessage,
  PlatformCharge,
  PlatformSettings,
  PolicyDocument,
  PriceAlert,
  Product,
  RewardChallenge,
  SellerSuborder,
  SellerSummary,
  ServiceConfigStatus,
  TrackingEvent,
  UserAccount,
  VipPackage,
} from '../types/store';

const STORAGE_KEYS = {
  USER: 'ms_current_user',
  ACCOUNTS: 'ms_local_accounts',
  PRODUCTS: 'ms_local_products',
  ORDERS: 'ms_local_orders',
  SUBORDERS: 'ms_local_suborders',
  CART: 'ms_local_cart',
  WISHLIST: 'ms_local_wishlist',
  POLICY_ACCEPTED: 'ms_policy_accepted',
  POLICY_ACCEPTED_AT: 'ms_policy_accepted_at',
  ADMIN_AUTH: 'ms_admin_authenticated',
  SETTINGS: 'ms_local_settings',
  NOTIFICATIONS: 'ms_local_notifications',
  ORDER_MESSAGES: 'ms_local_order_messages',
};

function getStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function setStorageJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota or private browsing
  }
}

export const DEFAULT_POLICY_DOCUMENT: PolicyDocument = {
  id: 'pol-1',
  version: '1.0',
  title: 'Mega Store Terms of Service & Kogi Delivery Policy',
  subheading:
    'Comprehensive marketplace terms, affiliate standards, seller obligations, and Delivery Before Pay across Kogi State.',
  sections: [
    {
      number: 1,
      title: 'Delivery Before Pay Policy across Kogi State',
      summary: 'Inspect your order before making payment to our verified dispatch rider.',
      body: 'All deliveries within Kogi State operate under our verified Delivery-Before-Pay model. Customers may inspect delivered items at their doorstep prior to completing settlement via Cash or Instant Transfer.',
    },
    {
      number: 2,
      title: 'Multi-Vendor Marketplace & Seller Verification',
      summary: 'All sellers must upload genuine products and maintain authentic customer ratings.',
      body: 'Mega Store provides a verified marketplace for independent merchants. Counterfeit goods, duplicate listings, and deceptive practices are strictly prohibited and result in immediate account suspension.',
    },
    {
      number: 3,
      title: 'Mega Affiliate Network & Commission Transparency',
      summary: 'Earn transparent commission shares on every verified customer purchase.',
      body: 'Affiliates earn instant commission on fulfilled customer orders generated through their personalized referral link and affiliate discount code.',
    },
    {
      number: 4,
      title: 'Customer Privacy & Data Protection',
      summary: 'Your personal information, delivery addresses, and phone numbers are encrypted and protected.',
      body: 'Mega Store does not sell customer personal records. All transaction tracking, phone numbers, and delivery updates are transmitted securely.',
    },
  ],
  fullTerms:
    'Mega Store operates as a digital multi-vendor commerce and dispatch logistics network in Kogi State and Nigeria...',
  fullPrivacy:
    'Mega Store values your privacy. We collect only necessary details to process delivery orders, fulfill payouts, and verify seller accounts...',
  isActive: true,
  createdBy: 'owner',
  createdAt: '2026-11-01T08:00:00Z',
  updatedAt: '2026-11-01T08:00:00Z',
};

const DEFAULT_CHARGES: PlatformCharge[] = [
  {
    key: 'customer_service_fee',
    label: 'Customer Service & Platform Fee',
    category: 'customer',
    enabled: true,
    mode: 'fixed',
    amount: 1.5,
    currency: 'USD',
    minAmount: 0.5,
    maxAmount: 5.0,
    appliesWhen: 'Applied to cart orders during checkout',
    description: 'Platform infrastructure and secure buyer protection fee.',
    updatedAt: new Date().toISOString(),
  },
  {
    key: 'seller_commission_pct',
    label: 'Seller Sales Commission',
    category: 'seller',
    enabled: true,
    mode: 'percent',
    amount: 10,
    currency: '%',
    minAmount: 2,
    maxAmount: 30,
    appliesWhen: 'Deducted from vendor sales upon successful delivery',
    description: 'Marketplace hosting, seller storefront, and dispatch facilitation commission.',
    updatedAt: new Date().toISOString(),
  },
  {
    key: 'affiliate_standard_fee',
    label: 'Affiliate Standard Activation Fee',
    category: 'affiliate',
    enabled: true,
    mode: 'fixed',
    amount: 15.0,
    currency: 'USD',
    minAmount: 5.0,
    maxAmount: 50.0,
    appliesWhen: 'One-time registration fee for affiliate marketers',
    description: 'Lifetime affiliate marketing portal access and unique referral tracking code.',
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_DELIVERY_ZONES: DeliveryZone[] = KOGI_DELIVERY_ZONES.map((z) => ({
  id: z.id,
  name: z.name,
  state: 'Kogi',
  deliveryFee: z.deliveryFee,
  perKgFee: 0.5,
  eta: z.eta,
  isActive: true,
}));

const DEFAULT_AFFILIATE_PLANS: AffiliatePlan[] = [
  {
    id: 'plan-free',
    name: 'Starter Affiliate',
    tier: 'free',
    price: 0,
    currency: 'USD',
    commissionBonusPct: 0,
    benefits: ['Standard referral link', 'Basic clicks tracking', 'Monthly payout cycle'],
    isActive: true,
  },
  {
    id: 'plan-standard',
    name: 'Verified Marketer',
    tier: 'standard',
    price: 15,
    currency: 'USD',
    commissionBonusPct: 5,
    benefits: [
      'Custom vanity link & coupon code',
      'Instant payout requests',
      '+5% Commission boost',
      'Priority seller deal access',
    ],
    isActive: true,
  },
  {
    id: 'plan-premium',
    name: 'Agency & Elite Partner',
    tier: 'premium',
    price: 39,
    currency: 'USD',
    commissionBonusPct: 15,
    benefits: [
      'Dedicated marketing manager',
      '+15% Commission boost',
      'VIP sponsored ad placements',
      'Instant Paystack automated settlements',
    ],
    isActive: true,
  },
];

const DEFAULT_FLASH_ANNOUNCEMENTS: FlashAnnouncement[] = [
  {
    id: 'ann-1',
    headline: 'Delivery Before Pay Across Kogi State',
    content: 'Inspect all items upon delivery before making payment. Fast dispatch across Lokoja, Okene, Anyigba & more!',
    imageUrl: '/src/assets/images/hero_slide_lady_products_1796683089193.jpg',
    ctaLabel: 'Browse Deals',
    ctaUrl: '#catalog',
    audience: 'all',
    placement: 'top_banner',
    publishAt: new Date().toISOString(),
    maxImpressionsPerUser: 5,
    isActive: true,
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_AD_BANNERS: AdBanner[] = [
  {
    id: 'banner-1',
    title: 'Top Verified Kogi Sellers',
    subtitle: 'Electronics, Smartphones & Premium Audio',
    imageUrl: 'https://i.ibb.co/3y653RCW/Smiling-Retail-Associate-at-Checkout.png',
    ctaLabel: 'Shop Verified',
    targetUrl: '#flash-sales',
    placement: 'homepage_banner',
    packageType: 'featured',
    feePaid: 25,
    impressions: 480,
    clicks: 64,
    isActive: true,
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_MARKETING_INTEGRATIONS: MarketingIntegration = {
  adsensePubId: '',
  adsenseSlotId: '',
  adsenseApproved: false,
  metaPixelId: '',
  ga4Id: '',
  gtmId: '',
};

function getLocalAccounts(): UserAccount[] {
  const accounts = getStorageJson<UserAccount[]>(STORAGE_KEYS.ACCOUNTS, INITIAL_ACCOUNTS);
  return accounts;
}

function getLocalProducts(): Product[] {
  return getStorageJson<Product[]>(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
}

function getLocalOrders(): Order[] {
  return getStorageJson<Order[]>(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
}

function getLocalCart(): CartItem[] {
  return getStorageJson<CartItem[]>(STORAGE_KEYS.CART, []);
}

function getLocalWishlist(): string[] {
  return getStorageJson<string[]>(STORAGE_KEYS.WISHLIST, []);
}

function getCurrentUser(): UserAccount | null {
  return getStorageJson<UserAccount | null>(STORAGE_KEYS.USER, null);
}

function setCurrentUser(user: UserAccount | null): void {
  setStorageJson(STORAGE_KEYS.USER, user);
}

export async function handleClientMockApi<T>(
  path: string,
  options: RequestInit & { useAdminToken?: boolean } = {}
): Promise<T> {
  const url = new URL(path, window.location.origin);
  const pathname = url.pathname;
  const method = (options.method || 'GET').toUpperCase();

  let body: Record<string, any> = {};
  if (options.body && typeof options.body === 'string') {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = {};
    }
  }

  // 1. Service Config Status
  if (pathname === '/api/config/status') {
    return {
      smtpConfigured: false,
      resendConfigured: false,
      emailConfigured: false,
      paystackConfigured: false,
      geminiConfigured: false,
      appUrl: window.location.origin,
    } as T;
  }

  // 2. Policies
  if (pathname === '/api/policies/active') {
    const accepted = localStorage.getItem(STORAGE_KEYS.POLICY_ACCEPTED) === 'true';
    const acceptedAt = localStorage.getItem(STORAGE_KEYS.POLICY_ACCEPTED_AT) || null;
    return {
      policy: DEFAULT_POLICY_DOCUMENT,
      accepted,
      acceptedAt,
    } as T;
  }

  if (pathname === '/api/policies/accept' && method === 'POST') {
    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED, 'true');
    localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED_AT, now);
    return {
      ok: true,
      accepted: true,
      policyVersion: DEFAULT_POLICY_DOCUMENT.version,
      acceptedAt: now,
      policyToken: 'local-policy-accepted',
    } as T;
  }

  // 3. Bootstrap State
  if (pathname === '/api/bootstrap') {
    const user = getCurrentUser();
    const products = getLocalProducts();
    const cart = getLocalCart();
    const wishlistIds = getLocalWishlist();
    const orders = getLocalOrders();
    const orderMessages = getStorageJson<OrderMessage[]>(
      STORAGE_KEYS.ORDER_MESSAGES,
      INITIAL_ORDER_MESSAGES
    );
    const policyAccepted = localStorage.getItem(STORAGE_KEYS.POLICY_ACCEPTED) === 'true';
    const adminAuthenticated =
      sessionStorage.getItem(STORAGE_KEYS.ADMIN_AUTH) === 'true' ||
      window.location.hash.toLowerCase().includes('cyprian');

    const sellers: SellerSummary[] = getLocalAccounts()
      .filter((a) => a.role === 'seller' || a.role === 'both')
      .map((s) => ({
        id: s.id,
        name: s.businessName || s.fullName,
        verified: Boolean(s.sellerVerified),
        status: s.sellerStatus || 'approved',
        bio: s.sellerBio || 'Verified Mega Store Vendor in Kogi State.',
        plan: s.sellerPlan || 'free',
        followersCount: 18,
      }));

    const vipPackages: VipPackage[] = [
      {
        id: 'vip-silver',
        name: 'Silver Club Member',
        price: 9.99,
        durationDays: 30,
        benefits: ['Free Kogi delivery on orders over $50', '5% Flash discount bonus', 'VIP support queue'],
        freeDeliveryThreshold: 50,
      },
      {
        id: 'vip-gold',
        name: 'Gold Executive Club',
        price: 24.99,
        durationDays: 90,
        benefits: [
          'Zero delivery fee across all Kogi zones',
          '10% Instant rewards boost',
          'Early access to weekly flash stock',
        ],
        freeDeliveryThreshold: 0,
      },
    ];

    const challenges: RewardChallenge[] = [
      {
        id: 'ch-1',
        title: 'Kogi Explorer Challenge',
        description: 'Complete 2 verified delivery-before-pay orders in Kogi State to earn 150 points.',
        pointsReward: 150,
        targetOrders: 2,
      },
      {
        id: 'ch-2',
        title: 'Mega Reviewer',
        description: 'Review 3 purchased products to earn 200 points.',
        pointsReward: 200,
        targetOrders: 3,
      },
    ];

    return {
      user,
      adminAuthenticated,
      activePolicy: DEFAULT_POLICY_DOCUMENT,
      policyAccepted,
      products,
      cart,
      wishlistIds,
      orders,
      suborders: getStorageJson<SellerSuborder[]>(STORAGE_KEYS.SUBORDERS, []),
      notifications: getStorageJson(STORAGE_KEYS.NOTIFICATIONS, []),
      orderMessages,
      groupBuys: [],
      auctions: [],
      liveSessions: [],
      sellers,
      priceAlerts: [],
      followedSellerIds: [],
      sellerInbox: [],
      vipPackages,
      challenges,
      charges: DEFAULT_CHARGES,
      deliveryZones: DEFAULT_DELIVERY_ZONES,
      affiliatePlans: DEFAULT_AFFILIATE_PLANS,
      flashAnnouncements: DEFAULT_FLASH_ANNOUNCEMENTS,
      adBanners: DEFAULT_AD_BANNERS,
      marketingIntegrations: DEFAULT_MARKETING_INTEGRATIONS,
      settings: {
        platformCommissionPct: 10,
        affiliateActivationFee: 15,
        heroAnnouncement: 'Delivery Before Pay Across Kogi State · Verified Multi-Vendor Marketplace',
      },
      configStatus: {
        resendConfigured: false,
        paystackConfigured: false,
        geminiConfigured: false,
      },
    } as T;
  }

  // 4. Authentication Endpoints
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const accounts = getLocalAccounts();

    let account = accounts.find((a) => a.email.toLowerCase() === email);
    if (!account && (email === 'owner@megastore.com' || password === 'cyprian2026')) {
      account = INITIAL_ACCOUNTS[0];
    }

    if (account) {
      setCurrentUser(account);
      localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED, 'true');
      return {
        user: account,
        token: `mock-token-${Date.now()}`,
        policyAccepted: true,
      } as T;
    }

    // Auto-create friendly login session for easy testing
    const newAcc: UserAccount = {
      id: `usr-${Date.now()}`,
      fullName: email.split('@')[0] || 'Mega Shopper',
      email,
      phone: '+234 800 000 0000',
      role: 'buyer',
      affiliateFeePaid: false,
      affiliateEarnings: 0,
      sellerEarnings: 0,
      createdAt: new Date().toISOString(),
    };
    accounts.push(newAcc);
    setStorageJson(STORAGE_KEYS.ACCOUNTS, accounts);
    setCurrentUser(newAcc);
    localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED, 'true');

    return {
      user: newAcc,
      token: `mock-token-${Date.now()}`,
      policyAccepted: true,
    } as T;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const fullName = String(body.fullName || 'Mega Member').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const role = body.role || 'buyer';
    const accounts = getLocalAccounts();

    const existing = accounts.find((a) => a.email.toLowerCase() === email);
    if (existing) {
      setCurrentUser(existing);
      return {
        user: existing,
        token: `mock-token-${Date.now()}`,
        policyAccepted: true,
      } as T;
    }

    const newAcc: UserAccount = {
      id: `usr-${Date.now()}`,
      fullName,
      email,
      phone: String(body.phone || '+234 800 000 0000'),
      role,
      businessName: body.businessName || (role === 'seller' ? `${fullName} Store` : undefined),
      affiliateCode: fullName.toUpperCase().slice(0, 5) + Math.floor(100 + Math.random() * 900),
      affiliateFeePaid: false,
      affiliateEarnings: 0,
      sellerEarnings: 0,
      createdAt: new Date().toISOString(),
    };
    accounts.push(newAcc);
    setStorageJson(STORAGE_KEYS.ACCOUNTS, accounts);
    setCurrentUser(newAcc);
    localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED, 'true');

    return {
      user: newAcc,
      token: `mock-token-${Date.now()}`,
      policyAccepted: true,
    } as T;
  }

  if (pathname === '/api/auth/quick-email' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const accounts = getLocalAccounts();
    let account = accounts.find((a) => a.email.toLowerCase() === email);

    if (!account) {
      account = {
        id: `usr-${Date.now()}`,
        fullName: email.split('@')[0] || 'Mega Shopper',
        email,
        phone: '+234 800 000 0000',
        role: body.role || 'buyer',
        affiliateFeePaid: false,
        affiliateEarnings: 0,
        sellerEarnings: 0,
        createdAt: new Date().toISOString(),
      };
      accounts.push(account);
      setStorageJson(STORAGE_KEYS.ACCOUNTS, accounts);
    }

    setCurrentUser(account);
    localStorage.setItem(STORAGE_KEYS.POLICY_ACCEPTED, 'true');
    return {
      user: account,
      token: `mock-token-${Date.now()}`,
      policyAccepted: true,
    } as T;
  }

  if (pathname === '/api/auth/logout') {
    setCurrentUser(null);
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_AUTH);
    return { ok: true } as T;
  }

  if (pathname === '/api/auth/verify-email') {
    const user = getCurrentUser() || INITIAL_ACCOUNTS[0];
    user.emailVerified = true;
    setCurrentUser(user);
    return { verified: true, user } as T;
  }

  if (pathname === '/api/auth/forgot-password' || pathname === '/api/auth/reset-password') {
    return { ok: true, message: 'Password request received.' } as T;
  }

  // 5. Admin Authentication
  if (pathname === '/api/admin/auth' && method === 'POST') {
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_AUTH, 'true');
    return { ok: true, adminAuthenticated: true } as T;
  }

  if (pathname === '/api/admin/logout') {
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_AUTH);
    return { ok: true } as T;
  }

  // 6. Cart Management
  if (pathname === '/api/cart') {
    if (method === 'PUT') {
      const items = body.items || [];
      setStorageJson(STORAGE_KEYS.CART, items);
      return { ok: true, items } as T;
    }
    return { items: getLocalCart() } as T;
  }

  // 7. Wishlist
  if (pathname === '/api/wishlist/toggle' && method === 'POST') {
    const pid = body.productId;
    let list = getLocalWishlist();
    if (list.includes(pid)) {
      list = list.filter((i) => i !== pid);
    } else {
      list.push(pid);
    }
    setStorageJson(STORAGE_KEYS.WISHLIST, list);
    return { wishlistIds: list } as T;
  }

  // 8. Order Placement & Tracking
  if (pathname === '/api/orders' && method === 'POST') {
    const orders = getLocalOrders();
    const orderId = `MS-${Math.floor(1051 + orders.length)}`;
    const newOrder: Order = {
      id: orderId,
      customerName: body.customerName || 'Valued Customer',
      customerEmail: body.customerEmail || 'customer@kogi.ng',
      customerPhone: body.customerPhone || '+234 800 000 0000',
      kogiZone: body.kogiZone || 'Lokoja (State Capital)',
      shippingAddress: body.shippingAddress || 'Lokoja, Kogi State',
      paymentMethod: 'Pay on Delivery (Kogi State)',
      items: body.items || [],
      subtotal: body.subtotal || 0,
      deliveryFee: body.deliveryFee || 3,
      discount: body.discount || 0,
      total: body.total || 0,
      platformShareTotal: (body.total || 0) * 0.1,
      affiliateCommissionTotal: 0,
      affiliateCode: body.affiliateCode,
      status: 'Pending Confirmation',
      trackingCode: `MEGA-${new Date().getFullYear()}-${orderId}`,
      createdAt: new Date().toISOString(),
    };
    orders.unshift(newOrder);
    setStorageJson(STORAGE_KEYS.ORDERS, orders);
    setStorageJson(STORAGE_KEYS.CART, []); // clear cart
    return { order: newOrder } as T;
  }

  if (pathname.startsWith('/api/tracking/')) {
    const code = decodeURIComponent(pathname.replace('/api/tracking/', '')).trim().toUpperCase();
    const orders = getLocalOrders();
    const order =
      orders.find((o) => o.trackingCode === code || o.id === code) || orders[0] || INITIAL_ORDERS[0];

    const events: TrackingEvent[] = [
      {
        id: 'ev-1',
        stepKey: 'confirmed',
        stepLabel: 'Order Confirmed',
        locationText: 'Mega Store Central Dispatch Hub',
        note: 'Order confirmed and packed for delivery-before-pay dispatch.',
        actorRole: 'admin',
        actorName: 'Mega Dispatch Hub',
        status: 'Processing',
        locationLabel: order.kogiZone,
        createdAt: order.createdAt,
      },
      {
        id: 'ev-2',
        stepKey: 'transit',
        stepLabel: 'Dispatched to Kogi Zone',
        locationText: `${order.kogiZone} Local Rider Station`,
        note: 'Dispatched with authorized Kogi delivery partner.',
        actorRole: 'courier',
        actorName: 'Mega Store Express Rider',
        status: 'Out for Delivery',
        locationLabel: order.kogiZone,
        createdAt: new Date().toISOString(),
      },
    ];

    return {
      order,
      suborders: [],
      events,
      trackingCode: order.trackingCode || code,
      sellerName: 'Mega Store Official',
      kogiZone: order.kogiZone,
      status: order.status,
      items: order.items,
      shippingAddress: order.shippingAddress,
    } as T;
  }

  // 9. Products Upload & Deletion
  if (pathname === '/api/products') {
    const products = getLocalProducts();
    if (method === 'POST') {
      const newProd: Product = {
        id: `prod-${Date.now()}`,
        name: body.name || 'New Product',
        brand: body.brand || 'Mega Brand',
        category: body.category || 'General',
        price: Number(body.price) || 50,
        originalPrice: body.originalPrice ? Number(body.originalPrice) : undefined,
        rating: 5.0,
        reviewCount: 1,
        description: body.description || 'Verified product available across Kogi State.',
        stock: Number(body.stock) || 10,
        sellerId: body.sellerId || 'owner',
        sellerName: body.sellerName || 'Mega Store Official',
        affiliateCommissionPct: Number(body.affiliateCommissionPct) || 8,
        platformSharePct: 10,
        artworkType: 'image',
        imageUrl: body.imageUrl || '/src/assets/images/hero_slide_lady_products_1796683089193.jpg',
        isFlashSale: Boolean(body.isFlashSale),
        createdAt: new Date().toISOString(),
      };
      products.unshift(newProd);
      setStorageJson(STORAGE_KEYS.PRODUCTS, products);
      return { product: newProd } as T;
    }
    return { products } as T;
  }

  if (pathname.startsWith('/api/products/') && method === 'DELETE') {
    const id = pathname.replace('/api/products/', '');
    let products = getLocalProducts();
    products = products.filter((p) => p.id !== id);
    setStorageJson(STORAGE_KEYS.PRODUCTS, products);
    return { ok: true } as T;
  }

  // 10. Account Profile & Avatar Management (Client Fallback)
  if (pathname === '/api/account/avatar') {
    if (method === 'DELETE') {
      const user = getCurrentUser() || INITIAL_ACCOUNTS[0];
      const updatedUser: UserAccount = {
        ...user,
        avatarUrl: '',
      };
      setCurrentUser(updatedUser);
      return { user: updatedUser } as T;
    }

    if (method === 'POST') {
      const imageDataUrl = body.imageDataUrl || '';
      const user = getCurrentUser() || INITIAL_ACCOUNTS[0];
      const updatedUser: UserAccount = {
        ...user,
        avatarUrl: imageDataUrl,
      };
      setCurrentUser(updatedUser);
      return { user: updatedUser, avatarUrl: imageDataUrl } as T;
    }
  }

  if (pathname === '/api/account/profile') {
    const user = getCurrentUser() || INITIAL_ACCOUNTS[0];
    const updatedUser: UserAccount = {
      ...user,
      fullName: body.fullName || user.fullName,
      phone: body.phone !== undefined ? body.phone : user.phone,
      deliveryAddresses: body.deliveryAddresses || user.deliveryAddresses,
    };
    setCurrentUser(updatedUser);
    return { user: updatedUser } as T;
  }

  // 11. Fallback for any other custom operations
  return { ok: true, message: 'Executed in client fallback mode.' } as T;
}

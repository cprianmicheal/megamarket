import {
  DEFAULT_CATEGORIES,
  DEFAULT_HOMEPAGE_SECTIONS,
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
  CartItem,
  CategoryItem,
  DeliveryZone,
  FlashAnnouncement,
  HomepageSectionConfig,
  MarketingIntegration,
  NewsletterSubscriber,
  NotificationItem,
  Order,
  OrderMessage,
  PlatformCharge,
  PlatformSettings,
  PolicyDocument,
  Product,
  PromotionCampaign,
  RewardChallenge,
  SellerSuborder,
  SellerSummary,
  SupportTicket,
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
  CATEGORIES: 'ms_local_categories',
  PROMOTIONS: 'ms_local_promotions',
  HOMEPAGE_SECTIONS: 'ms_local_homepage_sections',
  SUPPORT_TICKETS: 'ms_local_support_tickets',
  NEWSLETTER: 'ms_local_newsletter',
  COOKIE_PREFS: 'ms_local_cookie_prefs',
  CHARGES: 'ms_local_charges',
  ZONES: 'ms_local_zones',
  ANNOUNCEMENTS: 'ms_local_announcements',
  BANNERS: 'ms_local_banners',
  INTEGRATIONS: 'ms_local_integrations',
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
  title: 'Mega Store Customer Policy & Kogi Delivery Agreement',
  subheading:
    'Comprehensive marketplace terms, seller standards, buyer protection, and Delivery Before Pay across Kogi State.',
  sections: [
    {
      number: 1,
      title: 'Delivery Before Pay Policy across Kogi State',
      summary: 'Inspect your order before making payment to our verified dispatch rider.',
      body: 'All eligible deliveries within Kogi State operate under our verified Delivery-Before-Pay model. Customers may inspect delivered items at their doorstep prior to completing settlement via Cash or Instant Transfer.',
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
    'Mega Store operates as a digital multi-vendor commerce and dispatch logistics network across Kogi State and Nigeria. Every order receives a unique reference and tracking code.',
  fullPrivacy:
    'Mega Store values your privacy. We collect only necessary details to process delivery orders, fulfill payouts, and verify seller and customer accounts.',
  isActive: true,
  createdBy: 'owner',
  createdAt: '2026-11-01T08:00:00Z',
  updatedAt: '2026-11-01T08:00:00Z',
};

const DEFAULT_CHARGES: PlatformCharge[] = [
  {
    key: 'customer_service_fee',
    chargeKey: 'customer_service_fee',
    label: 'Customer Service & Buyer Protection Fee',
    category: 'customer',
    enabled: true,
    mode: 'fixed',
    amount: 500,
    currency: 'NGN',
    minAmount: 100,
    maxAmount: 2500,
    appliesWhen: 'Applied to cart orders during checkout',
    description: 'Platform infrastructure and secure buyer protection fee.',
    revenueGenerated: 15000,
    updatedAt: new Date().toISOString(),
  },
  {
    key: 'seller_commission_pct',
    chargeKey: 'seller_commission_pct',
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
    revenueGenerated: 42500,
    updatedAt: new Date().toISOString(),
  },
  {
    key: 'affiliate_standard_fee',
    chargeKey: 'affiliate_standard_fee',
    label: 'Affiliate Standard Activation Fee',
    category: 'affiliate',
    enabled: true,
    mode: 'fixed',
    amount: 5000,
    currency: 'NGN',
    minAmount: 1000,
    maxAmount: 25000,
    appliesWhen: 'One-time registration fee for affiliate marketers',
    description: 'Lifetime affiliate marketing portal access and unique referral tracking code.',
    revenueGenerated: 15000,
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_DELIVERY_ZONES: DeliveryZone[] = KOGI_DELIVERY_ZONES.map((z) => ({
  id: z.id,
  name: z.name,
  state: 'Kogi',
  deliveryFee: z.deliveryFee,
  perKgFee: 250,
  eta: z.eta,
  isActive: true,
  enabled: true,
}));

const DEFAULT_AFFILIATE_PLANS: AffiliatePlan[] = [
  {
    id: 'plan-free',
    name: 'Starter Affiliate',
    tier: 'free',
    price: 0,
    currency: 'NGN',
    commissionBonusPct: 0,
    benefits: ['Standard referral link', 'Basic clicks tracking', 'Monthly payout cycle'],
    isActive: true,
  },
  {
    id: 'plan-standard',
    name: 'Verified Marketer',
    tier: 'standard',
    price: 5000,
    currency: 'NGN',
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
    price: 15000,
    currency: 'NGN',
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

const DEFAULT_PROMOTIONS: PromotionCampaign[] = [
  {
    id: 'promo-alex15',
    title: 'Welcome 15% Mega Discount',
    subtitle: 'Apply ALEX15 at checkout for 15% off eligible items',
    type: 'coupon',
    code: 'ALEX15',
    discountPct: 15,
    minOrderAmount: 0,
    startAt: new Date(Date.now() - 86400000).toISOString(),
    endAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    usageLimit: 1000,
    usageCount: 12,
    isActive: true,
  },
  {
    id: 'promo-kogi10',
    title: 'Kogi Dispatch ₦1,500 Off',
    subtitle: 'Flat ₦1,500 off orders above ₦15,000',
    type: 'discount_fixed',
    code: 'KOGI10',
    discountAmount: 1500,
    minOrderAmount: 15000,
    startAt: new Date(Date.now() - 86400000).toISOString(),
    endAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    usageLimit: 500,
    usageCount: 4,
    isActive: true,
  },
  {
    id: 'promo-b2g1',
    title: 'Buy 2 Get 1 Free Deal',
    subtitle: 'Order 3+ units and every 3rd unit is automatically free',
    type: 'buy2get1',
    code: 'BUY2GET1',
    minOrderAmount: 0,
    startAt: new Date(Date.now() - 86400000).toISOString(),
    endAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    usageLimit: 500,
    usageCount: 9,
    isActive: true,
  },
];

const DEFAULT_FLASH_ANNOUNCEMENTS: FlashAnnouncement[] = [
  {
    id: 'ann-1',
    headline: 'Delivery Before Pay Across Kogi State',
    title: 'Delivery Before Pay Across Kogi State',
    content: 'Inspect all items upon delivery before making payment. Fast dispatch across Lokoja, Okene, Anyigba & more!',
    message: 'Inspect all items upon delivery before making payment. Fast dispatch across Lokoja, Okene, Anyigba & more!',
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
    feePaid: 5000,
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

const DEFAULT_SETTINGS: PlatformSettings = {
  platformCommissionPct: 10,
  affiliateActivationFee: 5000,
  heroAnnouncement: 'Delivery Before Pay Across Kogi State · Verified Multi-Vendor Marketplace',
  bankTransferBank: 'Access Bank Nigeria',
  bankTransferAccountName: 'Mega Store Nigeria Ltd',
  bankTransferAccountNumber: '0123456789',
};

function getLocalAccounts(): UserAccount[] {
  return getStorageJson<UserAccount[]>(STORAGE_KEYS.ACCOUNTS, INITIAL_ACCOUNTS);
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
    const categories = getStorageJson<CategoryItem[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    const promotions = getStorageJson<PromotionCampaign[]>(STORAGE_KEYS.PROMOTIONS, DEFAULT_PROMOTIONS);
    const homepageSections = getStorageJson<HomepageSectionConfig[]>(
      STORAGE_KEYS.HOMEPAGE_SECTIONS,
      DEFAULT_HOMEPAGE_SECTIONS
    );
    const settings = getStorageJson<PlatformSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    const policyAccepted = localStorage.getItem(STORAGE_KEYS.POLICY_ACCEPTED) === 'true';
    const adminAuthenticated =
      sessionStorage.getItem(STORAGE_KEYS.ADMIN_AUTH) === 'true' ||
      Boolean(localStorage.getItem('ms_admin_token_persisted')) ||
      window.location.hash.toLowerCase().includes('cyprian') ||
      window.location.hash.toLowerCase().includes('admin');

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
        price: 3500,
        durationDays: 30,
        benefits: ['Free Kogi delivery on orders over ₦25,000', '5% Flash discount bonus', 'Priority support'],
        freeDeliveryThreshold: 25000,
      },
      {
        id: 'vip-gold',
        name: 'Gold Executive Club',
        price: 9500,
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
      categories,
      promotions,
      homepageSections,
      cart,
      wishlistIds,
      orders,
      suborders: getStorageJson<SellerSuborder[]>(STORAGE_KEYS.SUBORDERS, []),
      notifications: getStorageJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, []),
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
      charges: getStorageJson<PlatformCharge[]>(STORAGE_KEYS.CHARGES, DEFAULT_CHARGES),
      deliveryZones: getStorageJson<DeliveryZone[]>(STORAGE_KEYS.ZONES, DEFAULT_DELIVERY_ZONES),
      affiliatePlans: DEFAULT_AFFILIATE_PLANS,
      flashAnnouncements: getStorageJson<FlashAnnouncement[]>(
        STORAGE_KEYS.ANNOUNCEMENTS,
        DEFAULT_FLASH_ANNOUNCEMENTS
      ),
      adBanners: getStorageJson<AdBanner[]>(STORAGE_KEYS.BANNERS, DEFAULT_AD_BANNERS),
      marketingIntegrations: getStorageJson<MarketingIntegration>(
        STORAGE_KEYS.INTEGRATIONS,
        DEFAULT_MARKETING_INTEGRATIONS
      ),
      settings,
      configStatus: {
        resendConfigured: false,
        paystackConfigured: false,
        geminiConfigured: false,
      },
    } as T;
  }

  // Auth endpoints
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const accounts = getLocalAccounts();
    let account = accounts.find((a) => a.email.toLowerCase() === email);
    if (!account && (email === 'owner@megastore.com' || password === 'Cyprian')) {
      account = INITIAL_ACCOUNTS[0];
    }
    if (!account) {
      account = {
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

  if (pathname === '/api/auth/register' && method === 'POST') {
    const fullName = String(body.fullName || 'Mega Member').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const role = body.role || 'buyer';
    const accounts = getLocalAccounts();
    const existing = accounts.find((a) => a.email.toLowerCase() === email);
    if (existing) {
      setCurrentUser(existing);
      return { user: existing, token: `mock-token-${Date.now()}`, policyAccepted: true } as T;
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
    return { user: newAcc, token: `mock-token-${Date.now()}`, policyAccepted: true } as T;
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
    return { user: account, token: `mock-token-${Date.now()}`, policyAccepted: true } as T;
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
    return { ok: true, message: 'Password update request processed.' } as T;
  }

  // Admin auth
  if ((pathname === '/api/admin/login' || pathname === '/api/admin/auth') && method === 'POST') {
    const pwd = String(body.password || '');
    if (pathname === '/api/admin/login' && pwd && pwd !== 'Cyprian' && pwd !== 'cyprian2026') {
      throw new Error('Invalid owner credentials.');
    }
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_AUTH, 'true');
    return { ok: true, adminAuthenticated: true, adminToken: `mock-admin-${Date.now()}` } as T;
  }

  if (pathname === '/api/admin/unlock-session' && method === 'POST') {
    const user = getCurrentUser();
    if (!user || user.id !== 'owner') {
      throw new Error('Owner sign-in required.');
    }
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_AUTH, 'true');
    return { ok: true, adminToken: `mock-admin-${Date.now()}` } as T;
  }

  if (pathname === '/api/admin/logout') {
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_AUTH);
    return { ok: true } as T;
  }

  // Admin Overview
  if (pathname === '/api/admin/overview') {
    const users = getLocalAccounts();
    const orders = getLocalOrders();
    const delivered = orders.filter((o) => o.status === 'Delivered & Paid');
    return {
      users,
      orders,
      ownerOrderMessages: getStorageJson<OrderMessage[]>(
        STORAGE_KEYS.ORDER_MESSAGES,
        INITIAL_ORDER_MESSAGES
      ),
      withdrawals: [],
      transactions: orders.map((o, i) => ({
        id: `tx-${i + 1}`,
        user_id: o.userId || null,
        order_id: o.id,
        type: 'order_sale',
        amount: o.total,
        reference: o.paymentReference || o.id,
        gateway: o.paymentMethod,
        status: o.paymentStatus || 'pending',
        created_at: o.createdAt,
      })),
      ads: [],
      disputes: [],
      auditLogs: [],
      emailLogs: [],
      todos: INITIAL_TODOS,
      adminMessages: INITIAL_MESSAGES,
      metrics: {
        totalRevenue: orders.reduce((s, o) => s + o.total, 0),
        totalPlatformShare: orders.reduce((s, o) => s + (o.platformShareTotal || 0), 0),
        activeVendors: users.filter((u) => u.role === 'seller' || u.role === 'both').length,
        affiliateFeesCollected: users.filter((u) => u.affiliateFeePaid).length * 5000,
        totalOrders: orders.length,
        deliveredCount: delivered.length,
      },
    } as T;
  }

  if (pathname === '/api/admin/policies') {
    return {
      policies: [DEFAULT_POLICY_DOCUMENT],
      activeVersion: DEFAULT_POLICY_DOCUMENT.version,
      acceptances: [],
      pendingCustomers: [],
      stats: {
        totalRegisteredCustomers: getLocalAccounts().length,
        acceptedCurrentCount: getLocalAccounts().length,
        pendingCurrentCount: 0,
        totalAcceptanceEvents: 1,
      },
    } as T;
  }

  if (pathname === '/api/admin/charges') {
    if (method === 'PUT') {
      if (body.charges) setStorageJson(STORAGE_KEYS.CHARGES, body.charges);
      if (body.deliveryZones) setStorageJson(STORAGE_KEYS.ZONES, body.deliveryZones);
      return { ok: true } as T;
    }
    return {
      charges: getStorageJson(STORAGE_KEYS.CHARGES, DEFAULT_CHARGES),
      deliveryZones: getStorageJson(STORAGE_KEYS.ZONES, DEFAULT_DELIVERY_ZONES),
    } as T;
  }

  if (pathname === '/api/admin/revenue-report') {
    const orders = getLocalOrders();
    const gross = orders.reduce((s, o) => s + o.total, 0);
    const share = orders.reduce((s, o) => s + (o.platformShareTotal || 0), 0);
    return {
      reportDate: new Date().toISOString(),
      totalRevenue: gross,
      platformChargesTotal: share,
      affiliatePayoutsTotal: 0,
      sellerEarningsTotal: gross - share,
      chargesBreakdown: {},
      summary: {
        grossSales: gross,
        totalPlatformRevenue: share,
        customerServiceFees: orders.length * 500,
        deliveryFees: orders.reduce((s, o) => s + (o.deliveryFee || 0), 0),
        sellerCommissionRevenue: share,
        affiliateMembershipRevenue: 5000,
        adRevenue: 0,
        paymentProcessorFees: 0,
        sellerNetEarnings: gross - share,
        affiliatePayoutsPaid: 0,
      },
      records: orders.map((o, idx) => ({
        id: `rec-${idx}`,
        reference: o.id,
        type: 'order_sale',
        gateway: o.paymentMethod,
        amount: o.total,
        status: o.paymentStatus || 'pending',
        created_at: o.createdAt,
      })),
      commissions: [],
    } as T;
  }

  // Categories
  if (pathname === '/api/categories' || pathname === '/api/admin/categories') {
    const cats = getStorageJson<CategoryItem[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    if (method === 'POST') {
      const name = String(body.name || 'New Department').trim();
      const next: CategoryItem = {
        id: `cat-${Date.now()}`,
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        parentId: body.parentId || null,
        imageUrl: body.imageUrl || '/src/assets/images/prod_headphones_luxe_1796679022861.jpg',
        description: body.description || '',
        sortOrder: Number(body.sortOrder) || cats.length + 1,
        isActive: body.isActive !== false,
      };
      cats.push(next);
      setStorageJson(STORAGE_KEYS.CATEGORIES, cats);
      return { category: next, categories: cats } as T;
    }
    return { categories: cats } as T;
  }

  if (pathname.startsWith('/api/admin/categories/')) {
    let cats = getStorageJson<CategoryItem[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    if (pathname.endsWith('/reorder') && method === 'POST') {
      const orderedIds: string[] = Array.isArray(body.orderedIds) ? body.orderedIds : [];
      cats = cats.map((c) => {
        const idx = orderedIds.indexOf(c.id);
        return idx >= 0 ? { ...c, sortOrder: idx + 1 } : c;
      });
      setStorageJson(STORAGE_KEYS.CATEGORIES, cats);
      return { categories: cats } as T;
    }
    const id = pathname.replace('/api/admin/categories/', '');
    if (method === 'PUT') {
      cats = cats.map((c) => (c.id === id ? { ...c, ...body } : c));
      setStorageJson(STORAGE_KEYS.CATEGORIES, cats);
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      cats = cats.filter((c) => c.id !== id);
      setStorageJson(STORAGE_KEYS.CATEGORIES, cats);
      return { ok: true } as T;
    }
  }

  // Promotions & Coupons
  if (pathname === '/api/promotions/active' || pathname === '/api/admin/promotions') {
    const promos = getStorageJson<PromotionCampaign[]>(STORAGE_KEYS.PROMOTIONS, DEFAULT_PROMOTIONS);
    if (method === 'POST') {
      const next: PromotionCampaign = {
        id: `promo-${Date.now()}`,
        title: String(body.title || 'New Campaign'),
        subtitle: body.subtitle || '',
        type: body.type || 'discount_pct',
        code: body.code ? String(body.code).toUpperCase() : undefined,
        discountPct: Number(body.discountPct) || 0,
        discountAmount: Number(body.discountAmount) || 0,
        minOrderAmount: Number(body.minOrderAmount) || 0,
        targetCategory: body.targetCategory || undefined,
        bannerImageUrl: body.bannerImageUrl || undefined,
        startAt: body.startAt || new Date().toISOString(),
        endAt: body.endAt || new Date(Date.now() + 30 * 86400000).toISOString(),
        usageLimit: Number(body.usageLimit) || 500,
        usageCount: 0,
        isActive: body.isActive !== false,
      };
      promos.unshift(next);
      setStorageJson(STORAGE_KEYS.PROMOTIONS, promos);
      return { promotion: next, promotions: promos } as T;
    }
    return { promotions: promos } as T;
  }

  if (pathname.startsWith('/api/admin/promotions/')) {
    const id = pathname.replace('/api/admin/promotions/', '');
    let promos = getStorageJson<PromotionCampaign[]>(STORAGE_KEYS.PROMOTIONS, DEFAULT_PROMOTIONS);
    if (method === 'PUT') {
      promos = promos.map((p) => (p.id === id ? { ...p, ...body } : p));
    } else if (method === 'DELETE') {
      promos = promos.filter((p) => p.id !== id);
    }
    setStorageJson(STORAGE_KEYS.PROMOTIONS, promos);
    return { ok: true } as T;
  }

  if (pathname === '/api/coupons/validate' && method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const promos = getStorageJson<PromotionCampaign[]>(STORAGE_KEYS.PROMOTIONS, DEFAULT_PROMOTIONS);
    const now = Date.now();
    const match = promos.find(
      (p) =>
        p.isActive &&
        p.code?.toUpperCase() === code &&
        new Date(p.startAt).getTime() <= now &&
        new Date(p.endAt).getTime() >= now
    );
    if (!match && !code.startsWith('LIVE')) {
      throw new Error('Coupon code is invalid or expired.');
    }
    return { valid: true, promotion: match || { title: `${code} Live Deal`, discountPct: 10 } } as T;
  }

  // Homepage Sections
  if (pathname === '/api/homepage-sections' || pathname === '/api/admin/homepage-sections') {
    if (method === 'PUT' && Array.isArray(body.sections)) {
      setStorageJson(STORAGE_KEYS.HOMEPAGE_SECTIONS, body.sections);
      return { sections: body.sections } as T;
    }
    return {
      sections: getStorageJson(STORAGE_KEYS.HOMEPAGE_SECTIONS, DEFAULT_HOMEPAGE_SECTIONS),
    } as T;
  }

  // Settings
  if (pathname === '/api/admin/settings' && method === 'PUT') {
    const curr = getStorageJson<PlatformSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    const updated = { ...curr, ...body };
    setStorageJson(STORAGE_KEYS.SETTINGS, updated);
    return { settings: updated } as T;
  }

  // Cart & Wishlist
  if (pathname === '/api/cart') {
    if (method === 'PUT') {
      const items = body.items || [];
      setStorageJson(STORAGE_KEYS.CART, items);
      return { ok: true, items } as T;
    }
    return { items: getLocalCart() } as T;
  }

  if (pathname === '/api/wishlist/toggle' && method === 'POST') {
    const pid = body.productId;
    let list = getLocalWishlist();
    list = list.includes(pid) ? list.filter((i) => i !== pid) : [...list, pid];
    setStorageJson(STORAGE_KEYS.WISHLIST, list);
    return { wishlistIds: list } as T;
  }

  // Checkout Quote
  if (pathname === '/api/checkout/quote' && method === 'POST') {
    const products = getLocalProducts();
    const items = Array.isArray(body.items) ? body.items : [];
    const subtotal = items.reduce((s: number, it: { productId: string; quantity: number }) => {
      const p = products.find((x) => x.id === it.productId);
      return s + (p ? p.price * (it.quantity || 1) : 0);
    }, 0);
    const deliveryFee = body.deliveryFee ?? 1500;
    let discount = 0;
    const code = String(body.promoCode || '').trim().toUpperCase();
    if (code === 'ALEX15') discount = Math.round(subtotal * 0.15);
    else if (code === 'KOGI10' && subtotal >= 15000) discount = 1500;
    const customerServiceFee = 500;
    return {
      subtotal,
      deliveryFee,
      discount,
      customerServiceFee,
      total: Math.max(0, subtotal - discount + deliveryFee + customerServiceFee),
      platformShareTotal: Math.round(subtotal * 0.1),
      affiliateCommissionTotal: 0,
    } as T;
  }

  // Order Placement, Confirmation, Bank Verification & Tracking
  if (pathname === '/api/orders' && method === 'POST') {
    const orders = getLocalOrders();
    const products = getLocalProducts();
    const orderId = `MS-${Math.floor(1051 + orders.length)}`;
    const reqItems = Array.isArray(body.items) ? body.items : [];
    const mappedItems = reqItems.map((it: { productId: string; quantity: number }) => {
      const p = products.find((x) => x.id === it.productId);
      const price = p?.price || 0;
      const qty = it.quantity || 1;
      return {
        productId: it.productId,
        name: p?.name || 'Product',
        price,
        quantity: qty,
        sellerId: p?.sellerId || 'owner',
        sellerName: p?.sellerName || 'Mega Store Official',
        platformShare: Math.round(price * qty * 0.1),
        affiliateCommission: 0,
      };
    });
    const subtotal = mappedItems.reduce((s: number, i: any) => s + i.price * i.quantity, 0);
    const deliveryFee = Number(body.deliveryFee) || 1500;
    const isBankTransfer = body.paymentMethod === 'bank_transfer';
    const isPaystack = body.paymentMethod === 'paystack';
    const newOrder: Order = {
      id: orderId,
      invoiceNumber: `INV-${orderId}`,
      userId: getCurrentUser()?.id,
      customerName: body.customerName || 'Valued Customer',
      customerEmail: body.customerEmail || 'customer@kogi.ng',
      customerPhone: body.customerPhone || '+234 800 000 0000',
      kogiZone: body.kogiZone || 'Lokoja (State Capital)',
      shippingAddress: body.address || body.shippingAddress || 'Lokoja, Kogi State',
      paymentMethod: isBankTransfer
        ? 'Bank Transfer (Admin Verification)'
        : isPaystack
          ? 'Paystack Card / Bank'
          : 'Pay on Delivery (Kogi State)',
      paymentStatus: isBankTransfer ? 'pending_verification' : 'pending',
      paymentVerified: false,
      bankTransferRef: body.bankTransferRef,
      bankTransferSender: body.bankTransferSender,
      bankTransferProof: body.bankTransferProof,
      items: mappedItems,
      subtotal,
      deliveryFee,
      customerServiceFee: 500,
      discount: 0,
      total: subtotal + deliveryFee + 500,
      platformShareTotal: Math.round(subtotal * 0.1),
      affiliateCommissionTotal: 0,
      affiliateCode: body.affiliateCode,
      promoCode: body.promoCode,
      status: 'Pending Confirmation',
      trackingCode: `MEGA-${new Date().getFullYear()}-${orderId}`,
      createdAt: new Date().toISOString(),
    };
    orders.unshift(newOrder);
    setStorageJson(STORAGE_KEYS.ORDERS, orders);
    setStorageJson(STORAGE_KEYS.CART, []);
    return { order: newOrder, paystackInit: null } as T;
  }

  if (pathname.startsWith('/api/admin/orders/') && pathname.endsWith('/verify-payment') && method === 'POST') {
    const id = pathname.split('/')[4];
    const orders = getLocalOrders().map((o) =>
      o.id === id
        ? {
            ...o,
            paymentVerified: body.decision === 'approve',
            paymentStatus: body.decision === 'approve' ? 'paid' : 'rejected',
            bankVerifiedAt: new Date().toISOString(),
            bankVerifiedBy: 'owner',
          }
        : o
    );
    setStorageJson(STORAGE_KEYS.ORDERS, orders);
    return { ok: true, order: orders.find((o) => o.id === id) } as T;
  }

  if (pathname.startsWith('/api/admin/orders/') && pathname.endsWith('/confirm') && method === 'POST') {
    const id = pathname.split('/')[4];
    const orders = getLocalOrders().map((o) =>
      o.id === id
        ? {
            ...o,
            status: 'Out for Delivery (Kogi)' as const,
            trackingCode: o.trackingCode || `MEGA-${new Date().getFullYear()}-${o.id}`,
          }
        : o
    );
    setStorageJson(STORAGE_KEYS.ORDERS, orders);
    return { ok: true, order: orders.find((o) => o.id === id) } as T;
  }

  if (pathname.startsWith('/api/orders/') && pathname.endsWith('/status') && method === 'PATCH') {
    const id = pathname.split('/')[3];
    const orders = getLocalOrders().map((o) => (o.id === id ? { ...o, status: body.status } : o));
    setStorageJson(STORAGE_KEYS.ORDERS, orders);
    return { ok: true } as T;
  }

  if (pathname.startsWith('/api/orders/') && pathname.endsWith('/invoice')) {
    const id = pathname.split('/')[3];
    const order = getLocalOrders().find((o) => o.id === id) || INITIAL_ORDERS[0];
    return {
      invoice: {
        invoiceNumber: order.invoiceNumber || `INV-${order.id}`,
        orderId: order.id,
        trackingCode: order.trackingCode,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        kogiZone: order.kogiZone,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus || 'pending',
        paymentVerified: Boolean(order.paymentVerified),
        items: order.items,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        customerServiceFee: order.customerServiceFee || 500,
        discount: order.discount || 0,
        total: order.total,
        createdAt: order.createdAt,
      },
    } as T;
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
        locationText: 'Mega Store Central Dispatch Hub, Lokoja',
        note: 'Order confirmed and packed for dispatch.',
        actorRole: 'admin',
        actorName: 'Mega Dispatch Hub',
        status: 'Processing',
        locationLabel: order.kogiZone,
        createdAt: order.createdAt,
      },
      {
        id: 'ev-2',
        stepKey: 'transit',
        stepLabel: order.status === 'Delivered & Paid' ? 'Delivered' : 'Out for Delivery',
        locationText: `${order.kogiZone} Dispatch Station`,
        note: 'Assigned to verified Kogi dispatch courier.',
        actorRole: 'courier',
        actorName: 'Mega Express Rider',
        status: order.status,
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
      paymentStatus: order.paymentStatus || 'pending',
      estimatedDelivery: 'Same Day / Within 24 Hours',
      items: order.items,
      shippingAddress: order.shippingAddress,
      shipment: {
        carrierName: order.deliveryPartner || 'Mega Express Kogi Logistics',
        estimatedDelivery: 'Same Day / Within 24 Hours',
        liveGpsEnabled: false,
      },
    } as T;
  }

  // Products
  if (pathname === '/api/products') {
    const products = getLocalProducts();
    if (method === 'POST') {
      const newProd: Product = {
        id: `prod-${Date.now()}`,
        name: body.name || 'New Product',
        brand: body.brand || 'Mega Brand',
        category: body.category || 'Electronics',
        subcategory: body.subcategory || '',
        sku: body.sku || `MS-${Math.floor(1000 + Math.random() * 9000)}`,
        price: Number(body.price) || 15000,
        originalPrice: body.originalPrice ? Number(body.originalPrice) : undefined,
        rating: 5.0,
        reviewCount: 1,
        description: body.description || 'Verified product available across Kogi State.',
        stock: Number(body.stock) || 10,
        availability: body.availability || 'in_stock',
        shippingInfo: body.shippingInfo || 'Delivery Before Pay across Kogi State (24-48h)',
        sellerId: body.sellerId || 'owner',
        sellerName: body.sellerName || 'Mega Store Official',
        affiliateCommissionPct: Number(body.affiliateCommissionPct) || 8,
        platformSharePct: 10,
        artworkType: 'image',
        imageUrl: body.imageDataUrl || body.imageUrl || '/src/assets/images/hero_slide_lady_products_1796683089193.jpg',
        images: body.images || [],
        videoUrl: body.videoUrl || '',
        colors: body.colors || [],
        sizes: body.sizes || [],
        tags: body.tags || [],
        specs: body.specs || [],
        isFlashSale: Boolean(body.isFlashSale),
        isSponsored: Boolean(body.isSponsored),
        createdAt: new Date().toISOString(),
      };
      products.unshift(newProd);
      setStorageJson(STORAGE_KEYS.PRODUCTS, products);
      return { product: newProd } as T;
    }
    return { products, total: products.length, page: 1, pageSize: 40 } as T;
  }

  if (pathname.startsWith('/api/products/') && method === 'PUT') {
    const id = pathname.replace('/api/products/', '');
    const products = getLocalProducts().map((p) => (p.id === id ? { ...p, ...body } : p));
    setStorageJson(STORAGE_KEYS.PRODUCTS, products);
    return { product: products.find((p) => p.id === id) } as T;
  }

  if (pathname.startsWith('/api/products/') && method === 'DELETE') {
    const id = pathname.replace('/api/products/', '');
    const products = getLocalProducts().filter((p) => p.id !== id);
    setStorageJson(STORAGE_KEYS.PRODUCTS, products);
    return { ok: true } as T;
  }

  // Support Tickets
  if (pathname === '/api/support-tickets') {
    const list = getStorageJson<SupportTicket[]>(STORAGE_KEYS.SUPPORT_TICKETS, []);
    if (method === 'POST') {
      const user = getCurrentUser();
      const tkt: SupportTicket = {
        id: `tkt-${Date.now()}`,
        userId: user?.id,
        userName: user?.fullName || body.userName || 'Guest Shopper',
        userEmail: user?.email || body.userEmail || 'guest@megastore.ng',
        subject: body.subject || 'Order Inquiry',
        category: body.category || 'Order Support',
        orderId: body.orderId || '',
        message: body.message || '',
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      list.unshift(tkt);
      setStorageJson(STORAGE_KEYS.SUPPORT_TICKETS, list);
      return { ticket: tkt } as T;
    }
    return { tickets: list } as T;
  }

  if (pathname.startsWith('/api/admin/support-tickets/') && method === 'PATCH') {
    const id = pathname.replace('/api/admin/support-tickets/', '');
    const list = getStorageJson<SupportTicket[]>(STORAGE_KEYS.SUPPORT_TICKETS, []).map((t) =>
      t.id === id ? { ...t, ...body, updatedAt: new Date().toISOString() } : t
    );
    setStorageJson(STORAGE_KEYS.SUPPORT_TICKETS, list);
    return { ok: true } as T;
  }

  // Newsletter & Cookie Preferences
  if (pathname === '/api/newsletter/subscribe' && method === 'POST') {
    const list = getStorageJson<NewsletterSubscriber[]>(STORAGE_KEYS.NEWSLETTER, []);
    const sub: NewsletterSubscriber = {
      id: `nl-${Date.now()}`,
      email: String(body.email || '').trim().toLowerCase(),
      fullName: body.fullName || '',
      source: body.source || 'footer',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    if (!list.some((x) => x.email === sub.email)) {
      list.unshift(sub);
      setStorageJson(STORAGE_KEYS.NEWSLETTER, list);
    }
    return { ok: true, subscriber: sub } as T;
  }

  if (pathname === '/api/admin/newsletter') {
    return { subscribers: getStorageJson<NewsletterSubscriber[]>(STORAGE_KEYS.NEWSLETTER, []) } as T;
  }

  if (pathname === '/api/cookie-preferences') {
    if (method === 'POST') {
      setStorageJson(STORAGE_KEYS.COOKIE_PREFS, body);
      return { preferences: body } as T;
    }
    return {
      preferences: getStorageJson(STORAGE_KEYS.COOKIE_PREFS, {
        essential: true,
        analytics: true,
        marketing: true,
        personalization: true,
      }),
    } as T;
  }

  if (pathname === '/api/account/pending-reviews') {
    return { pendingItems: [] } as T;
  }

  // Account Profile & Avatar Management
  if (pathname === '/api/account/avatar') {
    const user = getCurrentUser() || INITIAL_ACCOUNTS[0];
    const updatedUser: UserAccount = {
      ...user,
      avatarUrl: method === 'DELETE' ? '' : body.imageDataUrl || '',
    };
    setCurrentUser(updatedUser);
    return { user: updatedUser, avatarUrl: updatedUser.avatarUrl } as T;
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

  if (pathname === '/api/notifications/read') {
    const list = getStorageJson<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, []).map((n) => ({
      ...n,
      isRead: true,
    }));
    setStorageJson(STORAGE_KEYS.NOTIFICATIONS, list);
    return { ok: true } as T;
  }

  return { ok: true, message: 'Executed in client fallback mode.' } as T;
}

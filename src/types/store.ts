export type AppMode = 'storefront' | 'admin';

export type StorefrontTab =
  | 'for-you'
  | 'categories'
  | 'bundles'
  | 'saved'
  | 'rewards'
  | 'seller-hub'
  | 'track-order'
  | 'promos'
  | 'mega-together'
  | 'mega-auction'
  | 'mega-live'
  | 'account-settings'
  | 'delivery-portal'
  | 'seller-storefront';

export type AdminSection =
  | 'ecommerce'
  | 'analytics'
  | 'revenue'
  | 'orders'
  | 'payments'
  | 'delivery'
  | 'categories'
  | 'inventory'
  | 'promotions'
  | 'coupons'
  | 'homepage'
  | 'reviews'
  | 'support'
  | 'affiliates'
  | 'vendors'
  | 'financials'
  | 'announcements'
  | 'ads'
  | 'marketing'
  | 'disputes'
  | 'vip'
  | 'email-logs'
  | 'policies'
  | 'security'
  | 'staff'
  | 'settings'
  | 'email'
  | 'chat'
  | 'todo'
  | 'calendar';

export type AccountRole = 'seller' | 'affiliate' | 'both' | 'buyer' | 'delivery_agent';

export type SellerSuborderStatus = string;

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  password?: string;
  role: AccountRole;
  emailVerified?: boolean;
  emailOptOut?: boolean;
  avatarUrl?: string;
  deliveryAddresses?: string[];
  businessName?: string;
  sellerStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  sellerVerified?: boolean;
  sellerBio?: string;
  sellerPlan?: 'free' | 'pro' | 'enterprise';
  kycDocName?: string;
  affiliateCode?: string;
  affiliateFeePaid: boolean;
  affiliateTier?: 'free' | 'standard' | 'premium' | string;
  affiliateEarnings: number;
  sellerEarnings: number;
  rewardsPoints?: number;
  vipTier?: string;
  vipSubscriptionPlan?: string;
  vipExpiresAt?: string;
  birthdayClaimed?: boolean;
  aiPrivacyConsent?: boolean;
  adminRole?: string;
  adminPermissions?: string[];
  createdAt: string;
}

export type ArtworkType =
  | 'image'
  | 'plant-pot'
  | 'sunglasses'
  | 'speaker-rgb'
  | 'smartphone'
  | 'tablet'
  | 'homepod'
  | 'earbuds'
  | 'mouse'
  | 'camera'
  | 'sneaker'
  | 'jacket'
  | 'powerbank'
  | 'backpack';

export interface PricePoint {
  price: number;
  recordedAt: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductVariation {
  name: string;
  options: string[];
  priceDelta?: number;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: string;
  subcategory?: string;
  sku?: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewCount: number;
  description: string;
  stock: number;
  availability?: 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder';
  shippingInfo?: string;
  featuredSection?: 'love' | 'catalog' | 'both';
  isFlashSale?: boolean;
  flashEndsAt?: string;
  flashDiscountPct?: number;
  sellerId: string;
  sellerName: string;
  sellerVerified?: boolean;
  affiliateCommissionPct: number;
  platformSharePct: number;
  artworkType: ArtworkType;
  imageUrl?: string;
  images?: string[];
  videoUrl?: string;
  specs?: ProductSpec[];
  variations?: ProductVariation[];
  colors?: string[];
  sizes?: string[];
  tags?: string[];
  relatedProductIds?: string[];
  weightKg?: number;
  isSponsored?: boolean;
  isFeaturedStore?: boolean;
  salesCount?: number;
  viewsCount?: number;
  priceHistory?: PricePoint[];
  createdAt: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  imageUrl?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  subcategories?: CategoryItem[];
  productCount?: number;
  createdAt?: string;
}

export type PromotionType =
  | 'flash_sale'
  | 'limited_time'
  | 'discount_pct'
  | 'discount_fixed'
  | 'bogo'
  | 'buy2get1'
  | 'coupon'
  | 'holiday'
  | 'sponsored';

export interface PromotionCampaign {
  id: string;
  title: string;
  subtitle?: string;
  type: PromotionType;
  code?: string;
  discountPct?: number;
  discountAmount?: number;
  minOrderAmount?: number;
  targetCategory?: string;
  targetProductIds?: string[];
  bannerImageUrl?: string;
  startAt: string;
  endAt: string;
  usageLimit?: number;
  usageCount?: number;
  isActive: boolean;
  createdAt?: string;
}

export interface HomepageSectionConfig {
  sectionKey: string;
  title: string;
  subtitle: string;
  isEnabled: boolean;
  sortOrder: number;
  badgeText?: string;
}

export interface SupportTicket {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  subject: string;
  category: string;
  orderId?: string;
  message: string;
  adminReply?: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt?: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  fullName?: string;
  source?: string;
  isActive: boolean;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  savedForLater?: boolean;
  selectedColor?: string;
  selectedSize?: string;
}

export type OrderStatus =
  | 'Pending Confirmation'
  | 'Out for Delivery (Kogi)'
  | 'Delivered & Paid'
  | 'Cancelled';

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  sellerId: string;
  sellerName: string;
  platformShare: number;
  affiliateCommission: number;
}

export interface Order {
  id: string;
  invoiceNumber?: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  kogiZone: string;
  shippingAddress: string;
  paymentMethod:
    | 'Pay on Delivery (Kogi State)'
    | 'Paystack Card / Bank'
    | 'Bank Transfer (Admin Verification)';
  paymentStatus?: string;
  paymentReference?: string;
  paymentVerified?: boolean;
  bankTransferRef?: string;
  bankTransferSender?: string;
  bankTransferProof?: string;
  bankVerifiedAt?: string;
  bankVerifiedBy?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  taxAmount?: number;
  discount: number;
  total: number;
  platformShareTotal: number;
  affiliateCommissionTotal: number;
  affiliateCode?: string;
  promoCode?: string;
  status: OrderStatus;
  deliveryOtp?: string;
  deliveryPartner?: string;
  proofOfDelivery?: string;
  trackingCode?: string;
  customerServiceFee?: number;
  createdAt: string;
}

export interface SellerSuborder {
  id: string;
  orderId: string;
  parentOrderId?: string;
  sellerId: string;
  sellerName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  kogiZone: string;
  shippingAddress: string;
  paymentMethod: string;
  paymentStatus: string;
  items: Array<{ productId: string; name: string; price: number; quantity: number }>;
  subtotal: number;
  deliveryFee: number;
  platformCommission: number;
  platformCommissionAmount?: number;
  sellerNet: number;
  sellerNetAmount?: number;
  status: SellerSuborderStatus;
  trackingCode?: string;
  rejectionReason?: string;
  courierId?: string;
  courierName?: string;
  carrierName?: string;
  gpsActive?: boolean;
  shipmentId?: string;
  estimatedDeliveryAt?: string;
  estimatedDelivery?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrackingEvent {
  id: string;
  stepKey: string;
  stepLabel: string;
  locationText: string;
  note: string;
  actorRole: string;
  actorName: string;
  status?: string;
  locationLabel?: string;
  createdAt: string;
}

export interface GpsCoordinate {
  latitude: number;
  longitude: number;
  accuracyM?: number;
  heading?: number;
  speedMps?: number;
  recordedAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  roleScope: string;
  title: string;
  message: string;
  type: string;
  linkTab?: string;
  relatedId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface PlatformCharge {
  key: string;
  chargeKey?: string;
  label: string;
  category: string;
  enabled: boolean;
  mode: 'percent' | 'fixed';
  amount: number;
  currency: string;
  minAmount: number;
  maxAmount: number;
  appliesWhen: string;
  description: string;
  revenueGenerated?: number;
  updatedAt: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  state: string;
  deliveryFee: number;
  perKgFee: number;
  eta: string;
  isActive: boolean;
  enabled?: boolean;
}

export interface AffiliatePlan {
  id: string;
  name: string;
  tier: string;
  price: number;
  currency: string;
  commissionBonusPct: number;
  commissionBoostPct?: number;
  benefits: string[];
  perks?: string[] | string;
  isActive: boolean;
}

export interface FlashAnnouncement {
  id: string;
  headline: string;
  title?: string;
  content: string;
  message?: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  audience: string;
  placement: string;
  publishAt: string;
  expiryAt?: string;
  maxImpressionsPerUser: number;
  isActive: boolean;
  createdAt: string;
}

export interface AdBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  targetUrl: string;
  placement: string;
  sellerId?: string;
  packageType: string;
  feePaid: number;
  impressions: number;
  clicks: number;
  isActive: boolean;
  expiresAt?: string;
  createdAt: string;
}

export interface MarketingIntegration {
  adsensePubId: string;
  adsenseSlotId?: string;
  adsenseApproved: boolean;
  metaPixelId: string;
  ga4Id: string;
  gtmId: string;
}

export interface OrderMessage {
  id: string;
  orderId: string;
  recipientId: string;
  recipientName: string;
  buyerName: string;
  buyerPhone: string;
  kogiZone: string;
  deliveryAddress: string;
  summary: string;
  productAmount: number;
  deliveryFee: number;
  totalDueOnDelivery: number;
  platformShare: number;
  affiliateCode?: string;
  createdAt: string;
  read: boolean;
}

export interface KogiZone {
  id: string;
  name: string;
  deliveryFee: number;
  eta: string;
}

export interface AdminTodo {
  id: string;
  title: string;
  tag: 'Inventory' | 'Orders' | 'Marketing' | 'Support';
  completed: boolean;
  due: string;
}

export interface AdminMessage {
  id: string;
  sender: string;
  email: string;
  subject: string;
  preview: string;
  time: string;
  unread: boolean;
}

export interface GroupBuyCampaign {
  id: string;
  productId: string;
  productName: string;
  originalPrice: number;
  imageUrl: string;
  sellerName: string;
  creatorId: string;
  creatorName: string;
  targetParticipants: number;
  groupPrice: number;
  expiresAt: string;
  status: 'active' | 'unlocked';
  participants: Array<{ userId: string; userName: string; joinedAt: string }>;
}

export interface AuctionItem {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string;
  sellerId: string;
  sellerName: string;
  title: string;
  startPrice: number;
  minIncrement: number;
  currentBid: number;
  highestBidderId?: string;
  highestBidderName?: string;
  endsAt: string;
  status: string;
  bids: Array<{ id: string; userName: string; amount: number; createdAt: string }>;
}

export interface LiveSession {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  featuredProductId: string;
  productName: string;
  productPrice: number;
  productImage: string;
  promoCode: string;
  streamUrl: string;
  viewerCount: number;
  status: string;
  comments: Array<{ id: string; userName: string; message: string; createdAt: string }>;
}

export interface SellerSummary {
  id: string;
  name: string;
  verified: boolean;
  status: string;
  bio: string;
  plan: string;
  followersCount: number;
}

export interface PriceAlert {
  id: string;
  productId: string;
  productName: string;
  currentPrice: number;
  targetPrice: number;
  notifyRestock: boolean;
  triggered: boolean;
  createdAt: string;
}

export interface VipPackage {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  benefits: string[];
  freeDeliveryThreshold: number;
}

export interface RewardChallenge {
  id: string;
  title: string;
  description: string;
  pointsReward: number;
  targetOrders: number;
}

export interface ServiceConfigStatus {
  smtpConfigured?: boolean;
  resendConfigured: boolean;
  emailConfigured?: boolean;
  paystackConfigured: boolean;
  geminiConfigured: boolean;
  appUrl?: string;
}

export interface PlatformSettings {
  platformCommissionPct: number;
  affiliateActivationFee: number;
  heroAnnouncement: string;
  bankTransferBank?: string;
  bankTransferAccountName?: string;
  bankTransferAccountNumber?: string;
}

export interface PolicySection {
  number: number;
  title: string;
  summary: string;
  body: string;
}

export interface PolicyDocument {
  id: string;
  version: string;
  title: string;
  subheading: string;
  sections: PolicySection[];
  fullTerms: string;
  fullPrivacy: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PolicyAcceptanceRecord {
  id: string;
  policyId: string;
  policyVersion: string;
  userId: string | null;
  userName: string;
  userEmail: string | null;
  userRole: string;
  visitorTokenHint: string | null;
  acceptedAt: string;
  ipHint: string;
}

export interface PendingPolicyCustomer {
  id: string;
  fullName: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface AdminPoliciesPayload {
  policies: PolicyDocument[];
  activeVersion: string | null;
  acceptances: PolicyAcceptanceRecord[];
  pendingCustomers: PendingPolicyCustomer[];
  stats: {
    totalRegisteredCustomers: number;
    acceptedCurrentCount: number;
    pendingCurrentCount: number;
    totalAcceptanceEvents: number;
  };
}

export type DeliveryZoneConfig = DeliveryZone;
export type MarketingIntegrationConfig = MarketingIntegration;
export type PlatformChargeConfig = PlatformCharge;
export type AffiliatePlanConfig = AffiliatePlan;
export type SuborderFulfillmentStatus = SellerSuborderStatus;

export interface RevenueReportPayload {
  reportDate: string;
  totalRevenue: number;
  platformChargesTotal: number;
  affiliatePayoutsTotal: number;
  sellerEarningsTotal: number;
  chargesBreakdown: Record<string, number>;
  summary?: any;
  records?: any[];
}

export interface CheckoutQuoteResponse {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  platformShareTotal: number;
  affiliateCommissionTotal: number;
  customerServiceFee?: number;
  estimatedProcessorFee?: number;
  appliedPromoTitle?: string;
}

export interface TrackingLookupResponse {
  order?: Order;
  suborders?: SellerSuborder[];
  events: TrackingEvent[];
  estimatedDelivery?: string;
  trackingCode?: string;
  sellerName?: string;
  parentOrderId?: string;
  kogiZone?: string;
  status?: string;
  paymentStatus?: string;
  rejectionReason?: string;
  items?: any[];
  shippingAddress?: string;
  shipment?: any;
  latestGps?: GpsCoordinate | null;
  privacyRestricted?: boolean;
}

export interface AffiliateDashboardResponse {
  affiliateCode: string;
  tier: string;
  totalEarnings: number;
  paidEarnings: number;
  pendingEarnings: number;
  referredCount: number;
  clicksCount: number;
  salesCount: number;
  referredSales: any[];
  metrics?: {
    totalEarnings: number;
    paidEarnings: number;
    pendingEarnings: number;
    referredCount: number;
    clicksCount: number;
    salesCount: number;
    clicks?: number;
    conversions?: number;
    conversionRate?: number;
    pendingCommission?: number;
    availableCommission?: number;
    paidCommission?: number;
  };
  daily7?: any[];
}

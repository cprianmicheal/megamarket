import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CreditCard,
  Crown,
  DollarSign,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  Flame,
  FolderTree,
  Heart,
  Home,
  KeyRound,
  LayoutGrid,
  LayoutTemplate,
  List,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { MEGA_STORE_LOGO } from '../data/initialStoreData';
import { apiRequest, setClientAdminToken } from '../lib/api';
import { formatNaira } from '../lib/currency';
import {
  AdminMessage,
  AdminPoliciesPayload,
  AdminSection,
  AdminTodo,
  CategoryItem,
  HomepageSectionConfig,
  Order,
  OrderMessage,
  OrderStatus,
  PlatformSettings,
  PolicyDocument,
  PolicySection,
  Product,
  PromotionCampaign,
  SellerSuborder,
  ServiceConfigStatus,
  UserAccount,
  VipPackage,
} from '../types/store';
import {
  AdminBankPaymentsView,
  AdminCategoriesManager,
  AdminHeroSlidesManager,
  AdminHomepageSectionsManager,
  AdminPromotionsManager,
  AdminReviewsSupportNewsletterView,
  AdminStaffRolesView,
  OrderInvoiceButton,
} from './AdminAdvancedModules';
import {
  AdminAnnouncementsView,
  AdminDeliveryControlView,
  AdminEmailCampaignsView,
  AdminMarketingAdsView,
  AdminRevenueAnalyticsView,
  AdminRevenueChargesView,
} from './AdminOperationsModules';
import { ProductArtwork } from './ProductArtwork';
import { UserAvatar } from './UserAvatar';
import { validateStrongPassword } from './WelcomeAuthLanding';

const REAL_PHOTO_PRESETS = [
  { label: 'Studio Headphones', url: '/src/assets/images/prod_headphones_luxe_1796679022861.jpg' },
  { label: 'Pro Smartphone', url: '/src/assets/images/prod_smartphone_pro_1796684383182.jpg' },
  { label: 'Flagship Laptop', url: '/src/assets/images/prod_laptop_pro_1796679023904.jpg' },
  { label: 'Apex Smartwatch', url: '/src/assets/images/prod_smartwatch_apex_1796679023339.jpg' },
  { label: 'Pulse Bluetooth Speaker', url: '/src/assets/images/prod_speaker_pulse_1796684383554.jpg' },
  { label: 'Mirrorless Camera Kit', url: '/src/assets/images/prod_camera_eos_1796684397291.jpg' },
  { label: 'Wireless Earbuds', url: '/src/assets/images/prod_earbuds_wireless_1796684383964.jpg' },
  { label: 'Luxury Fragrance', url: '/src/assets/images/prod_perfume_velvet_1796679023639.jpg' },
  { label: 'Knit Runner Sneakers', url: '/src/assets/images/prod_sneaker_knit_1796684396680.jpg' },
  { label: 'Ceramic Planter', url: '/src/assets/images/prod_plant_pot_1796679037995.jpg' },
  { label: 'Aviator Sunglasses', url: '/src/assets/images/prod_sunglasses_1796679046610.jpg' },
  { label: 'Bomber Jacket', url: '/src/assets/images/prod_jacket_bomber_1796684434500.jpg' },
  { label: 'Minimalist Backpack', url: '/src/assets/images/prod_backpack_slate_1796684434890.jpg' },
];

interface WithdrawalRow {
  id: string;
  seller_id: string;
  seller_name: string;
  amount: number;
  bank_details: string;
  status: string;
  created_at: string;
}

interface TransactionRow {
  id: string;
  user_id: string | null;
  order_id: string | null;
  type: string;
  amount: number;
  reference: string;
  gateway: string;
  status: string;
  created_at: string;
}

interface AdCampaignRow {
  id: string;
  seller_id: string;
  seller_name: string;
  product_id: string;
  placement: string;
  budget: number;
  duration_days: number;
  status: string;
  impressions: number;
  clicks: number;
  created_at: string;
}

interface DisputeRow {
  id: string;
  order_id: string;
  user_id: string;
  user_name: string;
  reason: string;
  status: string;
  resolution_note: string;
  created_at: string;
}

interface AuditLogRow {
  id: string;
  actor_id: string;
  actor_email: string;
  action: string;
  details: string;
  created_at: string;
}

interface EmailLogRow {
  id: string;
  recipient?: string;
  recipient_email?: string;
  subject: string;
  template: string;
  status: string;
  provider_id: string;
  error_message: string;
  created_at: string;
}

interface AdminOverviewResponse {
  users: UserAccount[];
  orders: Order[];
  ownerOrderMessages: OrderMessage[];
  withdrawals: WithdrawalRow[];
  transactions: TransactionRow[];
  ads: AdCampaignRow[];
  disputes: DisputeRow[];
  auditLogs: AuditLogRow[];
  emailLogs: EmailLogRow[];
  todos: AdminTodo[];
  adminMessages: AdminMessage[];
  metrics: {
    totalRevenue: number;
    totalPlatformShare: number;
    activeVendors: number;
    affiliateFeesCollected: number;
    totalOrders: number;
    deliveredCount: number;
  };
}

interface AdminPanelViewProps {
  products: Product[];
  categories?: CategoryItem[];
  promotions?: PromotionCampaign[];
  homepageSections?: HomepageSectionConfig[];
  suborders?: SellerSuborder[];
  wishlistIds: string[];
  vipPackages: VipPackage[];
  settings: PlatformSettings;
  configStatus: ServiceConfigStatus;
  adminAuthenticated: boolean;
  onAdminAuthSuccess: () => Promise<void>;
  onAdminLogout: () => Promise<void>;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (id: string, qty?: number) => void;
  onSaveProduct: (
    product: Partial<Product> & { imageDataUrl?: string },
    isNew: boolean,
    existingId?: string
  ) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onMarkOrderMessageRead: (msgId: string) => Promise<void>;
  onSwitchToStorefront: () => void;
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}

type MultiRange = 'all' | 'under5k' | '5kto25k' | '25kto100k' | 'over100k';
type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'rating';

const ITEMS_PER_PAGE = 9;

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  products,
  categories = [],
  promotions = [],
  homepageSections = [],
  suborders = [],
  wishlistIds,
  vipPackages,
  settings,
  configStatus,
  adminAuthenticated,
  onAdminAuthSuccess,
  onAdminLogout,
  onToggleWishlist,
  onAddToCart,
  onSaveProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onMarkOrderMessageRead,
  onSwitchToStorefront,
  onRefreshBootstrap,
  onToast,
}) => {
  const [activeSection, setActiveSection] = useState<AdminSection>('analytics');
  const [dashboardExpanded, setDashboardExpanded] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Live Admin Overview Data & Policies Data
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [policiesData, setPoliciesData] = useState<AdminPoliciesPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Policy Console state
  const [policySubTab, setPolicySubTab] = useState<'versions' | 'create' | 'audit' | 'pending'>('versions');
  const [editingPolicy, setEditingPolicy] = useState<PolicyDocument | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [newPolicyVersion, setNewPolicyVersion] = useState('1.1.0');
  const [newPolicyTitle, setNewPolicyTitle] = useState('Welcome to Mega Store');
  const [newPolicySubheading, setNewPolicySubheading] = useState(
    'Please read and accept our updated policies before continuing.'
  );
  const [newPolicyFullTerms, setNewPolicyFullTerms] = useState('');
  const [newPolicyFullPrivacy, setNewPolicyFullPrivacy] = useState('');
  const [newPolicySections, setNewPolicySections] = useState<PolicySection[]>([]);
  const [newPolicyPublishNow, setNewPolicyPublishNow] = useState(true);

  // Admin Gate Login / Forgot Password state
  const [gateMode, setGateMode] = useState<'login' | 'forgot'>('login');
  const [adminEmail, setAdminEmail] = useState('owner@megastore.com');
  const [adminPassword, setAdminPassword] = useState('');
  const [gateLoading, setGateLoading] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateSuccess, setGateSuccess] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [enteredResetCode, setEnteredResetCode] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Catalog Filters
  const [multiRange, setMultiRange] = useState<MultiRange>('all');
  const [maxPriceSlider, setMaxPriceSlider] = useState<number>(2000000);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [minRating, setMinRating] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState(1);

  // Product Modal (Add / Edit)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formState, setFormState] = useState({
    name: '',
    brand: 'Mega Store',
    category: 'Electronics',
    subcategory: '',
    sku: '',
    price: '15000',
    originalPrice: '',
    stock: '25',
    availability: 'in_stock' as 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder',
    shippingInfo: 'Delivery Before Pay across Kogi State (24-48h)',
    affiliateCommissionPct: '8',
    isFlashSale: false,
    isSponsored: false,
    description: '',
    imageUrl: REAL_PHOTO_PRESETS[0].url,
    imageDataUrl: '',
    extraImagesText: '',
    videoUrl: '',
    colorsText: '',
    sizesText: '',
    tagsText: '',
    specsText: '',
  });

  // Todo input
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoTag, setNewTodoTag] = useState<AdminTodo['tag']>('Inventory');

  // Settings & Bank Transfer & VIP state
  const [commPctInput, setCommPctInput] = useState(String(settings.platformCommissionPct));
  const [affFeeInput, setAffFeeInput] = useState(String(settings.affiliateActivationFee));
  const [heroMsgInput, setHeroMsgInput] = useState(settings.heroAnnouncement);
  const [bankNameInput, setBankNameInput] = useState(settings.bankTransferBank || 'Access Bank Nigeria');
  const [bankAccNameInput, setBankAccNameInput] = useState(
    settings.bankTransferAccountName || 'Mega Store Nigeria Ltd'
  );
  const [bankAccNumInput, setBankAccNumInput] = useState(
    settings.bankTransferAccountNumber || '0123456789'
  );
  const [vipName, setVipName] = useState('Mega VIP Diamond');
  const [vipPrice, setVipPrice] = useState('15000');
  const [vipDays, setVipDays] = useState('90');
  const [vipBenefits, setVipBenefits] = useState('Free Express Kogi Delivery, 15% Member Discount');

  // Dispute notes
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});

  // Notifications dropdown
  const [showAlerts, setShowAlerts] = useState(false);

  useEffect(() => {
    setCommPctInput(String(settings.platformCommissionPct));
    setAffFeeInput(String(settings.affiliateActivationFee));
    setHeroMsgInput(settings.heroAnnouncement);
    if (settings.bankTransferBank) setBankNameInput(settings.bankTransferBank);
    if (settings.bankTransferAccountName) setBankAccNameInput(settings.bankTransferAccountName);
    if (settings.bankTransferAccountNumber) setBankAccNumInput(settings.bankTransferAccountNumber);
  }, [settings]);

  const fetchOverview = useCallback(async () => {
    if (!adminAuthenticated) return;
    setLoadingOverview(true);
    try {
      const [data, polRes] = await Promise.all([
        apiRequest<AdminOverviewResponse>('/api/admin/overview', {
          useAdminToken: true,
        }),
        apiRequest<AdminPoliciesPayload>('/api/admin/policies', {
          useAdminToken: true,
        }).catch(() => null),
      ]);
      setOverview(data);
      if (polRes) {
        setPoliciesData(polRes);
        const latest = polRes.policies.find((p) => p.isActive) || polRes.policies[0];
        if (latest) {
          setNewPolicySections((prev) =>
            prev.length === 0 ? latest.sections.map((s) => ({ ...s })) : prev
          );
          setNewPolicyFullTerms((prev) => (prev ? prev : latest.fullTerms));
          setNewPolicyFullPrivacy((prev) => (prev ? prev : latest.fullPrivacy));
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load owner console data.');
    } finally {
      setLoadingOverview(false);
    }
  }, [adminAuthenticated, onToast]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const accounts = overview?.users || [];
  const orders = overview?.orders || [];
  const ownerOrderMessages = overview?.ownerOrderMessages || [];
  const todos = overview?.todos || [];
  const messages = overview?.adminMessages || [];

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const brandCounts = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q);
        if (!match) return false;
      }

      if (multiRange === 'under5k' && p.price > 5000) return false;
      if (multiRange === '5kto25k' && (p.price < 5000 || p.price > 25000)) return false;
      if (multiRange === '25kto100k' && (p.price < 25000 || p.price > 100000)) return false;
      if (multiRange === 'over100k' && p.price < 100000) return false;

      if (p.price > maxPriceSlider) return false;

      if (selectedCategories.length > 0 && !selectedCategories.includes(p.category)) return false;
      if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) return false;
      if (minRating > 0 && p.rating < minRating) return false;

      return true;
    });

    if (sortMode === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortMode === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortMode === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [
    products,
    searchQuery,
    multiRange,
    maxPriceSlider,
    selectedCategories,
    selectedBrands,
    minRating,
    sortMode,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const unreadAlerts =
    messages.filter((m) => m.unread).length + ownerOrderMessages.filter((m) => !m.read).length;

  const adminResetRules = validateStrongPassword(newAdminPass);
  const adminResetValid =
    adminResetRules.minLength &&
    adminResetRules.hasUpper &&
    adminResetRules.hasLower &&
    adminResetRules.hasDigit &&
    adminResetRules.hasSpecial;

  // HIDDEN ADMIN GATE (/#cyprian)
  if (!adminAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#061233] p-4 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0a1d4e] p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white px-2.5 py-1.5 shadow">
                <img
                  src={MEGA_STORE_LOGO}
                  alt="Mega Store"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-white">Mega Store</h1>
                <p className="text-[11px] text-[#ff9d52]">Owner Console · Secure Access</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSwitchToStorefront}
              className="rounded-lg border border-white/15 bg-[#061233] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Back to Store
            </button>
          </div>

          {gateError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {gateError}
            </div>
          )}
          {gateSuccess && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
              {gateSuccess}
            </div>
          )}

          {gateMode === 'login' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setGateError(null);
                setGateLoading(true);
                try {
                  const res = await apiRequest<{ ok: boolean; adminToken: string }>('/api/admin/login', {
                    method: 'POST',
                    body: JSON.stringify({
                      email: adminEmail.trim(),
                      password: adminPassword,
                    }),
                  });
                  setClientAdminToken(res.adminToken);
                  await onAdminAuthSuccess();
                } catch (err) {
                  setGateError(err instanceof Error ? err.message : 'Invalid owner credentials.');
                } finally {
                  setGateLoading(false);
                }
              }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Owner Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#061233] py-2.5 pl-9 pr-3 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-200">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setGateMode('forgot');
                      setGateError(null);
                      setGateSuccess(null);
                    }}
                    className="rounded px-2 py-0.5 text-xs font-semibold text-[#ff9d52]"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Enter owner password"
                    className="w-full rounded-xl border border-white/15 bg-[#061233] py-2.5 pl-9 pr-3 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={gateLoading}
                className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(255,107,0,0.35)] disabled:opacity-60"
              >
                {gateLoading ? 'Verifying Session...' : 'Unlock Admin Panel'}
              </button>

              <div className="rounded-xl border border-white/10 bg-[#061233] p-3 text-[11px] text-slate-300">
                Owner Email: <span className="font-mono-num text-[#ff9d52]">owner@megastore.com</span> ·
                Sign in with your configured owner password or use Forgot password.
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {!resetRequested ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setGateError(null);
                    setGateLoading(true);
                    try {
                      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
                        method: 'POST',
                        body: JSON.stringify({ email: adminEmail.trim() }),
                      });
                      setResetRequested(true);
                      setGateSuccess(res.message);
                    } catch (err) {
                      setGateError(err instanceof Error ? err.message : 'Unable to send recovery email.');
                    } finally {
                      setGateLoading(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <label className="text-xs text-slate-200">Owner Email</label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={gateLoading}
                    className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {gateLoading ? 'Dispatching Email...' : 'Send Email Reset Link & Code'}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setGateError(null);
                    if (!adminResetValid) {
                      setGateError(
                        'New password must be 8+ chars with uppercase, lowercase, digit, and special character.'
                      );
                      return;
                    }
                    setGateLoading(true);
                    try {
                      await apiRequest('/api/auth/reset-password', {
                        method: 'POST',
                        body: JSON.stringify({
                          email: adminEmail.trim(),
                          code: enteredResetCode.trim(),
                          newPassword: newAdminPass,
                        }),
                      });
                      setGateSuccess('Owner password updated. Sign in below.');
                      setGateMode('login');
                      setResetRequested(false);
                      setEnteredResetCode('');
                      setNewAdminPass('');
                    } catch (err) {
                      setGateError(err instanceof Error ? err.message : 'Invalid or expired reset code.');
                    } finally {
                      setGateLoading(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <label className="text-xs text-slate-200">Email Reset Code</label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={enteredResetCode}
                        onChange={(e) => setEnteredResetCode(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#061233] py-2 pl-9 pr-3 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-200">New Owner Password (8+ Strong)</label>
                    <input
                      type="password"
                      required
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder="Upper, Lower, Digit & Special char"
                      className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={gateLoading}
                    className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white disabled:opacity-60"
                  >
                    Save New Password
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => setGateMode('login')}
                className="w-full rounded-lg border border-white/10 py-2 text-center text-xs font-semibold text-slate-300"
              >
                Back to Owner Login
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const toggleCategory = (cat: string) => {
    setCurrentPage(1);
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleBrand = (brand: string) => {
    setCurrentPage(1);
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const clearAllFilters = () => {
    setMultiRange('all');
    setMaxPriceSlider(2000000);
    setSelectedCategories([]);
    setSelectedBrands([]);
    setMinRating(0);
    setSearchQuery('');
    setCurrentPage(1);
  };

  const openAddProductModal = () => {
    setIsNewProduct(true);
    setEditingProduct({
      id: `prod-${Date.now()}`,
      name: '',
      brand: 'Mega Store',
      category: 'Electronics',
      price: 15000,
      rating: 4.8,
      reviewCount: 1,
      description: '',
      stock: 20,
      featuredSection: 'both',
      isFlashSale: false,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 8,
      platformSharePct: settings.platformCommissionPct,
      artworkType: 'image',
      imageUrl: REAL_PHOTO_PRESETS[0].url,
      createdAt: new Date().toISOString(),
    });
    setFormState({
      name: '',
      brand: 'Mega Store',
      category: categories[0]?.name || 'Electronics',
      subcategory: '',
      sku: `MS-${Math.floor(1000 + Math.random() * 9000)}`,
      price: '15000',
      originalPrice: '',
      stock: '25',
      availability: 'in_stock',
      shippingInfo: 'Delivery Before Pay across Kogi State (24-48h)',
      affiliateCommissionPct: '8',
      isFlashSale: false,
      isSponsored: false,
      description: '',
      imageUrl: REAL_PHOTO_PRESETS[0].url,
      imageDataUrl: '',
      extraImagesText: '',
      videoUrl: '',
      colorsText: '',
      sizesText: '',
      tagsText: '',
      specsText: '',
    });
  };

  const openEditProductModal = (product: Product) => {
    setIsNewProduct(false);
    setEditingProduct(product);
    setFormState({
      name: product.name,
      brand: product.brand,
      category: product.category,
      subcategory: product.subcategory || '',
      sku: product.sku || '',
      price: String(product.price),
      originalPrice: product.originalPrice ? String(product.originalPrice) : '',
      stock: String(product.stock),
      availability: product.availability || 'in_stock',
      shippingInfo: product.shippingInfo || 'Delivery Before Pay across Kogi State (24-48h)',
      affiliateCommissionPct: String(product.affiliateCommissionPct),
      isFlashSale: Boolean(product.isFlashSale),
      isSponsored: Boolean(product.isSponsored),
      description: product.description,
      imageUrl: product.imageUrl || REAL_PHOTO_PRESETS[0].url,
      imageDataUrl: '',
      extraImagesText: (product.images || []).join(', '),
      videoUrl: product.videoUrl || '',
      colorsText: (product.colors || []).join(', '),
      sizesText: (product.sizes || []).join(', '),
      tagsText: (product.tags || []).join(', '),
      specsText: (product.specs || []).map((s) => `${s.label}: ${s.value}`).join('\n'),
    });
  };

  const handlePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Please upload a PNG, JPG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormState((s) => ({ ...s, imageDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !formState.name.trim()) return;
    setSavingProduct(true);
    try {
      const priceNum = Math.max(1, Number(formState.price) || 1000);
      const origNum = formState.originalPrice ? Number(formState.originalPrice) : undefined;
      const stockNum = Math.max(0, Number(formState.stock) || 0);
      const commNum = Math.min(35, Math.max(1, Number(formState.affiliateCommissionPct) || 8));
      const extraImages = formState.extraImagesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const colors = formState.colorsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const sizes = formState.sizesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const tags = formState.tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const specs = formState.specsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [label, ...rest] = line.split(':');
          return { label: label.trim(), value: rest.join(':').trim() || 'Yes' };
        });

      await onSaveProduct(
        {
          name: formState.name.trim(),
          brand: formState.brand.trim() || 'Mega Store',
          category: formState.category.trim() || 'Electronics',
          subcategory: formState.subcategory.trim() || undefined,
          sku: formState.sku.trim() || undefined,
          price: priceNum,
          originalPrice: origNum && origNum > priceNum ? origNum : undefined,
          stock: stockNum,
          availability: formState.availability,
          shippingInfo: formState.shippingInfo.trim(),
          affiliateCommissionPct: commNum,
          isFlashSale: formState.isFlashSale,
          isSponsored: formState.isSponsored,
          description:
            formState.description.trim() || 'Available across Kogi State with Delivery Before Pay.',
          imageUrl: formState.imageUrl,
          imageDataUrl: formState.imageDataUrl || undefined,
          images: extraImages,
          videoUrl: formState.videoUrl.trim() || undefined,
          colors,
          sizes,
          tags,
          specs,
        },
        isNewProduct,
        editingProduct.id
      );
      setEditingProduct(null);
      await fetchOverview();
    } finally {
      setSavingProduct(false);
    }
  };

  const handleAdminAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    try {
      await fn();
      onToast(successMsg);
      await Promise.all([fetchOverview(), onRefreshBootstrap()]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Admin action failed.');
    }
  };

  const pendingVendors = accounts.filter(
    (a) => (a.role === 'seller' || a.role === 'both') && a.sellerStatus === 'pending'
  );
  const pendingWithdrawals = (overview?.withdrawals || []).filter((w) => w.status === 'pending');
  const pendingAds = (overview?.ads || []).filter((a) => a.status === 'pending');
  const openDisputes = (overview?.disputes || []).filter((d) => d.status === 'open');

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#061233] text-slate-200 border-r border-white/10">
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
        <button
          type="button"
          data-no-white-hover="true"
          onClick={() => setActiveSection('analytics')}
          className="flex items-center gap-2.5 text-left rounded-xl bg-white px-3 py-1.5 shadow-md"
        >
          <img
            src={MEGA_STORE_LOGO}
            alt="Mega Store"
            className="h-7 w-auto object-contain"
          />
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-300"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setDashboardExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-200"
          >
            <span className="flex items-center gap-3">
              <Home className="h-4 w-4 text-[#ff6b00]" />
              <span>Dashboard</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                dashboardExpanded ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          {dashboardExpanded && (
            <div className="space-y-1 pl-2">
              <button
                type="button"
                onClick={() => {
                  setActiveSection('analytics');
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeSection === 'analytics'
                    ? 'bg-[#ff6b00] text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <Circle className="h-2 w-2" />
                <span>Live Analytics</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('ecommerce');
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeSection === 'ecommerce'
                    ? 'bg-[#ff6b00] text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <Circle className="h-2 w-2" />
                <span>Catalog ({products.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('categories');
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeSection === 'categories'
                    ? 'bg-[#ff6b00] text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <FolderTree className="h-3.5 w-3.5" />
                <span>Categories ({categories.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('inventory');
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeSection === 'inventory'
                    ? 'bg-[#ff6b00] text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Package className="h-3.5 w-3.5" />
                  <span>Inventory Alerts</span>
                </span>
                {products.filter((p) => p.stock <= 5).length > 0 && (
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                    {products.filter((p) => p.stock <= 5).length}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Orders, Payments &amp; Logistics
          </div>
          {[
            { id: 'orders', label: 'Orders & Kogi POD', icon: ShoppingBag, badge: orders.length },
            {
              id: 'payments',
              label: 'Bank Payment Verify',
              icon: CreditCard,
              badge:
                orders.filter(
                  (o) =>
                    !o.paymentVerified &&
                    (o.paymentMethod === 'Bank Transfer (Admin Verification)' ||
                      o.paymentStatus === 'pending_verification')
                ).length || undefined,
            },
            {
              id: 'delivery',
              label: 'Tracking & Couriers',
              icon: Truck,
              badge: suborders.length || undefined,
            },
            {
              id: 'revenue',
              label: 'Revenue Reports & CSV',
              icon: BarChart3,
            },
            {
              id: 'financials',
              label: 'Payouts & Ledger',
              icon: DollarSign,
              badge: pendingWithdrawals.length || undefined,
            },
            {
              id: 'disputes',
              label: 'Disputes & Refunds',
              icon: Scale,
              badge: openDisputes.length || undefined,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id as AdminSection);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#ff6b00] font-semibold text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white text-[#0a1d4e]' : 'bg-[#ff6b00]/20 text-[#ff9d52]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Growth &amp; Storefront CMS
          </div>
          {[
            {
              id: 'homepage',
              label: 'Homepage Sections',
              icon: LayoutTemplate,
            },
            {
              id: 'promotions',
              label: 'Flash Sales & Promos',
              icon: Tag,
              badge: promotions.length || undefined,
            },
            {
              id: 'announcements',
              label: 'Banners & Popups',
              icon: Megaphone,
            },
            {
              id: 'marketing',
              label: 'Ad Banners & Pixels',
              icon: TrendingUp,
            },
            {
              id: 'ads',
              label: 'Seller Sponsored Ads',
              icon: Flame,
              badge: pendingAds.length || undefined,
            },
            {
              id: 'vendors',
              label: 'Seller KYC Verification',
              icon: Store,
              badge: pendingVendors.length || undefined,
            },
            { id: 'affiliates', label: 'Customers & Affiliates', icon: Users, badge: accounts.length },
            { id: 'reviews', label: 'Customer Reviews', icon: Star },
            { id: 'support', label: 'Support & Newsletter', icon: MessageSquare },
            { id: 'vip', label: 'Fees, Bank & VIP Rules', icon: Crown },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id as AdminSection);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#ff6b00] font-semibold text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white text-[#0a1d4e]' : 'bg-[#ff6b00]/20 text-[#ff9d52]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Inbox &amp; Security
          </div>
          {[
            {
              id: 'email',
              label: 'Owner Order Inbox',
              icon: Mail,
              badge: ownerOrderMessages.filter((m) => !m.read).length || undefined,
            },
            {
              id: 'email-logs',
              label: 'Emails & Campaigns',
              icon: Send,
              badge: (overview?.emailLogs || []).filter((e) => e.status !== 'sent').length || undefined,
            },
            {
              id: 'policies',
              label: 'Customer Policies',
              icon: FileCheck2,
              badge: policiesData?.stats.pendingCurrentCount || undefined,
            },
            { id: 'security', label: 'Audit & Security Feed', icon: ShieldAlert },
            { id: 'staff', label: 'Admin Accounts & Roles', icon: ShieldCheck },
            { id: 'chat', label: 'Dispatch Chat', icon: MessageSquare },
            { id: 'todo', label: 'Owner Todo', icon: CheckSquare },
            { id: 'calendar', label: 'Campaign Schedule', icon: CalendarIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id as AdminSection);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#ff6b00] font-semibold text-white shadow-[0_4px_14px_rgba(255,107,0,0.4)]'
                    : 'text-slate-300'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white text-[#0a1d4e]' : 'bg-[#ff6b00]/20 text-[#ff9d52]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              openAddProductModal();
              setMobileSidebarOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg border border-[#ff6b00]/40 bg-[#ff6b00]/15 px-3 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4 text-[#ff6b00]" />
            <span>Add Store Product</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToStorefront}
            className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs font-semibold text-white"
          >
            <span className="flex items-center gap-2">
              <ExternalLink className="h-3.5 w-3.5 text-[#ff6b00]" />
              <span>Exit to Mega Store</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onAdminLogout();
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#ff6b00]" />
            <span>Lock Owner Panel</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#061233] text-slate-100">
      <aside className="hidden lg:block w-[255px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#040c24]/70 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-[265px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col px-4 py-4 sm:px-6 space-y-5">
        {/* Top Floating Bar */}
        <header className="relative flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0a1d4e] px-4 py-2.5 shadow-lg">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-md p-1.5 text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-slate-200">
              <button
                type="button"
                onClick={fetchOverview}
                title="Refresh live SQLite data"
                className="rounded-md p-1.5 text-[#ff9d52]"
              >
                <RefreshCw className={`h-4 w-4 ${loadingOverview ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('vendors')}
                title="Seller KYC"
                className="rounded-md p-1.5"
              >
                <Store className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('financials')}
                title="Payouts & Refunds"
                className="rounded-md p-1.5"
              >
                <DollarSign className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('email-logs')}
                title="Email Logs"
                className="rounded-md p-1.5"
              >
                <Send className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('vip')}
                title="Platform Settings"
                className="rounded-md p-1.5"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setShowAlerts((prev) => !prev)}
              aria-label="Notifications"
              className="relative rounded-md p-1.5 text-slate-200"
            >
              <Bell className="h-4 w-4" />
              {unreadAlerts > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff6b00] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadAlerts}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onSwitchToStorefront}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff6b00] px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Main Store</span>
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-white/15">
              <div className="hidden sm:block text-right leading-tight">
                <div className="text-xs font-semibold text-white">Cyprian</div>
                <div className="text-[11px] text-[#ff9d52]">Store Owner</div>
              </div>
              <UserAvatar
                avatarUrl={accounts.find((u) => u.id === 'owner')?.avatarUrl}
                name="Cyprian"
                size="sm"
                useAdminToken={true}
              />
            </div>
          </div>

          {showAlerts && (
            <div className="absolute right-4 top-14 z-40 w-80 rounded-xl border border-white/15 bg-[#08173e] p-3 shadow-2xl space-y-2">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-semibold text-white">Order &amp; Store Alerts</span>
                <button
                  type="button"
                  onClick={() => setShowAlerts(false)}
                  className="rounded p-1 text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {ownerOrderMessages.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onMarkOrderMessageRead(m.id);
                    setActiveSection('email');
                    setShowAlerts(false);
                  }}
                  className="w-full rounded-lg p-2 text-left transition"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#ff9d52]">Order #{m.orderId}</span>
                    <span className="text-[10px] text-emerald-400">+{formatNaira(m.platformShare)} share</span>
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">{m.summary}</div>
                </button>
              ))}
            </div>
          )}
        </header>

        {/* Configuration Notice Bar when optional keys are absent */}
        {(!configStatus.resendConfigured || !configStatus.paystackConfigured) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ff6b00]/40 bg-[#ff6b00]/10 px-4 py-2.5 text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#ff9d52] shrink-0" />
              <span>
                External Secrets Status:
                {!configStatus.resendConfigured && ' [RESEND_API_KEY + EMAIL_FROM needed for automated email]'}
                {!configStatus.paystackConfigured && ' [PAYSTACK_SECRET_KEY needed for card checkout]'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('email-logs')}
              className="rounded-lg bg-[#0a1d4e] px-3 py-1 font-semibold text-white border border-white/15"
            >
              Inspect Email Logs
            </button>
          </div>
        )}

        {/* Breadcrumb Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <h1 className="font-display text-xl font-bold text-white capitalize">
              {activeSection === 'ecommerce'
                ? 'Mega Store Catalog'
                : activeSection === 'email-logs'
                  ? 'Transactional Email Logs'
                  : activeSection}
            </h1>
            <span className="text-slate-500">|</span>
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Home className="h-3.5 w-3.5 text-[#ff6b00]" />
              <span>&raquo;</span>
              <span className="text-[#ff9d52] font-semibold">Mega Store</span>
              <span>&raquo;</span>
              <span className="text-white capitalize">{activeSection}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddProductModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_18px_rgba(255,107,0,0.35)]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        </div>

        {/* SECTION: ANALYTICS (100% REAL SQLITE METRICS & CHARTS) */}
        {activeSection === 'analytics' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Total Store Revenue',
                  value: formatNaira(overview?.metrics.totalRevenue || 0),
                  sub: `${overview?.metrics.totalOrders || 0} total orders · +${formatNaira(overview?.metrics.totalPlatformShare || 0)} share`,
                  icon: TrendingUp,
                },
                {
                  label: 'Orders Status Breakdown',
                  value: `${orders.filter((o) => o.status === 'Pending Confirmation').length} Pending`,
                  sub: `${overview?.metrics.deliveredCount || 0} completed · ${orders.filter((o) => o.status === 'Cancelled').length} cancelled`,
                  icon: ShoppingBag,
                },
                {
                  label: 'Registered Customers & Sellers',
                  value: `${accounts.length} Users`,
                  sub: `${overview?.metrics.activeVendors || 0} active vendors · ${formatNaira(overview?.metrics.affiliateFeesCollected || 0)} affiliate fees`,
                  icon: Users,
                },
                {
                  label: 'Catalog & Low-Stock Monitor',
                  value: `${products.length} Products`,
                  sub: `${products.filter((p) => p.stock <= 5).length} low stock (≤5) · ${products.filter((p) => p.isFlashSale).length} in Flash Sales`,
                  icon: Package,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>{kpi.label}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff6b00]/20 text-[#ff9d52]">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="font-mono-num text-2xl font-bold text-white">{kpi.value}</div>
                    <div className="text-xs text-emerald-400">{kpi.sub}</div>
                  </div>
                );
              })}
            </div>

            {/* Category Revenue & Best-Selling Products Charts */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-white">
                    Category Catalog &amp; Revenue Distribution
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('revenue')}
                    className="text-xs font-bold text-[#ff9d52] hover:underline"
                  >
                    Full Financial Ledger →
                  </button>
                </div>
                <div className="space-y-2.5 text-xs">
                  {categoryCounts.slice(0, 6).map(([cat, count]) => {
                    const pct = Math.min(100, Math.round((count / Math.max(1, products.length)) * 100));
                    return (
                      <div key={cat} className="space-y-1">
                        <div className="flex justify-between text-slate-200">
                          <span className="font-semibold">{cat}</span>
                          <span className="font-mono-num text-[#ff9d52]">{count} items ({pct}%)</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#061233] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#ff6b00] to-[#ff9d52]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Best-Selling &amp; Top Rated Products
                </h2>
                <div className="space-y-2 text-xs">
                  {[...products]
                    .sort((a, b) => (b.salesCount || b.reviewCount) - (a.salesCount || a.reviewCount))
                    .slice(0, 5)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#061233] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{p.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {p.category} · {p.reviewCount} reviews · {p.stock} left
                          </div>
                        </div>
                        <span className="font-mono-num font-bold text-[#ff9d52] shrink-0">
                          {formatNaira(p.price)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Recent Orders &amp; Transactions
                </h2>
                <div className="space-y-2.5">
                  {orders.slice(0, 6).map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] px-4 py-3 text-xs"
                    >
                      <div>
                        <span className="font-mono-num font-bold text-[#ff9d52]">#{o.id}</span> ·{' '}
                        <span className="text-white font-medium">{o.customerName}</span> ({o.kogiZone})
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-slate-200">{formatNaira(o.total)}</span>
                        <span className="text-emerald-400 font-semibold">
                          +{formatNaira(o.platformShareTotal)}
                        </span>
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px]">
                          {o.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Action Queues Requiring Owner Review
                </h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveSection('payments')}
                    className="rounded-xl border border-white/10 bg-[#061233] p-4 text-left"
                  >
                    <div className="text-slate-300">Bank Transfer Proofs</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-[#ff9d52]">
                      {orders.filter((o) => !o.paymentVerified && (o.paymentMethod === 'Bank Transfer (Admin Verification)' || o.paymentStatus === 'pending_verification')).length} Pending
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('vendors')}
                    className="rounded-xl border border-white/10 bg-[#061233] p-4 text-left"
                  >
                    <div className="text-slate-300">Seller KYC Applications</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-[#ff9d52]">
                      {pendingVendors.length} Pending
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('financials')}
                    className="rounded-xl border border-white/10 bg-[#061233] p-4 text-left"
                  >
                    <div className="text-slate-300">Withdrawal Requests</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-[#ff9d52]">
                      {pendingWithdrawals.length} Pending
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('disputes')}
                    className="rounded-xl border border-white/10 bg-[#061233] p-4 text-left"
                  >
                    <div className="text-slate-300">Customer Disputes</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-[#ff9d52]">
                      {openDisputes.length} Open
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION: ECOMMERCE CATALOG */}
        {activeSection === 'ecommerce' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <aside className="lg:col-span-3 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow-md space-y-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#ff9d52]">
                Filters
              </div>

              <div className="space-y-2.5 border-b border-white/10 pb-5">
                <h2 className="text-sm font-semibold text-white">Price Brackets</h2>
                <div className="space-y-2 text-xs text-slate-200">
                  {[
                    { id: 'under5k', label: 'Under ₦5,000' },
                    { id: '5kto25k', label: '₦5,000 – ₦25,000' },
                    { id: '25kto100k', label: '₦25,000 – ₦100,000' },
                    { id: 'over100k', label: '₦100,000+' },
                    { id: 'all', label: 'All Prices' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex cursor-pointer items-center gap-2.5 hover:text-white"
                    >
                      <input
                        type="radio"
                        name="multiRange"
                        checked={multiRange === opt.id}
                        onChange={() => {
                          setMultiRange(opt.id as MultiRange);
                          setCurrentPage(1);
                        }}
                        className="h-3.5 w-3.5 accent-[#ff6b00]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-b border-white/10 pb-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Price Ceiling</h2>
                  <span className="font-mono-num text-xs font-semibold text-[#ff9d52]">
                    ₦0 – {formatNaira(maxPriceSlider)}
                  </span>
                </div>
                <input
                  type="range"
                  min={5000}
                  max={2000000}
                  step={5000}
                  value={maxPriceSlider}
                  onChange={(e) => {
                    setMaxPriceSlider(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="mega-range w-full accent-[#ff6b00] bg-[#061233] rounded-full h-1"
                />
              </div>

              <div className="space-y-2.5 border-b border-white/10 pb-5">
                <h2 className="text-sm font-semibold text-white">Category</h2>
                <div className="space-y-2 text-xs text-slate-200 max-h-56 overflow-y-auto pr-1">
                  {categoryCounts.map(([cat, count]) => (
                    <label
                      key={cat}
                      className="flex cursor-pointer items-center justify-between gap-2 hover:text-white"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <input
                          type="checkbox"
                          checked={selectedCategories.includes(cat)}
                          onChange={() => toggleCategory(cat)}
                          className="h-3.5 w-3.5 rounded accent-[#ff6b00]"
                        />
                        <span className="truncate">{cat}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400">{count}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-b border-white/10 pb-5">
                <h2 className="text-sm font-semibold text-white">Brand</h2>
                <div className="space-y-2 text-xs text-slate-200 max-h-56 overflow-y-auto pr-1">
                  {brandCounts.map(([brand, count]) => (
                    <label
                      key={brand}
                      className="flex cursor-pointer items-center justify-between gap-2 hover:text-white"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <input
                          type="checkbox"
                          checked={selectedBrands.includes(brand)}
                          onChange={() => toggleBrand(brand)}
                          className="h-3.5 w-3.5 rounded accent-[#ff6b00]"
                        />
                        <span className="truncate">{brand}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400">{count}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-white">Rating</h2>
                <div className="space-y-2">
                  {[4, 3, 2, 1].map((stars) => {
                    const active = minRating === stars;
                    const count = products.filter((p) => p.rating >= stars).length;
                    return (
                      <button
                        key={stars}
                        type="button"
                        onClick={() => {
                          setMinRating(active ? 0 : stars);
                          setCurrentPage(1);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-xs transition ${
                          active ? 'bg-[#ff6b00] text-white font-semibold' : 'text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                className={`h-3.5 w-3.5 ${
                                  idx < stars ? 'fill-current' : 'text-slate-600'
                                }`}
                              />
                            ))}
                          </span>
                          <span>&amp; Up</span>
                        </span>
                        <span className="font-mono-num text-[11px]">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={clearAllFilters}
                className="w-full rounded-lg bg-[#ff6b00] py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_6px_16px_rgba(255,107,0,0.35)]"
              >
                Clear All Filters
              </button>
            </aside>

            <div className="lg:col-span-9 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-medium text-slate-200 tabular-nums">
                  {filteredProducts.length} results found
                </div>

                <div className="flex items-center gap-2.5">
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort products"
                    className="rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 text-xs text-white focus:border-[#ff6b00] focus:outline-none"
                  >
                    <option value="featured">Featured</option>
                    <option value="price-asc">Lowest Price</option>
                    <option value="price-desc">Highest Price</option>
                    <option value="rating">Top Rated</option>
                  </select>

                  <div className="flex items-center rounded-lg border border-white/10 bg-[#0a1d4e] p-1">
                    <button
                      type="button"
                      onClick={() => setViewLayout('grid')}
                      aria-label="Grid view"
                      className={`rounded p-1.5 transition ${
                        viewLayout === 'grid'
                          ? 'bg-[#ff6b00] text-white'
                          : 'text-slate-300'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewLayout('list')}
                      aria-label="List view"
                      className={`rounded p-1.5 transition ${
                        viewLayout === 'list'
                          ? 'bg-[#ff6b00] text-white'
                          : 'text-slate-300'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search catalog by product, seller, or category..."
                  className="w-full rounded-xl border border-white/15 bg-[#0a1d4e] py-2.5 pl-4 pr-10 text-sm text-white placeholder:text-slate-400 shadow focus:border-[#ff6b00] focus:outline-none"
                />
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              {paginatedProducts.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-12 text-center space-y-3">
                  <p className="text-base font-semibold text-white">No catalog items found</p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-lg bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : viewLayout === 'grid' ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {paginatedProducts.map((product) => {
                    const wishlisted = wishlistIds.includes(product.id);
                    return (
                      <article
                        key={product.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#0a1d4e] shadow-md transition hover:-translate-y-0.5 hover:border-[#ff6b00]/50"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden">
                          <ProductArtwork
                            artworkType={product.artworkType}
                            imageUrl={product.imageUrl}
                            alt={product.name}
                            className="h-full w-full"
                            theme="indigo"
                          />
                          {product.isFlashSale && (
                            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white">
                              <Flame className="h-3 w-3" /> Flash
                            </span>
                          )}
                          {product.isSponsored && (
                            <span className="absolute left-2.5 bottom-2.5 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              Sponsored
                            </span>
                          )}
                          <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(product)}
                              title="Edit product"
                              className="flex h-7 w-7 items-center justify-center rounded-md bg-[#061233]/90 text-white border border-white/15"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(product.id)}
                              title="Delete product"
                              className="flex h-7 w-7 items-center justify-center rounded-md bg-[#061233]/90 text-rose-300 border border-white/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 rounded bg-[#ff6b00] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                                {product.rating.toFixed(1)}
                                <Star className="h-3 w-3 fill-current" />
                              </span>
                              <span className="font-mono-num text-base font-bold text-white">
                                {formatNaira(product.price)}
                              </span>
                            </div>

                            <h3 className="text-sm font-semibold text-white line-clamp-1">
                              {product.name}
                            </h3>
                            <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                              {product.description}
                            </p>
                          </div>

                          <div className="text-[11px] text-slate-400 tabular-nums truncate">
                            {product.sellerName} · {product.stock} in stock
                          </div>
                        </div>

                        <div className="grid grid-cols-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() => onToggleWishlist(product.id)}
                            className={`flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                              wishlisted
                                ? 'bg-[#0f2766] text-[#ff9d52]'
                                : 'bg-[#08173e] text-slate-200'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${wishlisted ? 'fill-current' : ''}`} />
                            <span>Wishlist</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToCart(product.id, 1)}
                            className="flex items-center justify-center gap-1.5 bg-[#ff6b00] py-2.5 text-[11px] font-bold uppercase tracking-wider text-white transition"
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            <span>Add to Cart</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {paginatedProducts.map((product) => (
                    <article
                      key={product.id}
                      className="flex flex-col sm:flex-row overflow-hidden rounded-xl border border-white/10 bg-[#0a1d4e] shadow-md"
                    >
                      <div className="sm:w-52 shrink-0 aspect-[4/3] sm:aspect-auto">
                        <ProductArtwork
                          artworkType={product.artworkType}
                          imageUrl={product.imageUrl}
                          alt={product.name}
                          className="h-full w-full min-h-[150px]"
                          theme="indigo"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-4 space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="text-base font-semibold text-white">{product.name}</h3>
                            <div className="text-xs text-slate-300">
                              Seller: {product.sellerName} · {product.category}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded bg-[#ff6b00] px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                            {product.rating.toFixed(1)}
                            <Star className="h-3 w-3 fill-current" />
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">{product.description}</p>
                      </div>
                      <div className="sm:w-48 shrink-0 border-t sm:border-t-0 sm:border-l border-white/10 p-4 flex flex-col justify-between gap-3">
                        <div className="text-center">
                          <div className="font-mono-num text-xl font-bold text-white">
                            {formatNaira(product.price)}
                          </div>
                          <div className="text-[11px] text-emerald-400 tabular-nums">
                            {product.stock} in stock
                          </div>
                        </div>
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(product)}
                            className="w-full rounded-lg border border-white/15 bg-[#061233] py-1.5 text-xs font-semibold text-white"
                          >
                            Edit Item
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(product.id)}
                            className="w-full rounded-lg bg-rose-500/20 border border-rose-500/30 py-1.5 text-xs font-semibold text-rose-200"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3">
                <div className="hidden sm:block w-32" />
                <div className="flex items-center gap-1 rounded-full border border-white/10 bg-[#0a1d4e] px-2 py-1.5 shadow">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const page = idx + 1;
                    return (
                      <button
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums transition ${
                          safePage === page
                            ? 'bg-[#ff6b00] text-white shadow'
                            : 'text-slate-200'
                        }`}
                      >
                        {page}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="text-xs text-slate-300">Mega Store Admin</div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION: KOGI ORDERS & REFUNDS */}
        {activeSection === 'orders' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Marketplace Orders (Kogi Delivery-Before-Pay &amp; Paystack)
              </h2>
              <span className="text-xs text-slate-300 tabular-nums">{orders.length} orders</span>
            </div>
            <table className="w-full text-left text-xs min-w-[900px]">
              <thead className="border-b border-white/15 text-slate-300 uppercase">
                <tr>
                  <th className="py-3 pr-4">Order ID</th>
                  <th className="py-3 pr-4">Buyer &amp; Kogi Zone</th>
                  <th className="py-3 pr-4">Payment</th>
                  <th className="py-3 pr-4 text-right">Total</th>
                  <th className="py-3 pr-4 text-right">Owner Share</th>
                  <th className="py-3 pr-4">Delivery OTP</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pl-4">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-white/[0.03]">
                    <td className="py-3.5 pr-4">
                      <div className="font-mono-num font-semibold text-[#ff9d52]">#{order.id}</div>
                      {order.trackingCode && (
                        <div className="font-mono-num text-[10px] text-emerald-400">
                          {order.trackingCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="font-medium text-white">{order.customerName}</div>
                      <div className="text-[11px] text-slate-300">
                        {order.customerPhone} · {order.kogiZone}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-200">
                      <div>{order.paymentMethod}</div>
                      <div
                        className={`text-[10px] font-bold uppercase ${
                          order.paymentVerified
                            ? 'text-emerald-400'
                            : order.paymentStatus === 'pending_verification'
                              ? 'text-amber-300'
                              : 'text-slate-300'
                        }`}
                      >
                        {order.paymentVerified ? 'Verified Paid' : order.paymentStatus || 'pending'}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono-num font-semibold text-white">
                      {formatNaira(order.total)}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono-num font-semibold text-emerald-400">
                      +{formatNaira(order.platformShareTotal)}
                    </td>
                    <td className="py-3.5 pr-4 font-mono-num text-[#ff9d52]">
                      {order.deliveryOtp || '—'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <select
                        value={order.status}
                        onChange={async (e) => {
                          await onUpdateOrderStatus(order.id, e.target.value as OrderStatus);
                          await fetchOverview();
                        }}
                        className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1 text-xs text-white focus:border-[#ff6b00] focus:outline-none"
                      >
                        <option value="Pending Confirmation">Pending Confirmation</option>
                        <option value="Out for Delivery (Kogi)">Out for Delivery (Kogi)</option>
                        <option value="Delivered & Paid">Delivered &amp; Paid</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-3.5 pl-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(!order.trackingCode || order.status === 'Pending Confirmation') &&
                          order.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminAction(
                                  () =>
                                    apiRequest(`/api/admin/orders/${order.id}/confirm`, {
                                      method: 'POST',
                                      useAdminToken: true,
                                    }),
                                  `Order #${order.id} confirmed & tracking reference issued!`
                                )
                              }
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Confirm
                            </button>
                          )}
                        <OrderInvoiceButton order={order} onToast={onToast} />
                        {order.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdminAction(
                                () =>
                                  apiRequest(`/api/admin/refunds/${order.id}`, {
                                    method: 'POST',
                                    useAdminToken: true,
                                  }),
                                `Order #${order.id} cancelled / refunded.`
                              )
                            }
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200"
                          >
                            Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* SECTION: SELLER KYC VERIFICATION */}
        {activeSection === 'vendors' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Seller Registration &amp; KYC Verification Badges
              </h2>
              <span className="text-xs text-slate-300">
                Approve verified stores to display the Verified Seller Badge
              </span>
            </div>

            <div className="space-y-3">
              {accounts
                .filter((a) => a.role === 'seller' || a.role === 'both')
                .map((seller) => (
                  <div
                    key={seller.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#061233] p-4 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        avatarUrl={seller.avatarUrl}
                        name={seller.businessName || seller.fullName}
                        size="md"
                        useAdminToken={true}
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            {seller.businessName || seller.fullName}
                          </span>
                          {seller.sellerVerified && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              <BadgeCheck className="h-3 w-3" /> Verified Badge
                            </span>
                          )}
                          <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                            Plan: {seller.sellerPlan || 'free'}
                          </span>
                        </div>
                        <div className="text-slate-300">
                          {seller.fullName} · {seller.email} · {seller.phone}
                        </div>
                        <div className="text-slate-400">
                          KYC Document: <span className="text-[#ff9d52]">{seller.kycDocName || 'None uploaded yet'}</span> · Status:{' '}
                          <span className="font-semibold text-white uppercase">
                            {seller.sellerStatus || 'none'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleAdminAction(
                            () =>
                              apiRequest(`/api/admin/sellers/${seller.id}/verify`, {
                                method: 'PATCH',
                                useAdminToken: true,
                                body: JSON.stringify({ status: 'approved' }),
                              }),
                            `${seller.businessName || seller.fullName} verified!`
                          )
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                      >
                        Approve &amp; Verify
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAdminAction(
                            () =>
                              apiRequest(`/api/admin/sellers/${seller.id}/verify`, {
                                method: 'PATCH',
                                useAdminToken: true,
                                body: JSON.stringify({ status: 'rejected' }),
                              }),
                            `Updated verification status for ${seller.fullName}.`
                          )
                        }
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* SECTION: FINANCIALS (WITHDRAWALS & TRANSACTIONS) */}
        {activeSection === 'financials' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
              <h2 className="font-display text-base font-semibold text-white">
                Seller Withdrawal Requests
              </h2>
              {(overview?.withdrawals || []).length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#061233] p-6 text-center text-xs text-slate-300">
                  No seller withdrawal requests yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(overview?.withdrawals || []).map((wd) => (
                    <div
                      key={wd.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {wd.seller_name} ·{' '}
                          <span className="font-mono-num text-[#ff9d52]">
                            {formatNaira(wd.amount)}
                          </span>
                        </div>
                        <div className="text-slate-300">Bank / Payout: {wd.bank_details}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/10 px-2 py-1 uppercase text-[10px] font-bold">
                          {wd.status}
                        </span>
                        {wd.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminAction(
                                  () =>
                                    apiRequest(`/api/admin/withdrawals/${wd.id}`, {
                                      method: 'PATCH',
                                      useAdminToken: true,
                                      body: JSON.stringify({ status: 'paid' }),
                                    }),
                                  `Marked withdrawal #${wd.id} as Paid.`
                                )
                              }
                              className="rounded-lg bg-[#ff6b00] px-3 py-1.5 font-bold text-white"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminAction(
                                  () =>
                                    apiRequest(`/api/admin/withdrawals/${wd.id}`, {
                                      method: 'PATCH',
                                      useAdminToken: true,
                                      body: JSON.stringify({ status: 'rejected' }),
                                    }),
                                  `Rejected withdrawal #${wd.id}.`
                                )
                              }
                              className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 overflow-x-auto">
              <h2 className="font-display text-base font-semibold text-white">
                Platform Transactions Ledger
              </h2>
              <table className="w-full text-left text-xs min-w-[650px]">
                <thead className="border-b border-white/15 text-slate-300 uppercase">
                  <tr>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Gateway</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {(overview?.transactions || []).map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono-num text-[#ff9d52]">{t.reference}</td>
                      <td className="py-2.5 pr-3 capitalize">{t.type.replace('_', ' ')}</td>
                      <td className="py-2.5 pr-3 uppercase text-slate-300">{t.gateway}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-white">
                        {formatNaira(t.amount)}
                      </td>
                      <td className="py-2.5 pl-3 text-emerald-400 uppercase">{t.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION: SPONSORED ADS */}
        {activeSection === 'ads' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Sponsored Product Ad Campaigns
            </h2>
            {(overview?.ads || []).length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#061233] p-6 text-center text-xs text-slate-300">
                No seller ad campaigns submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {(overview?.ads || []).map((ad) => (
                  <div
                    key={ad.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-4 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {ad.seller_name} · Product ID: <span className="text-[#ff9d52]">{ad.product_id}</span>
                      </div>
                      <div className="text-slate-300">
                        Placement: {ad.placement} · Budget: {formatNaira(ad.budget)} · {ad.duration_days} days · Clicks: {ad.clicks}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-white/10 px-2 py-1 uppercase text-[10px] font-bold">
                        {ad.status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAdminAction(
                            () =>
                              apiRequest(`/api/admin/ads/${ad.id}`, {
                                method: 'PATCH',
                                useAdminToken: true,
                                body: JSON.stringify({ status: 'approved' }),
                              }),
                            'Ad campaign approved and product promoted!'
                          )
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                      >
                        Approve &amp; Boost
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAdminAction(
                            () =>
                              apiRequest(`/api/admin/ads/${ad.id}`, {
                                method: 'PATCH',
                                useAdminToken: true,
                                body: JSON.stringify({ status: 'rejected' }),
                              }),
                            'Ad campaign rejected.'
                          )
                        }
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION: DISPUTES */}
        {activeSection === 'disputes' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Customer &amp; Seller Order Disputes
            </h2>
            {(overview?.disputes || []).length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#061233] p-6 text-center text-xs text-slate-300">
                Zero active disputes.
              </div>
            ) : (
              <div className="space-y-3">
                {(overview?.disputes || []).map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-white/10 bg-[#061233] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-num font-bold text-[#ff9d52]">Order #{d.order_id}</span> ·{' '}
                        <span className="font-semibold text-white">{d.user_name}</span>
                      </div>
                      <span className="rounded bg-white/10 px-2 py-0.5 uppercase text-[10px] font-bold">
                        {d.status}
                      </span>
                    </div>
                    <p className="text-slate-200">{d.reason}</p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={disputeNotes[d.id] ?? d.resolution_note ?? ''}
                        onChange={(e) =>
                          setDisputeNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                        }
                        placeholder="Owner resolution note..."
                        className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleAdminAction(
                            () =>
                              apiRequest(`/api/admin/disputes/${d.id}`, {
                                method: 'PATCH',
                                useAdminToken: true,
                                body: JSON.stringify({
                                  status: 'resolved',
                                  resolutionNote: disputeNotes[d.id] || 'Resolved by Mega Store Owner',
                                }),
                              }),
                            'Dispute marked resolved.'
                          )
                        }
                        className="rounded-lg bg-[#ff6b00] px-4 py-1.5 font-bold text-white"
                      >
                        Resolve Dispute
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION: AFFILIATES & USERS */}
        {activeSection === 'affiliates' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 overflow-x-auto">
            <h2 className="font-display text-base font-semibold text-white">
              Registered Users, Sellers &amp; Affiliate Marketers
            </h2>
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="border-b border-white/15 text-slate-300 uppercase">
                <tr>
                  <th className="py-3 pr-4">Account</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Email Verified</th>
                  <th className="py-3 pr-4">Affiliate Code</th>
                  <th className="py-3 pr-4">Activation Fee</th>
                  <th className="py-3 pr-4 text-right">Affiliate Earned</th>
                  <th className="py-3 pl-4 text-right">Seller Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          avatarUrl={acc.avatarUrl}
                          name={acc.fullName}
                          size="sm"
                          useAdminToken={true}
                        />
                        <div>
                          <div className="font-semibold text-white">{acc.fullName}</div>
                          <div className="text-[11px] text-slate-300">
                            {acc.email} · {acc.phone}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 capitalize text-slate-200">{acc.role}</td>
                    <td className="py-3.5 pr-4">
                      {acc.emailVerified ? (
                        <span className="text-emerald-400 font-semibold">Verified</span>
                      ) : (
                        <span className="text-amber-300">Pending</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 font-mono-num text-[#ff9d52]">
                      {acc.affiliateCode || '—'}
                    </td>
                    <td className="py-3.5 pr-4">
                      {acc.affiliateFeePaid ? (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Paid ({formatNaira(settings.affiliateActivationFee)})
                        </span>
                      ) : (
                        <span className="rounded bg-[#ff6b00]/20 px-2 py-0.5 text-[11px] font-semibold text-[#ff9d52]">
                          Unpaid
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono-num text-white">
                      {formatNaira(acc.affiliateEarnings)}
                    </td>
                    <td className="py-3.5 pl-4 text-right font-mono-num text-emerald-400">
                      {formatNaira(acc.sellerEarnings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* SECTION: COMMISSION, BANK ACCOUNT & VIP PACKAGES */}
        {activeSection === 'vip' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAdminAction(
                    () =>
                      apiRequest('/api/admin/settings', {
                        method: 'PUT',
                        useAdminToken: true,
                        body: JSON.stringify({
                          platformCommissionPct: Number(commPctInput),
                          affiliateActivationFee: Number(affFeeInput),
                          heroAnnouncement: heroMsgInput,
                          bankTransferBank: bankNameInput.trim(),
                          bankTransferAccountName: bankAccNameInput.trim(),
                          bankTransferAccountNumber: bankAccNumInput.trim(),
                        }),
                      }),
                    'Platform commission, bank details & announcement saved.'
                  );
                }}
                className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 text-xs"
              >
                <h2 className="font-display text-base font-semibold text-white">
                  Platform Commission, Bank Transfer &amp; Storefront Settings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-300">Platform Commission Percentage (%)</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={commPctInput}
                      onChange={(e) => setCommPctInput(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-300">Affiliate Activation Fee (₦)</label>
                    <input
                      type="number"
                      min={0}
                      value={affFeeInput}
                      onChange={(e) => setAffFeeInput(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-slate-300">Hero Banner Announcement</label>
                  <input
                    type="text"
                    value={heroMsgInput}
                    onChange={(e) => setHeroMsgInput(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-white/10 pt-3">
                  <div className="space-y-1">
                    <label className="text-slate-300">Bank Name</label>
                    <input
                      type="text"
                      value={bankNameInput}
                      onChange={(e) => setBankNameInput(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-300">Account Name</label>
                    <input
                      type="text"
                      value={bankAccNameInput}
                      onChange={(e) => setBankAccNameInput(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-300">Account Number</label>
                    <input
                      type="text"
                      value={bankAccNumInput}
                      onChange={(e) => setBankAccNumInput(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 font-mono-num text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff6b00] px-5 py-2.5 font-bold text-white"
                >
                  Save Platform Settings
                </button>
              </form>

              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 text-xs">
                <h2 className="font-display text-base font-semibold text-white">
                  VIP Membership Packages ({vipPackages.length})
                </h2>
                <div className="space-y-2">
                  {vipPackages.map((vp) => (
                    <div
                      key={vp.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#061233] px-3 py-2"
                    >
                      <div>
                        <div className="font-semibold text-white">{vp.name}</div>
                        <div className="text-[11px] text-slate-300">{vp.benefits.join(' · ')}</div>
                      </div>
                      <span className="font-mono-num font-bold text-[#ff9d52]">
                        {formatNaira(vp.price)} / {vp.durationDays}d
                      </span>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAdminAction(
                      () =>
                        apiRequest('/api/admin/vip-packages', {
                          method: 'POST',
                          useAdminToken: true,
                          body: JSON.stringify({
                            name: vipName,
                            price: Number(vipPrice),
                            durationDays: Number(vipDays),
                            benefits: vipBenefits.split(',').map((s) => s.trim()).filter(Boolean),
                          }),
                        }),
                      'VIP Package created!'
                    );
                  }}
                  className="space-y-2 border-t border-white/10 pt-3"
                >
                  <div className="font-semibold text-white">Add Custom VIP Package</div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={vipName}
                      onChange={(e) => setVipName(e.target.value)}
                      placeholder="Package name"
                      className="col-span-2 rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="number"
                      step="1"
                      value={vipPrice}
                      onChange={(e) => setVipPrice(e.target.value)}
                      placeholder="Price (₦)"
                      className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      value={vipDays}
                      onChange={(e) => setVipDays(e.target.value)}
                      placeholder="Days"
                      className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="text"
                      value={vipBenefits}
                      onChange={(e) => setVipBenefits(e.target.value)}
                      placeholder="Comma-separated benefits"
                      className="col-span-2 rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <button type="submit" className="rounded-lg bg-[#ff6b00] px-4 py-2 font-bold text-white">
                    Add VIP Tier
                  </button>
                </form>
              </div>
            </div>
            <AdminRevenueChargesView
              onRefreshBootstrap={onRefreshBootstrap}
              onToast={onToast}
            />
          </div>
        )}

        {/* SECTION: EMAIL DELIVERY LOGS & CAMPAIGNS */}
        {activeSection === 'email-logs' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  Transactional Email Dispatch Logs
                </h2>
                <span className="text-xs text-slate-300">
                  Provider: {configStatus.resendConfigured ? 'Resend Configured' : 'RESEND_API_KEY not configured'}
                </span>
              </div>
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="border-b border-white/15 text-slate-300 uppercase">
                  <tr>
                    <th className="py-2 pr-3">Recipient</th>
                    <th className="py-2 pr-3">Subject</th>
                    <th className="py-2 pr-3">Template</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pl-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {(overview?.emailLogs || []).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 text-white">{log.recipient || log.recipient_email || '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-200">{log.subject}</td>
                      <td className="py-2.5 pr-3 text-slate-400">{log.template}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            log.status === 'sent'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {log.status}
                        </span>
                        {log.error_message && (
                          <div className="text-[10px] text-rose-300 mt-0.5 max-w-xs truncate">
                            {log.error_message}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pl-3">
                        {log.status !== 'sent' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdminAction(
                                () =>
                                  apiRequest(`/api/admin/emails/${log.id}/retry`, {
                                    method: 'POST',
                                    useAdminToken: true,
                                  }),
                                'Email retry attempted.'
                              )
                            }
                            className="rounded-lg bg-[#ff6b00] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Retry Send
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminEmailCampaignsView onToast={onToast} />
          </div>
        )}

        {/* SECTION: CUSTOMER POLICIES & ACCEPTANCE AUDIT */}
        {activeSection === 'policies' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Active Policy Version',
                  value: policiesData?.activeVersion ? `v${policiesData.activeVersion}` : 'None',
                  sub: 'Required prior to auth & checkout',
                  icon: FileText,
                },
                {
                  label: 'Accepted Current Policy',
                  value: `${policiesData?.stats.acceptedCurrentCount ?? 0} Users`,
                  sub: `Out of ${policiesData?.stats.totalRegisteredCustomers ?? 0} registered accounts`,
                  icon: CheckCircle2,
                },
                {
                  label: 'Pending Acceptance',
                  value: `${policiesData?.stats.pendingCurrentCount ?? 0} Accounts`,
                  sub: 'Prompted automatically on next entry',
                  icon: ShieldAlert,
                },
                {
                  label: 'Total Audit Records',
                  value: `${policiesData?.stats.totalAcceptanceEvents ?? 0}`,
                  sub: 'Timestamped SQLite consent logs',
                  icon: FileCheck2,
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/10 bg-[#0a1d4e] p-4 shadow space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>{stat.label}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff6b00]/20 text-[#ff9d52]">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="font-mono-num text-xl font-bold text-white">{stat.value}</div>
                    <div className="text-[11px] text-emerald-400">{stat.sub}</div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
              {[
                { id: 'versions', label: `Policy Versions (${policiesData?.policies.length ?? 0})` },
                { id: 'create', label: 'Publish New Policy Version' },
                { id: 'audit', label: `Acceptance Audit Log (${policiesData?.acceptances.length ?? 0})` },
                { id: 'pending', label: `Pending Customers (${policiesData?.pendingCustomers.length ?? 0})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPolicySubTab(tab.id as typeof policySubTab)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    policySubTab === tab.id
                      ? 'bg-[#ff6b00] text-white shadow'
                      : 'border border-white/15 bg-[#0a1d4e] text-slate-200 hover:border-white/30'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {policySubTab === 'versions' && (
              <div className="space-y-4">
                {(policiesData?.policies || []).map((pol) => (
                  <div
                    key={pol.id}
                    className={`rounded-xl border p-5 space-y-3 ${
                      pol.isActive
                        ? 'border-[#ff6b00] bg-[#0a1d4e]'
                        : 'border-white/10 bg-[#0a1d4e]/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num rounded bg-[#ff6b00]/20 px-2.5 py-0.5 text-xs font-bold text-[#ff9d52]">
                            v{pol.version}
                          </span>
                          <h3 className="font-display text-base font-bold text-white">{pol.title}</h3>
                          {pol.isActive && (
                            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                              Active Live Policy
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-300">{pol.subheading}</p>
                        <div className="text-[11px] text-slate-400">
                          {pol.sections.length} Sections · Updated{' '}
                          {new Date(pol.updatedAt).toLocaleString()} by {pol.createdBy}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPolicy(JSON.parse(JSON.stringify(pol)))}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#061233] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#ff9d52]" />
                          Edit Content
                        </button>
                        {!pol.isActive && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdminAction(
                                () =>
                                  apiRequest(`/api/admin/policies/${pol.id}`, {
                                    method: 'PUT',
                                    useAdminToken: true,
                                    body: JSON.stringify({ isActive: true }),
                                  }),
                                `Policy v${pol.version} is now active! Returning customers will be prompted to accept.`
                              )
                            }
                            className="rounded-lg bg-[#ff6b00] px-3.5 py-1.5 text-xs font-bold text-white"
                          >
                            Set Active &amp; Require Acceptance
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-white/10">
                      {pol.sections.map((sec) => (
                        <div
                          key={sec.number}
                          className="rounded-lg border border-white/10 bg-[#061233] p-2.5 text-[11px]"
                        >
                          <div className="font-semibold text-[#ff9d52] truncate">
                            {sec.number}. {sec.title}
                          </div>
                          <div className="text-slate-300 line-clamp-2 mt-0.5">{sec.summary}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {policySubTab === 'create' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingPolicy(true);
                  try {
                    await apiRequest('/api/admin/policies', {
                      method: 'POST',
                      useAdminToken: true,
                      body: JSON.stringify({
                        version: newPolicyVersion.trim(),
                        title: newPolicyTitle.trim(),
                        subheading: newPolicySubheading.trim(),
                        sections: newPolicySections,
                        fullTerms: newPolicyFullTerms.trim(),
                        fullPrivacy: newPolicyFullPrivacy.trim(),
                        publishNow: newPolicyPublishNow,
                      }),
                    });
                    onToast(
                      `Policy v${newPolicyVersion.trim()} created${
                        newPolicyPublishNow ? ' and published active!' : ' as draft.'
                      }`
                    );
                    setPolicySubTab('versions');
                    await fetchOverview();
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to create policy version.');
                  } finally {
                    setSavingPolicy(false);
                  }
                }}
                className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-white">
                      Publish New Customer Policy Version
                    </h2>
                    <p className="text-slate-300 mt-0.5">
                      Publishing a new active version requires new visitors and returning customers to accept it before proceeding.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 font-semibold text-[#ff9d52] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newPolicyPublishNow}
                      onChange={(e) => setNewPolicyPublishNow(e.target.checked)}
                      className="h-4 w-4 accent-[#ff6b00]"
                    />
                    Publish Active Immediately
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-200">New Version Number</label>
                    <input
                      type="text"
                      required
                      value={newPolicyVersion}
                      onChange={(e) => setNewPolicyVersion(e.target.value)}
                      placeholder="e.g. 1.1.0"
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-semibold text-slate-200">Gate Heading</label>
                    <input
                      type="text"
                      required
                      value={newPolicyTitle}
                      onChange={(e) => setNewPolicyTitle(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="font-semibold text-slate-200">Subheading</label>
                    <input
                      type="text"
                      required
                      value={newPolicySubheading}
                      onChange={(e) => setNewPolicySubheading(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Policy Sections ({newPolicySections.length})</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewPolicySections((prev) => [
                          ...prev,
                          {
                            number: prev.length + 1,
                            title: 'Additional Policy Clause',
                            summary: 'Summary of updated marketplace clause.',
                            body: 'Full policy clause details.',
                          },
                        ])
                      }
                      className="rounded-lg border border-[#ff6b00]/40 bg-[#ff6b00]/15 px-2.5 py-1 text-[11px] font-bold text-[#ff9d52]"
                    >
                      + Add Section
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {newPolicySections.map((sec, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-[#061233] p-3 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-[#ff9d52] font-bold">#{sec.number}</span>
                          <input
                            type="text"
                            required
                            value={sec.title}
                            onChange={(e) =>
                              setNewPolicySections((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, title: e.target.value } : item
                                )
                              )
                            }
                            className="flex-1 rounded border border-white/15 bg-[#0a1d4e] px-2.5 py-1 text-white font-semibold"
                          />
                        </div>
                        <input
                          type="text"
                          required
                          value={sec.summary}
                          onChange={(e) =>
                            setNewPolicySections((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, summary: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Short summary..."
                          className="w-full rounded border border-white/15 bg-[#0a1d4e] px-2.5 py-1 text-slate-200"
                        />
                        <textarea
                          rows={2}
                          required
                          value={sec.body}
                          onChange={(e) =>
                            setNewPolicySections((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, body: e.target.value } : item
                              )
                            )
                          }
                          className="w-full rounded border border-white/15 bg-[#0a1d4e] px-2.5 py-1 text-slate-200"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-200">Complete Terms &amp; Conditions Text</label>
                    <textarea
                      rows={5}
                      required
                      value={newPolicyFullTerms}
                      onChange={(e) => setNewPolicyFullTerms(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] p-3 text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-200">Complete Privacy Policy Text</label>
                    <textarea
                      rows={5}
                      required
                      value={newPolicyFullPrivacy}
                      onChange={(e) => setNewPolicyFullPrivacy(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#061233] p-3 text-slate-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-xs font-bold text-white shadow disabled:opacity-60"
                >
                  {savingPolicy ? 'Publishing...' : 'Save & Publish Policy Version'}
                </button>
              </form>
            )}

            {policySubTab === 'audit' && (
              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3 overflow-x-auto">
                <h2 className="font-display text-base font-semibold text-white">
                  Customer Policy Acceptance Audit Logs
                </h2>
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="border-b border-white/15 text-slate-300 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Policy Version</th>
                      <th className="py-2 pr-3">Accepted At</th>
                      <th className="py-2 pl-3">Session / IP Hint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {(policiesData?.acceptances || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          No policy acceptances recorded yet.
                        </td>
                      </tr>
                    ) : (
                      (policiesData?.acceptances || []).map((rec) => (
                        <tr key={rec.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-white">{rec.userName}</div>
                            <div className="text-[11px] text-slate-400">{rec.userEmail || 'Pre-auth session'}</div>
                          </td>
                          <td className="py-2.5 pr-3 capitalize text-slate-200">{rec.userRole}</td>
                          <td className="py-2.5 pr-3 font-mono-num text-[#ff9d52]">v{rec.policyVersion}</td>
                          <td className="py-2.5 pr-3 text-slate-200">
                            {new Date(rec.acceptedAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-3 font-mono-num text-slate-400">
                            {rec.ipHint || rec.visitorTokenHint || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {policySubTab === 'pending' && (
              <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3 overflow-x-auto">
                <h2 className="font-display text-base font-semibold text-white">
                  Registered Customers Pending Active Policy (v{policiesData?.activeVersion || '—'})
                </h2>
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="border-b border-white/15 text-slate-300 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pl-3">Account Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {(policiesData?.pendingCustomers || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-emerald-400 font-semibold">
                          All registered customers have accepted the current active policy!
                        </td>
                      </tr>
                    ) : (
                      (policiesData?.pendingCustomers || []).map((cust) => (
                        <tr key={cust.id}>
                          <td className="py-2.5 pr-3 font-semibold text-white">{cust.fullName}</td>
                          <td className="py-2.5 pr-3 text-slate-300">{cust.email}</td>
                          <td className="py-2.5 pr-3 capitalize text-[#ff9d52]">{cust.role}</td>
                          <td className="py-2.5 pl-3 text-slate-400">
                            {new Date(cust.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SECTION: SECURITY AUDIT FEED */}
        {activeSection === 'security' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Security &amp; Audit Logs
            </h2>
            <div className="space-y-2 text-xs">
              {(overview?.auditLogs || []).map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#061233] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[#ff9d52] uppercase">{a.action}</span> ·{' '}
                    <span className="text-white">{a.details}</span>
                  </div>
                  <div className="text-slate-400">
                    {a.actor_email} · {new Date(a.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION: OWNER ORDER INBOX */}
        {activeSection === 'email' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Owner Order Messages (Direct Buyer Order Alerts)
              </h2>
              <span className="text-xs text-slate-300">
                Dispatched immediately on every Mega Store order
              </span>
            </div>
            <div className="space-y-3">
              {ownerOrderMessages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={async () => {
                    await onMarkOrderMessageRead(msg.id);
                    await fetchOverview();
                  }}
                  className={`rounded-xl border p-4 space-y-2.5 cursor-pointer transition ${
                    msg.read
                      ? 'border-white/10 bg-[#061233]'
                      : 'border-[#ff6b00] bg-[#0f2766]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-[#ff9d52]">
                        Order #{msg.orderId}
                      </span>
                      {!msg.read && (
                        <span className="rounded bg-[#ff6b00] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          New Order
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-emerald-400">
                      Owner Share: +{formatNaira(msg.platformShare)}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-white">{msg.summary}</div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#ff6b00]" />
                      {msg.buyerName} ({msg.buyerPhone})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                      {msg.kogiZone} — {msg.deliveryAddress}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION: CHAT */}
        {activeSection === 'chat' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Kogi Dispatch &amp; Seller Support Chat
            </h2>
            <div className="space-y-3 rounded-xl bg-[#061233] p-4 text-xs">
              {messages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    handleAdminAction(
                      () =>
                        apiRequest(`/api/admin/messages/${m.id}`, {
                          method: 'PATCH',
                          useAdminToken: true,
                        }),
                      'Message marked as read.'
                    )
                  }
                  className="block w-full text-left rounded-xl border border-white/10 bg-[#0a1d4e] p-3.5"
                >
                  <div className="flex justify-between font-semibold text-[#ff9d52]">
                    <span>{m.sender}</span>
                    <span className="text-slate-400">{m.time}</span>
                  </div>
                  <div className="mt-1 font-medium">{m.subject}</div>
                  <p className="mt-0.5 opacity-80">{m.preview}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SECTION: TODO */}
        {activeSection === 'todo' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <h2 className="font-display text-base font-semibold text-white">Owner Todo List</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTodoTitle.trim()) return;
                handleAdminAction(
                  () =>
                    apiRequest('/api/admin/todos', {
                      method: 'POST',
                      useAdminToken: true,
                      body: JSON.stringify({ title: newTodoTitle.trim(), tag: newTodoTag }),
                    }),
                  'Task added.'
                );
                setNewTodoTitle('');
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                placeholder="Add dispatch or ad task..."
                className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white focus:border-[#ff6b00] focus:outline-none"
              />
              <select
                value={newTodoTag}
                onChange={(e) => setNewTodoTag(e.target.value as AdminTodo['tag'])}
                className="rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
              >
                <option value="Inventory">Inventory</option>
                <option value="Orders">Orders</option>
                <option value="Marketing">Marketing</option>
                <option value="Support">Support</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
              >
                Add Task
              </button>
            </form>

            <div className="divide-y divide-white/10">
              {todos.map((todo) => (
                <button
                  key={todo.id}
                  type="button"
                  onClick={() =>
                    handleAdminAction(
                      () =>
                        apiRequest(`/api/admin/todos/${todo.id}`, {
                          method: 'PATCH',
                          useAdminToken: true,
                        }),
                      'Task updated.'
                    )
                  }
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left"
                >
                  <span className="flex items-center gap-3 text-xs">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        todo.completed ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                    <span className={todo.completed ? 'line-through opacity-60' : ''}>
                      {todo.title}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#ff9d52] shrink-0">
                    {todo.tag} · {todo.due}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SECTION: CALENDAR */}
        {activeSection === 'calendar' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Ad Campaigns &amp; Kogi Dispatch Schedule
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { date: 'Dec 08', title: 'Lokoja & Anyigba Ad Boost', note: 'Flash Sales Promo' },
                { date: 'Dec 10', title: 'Affiliate Payout Cycle', note: 'Commission Settlement' },
                { date: 'Dec 14', title: 'Kogi Weekend Mega Sale', note: 'Pay-on-Delivery Blitz' },
              ].map((ev) => (
                <div
                  key={ev.date}
                  className="rounded-xl border border-white/10 bg-[#061233] p-4 space-y-1"
                >
                  <div className="font-mono-num text-xs font-bold text-[#ff9d52]">
                    {ev.date}
                  </div>
                  <div className="text-sm font-semibold text-white">{ev.title}</div>
                  <div className="text-xs text-slate-300">{ev.note}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION: CATEGORIES & SUBCATEGORIES */}
        {activeSection === 'categories' && (
          <AdminCategoriesManager
            categories={categories}
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: LOW STOCK & INVENTORY ALERTS */}
        {activeSection === 'inventory' && (
          <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 shadow space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Inventory &amp; Low-Stock Alert Monitor
                </h2>
                <p className="text-xs text-slate-300">
                  Products with 5 or fewer units remaining appear first for rapid restocking.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddProductModal}
                className="rounded-lg bg-[#ff6b00] px-3.5 py-2 text-xs font-bold text-white"
              >
                + Add Product
              </button>
            </div>
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="border-b border-white/15 text-slate-300 uppercase">
                <tr>
                  <th className="py-2 pr-3">Product &amp; SKU</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pl-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {[...products]
                  .sort((a, b) => a.stock - b.stock)
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-white">{p.name}</div>
                        <div className="font-mono-num text-[10px] text-slate-400">
                          {p.sku || p.id}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{p.category}</td>
                      <td className="py-2.5 pr-3 font-mono-num font-bold text-white">
                        {formatNaira(p.price)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-2 py-0.5 font-mono-num font-bold ${
                            p.stock === 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : p.stock <= 5
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {p.stock} units
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1 font-semibold text-white"
                        >
                          Restock / Edit
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {/* SECTION: BANK TRANSFER PAYMENT VERIFICATION */}
        {activeSection === 'payments' && (
          <AdminBankPaymentsView
            orders={orders}
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: TRACKING & COURIERS */}
        {activeSection === 'delivery' && (
          <AdminDeliveryControlView
            suborders={suborders}
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: REVENUE REPORTS & ANALYTICS */}
        {activeSection === 'revenue' && <AdminRevenueAnalyticsView onToast={onToast} />}

        {/* SECTION: HOMEPAGE CMS */}
        {activeSection === 'homepage' && (
          <>
            <AdminHomepageSectionsManager
              sections={homepageSections}
              onRefreshBootstrap={onRefreshBootstrap}
              onToast={onToast}
            />
            <AdminHeroSlidesManager onToast={onToast} />
          </>
        )}

        {/* SECTION: FLASH SALES, PROMOTIONS & COUPONS */}
        {(activeSection === 'promotions' || activeSection === 'coupons') && (
          <AdminPromotionsManager
            promotions={promotions}
            categories={categories}
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: BANNERS & POPUPS */}
        {activeSection === 'announcements' && (
          <AdminAnnouncementsView
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: AD BANNERS & INTEGRATIONS */}
        {activeSection === 'marketing' && (
          <AdminMarketingAdsView
            onRefreshBootstrap={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* SECTION: CUSTOMER REVIEWS MODERATION */}
        {activeSection === 'reviews' && (
          <AdminReviewsSupportNewsletterView mode="reviews" onToast={onToast} />
        )}

        {/* SECTION: SUPPORT TICKETS & NEWSLETTER */}
        {activeSection === 'support' && (
          <AdminReviewsSupportNewsletterView mode="support" onToast={onToast} />
        )}

        {/* SECTION: MULTIPLE ADMIN ACCOUNTS & ROLES */}
        {activeSection === 'staff' && <AdminStaffRolesView onToast={onToast} />}
      </div>

      {/* Add / Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040c24]/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveProductSubmit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0a1d4e] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <h3 className="font-display text-lg font-bold text-white">
                {isNewProduct ? 'Add New Product to Mega Store' : 'Edit Product'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg p-1.5 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-200">Product Name</label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Brand</label>
                <input
                  type="text"
                  value={formState.brand}
                  onChange={(e) => setFormState((s) => ({ ...s, brand: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">SKU</label>
                <input
                  type="text"
                  value={formState.sku}
                  onChange={(e) => setFormState((s) => ({ ...s, sku: e.target.value }))}
                  placeholder="MS-1001"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 font-mono-num text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Department / Category</label>
                {categories.length > 0 ? (
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                  >
                    {categories
                      .filter((c) => !c.parentId)
                      .map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    {!categories.some((c) => c.name === formState.category) && (
                      <option value={formState.category}>{formState.category}</option>
                    )}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Subcategory</label>
                <input
                  type="text"
                  value={formState.subcategory}
                  onChange={(e) => setFormState((s) => ({ ...s, subcategory: e.target.value }))}
                  placeholder="e.g. Wireless Audio"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Selling Price (₦)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formState.price}
                  onChange={(e) => setFormState((s) => ({ ...s, price: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Original Price (₦, optional)</label>
                <input
                  type="number"
                  min={0}
                  value={formState.originalPrice}
                  onChange={(e) => setFormState((s) => ({ ...s, originalPrice: e.target.value }))}
                  placeholder="For strike-through discount %"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Stock Quantity</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formState.stock}
                  onChange={(e) => setFormState((s) => ({ ...s, stock: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Availability</label>
                <select
                  value={formState.availability}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      availability: e.target.value as typeof formState.availability,
                    }))
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white"
                >
                  <option value="in_stock">In Stock</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                  <option value="preorder">Pre-Order</option>
                </select>
              </div>

              {isNewProduct && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-200">Studio Photo Preset</label>
                    <select
                      value={formState.imageUrl}
                      onChange={(e) => setFormState((s) => ({ ...s, imageUrl: e.target.value }))}
                      className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                    >
                      {REAL_PHOTO_PRESETS.map((p) => (
                        <option key={p.url} value={p.url}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-slate-200">
                      <Upload className="h-3.5 w-3.5 text-[#ff6b00]" />
                      <span>{formState.imageDataUrl ? 'Custom Photo Loaded' : 'Upload Main Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </>
              )}

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-200">
                  Additional Gallery Image URLs (comma-separated)
                </label>
                <input
                  type="text"
                  value={formState.extraImagesText}
                  onChange={(e) => setFormState((s) => ({ ...s, extraImagesText: e.target.value }))}
                  placeholder="https://..., https://..."
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Product Video URL (MP4 / Embed)</label>
                <input
                  type="text"
                  value={formState.videoUrl}
                  onChange={(e) => setFormState((s) => ({ ...s, videoUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Shipping Information</label>
                <input
                  type="text"
                  value={formState.shippingInfo}
                  onChange={(e) => setFormState((s) => ({ ...s, shippingInfo: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Colors (comma-separated)</label>
                <input
                  type="text"
                  value={formState.colorsText}
                  onChange={(e) => setFormState((s) => ({ ...s, colorsText: e.target.value }))}
                  placeholder="Black, Navy, Orange"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-200">Sizes (comma-separated)</label>
                <input
                  type="text"
                  value={formState.sizesText}
                  onChange={(e) => setFormState((s) => ({ ...s, sizesText: e.target.value }))}
                  placeholder="S, M, L, XL or 128GB, 256GB"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-200">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={formState.tagsText}
                  onChange={(e) => setFormState((s) => ({ ...s, tagsText: e.target.value }))}
                  placeholder="trending, best_selling, new_arrival, official_store"
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-200">
                  Technical Specifications (one per line: Key: Value)
                </label>
                <textarea
                  rows={2}
                  value={formState.specsText}
                  onChange={(e) => setFormState((s) => ({ ...s, specsText: e.target.value }))}
                  placeholder={"Battery: 5000mAh\nWarranty: 12 Months Mega Care"}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-xs text-[#ff9d52] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isFlashSale}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isFlashSale: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#ff6b00]"
                  />
                  <span>Feature in Flash Sales</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isSponsored}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isSponsored: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#ff6b00]"
                  />
                  <span>Mark as Sponsored Spotlight</span>
                </label>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-200">Full Description</label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="rounded-lg bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {savingProduct
                  ? 'Saving...'
                  : isNewProduct
                    ? 'Publish to Mega Store'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Edit Existing Policy Modal */}
      {editingPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040c24]/80 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingPolicy(true);
              try {
                await apiRequest(`/api/admin/policies/${editingPolicy.id}`, {
                  method: 'PUT',
                  useAdminToken: true,
                  body: JSON.stringify({
                    title: editingPolicy.title,
                    subheading: editingPolicy.subheading,
                    sections: editingPolicy.sections,
                    fullTerms: editingPolicy.fullTerms,
                    fullPrivacy: editingPolicy.fullPrivacy,
                    isActive: editingPolicy.isActive,
                  }),
                });
                onToast(`Updated Policy v${editingPolicy.version}`);
                setEditingPolicy(null);
                await fetchOverview();
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save policy changes.');
              } finally {
                setSavingPolicy(false);
              }
            }}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0a1d4e] p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <h3 className="font-display text-lg font-bold text-white">
                Edit Policy v{editingPolicy.version}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="rounded-lg p-1.5 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Heading</label>
                <input
                  type="text"
                  required
                  value={editingPolicy.title}
                  onChange={(e) =>
                    setEditingPolicy((prev) => (prev ? { ...prev, title: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Subheading</label>
                <input
                  type="text"
                  required
                  value={editingPolicy.subheading}
                  onChange={(e) =>
                    setEditingPolicy((prev) =>
                      prev ? { ...prev, subheading: e.target.value } : null
                    )
                  }
                  className="w-full rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-white">Sections</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {editingPolicy.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-[#061233] p-3 space-y-1.5"
                  >
                    <input
                      type="text"
                      required
                      value={sec.title}
                      onChange={(e) =>
                        setEditingPolicy((prev) =>
                          prev
                            ? {
                                ...prev,
                                sections: prev.sections.map((s, i) =>
                                  i === idx ? { ...s, title: e.target.value } : s
                                ),
                              }
                            : null
                        )
                      }
                      className="w-full rounded border border-white/15 bg-[#0a1d4e] px-2 py-1 text-white font-semibold"
                    />
                    <input
                      type="text"
                      required
                      value={sec.summary}
                      onChange={(e) =>
                        setEditingPolicy((prev) =>
                          prev
                            ? {
                                ...prev,
                                sections: prev.sections.map((s, i) =>
                                  i === idx ? { ...s, summary: e.target.value } : s
                                ),
                              }
                            : null
                        )
                      }
                      className="w-full rounded border border-white/15 bg-[#0a1d4e] px-2 py-1 text-slate-200"
                    />
                    <textarea
                      rows={2}
                      required
                      value={sec.body}
                      onChange={(e) =>
                        setEditingPolicy((prev) =>
                          prev
                            ? {
                                ...prev,
                                sections: prev.sections.map((s, i) =>
                                  i === idx ? { ...s, body: e.target.value } : s
                                ),
                              }
                            : null
                        )
                      }
                      className="w-full rounded border border-white/15 bg-[#0a1d4e] px-2 py-1 text-slate-200"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Complete Terms</label>
                <textarea
                  rows={4}
                  required
                  value={editingPolicy.fullTerms}
                  onChange={(e) =>
                    setEditingPolicy((prev) =>
                      prev ? { ...prev, fullTerms: e.target.value } : null
                    )
                  }
                  className="w-full rounded-lg border border-white/15 bg-[#061233] p-2.5 text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Complete Privacy Policy</label>
                <textarea
                  rows={4}
                  required
                  value={editingPolicy.fullPrivacy}
                  onChange={(e) =>
                    setEditingPolicy((prev) =>
                      prev ? { ...prev, fullPrivacy: e.target.value } : null
                    )
                  }
                  className="w-full rounded-lg border border-white/15 bg-[#061233] p-2.5 text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 font-semibold text-[#ff9d52] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPolicy.isActive}
                  onChange={(e) =>
                    setEditingPolicy((prev) =>
                      prev ? { ...prev, isActive: e.target.checked } : null
                    )
                  }
                  className="h-4 w-4 accent-[#ff6b00]"
                />
                Active Live Policy
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPolicy(null)}
                  className="rounded-lg border border-white/15 px-4 py-2 font-semibold text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="rounded-lg bg-[#ff6b00] px-5 py-2 font-bold text-white disabled:opacity-60"
                >
                  {savingPolicy ? 'Saving...' : 'Save Policy Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

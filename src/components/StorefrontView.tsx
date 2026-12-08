import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Cookie,
  Crown,
  Flame,
  Gavel,
  Gift,
  GitCompare,
  Heart,
  HelpCircle,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Mic,
  Package,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  TrendingUp,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  BUNDLE_ITEMS,
  DEFAULT_CATEGORIES,
  DEFAULT_HOMEPAGE_SECTIONS,
  HERO_SLIDES,
  MEGA_STORE_LOGO,
} from '../data/initialStoreData';
import { apiRequest } from '../lib/api';
import { formatNaira, formatNairaCompact } from '../lib/currency';
import {
  AdBanner,
  AuctionItem,
  CategoryItem,
  FlashAnnouncement,
  GroupBuyCampaign,
  HomepageSectionConfig,
  LiveSession,
  NotificationItem,
  Order,
  OrderMessage,
  OrderStatus,
  PlatformSettings,
  PriceAlert,
  Product,
  PromotionCampaign,
  RewardChallenge,
  SellerSuborder,
  SellerSummary,
  ServiceConfigStatus,
  StorefrontTab,
  UserAccount,
  VipPackage,
} from '../types/store';
import { OrderInvoiceButton } from './AdminAdvancedModules';
import {
  AccountSettingsView,
  DeliveryPortalView,
  MegaAuctionView,
  MegaLiveView,
  MegaTogetherView,
  ProductCompareModal,
  PromotionsShowcaseView,
  SellerStorefrontView,
} from './MarketplaceModules';
import { OrderTrackingView } from './OrderTrackingView';
import { ProductArtwork } from './ProductArtwork';
import { SellerAffiliateHub } from './SellerAffiliateHub';
import { UserAvatar } from './UserAvatar';

interface StorefrontViewProps {
  products: Product[];
  categories?: CategoryItem[];
  promotions?: PromotionCampaign[];
  homepageSections?: HomepageSectionConfig[];
  adBanners?: AdBanner[];
  flashAnnouncements?: FlashAnnouncement[];
  notifications?: NotificationItem[];
  suborders?: SellerSuborder[];
  liveRevision?: number;
  wishlistIds: string[];
  recentlyViewedIds: string[];
  cartCount: number;
  rewardsPoints: number;
  birthdayClaimed: boolean;
  activePromoCode: string | null;
  orders: Order[];
  orderMessages: OrderMessage[];
  groupBuys: GroupBuyCampaign[];
  auctions: AuctionItem[];
  liveSessions: LiveSession[];
  sellers: SellerSummary[];
  priceAlerts: PriceAlert[];
  followedSellerIds: string[];
  sellerInbox: Array<{
    id: string;
    sellerId: string;
    userId: string;
    senderName: string;
    message: string;
    createdAt: string;
  }>;
  vipPackages: VipPackage[];
  challenges: RewardChallenge[];
  settings: PlatformSettings;
  configStatus: ServiceConfigStatus;
  currentUser: UserAccount | null;
  activeTab: StorefrontTab;
  activeSellerStoreId: string | null;
  onSetActiveTab: (tab: StorefrontTab) => void;
  onOpenSellerStorefront: (sellerId: string) => void;
  onOpenAdminPanel?: () => void;
  onOpenAuth: (mode: 'login' | 'register' | 'forgot') => void;
  onLogout: () => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (
    productId: string,
    quantity?: number,
    selectedColor?: string,
    selectedSize?: string
  ) => void;
  onAddBundleToCart: () => void;
  onOpenCart: () => void;
  onSelectProduct: (product: Product) => void;
  onApplyPromo: (code: string) => void;
  onClaimBirthday: () => void;
  onSubscribeVip: (packageId: string) => Promise<void>;
  onUploadProduct: (
    product: Partial<Product> & { imageDataUrl?: string },
    isNew: boolean,
    existingId?: string
  ) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onMarkOrderMessageRead: (msgId: string) => Promise<void>;
  onPayAffiliateFee: (userId: string) => Promise<void>;
  onCopyAffiliateLink: (code: string) => void;
  onToggleFollowSeller: (sellerId: string) => Promise<void>;
  onToggleAiPrivacy?: (consent: boolean) => Promise<void>;
  onUserUpdated: (user: UserAccount) => void;
  onRefreshBootstrap: () => Promise<void>;
  onClaimGroupOrder: (gb: GroupBuyCampaign) => void;
  onToast: (msg: string) => void;
  compareIds: string[];
  onToggleCompare: (productId: string) => void;
}

const ITEMS_PER_PAGE = 12;

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  products,
  categories: propCategories = [],
  promotions = [],
  homepageSections: propHomepageSections = [],
  adBanners = [],
  flashAnnouncements = [],
  notifications = [],
  suborders = [],
  liveRevision = 0,
  wishlistIds,
  recentlyViewedIds,
  cartCount,
  rewardsPoints,
  birthdayClaimed,
  activePromoCode,
  orders,
  orderMessages,
  groupBuys,
  auctions,
  liveSessions,
  sellers,
  priceAlerts,
  followedSellerIds,
  sellerInbox,
  vipPackages,
  challenges,
  settings,
  configStatus,
  currentUser,
  activeTab,
  activeSellerStoreId,
  onSetActiveTab,
  onOpenSellerStorefront,
  onOpenAdminPanel,
  onOpenAuth,
  onLogout,
  onToggleWishlist,
  onAddToCart,
  onAddBundleToCart,
  onOpenCart,
  onSelectProduct,
  onApplyPromo,
  onClaimBirthday,
  onSubscribeVip,
  onUploadProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onMarkOrderMessageRead,
  onPayAffiliateFee,
  onCopyAffiliateLink,
  onToggleFollowSeller,
  onUserUpdated,
  onRefreshBootstrap,
  onClaimGroupOrder,
  onToast,
  compareIds,
  onToggleCompare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(2000000);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<
    'featured' | 'price-asc' | 'price-desc' | 'rating' | 'popular'
  >('featured');
  const [catalogPage, setCatalogPage] = useState<number>(1);

  const [heroLiked, setHeroLiked] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [activeTrackCode, setActiveTrackCode] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [backendRecommended, setBackendRecommended] = useState<Product[]>([]);

  // Flash Sale Countdown Timer
  const [flashTick, setFlashTick] = useState('');

  // Newsletter state
  const [nlEmail, setNlEmail] = useState('');
  const [nlSubmitting, setNlSubmitting] = useState(false);

  // Quick Cookie Preferences & Customer Service Modal from Footer
  const [showCookieModal, setShowCookieModal] = useState(false);
  const [cookieAnalytics, setCookieAnalytics] = useState(true);
  const [cookieMarketing, setCookieMarketing] = useState(true);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportName, setSupportName] = useState(currentUser?.fullName || '');
  const [supportEmail, setSupportEmail] = useState(currentUser?.email || '');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMsg, setSupportMsg] = useState('');

  useEffect(() => {
    if (heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  // Live Flash countdown timer
  const flashCampaign = useMemo(
    () => promotions.find((p) => p.isActive && p.type === 'flash_sale'),
    [promotions]
  );

  useEffect(() => {
    const updateCountdown = () => {
      const targetMs = flashCampaign?.endAt
        ? new Date(flashCampaign.endAt).getTime()
        : Date.now() + 8 * 3600 * 1000;
      const diff = Math.max(0, targetMs - Date.now());
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setFlashTick(
        `${String(hrs).padStart(2, '0')}h : ${String(mins).padStart(2, '0')}m : ${String(secs).padStart(2, '0')}s`
      );
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [flashCampaign]);

  // Reset page when filters change
  useEffect(() => {
    setCatalogPage(1);
  }, [searchQuery, selectedCategory, selectedSubcategory, selectedBrand, minRating, maxPrice, inStockOnly, sortBy]);

  // Fetch personalized recommendations from backend
  useEffect(() => {
    const recentParam = recentlyViewedIds.slice(0, 6).join(',');
    apiRequest<{ recommendations: Product[] }>(
      `/api/recommendations${recentParam ? `?recent=${encodeURIComponent(recentParam)}` : ''}`
    )
      .then((res) => {
        if (Array.isArray(res.recommendations) && res.recommendations.length > 0) {
          setBackendRecommended(res.recommendations);
        }
      })
      .catch(() => {});
  }, [recentlyViewedIds, currentUser?.id, products.length]);

  const activeCategories = useMemo(() => {
    const base = propCategories.length > 0 ? propCategories : DEFAULT_CATEGORIES;
    return base.filter((c) => c.isActive !== false).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [propCategories]);

  const categoryFilterList = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set([
          ...activeCategories.map((c) => c.name),
          ...products.map((p) => p.category),
        ])
      ),
    ],
    [activeCategories, products]
  );

  const subcategoryList = useMemo(() => {
    const relevant =
      selectedCategory === 'All'
        ? products
        : products.filter((p) => p.category === selectedCategory);
    const subs = Array.from(
      new Set(relevant.map((p) => p.subcategory).filter((x): x is string => Boolean(x)))
    );
    return ['All', ...subs];
  }, [products, selectedCategory]);

  const brands = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.brand)))],
    [products]
  );

  const maxCatalogCeiling = useMemo(() => {
    const highest = Math.max(250000, ...products.map((p) => p.price));
    return Math.ceil(highest / 50000) * 50000;
  }, [products]);

  const orderedHomepageSections = useMemo(() => {
    const list =
      propHomepageSections.length > 0 ? propHomepageSections : DEFAULT_HOMEPAGE_SECTIONS;
    return [...list].filter((s) => s.isEnabled).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [propHomepageSections]);

  const flashSaleProducts = useMemo(() => products.filter((p) => p.isFlashSale), [products]);
  const trendingProducts = useMemo(
    () =>
      [...products]
        .sort((a, b) => (b.viewsCount || b.salesCount || 0) - (a.viewsCount || a.salesCount || 0))
        .slice(0, 4),
    [products]
  );
  const bestSellingProducts = useMemo(
    () => [...products].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0)).slice(0, 4),
    [products]
  );
  const sponsoredProducts = useMemo(
    () => products.filter((p) => p.isSponsored).slice(0, 4),
    [products]
  );
  const customerFavourites = useMemo(
    () => [...products].sort((a, b) => b.rating - a.rating).slice(0, 4),
    [products]
  );
  const newArrivals = useMemo(
    () =>
      [...products]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 4),
    [products]
  );
  const buy2Get1Promos = useMemo(
    () => promotions.filter((pr) => pr.isActive && (pr.type === 'buy2get1' || pr.type === 'bogo')),
    [promotions]
  );
  const holidayPromos = useMemo(
    () =>
      promotions.filter(
        (pr) => pr.isActive && (pr.type === 'holiday' || pr.type === 'limited_time')
      ),
    [promotions]
  );
  const couponPromos = useMemo(
    () => promotions.filter((pr) => pr.isActive && Boolean(pr.code)),
    [promotions]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q)) ||
        p.sellerName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      const matchesCat =
        selectedCategory === 'All' ||
        p.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSub =
        selectedSubcategory === 'All' || p.subcategory === selectedSubcategory;
      const matchesBrand = selectedBrand === 'All' || p.brand === selectedBrand;
      const matchesRating = p.rating >= minRating;
      const matchesPrice = p.price <= maxPrice;
      const matchesStock = !inStockOnly || p.stock > 0;
      return (
        matchesSearch &&
        matchesCat &&
        matchesSub &&
        matchesBrand &&
        matchesRating &&
        matchesPrice &&
        matchesStock
      );
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'popular')
      return [...list].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    return list;
  }, [
    products,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    minRating,
    maxPrice,
    inStockOnly,
    sortBy,
  ]);

  const totalCatalogPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const paginatedCatalogProducts = useMemo(() => {
    const start = (catalogPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, catalogPage]);

  const recentlyViewedProducts = useMemo(() => {
    const list = recentlyViewedIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return list.slice(0, 4);
  }, [recentlyViewedIds, products]);

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  const activeLiveBanner = useMemo(
    () => flashAnnouncements.find((a) => a.isActive) || null,
    [flashAnnouncements]
  );

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { products: [] as Product[], categories: [] as CategoryItem[] };
    const matchedCats = activeCategories
      .filter((c) => c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q))
      .slice(0, 3);
    const matchedProds = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 6);
    return { products: matchedProds, categories: matchedCats };
  }, [searchQuery, products, activeCategories]);

  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;
  const loyaltyProgress = Math.min(100, Math.round((rewardsPoints / 3000) * 100));

  const unreadSellerMsgs = currentUser
    ? orderMessages.filter((m) => m.recipientId === currentUser.id && !m.read).length
    : 0;

  const isSeller = currentUser?.role === 'seller' || currentUser?.role === 'both';
  const isAffiliate = currentUser?.role === 'affiliate' || currentUser?.role === 'both';
  const isDispatcher =
    currentUser?.role === 'delivery_agent' || currentUser?.id === 'owner';
  const isOwner = currentUser?.id === 'owner';

  const handleVoiceSearch = () => {
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => unknown;
          webkitSpeechRecognition?: new () => unknown;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      onToast('Voice search is unavailable in this browser — type to search.');
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        start: () => void;
      };
      rec.lang = 'en-NG';
      rec.onresult = (ev) => {
        const transcript = ev.results[0]?.[0]?.transcript || '';
        if (transcript) {
          setSearchQuery(transcript);
          onSetActiveTab('categories');
          onToast(`Searched: "${transcript}"`);
        }
      };
      rec.start();
      onToast('Listening... speak product name');
    } catch {
      onToast('Unable to start microphone voice search.');
    }
  };

  const handleNewsletterSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlEmail.trim()) return;
    setNlSubmitting(true);
    try {
      await apiRequest('/api/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          email: nlEmail.trim(),
          fullName: currentUser?.fullName || '',
          source: 'storefront-footer',
        }),
      });
      setNlEmail('');
      onToast('Subscribed to Mega Store VIP deals & flash alerts!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setNlSubmitting(false);
    }
  };

  const handleTrackShortcut = (trackingCode?: string) => {
    if (trackingCode) {
      setActiveTrackCode(trackingCode);
    }
    onSetActiveTab('track-order');
  };

  const dashboardButtonLabel = !currentUser
    ? 'Sign In'
    : currentUser.role === 'seller'
      ? 'Vendor Hub'
      : currentUser.role === 'affiliate'
        ? 'Affiliate Hub'
        : currentUser.role === 'both'
          ? 'Seller & Affiliate'
          : currentUser.role === 'delivery_agent'
            ? 'Dispatch Portal'
            : 'My Account';

  const currentSlide = HERO_SLIDES[heroSlideIdx] || HERO_SLIDES[0];

  const renderCompactCard = (product: Product) => {
    const isWishlisted = wishlistIds.includes(product.id);
    const isCompared = compareIds.includes(product.id);
    const discountPct =
      product.originalPrice && product.originalPrice > product.price
        ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
        : 0;

    return (
      <article
        key={product.id}
        className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-[#061233] transition hover:border-[#ff6b00] shadow-md"
      >
        <div className="relative h-44 w-full overflow-hidden bg-[#040c24]">
          <button
            type="button"
            data-no-white-hover="true"
            onClick={() => onSelectProduct(product)}
            className="h-full w-full block"
          >
            <ProductArtwork
              artworkType={product.artworkType}
              imageUrl={product.imageUrl}
              alt={product.name}
              className="h-full w-full transition duration-300 group-hover:scale-105"
            />
          </button>

          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleCompare(product.id)}
              title="Compare product"
              aria-label={`Compare ${product.name}`}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                isCompared
                  ? 'border-[#ff6b00] bg-[#ff6b00] text-white'
                  : 'border-white/25 bg-[#061233]/85 text-white'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              aria-label={`Save ${product.name}`}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                isWishlisted
                  ? 'border-[#ff6b00] bg-[#ff6b00] text-white'
                  : 'border-white/25 bg-[#061233]/85 text-white'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          <div className="absolute left-2 top-2 flex items-center gap-1">
            {product.isSponsored && (
              <span className="rounded-md bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                SPONSORED
              </span>
            )}
            {discountPct > 0 && (
              <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                -{discountPct}%
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
          <button
            type="button"
            data-no-white-hover="true"
            onClick={() => onSelectProduct(product)}
            className="w-full text-left space-y-1.5"
          >
            <div className="flex items-center gap-1 text-[11px] text-slate-300 truncate">
              <span className="truncate">{product.sellerName}</span>
              {product.sellerVerified && (
                <BadgeCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              )}
            </div>
            <h4 className="line-clamp-2 text-sm font-bold text-white leading-snug group-hover:text-[#ff9d52]">
              {product.name}
            </h4>
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                <Star className="h-3 w-3 fill-current" />
                {product.rating.toFixed(1)}
                <span className="text-slate-400 font-normal">({product.reviewCount})</span>
              </span>
              <span className={product.stock > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                {product.stock > 0 ? `${product.stock} left` : 'Sold out'}
              </span>
            </div>
          </button>

          <div className="space-y-2.5 pt-1 border-t border-white/10">
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <span className="font-display text-lg font-extrabold text-[#ff9d52]">
                {formatNairaCompact(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-slate-400 line-through">
                  {formatNairaCompact(product.originalPrice)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onAddToCart(product.id, 1)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ff6b00] py-2.5 px-3 text-xs font-bold text-white shadow-md hover:bg-white hover:text-[#061233] transition"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Add to Cart</span>
            </button>
          </div>
        </div>
      </article>
    );
  };

  const renderSectionBlock = (sec: HomepageSectionConfig) => {
    switch (sec.sectionKey) {
      case 'flash_sales':
        if (flashSaleProducts.length === 0) return null;
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-[#ff6b00]/40 bg-[#0a1d4e] overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#ff6b00] to-[#e05a00] px-5 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <Flame className="h-5 w-5 fill-current" />
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight">
                    {sec.title || 'Flash Sales'}
                  </h2>
                  <p className="text-[11px] text-white/90">{sec.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 rounded-xl bg-[#061233] px-3 py-1.5 text-xs font-mono-num font-bold text-[#ff9d52]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Ends in {flashTick}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSetActiveTab('promos')}
                  className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white hover:text-[#061233] transition"
                >
                  See All Deals
                </button>
              </div>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {flashSaleProducts.slice(0, 4).map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'featured_categories':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title || 'Featured Categories'}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  onSetActiveTab('categories');
                }}
                className="text-xs font-bold text-[#ff9d52]"
              >
                All Departments →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {activeCategories.slice(0, 12).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.name);
                    setSelectedSubcategory('All');
                    onSetActiveTab('categories');
                  }}
                  className="group rounded-xl border border-white/15 bg-[#061233] p-3 text-left hover:border-[#ff6b00] transition space-y-1.5"
                >
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="h-12 w-full rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ff6b00]/20 text-[#ff9d52]">
                      <LayoutGrid className="h-4 w-4" />
                    </div>
                  )}
                  <div className="text-xs font-bold text-white group-hover:text-[#ff9d52] truncate">
                    {cat.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {cat.description || 'Shop deals'}
                  </div>
                </button>
              ))}
            </div>
          </section>
        );

      case 'buy2_get1':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0e2666] via-[#0a1d4e] to-[#061233] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded bg-[#ff6b00] px-2.5 py-0.5 text-[10px] font-bold text-white mb-1">
                  <Gift className="h-3 w-3" />
                  <span>{sec.badgeText || 'BUY 2 GET 1'}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{sec.title}</h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onSetActiveTab('promos')}
                className="rounded-xl border border-[#ff6b00] bg-[#ff6b00]/15 px-3.5 py-2 text-xs font-bold text-[#ff9d52]"
              >
                Explore All Offers
              </button>
            </div>
            {buy2Get1Promos.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {buy2Get1Promos.map((pr) => (
                  <div
                    key={pr.id}
                    className="rounded-xl border border-white/15 bg-[#061233] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{pr.title}</div>
                      <div className="text-xs text-slate-300 mt-0.5">{pr.subtitle}</div>
                    </div>
                    {pr.code ? (
                      <button
                        type="button"
                        onClick={() => onApplyPromo(pr.code!)}
                        className="rounded-lg bg-[#ff6b00] px-3 py-1.5 text-xs font-bold text-white shrink-0"
                      >
                        {activePromoCode === pr.code ? 'Applied' : `Use ${pr.code}`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSetActiveTab('categories')}
                        className="rounded-lg bg-[#ff6b00] px-3 py-1.5 text-xs font-bold text-white shrink-0"
                      >
                        Shop Pack
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {products.slice(0, 4).map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'trending_products':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <span className="rounded-md bg-[#ff6b00]/20 px-2.5 py-1 text-xs font-bold text-[#ff9d52]">
                Hot in Kogi
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {trendingProducts.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'best_selling':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSortBy('popular');
                  onSetActiveTab('categories');
                }}
                className="text-xs font-bold text-[#ff9d52]"
              >
                View All →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {bestSellingProducts.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'sponsored_products':
        if (sponsoredProducts.length === 0) return null;
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-[#ff6b00]/30 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <span className="rounded-md bg-[#ff6b00] px-2.5 py-0.5 text-[10px] font-bold text-white">
                {sec.badgeText || 'SPONSORED'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {sponsoredProducts.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'customer_favourites':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                4.8★+ Rated
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {customerFavourites.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'new_arrivals':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <span className="rounded-md bg-[#ff6b00]/20 px-2.5 py-1 text-xs font-bold text-[#ff9d52]">
                Just Added
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {newArrivals.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'official_brands':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <span className="text-xs text-slate-300 hidden sm:inline">
                Visit Verified Stores
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {sellers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSellerStorefront(s.id)}
                  className="flex items-center justify-between rounded-xl border border-white/15 bg-[#061233] p-3.5 text-left hover:border-[#ff6b00] transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                      <Store className="h-3.5 w-3.5 text-[#ff6b00] shrink-0" />
                      <span className="truncate">{s.name}</span>
                      {s.verified && (
                        <BadgeCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {s.followersCount} followers · {s.plan.toUpperCase()} store
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#ff9d52] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        );

      case 'holiday_sales':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-gradient-to-r from-[#0a1d4e] via-[#132b6b] to-[#061233] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-white">{sec.title}</h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              {holidayPromos[0]?.code && (
                <button
                  type="button"
                  onClick={() => onApplyPromo(holidayPromos[0].code!)}
                  className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                >
                  Claim Holiday Code: {holidayPromos[0].code}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {products
                .filter((p) => p.originalPrice && p.originalPrice > p.price)
                .slice(0, 4)
                .map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'recommended':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onSetActiveTab('categories')}
                className="text-xs font-bold text-[#ff9d52]"
              >
                Explore All →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(backendRecommended.length > 0 ? backendRecommended : products)
                .slice(0, 4)
                .map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'recently_viewed':
        if (recentlyViewedProducts.length === 0) return null;
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  {sec.title}
                </h2>
                <p className="text-xs text-slate-300">{sec.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onSetActiveTab('categories')}
                className="text-xs font-bold text-[#ff9d52]"
              >
                Browse More →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {recentlyViewedProducts.map((p) => renderCompactCard(p))}
            </div>
          </section>
        );

      case 'special_offers':
        return (
          <section key={sec.sectionKey} className="space-y-4">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Smart Bundle For You
                    </h3>
                    <p className="text-xs text-slate-300">3 essentials packed together</p>
                  </div>
                  <span className="rounded-full bg-[#ff6b00]/20 border border-[#ff6b00]/40 px-3 py-1 text-xs font-semibold text-[#ff9d52]">
                    Save 20%
                  </span>
                </div>

                <div className="grid grid-cols-3 items-center gap-2 sm:gap-3">
                  {BUNDLE_ITEMS.map((item, index) => (
                    <div
                      key={item.id}
                      className="relative flex flex-col items-center rounded-xl border border-white/10 bg-[#061233] p-2.5"
                    >
                      <ProductArtwork
                        artworkType={item.artworkType}
                        alt={item.label}
                        className="h-20 w-full rounded-lg"
                      />
                      <span className="mt-1.5 text-[11px] text-slate-200 text-center truncate w-full">
                        {item.label}
                      </span>
                      {index < BUNDLE_ITEMS.length - 1 && (
                        <span className="hidden sm:flex absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 h-5 w-5 items-center justify-center rounded-full bg-[#ff6b00] text-[11px] font-bold text-white">
                          +
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="font-display text-xl font-bold text-white">
                      {formatNaira(38000)}
                    </span>
                    <span className="text-xs text-slate-400 line-through">
                      {formatNaira(47500)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onAddBundleToCart}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#ff6b00] px-4 py-2 text-xs sm:text-sm font-bold text-white"
                  >
                    <span>Add Bundle to Cart</span>
                    <ShoppingBag className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col justify-between rounded-2xl border border-[#ff6b00]/30 bg-gradient-to-br from-[#0e2666] to-[#061233] p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff6b00]/25 text-[#ff6b00]">
                      <Tag className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-sm font-medium text-white">Exclusive Coupon</span>
                  </div>
                  <div className="text-center space-y-1">
                    <div className="font-display text-2xl font-bold text-[#ff9d52]">
                      Extra 15% Off
                    </div>
                    <div className="text-xs text-slate-200">
                      On orders above {formatNaira(50000, 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyPromo('ALEX15')}
                    className={`w-full rounded-xl border py-2 text-xs font-bold tracking-wide ${
                      activePromoCode === 'ALEX15'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/20 bg-[#ff6b00] text-white'
                    }`}
                  >
                    {activePromoCode === 'ALEX15'
                      ? 'Applied: ALEX15 (15% Off)'
                      : 'Use Code: ALEX15'}
                  </button>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Gift className="h-4 w-4 text-[#ff6b00]" />
                    <span className="text-sm font-semibold text-white">VIP Loyalty Treat</span>
                  </div>
                  <div className="text-xs text-slate-300">
                    Earn 10 pts per {formatNaira(1000, 0)} spent · Claim +250 bonus points.
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-200 tabular-nums">
                      {rewardsPoints.toLocaleString()} / 3,000 pts
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#040c24]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#ff6b00] to-amber-400"
                        style={{ width: `${loyaltyProgress}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={birthdayClaimed}
                    onClick={onClaimBirthday}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                      birthdayClaimed
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300 cursor-default'
                        : 'border-[#ff6b00] bg-[#ff6b00] text-white'
                    }`}
                  >
                    {birthdayClaimed ? 'Claimed (+250 pts)' : 'Claim +250 Bonus Pts'}
                  </button>
                </div>
              </div>
            </div>

            {couponPromos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {couponPromos.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onApplyPromo(c.code!)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ff6b00]/40 bg-[#0a1d4e] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#ff6b00]"
                  >
                    <Tag className="h-3.5 w-3.5 text-[#ff6b00]" />
                    <span>{c.title}:</span>
                    <strong className="text-[#ff9d52]">{c.code}</strong>
                  </button>
                ))}
              </div>
            )}
          </section>
        );

      case 'customer_reviews':
        return (
          <section
            key={sec.sectionKey}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                {sec.title}
              </h2>
              <p className="text-xs text-slate-300">{sec.subtitle}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {products.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-[#061233] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white truncate">{p.name}</span>
                    <span className="inline-flex items-center gap-1 text-amber-400 font-bold shrink-0">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {p.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    &ldquo;Delivered fast across Kogi State with verified packaging and genuine
                    Naira pricing. Highly recommended.&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectProduct(p)}
                    className="text-[11px] font-bold text-[#ff9d52]"
                  >
                    Read {p.reviewCount} Buyer Reviews →
                  </button>
                </div>
              ))}
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#061233] text-slate-100 pb-20 md:pb-8">
      {/* Slim Promotional Announcement Bar */}
      <div className="border-b border-white/10 bg-[#040c24] px-4 py-1.5 text-[11px] text-slate-200">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-3.5 w-3.5 text-[#ff6b00]" />
            <span>
              <strong>{settings.heroAnnouncement}</strong> · NGN (₦) Checkout · Pay on Delivery
              (Kogi), Paystack &amp; Verified Bank Transfer
            </span>
          </div>
          <div className="flex items-center gap-3">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold text-emerald-300"
              >
                <GitCompare className="h-3 w-3" />
                <span>Compare ({compareIds.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleTrackShortcut()}
              className="rounded px-2 py-0.5 font-semibold text-[#ff9d52]"
            >
              Track Order
            </button>
          </div>
        </div>
      </div>

      {/* Live Promotional Banner (if admin published an active announcement) */}
      {activeLiveBanner && !bannerDismissed && (
        <div className="bg-gradient-to-r from-[#ff6b00] to-[#e05a00] px-4 py-2 text-xs text-white">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="h-4 w-4 shrink-0" />
              <span className="truncate font-semibold">
                {activeLiveBanner.headline} — {activeLiveBanner.content}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSetActiveTab('promos')}
                className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#061233]"
              >
                {activeLiveBanner.ctaLabel || 'Shop Offer'}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss banner"
                className="p-0.5 text-white/90"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Responsive Header */}
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#061233]/98 backdrop-blur-md shadow-lg">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 sm:gap-5 px-4 py-3 sm:px-6">
          <button
            type="button"
            data-no-white-hover="true"
            onClick={() => {
              onSetActiveTab('for-you');
              setSearchQuery('');
              setSelectedCategory('All');
              setSelectedSubcategory('All');
            }}
            className="flex items-center rounded-xl bg-white px-3 py-1.5 shadow-md shrink-0 transition hover:scale-[1.02]"
          >
            <img
              src={MEGA_STORE_LOGO}
              alt="Mega Store — Shop Smart. Live Better."
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </button>

          {/* Desktop Advanced Search Bar w/ Live Suggestions */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchFocused(false);
              onSetActiveTab('categories');
            }}
            className="hidden md:flex flex-1 max-w-2xl items-center gap-2 relative"
          >
            <div className="relative flex-1 flex items-center rounded-full bg-white border-2 border-white focus-within:border-[#ff6b00] shadow-md overflow-hidden">
              <Search className="pointer-events-none ml-3.5 h-4 w-4 text-[#061233] shrink-0" />
              <input
                type="search"
                aria-label="Search Mega Store products"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => {
                  window.setTimeout(() => setSearchFocused(false), 180);
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search products, brands, SKUs, categories..."
                className="w-full bg-transparent py-2 px-2.5 text-sm font-medium text-[#061233] placeholder:text-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  data-no-white-hover="true"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-1 text-slate-500 hover:text-[#061233]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                data-no-white-hover="true"
                onClick={handleVoiceSearch}
                aria-label="Voice Search"
                title="Voice Search"
                className="p-1.5 text-[#ff6b00] hover:text-[#061233]"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                className="m-1 rounded-full bg-[#ff6b00] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#061233] transition shrink-0"
              >
                Search
              </button>
            </div>

            {searchFocused &&
              searchQuery.trim().length > 0 &&
              (searchSuggestions.products.length > 0 || searchSuggestions.categories.length > 0) && (
                <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-white/15 bg-[#0a1d4e] p-3 shadow-2xl z-50 space-y-2">
                  {searchSuggestions.categories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-2 border-b border-white/10">
                      {searchSuggestions.categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedCategory(cat.name);
                            setSelectedSubcategory('All');
                            setSearchQuery('');
                            setSearchFocused(false);
                            onSetActiveTab('categories');
                          }}
                          className="rounded-lg bg-[#061233] px-2.5 py-1 text-[11px] font-semibold text-[#ff9d52] border border-white/10 hover:border-[#ff6b00]"
                        >
                          Dept: {cat.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1 max-h-72 overflow-y-auto">
                    {searchSuggestions.products.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchFocused(false);
                          onSelectProduct(prod);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-[#061233] transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 rounded-lg overflow-hidden bg-[#040c24] shrink-0">
                            <ProductArtwork
                              artworkType={prod.artworkType}
                              imageUrl={prod.imageUrl}
                              alt={prod.name}
                              className="h-full w-full"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{prod.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {prod.brand} · {prod.category}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-[#ff9d52] shrink-0">
                          {formatNaira(prod.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </form>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Notification Bell Dropdown */}
            {currentUser && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0a1d4e] text-white"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotificationCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff6b00] px-1 text-[10px] font-semibold text-white tabular-nums">
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-white/15 bg-[#0a1d4e] p-3 shadow-2xl z-40 space-y-2">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs">
                      <span className="font-bold text-white">Notifications</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest('/api/notifications/read', {
                            method: 'PATCH',
                            body: JSON.stringify({}),
                          }).catch(() => {});
                          await onRefreshBootstrap();
                          setNotifOpen(false);
                        }}
                        className="text-[11px] font-semibold text-[#ff9d52]"
                      >
                        Mark all read
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-300 py-3 text-center">No notifications yet.</p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto space-y-1.5">
                        {notifications.slice(0, 6).map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-lg p-2 text-xs ${
                              n.isRead ? 'bg-[#061233] text-slate-300' : 'bg-[#ff6b00]/15 text-white'
                            }`}
                          >
                            <div className="font-bold">{n.title}</div>
                            <div className="text-[11px]">{n.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onSetActiveTab('account-settings');
                      }}
                      className="w-full rounded-lg bg-[#061233] py-1.5 text-center text-[11px] font-bold text-[#ff9d52]"
                    >
                      Open Notification Centre
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onSetActiveTab('saved')}
              aria-label="Saved wishlist items"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0a1d4e] text-white"
            >
              <Heart className="h-4 w-4" />
              {wishlistIds.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff6b00] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Open shopping cart"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0a1d4e] text-white"
            >
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff6b00] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>

            {isOwner && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500 hover:text-[#061233] transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Panel</span>
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSetActiveTab(
                      isSeller || isAffiliate
                        ? 'seller-hub'
                        : isDispatcher
                          ? 'delivery-portal'
                          : 'account-settings'
                    )
                  }
                  className="hidden sm:inline-flex relative items-center gap-1.5 rounded-lg bg-[#ff6b00] px-3 py-2 text-xs font-bold text-white whitespace-nowrap"
                >
                  {isAffiliate && !isSeller ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <Store className="h-3.5 w-3.5" />
                  )}
                  <span>{dashboardButtonLabel}</span>
                  {unreadSellerMsgs > 0 && (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-[#0a1d4e] tabular-nums">
                      {unreadSellerMsgs}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-no-white-hover="true"
                  onClick={() => onSetActiveTab('account-settings')}
                  title="Profile Photo & Account Settings"
                  aria-label="Account Profile"
                  className="flex items-center gap-2 rounded-full border border-white/25 bg-[#0a1d4e] p-0.5 sm:pr-2.5 text-xs font-semibold text-white hover:border-[#ff6b00] transition"
                >
                  <UserAvatar
                    avatarUrl={currentUser.avatarUrl}
                    name={currentUser.fullName}
                    size="sm"
                  />
                  <span className="hidden lg:inline max-w-[90px] truncate">
                    {currentUser.fullName.split(' ')[0]}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a1d4e] text-slate-200"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#ff6b00] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Full-Width Mobile Product Search Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSetActiveTab('categories');
          }}
          className="flex md:hidden px-4 pb-3"
        >
          <div className="relative flex w-full items-center rounded-full bg-white border-2 border-white focus-within:border-[#ff6b00] shadow-md overflow-hidden">
            <Search className="pointer-events-none ml-3 h-4 w-4 text-[#061233] shrink-0" />
            <input
              type="search"
              aria-label="Search Mega Store products mobile"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && activeTab === 'for-you') {
                  onSetActiveTab('categories');
                }
              }}
              placeholder="Search products, sellers, deals..."
              className="w-full bg-transparent py-2 px-2 text-sm font-medium text-[#061233] placeholder:text-slate-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                data-no-white-hover="true"
                onClick={() => setSearchQuery('')}
                aria-label="Clear mobile search"
                className="p-1 text-slate-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="m-1 rounded-full bg-[#ff6b00] px-3.5 py-1.5 text-xs font-bold text-white shrink-0"
            >
              Go
            </button>
          </div>
        </form>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 pt-6 sm:px-6 space-y-6">
        {/* Greeting + Rewards Row */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              type="button"
              data-no-white-hover="true"
              onClick={() => currentUser && onSetActiveTab('account-settings')}
              title={currentUser ? 'Manage Profile Photo' : 'Mega Store'}
              className="relative shrink-0 self-start sm:self-auto rounded-full p-[3px] bg-gradient-to-tr from-[#ff6b00] via-amber-400 to-white shadow-[0_0_24px_rgba(255,107,0,0.35)] hover:scale-105 transition"
            >
              <UserAvatar
                avatarUrl={currentUser?.avatarUrl}
                name={currentUser?.fullName || 'Mega Store'}
                size="lg"
              />
            </button>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {currentUser
                  ? `Welcome back, ${currentUser.fullName.split(' ')[0]}!`
                  : 'Welcome to Mega Store!'}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0a1d4e] px-3 py-1 font-medium text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Trusted Nigeria Marketplace · NGN (₦)</span>
                </span>
                {currentUser && !currentUser.emailVerified && (
                  <button
                    type="button"
                    onClick={() => onSetActiveTab('account-settings')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 font-semibold text-amber-200"
                  >
                    Verify Email
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSetActiveTab('rewards')}
            className="lg:col-span-4 group flex items-center justify-between rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 text-left"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300 group-hover:text-[#0a1d4e]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#ff6b00]/20 text-[#ff6b00]">
                  <Crown className="h-3 w-3" />
                </span>
                <span>{currentUser?.vipTier || 'Bronze'} VIP Rewards</span>
              </div>
              <div className="font-display text-2xl font-bold tabular-nums">
                {rewardsPoints.toLocaleString()} pts
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#ff9d52]" />
          </button>
        </section>

        {/* Sub-Navigation Tabs */}
        <nav className="flex items-center gap-1.5 sm:gap-3 overflow-x-auto border-b border-white/10 pb-0.5">
          {[
            { id: 'for-you', label: 'Home', icon: User },
            { id: 'categories', label: 'All Products', icon: LayoutGrid },
            { id: 'promos', label: 'Deals & Promos', icon: Flame },
            { id: 'track-order', label: 'Track Order', icon: Truck },
            { id: 'mega-together', label: 'Group Buy', icon: Users },
            { id: 'mega-auction', label: 'Auctions', icon: Gavel },
            { id: 'mega-live', label: 'Mega Live', icon: Radio },
            { id: 'bundles', label: 'Bundles', icon: Package },
            { id: 'saved', label: `Saved (${wishlistIds.length})`, icon: Bookmark },
            { id: 'rewards', label: 'VIP & Orders', icon: Award },
            ...(isSeller || isAffiliate
              ? [{ id: 'seller-hub', label: 'Seller & Affiliate', icon: Store }]
              : []),
            ...(isDispatcher
              ? [{ id: 'delivery-portal', label: 'Kogi Dispatch', icon: MapPin }]
              : []),
            ...(currentUser
              ? [{ id: 'account-settings', label: 'Account', icon: Settings }]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSetActiveTab(tab.id as StorefrontTab)}
                className={`relative flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 ${
                  active ? 'text-[#ff9d52]' : 'text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#ff6b00]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* FLASH SALES SLOW MOVING MARQUEE SECTION */}
        {activeTab === 'for-you' && flashSaleProducts.length > 0 && (
          <section className="space-y-0">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0a1d4e] via-[#132b6b] to-[#0a1d4e] px-4 py-2">
              <div className="flex items-center gap-2.5">
                <Flame className="h-4 w-4 text-[#ff6b00]" />
                <span className="font-display text-sm sm:text-base font-bold text-white">
                  Mega Rush · Live Flash Sales
                </span>
                <span className="text-xs text-slate-300 hidden sm:inline">
                  · Kogi Pay-on-Delivery &amp; Verified Bank Transfer
                </span>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#ff9d52]">{flashTick}</span>
            </div>

            <div className="flash-marquee-wrapper relative overflow-hidden rounded-b-2xl border border-t-0 border-white/15 bg-[#040c24] py-3">
              <div className="flash-marquee-track gap-3 px-4">
                {[...flashSaleProducts, ...flashSaleProducts].map((item, idx) => {
                  const discountPct =
                    item.originalPrice && item.originalPrice > item.price
                      ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)
                      : 15;
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      className="flex w-[240px] shrink-0 items-center gap-2.5 rounded-xl border border-white/15 bg-[#0a1d4e] p-2 transition hover:border-[#ff6b00]"
                    >
                      <button
                        type="button"
                        data-no-white-hover="true"
                        onClick={() => onSelectProduct(item)}
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-lg"
                      >
                        <ProductArtwork
                          artworkType={item.artworkType}
                          imageUrl={item.imageUrl}
                          alt={item.name}
                          className="h-full w-full"
                        />
                      </button>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-[#ff9d52]">
                            -{discountPct}% FLASH
                          </span>
                          <span className="text-[9px] text-slate-400">{item.stock} left</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(item)}
                          className="block w-full truncate rounded px-0.5 text-left text-xs font-semibold text-white"
                        >
                          {item.name}
                        </button>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-xs font-bold text-white">
                            {formatNairaCompact(item.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddToCart(item.id, 1)}
                            className="rounded-md bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            Order
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* TAB: FOR YOU (PHASE 1 MARKETPLACE HOMEPAGE) */}
        {activeTab === 'for-you' && (
          <div className="space-y-6">
            {/* Automatic Promotional Hero Slider + Department Quick Sidebar */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="hidden lg:flex lg:col-span-3 flex-col justify-between rounded-2xl border border-white/15 bg-[#0a1d4e] p-3.5">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#ff9d52] px-2 pb-1">
                    Shop Departments
                  </div>
                  {activeCategories.slice(0, 8).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.name);
                        setSelectedSubcategory('All');
                        onSetActiveTab('categories');
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#ff6b00] hover:text-white transition"
                    >
                      <span className="truncate">{cat.name}</span>
                      <ChevronRight className="h-3.5 w-3.5 opacity-70" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onSetActiveTab('categories')}
                  className="mt-2 rounded-xl border border-white/15 bg-[#061233] py-2 text-xs font-bold text-[#ff9d52]"
                >
                  View All Categories
                </button>
              </div>

              <div
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                className="lg:col-span-9 relative overflow-hidden rounded-2xl border border-white/15 bg-[#0a1d4e] shadow-2xl"
              >
                <div className="relative h-[300px] sm:h-[360px] lg:h-[390px] w-full">
                  {HERO_SLIDES.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className={`absolute inset-0 transition-opacity duration-700 ${
                        idx === heroSlideIdx
                          ? 'opacity-100 z-10'
                          : 'opacity-0 z-0 pointer-events-none'
                      }`}
                    >
                      <img
                        src={slide.imageUrl}
                        alt={slide.alt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center"
                      />

                      {slide.showTextOverlay && (
                        <>
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#061233]/92 via-[#0a1d4e]/55 to-transparent" />
                          <div className="relative z-10 flex h-full max-w-xl flex-col justify-center p-6 sm:p-10 space-y-4">
                            <h2
                              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1]"
                              style={{ textWrap: 'balance' }}
                            >
                              {slide.title} <br />
                              <span className="text-[#ff6b00]">{slide.highlight}</span>
                            </h2>
                            <p className="text-sm sm:text-base text-slate-200 max-w-sm">
                              {slide.subtitle}
                            </p>
                            <div className="pt-1 flex flex-wrap gap-2.5">
                              <button
                                type="button"
                                onClick={() => onSetActiveTab('categories')}
                                className="inline-flex items-center gap-2 rounded-xl bg-[#ff6b00] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(255,107,0,0.35)]"
                              >
                                <span>{slide.ctaLabel}</span>
                                <ArrowRight className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onSetActiveTab('promos')}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#061233]/80 px-4 py-2.5 text-sm font-bold text-white"
                              >
                                <Tag className="h-4 w-4 text-[#ff6b00]" />
                                <span>Hot Deals</span>
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setHeroLiked((prev) => !prev)}
                    aria-label="Favorite featured collection"
                    className={`absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md ${
                      heroLiked
                        ? 'border-[#ff6b00] bg-[#ff6b00] text-white'
                        : 'border-white/25 bg-[#061233]/65 text-white'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${heroLiked ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setHeroSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                    }
                    aria-label="Previous hero slide"
                    className="absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#061233]/75 text-white backdrop-blur-md"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                    aria-label="Next hero slide"
                    className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#061233]/75 text-white backdrop-blur-md"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 rounded-full bg-[#061233]/75 px-3 py-1.5 backdrop-blur-md">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setHeroSlideIdx(idx)}
                        aria-label={`Go to slide ${idx + 1}: ${currentSlide.id}`}
                        className={`h-2 rounded-full transition-all ${
                          idx === heroSlideIdx ? 'w-7 bg-[#ff6b00]' : 'w-2 bg-white/40'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Active Admin Ad Banner Strip */}
            {adBanners.some((b) => b.isActive) && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {adBanners
                  .filter((b) => b.isActive)
                  .slice(0, 2)
                  .map((banner) => (
                    <div
                      key={banner.id}
                      className="rounded-2xl border border-white/15 bg-gradient-to-r from-[#0e2666] to-[#061233] p-4 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-[#ff9d52]">
                          Featured Campaign
                        </span>
                        <h3 className="font-display text-base font-bold text-white">
                          {banner.title}
                        </h3>
                        <p className="text-xs text-slate-300">{banner.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSetActiveTab('promos')}
                        className="rounded-xl bg-[#ff6b00] px-3.5 py-2 text-xs font-bold text-white shrink-0"
                      >
                        {banner.ctaLabel || 'Shop'}
                      </button>
                    </div>
                  ))}
              </section>
            )}

            {/* All Admin-Managed Homepage Sections */}
            {orderedHomepageSections.map((sec) => renderSectionBlock(sec))}
          </div>
        )}

        {/* TAB: ALL PRODUCTS + CATEGORY/SUBCATEGORY + PAGINATION */}
        {activeTab === 'categories' && (
          <section className="space-y-5">
            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Explore Mega Store</h2>
                  <p className="text-xs text-slate-300">
                    {filteredProducts.length} real items · Naira (₦) pricing · Pay-on-Delivery
                    across Kogi State
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedBrand}
                    onChange={(e) => setSelectedBrand(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-xs text-white"
                  >
                    {brands.map((b) => (
                      <option key={b} value={b}>
                        Brand: {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value={0}>Any Rating</option>
                    <option value={4}>4★ &amp; Up</option>
                    <option value={4.5}>4.5★ &amp; Up</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="featured">Featured</option>
                    <option value="popular">Best Selling</option>
                    <option value="price-asc">Lowest Price</option>
                    <option value="price-desc">Highest Price</option>
                    <option value="rating">Top Rated</option>
                  </select>
                  <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#ff6b00]"
                    />
                    <span>In Stock</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryFilterList.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setSelectedSubcategory('All');
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        selectedCategory === cat
                          ? 'bg-[#ff6b00] text-white'
                          : 'border border-white/15 bg-[#061233] text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Max {formatNairaCompact(maxPrice)}</span>
                  <input
                    type="range"
                    min={1000}
                    max={maxCatalogCeiling}
                    step={5000}
                    value={Math.min(maxPrice, maxCatalogCeiling)}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="mega-range w-28 accent-[#ff6b00]"
                  />
                </div>
              </div>

              {subcategoryList.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                  <span className="text-[11px] text-slate-400 mr-1">Subcategory:</span>
                  {subcategoryList.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSelectedSubcategory(sub)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        selectedSubcategory === sub
                          ? 'bg-emerald-500 text-[#061233] font-bold'
                          : 'bg-[#061233] text-slate-300'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 space-y-5">
              {paginatedCatalogProducts.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-white">No products match your filters</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedSubcategory('All');
                      setSelectedBrand('All');
                      setMinRating(0);
                      setMaxPrice(maxCatalogCeiling);
                    }}
                    className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                  >
                    Reset Catalog Filters
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {paginatedCatalogProducts.map((product) => renderCompactCard(product))}
                  </div>

                  {/* Pagination */}
                  {totalCatalogPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10 text-xs">
                      <span className="text-slate-300">
                        Page {catalogPage} of {totalCatalogPages} ({filteredProducts.length} items)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={catalogPage <= 1}
                          onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                          className="rounded-lg border border-white/15 bg-[#061233] px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                        >
                          Prev
                        </button>
                        {Array.from({ length: totalCatalogPages }).map((_, i) => (
                          <button
                            key={i + 1}
                            type="button"
                            onClick={() => setCatalogPage(i + 1)}
                            className={`rounded-lg px-2.5 py-1.5 font-bold ${
                              catalogPage === i + 1
                                ? 'bg-[#ff6b00] text-white'
                                : 'bg-[#061233] text-slate-300'
                            }`}
                          >
                            {i + 1}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={catalogPage >= totalCatalogPages}
                          onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                          className="rounded-lg border border-white/15 bg-[#061233] px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {/* TAB: PROMOS & DEALS */}
        {activeTab === 'promos' && (
          <PromotionsShowcaseView
            products={products}
            promotions={promotions}
            activePromoCode={activePromoCode}
            onSelectProduct={onSelectProduct}
            onAddToCart={(id, qty) => onAddToCart(id, qty)}
            onApplyPromo={onApplyPromo}
            onToast={onToast}
          />
        )}

        {/* TAB: LIVE AUTOMATIC TRACKING */}
        {activeTab === 'track-order' && (
          <OrderTrackingView
            initialTrackingCode={activeTrackCode}
            userSuborders={suborders}
            liveRevision={liveRevision}
            onToast={onToast}
          />
        )}

        {/* TAB: MEGA TOGETHER (GROUP BUYING) */}
        {activeTab === 'mega-together' && (
          <MegaTogetherView
            groupBuys={groupBuys}
            products={products}
            currentUser={currentUser}
            onRefresh={onRefreshBootstrap}
            onClaimGroupOrder={onClaimGroupOrder}
            onToast={onToast}
          />
        )}

        {/* TAB: MEGA AUCTION */}
        {activeTab === 'mega-auction' && (
          <MegaAuctionView
            auctions={auctions}
            products={products}
            currentUser={currentUser}
            onRefresh={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* TAB: MEGA LIVE */}
        {activeTab === 'mega-live' && (
          <MegaLiveView
            liveSessions={liveSessions}
            products={products}
            currentUser={currentUser}
            onAddToCart={(id, qty) => onAddToCart(id, qty)}
            onRefresh={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* TAB: BUNDLES */}
        {activeTab === 'bundles' && (
          <section className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Curated Smart Bundles</h2>
              <p className="text-sm text-slate-300">
                3-item sets with automatic 20% savings and Kogi Pay-on-Delivery.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#ff6b00]/35 bg-[#0a1d4e] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Daily Commute Tech Pack
                    </h3>
                    <p className="text-xs text-slate-300">
                      Earbuds + 20,000mAh Pack + Tech Backpack
                    </p>
                  </div>
                  <span className="rounded-full bg-[#ff6b00] px-3 py-1 text-xs font-bold text-white">
                    Save 20%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {BUNDLE_ITEMS.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/10 bg-[#061233] p-2.5 text-center"
                    >
                      <ProductArtwork
                        artworkType={item.artworkType}
                        alt={item.label}
                        className="h-20 w-full rounded-lg"
                      />
                      <div className="mt-1.5 text-[11px] text-slate-200 truncate">{item.label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-2xl font-bold text-white">
                      {formatNaira(38000)}
                    </span>
                    <span className="text-sm text-slate-400 line-through">
                      {formatNaira(47500)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onAddBundleToCart}
                    className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-sm font-bold text-white"
                  >
                    Add Bundle to Cart
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Executive Studio Setup
                    </h3>
                    <p className="text-xs text-slate-300">
                      Apex Pro Smartwatch + Beats Studio3 + Perfume
                    </p>
                  </div>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                    Bestseller
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {products
                    .filter(
                      (p) =>
                        p.id === 'prod-apex-watch' ||
                        p.id === 'prod-beats-studio' ||
                        p.id === 'prod-velvet-noir'
                    )
                    .map((item) => renderCompactCard(item))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB: SAVED WISHLIST */}
        {activeTab === 'saved' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Saved Favorites</h2>
                <p className="text-sm text-slate-300">{savedProducts.length} saved items</p>
              </div>
            </div>
            {savedProducts.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-12 text-center space-y-3">
                <p className="text-base font-semibold text-white">Your wishlist is empty</p>
                <button
                  type="button"
                  onClick={() => onSetActiveTab('for-you')}
                  className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                >
                  Browse Recommendations
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {savedProducts.map((product) => renderCompactCard(product))}
              </div>
            )}
          </section>
        )}

        {/* TAB: VIP MEMBERSHIP, REWARDS CHALLENGES & ORDERS */}
        {activeTab === 'rewards' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Loyalty Wallet & Challenges */}
              <div className="lg:col-span-5 space-y-4 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-white">
                    {currentUser?.vipTier || 'Bronze'} Rewards Wallet
                  </h2>
                  <Crown className="h-5 w-5 text-[#ff6b00]" />
                </div>
                <div className="font-display text-3xl font-bold text-white tabular-nums">
                  {rewardsPoints.toLocaleString()} <span className="text-sm font-normal">pts</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#040c24]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ff6b00] to-amber-400"
                    style={{ width: `${loyaltyProgress}%` }}
                  />
                </div>
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-xs font-bold text-[#ff9d52]">Active Challenges</div>
                  {challenges.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between rounded-xl bg-[#061233] p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{ch.title}</div>
                        <div className="text-[11px] text-slate-400">{ch.description}</div>
                      </div>
                      <span className="font-bold text-emerald-400 shrink-0">
                        +{ch.pointsReward} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Orders & Tracking */}
              <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">My Orders</h3>
                  <button
                    type="button"
                    onClick={() => handleTrackShortcut()}
                    className="rounded bg-[#ff6b00]/20 px-2.5 py-1 text-xs font-semibold text-[#ff9d52]"
                  >
                    Open Live Tracker
                  </button>
                </div>
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#061233] p-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          avatarUrl={currentUser?.avatarUrl}
                          name={order.customerName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono-num font-bold text-white">#{order.id}</span>
                            <span className="text-slate-300">· {order.kogiZone}</span>
                            {order.deliveryOtp && (
                              <span className="rounded bg-[#ff6b00]/20 px-1.5 py-0.5 text-[10px] font-mono-num text-[#ff9d52]">
                                OTP: {order.deliveryOtp}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-md">
                            {order.items.map((i) => i.name).join(', ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono-num text-sm font-bold text-white">
                          {formatNaira(order.total)}
                        </span>
                        <span className="rounded-md bg-[#0a1d4e] px-2.5 py-1 text-[11px] font-semibold text-[#ff9d52]">
                          {order.status}
                        </span>
                        {order.trackingCode && (
                          <button
                            type="button"
                            onClick={() => handleTrackShortcut(order.trackingCode)}
                            className="rounded-lg bg-[#ff6b00] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Track
                          </button>
                        )}
                        <OrderInvoiceButton order={order} onToast={onToast} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* VIP Membership Packages */}
            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Mega VIP Membership Packages
                </h3>
                <p className="text-xs text-slate-300">
                  Unlock automatic discounts, priority Kogi delivery, and 3x rewards points.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {vipPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-2xl border border-white/15 bg-[#061233] p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-bold text-white">
                          {pkg.name}
                        </span>
                        <span className="font-mono-num text-lg font-bold text-[#ff9d52]">
                          {formatNaira(pkg.price)}
                        </span>
                      </div>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {pkg.benefits.map((b) => (
                          <li key={b}>✓ {b}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSubscribeVip(pkg.id)}
                      className="w-full rounded-xl bg-[#ff6b00] py-2 text-xs font-bold text-white"
                    >
                      {currentUser?.vipSubscriptionPlan === pkg.id
                        ? 'Active VIP Plan'
                        : `Activate ${pkg.name}`}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB: SELLER & AFFILIATE HUB */}
        {activeTab === 'seller-hub' && currentUser && (
          <SellerAffiliateHub
            currentUser={currentUser}
            products={products}
            orders={orders}
            suborders={suborders}
            orderMessages={orderMessages}
            sellerInbox={sellerInbox}
            settings={settings}
            onUploadProduct={onUploadProduct}
            onDeleteProduct={onDeleteProduct}
            onUpdateOrderStatus={onUpdateOrderStatus}
            onMarkOrderMessageRead={onMarkOrderMessageRead}
            onPayAffiliateFee={onPayAffiliateFee}
            onCopyAffiliateLink={onCopyAffiliateLink}
            onUserUpdated={onUserUpdated}
            onRefreshBootstrap={onRefreshBootstrap}
            onOpenSellerStorefront={onOpenSellerStorefront}
            onToast={onToast}
          />
        )}

        {/* TAB: KOGI DISPATCH PORTAL */}
        {activeTab === 'delivery-portal' && (
          <DeliveryPortalView
            orders={orders}
            suborders={suborders}
            onUpdateStatus={onUpdateOrderStatus}
            onRefresh={onRefreshBootstrap}
            onToast={onToast}
          />
        )}

        {/* TAB: ACCOUNT SETTINGS & VERIFICATION */}
        {activeTab === 'account-settings' && currentUser && (
          <AccountSettingsView
            currentUser={currentUser}
            priceAlerts={priceAlerts}
            orders={orders}
            notifications={notifications}
            configStatus={configStatus}
            onUserUpdated={onUserUpdated}
            onRefresh={onRefreshBootstrap}
            onTrackOrder={(code) => handleTrackShortcut(code)}
            onToast={onToast}
          />
        )}

        {/* TAB: INDEPENDENT SELLER STOREFRONT */}
        {activeTab === 'seller-storefront' && activeSellerStoreId && (
          <SellerStorefrontView
            sellerId={activeSellerStoreId}
            currentUser={currentUser}
            followedSellerIds={followedSellerIds}
            onToggleFollowSeller={onToggleFollowSeller}
            onSelectProduct={onSelectProduct}
            onAddToCart={(id, qty) => onAddToCart(id, qty)}
            onToast={onToast}
          />
        )}

        {/* PHASE 1: NEWSLETTER BAR + COMPREHENSIVE MARKETPLACE FOOTER */}
        <footer className="mt-10 rounded-2xl border border-white/15 bg-[#040c24] p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center border-b border-white/10 pb-6">
            <div className="lg:col-span-6 space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
                <Mail className="h-4 w-4" />
                <span>Mega Store Nigeria Insider Alerts</span>
              </div>
              <h3 className="font-display text-lg font-bold text-white">
                Subscribe for Flash Sales, Coupons &amp; Restock Drops
              </h3>
              <p className="text-xs text-slate-300">
                Get verified promo codes, seasonal markdown alerts, and same-day Kogi deals in your
                inbox.
              </p>
            </div>
            <form
              onSubmit={handleNewsletterSubscribe}
              className="lg:col-span-6 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="email"
                required
                value={nlEmail}
                onChange={(e) => setNlEmail(e.target.value)}
                placeholder="Enter your email address..."
                className="flex-1 rounded-xl border border-white/15 bg-[#0a1d4e] px-4 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
              />
              <button
                type="submit"
                disabled={nlSubmitting}
                className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-xs font-bold text-white shrink-0"
              >
                {nlSubmitting ? 'Subscribing...' : 'Subscribe Free'}
              </button>
            </form>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs">
            <div className="space-y-2">
              <div className="font-display font-bold text-white uppercase tracking-wider text-[11px]">
                Customer Service
              </div>
              <ul className="space-y-1.5 text-slate-300">
                <li>
                  <button
                    type="button"
                    onClick={() => handleTrackShortcut()}
                    className="hover:text-[#ff9d52]"
                  >
                    Track My Order
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(true)}
                    className="hover:text-[#ff9d52]"
                  >
                    Help &amp; Support Centre
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setShowCookieModal(true)}
                    className="hover:text-[#ff9d52]"
                  >
                    Cookie Preferences
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <div className="font-display font-bold text-white uppercase tracking-wider text-[11px]">
                Departments
              </div>
              <ul className="space-y-1.5 text-slate-300">
                {activeCategories.slice(0, 4).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(c.name);
                        onSetActiveTab('categories');
                      }}
                      className="hover:text-[#ff9d52]"
                    >
                      {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <div className="font-display font-bold text-white uppercase tracking-wider text-[11px]">
                Earn &amp; Sell
              </div>
              <ul className="space-y-1.5 text-slate-300">
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      currentUser ? onSetActiveTab('seller-hub') : onOpenAuth('register')
                    }
                    className="hover:text-[#ff9d52]"
                  >
                    Sell on Mega Store (0% Upload Fee)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      currentUser ? onSetActiveTab('seller-hub') : onOpenAuth('register')
                    }
                    className="hover:text-[#ff9d52]"
                  >
                    Affiliate Partner Network
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onSetActiveTab('rewards')}
                    className="hover:text-[#ff9d52]"
                  >
                    VIP Rewards &amp; Points
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <div className="font-display font-bold text-white uppercase tracking-wider text-[11px]">
                Payment &amp; Delivery
              </div>
              <div className="text-slate-300 space-y-1">
                <div>Pay on Delivery (Kogi State)</div>
                <div>Paystack Cards &amp; USSD (NGN)</div>
                <div>Admin-Verified Bank Transfer</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[11px] text-slate-400">
            <span>© {new Date().getFullYear()} Mega Store Nigeria · Shop Smart. Live Better.</span>
            {isOwner && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="text-emerald-300 font-semibold hover:underline"
              >
                Open Owner Admin Panel
              </button>
            )}
          </div>
        </footer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex md:hidden items-center justify-around border-t border-white/15 bg-[#040c24]/95 px-2 py-2 backdrop-blur-md">
        <button
          type="button"
          onClick={() => onSetActiveTab('for-you')}
          className={`flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] ${
            activeTab === 'for-you' ? 'text-[#ff6b00]' : 'text-slate-300'
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab('categories')}
          className={`flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] ${
            activeTab === 'categories' ? 'text-[#ff6b00]' : 'text-slate-300'
          }`}
        >
          <Compass className="h-4 w-4" />
          <span>Shop</span>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab('promos')}
          className="flex items-center gap-1 rounded-full bg-[#ff6b00] px-3 py-1.5 text-[11px] font-bold text-white"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>Deals</span>
        </button>
        <button
          type="button"
          onClick={() => handleTrackShortcut()}
          className={`flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] ${
            activeTab === 'track-order' ? 'text-[#ff6b00]' : 'text-slate-300'
          }`}
        >
          <Truck className="h-4 w-4" />
          <span>Track</span>
        </button>
        <button
          type="button"
          onClick={() =>
            currentUser
              ? onSetActiveTab(isSeller || isAffiliate ? 'seller-hub' : 'account-settings')
              : onOpenAuth('login')
          }
          className="flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] text-slate-200"
        >
          <Store className="h-4 w-4" />
          <span>{currentUser ? 'Account' : 'Sign In'}</span>
        </button>
      </nav>

      {/* Compare Modal */}
      <ProductCompareModal
        open={compareOpen}
        products={comparedProducts}
        onClose={() => setCompareOpen(false)}
        onRemoveCompare={onToggleCompare}
        onAddToCart={(id, qty) => onAddToCart(id, qty)}
      />

      {/* Footer Cookie Preferences Modal */}
      {showCookieModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Cookie className="h-5 w-5 text-[#ff6b00]" />
                <span>Cookie &amp; Privacy Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setShowCookieModal(false)}
                className="rounded p-1 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3">
                <span className="font-bold text-white">Essential Session Cookies</span>
                <span className="text-emerald-400 font-bold">Always Active</span>
              </div>
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3 cursor-pointer">
                <span className="font-bold text-white">Analytics Cookies</span>
                <input
                  type="checkbox"
                  checked={cookieAnalytics}
                  onChange={(e) => setCookieAnalytics(e.target.checked)}
                  className="h-4 w-4 accent-[#ff6b00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3 cursor-pointer">
                <span className="font-bold text-white">Promotional Offers</span>
                <input
                  type="checkbox"
                  checked={cookieMarketing}
                  onChange={(e) => setCookieMarketing(e.target.checked)}
                  className="h-4 w-4 accent-[#ff6b00]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiRequest('/api/cookie-preferences', {
                  method: 'POST',
                  body: JSON.stringify({
                    essential: true,
                    analytics: cookieAnalytics,
                    marketing: cookieMarketing,
                  }),
                }).catch(() => {});
                setShowCookieModal(false);
                onToast('Cookie preferences saved.');
              }}
              className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white"
            >
              Save Cookie Preferences
            </button>
          </div>
        </div>
      )}

      {/* Footer Quick Customer Service Ticket Modal */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest('/api/support-tickets', {
                  method: 'POST',
                  body: JSON.stringify({
                    userName: supportName || currentUser?.fullName || 'Guest Customer',
                    userEmail: supportEmail || currentUser?.email || '',
                    subject: supportSubject,
                    category: 'Order Support',
                    message: supportMsg,
                  }),
                });
                setSupportSubject('');
                setSupportMsg('');
                setShowSupportModal(false);
                onToast('Support request sent! Our desk will contact you.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to send support ticket.');
              }
            }}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <HelpCircle className="h-5 w-5 text-[#ff6b00]" />
                <span>Customer Service Centre</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="rounded p-1 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={supportName}
              onChange={(e) => setSupportName(e.target.value)}
              placeholder="Your Name"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <input
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              placeholder="Your Email"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Subject (e.g. Tracking or Payment)"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={supportMsg}
              onChange={(e) => setSupportMsg(e.target.value)}
              placeholder="How can we assist you today?"
              className="w-full rounded-xl border border-white/15 bg-[#061233] p-3 text-xs text-white"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white"
            >
              Submit Support Request
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Flame,
  Gavel,
  Gift,
  GitCompare,
  Heart,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  MapPin,
  Mic,
  Package,
  Radio,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  TrendingUp,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { BUNDLE_ITEMS, HERO_SLIDES, MEGA_STORE_LOGO } from '../data/initialStoreData';
import {
  AuctionItem,
  GroupBuyCampaign,
  LiveSession,
  Order,
  OrderMessage,
  OrderStatus,
  PlatformSettings,
  PriceAlert,
  Product,
  RewardChallenge,
  SellerSummary,
  ServiceConfigStatus,
  StorefrontTab,
  UserAccount,
  VipPackage,
} from '../types/store';
import {
  AccountSettingsView,
  DeliveryPortalView,
  MegaAiVisualSearchView,
  MegaAuctionView,
  MegaLiveView,
  MegaTogetherView,
  ProductCompareModal,
  SellerStorefrontView,
} from './MarketplaceModules';
import { ProductArtwork } from './ProductArtwork';
import { SellerAffiliateHub } from './SellerAffiliateHub';
import { UserAvatar } from './UserAvatar';

interface StorefrontViewProps {
  products: Product[];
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
  onOpenAuth: (mode: 'login' | 'register' | 'forgot') => void;
  onLogout: () => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (productId: string, quantity?: number) => void;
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
  onToggleAiPrivacy: (consent: boolean) => Promise<void>;
  onUserUpdated: (user: UserAccount) => void;
  onRefreshBootstrap: () => Promise<void>;
  onClaimGroupOrder: (gb: GroupBuyCampaign) => void;
  onToast: (msg: string) => void;
  compareIds: string[];
  onToggleCompare: (productId: string) => void;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  products,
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
  onToggleAiPrivacy,
  onUserUpdated,
  onRefreshBootstrap,
  onClaimGroupOrder,
  onToast,
  compareIds,
  onToggleCompare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(3000);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating' | 'popular'>('featured');

  const [heroLiked, setHeroLiked] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [showStyleModal, setShowStyleModal] = useState(false);
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [trackOrderId, setTrackOrderId] = useState('MS-1050');
  const [styleTags, setStyleTags] = useState<string[]>([
    'Minimalist Tech',
    'Warm Fragrance',
    'Navy & Orange',
  ]);

  useEffect(() => {
    if (heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );
  const brands = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.brand)))],
    [products]
  );

  const flashSaleProducts = useMemo(() => products.filter((p) => p.isFlashSale), [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sellerName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesBrand = selectedBrand === 'All' || p.brand === selectedBrand;
      const matchesRating = p.rating >= minRating;
      const matchesPrice = p.price <= maxPrice;
      const matchesStock = !inStockOnly || p.stock > 0;
      return matchesSearch && matchesCat && matchesBrand && matchesRating && matchesPrice && matchesStock;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'popular') return [...list].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    return list;
  }, [products, searchQuery, selectedCategory, selectedBrand, minRating, maxPrice, inStockOnly, sortBy]);

  // 3-products-per-box showcase groups
  const showcaseClusters = useMemo(() => {
    const trending = [...products]
      .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0))
      .slice(0, 3);
    const bestRated = [...products].sort((a, b) => b.rating - a.rating).slice(0, 3);
    const newArrivals = [...products]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 3);
    return [
      { title: 'Trending & Best-Selling', badge: 'Hot in Kogi', items: trending },
      { title: 'Top-Rated Flagship Picks', badge: '4.8★+ Rated', items: bestRated },
      { title: 'Fresh Store Arrivals', badge: 'Just Added', items: newArrivals },
    ];
  }, [products]);

  const recentlyViewedProducts = useMemo(() => {
    const list = recentlyViewedIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return list.slice(0, 3);
  }, [recentlyViewedIds, products]);

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  const trackedOrder = useMemo(
    () => orders.find((o) => o.id.toLowerCase() === trackOrderId.trim().toLowerCase()) || null,
    [orders, trackOrderId]
  );

  const loyaltyProgress = Math.min(100, Math.round((rewardsPoints / 3000) * 100));
  const toggleStyleTag = (tag: string) => {
    setStyleTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const unreadSellerMsgs = currentUser
    ? orderMessages.filter((m) => m.recipientId === currentUser.id && !m.read).length
    : 0;

  const isSeller = currentUser?.role === 'seller' || currentUser?.role === 'both';
  const isAffiliate = currentUser?.role === 'affiliate' || currentUser?.role === 'both';
  const isDispatcher =
    currentUser?.role === 'delivery_agent' || currentUser?.id === 'owner';

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      onToast('Voice search is not supported in this browser — type or use Mega AI.');
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        start: () => void;
      };
      rec.lang = 'en-US';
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

  const dashboardButtonLabel = !currentUser
    ? 'Sign In'
    : currentUser.role === 'seller'
      ? 'Vendor Dashboard'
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
                AD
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
                ${product.price.toFixed(2)}
              </span>
              {product.originalPrice && (
                <span className="text-xs text-slate-400 line-through">
                  ${product.originalPrice.toFixed(2)}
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

  return (
    <div className="min-h-screen bg-[#061233] text-slate-100 pb-20 md:pb-12">
      {/* Slim Kogi State Delivery Strip */}
      <div className="border-b border-white/10 bg-[#040c24] px-4 py-1.5 text-[11px] text-slate-200">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-3.5 w-3.5 text-[#ff6b00]" />
            <span>
              <strong>{settings.heroAnnouncement}</strong> · Kogi Pay-on-Delivery &amp; Paystack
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
              onClick={() => setShowTrackModal(true)}
              className="rounded px-2 py-0.5 font-semibold text-[#ff9d52]"
            >
              Track Kogi Order
            </button>
          </div>
        </div>
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#061233]/98 backdrop-blur-md shadow-lg">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 sm:gap-5 px-4 py-3 sm:px-6">
          <button
            type="button"
            data-no-white-hover="true"
            onClick={() => {
              onSetActiveTab('for-you');
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="flex items-center rounded-xl bg-white px-3 py-1.5 shadow-md shrink-0 transition hover:scale-[1.02]"
          >
            <img
              src={MEGA_STORE_LOGO}
              alt="Mega Store — Shop Smart. Live Better."
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </button>

          {/* High-Contrast Desktop Product Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSetActiveTab('categories');
            }}
            className="hidden md:flex flex-1 max-w-2xl items-center gap-2"
          >
            <div className="relative flex-1 flex items-center rounded-full bg-white border-2 border-white focus-within:border-[#ff6b00] shadow-md overflow-hidden">
              <Search className="pointer-events-none ml-3.5 h-4 w-4 text-[#061233] shrink-0" />
              <input
                type="search"
                aria-label="Search Mega Store products"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim() && activeTab === 'for-you') {
                    onSetActiveTab('categories');
                  }
                }}
                placeholder="Search products, brands, sellers, deals..."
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

            <button
              type="button"
              onClick={() => onSetActiveTab('mega-ai')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ff6b00]/60 bg-[#ff6b00]/20 px-3.5 py-2 text-xs font-bold text-[#ff9d52] whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Mega AI</span>
            </button>
          </form>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onSetActiveTab('saved')}
              aria-label="Saved items"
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
                  <UserAvatar avatarUrl={currentUser.avatarUrl} name={currentUser.fullName} size="sm" />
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
        {/* Greeting + My Rewards Row */}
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
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowStyleModal(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0a1d4e] px-3 py-1 text-xs font-medium text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#ff6b00]" />
                  <span>Style Profile</span>
                  <span className="text-emerald-400 font-semibold tabular-nums">97% Match</span>
                </button>
                {currentUser && !currentUser.emailVerified && (
                  <button
                    type="button"
                    onClick={() => onSetActiveTab('account-settings')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200"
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
            { id: 'for-you', label: 'For You', icon: User },
            { id: 'categories', label: 'All Products', icon: LayoutGrid },
            { id: 'mega-ai', label: 'Mega AI & Visual', icon: Sparkles },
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
              ? [{ id: 'delivery-portal', label: 'Kogi Dispatch', icon: Truck }]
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

        {/* FLASH SALES SLOW RIGHT-TO-LEFT MOVING MARQUEE SECTION */}
        {activeTab === 'for-you' && flashSaleProducts.length > 0 && (
          <section className="space-y-0">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0a1d4e] via-[#132b6b] to-[#0a1d4e] px-4 py-2">
              <div className="flex items-center gap-2.5">
                <Flame className="h-4 w-4 text-[#ff6b00]" />
                <span className="font-display text-sm sm:text-base font-bold text-white">
                  Mega Rush · Flash Sales Live
                </span>
                <span className="text-xs text-slate-300 hidden sm:inline">
                  · Real photography deals · Pay on Delivery across Kogi State
                </span>
              </div>
              {isSeller && (
                <button
                  type="button"
                  onClick={() => onSetActiveTab('seller-hub')}
                  className="rounded-lg bg-[#ff6b00] px-3 py-1 text-xs font-bold text-white"
                >
                  + Post Flash Sale
                </button>
              )}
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
                      className="flex w-[225px] shrink-0 items-center gap-2.5 rounded-xl border border-white/15 bg-[#0a1d4e] p-2 transition hover:border-[#ff6b00]"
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
                            ${item.price.toFixed(0)}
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

        {/* TAB: FOR YOU */}
        {activeTab === 'for-you' && (
          <div className="space-y-7">
            {/* 5-IMAGE MOVING EXPLORE HERO CAROUSEL */}
            <section
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0a1d4e] shadow-2xl"
            >
              <div className="relative h-[300px] sm:h-[360px] lg:h-[400px] w-full">
                {HERO_SLIDES.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className={`absolute inset-0 transition-opacity duration-700 ${
                      idx === heroSlideIdx ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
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
                              onClick={() => onSetActiveTab('mega-ai')}
                              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#061233]/80 px-4 py-2.5 text-sm font-bold text-white"
                            >
                              <Sparkles className="h-4 w-4 text-[#ff6b00]" />
                              <span>Ask Mega AI</span>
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
            </section>

            {/* SPACIOUS 3-PRODUCTS-PER-BOX SHOWCASE CLUSTERS */}
            <section className="space-y-5">
              {showcaseClusters.map((cluster) => (
                <div
                  key={cluster.title}
                  className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base sm:text-lg font-bold text-white">
                      {cluster.title}
                    </h2>
                    <span className="rounded-md bg-[#ff6b00]/20 px-2.5 py-1 text-xs font-bold text-[#ff9d52]">
                      {cluster.badge}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {cluster.items.slice(0, 3).map((item) => renderCompactCard(item))}
                  </div>
                </div>
              ))}
            </section>

            {/* Verified Multi-Vendor Directory Strip */}
            <section className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Verified Mega Store Vendors
                </h3>
                <span className="text-xs text-slate-300">Click any vendor to visit their Storefront</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {sellers.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenSellerStorefront(s.id)}
                    className="flex items-center justify-between rounded-xl border border-white/15 bg-[#061233] p-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                        <Store className="h-3.5 w-3.5 text-[#ff6b00] shrink-0" />
                        <span className="truncate">{s.name}</span>
                        {s.verified && <BadgeCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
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

            {/* Split Row: Smart Bundle + Recently Viewed (3 compact items per box) */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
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
                    <span className="font-display text-xl font-bold text-white">$212.00</span>
                    <span className="text-xs text-slate-400 line-through">$265.00</span>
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

              <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">Recently Viewed</h3>
                  <button
                    type="button"
                    onClick={() => onSetActiveTab('categories')}
                    className="rounded px-2 py-0.5 text-xs font-medium text-slate-200"
                  >
                    View all
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {recentlyViewedProducts.map((item) => renderCompactCard(item))}
                </div>

                <button
                  type="button"
                  onClick={() => onSetActiveTab('categories')}
                  className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-[#061233] px-4 py-2 text-xs sm:text-sm font-medium text-white"
                >
                  <span className="mx-auto">Browse All Marketplace Products</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            {/* 3-Column Exclusive Perks Row */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="flex flex-col justify-between rounded-2xl border border-[#ff6b00]/30 bg-gradient-to-br from-[#0e2666] to-[#061233] p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff6b00]/25 text-[#ff6b00]">
                    <Tag className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-sm font-medium text-white">Your Exclusive Offer</span>
                </div>
                <div className="text-center space-y-1">
                  <div className="font-display text-2xl font-bold text-[#ff9d52]">Extra 15% Off</div>
                  <div className="text-xs text-slate-200">On orders above $100</div>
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
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ff6b00]/20 text-[#ff6b00]">
                    <Crown className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-sm font-medium text-white">
                    {currentUser?.vipTier || 'Bronze'} VIP Status
                  </span>
                </div>
                <div className="text-xs text-slate-300">
                  Earn 10 pts per $1 &amp; upgrade to Silver/Gold/Platinum VIP perks.
                </div>
                <div className="space-y-2">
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
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Gift className="h-4 w-4 text-[#ff6b00]" />
                    <span className="text-sm font-semibold text-white">Birthday Treat</span>
                  </div>
                  <p className="text-xs text-slate-300">Claim +250 Loyalty Points</p>
                  <button
                    type="button"
                    disabled={birthdayClaimed}
                    onClick={onClaimBirthday}
                    className={`rounded-xl border px-4 py-1.5 text-xs font-bold ${
                      birthdayClaimed
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300 cursor-default'
                        : 'border-[#ff6b00] bg-[#ff6b00] text-white'
                    }`}
                  >
                    {birthdayClaimed ? 'Claimed (+250 pts)' : 'Claim Now'}
                  </button>
                </div>
                <Crown className="h-12 w-12 text-[#ff6b00] shrink-0" />
              </div>
            </section>
          </div>
        )}

        {/* TAB: ALL PRODUCTS + ADVANCED DISCOVERY */}
        {activeTab === 'categories' && (
          <section className="space-y-5">
            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Explore Mega Store</h2>
                  <p className="text-xs text-slate-300">
                    {filteredProducts.length} real items · Pay-on-Delivery across Kogi State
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
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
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
                  <span>Max ${maxPrice}</span>
                  <input
                    type="range"
                    min={50}
                    max={3000}
                    step={50}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    className="mega-range w-28 accent-[#ff6b00]"
                  />
                </div>
              </div>
            </div>

            {/* Compact 3-per-row showcase layout inside boxed grid */}
            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4">
              {filteredProducts.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-white">No products match your filters</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedBrand('All');
                      setMinRating(0);
                      setMaxPrice(3000);
                    }}
                    className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                  >
                    Reset Catalog Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredProducts.map((product) => renderCompactCard(product))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB: MEGA AI & VISUAL SEARCH */}
        {activeTab === 'mega-ai' && (
          <MegaAiVisualSearchView
            products={products}
            currentUser={currentUser}
            configStatus={configStatus}
            onSelectProduct={onSelectProduct}
            onAddToCart={onAddToCart}
            onTogglePrivacy={onToggleAiPrivacy}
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
            onAddToCart={onAddToCart}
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
                    <span className="font-display text-2xl font-bold text-white">$212.00</span>
                    <span className="text-sm text-slate-400 line-through">$265.00</span>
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

              {/* Kogi State & Paystack Orders */}
              <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">My Orders</h3>
                  <button
                    type="button"
                    onClick={() => setShowTrackModal(true)}
                    className="rounded px-2 py-1 text-xs font-semibold text-[#ff9d52]"
                  >
                    Track by ID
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
                          <div className="flex items-center gap-2 text-xs">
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
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-num text-sm font-bold text-white">
                          ${order.total.toFixed(2)}
                        </span>
                        <span className="rounded-md bg-[#0a1d4e] px-2.5 py-1 text-[11px] font-semibold text-[#ff9d52]">
                          {order.status}
                        </span>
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
                          ${pkg.price.toFixed(2)}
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
            onOpenSellerStorefront={onOpenSellerStorefront}
            onToast={onToast}
          />
        )}

        {/* TAB: KOGI DISPATCH PORTAL */}
        {activeTab === 'delivery-portal' && (
          <DeliveryPortalView
            orders={orders}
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
            configStatus={configStatus}
            onUserUpdated={onUserUpdated}
            onRefresh={onRefreshBootstrap}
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
            onAddToCart={onAddToCart}
            onToast={onToast}
          />
        )}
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
          onClick={() => onSetActiveTab('mega-ai')}
          className="flex items-center gap-1 rounded-full bg-[#ff6b00] px-3 py-1.5 text-[11px] font-bold text-white"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Mega AI</span>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab('mega-together')}
          className={`flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] ${
            activeTab === 'mega-together' ? 'text-[#ff6b00]' : 'text-slate-300'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Group</span>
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
          <span>{currentUser ? 'Hub' : 'Sign In'}</span>
        </button>
      </nav>

      {/* Compare Modal */}
      <ProductCompareModal
        open={compareOpen}
        products={comparedProducts}
        onClose={() => setCompareOpen(false)}
        onRemoveCompare={onToggleCompare}
        onAddToCart={onAddToCart}
      />

      {/* Track Order Modal */}
      {showTrackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-[#ff6b00]" />
                <h3 className="font-display text-lg font-bold text-white">
                  Track Kogi State Delivery
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTrackModal(false)}
                className="rounded p-1 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={trackOrderId}
              onChange={(e) => setTrackOrderId(e.target.value)}
              placeholder="Enter Order ID (e.g. MS-1050)"
              className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2.5 text-sm font-mono-num text-white"
            />
            {trackedOrder ? (
              <div className="rounded-xl border border-white/15 bg-[#0a1d4e] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="font-mono-num font-bold text-white">#{trackedOrder.id}</span>
                  <span className="font-semibold text-[#ff9d52]">{trackedOrder.status}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-200">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{trackedOrder.kogiZone}</span>
                </div>
                <div className="text-slate-300">{trackedOrder.shippingAddress}</div>
                <div className="pt-2 border-t border-white/10 flex justify-between font-semibold text-white tabular-nums">
                  <span>Total ({trackedOrder.paymentMethod})</span>
                  <span>${trackedOrder.total.toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-300">
                No order found with ID &quot;{trackOrderId}&quot;.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Style Profile Modal */}
      {showStyleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#ff6b00]" />
                <h3 className="font-display text-lg font-bold text-white">Your Style Profile</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowStyleModal(false)}
                className="rounded p-1 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                'Minimalist Tech',
                'Warm Fragrance',
                'Navy & Orange',
                'Studio Audio',
                'Home Craft',
                'Digital Courses',
              ].map((tag) => {
                const active = styleTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleStyleTag(tag)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'bg-[#ff6b00] text-white'
                        : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowStyleModal(false)}
              className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-sm font-bold text-white"
            >
              Save Preferences
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

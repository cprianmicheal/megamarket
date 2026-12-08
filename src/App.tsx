import { useCallback, useEffect, useState } from 'react';
import { AdminPanelView } from './components/AdminPanelView';
import { AdsAnalyticsLoader } from './components/AdsAnalyticsLoader';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import {
  PolicyAgreementStage,
  ResourceLoadingStage,
  WelcomeSplashStage,
} from './components/EntryExperience';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontView } from './components/StorefrontView';
import { WelcomeAuthLanding, validateStrongPassword } from './components/WelcomeAuthLanding';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_HOMEPAGE_SECTIONS,
  INITIAL_PRODUCTS,
} from './data/initialStoreData';
import {
  apiRequest,
  getPersistedUser,
  savePersistedUser,
  setClientAdminToken,
  setClientUserToken,
} from './lib/api';
import { formatNaira } from './lib/currency';
import {
  AdBanner,
  AppMode,
  AuctionItem,
  CartItem,
  CategoryItem,
  DeliveryZone,
  FlashAnnouncement,
  GroupBuyCampaign,
  HomepageSectionConfig,
  LiveSession,
  MarketingIntegration,
  NotificationItem,
  Order,
  OrderMessage,
  OrderStatus,
  PlatformSettings,
  PolicyDocument,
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
} from './types/store';

interface BootstrapResponse {
  user: UserAccount | null;
  adminAuthenticated: boolean;
  activePolicy?: PolicyDocument | null;
  policyAccepted?: boolean;
  products: Product[];
  categories?: CategoryItem[];
  promotions?: PromotionCampaign[];
  homepageSections?: HomepageSectionConfig[];
  cart: CartItem[];
  wishlistIds: string[];
  orders: Order[];
  suborders?: SellerSuborder[];
  notifications?: NotificationItem[];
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
  deliveryZones?: DeliveryZone[];
  flashAnnouncements?: FlashAnnouncement[];
  adBanners?: AdBanner[];
  marketingIntegrations?: MarketingIntegration;
  settings: PlatformSettings;
  configStatus: ServiceConfigStatus;
}

function isHiddenAdminRoute(): boolean {
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    hash === '#cyprian' ||
    hash === '#/cyprian' ||
    hash.startsWith('#cyprian/') ||
    hash.startsWith('#/cyprian/') ||
    hash === '#admin' ||
    hash === '#/admin' ||
    hash.startsWith('#admin/') ||
    hash.startsWith('#/admin/') ||
    path === '/cyprian' ||
    path.startsWith('/cyprian/') ||
    path === '/admin' ||
    path.startsWith('/admin/') ||
    params.get('admin') === '1'
  );
}

export default function App() {
  const [appMode, setAppMode] = useState<AppMode>(() =>
    isHiddenAdminRoute() ? 'admin' : 'storefront'
  );
  const [splashDone, setSplashDone] = useState<boolean>(() => isHiddenAdminRoute());
  const [bootLoading, setBootLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(15);
  const [loadingStatus, setLoadingStatus] = useState('Preparing your shopping experience...');
  const [bootError, setBootError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => getPersistedUser());
  const [guestBrowsing, setGuestBrowsing] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ms_guest_browsing') === 'true';
    } catch {
      return false;
    }
  });

  const handleSetCurrentUser = useCallback((user: UserAccount | null) => {
    setCurrentUser(user);
    savePersistedUser(user);
    if (user) {
      setGuestBrowsing(false);
      try {
        localStorage.removeItem('ms_guest_browsing');
      } catch {
        // ignore
      }
    }
  }, []);

  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null);
  const [policyAccepted, setPolicyAccepted] = useState(false);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [promotions, setPromotions] = useState<PromotionCampaign[]>([]);
  const [homepageSections, setHomepageSections] = useState<HomepageSectionConfig[]>(
    DEFAULT_HOMEPAGE_SECTIONS
  );
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('ms_local_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ms_recently_viewed');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [orders, setOrders] = useState<Order[]>([]);
  const [suborders, setSuborders] = useState<SellerSuborder[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [orderMessages, setOrderMessages] = useState<OrderMessage[]>([]);
  const [groupBuys, setGroupBuys] = useState<GroupBuyCampaign[]>([]);
  const [auctions, setAuctions] = useState<AuctionItem[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const [sellers, setSellers] = useState<SellerSummary[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [followedSellerIds, setFollowedSellerIds] = useState<string[]>([]);
  const [sellerInbox, setSellerInbox] = useState<BootstrapResponse['sellerInbox']>([]);
  const [vipPackages, setVipPackages] = useState<VipPackage[]>([]);
  const [challenges, setChallenges] = useState<RewardChallenge[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [flashAnnouncements, setFlashAnnouncements] = useState<FlashAnnouncement[]>([]);
  const [adBanners, setAdBanners] = useState<AdBanner[]>([]);
  const [marketingIntegrations, setMarketingIntegrations] = useState<MarketingIntegration>({
    adsensePubId: '',
    adsenseSlotId: '',
    adsenseApproved: false,
    metaPixelId: '',
    ga4Id: '',
    gtmId: '',
  });
  const [settings, setSettings] = useState<PlatformSettings>({
    platformCommissionPct: 10,
    affiliateActivationFee: 5000,
    heroAnnouncement: 'Delivery Before Pay Across Kogi State · Verified Multi-Vendor Marketplace',
    bankTransferBank: 'Access Bank Nigeria',
    bankTransferAccountName: 'Mega Store Nigeria Ltd',
    bankTransferAccountNumber: '0123456789',
  });
  const [configStatus, setConfigStatus] = useState<ServiceConfigStatus>({
    resendConfigured: false,
    paystackConfigured: false,
    geminiConfigured: false,
  });

  const [liveRevision, setLiveRevision] = useState(0);
  const [activeTab, setActiveTab] = useState<StorefrontTab>('for-you');
  const [activeSellerStoreId, setActiveSellerStoreId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [activePromoCode, setActivePromoCode] = useState<string | null>(null);
  const [activeAffiliateCode, setActiveAffiliateCode] = useState<string | null>(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    return ref ? ref.toUpperCase() : null;
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [urlResetToken, setUrlResetToken] = useState<string | null>(null);
  const [urlNewPassword, setUrlNewPassword] = useState('');
  const [urlResetSaving, setUrlResetSaving] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3500);
  }, []);

  const applyBootstrapData = useCallback(
    (data: BootstrapResponse) => {
      if (data.user) {
        handleSetCurrentUser(data.user);
      } else {
        const persisted = getPersistedUser();
        if (!persisted) {
          setCurrentUser(null);
        }
      }
      setAdminAuthenticated(data.adminAuthenticated);
      if (data.activePolicy !== undefined) {
        setActivePolicy(data.activePolicy);
      }
      if (typeof data.policyAccepted === 'boolean') {
        setPolicyAccepted(data.policyAccepted);
      }
      setProducts(data.products);
      if (data.categories) setCategories(data.categories);
      if (data.promotions) setPromotions(data.promotions);
      if (data.homepageSections) setHomepageSections(data.homepageSections);
      if (Array.isArray(data.cart) && (data.user || data.cart.length > 0)) {
        setCart(data.cart);
      }
      setWishlistIds(data.wishlistIds);
      setOrders(data.orders);
      if (data.suborders) setSuborders(data.suborders);
      if (data.notifications) setNotifications(data.notifications);
      setOrderMessages(data.orderMessages);
      setGroupBuys(data.groupBuys);
      setAuctions(data.auctions);
      setLiveSessions(data.liveSessions);
      setSellers(data.sellers);
      setPriceAlerts(data.priceAlerts);
      setFollowedSellerIds(data.followedSellerIds);
      setSellerInbox(data.sellerInbox);
      setVipPackages(data.vipPackages);
      setChallenges(data.challenges);
      if (data.deliveryZones) setDeliveryZones(data.deliveryZones);
      if (data.flashAnnouncements) setFlashAnnouncements(data.flashAnnouncements);
      if (data.adBanners) setAdBanners(data.adBanners);
      if (data.marketingIntegrations) setMarketingIntegrations(data.marketingIntegrations);
      setSettings(data.settings);
      setConfigStatus(data.configStatus);
    },
    [handleSetCurrentUser]
  );

  const refreshBootstrap = useCallback(async (): Promise<void> => {
    const data = await apiRequest<BootstrapResponse>('/api/bootstrap', {
      useAdminToken: isHiddenAdminRoute(),
    });
    applyBootstrapData(data);
  }, [applyBootstrapData]);

  const runInit = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    setLoadingProgress(15);
    setLoadingStatus('Preparing your shopping experience...');

    try {
      const params = new URLSearchParams(window.location.search);
      const verifyToken = params.get('verifyToken');
      const resetToken = params.get('resetToken');
      const paystackRef = params.get('paystack_ref');
      const sellerParam = params.get('seller');
      const groupParam = params.get('group');
      const trackParam = params.get('track');

      if (sellerParam) {
        setActiveSellerStoreId(sellerParam);
        setActiveTab('seller-storefront');
      } else if (groupParam) {
        setActiveTab('mega-together');
      } else if (trackParam) {
        setActiveTab('track-order');
      }

      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      }

      setLoadingProgress(35);
      setLoadingStatus('Checking authentication & marketplace session...');

      if (verifyToken) {
        try {
          const res = await apiRequest<{ verified: boolean; user: UserAccount }>(
            '/api/auth/verify-email',
            {
              method: 'POST',
              body: JSON.stringify({ token: verifyToken }),
            }
          );
          handleSetCurrentUser(res.user);
          showToast('Email address verified successfully!');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Email verification link expired.');
        }
        params.delete('verifyToken');
      }

      if (resetToken) {
        setUrlResetToken(resetToken);
        params.delete('resetToken');
      }

      if (paystackRef) {
        try {
          const res = await apiRequest<{
            paid: boolean;
            orderId: string;
            verification?: { error?: string };
          }>(`/api/payments/paystack/verify/${encodeURIComponent(paystackRef)}`);
          if (res.paid) {
            showToast(`Paystack payment confirmed for Order #${res.orderId}!`);
          } else {
            showToast(res.verification?.error || 'Paystack payment not yet verified.');
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to verify Paystack payment.');
        }
        params.delete('paystack_ref');
        params.delete('order_id');
      }

      if (verifyToken || resetToken || paystackRef) {
        const nextQuery = params.toString();
        window.history.replaceState(
          null,
          '',
          window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash
        );
      }

      setLoadingProgress(65);
      setLoadingStatus('Loading customer policies & store settings...');

      const policyRes = await apiRequest<{ policy: PolicyDocument | null; accepted: boolean }>(
        '/api/policies/active'
      );
      setActivePolicy(policyRes.policy);
      setPolicyAccepted(Boolean(policyRes.accepted));

      setLoadingProgress(90);
      setLoadingStatus('Syncing Mega Store catalog & account data...');

      await refreshBootstrap();

      setLoadingProgress(100);
      setLoadingStatus('Ready.');
    } catch (err) {
      console.warn('[MegaStore] Server sync issue during boot, applying local store data:', err);
      setBootError(null);
      setPolicyAccepted(true);
      try {
        await refreshBootstrap();
      } catch {
        // Safe fallback
      }
    } finally {
      setBootLoading(false);
    }
  }, [handleSetCurrentUser, refreshBootstrap, showToast]);

  useEffect(() => {
    runInit();
  }, [runInit]);

  // Sync admin route hash/path
  useEffect(() => {
    const syncRoute = () => {
      const admin = isHiddenAdminRoute();
      setAppMode(admin ? 'admin' : 'storefront');
      if (admin) {
        setSplashDone(true);
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  // Real-time WebSocket updates for live tracking and notifications
  useEffect(() => {
    if (bootLoading) return;
    let ws: WebSocket | null = null;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onerror = () => {};
      ws.onclose = () => {};
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'shipment:updated' || msg.type === 'gps:update') {
            setLiveRevision((r) => r + 1);
          } else if (msg.type === 'notification:new') {
            setLiveRevision((r) => r + 1);
            if (msg.notification) {
              setNotifications((prev) => [msg.notification, ...prev.slice(0, 49)]);
            }
          }
        } catch {
          // ignore malformed messages
        }
      };
    } catch {
      // fallback polling works silently
    }
    return () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [bootLoading]);

  const handleOpenAdminPanel = useCallback(async () => {
    window.location.hash = '#/cyprian';
    setAppMode('admin');
    setSplashDone(true);
    if (currentUser?.id === 'owner') {
      try {
        const res = await apiRequest<{ ok: boolean; adminToken?: string }>(
          '/api/admin/unlock-session',
          { method: 'POST' }
        );
        if (res.adminToken) {
          setClientAdminToken(res.adminToken);
          setAdminAuthenticated(true);
        }
      } catch {
        // Owner can still enter password in gate
      }
    }
    refreshBootstrap().catch(() => {});
  }, [currentUser, refreshBootstrap]);

  const syncCartWithServer = async (nextCart: CartItem[]) => {
    setCart(nextCart);
    try {
      localStorage.setItem('ms_local_cart', JSON.stringify(nextCart));
    } catch {
      // ignore
    }
    if (!currentUser) return;
    try {
      await apiRequest('/api/cart', {
        method: 'PUT',
        body: JSON.stringify({ items: nextCart }),
      });
    } catch {
      // keep optimistic cart
    }
  };

  const handleToggleWishlist = async (id: string) => {
    if (!currentUser) {
      setWishlistIds((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
      );
      showToast('Updated Wishlist');
      return;
    }
    try {
      const res = await apiRequest<{ wishlistIds: string[] }>('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: id }),
      });
      setWishlistIds(res.wishlistIds);
      showToast(res.wishlistIds.includes(id) ? 'Saved to Wishlist' : 'Removed from Wishlist');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update wishlist.');
    }
  };

  const handleAddToCart = async (
    productId: string,
    quantity = 1,
    selectedColor?: string,
    selectedSize?: string
  ) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const existing = cart.find(
      (i) =>
        i.productId === productId &&
        !i.savedForLater &&
        (i.selectedColor || '') === (selectedColor || '') &&
        (i.selectedSize || '') === (selectedSize || '')
    );
    const nextCart = existing
      ? cart.map((i) =>
          i === existing ? { ...i, quantity: i.quantity + quantity } : i
        )
      : [
          ...cart,
          {
            productId,
            quantity,
            savedForLater: false,
            selectedColor,
            selectedSize,
          },
        ];
    await syncCartWithServer(nextCart);
    showToast(`Added ${product.name} to cart`);
  };

  const handleAddBundleToCart = async () => {
    const firstProd = products[0];
    if (firstProd) {
      await handleAddToCart(firstProd.id, 1);
    }
    showToast('Smart Bundle added to your cart');
    setCartOpen(true);
  };

  const handleUpdateCartQty = async (productId: string, delta: number) => {
    const nextCart = cart
      .map((item) =>
        item.productId === productId && !item.savedForLater
          ? { ...item, quantity: item.quantity + delta }
          : item
      )
      .filter((item) => item.quantity > 0);
    await syncCartWithServer(nextCart);
  };

  const handleToggleSavedForLater = async (productId: string) => {
    const nextCart = cart.map((item) =>
      item.productId === productId ? { ...item, savedForLater: !item.savedForLater } : item
    );
    await syncCartWithServer(nextCart);
  };

  const handleRemoveCartItem = async (productId: string) => {
    const nextCart = cart.filter((item) => item.productId !== productId);
    await syncCartWithServer(nextCart);
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setRecentlyViewedIds((prev) => {
      const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8);
      try {
        localStorage.setItem('ms_recently_viewed', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleToggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) {
        showToast('Maximum 3 products can be compared at once.');
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleApplyPromo = async (code: string | null) => {
    if (!code) {
      setActivePromoCode(null);
      return;
    }
    const upper = code.trim().toUpperCase();
    try {
      const res = await apiRequest<{ valid: boolean; promotion?: { title?: string } }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: upper }),
        }
      );
      if (res.valid) {
        setActivePromoCode(upper);
        showToast(`Promo code ${upper} applied${res.promotion?.title ? ` — ${res.promotion.title}` : ''}`);
        return;
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid or expired promo code.');
      return;
    }
  };

  const handleClaimBirthday = async () => {
    if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/rewards/birthday', {
        method: 'POST',
      });
      handleSetCurrentUser(res.user);
      showToast('Birthday Treat claimed! +250 Rewards Points');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to claim birthday reward.');
    }
  };

  const handleSubscribeVip = async (packageId: string) => {
    if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/vip/subscribe', {
        method: 'POST',
        body: JSON.stringify({ packageId }),
      });
      handleSetCurrentUser(res.user);
      showToast(`VIP membership upgraded to ${res.user.vipTier}!`);
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'VIP activation failed.');
    }
  };

  const handlePlaceOrder = async (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    kogiZone: string;
    deliveryFee: number;
    address: string;
    paymentMethod: 'pay_on_delivery' | 'paystack' | 'bank_transfer';
    affiliateCode?: string;
    bankTransferRef?: string;
    bankTransferSender?: string;
    bankTransferProof?: string;
  }) => {
    const activeBag = cart.filter((c) => !c.savedForLater);
    if (activeBag.length === 0) return { order: null };

    try {
      const res = await apiRequest<{
        order: Order;
        paystackInit?: {
          configured: boolean;
          authorizationUrl?: string;
          error?: string;
        } | null;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          promoCode: activePromoCode || undefined,
          groupId: activeGroupId || undefined,
          items: activeBag.map((c) => ({ productId: c.productId, quantity: c.quantity })),
        }),
      });
      setActiveGroupId(null);
      await syncCartWithServer(cart.filter((c) => c.savedForLater));
      await refreshBootstrap();
      showToast(
        payload.paymentMethod === 'bank_transfer'
          ? `Order #${res.order.id} submitted! Transfer proof is awaiting admin verification.`
          : `Order #${res.order.id} placed!`
      );
      return { order: res.order, paystackInit: res.paystackInit };
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order submission failed.');
      return { order: null };
    }
  };

  const handleSaveProduct = async (
    product: Partial<Product> & { imageDataUrl?: string },
    isNew: boolean,
    existingId?: string
  ) => {
    const useAdmin = appMode === 'admin';
    try {
      if (isNew || !existingId) {
        await apiRequest('/api/products', {
          method: 'POST',
          useAdminToken: useAdmin,
          body: JSON.stringify(product),
        });
        showToast(`Published "${product.name}" to Mega Store`);
      } else {
        await apiRequest(`/api/products/${existingId}`, {
          method: 'PUT',
          useAdminToken: useAdmin,
          body: JSON.stringify(product),
        });
        showToast(`Updated "${product.name}"`);
      }
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiRequest(`/api/products/${id}`, {
        method: 'DELETE',
        useAdminToken: appMode === 'admin',
      });
      showToast('Product removed from Mega Store catalog');
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        useAdminToken: appMode === 'admin',
        body: JSON.stringify({ status }),
      });
      showToast(`Order #${orderId} updated to ${status}`);
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order status.');
    }
  };

  const handleMarkOrderMessageRead = async (msgId: string) => {
    try {
      await apiRequest(`/api/admin/order-messages/${msgId}/read`, {
        method: 'PATCH',
        useAdminToken: appMode === 'admin',
      });
      setOrderMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, read: true } : m)));
    } catch {
      // ignore
    }
  };

  const handlePayAffiliateFee = async (_userId: string) => {
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/affiliate/activate', {
        method: 'POST',
      });
      handleSetCurrentUser(res.user);
      showToast(`Affiliate commission fee (${formatNaira(settings.affiliateActivationFee)}) paid!`);
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Activation failed.');
    }
  };

  const handleCopyAffiliateLink = (code: string) => {
    const link = `${window.location.origin}/?ref=${code}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    showToast(`Copied affiliate link (${code})`);
  };

  const handleToggleFollowSeller = async (sellerId: string) => {
    if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/sellers/${sellerId}/follow`, {
        method: 'POST',
      });
      showToast(res.following ? 'Following seller store!' : 'Unfollowed seller store');
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to follow seller.');
    }
  };

  const handleTogglePrivacyConsent = async (consent: boolean) => {
    if (!currentUser) return;
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/account/privacy', {
        method: 'POST',
        body: JSON.stringify({ aiPrivacyConsent: consent }),
      });
      handleSetCurrentUser(res.user);
      showToast(consent ? 'Personalized recommendations enabled' : 'Recommendation history paused');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save privacy choice.');
    }
  };

  const handleClaimGroupOrder = async (gb: GroupBuyCampaign) => {
    setActiveGroupId(gb.id);
    const already = cart.find((c) => c.productId === gb.productId && !c.savedForLater);
    if (!already) {
      await handleAddToCart(gb.productId, 1);
    }
    setCartOpen(true);
    showToast(`Group price ${formatNaira(gb.groupPrice)} applied at checkout!`);
  };

  const handleExitAdmin = () => {
    window.history.replaceState(null, '', '/');
    setAppMode('storefront');
  };

  const handleUserAuthenticated = async (account: UserAccount, toastMessage: string) => {
    handleSetCurrentUser(account);
    showToast(toastMessage);
    await refreshBootstrap();
  };

  const handleContinueAsGuest = () => {
    setGuestBrowsing(true);
    try {
      localStorage.setItem('ms_guest_browsing', 'true');
    } catch {
      // ignore
    }
    showToast('Shopping as Guest · Sign in anytime to sync rewards & history');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setClientUserToken(null);
    handleSetCurrentUser(null);
    showToast('Signed out of Mega Store');
    await refreshBootstrap().catch(() => {});
  };

  const cartCount = cart.filter((c) => !c.savedForLater).reduce((sum, item) => sum + item.quantity, 0);

  if (appMode !== 'admin' && !splashDone) {
    return <WelcomeSplashStage onComplete={() => setSplashDone(true)} />;
  }

  if (bootLoading || Boolean(bootError)) {
    return (
      <ResourceLoadingStage
        progressPct={loadingProgress}
        statusLabel={loadingStatus}
        error={bootError}
        onRetry={runInit}
      />
    );
  }

  return (
    <>
      <AdsAnalyticsLoader config={marketingIntegrations} />

      {appMode === 'admin' ? (
        <AdminPanelView
          products={products}
          categories={categories}
          promotions={promotions}
          homepageSections={homepageSections}
          suborders={suborders}
          wishlistIds={wishlistIds}
          vipPackages={vipPackages}
          settings={settings}
          configStatus={configStatus}
          adminAuthenticated={adminAuthenticated}
          onAdminAuthSuccess={async () => {
            setAdminAuthenticated(true);
            showToast('Welcome to Mega Store Owner Console');
            await refreshBootstrap();
          }}
          onAdminLogout={async () => {
            try {
              await apiRequest('/api/admin/logout', { method: 'POST', useAdminToken: true });
            } catch {
              // ignore
            }
            setClientAdminToken(null);
            setAdminAuthenticated(false);
            showToast('Owner Console locked');
          }}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={(id, qty) => handleAddToCart(id, qty)}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onMarkOrderMessageRead={handleMarkOrderMessageRead}
          onSwitchToStorefront={handleExitAdmin}
          onRefreshBootstrap={async () => {
            await refreshBootstrap();
          }}
          onToast={showToast}
        />
      ) : !policyAccepted && activePolicy ? (
        <PolicyAgreementStage
          policy={activePolicy}
          onAccepted={async () => {
            setPolicyAccepted(true);
            showToast('Mega Store Customer Policy accepted');
            await refreshBootstrap().catch(() => {});
          }}
        />
      ) : !currentUser && !guestBrowsing ? (
        <WelcomeAuthLanding
          configStatus={configStatus}
          activePolicy={activePolicy}
          onAuthenticated={handleUserAuthenticated}
          onContinueAsGuest={handleContinueAsGuest}
        />
      ) : (
        <StorefrontView
          products={products}
          categories={categories}
          promotions={promotions}
          homepageSections={homepageSections}
          adBanners={adBanners}
          flashAnnouncements={flashAnnouncements}
          notifications={notifications}
          suborders={suborders}
          liveRevision={liveRevision}
          wishlistIds={wishlistIds}
          recentlyViewedIds={recentlyViewedIds}
          cartCount={cartCount}
          rewardsPoints={currentUser?.rewardsPoints ?? 0}
          birthdayClaimed={Boolean(currentUser?.birthdayClaimed)}
          activePromoCode={activePromoCode}
          orders={orders}
          orderMessages={orderMessages}
          groupBuys={groupBuys}
          auctions={auctions}
          liveSessions={liveSessions}
          sellers={sellers}
          priceAlerts={priceAlerts}
          followedSellerIds={followedSellerIds}
          sellerInbox={sellerInbox}
          vipPackages={vipPackages}
          challenges={challenges}
          settings={settings}
          configStatus={configStatus}
          currentUser={currentUser}
          activeTab={activeTab}
          activeSellerStoreId={activeSellerStoreId}
          onSetActiveTab={setActiveTab}
          onOpenSellerStorefront={(sid) => {
            setActiveSellerStoreId(sid);
            setActiveTab('seller-storefront');
          }}
          onOpenAdminPanel={handleOpenAdminPanel}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          onLogout={handleLogout}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onAddBundleToCart={handleAddBundleToCart}
          onOpenCart={() => setCartOpen(true)}
          onSelectProduct={handleSelectProduct}
          onApplyPromo={(code) => handleApplyPromo(code)}
          onClaimBirthday={handleClaimBirthday}
          onSubscribeVip={handleSubscribeVip}
          onUploadProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onMarkOrderMessageRead={handleMarkOrderMessageRead}
          onPayAffiliateFee={handlePayAffiliateFee}
          onCopyAffiliateLink={handleCopyAffiliateLink}
          onToggleFollowSeller={handleToggleFollowSeller}
          onToggleAiPrivacy={handleTogglePrivacyConsent}
          onUserUpdated={handleSetCurrentUser}
          onRefreshBootstrap={refreshBootstrap}
          onClaimGroupOrder={handleClaimGroupOrder}
          onToast={showToast}
          compareIds={compareIds}
          onToggleCompare={handleToggleCompare}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleUserAuthenticated}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        products={products}
        currentUser={currentUser}
        activePromoCode={activePromoCode}
        activeAffiliateCode={activeAffiliateCode}
        configStatus={configStatus}
        settings={settings}
        deliveryZones={deliveryZones}
        onUpdateQty={handleUpdateCartQty}
        onToggleSavedForLater={handleToggleSavedForLater}
        onRemoveItem={handleRemoveCartItem}
        onApplyPromo={handleApplyPromo}
        onApplyAffiliateCode={setActiveAffiliateCode}
        onPlaceOrder={handlePlaceOrder}
      />

      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        currentUser={currentUser}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        isCompared={selectedProduct ? compareIds.includes(selectedProduct.id) : false}
        isFollowingSeller={
          selectedProduct ? followedSellerIds.includes(selectedProduct.sellerId) : false
        }
        onClose={() => setSelectedProduct(null)}
        onSelectProduct={handleSelectProduct}
        onToggleWishlist={handleToggleWishlist}
        onAddToCart={handleAddToCart}
        onToggleCompare={handleToggleCompare}
        onToggleFollowSeller={handleToggleFollowSeller}
        onOpenSellerStorefront={(sid) => {
          setSelectedProduct(null);
          setActiveSellerStoreId(sid);
          setActiveTab('seller-storefront');
        }}
        onToast={showToast}
      />

      {urlResetToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const rules = validateStrongPassword(urlNewPassword);
              if (
                !rules.minLength ||
                !rules.hasUpper ||
                !rules.hasLower ||
                !rules.hasDigit ||
                !rules.hasSpecial
              ) {
                showToast('Use 8+ chars with upper, lower, digit, and special character.');
                return;
              }
              setUrlResetSaving(true);
              try {
                await apiRequest('/api/auth/reset-password', {
                  method: 'POST',
                  body: JSON.stringify({
                    token: urlResetToken,
                    newPassword: urlNewPassword,
                  }),
                });
                setUrlResetToken(null);
                setUrlNewPassword('');
                showToast('Password updated! You can sign in now.');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Reset link invalid or expired.');
              } finally {
                setUrlResetSaving(false);
              }
            }}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#08173e] p-6 shadow-2xl space-y-4 text-white"
          >
            <h3 className="font-display text-lg font-bold">Complete Password Reset</h3>
            <p className="text-xs text-slate-300">
              Enter your new strong Mega Store password (8+ chars, uppercase, lowercase, digit, special char).
            </p>
            <input
              type="password"
              required
              value={urlNewPassword}
              onChange={(e) => setUrlNewPassword(e.target.value)}
              placeholder="New strong password"
              className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2.5 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUrlResetToken(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={urlResetSaving}
                className="rounded-lg bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
              >
                {urlResetSaving ? 'Saving...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-5 z-50 rounded-xl border border-[#ff6b00]/50 bg-[#08173e]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </>
  );
}

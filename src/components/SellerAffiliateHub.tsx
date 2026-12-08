import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  FileCheck2,
  Flame,
  Inbox,
  Link2,
  MapPin,
  Megaphone,
  MessageSquare,
  PackagePlus,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatNaira } from '../lib/currency';
import {
  AffiliateDashboardResponse,
  AffiliatePlanConfig,
  ArtworkType,
  Order,
  OrderMessage,
  OrderStatus,
  PlatformSettings,
  Product,
  SellerSuborder,
  SuborderFulfillmentStatus,
  UserAccount,
} from '../types/store';
import { ProductArtwork } from './ProductArtwork';
import { UserAvatar } from './UserAvatar';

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
];

const SUBORDER_STATUS_LIST: Array<{ id: 'all' | SuborderFulfillmentStatus; label: string }> = [
  { id: 'all', label: 'All Orders' },
  { id: 'new_order', label: 'New Orders' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'processing', label: 'Processing' },
  { id: 'ready_for_dispatch', label: 'Ready for Dispatch' },
  { id: 'dispatched', label: 'Dispatched' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'returned', label: 'Returned' },
];

interface SellerAffiliateHubProps {
  currentUser: UserAccount;
  products: Product[];
  orders: Order[];
  suborders?: SellerSuborder[];
  affiliatePlans?: AffiliatePlanConfig[];
  orderMessages: OrderMessage[];
  sellerInbox: Array<{
    id: string;
    sellerId: string;
    userId: string;
    senderName: string;
    message: string;
    createdAt: string;
  }>;
  settings: PlatformSettings;
  onUploadProduct: (product: Partial<Product> & { imageDataUrl?: string }, isNew: boolean, existingId?: string) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onMarkOrderMessageRead: (msgId: string) => Promise<void>;
  onPayAffiliateFee: (userId: string) => Promise<void>;
  onCopyAffiliateLink: (code: string) => void;
  onUserUpdated: (user: UserAccount) => void;
  onRefreshBootstrap?: () => Promise<void>;
  onOpenSellerStorefront: (sellerId: string) => void;
  onToast: (msg: string) => void;
}

export const SellerAffiliateHub: React.FC<SellerAffiliateHubProps> = ({
  currentUser,
  products,
  orders,
  suborders = [],
  affiliatePlans = [],
  orderMessages,
  sellerInbox,
  settings,
  onUploadProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onMarkOrderMessageRead,
  onPayAffiliateFee,
  onCopyAffiliateLink,
  onUserUpdated,
  onRefreshBootstrap = async () => {},
  onOpenSellerStorefront,
  onToast,
}) => {
  const isSeller = currentUser.role === 'seller' || currentUser.role === 'both';
  const isAffiliate = currentUser.role === 'affiliate' || currentUser.role === 'both';

  const [hubTab, setHubTab] = useState<
    'my-products' | 'order-inbox' | 'affiliate' | 'kyc-payouts' | 'ads-analytics'
  >(isSeller ? 'my-products' : 'affiliate');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Seller 11-status workflow & rejection modal
  const [suborderFilter, setSuborderFilter] = useState<'all' | SuborderFulfillmentStatus>('all');
  const [rejectModalSub, setRejectModalSub] = useState<SellerSuborder | null>(null);
  const [rejectReason, setRejectReason] = useState('Out of stock in local fulfillment hub');

  // Affiliate Dashboard API data
  const [affData, setAffData] = useState<AffiliateDashboardResponse | null>(null);
  const [affWithdrawAmt, setAffWithdrawAmt] = useState('');
  const [affBankName, setAffBankName] = useState('');
  const [affAccountNo, setAffAccountNo] = useState('');

  const [form, setForm] = useState({
    name: '',
    brand: currentUser.businessName || currentUser.fullName,
    category: 'Electronics',
    subcategory: '',
    sku: '',
    price: '15000',
    originalPrice: '20000',
    stock: '30',
    affiliateCommissionPct: '8',
    isFlashSale: true,
    shippingInfo: 'Same-day Kogi State dispatch · Pay on Delivery eligible',
    colorsCsv: '',
    sizesCsv: '',
    description: '',
    imageUrl: REAL_PHOTO_PRESETS[0].url,
    imageDataUrl: '',
  });

  // KYC, Payout, Ads
  const [kycBusinessName, setKycBusinessName] = useState(
    currentUser.businessName || `${currentUser.fullName} Store`
  );
  const [kycDocName, setKycDocName] = useState('');
  const [kycDocData, setKycDocData] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBank, setWithdrawBank] = useState('');
  const [adProdId, setAdProdId] = useState('');
  const [adBudget, setAdBudget] = useState('5000');
  const [adPlacement, setAdPlacement] = useState('homepage');

  const loadAffiliateDashboard = React.useCallback(async () => {
    try {
      const res = await apiRequest<AffiliateDashboardResponse>('/api/affiliate/dashboard');
      setAffData(res);
    } catch {
      // ignore if user is not affiliate
    }
  }, []);

  React.useEffect(() => {
    if (hubTab === 'affiliate') {
      loadAffiliateDashboard();
    }
  }, [hubTab, loadAffiliateDashboard]);

  const myProducts = useMemo(
    () => products.filter((p) => p.sellerId === currentUser.id),
    [products, currentUser.id]
  );

  const myMessages = useMemo(
    () => orderMessages.filter((m) => m.recipientId === currentUser.id),
    [orderMessages, currentUser.id]
  );

  const unreadCount = myMessages.filter((m) => !m.read).length;

  const myAffiliateOrders = useMemo(
    () =>
      currentUser.affiliateCode
        ? orders.filter((o) => o.affiliateCode === currentUser.affiliateCode)
        : [],
    [orders, currentUser.affiliateCode]
  );

  const totalSalesUnits = useMemo(
    () => myProducts.reduce((s, p) => s + (p.salesCount || 0), 0),
    [myProducts]
  );

  const openNewUpload = () => {
    setEditingProduct(null);
    setForm({
      name: '',
      brand: currentUser.businessName || currentUser.fullName,
      category: 'Electronics',
      subcategory: '',
      sku: '',
      price: '15000',
      originalPrice: '20000',
      stock: '25',
      affiliateCommissionPct: '8',
      isFlashSale: true,
      shippingInfo: 'Same-day Kogi State dispatch · Pay on Delivery eligible',
      colorsCsv: '',
      sizesCsv: '',
      description: '',
      imageUrl: REAL_PHOTO_PRESETS[0].url,
      imageDataUrl: '',
    });
    setShowUploadModal(true);
  };

  const openEditUpload = (p: Product) => {
    setEditingProduct(p);
    setForm({
      name: p.name,
      brand: p.brand,
      category: p.category,
      subcategory: p.subcategory || '',
      sku: p.sku || '',
      price: String(p.price),
      originalPrice: p.originalPrice ? String(p.originalPrice) : '',
      stock: String(p.stock),
      affiliateCommissionPct: String(p.affiliateCommissionPct),
      isFlashSale: Boolean(p.isFlashSale),
      shippingInfo: p.shippingInfo || 'Same-day Kogi State dispatch · Pay on Delivery eligible',
      colorsCsv: (p.colors || []).join(', '),
      sizesCsv: (p.sizes || []).join(', '),
      description: p.description,
      imageUrl: p.imageUrl || REAL_PHOTO_PRESETS[0].url,
      imageDataUrl: '',
    });
    setShowUploadModal(true);
  };

  const handleProductPhotoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, imageDataUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const price = Math.max(100, Number(form.price) || 15000);
    const orig = form.originalPrice ? Number(form.originalPrice) : undefined;
    const colors = form.colorsCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = form.sizesCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await onUploadProduct(
      {
        name: form.name.trim(),
        brand: form.brand.trim() || currentUser.fullName,
        category: form.category.trim() || 'Electronics',
        subcategory: form.subcategory.trim() || undefined,
        sku: form.sku.trim() || undefined,
        price,
        originalPrice: orig && orig > price ? orig : undefined,
        stock: Math.max(0, Number(form.stock) || 15),
        affiliateCommissionPct: Math.min(30, Math.max(1, Number(form.affiliateCommissionPct) || 8)),
        isFlashSale: form.isFlashSale,
        shippingInfo: form.shippingInfo.trim() || undefined,
        colors: colors.length > 0 ? colors : undefined,
        sizes: sizes.length > 0 ? sizes : undefined,
        description:
          form.description.trim() ||
          'Posted on Mega Store with Pay-on-Delivery across Kogi State.',
        artworkType: 'image' as ArtworkType,
        imageUrl: form.imageUrl,
        imageDataUrl: form.imageDataUrl || undefined,
      },
      !editingProduct,
      editingProduct?.id
    );
    setShowUploadModal(false);
  };

  const handleKycFile = (file: File | undefined) => {
    if (!file) return;
    setKycDocName(file.name);
    const reader = new FileReader();
    reader.onload = () => setKycDocData(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kycDocData) {
      onToast('Please upload an ID or CAC registration document.');
      return;
    }
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/seller/kyc', {
        method: 'POST',
        body: JSON.stringify({
          businessName: kycBusinessName.trim(),
          docName: kycDocName,
          docData: kycDocData,
        }),
      });
      onUserUpdated(res.user);
      onToast('Verification document submitted! Owner review in progress.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit KYC document.');
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/seller/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(withdrawAmount),
          bankDetails: withdrawBank.trim(),
        }),
      });
      setWithdrawAmount('');
      setWithdrawBank('');
      onToast('Withdrawal request submitted to Finance Desk!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Withdrawal failed.');
    }
  };

  const handleChangePlan = async (plan: 'free' | 'pro' | 'enterprise') => {
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/seller/plan', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      onUserUpdated(res.user);
      onToast(`Seller plan switched to ${plan.toUpperCase()}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not switch plan.');
    }
  };

  const handleLaunchAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPid = adProdId || myProducts[0]?.id;
    if (!targetPid) {
      onToast('Upload at least one product first to run an ad.');
      return;
    }
    try {
      await apiRequest('/api/ads', {
        method: 'POST',
        body: JSON.stringify({
          productId: targetPid,
          placement: adPlacement,
          budget: Number(adBudget) || 40,
          durationDays: 7,
        }),
      });
      onToast('Sponsored Ad Campaign submitted for Owner approval!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit ad campaign.');
    }
  };

  const referralUrl =
    typeof window !== 'undefined' && currentUser.affiliateCode
      ? `${window.location.origin}/?ref=${currentUser.affiliateCode}`
      : `/?ref=${currentUser.affiliateCode || 'MEGA'}`;

  return (
    <section className="space-y-6">
      {/* Summary Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-[#ff6b00]/30 bg-gradient-to-r from-[#0a1d4e] via-[#0e2666] to-[#08173e] p-5">
        <div className="flex items-start gap-3.5">
          <UserAvatar
            avatarUrl={currentUser.avatarUrl}
            name={currentUser.businessName || currentUser.fullName}
            size="lg"
            className="ring-2 ring-[#ff6b00]/50 mt-0.5"
          />
          <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#ff9d52]">
            <span>{currentUser.businessName || currentUser.fullName}</span>
            {currentUser.sellerVerified ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                <BadgeCheck className="h-3.5 w-3.5" /> Verified Vendor
              </span>
            ) : (
              <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-300">
                KYC: {currentUser.sellerStatus || 'unverified'}
              </span>
            )}
            <span className="uppercase rounded bg-white/10 px-2 py-0.5 text-[10px] text-white">
              {currentUser.sellerPlan || 'free'} plan
            </span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            {isSeller && !isAffiliate
              ? 'Vendor Business & Inventory Hub'
              : !isSeller && isAffiliate
                ? 'Affiliate Marketer Dashboard'
                : 'Multi-Vendor & Affiliate Workspace'}
          </h2>
          <p className="text-xs text-slate-300">
            Free uploads ({settings.platformCommissionPct}% Mega Store share on orders), KYC
            verification badge, analytics, Kogi order inbox, and sponsored ads.
          </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSeller && (
            <div className="rounded-xl border border-white/15 bg-[#061233]/70 px-4 py-2.5 text-xs tabular-nums">
              <div className="text-slate-300">Seller Balance</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {formatNaira(currentUser.sellerEarnings)}
              </div>
            </div>
          )}
          {isAffiliate && (
            <div className="rounded-xl border border-white/15 bg-[#061233]/70 px-4 py-2.5 text-xs tabular-nums">
              <div className="text-slate-300">Affiliate Balance</div>
              <div className="font-mono-num text-lg font-bold text-[#ff9d52]">
                {formatNaira(currentUser.affiliateEarnings)}
              </div>
            </div>
          )}
          {isSeller && (
            <>
              <button
                type="button"
                onClick={() => onOpenSellerStorefront(currentUser.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#061233] px-3.5 py-2.5 text-xs font-bold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#ff6b00]" />
                <span>My Storefront</span>
              </button>
              <button
                type="button"
                onClick={openNewUpload}
                className="inline-flex items-center gap-2 rounded-xl bg-[#ff6b00] px-4 py-2.5 text-xs font-bold text-white shadow-[0_6px_20px_rgba(255,107,0,0.35)]"
              >
                <PackagePlus className="h-4 w-4" />
                <span>Post Product Free</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role-specific Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {isSeller && (
          <>
            <button
              type="button"
              onClick={() => setHubTab('my-products')}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                hubTab === 'my-products'
                  ? 'bg-[#ff6b00] text-white'
                  : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
              }`}
            >
              My Uploads ({myProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setHubTab('order-inbox')}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                hubTab === 'order-inbox'
                  ? 'bg-[#ff6b00] text-white'
                  : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>Order Inbox ({myMessages.length})</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#0a1d4e] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setHubTab('kyc-payouts')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                hubTab === 'kyc-payouts'
                  ? 'bg-[#ff6b00] text-white'
                  : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>KYC, Plans &amp; Withdrawals</span>
            </button>
            <button
              type="button"
              onClick={() => setHubTab('ads-analytics')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                hubTab === 'ads-analytics'
                  ? 'bg-[#ff6b00] text-white'
                  : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Analytics, Ads &amp; Chat</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setHubTab('affiliate')}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            hubTab === 'affiliate'
              ? 'bg-[#ff6b00] text-white'
              : 'border border-white/15 bg-[#0a1d4e] text-slate-200'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          <span>Affiliate Dashboard</span>
        </button>
      </div>

      {/* TAB 1: MY PRODUCTS */}
      {hubTab === 'my-products' && isSeller && (
        <div className="space-y-4">
          {myProducts.length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-12 text-center space-y-3">
              <PackagePlus className="mx-auto h-10 w-10 text-[#ff6b00]" />
              <h3 className="font-display text-lg font-bold text-white">No products posted yet</h3>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Upload your products for free. Mega Store promotes them and routes Kogi
                Pay-on-Delivery &amp; Paystack orders right to your Seller Inbox.
              </p>
              <button
                type="button"
                onClick={openNewUpload}
                className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-xs font-bold text-white"
              >
                Upload First Product Free
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {myProducts.map((product) => (
                <article
                  key={product.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-[#0a1d4e]"
                >
                  <div className="relative aspect-[4/3]">
                    <ProductArtwork
                      artworkType={product.artworkType}
                      imageUrl={product.imageUrl}
                      alt={product.name}
                      className="h-full w-full"
                    />
                    {product.isFlashSale && (
                      <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white">
                        <Flame className="h-3 w-3" /> Flash Sale
                      </span>
                    )}
                  </div>
                  <div className="p-4 space-y-3">
                    <div>
                      <h4 className="text-sm font-semibold text-white truncate">{product.name}</h4>
                      <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums mt-1">
                        <span className="font-bold text-[#ff9d52]">{formatNaira(product.price)}</span>
                        <span>{product.stock} in stock</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Sales: {product.salesCount || 0} · Aff: {product.affiliateCommissionPct}%
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openEditUpload(product)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#061233] py-2 text-xs font-semibold text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 py-2 text-xs font-semibold text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SELLER 11-STATUS ORDER FULFILLMENT CONSOLE + MESSAGES */}
      {hubTab === 'order-inbox' && isSeller && (
        <div className="space-y-5">
          {/* Split Seller Suborders 11-Status Fulfillment Workflow */}
          <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[#102B50]">
                  Seller Fulfillment Console ({suborders.filter((s) => s.sellerId === currentUser.id).length} Orders)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Accept orders to automatically issue a customer tracking code (MEGA-2026-...), or
                  reject to trigger customer notification &amp; Paystack refund.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SUBORDER_STATUS_LIST.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSuborderFilter(st.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    suborderFilter === st.id
                      ? 'bg-[#102B50] text-white'
                      : 'border border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B] hover:text-[#102B50]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {suborders
                .filter(
                  (s) =>
                    s.sellerId === currentUser.id &&
                    (suborderFilter === 'all' || s.status === suborderFilter)
                )
                .map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-[#102B50]">
                          Order #{sub.parentOrderId}
                        </span>
                        {sub.trackingCode ? (
                          <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#16A36A]">
                            Tracking: {sub.trackingCode}
                          </span>
                        ) : (
                          <span className="rounded-md bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[11px] font-bold text-[#F58220]">
                            Tracking Issued on Accept
                          </span>
                        )}
                      </div>
                      <span className="rounded bg-white px-2.5 py-1 text-xs font-bold uppercase text-[#102B50] border border-[#E2E8F0]">
                        {sub.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#172033]">
                      <div>
                        <strong>Buyer:</strong> {sub.customerName} ({sub.customerPhone})
                      </div>
                      <div>
                        <strong>Zone:</strong> {sub.kogiZone}
                      </div>
                      <div className="font-mono-num">
                        <strong>Seller Payout Net:</strong>{' '}
                        <span className="text-[#16A36A] font-bold">
                          {formatNaira(sub.sellerNetAmount ?? sub.sellerNet ?? 0)}
                        </span>{' '}
                        (Fee: {formatNaira(sub.platformCommissionAmount ?? sub.platformCommission ?? 0)})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                      <div className="text-xs text-[#64748B]">
                        Items: {sub.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {sub.status === 'new_order' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/seller/suborders/${sub.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    status: 'accepted',
                                    note: 'Accepted by seller for fulfillment',
                                  }),
                                });
                                await onRefreshBootstrap();
                                onToast(`Accepted Order #${sub.parentOrderId} & generated tracking code!`);
                              }}
                              className="rounded-lg bg-[#16A36A] px-3 py-1.5 text-xs font-bold text-white"
                            >
                              Accept &amp; Issue Tracking
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectModalSub(sub)}
                              className="rounded-lg bg-[#DC3545] px-3 py-1.5 text-xs font-bold text-white"
                            >
                              Reject Order
                            </button>
                          </>
                        )}
                        <select
                          value={sub.status}
                          onChange={async (e) => {
                            try {
                              await apiRequest(`/api/seller/suborders/${sub.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  status: e.target.value,
                                  note: `Updated by ${currentUser.businessName || currentUser.fullName}`,
                                }),
                              });
                              await onRefreshBootstrap();
                              onToast(`Updated suborder to ${e.target.value.replace(/_/g, ' ')}`);
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'Unable to update status.'
                              );
                            }
                          }}
                          className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#102B50]"
                        >
                          {SUBORDER_STATUS_LIST.filter((x) => x.id !== 'all').map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {myMessages.length === 0 ? (
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-8 text-center space-y-2">
              <Inbox className="mx-auto h-8 w-8 text-[#64748B]" />
              <div className="text-sm font-semibold text-[#102B50]">No order alert messages</div>
            </div>
          ) : (
            <div className="space-y-3">
              {myMessages.map((msg) => {
                const orderObj = orders.find((o) => o.id === msg.orderId);
                return (
                  <div
                    key={msg.id}
                    onClick={() => onMarkOrderMessageRead(msg.id)}
                    className={`rounded-[14px] border p-5 space-y-3 transition ${
                      msg.read
                        ? 'border-[#E2E8F0] bg-white'
                        : 'border-[#F58220] bg-orange-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num text-sm font-bold text-[#102B50]">
                          Order #{msg.orderId}
                        </span>
                        {!msg.read && (
                          <span className="rounded bg-[#F58220] px-2 py-0.5 text-[10px] font-bold text-white">
                            New Order
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#64748B]">
                        {new Date(msg.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[#172033]">{msg.summary}</p>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-[#172033] bg-[#F4F6F9] rounded-xl p-3 border border-[#E2E8F0]">
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-[#F58220] shrink-0" />
                        <span>
                          {msg.buyerName} · {msg.buyerPhone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-[#16A36A] shrink-0" />
                        <span className="truncate">{msg.kogiZone}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <Truck className="h-3.5 w-3.5 text-[#F58220] shrink-0" />
                        <span>
                          Total: <strong className="text-[#102B50]">{formatNaira(msg.totalDueOnDelivery)}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="text-[#64748B]">
                        Address: <span className="text-[#172033]">{msg.deliveryAddress}</span>
                      </div>
                      {orderObj && (
                        <div className="flex items-center gap-2">
                          <span className="text-[#64748B]">Parent Status:</span>
                          <select
                            value={orderObj.status}
                            onChange={(e) =>
                              onUpdateOrderStatus(orderObj.id, e.target.value as OrderStatus)
                            }
                            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs text-[#102B50]"
                          >
                            <option value="Pending Confirmation">Pending Confirmation</option>
                            <option value="Out for Delivery (Kogi)">Out for Delivery (Kogi)</option>
                            <option value="Delivered & Paid">Delivered &amp; Paid</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Rejection Reason Modal */}
          {rejectModalSub && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/70 p-4">
              <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <h4 className="font-display text-lg font-bold text-[#102B50]">
                  Reject Suborder #{rejectModalSub.parentOrderId}
                </h4>
                <p className="text-xs text-[#64748B]">
                  Provide a clear reason for the customer. Paid Paystack orders automatically trigger
                  a refund.
                </p>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs text-[#172033]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectModalSub(null)}
                    className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#64748B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/seller/suborders/${rejectModalSub.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'rejected', reason: rejectReason }),
                      });
                      setRejectModalSub(null);
                      await onRefreshBootstrap();
                      onToast('Order rejected and customer notified.');
                    }}
                    className="rounded-lg bg-[#DC3545] px-4 py-2 text-xs font-bold text-white"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KYC, PLANS & WITHDRAWALS */}
      {hubTab === 'kyc-payouts' && isSeller && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Seller Verification KYC */}
          <form
            onSubmit={handleSubmitKyc}
            className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-[#ff6b00]" />
                <span>Seller KYC &amp; Verification Badge</span>
              </h3>
              <span className="rounded bg-[#061233] px-2.5 py-1 text-xs font-semibold text-[#ff9d52] capitalize">
                {currentUser.sellerStatus || 'pending'}
              </span>
            </div>
            <input
              type="text"
              required
              value={kycBusinessName}
              onChange={(e) => setKycBusinessName(e.target.value)}
              placeholder="Registered Business Name"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3.5 py-2 text-sm text-white"
            />
            <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#ff6b00]/50 bg-[#061233] p-5 text-center cursor-pointer">
              <Upload className="h-6 w-6 text-[#ff6b00]" />
              <span className="text-xs font-semibold text-white">
                {kycDocName ? `Selected: ${kycDocName}` : 'Upload Business CAC / National ID (PNG, JPG, PDF)'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => handleKycFile(e.target.files?.[0])}
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white"
            >
              Submit KYC for Verified Badge
            </button>
          </form>

          {/* Withdrawals & Subscription Tiers */}
          <div className="lg:col-span-6 space-y-5">
            <form
              onSubmit={handleRequestWithdrawal}
              className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
            >
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Wallet className="h-5 w-5 text-emerald-400" />
                <span>Request Payout Withdrawal</span>
              </h3>
              <div className="text-xs text-slate-300 tabular-nums">
                Available Withdrawable Balance:{' '}
                <strong className="text-emerald-400">
                  {formatNaira(currentUser.sellerEarnings + currentUser.affiliateEarnings)}
                </strong>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min={500}
                  step={100}
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Amount (₦)"
                  className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={withdrawBank}
                  onChange={(e) => setWithdrawBank(e.target.value)}
                  placeholder="Bank Name & Account No."
                  className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white"
              >
                Submit Withdrawal Request
              </button>
            </form>

            <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-white">Seller Subscription Plans</h3>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'free', name: 'Starter Free', desc: 'Unlimited uploads' },
                  { id: 'pro', name: 'Vendor Pro', desc: 'Priority Flash + Live' },
                  { id: 'enterprise', name: 'Enterprise', desc: 'Featured Hub Ads' },
                ].map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => handleChangePlan(pl.id as 'free' | 'pro' | 'enterprise')}
                    className={`rounded-xl border p-2.5 text-left ${
                      currentUser.sellerPlan === pl.id
                        ? 'border-[#ff6b00] bg-[#ff6b00]/20 text-white'
                        : 'border-white/15 bg-[#061233] text-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold">{pl.name}</div>
                    <div className="text-[10px] text-slate-300 mt-0.5">{pl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ANALYTICS, SPONSORED ADS & CUSTOMER MESSAGES */}
      {hubTab === 'ads-analytics' && isSeller && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/15 bg-[#0a1d4e] p-4">
                <div className="text-[11px] text-slate-300">Active Products</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {myProducts.length}
                </div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#0a1d4e] p-4">
                <div className="text-[11px] text-slate-300">Units Sold</div>
                <div className="font-display text-2xl font-bold text-[#ff9d52] tabular-nums">
                  {totalSalesUnits}
                </div>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#0a1d4e] p-4">
                <div className="text-[11px] text-slate-300">Net Earnings</div>
                <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {formatNaira(currentUser.sellerEarnings, 0)}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleLaunchAd}
              className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#ff6b00]" />
                <span>Mega Advertising Centre · Boost Product</span>
              </h3>
              <select
                value={adProdId || myProducts[0]?.id || ''}
                onChange={(e) => setAdProdId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
              >
                {myProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatNaira(p.price, 0)})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={adPlacement}
                  onChange={(e) => setAdPlacement(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                >
                  <option value="homepage">Homepage Sponsored</option>
                  <option value="flash_banner">Flash Spotlight</option>
                  <option value="search_top">Top Search Placement</option>
                </select>
                <input
                  type="number"
                  min={1000}
                  value={adBudget}
                  onChange={(e) => setAdBudget(e.target.value)}
                  placeholder="Budget (₦)"
                  className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#ff6b00] py-2.5 text-xs font-bold text-white"
              >
                Launch Sponsored Ad Campaign (7 Days)
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#ff6b00]" />
              <span>Customer Messages ({sellerInbox.length})</span>
            </h3>
            {sellerInbox.length === 0 ? (
              <p className="text-xs text-slate-300 py-6 text-center">
                No direct buyer messages yet. Buyers can message you from your Storefront!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {sellerInbox.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/10 bg-[#061233] p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between">
                      <strong className="text-[#ff9d52]">{m.senderName}</strong>
                      <span className="text-[10px] text-slate-400">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-200">{m.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: FULL AFFILIATE NETWORK & COMMISSIONS HUB */}
      {hubTab === 'affiliate' && (
        <div className="space-y-5">
          {/* Top KPI Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Link Clicks', val: String(affData?.metrics?.clicks ?? 0), tone: 'text-[#102B50]' },
              { label: 'Attributed Orders', val: String(affData?.metrics?.conversions ?? myAffiliateOrders.length), tone: 'text-[#102B50]' },
              { label: 'Conversion Rate', val: `${affData?.metrics?.conversionRate ?? 0}%`, tone: 'text-[#F58220]' },
              { label: 'Pending Commission', val: formatNaira(affData?.metrics?.pendingCommission ?? 0), tone: 'text-[#64748B]' },
              { label: 'Available Balance', val: formatNaira(affData?.metrics?.availableCommission ?? currentUser.affiliateEarnings), tone: 'text-[#16A36A]' },
              { label: 'Total Paid Out', val: formatNaira(affData?.metrics?.paidCommission ?? 0), tone: 'text-[#102B50]' },
            ].map((m) => (
              <div key={m.label} className="rounded-[14px] border border-[#E2E8F0] bg-white p-4 space-y-1">
                <div className="text-[11px] font-medium text-[#64748B]">{m.label}</div>
                <div className={`font-mono-num text-xl font-extrabold ${m.tone}`}>{m.val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Membership Plans, Referral Link & Bank Payout */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-[#102B50]">
                    Affiliate Membership ({(currentUser.affiliateTier || 'free').toUpperCase()})
                  </h3>
                  {currentUser.affiliateFeePaid ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#16A36A]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Active Partner
                    </span>
                  ) : (
                    <span className="rounded-md bg-orange-50 px-2.5 py-1 text-xs font-bold text-[#F58220]">
                      Free / Upgrade Available
                    </span>
                  )}
                </div>

                {/* Affiliate Plans (Paystack Verified Upgrade) */}
                <div className="space-y-2">
                  {(affiliatePlans.length > 0
                    ? affiliatePlans
                    : [
                        { id: 'free', name: 'Free Affiliate', price: 0, commissionBoostPct: 0, perks: 'Standard link sharing' },
                        { id: 'standard', name: 'Standard Marketer', price: settings.affiliateActivationFee, commissionBoostPct: 2, perks: '+2% Commission Boost & Priority Links' },
                        { id: 'premium', name: 'Premium Partner', price: 25000, commissionBoostPct: 5, perks: '+5% Commission Boost & Direct Admin Campaigns' },
                      ]
                  ).map((pl) => (
                    <div
                      key={pl.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                        (currentUser.affiliateTier || 'free') === pl.id
                          ? 'border-[#F58220] bg-orange-50/40'
                          : 'border-[#E2E8F0] bg-[#F4F6F9]'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-[#102B50]">
                          {pl.name} · {formatNaira(pl.price)}
                        </div>
                        <div className="text-[11px] text-[#64748B]">{pl.perks}</div>
                      </div>
                      {pl.price > 0 && (currentUser.affiliateTier || 'free') !== pl.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiRequest<{
                                paystackInit?: { configured?: boolean; authorizationUrl?: string; error?: string };
                                message?: string;
                              }>('/api/affiliate/plan/checkout', {
                                method: 'POST',
                                body: JSON.stringify({ planId: pl.id }),
                              });
                              if (res.paystackInit?.configured && res.paystackInit.authorizationUrl) {
                                window.location.href = res.paystackInit.authorizationUrl;
                              } else {
                                onToast(
                                  res.paystackInit?.error ||
                                    res.message ||
                                    'Configure PAYSTACK_SECRET_KEY to complete paid tier checkout.'
                                );
                              }
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Checkout failed.');
                            }
                          }}
                          className="rounded-lg bg-[#F58220] px-3 py-1.5 text-[11px] font-bold text-white shrink-0"
                        >
                          Pay &amp; Upgrade
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!currentUser.affiliateFeePaid && (
                  <button
                    type="button"
                    onClick={() => onPayAffiliateFee(currentUser.id)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#102B50] bg-[#102B50] py-2.5 text-xs font-bold text-white"
                  >
                    <CreditCard className="h-4 w-4 text-[#F58220]" />
                    <span>Activate Affiliate Partner ({formatNaira(settings.affiliateActivationFee)})</span>
                  </button>
                )}

                <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                  <label className="text-xs font-semibold text-[#64748B]">Your Referral Code</label>
                  <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5">
                    <span className="font-mono-num text-sm font-bold text-[#102B50]">
                      {currentUser.affiliateCode || 'PENDING'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyAffiliateLink(currentUser.affiliateCode || '')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F58220] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Link
                    </button>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs text-[#64748B] truncate">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-[#F58220]" />
                    <span className="truncate">{referralUrl}</span>
                  </div>
                </div>
              </div>

              {/* Affiliate Withdrawal Request */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/affiliate/withdrawals', {
                      method: 'POST',
                      body: JSON.stringify({
                        amount: Number(affWithdrawAmt),
                        bankName: affBankName,
                        accountNumber: affAccountNo,
                      }),
                    });
                    setAffWithdrawAmt('');
                    setAffAccountNo('');
                    await Promise.all([loadAffiliateDashboard(), onRefreshBootstrap()]);
                    onToast('Affiliate payout request submitted!');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Withdrawal request failed.');
                  }
                }}
                className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 text-xs"
              >
                <h3 className="font-display text-base font-bold text-[#102B50]">
                  Withdraw Affiliate Commissions
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={500}
                    step="100"
                    required
                    value={affWithdrawAmt}
                    onChange={(e) => setAffWithdrawAmt(e.target.value)}
                    placeholder="Amount (₦)"
                    className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
                  />
                  <input
                    type="text"
                    required
                    value={affBankName}
                    onChange={(e) => setAffBankName(e.target.value)}
                    placeholder="Bank (e.g. GTBank)"
                    className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
                  />
                  <input
                    type="text"
                    required
                    value={affAccountNo}
                    onChange={(e) => setAffAccountNo(e.target.value)}
                    placeholder="10-digit Account No."
                    className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#16A36A] px-4 py-2 font-bold text-white"
                >
                  Request Commission Payout
                </button>
              </form>
            </div>

            {/* Right: 7-Day Performance SVG Chart + Product Link Generator */}
            <div className="lg:col-span-7 space-y-5">
              {/* 7-Day SVG Bar Chart */}
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#102B50]">
                    7-Day Referral Clicks &amp; Commission Activity
                  </h3>
                  <span className="text-[11px] font-semibold text-[#64748B]">Real DB Telemetry</span>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
                  {(affData?.daily7 || []).map((d) => {
                    const maxClicks = Math.max(
                      1,
                      ...(affData?.daily7 || []).map((x) => x.clicks)
                    );
                    const pct = Math.max(8, Math.round((d.clicks / maxClicks) * 100));
                    return (
                      <div key={d.day} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="font-mono-num text-[10px] font-bold text-[#102B50]">
                          {d.clicks}
                        </span>
                        <div
                          className="w-full max-w-[32px] rounded-t-md bg-[#F58220] transition-all"
                          style={{ height: `${pct}%` }}
                          title={`${d.day}: ${d.clicks} clicks, ${formatNaira(d.earnings)} earned`}
                        />
                        <span className="text-[10px] text-[#64748B]">{d.day.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Product Referral Marketplace */}
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#102B50]">
                  Products Open for Affiliate Promotion
                </h3>
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {products.slice(0, 10).map((p) => {
                    const payout = Number(((p.price * p.affiliateCommissionPct) / 100).toFixed(2));
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#102B50] truncate">{p.name}</div>
                          <div className="text-[#64748B]">
                            Price: {formatNaira(p.price)} · Seller: {p.sellerName}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="font-bold text-[#16A36A]">+{formatNaira(payout)}</div>
                            <div className="text-[10px] text-[#64748B]">
                              {p.affiliateCommissionPct}% comm.
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiRequest<{ link: { shortUrl: string } }>(
                                  '/api/affiliate/links',
                                  {
                                    method: 'POST',
                                    body: JSON.stringify({ productId: p.id }),
                                  }
                                );
                                const full = `${window.location.origin}${res.link.shortUrl}`;
                                navigator.clipboard?.writeText(full).catch(() => {});
                                onToast(`Copied tracked product link for ${p.name}!`);
                                await loadAffiliateDashboard();
                              } catch {
                                onCopyAffiliateLink(currentUser.affiliateCode || 'MEGA');
                              }
                            }}
                            className="rounded-lg bg-[#F58220] px-3 py-1.5 font-semibold text-white"
                          >
                            Promote &amp; Copy
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload / Edit Product Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {editingProduct ? 'Edit Your Product' : 'Post Product for Free'}
                </h3>
                <p className="text-xs text-slate-300">
                  Free upload · Mega Store collects {settings.platformCommissionPct}% sales share on orders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="rounded-lg p-1 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs text-slate-300">Product Title</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Digital Marketing Course / Smart Watch"
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Brand / Store</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Sale Price (₦)</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Original Price (₦, Optional)</label>
                <input
                  type="number"
                  min={100}
                  value={form.originalPrice}
                  onChange={(e) => setForm((f) => ({ ...f, originalPrice: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">SKU (Optional)</label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                  placeholder="MEGA-SKU-001"
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Subcategory (Optional)</label>
                <input
                  type="text"
                  value={form.subcategory}
                  onChange={(e) => setForm((f) => ({ ...f, subcategory: e.target.value }))}
                  placeholder="e.g. Headphones"
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Colors (comma-separated)</label>
                <input
                  type="text"
                  value={form.colorsCsv}
                  onChange={(e) => setForm((f) => ({ ...f, colorsCsv: e.target.value }))}
                  placeholder="Black, Navy, Orange"
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Sizes (comma-separated)</label>
                <input
                  type="text"
                  value={form.sizesCsv}
                  onChange={(e) => setForm((f) => ({ ...f, sizesCsv: e.target.value }))}
                  placeholder="S, M, L, XL"
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Available Stock</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300">Affiliate Commission (%)</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={form.affiliateCommissionPct}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, affiliateCommissionPct: e.target.value }))
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>

              {!editingProduct && (
                <>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs text-slate-300">Real Studio Product Photo</label>
                    <select
                      value={form.imageUrl}
                      onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                      className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                    >
                      {REAL_PHOTO_PRESETS.map((p) => (
                        <option key={p.url} value={p.url}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-2 rounded-xl border border-dashed border-white/25 bg-[#050f2b] px-3.5 py-2 text-xs text-slate-300 cursor-pointer">
                      <Upload className="h-4 w-4 text-[#ff6b00]" />
                      <span>
                        {form.imageDataUrl ? 'Custom Photo Ready ✓' : 'Or Upload Custom Product Photo (PNG/JPG)'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleProductPhotoUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#ff6b00]/35 bg-[#ff6b00]/15 p-3">
                  <input
                    type="checkbox"
                    checked={form.isFlashSale}
                    onChange={(e) => setForm((f) => ({ ...f, isFlashSale: e.target.checked }))}
                    className="h-4 w-4 accent-[#ff6b00]"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#ff9d52]">
                      <Flame className="h-3.5 w-3.5" />
                      Feature in Live Flash Sales Marquee
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Displays your product in the scrolling right-to-left Flash Sales section
                    </div>
                  </div>
                </label>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs text-slate-300">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe your product or digital offer..."
                  className="w-full rounded-xl border border-white/15 bg-[#050f2b] px-3.5 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>{editingProduct ? 'Save Changes' : 'Publish Free to Mega Store'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

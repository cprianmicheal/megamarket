import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  CreditCard,
  Info,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { KOGI_DELIVERY_ZONES } from '../data/initialStoreData';
import { apiRequest } from '../lib/api';
import {
  CartItem,
  CheckoutQuoteResponse,
  Order,
  Product,
  ServiceConfigStatus,
  UserAccount,
} from '../types/store';
import { ProductArtwork } from './ProductArtwork';
import { UserAvatar } from './UserAvatar';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  products: Product[];
  currentUser: UserAccount | null;
  activePromoCode: string | null;
  activeAffiliateCode: string | null;
  configStatus: ServiceConfigStatus;
  onUpdateQty: (productId: string, delta: number) => void;
  onToggleSavedForLater: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
  onApplyPromo: (code: string | null) => void;
  onApplyAffiliateCode: (code: string | null) => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    kogiZone: string;
    deliveryFee: number;
    address: string;
    paymentMethod: 'pay_on_delivery' | 'paystack';
    affiliateCode?: string;
  }) => Promise<{
    order: Order | null;
    paystackInit?: {
      configured: boolean;
      authorizationUrl?: string;
      error?: string;
    } | null;
  }>;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  cart,
  products,
  currentUser,
  activePromoCode,
  activeAffiliateCode,
  configStatus,
  onUpdateQty,
  onToggleSavedForLater,
  onRemoveItem,
  onApplyPromo,
  onApplyAffiliateCode,
  onPlaceOrder,
}) => {
  const [promoInput, setPromoInput] = useState(activePromoCode || '');
  const [refInput, setRefInput] = useState(activeAffiliateCode || '');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pay_on_delivery' | 'paystack'>('pay_on_delivery');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState(currentUser?.fullName || '');
  const [customerEmail, setCustomerEmail] = useState(currentUser?.email || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [selectedZoneId, setSelectedZoneId] = useState(KOGI_DELIVERY_ZONES[0].id);
  const [address, setAddress] = useState(currentUser?.deliveryAddresses?.[0] || '');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [paystackNote, setPaystackNote] = useState<string | null>(null);
  const [liveQuote, setLiveQuote] = useState<CheckoutQuoteResponse | null>(null);

  useEffect(() => {
    if (currentUser) {
      setCustomerName((prev) => prev || currentUser.fullName);
      setCustomerEmail((prev) => prev || currentUser.email);
      setCustomerPhone((prev) => prev || currentUser.phone);
      if (currentUser.deliveryAddresses?.[0]) {
        setAddress((prev) => prev || currentUser.deliveryAddresses![0]);
      }
    }
  }, [currentUser]);

  const activeItems = useMemo(
    () =>
      cart
        .filter((i) => !i.savedForLater)
        .map((item) => {
          const product = products.find((p) => p.id === item.productId);
          return product ? { ...item, product } : null;
        })
        .filter(
          (x): x is { productId: string; quantity: number; savedForLater?: boolean; product: Product } =>
            Boolean(x)
        ),
    [cart, products]
  );

  const savedLaterItems = useMemo(
    () =>
      cart
        .filter((i) => i.savedForLater)
        .map((item) => {
          const product = products.find((p) => p.id === item.productId);
          return product ? { ...item, product } : null;
        })
        .filter(
          (x): x is { productId: string; quantity: number; savedForLater?: boolean; product: Product } =>
            Boolean(x)
        ),
    [cart, products]
  );

  const selectedZone =
    KOGI_DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || KOGI_DELIVERY_ZONES[0];

  // Fetch authoritative fee quote from backend whenever cart/zone/promo changes
  useEffect(() => {
    if (!open || activeItems.length === 0) {
      setLiveQuote(null);
      return;
    }
    let cancelled = false;
    apiRequest<CheckoutQuoteResponse>('/api/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({
        items: activeItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        kogiZone: selectedZone.name,
        promoCode: activePromoCode || undefined,
      }),
    })
      .then((q) => {
        if (!cancelled) setLiveQuote(q);
      })
      .catch(() => {
        if (!cancelled) setLiveQuote(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeItems, selectedZone.name, activePromoCode]);

  if (!open) return null;

  const fallbackSubtotal = activeItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const qualifiesPromo = activePromoCode === 'ALEX15' && fallbackSubtotal >= 100;
  const vipTier = currentUser?.vipTier || 'Bronze';
  const vipPct =
    vipTier === 'Platinum' ? 0.15 : vipTier === 'Gold' ? 0.1 : vipTier === 'Silver' ? 0.05 : 0;
  const fallbackDiscount = qualifiesPromo
    ? Number((fallbackSubtotal * 0.15).toFixed(2))
    : vipPct > 0
      ? Number((fallbackSubtotal * vipPct).toFixed(2))
      : 0;
  const fallbackDelivery =
    activeItems.length === 0 ? 0 : vipTier === 'Platinum' ? 0 : selectedZone.deliveryFee;

  const subtotal = liveQuote?.subtotal ?? fallbackSubtotal;
  const discount = liveQuote?.discount ?? fallbackDiscount;
  const deliveryFee = liveQuote?.deliveryFee ?? fallbackDelivery;
  const customerServiceFee = liveQuote?.customerServiceFee ?? 0;
  const totalDue =
    liveQuote?.total ??
    Math.max(0, Number((subtotal - discount + deliveryFee + customerServiceFee).toFixed(2)));
  const estimatedProcessorFee = liveQuote?.estimatedProcessorFee ?? 0;

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setPaystackNote(null);
    setSubmitting(true);
    try {
      const res = await onPlaceOrder({
        customerName: customerName.trim() || currentUser?.fullName || 'Valued Buyer',
        customerEmail: customerEmail.trim() || currentUser?.email || 'buyer@megastore.ng',
        customerPhone: customerPhone.trim(),
        kogiZone: selectedZone.name,
        deliveryFee,
        address: address.trim(),
        paymentMethod,
        affiliateCode: refInput.trim() || activeAffiliateCode || undefined,
      });
      if (res.paystackInit) {
        if (res.paystackInit.configured && res.paystackInit.authorizationUrl) {
          window.location.href = res.paystackInit.authorizationUrl;
          return;
        }
        setPaystackNote(
          res.paystackInit.error ||
            'Paystack payment gateway requires PAYSTACK_SECRET_KEY in environment secrets. Order recorded as Pending Payment.'
        );
      }
      if (res.order) {
        setCompletedOrder(res.order);
        setCheckoutOpen(false);
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#0B1F3A]/65 backdrop-blur-xs" onClick={onClose} />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white text-[#172033] shadow-2xl">
        {/* Navy Header */}
        <div className="flex items-center justify-between bg-[#102B50] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#F58220]" />
            <h2 className="font-display text-lg font-bold">Your Bag</h2>
            <span className="text-xs text-slate-300 tabular-nums">
              ({activeItems.reduce((s, i) => s + i.quantity, 0)} items)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCompletedOrder(null);
              onClose();
            }}
            aria-label="Close bag"
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[#F4F6F9] p-5 space-y-4">
          {completedOrder ? (
            <div className="rounded-[14px] border border-emerald-200 bg-white p-6 text-center space-y-3.5 shadow-xs">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A36A]" />
              <h3 className="font-display text-lg font-bold text-[#102B50]">
                Order #{completedOrder.id} Placed
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Seller suborders created and notified for{' '}
                <strong className="text-[#102B50]">{completedOrder.kogiZone}</strong>. Tracking
                codes are issued as soon as each seller accepts fulfillment.
              </p>
              {paystackNote && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-[11px] text-amber-800">
                  {paystackNote}
                </div>
              )}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3.5 text-xs space-y-1.5 tabular-nums text-left">
                <div className="flex justify-between text-[#64748B]">
                  <span>Payment Mode</span>
                  <span className="text-[#16A36A] font-semibold">{completedOrder.paymentMethod}</span>
                </div>
                {completedOrder.deliveryOtp && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>Delivery OTP</span>
                    <span className="font-mono-num font-bold text-[#F58220]">
                      {completedOrder.deliveryOtp}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#64748B]">
                  <span>Subtotal + Delivery + Service Fee</span>
                  <span>
                    ₦{completedOrder.subtotal.toFixed(2)} + ₦{completedOrder.deliveryFee.toFixed(2)}
                    {completedOrder.customerServiceFee
                      ? ` + ₦${completedOrder.customerServiceFee.toFixed(2)}`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 font-bold text-[#102B50]">
                  <span>Total</span>
                  <span className="text-[#F58220]">₦{completedOrder.total.toFixed(2)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompletedOrder(null);
                  onClose();
                }}
                className="w-full rounded-xl bg-[#F58220] py-2.5 text-xs font-bold text-white"
              >
                Continue Shopping
              </button>
            </div>
          ) : activeItems.length === 0 && savedLaterItems.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="mx-auto h-10 w-10 text-[#F58220]" />
              <p className="text-sm font-bold text-[#102B50]">Your Mega Store bag is empty</p>
              <p className="text-xs text-[#64748B]">
                Enjoy Delivery Before Pay across all Kogi State LGAs or pay online with Paystack.
              </p>
            </div>
          ) : checkoutOpen ? (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#102B50]">
                  Mega Store Checkout
                </h3>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="rounded-lg px-2.5 py-1 text-xs font-bold text-[#F58220]"
                >
                  Back to Bag
                </button>
              </div>

              {currentUser && (
                <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
                  <UserAvatar
                    avatarUrl={currentUser.avatarUrl}
                    name={currentUser.fullName}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#102B50] truncate">
                      {currentUser.fullName}
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">{currentUser.email}</div>
                  </div>
                  <span className="rounded-md bg-[#F58220]/15 px-2 py-0.5 text-[10px] font-bold text-[#F58220] shrink-0">
                    {currentUser.vipTier || 'Bronze'} VIP
                  </span>
                </div>
              )}

              {checkoutError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-[#DC3545]">
                  {checkoutError}
                </div>
              )}

              {/* Payment Method Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#64748B]">Select Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('pay_on_delivery')}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold text-left ${
                      paymentMethod === 'pay_on_delivery'
                        ? 'border-[#F58220] bg-orange-50 text-[#102B50]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    <Truck className="h-4 w-4 shrink-0 text-[#16A36A]" />
                    <span>Kogi Delivery Before Pay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paystack')}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold text-left ${
                      paymentMethod === 'paystack'
                        ? 'border-[#F58220] bg-orange-50 text-[#102B50]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    <CreditCard className="h-4 w-4 shrink-0 text-[#F58220]" />
                    <span>Paystack Card / Bank</span>
                  </button>
                </div>
                {paymentMethod === 'paystack' && !configStatus.paystackConfigured && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Paystack online payment requires <strong>PAYSTACK_SECRET_KEY</strong> in
                      environment secrets.
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">Full Name</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter receiver full name"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#64748B]">Phone (for Rider)</label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+234 803..."
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm text-[#172033] focus:border-[#F58220] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#64748B]">Email</label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B] flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#F58220]" />
                  <span>Kogi State LGA / Delivery Zone</span>
                </label>
                <select
                  value={selectedZoneId}
                  onChange={(e) => setSelectedZoneId(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:outline-none"
                >
                  {KOGI_DELIVERY_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} — ₦{z.deliveryFee} ({z.eta})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">
                  Street Address &amp; Landmark
                </label>
                <textarea
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House number, street, junction or campus landmark in Kogi State"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">
                  Affiliate Referral Code (Optional)
                </label>
                <input
                  type="text"
                  value={refInput}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setRefInput(val);
                    onApplyAffiliateCode(val || null);
                  }}
                  placeholder="e.g. KEMI10"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-mono-num font-bold text-[#102B50] focus:border-[#F58220] focus:outline-none"
                />
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {activeItems.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-3 rounded-[14px] border border-[#E2E8F0] bg-white p-3"
                >
                  <ProductArtwork
                    artworkType={product.artworkType}
                    imageUrl={product.imageUrl}
                    alt={product.name}
                    className="h-16 w-16 shrink-0 rounded-lg border border-[#E2E8F0] bg-white"
                  />
                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-xs font-bold text-[#102B50]">
                          {product.name}
                        </h4>
                        <div className="text-[11px] text-[#64748B] truncate">
                          Sold by {product.sellerName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`Remove ${product.name}`}
                        className="rounded-md p-1 text-[#64748B] hover:text-[#DC3545]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          aria-label="Decrease quantity"
                          className="rounded p-0.5 text-[#102B50]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[18px] text-center text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label="Increase quantity"
                          className="rounded p-0.5 text-[#102B50]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSavedForLater(product.id)}
                          className="text-[10px] font-semibold text-[#64748B] rounded px-1.5 py-0.5 border border-[#E2E8F0]"
                        >
                          Save for later
                        </button>
                        <span className="font-mono-num text-xs font-bold text-[#102B50]">
                          ₦{(product.price * quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {savedLaterItems.length > 0 && (
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
                    <BookmarkCheck className="h-3.5 w-3.5 text-[#F58220]" />
                    <span>Saved for Later ({savedLaterItems.length})</span>
                  </div>
                  {savedLaterItems.map(({ product }) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-xs"
                    >
                      <span className="truncate font-semibold text-[#102B50]">{product.name}</span>
                      <button
                        type="button"
                        onClick={() => onToggleSavedForLater(product.id)}
                        className="rounded-lg bg-[#F58220] px-2.5 py-1 text-[10px] font-bold text-white"
                      >
                        Move to Bag
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Transparent Fee Breakdown & Checkout Footer */}
        {activeItems.length > 0 && !completedOrder && (
          <div className="border-t border-[#E2E8F0] bg-white p-5 space-y-3.5">
            {!checkoutOpen && (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (ALEX15)"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2 pl-9 pr-3 text-xs text-[#172033] focus:border-[#F58220] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onApplyPromo(promoInput.trim() || null)}
                  className="rounded-xl bg-[#102B50] px-4 py-2 text-xs font-bold text-white"
                >
                  Apply
                </button>
              </div>
            )}

            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#64748B]">
                <span>Product Subtotal</span>
                <span className="font-semibold text-[#172033]">₦{subtotal.toFixed(2)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#16A36A] font-semibold">
                  <span>{qualifiesPromo ? `Promo (${activePromoCode})` : `${vipTier} VIP Discount`}</span>
                  <span>-₦{discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#64748B]">
                <span>Kogi Delivery Fee ({selectedZone.name.split(' ')[0]})</span>
                <span className="font-semibold text-[#172033]">
                  {deliveryFee === 0 ? 'FREE' : `₦${deliveryFee.toFixed(2)}`}
                </span>
              </div>
              {customerServiceFee > 0 && (
                <div className="flex justify-between text-[#64748B]">
                  <span>Customer Platform / Service Fee</span>
                  <span className="font-semibold text-[#172033]">
                    ₦{customerServiceFee.toFixed(2)}
                  </span>
                </div>
              )}
              {paymentMethod === 'paystack' && estimatedProcessorFee > 0 && (
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <Info className="h-3 w-3 text-[#F58220]" />
                    Est. Paystack Processor Fee (separate)
                  </span>
                  <span>~₦{estimatedProcessorFee.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E2E8F0] text-base font-bold text-[#102B50]">
                <span>{paymentMethod === 'paystack' ? 'Payable via Paystack' : 'Due on Delivery'}</span>
                <span className="font-mono-num text-[#F58220]">₦{totalDue.toFixed(2)}</span>
              </div>
            </div>

            {checkoutOpen ? (
              <button
                type="submit"
                disabled={submitting}
                form="checkout-form"
                className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white shadow-xs hover:bg-[#e07114]"
              >
                {submitting
                  ? 'Processing Order...'
                  : paymentMethod === 'paystack'
                    ? `Proceed to Paystack · ₦${totalDue.toFixed(2)}`
                    : `Confirm Pay-on-Delivery · ₦${totalDue.toFixed(2)}`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white shadow-xs hover:bg-[#e07114]"
              >
                Checkout (Kogi Delivery or Paystack)
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};

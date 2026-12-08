import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Package,
  Radio,
  Search,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatNaira } from '../lib/currency';
import {
  SellerSuborder,
  SuborderFulfillmentStatus,
  TrackingLookupResponse,
} from '../types/store';

interface OrderTrackingViewProps {
  initialTrackingCode?: string | null;
  userSuborders: SellerSuborder[];
  liveRevision: number;
  onToast: (msg: string) => void;
}

const TIMELINE_STEPS: Array<{
  key: string;
  label: string;
}> = [
  { key: 'order_received', label: 'Order Received & Payment Verified' },
  { key: 'processing', label: 'Processing & Packing' },
  { key: 'preparing', label: 'Preparing for Dispatch' },
  { key: 'shipped', label: 'Shipped from Hub' },
  { key: 'in_transit', label: 'In Transit' },
  { key: 'arrived_facility', label: 'Arrived at Local Facility' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered & Completed' },
];

const STATUS_INDEX: Record<string, number> = {
  new_order: 0,
  'New Orders': 0,
  'Order Received': 0,
  'Payment Pending': 0,
  'Payment Confirmed': 0,
  accepted: 1,
  'Accepted Orders': 1,
  processing: 1,
  Processing: 1,
  'Preparing for Dispatch': 2,
  ready_for_dispatch: 2,
  'Ready for Dispatch': 2,
  Shipped: 3,
  dispatched: 3,
  Dispatched: 3,
  in_transit: 4,
  'In Transit': 4,
  'Arrived at Local Facility': 5,
  out_for_delivery: 6,
  'Out for Delivery': 6,
  delivered: 7,
  Delivered: 7,
  Completed: 7,
  rejected: -2,
  'Rejected Orders': -2,
  cancelled: -2,
  Cancelled: -2,
  returned: -2,
  Returned: -2,
  'Refund Requested': -2,
  Refunded: -2,
};

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  initialTrackingCode,
  userSuborders,
  liveRevision,
  onToast,
}) => {
  const [queryCode, setQueryCode] = useState(
    initialTrackingCode ||
      userSuborders.find((s) => s.trackingCode)?.trackingCode ||
      'MEGA-2026-84102914'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<TrackingLookupResponse | null>(null);

  const performLookup = useCallback(async (codeToFetch: string) => {
    const clean = codeToFetch.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<TrackingLookupResponse>(
        `/api/tracking/${encodeURIComponent(clean)}`
      );
      setTracking(data);
    } catch (err) {
      setTracking(null);
      setError(err instanceof Error ? err.message : 'Tracking code not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialTrackingCode) {
      setQueryCode(initialTrackingCode);
      performLookup(initialTrackingCode);
    } else if (queryCode) {
      performLookup(queryCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackingCode]);

  // Refresh active tracking lookup automatically whenever a WebSocket shipment/GPS update arrives
  useEffect(() => {
    if (liveRevision > 0 && tracking?.trackingCode) {
      performLookup(tracking.trackingCode);
    }
  }, [liveRevision, tracking?.trackingCode, performLookup]);

  const activeIdx = useMemo(() => {
    if (!tracking) return -1;
    return STATUS_INDEX[tracking?.status ?? ''] ?? -1;
  }, [tracking]);

  const shipment = tracking?.shipment;
  const isDeliveredFinal = ['delivered', 'Delivered', 'Completed'].includes(tracking?.status || '');
  const hasRealGps =
    Boolean(shipment?.liveGpsEnabled) &&
    typeof shipment?.liveLat === 'number' &&
    typeof shipment?.liveLng === 'number' &&
    !isDeliveredFinal;

  return (
    <section className="space-y-5">
      {/* Header & Search Card */}
      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#F58220]">
              <Truck className="h-4 w-4" />
              <span>Mega Store Live Order &amp; Kogi Shipment Tracker</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#102B50] mt-1">
              Track My Order
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Enter your unique tracking code (e.g. MEGA-2026-XXXXXXXX) issued when the seller
              confirmed your order.
            </p>
          </div>
          {tracking?.estimatedDelivery && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2 text-right">
              <div className="text-[11px] font-medium text-[#64748B]">Estimated Arrival</div>
              <div className="text-xs font-bold text-[#102B50]">{tracking.estimatedDelivery}</div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLookup(queryCode);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              required
              value={queryCode}
              onChange={(e) => setQueryCode(e.target.value.toUpperCase())}
              placeholder="Enter tracking code (MEGA-2026-XXXXXXXX)"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2.5 pl-10 pr-4 font-mono-num text-sm font-semibold text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-[#F58220] px-6 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#e07114] transition disabled:opacity-60"
          >
            {loading ? 'Searching...' : 'Track Shipment'}
          </button>
        </form>

        {/* Quick Select User Suborders */}
        {userSuborders.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-semibold text-[#64748B]">
              Your Recent Vendor Shipments:
            </div>
            <div className="flex flex-wrap gap-2">
              {userSuborders.slice(0, 6).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    if (sub.trackingCode) {
                      setQueryCode(sub.trackingCode);
                      performLookup(sub.trackingCode);
                    } else {
                      onToast(
                        `Order #${sub.parentOrderId} (${sub.sellerName}) is awaiting seller confirmation before a tracking code is generated.`
                      );
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    sub.trackingCode && tracking?.trackingCode === sub.trackingCode
                      ? 'border-[#F58220] bg-[#F58220]/10 text-[#102B50]'
                      : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#172033] hover:border-[#102B50]/30'
                  }`}
                >
                  <Package className="h-3.5 w-3.5 text-[#F58220]" />
                  <span className="font-mono-num">
                    {sub.trackingCode || `Pending · #${sub.parentOrderId}`}
                  </span>
                  <span className="text-[10px] text-[#64748B]">({sub.status.replace(/_/g, ' ')})</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-[14px] border border-[#DC3545]/30 bg-rose-50 px-5 py-4 text-sm font-medium text-[#DC3545]">
          {error}
        </div>
      )}

      {tracking && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Shipment Summary + 7-Stage Fulfillment Timeline */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Tracking Code
                  </div>
                  <div className="font-mono-num text-xl font-extrabold text-[#102B50]">
                    {tracking.trackingCode}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#172033]">
                      <Store className="h-3.5 w-3.5 text-[#F58220]" />
                      {tracking.sellerName}
                    </span>
                    <span>· Order #{tracking.parentOrderId}</span>
                    <span>· {tracking.kogiZone}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {tracking.paymentStatus && (
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase ${
                        tracking.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-[#16A36A] border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      Payment: {tracking.paymentStatus.replace(/_/g, ' ')}
                    </span>
                  )}
                  <span
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                      isDeliveredFinal
                        ? 'bg-emerald-50 text-[#16A36A] border border-emerald-200'
                        : ['rejected', 'Rejected Orders', 'cancelled', 'Cancelled', 'returned', 'Returned', 'Refund Requested', 'Refunded'].includes(
                              tracking.status || ''
                            )
                          ? 'bg-rose-50 text-[#DC3545] border border-rose-200'
                          : 'bg-orange-50 text-[#F58220] border border-orange-200'
                    }`}
                  >
                    {tracking?.status?.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              {/* Step Progress */}
              {activeIdx >= 0 ? (
                <div className="space-y-3">
                  {TIMELINE_STEPS.map((step, idx) => {
                    const done = idx <= activeIdx;
                    const current = idx === activeIdx;
                    return (
                      <div key={step.key} className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            done
                              ? 'bg-[#16A36A] text-white'
                              : 'border border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B]'
                          }`}
                        >
                          {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-sm font-semibold ${
                              current
                                ? 'text-[#F58220]'
                                : done
                                  ? 'text-[#172033]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {step.label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-[#DC3545] font-medium">
                  This vendor shipment is currently marked as{' '}
                  <strong className="uppercase">{tracking?.status}</strong>.
                  {tracking?.rejectionReason ? ` Reason: ${tracking.rejectionReason}` : ''}
                </div>
              )}

              {/* Items in this vendor suborder */}
              <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
                <div className="text-xs font-bold text-[#102B50]">
                  Items in This Vendor Package ({tracking?.items?.length ?? 0})
                </div>
                <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#F4F6F9]">
                  {(tracking?.items ?? []).map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-[#172033]">
                        {item.name} × {item.quantity}
                      </span>
                      <span className="font-mono-num font-bold text-[#102B50]">
                        {formatNaira(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Checkpoint Events Log */}
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#102B50]">
                  Shipment Checkpoint History
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A36A]">
                  <Radio className="h-3.5 w-3.5" /> Live Sync Active
                </span>
              </div>
              <div className="space-y-3">
                {tracking?.events?.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#102B50]">
                        {ev.stepLabel || (ev.status ? ev.status.replace(/_/g, ' ') : 'Checkpoint')}
                        {(ev.locationText || ev.locationLabel)
                          ? ` · ${ev.locationText || ev.locationLabel}`
                          : ''}
                      </div>
                      <div className="text-[#64748B]">{ev.note}</div>
                      {ev.actorName && (
                        <div className="text-[10px] text-[#64748B]">Updated by: {ev.actorName}</div>
                      )}
                    </div>
                    <div className="shrink-0 text-right text-[11px] text-[#64748B] font-mono-num">
                      {new Date(ev.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Courier Info & Mode A / Mode B Real GPS Panel */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-[#102B50] flex items-center gap-2">
                <Navigation className="h-4 w-4 text-[#F58220]" />
                <span>Courier &amp; Real-Time Location</span>
              </h3>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Carrier / Partner</span>
                  <span className="font-bold text-[#172033]">
                    {shipment?.carrierName || 'Mega Store Kogi Express'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Destination Zone</span>
                  <span className="font-semibold text-[#172033]">{tracking.kogiZone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Delivery Address</span>
                  <span className="font-medium text-[#172033] text-right max-w-[200px]">
                    {tracking.shippingAddress}
                  </span>
                </div>
                {shipment?.riderName && (
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Assigned Rider</span>
                    <span className="font-semibold text-[#172033]">
                      {shipment.riderName}
                      {shipment.riderPhone ? ` (${shipment.riderPhone})` : ''}
                    </span>
                  </div>
                )}
              </div>

              {hasRealGps && shipment ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-[#16A36A] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Radio className="h-3.5 w-3.5 animate-pulse" />
                      Courier GPS Active
                    </span>
                    <span className="font-mono-num">
                      {shipment.liveLat!.toFixed(5)}, {shipment.liveLng!.toFixed(5)}
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
                    <iframe
                      title="Live Courier Location Map"
                      className="h-60 w-full border-0"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                        shipment.liveLng! - 0.02
                      }%2C${shipment.liveLat! - 0.02}%2C${shipment.liveLng! + 0.02}%2C${
                        shipment.liveLat! + 0.02
                      }&layer=mapnik&marker=${shipment.liveLat!}%2C${shipment.liveLng!}`}
                    />
                  </div>
                  {shipment.liveGpsUpdatedAt && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Last courier ping: {new Date(shipment.liveGpsUpdatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#102B50]">
                    <MapPin className="h-4 w-4 text-[#F58220]" />
                    <span>
                      {isDeliveredFinal
                        ? 'Delivery Completed — Live GPS Ended'
                        : 'Verified Hub & Corridor Checkpoints'}
                    </span>
                  </div>
                  <p className="text-[#64748B] leading-relaxed">
                    {isDeliveredFinal
                      ? 'Courier live location sharing automatically terminated upon verified customer delivery.'
                      : 'Courier live GPS map renders automatically here once an assigned dispatcher enables live GPS sharing while Out for Delivery.'}
                  </p>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#102B50] p-3.5 text-xs text-white">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#F58220] mt-0.5" />
                <span>
                  Customer addresses are privacy-protected for anonymous lookups. Sign in with the
                  buyer account to view exact street details and live dispatch pings.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  Megaphone,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { apiRequest, getClientAdminToken } from '../lib/api';
import { formatNaira } from '../lib/currency';
import {
  AdBanner,
  DeliveryZoneConfig,
  FlashAnnouncement,
  MarketingIntegrationConfig,
  PlatformChargeConfig,
  RevenueReportPayload,
  SellerSuborder,
  SuborderFulfillmentStatus,
} from '../types/store';

/* ── 1. REVENUE & CHARGES MANAGEMENT (8 CONFIGURABLE CHARGES + DELIVERY ZONES) ── */
export const AdminRevenueChargesView: React.FC<{
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ onRefreshBootstrap, onToast }) => {
  const [charges, setCharges] = useState<PlatformChargeConfig[]>([]);
  const [zones, setZones] = useState<DeliveryZoneConfig[]>([]);
  const [saving, setSaving] = useState(false);

  const loadCharges = useCallback(async () => {
    try {
      const res = await apiRequest<{
        charges: PlatformChargeConfig[];
        deliveryZones: DeliveryZoneConfig[];
      }>('/api/admin/charges', { useAdminToken: true });
      setCharges(res.charges);
      setZones(res.deliveryZones);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load revenue charges.');
    }
  }, [onToast]);

  useEffect(() => {
    loadCharges();
  }, [loadCharges]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/charges', {
        method: 'PUT',
        useAdminToken: true,
        body: JSON.stringify({ charges, deliveryZones: zones }),
      });
      await Promise.all([loadCharges(), onRefreshBootstrap()]);
      onToast('Platform revenue charges and Kogi delivery fees updated!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save charges.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#102B50]">
              Revenue &amp; Platform Charges Configuration (8 Streams)
            </h2>
            <p className="text-xs text-[#64748B]">
              Enable/disable each fee, choose fixed or percentage mode, set min/max caps, and keep
              all charges transparent before checkout.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="rounded-xl bg-[#F58220] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#e07114] disabled:opacity-60"
          >
            {saving ? 'Saving Charges...' : 'Save All Charges & Delivery Rates'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {charges.map((ch, idx) => (
            <div
              key={ch.chargeKey || ch.key || idx}
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#102B50]">{ch.label}</div>
                  <div className="text-[11px] text-[#64748B]">
                    Generated Revenue:{' '}
                    <strong className="font-mono-num text-[#16A36A]">
                      {formatNaira(Number(ch.revenueGenerated || 0))}
                    </strong>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#172033] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ch.enabled}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, enabled: e.target.checked } : item
                        )
                      )
                    }
                    className="h-4 w-4 accent-[#F58220]"
                  />
                  <span>{ch.enabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B]">Mode</label>
                  <select
                    value={ch.mode}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, mode: e.target.value as 'fixed' | 'percent' }
                            : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-[#172033]"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed (₦ Naira)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B]">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={ch.amount}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, amount: Number(e.target.value) || 0 } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 font-mono-num text-[#172033]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B]">Min Cap</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={ch.minAmount}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, minAmount: Number(e.target.value) || 0 } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 font-mono-num text-[#172033]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B]">Max Cap (0=none)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={ch.maxAmount}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, maxAmount: Number(e.target.value) || 0 } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 font-mono-num text-[#172033]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-semibold text-[#64748B]">Currency</label>
                  <select
                    value={ch.currency}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, currency: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-[#172033]"
                  >
                    <option value="NGN">NGN (₦)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-semibold text-[#64748B]">Applies When</label>
                  <input
                    type="text"
                    value={ch.appliesWhen}
                    onChange={(e) =>
                      setCharges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, appliesWhen: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[#172033]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Kogi Delivery Zone Pricing */}
      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 overflow-x-auto">
        <h3 className="font-display text-base font-bold text-[#102B50]">
          Kogi State Delivery Zone Fees &amp; ETAs
        </h3>
        <table className="w-full text-left text-xs min-w-[680px]">
          <thead className="border-b border-[#E2E8F0] text-[#64748B] uppercase">
            <tr>
              <th className="py-2 pr-3">Zone / LGA</th>
              <th className="py-2 pr-3">Fee (₦)</th>
              <th className="py-2 pr-3">Per Kg Extra (₦)</th>
              <th className="py-2 pr-3">Estimated ETA</th>
              <th className="py-2 pl-3">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {zones.map((z, idx) => (
              <tr key={z.id}>
                <td className="py-2 pr-3 font-semibold text-[#172033]">{z.name}</td>
                <td className="py-2 pr-3">
                  <input
                    type="number"
                    step="50"
                    min={0}
                    value={z.deliveryFee}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, deliveryFee: Number(e.target.value) || 0 } : item
                        )
                      )
                    }
                    className="w-24 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 font-mono-num"
                  />
                </td>
                <td className="py-2 pr-3">
                  <input
                    type="number"
                    step="50"
                    min={0}
                    value={z.perKgFee}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, perKgFee: Number(e.target.value) || 0 } : item
                        )
                      )
                    }
                    className="w-24 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 font-mono-num"
                  />
                </td>
                <td className="py-2 pr-3">
                  <input
                    type="text"
                    value={z.eta}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, eta: e.target.value } : item))
                      )
                    }
                    className="w-40 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1"
                  />
                </td>
                <td className="py-2 pl-3">
                  <input
                    type="checkbox"
                    checked={z.isActive ?? z.enabled ?? true}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, isActive: e.target.checked, enabled: e.target.checked }
                            : item
                        )
                      )
                    }
                    className="h-4 w-4 accent-[#F58220]"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ── 2. ADMIN REVENUE ANALYTICS & CSV EXPORT ─────────────────────────────────── */
export const AdminRevenueAnalyticsView: React.FC<{
  onToast: (msg: string) => void;
}> = ({ onToast }) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState<RevenueReportPayload | null>(null);

  const loadReport = useCallback(async () => {
    try {
      const q = new URLSearchParams();
      if (fromDate) q.set('from', fromDate);
      if (toDate) q.set('to', toDate);
      const data = await apiRequest<RevenueReportPayload>(
        `/api/admin/revenue-report${q.toString() ? `?${q.toString()}` : ''}`,
        { useAdminToken: true }
      );
      setReport(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load revenue report.');
    }
  }, [fromDate, toDate, onToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownloadCsv = async () => {
    try {
      const q = new URLSearchParams({ format: 'csv' });
      if (fromDate) q.set('from', fromDate);
      if (toDate) q.set('to', toDate);
      const token = getClientAdminToken();
      const res = await fetch(`/api/admin/revenue-report?${q.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}`, 'x-admin-token': token } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('CSV export failed.');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `megastore-revenue-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Revenue CSV downloaded!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const s = report?.summary;

  return (
    <div className="space-y-5">
      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#102B50]">
            Platform Financial Ledger &amp; Revenue Breakdown
          </h2>
          <p className="text-xs text-[#64748B]">
            Platform fees are tracked separately from Paystack processor fees, seller net earnings,
            and affiliate commissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1.5 text-[#172033]"
          />
          <span className="text-[#64748B]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2.5 py-1.5 text-[#172033]"
          />
          <button
            type="button"
            onClick={loadReport}
            className="rounded-lg bg-[#102B50] px-3 py-1.5 font-bold text-white"
          >
            Apply Range
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F58220] px-3.5 py-1.5 font-bold text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'Gross Sales Volume', val: s.grossSales, tone: 'text-[#102B50]' },
            { label: 'Total Platform Revenue', val: s.totalPlatformRevenue, tone: 'text-[#16A36A]' },
            { label: 'Customer Service Fees', val: s.customerServiceFees, tone: 'text-[#172033]' },
            { label: 'Delivery Fee Revenue', val: s.deliveryFees, tone: 'text-[#172033]' },
            { label: 'Seller Commission Revenue', val: s.sellerCommissionRevenue, tone: 'text-[#16A36A]' },
            { label: 'Affiliate Membership Fees', val: s.affiliateMembershipRevenue, tone: 'text-[#F58220]' },
            { label: 'Advertising Revenue', val: s.adRevenue, tone: 'text-[#F58220]' },
            { label: 'Paystack Processor Fees', val: s.paymentProcessorFees, tone: 'text-[#64748B]' },
            { label: 'Seller Net Earnings', val: s.sellerNetEarnings, tone: 'text-[#102B50]' },
            { label: 'Affiliate Payouts Paid', val: s.affiliatePayoutsPaid, tone: 'text-[#102B50]' },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-[14px] border border-[#E2E8F0] bg-white p-4 space-y-1"
            >
              <div className="text-[11px] font-medium text-[#64748B]">{k.label}</div>
              <div className={`font-mono-num text-xl font-extrabold ${k.tone}`}>
                {formatNaira(Number(k.val || 0))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 overflow-x-auto space-y-3">
        <h3 className="font-display text-sm font-bold text-[#102B50]">
          Recent Ledger &amp; Payment Records ({report?.records?.length ?? 0})
        </h3>
        <table className="w-full text-left text-xs min-w-[700px]">
          <thead className="border-b border-[#E2E8F0] text-[#64748B] uppercase">
            <tr>
              <th className="py-2 pr-3">Reference</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Gateway</th>
              <th className="py-2 pr-3">Amount (₦)</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pl-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {(report?.records || []).slice(0, 30).map((r) => (
              <tr key={r.id}>
                <td className="py-2 pr-3 font-mono-num font-bold text-[#102B50]">{r.reference}</td>
                <td className="py-2 pr-3 capitalize text-[#172033]">{r.type.replace(/_/g, ' ')}</td>
                <td className="py-2 pr-3 uppercase text-[#64748B]">{r.gateway}</td>
                <td className="py-2 pr-3 font-mono-num font-bold text-[#16A36A]">
                  {formatNaira(Number(r.amount))}
                </td>
                <td className="py-2 pr-3">
                  <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#16A36A]">
                    {r.status}
                  </span>
                </td>
                <td className="py-2 pl-3 text-[#64748B]">
                  {new Date(r.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ── 3. ADMIN DELIVERY & SHIPMENT CONTROL CENTER ─────────────────────────────── */
export const AdminDeliveryControlView: React.FC<{
  suborders: SellerSuborder[];
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ suborders, onRefreshBootstrap, onToast }) => {
  const [carrierInputs, setCarrierInputs] = useState<Record<string, string>>({});
  const [etaInputs, setEtaInputs] = useState<Record<string, string>>({});
  const [locationInputs, setLocationInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  const handleAssign = async (sub: SellerSuborder) => {
    try {
      await apiRequest(`/api/admin/shipments/${sub.shipmentId || sub.id}/assign`, {
        method: 'PATCH',
        useAdminToken: true,
        body: JSON.stringify({
          courierName: carrierInputs[sub.id] || sub.carrierName || 'Mega Store Kogi Express',
          estimatedDeliveryAt: etaInputs[sub.id] || sub.estimatedDeliveryAt || '',
          note: noteInputs[sub.id] || '',
        }),
      });
      await onRefreshBootstrap();
      onToast(`Courier updated for suborder #${sub.id}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to assign courier.');
    }
  };

  const handleStatusChange = async (subId: string, status: SuborderFulfillmentStatus) => {
    try {
      await apiRequest(`/api/seller/suborders/${subId}/status`, {
        method: 'PATCH',
        useAdminToken: true,
        body: JSON.stringify({
          status,
          locationText: locationInputs[subId] || '',
          note: noteInputs[subId] || '',
        }),
      });
      await onRefreshBootstrap();
      onToast(`Tracking status updated to ${status}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  return (
    <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-4 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#102B50] flex items-center gap-2">
            <Truck className="h-5 w-5 text-[#F58220]" />
            <span>Multi-Vendor Shipments &amp; Real-Time Tracking Control</span>
          </h2>
          <p className="text-xs text-[#64748B]">
            Update every shipment across all 14 tracking milestones, add checkpoint locations, assign couriers, and stream real-time buyer tracking updates.
          </p>
        </div>
      </div>

      <table className="w-full text-left text-xs min-w-[980px]">
        <thead className="border-b border-[#E2E8F0] text-[#64748B] uppercase">
          <tr>
            <th className="py-2 pr-3">Tracking / Parent</th>
            <th className="py-2 pr-3">Seller &amp; Buyer</th>
            <th className="py-2 pr-3">Location / Note</th>
            <th className="py-2 pr-3">Tracking Status</th>
            <th className="py-2 pr-3">Carrier &amp; ETA</th>
            <th className="py-2 pl-3">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0]">
          {suborders.map((sub) => (
            <tr key={sub.id}>
              <td className="py-2.5 pr-3">
                <div className="font-mono-num font-bold text-[#102B50]">
                  {sub.trackingCode || 'Not Yet Issued'}
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Order #{sub.parentOrderId || sub.orderId} · {formatNaira(sub.subtotal)}
                </div>
              </td>
              <td className="py-2.5 pr-3">
                <div className="font-semibold text-[#172033]">{sub.sellerName}</div>
                <div className="text-[11px] text-[#64748B]">
                  To: {sub.customerName} ({sub.kogiZone})
                </div>
              </td>
              <td className="py-2.5 pr-3 space-y-1">
                <input
                  type="text"
                  placeholder="Checkpoint location..."
                  value={locationInputs[sub.id] ?? ''}
                  onChange={(e) => setLocationInputs((p) => ({ ...p, [sub.id]: e.target.value }))}
                  className="w-40 block rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 text-[11px]"
                />
                <input
                  type="text"
                  placeholder="Tracking note..."
                  value={noteInputs[sub.id] ?? ''}
                  onChange={(e) => setNoteInputs((p) => ({ ...p, [sub.id]: e.target.value }))}
                  className="w-40 block rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 text-[11px]"
                />
              </td>
              <td className="py-2.5 pr-3">
                <select
                  value={sub.status}
                  onChange={(e) =>
                    handleStatusChange(sub.id, e.target.value as SuborderFulfillmentStatus)
                  }
                  className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1.5 text-xs font-semibold text-[#102B50]"
                >
                  {[
                    'Order Received',
                    'Payment Pending',
                    'Payment Confirmed',
                    'New Orders',
                    'Accepted Orders',
                    'Processing',
                    'Preparing for Dispatch',
                    'Ready for Dispatch',
                    'Shipped',
                    'Dispatched',
                    'In Transit',
                    'Arrived at Local Facility',
                    'Out for Delivery',
                    'Delivered',
                    'Completed',
                    'Cancelled',
                    'Rejected Orders',
                    'Returned',
                    'Refund Requested',
                    'Refunded',
                  ].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2.5 pr-3">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    defaultValue={sub.carrierName || 'Mega Store Express'}
                    onChange={(e) =>
                      setCarrierInputs((p) => ({ ...p, [sub.id]: e.target.value }))
                    }
                    className="w-36 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 text-[11px]"
                  />
                  <input
                    type="text"
                    defaultValue={sub.estimatedDelivery || '24 Hours'}
                    onChange={(e) => setEtaInputs((p) => ({ ...p, [sub.id]: e.target.value }))}
                    className="w-24 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 text-[11px]"
                  />
                </div>
              </td>
              <td className="py-2.5 pl-3">
                <button
                  type="button"
                  onClick={() => handleAssign(sub)}
                  className="rounded-lg bg-[#102B50] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#F58220]"
                >
                  Save Courier
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/* ── 4. ADMIN FLASH ANNOUNCEMENTS & NEWS CMS ─────────────────────────────────── */
export const AdminAnnouncementsView: React.FC<{
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ onRefreshBootstrap, onToast }) => {
  const [list, setList] = useState<FlashAnnouncement[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaText, setCtaText] = useState('Shop Flash Deals');
  const [ctaUrl, setCtaUrl] = useState('#flash-sales');
  const [audience, setAudience] = useState<'all' | 'buyers' | 'sellers' | 'affiliates'>('all');
  const [placement, setPlacement] = useState<'top_banner' | 'popup_modal'>('top_banner');
  const [maxImpressions, setMaxImpressions] = useState('3');
  const [expiresAt, setExpiresAt] = useState('');

  const loadList = useCallback(async () => {
    try {
      const res = await apiRequest<{ announcements: FlashAnnouncement[] }>(
        '/api/admin/announcements',
        { useAdminToken: true }
      );
      setList(res.announcements);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      try {
        const res = await apiRequest<{ url: string }>('/api/admin/media/upload', {
          method: 'POST',
          useAdminToken: true,
          body: JSON.stringify({ imageDataUrl: reader.result }),
        });
        setImageUrl(res.url);
        onToast('Announcement banner image uploaded!');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Upload failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/announcements', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          title,
          message,
          imageUrl: imageUrl || undefined,
          ctaText,
          ctaUrl,
          audience,
          placement,
          maxImpressionsPerUser: Number(maxImpressions) || 3,
          expiresAt: expiresAt || undefined,
          isActive: true,
        }),
      });
      setTitle('');
      setMessage('');
      setImageUrl('');
      await Promise.all([loadList(), onRefreshBootstrap()]);
      onToast('Flash Announcement published live!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save announcement.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-7 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3.5 text-xs"
        >
          <h2 className="font-display text-base font-bold text-[#102B50] flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#F58220]" />
            <span>Create Flash Announcement / News Banner</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline (e.g. Kogi Weekend Flash Blitz!)"
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
            <select
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as 'all' | 'buyers' | 'sellers' | 'affiliates')
              }
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            >
              <option value="all">Audience: All Visitors &amp; Users</option>
              <option value="buyers">Audience: Buyers Only</option>
              <option value="sellers">Audience: Sellers Only</option>
              <option value="affiliates">Audience: Affiliates Only</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Announcement message shown to targeted visitors..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={placement}
              onChange={(e) => setPlacement(e.target.value as 'top_banner' | 'popup_modal')}
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            >
              <option value="top_banner">Placement: Top Ticker Banner</option>
              <option value="popup_modal">Placement: Frequency-Capped Modal</option>
            </select>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              placeholder="CTA Button Label"
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={maxImpressions}
              onChange={(e) => setMaxImpressions(e.target.value)}
              placeholder="Max impressions / user"
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F4F6F9] px-3 py-2 text-[#102B50] font-semibold">
              <Upload className="h-4 w-4 text-[#F58220]" />
              <span>{imageUrl ? 'Banner Uploaded ✓' : 'Upload Banner Image (Optional)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageUpload(e.target.files?.[0])}
              />
            </label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F58220] px-5 py-2.5 font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Publish Announcement</span>
          </button>
        </form>

        {/* Live Storefront Preview */}
        <div className="lg:col-span-5 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-[#64748B]">
            Live Preview
          </div>
          <div className="rounded-xl border border-[#F58220]/40 bg-[#102B50] p-4 text-white space-y-2">
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Announcement preview"
                className="h-28 w-full rounded-lg object-cover"
              />
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-[#F58220] px-2 py-0.5 text-[10px] font-bold uppercase">
                {placement === 'top_banner' ? 'Top Banner' : 'Modal'} · {audience}
              </span>
            </div>
            <div className="font-display text-sm font-bold">
              {title || 'Announcement Headline Preview'}
            </div>
            <p className="text-xs text-slate-200">
              {message || 'Your targeted announcement copy will appear here.'}
            </p>
            <div className="inline-block rounded-lg bg-[#F58220] px-3 py-1 text-[11px] font-bold">
              {ctaText || 'Learn More'}
            </div>
          </div>
        </div>
      </div>

      {/* Existing Announcements */}
      <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-[#102B50]">
          Active &amp; Scheduled Announcements ({list.length})
        </h3>
        <div className="space-y-2.5">
          {list.map((ann) => (
            <div
              key={ann.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3.5 text-xs"
            >
              <div className="space-y-0.5 max-w-2xl">
                <div className="flex items-center gap-2 font-bold text-[#102B50]">
                  <span>{ann.title}</span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] border border-[#E2E8F0] uppercase">
                    {ann.placement} · {ann.audience}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      ann.isActive
                        ? 'bg-emerald-50 text-[#16A36A]'
                        : 'bg-slate-200 text-[#64748B]'
                    }`}
                  >
                    {ann.isActive ? 'Live' : 'Paused'}
                  </span>
                </div>
                <p className="text-[#64748B]">{ann.message}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/announcements/${ann.id}`, {
                      method: 'PUT',
                      useAdminToken: true,
                      body: JSON.stringify({ isActive: !ann.isActive }),
                    });
                    await Promise.all([loadList(), onRefreshBootstrap()]);
                  }}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#102B50]"
                >
                  {ann.isActive ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/announcements/${ann.id}`, {
                      method: 'DELETE',
                      useAdminToken: true,
                    });
                    await Promise.all([loadList(), onRefreshBootstrap()]);
                    onToast('Announcement deleted.');
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-[#DC3545]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── 5. ADVERTISING BANNERS, AFFILIATE NETWORK & INTEGRATIONS ────────────────── */
export const AdminMarketingAdsView: React.FC<{
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ onRefreshBootstrap, onToast }) => {
  const [banners, setBanners] = useState<AdBanner[]>([]);
  const [integrations, setIntegrations] = useState<MarketingIntegrationConfig>({
    adsensePubId: '',
    adsenseApproved: false,
    metaPixelId: '',
    ga4Id: '',
    gtmId: '',
  });
  const [commissions, setCommissions] = useState<
    Array<{
      id: string;
      affiliate_id: string;
      affiliate_name: string;
      order_id: string;
      amount: number;
      status: string;
      created_at: string;
    }>
  >([]);

  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerImg, setBannerImg] = useState('');
  const [bannerTarget, setBannerTarget] = useState('#flash-sales');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCommission, setInviteCommission] = useState('12');

  const loadData = useCallback(async () => {
    try {
      const [adRes, pubRes] = await Promise.all([
        apiRequest<{
          banners: AdBanner[];
          integrations: MarketingIntegrationConfig;
        }>('/api/admin/advertising', { useAdminToken: true }),
        apiRequest<{
          commissions: Array<{
            id: string;
            affiliate_id: string;
            affiliate_name: string;
            order_id: string;
            amount: number;
            status: string;
            created_at: string;
          }>;
        }>('/api/admin/revenue-report', { useAdminToken: true }),
      ]);
      setBanners(adRes.banners);
      setIntegrations(adRes.integrations);
      setCommissions(pubRes.commissions || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/marketing-integrations', {
        method: 'PUT',
        useAdminToken: true,
        body: JSON.stringify(integrations),
      });
      await Promise.all([loadData(), onRefreshBootstrap()]);
      onToast('Verified marketing & ad integrations saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid ID format.');
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/ad-banners', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          title: bannerTitle,
          subtitle: bannerSubtitle,
          imageUrl: bannerImg || '/src/assets/images/hero_mega_market.jpg',
          targetUrl: bannerTarget,
          placement: 'homepage_banner',
          isActive: true,
        }),
      });
      setBannerTitle('');
      setBannerSubtitle('');
      await Promise.all([loadData(), onRefreshBootstrap()]);
      onToast('Promotional Ad Banner published!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create banner.');
    }
  };

  const handleInviteAffiliate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ emailDispatch?: { status: string } }>(
        '/api/admin/affiliate-invites',
        {
          method: 'POST',
          useAdminToken: true,
          body: JSON.stringify({
            email: inviteEmail.trim(),
            commissionRate: Number(inviteCommission) || 10,
          }),
        }
      );
      setInviteEmail('');
      onToast(
        res.emailDispatch?.status === 'sent'
          ? 'Affiliate invitation email sent!'
          : 'Affiliate invitation logged (configure SMTP/Resend to email).'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to invite affiliate.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Internal Ad Banners */}
        <form
          onSubmit={handleCreateBanner}
          className="lg:col-span-6 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 text-xs"
        >
          <h2 className="font-display text-base font-bold text-[#102B50]">
            Internal Storefront Ad Banners
          </h2>
          <input
            type="text"
            required
            value={bannerTitle}
            onChange={(e) => setBannerTitle(e.target.value)}
            placeholder="Banner Headline"
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
          <input
            type="text"
            value={bannerSubtitle}
            onChange={(e) => setBannerSubtitle(e.target.value)}
            placeholder="Subtitle / Offer details"
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={bannerImg}
              onChange={(e) => setBannerImg(e.target.value)}
              placeholder="Image URL (or leave default)"
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
            <input
              type="text"
              value={bannerTarget}
              onChange={(e) => setBannerTarget(e.target.value)}
              placeholder="Target link (#flash-sales)"
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#F58220] px-4 py-2 font-bold text-white"
          >
            Publish Store Banner
          </button>

          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            {banners.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-2.5"
              >
                <div>
                  <div className="font-bold text-[#102B50]">{b.title}</div>
                  <div className="text-[11px] text-[#64748B] font-mono-num">
                    Impressions: {b.impressions} · Clicks: {b.clicks} · CTR:{' '}
                    {b.impressions > 0 ? ((b.clicks / b.impressions) * 100).toFixed(1) : '0.0'}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/ad-banners/${b.id}`, {
                      method: 'DELETE',
                      useAdminToken: true,
                    });
                    await Promise.all([loadData(), onRefreshBootstrap()]);
                  }}
                  className="text-[#DC3545] p-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </form>

        {/* AdSense / Meta Pixel / GA4 / GTM Safe IDs */}
        <form
          onSubmit={handleSaveIntegrations}
          className="lg:col-span-6 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 text-xs"
        >
          <h2 className="font-display text-base font-bold text-[#102B50] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#F58220]" />
            <span>External Ad &amp; Analytics Integrations (Validated IDs Only)</span>
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Only strict verified IDs are accepted (never arbitrary script HTML). Google AdSense slots
            activate only after approval is enabled.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-semibold text-[#64748B]">
                Google AdSense Pub ID (ca-pub-...)
              </label>
              <input
                type="text"
                value={integrations.adsensePubId}
                onChange={(e) =>
                  setIntegrations((p) => ({ ...p, adsensePubId: e.target.value }))
                }
                placeholder="ca-pub-0000000000000000"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 font-mono-num"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 font-semibold text-[#102B50] cursor-pointer">
                <input
                  type="checkbox"
                  checked={integrations.adsenseApproved}
                  onChange={(e) =>
                    setIntegrations((p) => ({ ...p, adsenseApproved: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#F58220]"
                />
                <span>AdSense Site Approved</span>
              </label>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-[#64748B]">
                Google Analytics 4 ID (G-...)
              </label>
              <input
                type="text"
                value={integrations.ga4Id}
                onChange={(e) => setIntegrations((p) => ({ ...p, ga4Id: e.target.value }))}
                placeholder="G-XXXXXXXXXX"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-[#64748B]">
                Google Tag Manager (GTM-...)
              </label>
              <input
                type="text"
                value={integrations.gtmId}
                onChange={(e) => setIntegrations((p) => ({ ...p, gtmId: e.target.value }))}
                placeholder="GTM-XXXXXXX"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[10px] font-semibold text-[#64748B]">
                Meta Pixel ID (Digits only)
              </label>
              <input
                type="text"
                value={integrations.metaPixelId}
                onChange={(e) =>
                  setIntegrations((p) => ({ ...p, metaPixelId: e.target.value }))
                }
                placeholder="123456789012345"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 font-mono-num"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#102B50] px-4 py-2 font-bold text-white hover:bg-[#F58220]"
          >
            Save Validated Integration IDs
          </button>
        </form>
      </div>

      {/* Direct Affiliate Invite & Commission Approval */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleInviteAffiliate}
          className="lg:col-span-4 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 text-xs"
        >
          <h3 className="font-display text-sm font-bold text-[#102B50]">
            Invite Affiliate Marketer Directly
          </h3>
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Marketer Email Address"
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2"
          />
          <input
            type="number"
            min={1}
            max={35}
            value={inviteCommission}
            onChange={(e) => setInviteCommission(e.target.value)}
            placeholder="Custom Commission %"
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F58220] px-4 py-2 font-bold text-white"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Send Affiliate Invite</span>
          </button>
        </form>

        <div className="lg:col-span-8 rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3 overflow-x-auto">
          <h3 className="font-display text-sm font-bold text-[#102B50]">
            Affiliate Commission Ledger &amp; Approval ({commissions.length})
          </h3>
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="border-b border-[#E2E8F0] text-[#64748B] uppercase">
              <tr>
                <th className="py-2 pr-3">Marketer</th>
                <th className="py-2 pr-3">Order</th>
                <th className="py-2 pr-3">Commission</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pl-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {commissions.slice(0, 15).map((c) => (
                <tr key={c.id}>
                  <td className="py-2 pr-3 font-semibold text-[#172033]">{c.affiliate_name}</td>
                  <td className="py-2 pr-3 font-mono-num text-[#102B50]">#{c.order_id}</td>
                  <td className="py-2 pr-3 font-mono-num font-bold text-[#16A36A]">
                    {formatNaira(Number(c.amount))}
                  </td>
                  <td className="py-2 pr-3 uppercase font-semibold text-[#64748B]">{c.status}</td>
                  <td className="py-2 pl-3">
                    {c.status === 'pending' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/affiliate-commissions/${c.id}/status`, {
                            method: 'POST',
                            useAdminToken: true,
                            body: JSON.stringify({ status: 'available' }),
                          });
                          await loadData();
                          onToast('Commission approved & released to affiliate balance!');
                        }}
                        className="rounded-lg bg-[#16A36A] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Approve &amp; Release
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ── 6. ADMIN EMAIL CAMPAIGNS & QUEUE MONITOR ─────────────────────────────────── */
export const AdminEmailCampaignsView: React.FC<{
  onToast: (msg: string) => void;
}> = ({ onToast }) => {
  const [subject, setSubject] = useState('');
  const [audience, setAudience] = useState<'all' | 'buyers' | 'sellers' | 'affiliates'>('all');
  const [ctaText, setCtaText] = useState('Explore Deals Now');
  const [ctaUrl, setCtaUrl] = useState('https://megastore.ng');
  const [bodyHtml, setBodyHtml] = useState('');
  const [campaigns, setCampaigns] = useState<
    Array<{
      id: string;
      subject: string;
      audience: string;
      total_recipients: number;
      sent_count: number;
      status: string;
      created_at: string;
    }>
  >([]);
  const [queueItems, setQueueItems] = useState<
    Array<{
      id: string;
      recipient_email: string;
      subject: string;
      status: string;
      attempts: number;
      last_error: string;
    }>
  >([]);

  const loadEmailCenter = useCallback(async () => {
    try {
      const res = await apiRequest<{
        campaigns: typeof campaigns;
        queue: typeof queueItems;
      }>('/api/admin/email-campaigns', { useAdminToken: true });
      setCampaigns(res.campaigns);
      setQueueItems(res.queue);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadEmailCenter();
  }, [loadEmailCenter]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ queuedCount: number }>('/api/admin/email-campaigns', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          subject,
          audience,
          ctaText,
          ctaUrl,
          bodyHtml,
        }),
      });
      setSubject('');
      setBodyHtml('');
      await loadEmailCenter();
      onToast(`Campaign queued for ${res.queuedCount} opted-in recipients!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send campaign.');
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleDispatch}
        className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3.5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#102B50] flex items-center gap-2">
              <Send className="h-4 w-4 text-[#F58220]" />
              <span>Promotional Email Campaign Dispatcher</span>
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Respects one-click unsubscribe preferences automatically and queues emails in batches
              via your configured SMTP / Resend transport.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email Subject Line"
            className="sm:col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
          <select
            value={audience}
            onChange={(e) =>
              setAudience(e.target.value as 'all' | 'buyers' | 'sellers' | 'affiliates')
            }
            className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          >
            <option value="all">All Verified Opted-In Users</option>
            <option value="buyers">Buyers Only</option>
            <option value="sellers">Sellers Only</option>
            <option value="affiliates">Affiliates Only</option>
          </select>
        </div>

        <textarea
          rows={4}
          required
          value={bodyHtml}
          onChange={(e) => setBodyHtml(e.target.value)}
          placeholder="Write your promotional campaign HTML or formatted announcement body..."
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={ctaText}
            onChange={(e) => setCtaText(e.target.value)}
            placeholder="CTA Button Label"
            className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
          <input
            type="url"
            value={ctaUrl}
            onChange={(e) => setCtaUrl(e.target.value)}
            placeholder="CTA Target URL"
            className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-[#172033]"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#F58220] px-5 py-2.5 font-bold text-white"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Queue &amp; Send Campaign</span>
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#102B50]">
            Sent Campaigns ({campaigns.length})
          </h3>
          <div className="space-y-2 text-xs">
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3"
              >
                <div>
                  <div className="font-bold text-[#102B50]">{c.subject}</div>
                  <div className="text-[11px] text-[#64748B]">
                    Audience: {c.audience} · Recipients: {c.total_recipients}
                  </div>
                </div>
                <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#16A36A] uppercase">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#102B50]">
            Background Email Queue ({queueItems.length})
          </h3>
          <div className="space-y-2 text-xs max-h-64 overflow-y-auto">
            {queueItems.map((q) => (
              <div
                key={q.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-2.5"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#172033] truncate">{q.recipient_email}</div>
                  <div className="text-[11px] text-[#64748B] truncate">{q.subject}</div>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                    q.status === 'sent'
                      ? 'bg-emerald-50 text-[#16A36A]'
                      : q.status === 'failed'
                        ? 'bg-rose-50 text-[#DC3545]'
                        : 'bg-orange-50 text-[#F58220]'
                  }`}
                >
                  {q.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

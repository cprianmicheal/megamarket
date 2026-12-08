import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CheckCircle2,
  Eye,
  FileText,
  FolderTree,
  Image as ImageIcon,
  LayoutTemplate,
  Mail,
  MessageSquare,
  Plus,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatNaira } from '../lib/currency';
import { HERO_SLIDES, HeroSlide } from '../data/initialStoreData';
import {
  CategoryItem,
  HomepageSectionConfig,
  NewsletterSubscriber,
  Order,
  PromotionCampaign,
  PromotionType,
  SupportTicket,
} from '../types/store';

/* ── 1. UNLIMITED CATEGORIES & SUBCATEGORIES MANAGER ─────────────────────────── */
export const AdminCategoriesManager: React.FC<{
  categories: CategoryItem[];
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ categories, onRefreshBootstrap, onToast }) => {
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const sorted = [...categories].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  const parents = sorted.filter((c) => !c.parentId);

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
        onToast('Category image uploaded!');
      } catch {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          name: name.trim(),
          parentId: parentId || null,
          description: description.trim(),
          imageUrl: imageUrl || '/src/assets/images/prod_headphones_luxe_1796679022861.jpg',
          sortOrder: sorted.length + 1,
          isActive: true,
        }),
      });
      setName('');
      setParentId('');
      setDescription('');
      setImageUrl('');
      await onRefreshBootstrap();
      onToast('Category saved to Mega Store!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create category.');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const next = [...sorted];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    try {
      await apiRequest('/api/admin/categories/reorder', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
      });
      await onRefreshBootstrap();
      onToast('Category display order updated!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reorder failed.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-4 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3 text-xs h-fit"
      >
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <FolderTree className="h-4 w-4 text-[#ff6b00]" />
          <span>Add Department / Subcategory</span>
        </h2>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category Name (e.g. Phones & Tablets)"
          className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
        />
        <select
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
        >
          <option value="">Top-Level Department (No Parent)</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              Subcategory inside: {p.name}
            </option>
          ))}
        </select>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Department description..."
          className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
        />
        <div className="space-y-1.5">
          <input
            type="text"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Category Image URL or upload below"
            className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
          />
          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/25 bg-[#061233] px-3 py-2 text-slate-200 font-semibold">
            <Upload className="h-3.5 w-3.5 text-[#ff6b00]" />
            <span>{imageUrl ? 'Image Ready ✓' : 'Upload Category Image'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#ff6b00] py-2.5 font-bold text-white shadow"
        >
          {saving ? 'Saving...' : 'Create Category'}
        </button>
      </form>

      <div className="lg:col-span-8 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">
            Active Storefront Categories &amp; Subcategories ({sorted.length})
          </h2>
          <span className="text-xs text-slate-300">Reorder or toggle visibility instantly</span>
        </div>
        <div className="space-y-2.5">
          {sorted.map((cat, idx) => (
            <div
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-3 text-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={cat.imageUrl || '/src/assets/images/prod_headphones_luxe_1796679022861.jpg'}
                  alt={cat.name}
                  className="h-11 w-11 rounded-lg object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <span className="truncate">{cat.name}</span>
                    {cat.parentId && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#ff9d52]">
                        Subcategory
                      </span>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        cat.isActive
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-600/30 text-slate-400'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Hidden'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    /{cat.slug} · Order #{cat.sortOrder || idx + 1}
                    {cat.description ? ` · ${cat.description}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMove(idx, -1)}
                  disabled={idx === 0}
                  className="rounded-lg border border-white/15 p-1.5 text-slate-200 disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(idx, 1)}
                  disabled={idx === sorted.length - 1}
                  className="rounded-lg border border-white/15 p-1.5 text-slate-200 disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/categories/${cat.id}`, {
                      method: 'PUT',
                      useAdminToken: true,
                      body: JSON.stringify({ isActive: !cat.isActive }),
                    });
                    await onRefreshBootstrap();
                  }}
                  className="rounded-lg border border-white/15 bg-[#0a1d4e] px-2.5 py-1.5 font-semibold text-white"
                >
                  {cat.isActive ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/categories/${cat.id}`, {
                      method: 'DELETE',
                      useAdminToken: true,
                    });
                    await onRefreshBootstrap();
                    onToast('Category deleted.');
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/15 p-1.5 text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── 2. PROMOTIONS, FLASH SALES, BUY 2 GET 1 & COUPONS MANAGER ───────────────── */
export const AdminPromotionsManager: React.FC<{
  promotions: PromotionCampaign[];
  categories: CategoryItem[];
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ promotions, categories, onRefreshBootstrap, onToast }) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [type, setType] = useState<PromotionType>('coupon');
  const [code, setCode] = useState('');
  const [discountPct, setDiscountPct] = useState('15');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [targetCategory, setTargetCategory] = useState('');
  const [startAt, setStartAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endAt, setEndAt] = useState(
    () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16)
  );
  const [usageLimit, setUsageLimit] = useState('500');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/promotions', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          title: title.trim(),
          subtitle: subtitle.trim(),
          type,
          code: code.trim() ? code.trim().toUpperCase() : undefined,
          discountPct: Number(discountPct) || 0,
          discountAmount: Number(discountAmount) || 0,
          minOrderAmount: Number(minOrderAmount) || 0,
          targetCategory: targetCategory || undefined,
          startAt: new Date(startAt).toISOString(),
          endAt: new Date(endAt).toISOString(),
          usageLimit: Number(usageLimit) || 500,
          isActive: true,
        }),
      });
      setTitle('');
      setSubtitle('');
      setCode('');
      await onRefreshBootstrap();
      onToast('Promotional campaign published!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save campaign.');
    }
  };

  const now = Date.now();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3 text-xs h-fit"
      >
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Tag className="h-4 w-4 text-[#ff6b00]" />
          <span>Create Flash Sale, BOGO, Buy 2 Get 1 or Coupon</span>
        </h2>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Campaign Title (e.g. Weekend Buy 2 Get 1 Free)"
          className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
        />
        <input
          type="text"
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          placeholder="Short promotional tagline"
          className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
        />
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] text-slate-300">Campaign Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as PromotionType)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            >
              <option value="flash_sale">Flash Sale</option>
              <option value="buy2get1">Buy 2 Get 1 Free</option>
              <option value="bogo">Buy 1 Get 1 Free</option>
              <option value="coupon">Coupon Code (%)</option>
              <option value="discount_pct">Percentage Discount</option>
              <option value="discount_fixed">Fixed Naira Discount (₦)</option>
              <option value="limited_time">Limited-Time Offer</option>
              <option value="holiday">Holiday Promotion</option>
              <option value="sponsored">Sponsored Spotlight</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-300">Coupon Code (Optional)</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. MEGA20"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 font-mono-num uppercase text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] text-slate-300">Discount %</label>
            <input
              type="number"
              min={0}
              max={90}
              value={discountPct}
              onChange={(e) => setDiscountPct(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-300">Fixed Off (₦)</label>
            <input
              type="number"
              min={0}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-300">Min Order (₦)</label>
            <input
              type="number"
              min={0}
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] text-slate-300">Start Date &amp; Time</label>
            <input
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-300">Auto-Expire Date &amp; Time</label>
            <input
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={targetCategory}
            onChange={(e) => setTargetCategory(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#061233] px-2.5 py-2 text-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value)}
            placeholder="Usage Limit"
            className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-white"
          />
        </div>

        <button type="submit" className="w-full rounded-xl bg-[#ff6b00] py-2.5 font-bold text-white">
          <Plus className="inline h-3.5 w-3.5 mr-1" />
          Launch Campaign
        </button>
      </form>

      <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-white">
          Scheduled, Live &amp; Expired Campaigns ({promotions.length})
        </h2>
        <div className="space-y-2.5 text-xs">
          {promotions.map((p) => {
            const expired = new Date(p.endAt).getTime() < now;
            const scheduled = new Date(p.startAt).getTime() > now;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{p.title}</span>
                    <span className="rounded bg-[#ff6b00]/20 px-2 py-0.5 text-[10px] font-bold uppercase text-[#ff9d52]">
                      {p.type.replace(/_/g, ' ')}
                    </span>
                    {p.code && (
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-white">
                        {p.code}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        expired
                          ? 'bg-rose-500/20 text-rose-300'
                          : !p.isActive
                            ? 'bg-slate-600/30 text-slate-300'
                            : scheduled
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {expired ? 'Expired' : !p.isActive ? 'Paused' : scheduled ? 'Scheduled' : 'Live'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {p.discountPct ? `${p.discountPct}% off` : ''}
                    {p.discountAmount ? `${formatNaira(p.discountAmount)} off` : ''} · Min{' '}
                    {formatNaira(p.minOrderAmount || 0)} · Used {p.usageCount || 0}/{p.usageLimit || '∞'} · Ends{' '}
                    {new Date(p.endAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/promotions/${p.id}`, {
                        method: 'PUT',
                        useAdminToken: true,
                        body: JSON.stringify({ isActive: !p.isActive }),
                      });
                      await onRefreshBootstrap();
                    }}
                    className="rounded-lg border border-white/15 bg-[#0a1d4e] px-2.5 py-1.5 font-semibold text-white"
                  >
                    {p.isActive ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/promotions/${p.id}`, {
                        method: 'DELETE',
                        useAdminToken: true,
                      });
                      await onRefreshBootstrap();
                      onToast('Promotion removed.');
                    }}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/15 p-1.5 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ── 3. HOMEPAGE SECTIONS CMS ────────────────────────────────────────────────── */
export const AdminHomepageSectionsManager: React.FC<{
  sections: HomepageSectionConfig[];
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ sections, onRefreshBootstrap, onToast }) => {
  const [draft, setDraft] = useState<HomepageSectionConfig[]>(() =>
    [...sections].sort((a, b) => a.sortOrder - b.sortOrder)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft([...sections].sort((a, b) => a.sortOrder - b.sortOrder));
  }, [sections]);

  const move = (idx: number, dir: -1 | 1) => {
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= draft.length) return;
    const copy = [...draft];
    const [item] = copy.splice(idx, 1);
    copy.splice(tgt, 0, item);
    setDraft(copy.map((s, i) => ({ ...s, sortOrder: i + 1 })));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/admin/homepage-sections', {
        method: 'PUT',
        useAdminToken: true,
        body: JSON.stringify({ sections: draft }),
      });
      await onRefreshBootstrap();
      onToast('Homepage layout & section settings published live!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save homepage sections.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-[#ff6b00]" />
            <span>Homepage Layout &amp; Sections Manager</span>
          </h2>
          <p className="text-xs text-slate-300">
            Show, hide, rename, and reorder every storefront section cleanly without restarting the store.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-xs font-bold text-white shadow"
        >
          {saving ? 'Publishing...' : 'Publish Homepage Layout'}
        </button>
      </div>

      <div className="space-y-2.5 text-xs">
        {draft.map((sec, idx) => (
          <div
            key={sec.sectionKey}
            className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 rounded-xl border border-white/10 bg-[#061233] p-3"
          >
            <div className="md:col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                checked={sec.isEnabled}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, isEnabled: e.target.checked } : s))
                  )
                }
                className="h-4 w-4 accent-[#ff6b00]"
              />
              <span className="font-mono-num text-[11px] font-bold text-[#ff9d52]">
                #{sec.sortOrder} {sec.sectionKey}
              </span>
            </div>
            <input
              type="text"
              value={sec.title}
              onChange={(e) =>
                setDraft((prev) =>
                  prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                )
              }
              className="md:col-span-3 rounded-lg border border-white/15 bg-[#0a1d4e] px-2.5 py-1.5 text-white font-semibold"
              placeholder="Section Heading"
            />
            <input
              type="text"
              value={sec.subtitle}
              onChange={(e) =>
                setDraft((prev) =>
                  prev.map((s, i) => (i === idx ? { ...s, subtitle: e.target.value } : s))
                )
              }
              className="md:col-span-4 rounded-lg border border-white/15 bg-[#0a1d4e] px-2.5 py-1.5 text-slate-200"
              placeholder="Subtitle"
            />
            <input
              type="text"
              value={sec.badgeText || ''}
              onChange={(e) =>
                setDraft((prev) =>
                  prev.map((s, i) => (i === idx ? { ...s, badgeText: e.target.value } : s))
                )
              }
              className="md:col-span-2 rounded-lg border border-white/15 bg-[#0a1d4e] px-2.5 py-1.5 text-[#ff9d52]"
              placeholder="Badge label"
            />
            <div className="md:col-span-1 flex justify-end gap-1">
              <button
                type="button"
                onClick={() => move(idx, -1)}
                disabled={idx === 0}
                className="rounded border border-white/15 p-1 text-slate-200 disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => move(idx, 1)}
                disabled={idx === draft.length - 1}
                className="rounded border border-white/15 p-1 text-slate-200 disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ── 3.5 HERO SLIDES & CHRISTMAS SALE STUDIO MANAGER ───────────────────────── */
export const AdminHeroSlidesManager: React.FC<{
  onToast: (msg: string) => void;
}> = ({ onToast }) => {
  const [slides, setSlides] = useState<HeroSlide[]>(() => {
    try {
      const saved = localStorage.getItem('ms_hero_slides');
      return saved ? (JSON.parse(saved) as HeroSlide[]) : HERO_SLIDES;
    } catch {
      return HERO_SLIDES;
    }
  });

  const [newTitle, setNewTitle] = useState('');
  const [newHighlight, setNewHighlight] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newCta, setNewCta] = useState('Shop Now');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newAlt, setNewAlt] = useState('Mega Store promotional banner');
  const [showOverlay, setShowOverlay] = useState(true);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewImageUrl(reader.result);
        onToast('Image uploaded successfully via drag/drop or picker.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewImageUrl(reader.result);
        onToast('Image dropped and loaded successfully.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newImageUrl.trim()) {
      onToast('Please provide or upload an image URL / file.');
      return;
    }
    const slide: HeroSlide = {
      id: `slide-${Date.now()}`,
      imageUrl: newImageUrl.trim(),
      alt: newAlt.trim() || 'Mega Store Banner',
      showTextOverlay: showOverlay,
      title: newTitle.trim() || undefined,
      highlight: newHighlight.trim() || undefined,
      subtitle: newSubtitle.trim() || undefined,
      ctaLabel: newCta.trim() || undefined,
    };
    const updated = [...slides, slide];
    setSlides(updated);
    try {
      localStorage.setItem('ms_hero_slides', JSON.stringify(updated));
      window.dispatchEvent(new Event('storage'));
    } catch {
      // ignore
    }
    setNewTitle('');
    setNewHighlight('');
    setNewSubtitle('');
    setNewImageUrl('');
    onToast('New hero slide added successfully!');
  };

  const handleDeleteSlide = (id: string) => {
    const updated = slides.filter((s) => s.id !== id);
    setSlides(updated);
    try {
      localStorage.setItem('ms_hero_slides', JSON.stringify(updated));
      window.dispatchEvent(new Event('storage'));
    } catch {
      // ignore
    }
    onToast('Slide removed from hero carousel');
  };

  const handleSaveAll = () => {
    try {
      localStorage.setItem('ms_hero_slides', JSON.stringify(slides));
      window.dispatchEvent(new Event('storage'));
      onToast('Hero slides saved and published to storefront live!');
    } catch {
      onToast('Unable to save hero slides.');
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-6 mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#ff6b00]" />
            <span>Hero Carousel &amp; Christmas Sale Studio</span>
          </h2>
          <p className="text-xs text-slate-300">
            Upload promotional images via drag and drop, add new banners, or delete slides instantly.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          className="rounded-xl bg-[#ff6b00] px-5 py-2.5 text-xs font-bold text-white shadow"
        >
          Publish Hero Slides
        </button>
      </div>

      <form onSubmit={handleAddSlide} className="rounded-xl border border-white/15 bg-[#061233] p-4 space-y-4">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider">Add New Hero / Christmas Sale Slide</h3>
        
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/20 bg-[#0a1d4e]/60 p-6 text-center cursor-pointer hover:border-[#ff6b00] transition"
        >
          <Upload className="h-8 w-8 text-[#ff6b00] mb-2" />
          <p className="text-xs font-semibold text-white">Drag &amp; Drop Image Here</p>
          <p className="text-[11px] text-slate-400 mt-1">or click to browse from device (e.g. Christmas Sale banner)</p>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="mt-3 text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#ff6b00] file:text-white hover:file:bg-[#e05f00]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">Image URL (or paste ibb.co link / base64)</label>
            <input
              type="text"
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              placeholder="https://i.ibb.co/..."
              className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">Alt Description</label>
            <input
              type="text"
              value={newAlt}
              onChange={(e) => setNewAlt(e.target.value)}
              placeholder="Mega Store Christmas Sale"
              className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">Title (Optional)</label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Christmas Sale"
              className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">Highlight</label>
            <input
              type="text"
              value={newHighlight}
              onChange={(e) => setNewHighlight(e.target.value)}
              placeholder="Spectacular Deals"
              className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">CTA Label</label>
            <input
              type="text"
              value={newCta}
              onChange={(e) => setNewCta(e.target.value)}
              placeholder="Shop Now"
              className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex items-center pt-5">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
              <input
                type="checkbox"
                checked={showOverlay}
                onChange={(e) => setShowOverlay(e.target.checked)}
                className="h-4 w-4 accent-[#ff6b00]"
              />
              <span>Show Text Overlay</span>
            </label>
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-slate-300 mb-1">Subtitle / Promo description</label>
          <input
            type="text"
            value={newSubtitle}
            onChange={(e) => setNewSubtitle(e.target.value)}
            placeholder="Massive festive price drops across all verified departments..."
            className="w-full rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-[#ff6b00] px-6 py-2.5 text-xs font-bold text-white shadow"
          >
            Add Slide to Carousel
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider">Active Carousel Slides ({slides.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {slides.map((slide, idx) => (
            <div key={slide.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#061233] p-3">
              <img
                src={slide.imageUrl}
                alt={slide.alt}
                className="h-16 w-24 object-cover rounded-lg border border-white/15 bg-black"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-[10px] text-[#ff9d52] font-bold">#{idx + 1}</span>
                  <span className="text-xs font-bold text-white truncate">{slide.title || 'Banner Slide'}</span>
                </div>
                <p className="text-[11px] text-slate-300 truncate">{slide.subtitle || slide.alt}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteSlide(slide.id)}
                className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20"
                title="Delete slide"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── 4. BANK TRANSFER VERIFICATION & PAYMENT GATE ────────────────────────────── */
export const AdminBankPaymentsView: React.FC<{
  orders: Order[];
  onRefreshBootstrap: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ orders, onRefreshBootstrap, onToast }) => {
  const [previewProof, setPreviewProof] = useState<string | null>(null);

  const bankOrders = orders.filter(
    (o) =>
      o.paymentMethod === 'Bank Transfer (Admin Verification)' ||
      o.paymentStatus === 'pending_verification' ||
      Boolean(o.bankTransferRef || o.bankTransferProof)
  );

  const handleVerify = async (orderId: string, decision: 'approve' | 'reject') => {
    try {
      await apiRequest(`/api/admin/orders/${orderId}/verify-payment`, {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({ decision }),
      });
      await onRefreshBootstrap();
      onToast(
        decision === 'approve'
          ? `Payment verified for Order #${orderId}! Tracking activated.`
          : `Transfer proof rejected for Order #${orderId}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification action failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#ff6b00]" />
              <span>Bank Transfer Payment Verification Queue ({bankOrders.length})</span>
            </h2>
            <p className="text-xs text-slate-300">
              Bank transfer receipts never mark an order paid automatically. Inspect the transfer reference &amp; proof before approving.
            </p>
          </div>
        </div>

        {bankOrders.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#061233] p-8 text-center text-xs text-slate-300">
            No bank transfer submissions pending verification yet.
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {bankOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#061233] p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-bold text-[#ff9d52]">#{o.id}</span>
                    <span className="font-bold text-white">{o.customerName}</span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      {formatNaira(o.total)}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        o.paymentVerified
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : o.paymentStatus === 'rejected'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {o.paymentVerified ? 'Verified Paid' : o.paymentStatus || 'pending_verification'}
                    </span>
                  </div>
                  <div className="text-slate-300">
                    Sender: <strong>{o.bankTransferSender || 'Not provided'}</strong> · Ref:{' '}
                    <span className="font-mono-num text-[#ff9d52]">
                      {o.bankTransferRef || 'N/A'}
                    </span>{' '}
                    · {o.customerEmail}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {o.bankTransferProof && (
                    <button
                      type="button"
                      onClick={() => setPreviewProof(o.bankTransferProof || null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 font-semibold text-white"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#ff6b00]" />
                      <span>Inspect Receipt</span>
                    </button>
                  )}
                  {!o.paymentVerified && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleVerify(o.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Verify Payment</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerify(o.id, 'reject')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl bg-[#0a1d4e] border border-white/20 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs text-white font-bold">
              <span>Customer Bank Transfer Receipt</span>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="rounded-lg bg-white/10 px-2.5 py-1"
              >
                Close
              </button>
            </div>
            <img
              src={previewProof}
              alt="Payment receipt proof"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ── 5. CUSTOMER REVIEWS, SUPPORT TICKETS & NEWSLETTER MANAGER ───────────────── */
export const AdminReviewsSupportNewsletterView: React.FC<{
  mode: 'reviews' | 'support';
  onToast: (msg: string) => void;
}> = ({ mode, onToast }) => {
  const [reviews, setReviews] = useState<
    Array<{
      id: string;
      product_id: string;
      product_name?: string;
      user_name: string;
      rating: number;
      comment: string;
      created_at: string;
    }>
  >([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    try {
      const [revRes, tktRes, nlRes] = await Promise.all([
        apiRequest<{ reviews: typeof reviews }>('/api/admin/reviews', { useAdminToken: true }).catch(
          () => ({ reviews: [] })
        ),
        apiRequest<{ tickets: SupportTicket[] }>('/api/support-tickets', {
          useAdminToken: true,
        }).catch(() => ({ tickets: [] })),
        apiRequest<{ subscribers: NewsletterSubscriber[] }>('/api/admin/newsletter', {
          useAdminToken: true,
        }).catch(() => ({ subscribers: [] })),
      ]);
      setReviews(revRes.reviews || []);
      setTickets(tktRes.tickets || []);
      setSubscribers(nlRes.subscribers || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (mode === 'reviews') {
    return (
      <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Star className="h-4 w-4 text-[#ff6b00]" />
          <span>Customer Product Reviews Moderation ({reviews.length})</span>
        </h2>
        {reviews.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#061233] p-8 text-center text-xs text-slate-300">
            No customer reviews submitted yet.
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{r.user_name}</span>
                    <span className="rounded bg-[#ff6b00] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {r.rating} ★
                    </span>
                    <span className="text-[#ff9d52]">
                      {r.product_name || r.product_id}
                    </span>
                  </div>
                  <p className="text-slate-200">{r.comment}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/reviews/${r.id}`, {
                      method: 'DELETE',
                      useAdminToken: true,
                    });
                    await loadData();
                    onToast('Review removed.');
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-rose-200 font-semibold"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#ff6b00]" />
          <span>Customer Support Tickets ({tickets.length})</span>
        </h2>
        {tickets.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#061233] p-8 text-center text-xs text-slate-300">
            Zero support tickets open.
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-white/10 bg-[#061233] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-white">{t.subject}</span> ·{' '}
                    <span className="text-[#ff9d52]">{t.userName}</span> ({t.userEmail})
                  </div>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    {t.status}
                  </span>
                </div>
                <p className="text-slate-200">{t.message}</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={replies[t.id] ?? t.adminReply ?? ''}
                    onChange={(e) => setReplies((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Type support reply..."
                    className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/support-tickets/${t.id}`, {
                        method: 'PATCH',
                        useAdminToken: true,
                        body: JSON.stringify({
                          status: 'resolved',
                          adminReply: replies[t.id] || 'Resolved by Mega Store Support.',
                        }),
                      });
                      await loadData();
                      onToast('Ticket updated and resolved!');
                    }}
                    className="rounded-lg bg-[#ff6b00] px-4 py-1.5 font-bold text-white"
                  >
                    Reply &amp; Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
          <Mail className="h-4 w-4 text-[#ff6b00]" />
          <span>Newsletter Subscribers ({subscribers.length})</span>
        </h2>
        <div className="space-y-2 text-xs max-h-96 overflow-y-auto">
          {subscribers.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#061233] p-4 text-center text-slate-300">
              No newsletter signups yet.
            </div>
          ) : (
            subscribers.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-[#061233] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{s.email}</div>
                  <div className="text-[10px] text-slate-400">
                    {s.fullName || 'Subscriber'} · {s.source || 'footer'}
                  </div>
                </div>
                <BadgeCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ── 6. ADMIN ORDER CONFIRMATION & PRINTABLE INVOICE BUTTON ──────────────────── */
export const OrderInvoiceButton: React.FC<{
  order: Order;
  onToast: (msg: string) => void;
}> = ({ order, onToast }) => {
  const handlePrintInvoice = () => {
    const html = `
      <html>
        <head><title>Invoice ${order.invoiceNumber || order.id}</title></head>
        <body style="font-family:sans-serif;padding:32px;color:#0a1d4e;">
          <h1 style="margin:0;">MEGA STORE NIGERIA</h1>
          <p style="margin:4px 0 16px;">Invoice: <strong>${order.invoiceNumber || `INV-${order.id}`}</strong> · Order #${order.id}</p>
          <p><strong>Customer:</strong> ${order.customerName} (${order.customerPhone})<br/>
          <strong>Email:</strong> ${order.customerEmail}<br/>
          <strong>Delivery:</strong> ${order.kogiZone} — ${order.shippingAddress}<br/>
          <strong>Tracking Code:</strong> ${order.trackingCode || 'Pending Confirmation'}<br/>
          <strong>Payment:</strong> ${order.paymentMethod} (${order.paymentVerified ? 'Verified Paid' : order.paymentStatus || 'Pending'})</p>
          <table style="width:100%;border-collapse:collapse;margin-top:16px;">
            <thead><tr style="border-bottom:2px solid #0a1d4e;text-align:left;">
              <th style="padding:8px 4px;">Item</th><th>Qty</th><th style="text-align:right;">Amount (NGN)</th>
            </tr></thead>
            <tbody>
              ${order.items
                .map(
                  (i) =>
                    `<tr style="border-bottom:1px solid #ddd;"><td style="padding:8px 4px;">${i.name}</td><td>${i.quantity}</td><td style="text-align:right;">₦${(i.price * i.quantity).toLocaleString()}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
          <div style="margin-top:16px;text-align:right;">
            <div>Subtotal: ₦${order.subtotal.toLocaleString()}</div>
            <div>Delivery Fee: ₦${order.deliveryFee.toLocaleString()}</div>
            <div>Service Fee: ₦${(order.customerServiceFee || 0).toLocaleString()}</div>
            <div>Discount: -₦${(order.discount || 0).toLocaleString()}</div>
            <h2>Total: ₦${order.total.toLocaleString()}</h2>
          </div>
        </body>
      </html>
    `;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${order.invoiceNumber || `INV-${order.id}`}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded invoice for Order #${order.id}`);
  };

  return (
    <button
      type="button"
      onClick={handlePrintInvoice}
      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#ff6b00]"
      title="Download Invoice"
    >
      <FileText className="h-3 w-3 text-[#ff9d52]" />
      <span>Invoice</span>
    </button>
  );
};

/* ── 7. MULTIPLE ADMINISTRATOR ACCOUNTS & ROLE-BASED PERMISSIONS (RBAC) ─────── */
const ALL_ADMIN_PERMISSIONS = [
  'products',
  'categories',
  'orders',
  'payments',
  'tracking',
  'inventory',
  'promotions',
  'reviews',
  'support',
  'reports',
  'settings',
];

const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  super_admin: ['*'],
  operations_manager: ['orders', 'tracking', 'inventory', 'products', 'categories'],
  finance_admin: ['orders', 'payments', 'reports'],
  catalog_manager: ['products', 'categories', 'promotions', 'reviews'],
  support_agent: ['orders', 'tracking', 'support', 'reviews'],
};

interface StaffAdminRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  adminRole: string;
  adminPermissions: string[];
  createdAt: string;
}

export const AdminStaffRolesView: React.FC<{
  onToast: (msg: string) => void;
}> = ({ onToast }) => {
  const [staff, setStaff] = useState<StaffAdminRow[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+234 800 000 0000');
  const [password, setPassword] = useState('');
  const [adminRole, setAdminRole] = useState('operations_manager');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(
    ROLE_DEFAULT_PERMISSIONS.operations_manager
  );
  const [submitting, setSubmitting] = useState(false);

  const loadStaff = useCallback(async () => {
    try {
      const res = await apiRequest<{ staff: StaffAdminRow[] }>('/api/admin/staff', {
        useAdminToken: true,
      });
      setStaff(res.staff);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load admin accounts.');
    }
  }, [onToast]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/admin/staff', {
        method: 'POST',
        useAdminToken: true,
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          adminRole,
          adminPermissions: adminRole === 'super_admin' ? ['*'] : selectedPerms,
        }),
      });
      setFullName('');
      setEmail('');
      setPassword('');
      await loadStaff();
      onToast('Administrator account created & role permissions saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save administrator account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await apiRequest(`/api/admin/staff/${id}`, {
        method: 'DELETE',
        useAdminToken: true,
      });
      await loadStaff();
      onToast('Administrator access revoked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to revoke administrator.');
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-4 text-xs"
      >
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#ff6b00]" />
            <span>Create Staff Administrator &amp; Assign Role Permissions</span>
          </h2>
          <p className="text-slate-300 mt-0.5">
            Grant scoped Admin Console credentials for operations, finance/bank verification, catalog, or customer support.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
          />
          <input
            type="email"
            required
            placeholder="staff@megastore.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
          />
          <input
            type="password"
            minLength={8}
            placeholder="Initial Password (8+ chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
          />
          <select
            value={adminRole}
            onChange={(e) => {
              const role = e.target.value;
              setAdminRole(role);
              setSelectedPerms(ROLE_DEFAULT_PERMISSIONS[role] || []);
            }}
            className="rounded-lg border border-white/15 bg-[#061233] px-3 py-2 text-white"
          >
            <option value="operations_manager">Operations Manager</option>
            <option value="finance_admin">Finance &amp; Bank Verify Admin</option>
            <option value="catalog_manager">Catalog &amp; Promos Manager</option>
            <option value="support_agent">Customer Support Admin</option>
            <option value="super_admin">Super Admin (Full Access)</option>
          </select>
        </div>

        {adminRole !== 'super_admin' && (
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-200">Granular Permissions:</div>
            <div className="flex flex-wrap gap-2">
              {ALL_ADMIN_PERMISSIONS.map((perm) => {
                const checked = selectedPerms.includes(perm);
                return (
                  <label
                    key={perm}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 cursor-pointer ${
                      checked
                        ? 'border-[#ff6b00] bg-[#ff6b00]/20 text-white'
                        : 'border-white/15 bg-[#061233] text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPerms((prev) =>
                          prev.includes(perm) ? prev.filter((x) => x !== perm) : [...prev, perm]
                        )
                      }
                      className="accent-[#ff6b00]"
                    />
                    <span className="capitalize">{perm}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[#ff6b00] px-5 py-2 font-bold text-white disabled:opacity-60"
        >
          {submitting ? 'Saving Account...' : 'Create / Update Admin Account'}
        </button>
      </form>

      <div className="rounded-xl border border-white/10 bg-[#0a1d4e] p-5 space-y-3 text-xs">
        <h3 className="font-display text-base font-bold text-white">
          Authorized Administrators ({staff.length})
        </h3>
        <div className="space-y-2">
          {staff.map((adm) => (
            <div
              key={adm.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] p-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">{adm.fullName}</span>
                  <span className="rounded bg-[#ff6b00]/20 px-2 py-0.5 text-[10px] font-bold uppercase text-[#ff9d52]">
                    {adm.adminRole.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-slate-300 mt-0.5">{adm.email}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Permissions:{' '}
                  {adm.adminPermissions.includes('*')
                    ? 'Full Super Admin Access (*)'
                    : adm.adminPermissions.join(', ') || 'None'}
                </div>
              </div>
              {adm.id !== 'owner' && (
                <button
                  type="button"
                  onClick={() => handleRevoke(adm.id)}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/30"
                >
                  Revoke Admin
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Gavel,
  GitCompare,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  PackageCheck,
  Radio,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  AuctionItem,
  GroupBuyCampaign,
  LiveSession,
  Order,
  OrderStatus,
  PriceAlert,
  Product,
  SellerSuborder,
  SellerSummary,
  ServiceConfigStatus,
  UserAccount,
} from '../types/store';
import { ProductArtwork } from './ProductArtwork';
import { ProfilePhotoUploader } from './ProfilePhotoUploader';

// ── Countdown Hook ──────────────────────────────────────────────────────────
function useCountdown(targetIso: string): string {
  const [label, setLabel] = useState('');
  useEffect(() => {
    const update = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setLabel('Ended');
        return;
      }
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setLabel(`${hrs}h ${mins}m ${secs}s`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);
  return label;
}

// ── 1. MEGA AI SHOPPING ASSISTANT & VISUAL SEARCH ───────────────────────────
export const MegaAiVisualSearchView: React.FC<{
  products: Product[];
  currentUser: UserAccount | null;
  configStatus: ServiceConfigStatus;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (productId: string, qty?: number) => void;
  onTogglePrivacy: (consent: boolean) => void;
}> = ({
  products,
  currentUser,
  configStatus,
  onSelectProduct,
  onAddToCart,
  onTogglePrivacy,
}) => {
  const [query, setQuery] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    answer: string;
    recommendedProductIds: string[];
    comparisonNote?: string;
  } | null>(null);

  const [visualLoading, setVisualLoading] = useState(false);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [visualResult, setVisualResult] = useState<{
    detectedItem: string;
    visualAttributes: string[];
    matchedProductIds: string[];
  } | null>(null);

  const askAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{
        answer: string;
        recommendedProductIds: string[];
        comparisonNote?: string;
      }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          query: query.trim(),
          budgetMax: budgetMax ? Number(budgetMax) : undefined,
        }),
      });
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach Mega AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    setVisualError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setVisualLoading(true);
      try {
        const res = await apiRequest<{
          detectedItem: string;
          visualAttributes: string[];
          matchedProductIds: string[];
        }>('/api/ai/visual-search', {
          method: 'POST',
          body: JSON.stringify({ imageDataUrl: dataUrl }),
        });
        setVisualResult(res);
      } catch (err) {
        setVisualError(err instanceof Error ? err.message : 'Visual search failed.');
      } finally {
        setVisualLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const aiMatchedProducts = (aiResult?.recommendedProductIds || [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const visualMatchedProducts = (visualResult?.matchedProductIds || [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0a1d4e] via-[#10296d] to-[#08173e] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
            <Sparkles className="h-4 w-4" />
            <span>Mega AI Intelligent Assistant &amp; Visual Search</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Ask Mega AI or Upload Any Product Photo
          </h2>
          <p className="text-xs text-slate-300">
            Natural-language shopping advice, budget matching, product comparisons, and visual photo search.
          </p>
        </div>

        {currentUser && (
          <label className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#061233] px-3.5 py-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={currentUser.aiPrivacyConsent !== false}
              onChange={(e) => onTogglePrivacy(e.target.checked)}
              className="h-4 w-4 accent-[#ff6b00]"
            />
            <span>Allow shopping history personalization</span>
          </label>
        )}
      </div>

      {!configStatus.geminiConfigured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <span>
            AI engine requires <strong>GEMINI_API_KEY</strong> in Settings &gt; Secrets to answer live queries.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Mega AI Assistant */}
        <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Sparkles className="h-5 w-5 text-[#ff6b00]" />
            <span>Mega AI Shopping Concierge</span>
          </div>

          <form onSubmit={askAi} className="space-y-3">
            <textarea
              rows={3}
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Compare Beats Studio3 and JBL Pulse 360, or suggest wireless headphones under $300..."
              className="w-full rounded-xl border border-white/15 bg-[#061233] p-3 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={5}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="Max Budget ($)"
                className="w-36 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white focus:border-[#ff6b00] focus:outline-none"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="flex-1 rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
              >
                {aiLoading ? 'Analyzing Mega Store Catalog...' : 'Ask Mega AI'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                'Best audio gift under $250',
                'Compare Apple Watch vs Apex Watch',
                'Top Kogi Pay-on-Delivery deals',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuery(preset)}
                  className="rounded-lg border border-white/15 bg-[#061233] px-2.5 py-1 text-slate-200"
                >
                  {preset}
                </button>
              ))}
            </div>
          </form>

          {aiError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              {aiError}
            </div>
          )}

          {aiResult && (
            <div className="space-y-3 rounded-xl border border-white/15 bg-[#061233] p-4">
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">{aiResult.answer}</p>
              {aiResult.comparisonNote && (
                <div className="rounded-lg border border-[#ff6b00]/35 bg-[#0a1d4e] p-2.5 text-xs text-[#ff9d52]">
                  <strong>Comparison Tip:</strong> {aiResult.comparisonNote}
                </div>
              )}
              {aiMatchedProducts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  {aiMatchedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-white/10 bg-[#0a1d4e] p-2 space-y-2"
                    >
                      <button
                        type="button"
                        data-no-white-hover="true"
                        onClick={() => onSelectProduct(p)}
                        className="block w-full aspect-[4/3] overflow-hidden rounded-lg"
                      >
                        <ProductArtwork
                          artworkType={p.artworkType}
                          imageUrl={p.imageUrl}
                          alt={p.name}
                          className="h-full w-full"
                        />
                      </button>
                      <div className="text-[11px] font-semibold text-white truncate">{p.name}</div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-num text-xs font-bold text-[#ff9d52]">
                          ${p.price}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAddToCart(p.id, 1)}
                          className="rounded bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mega Visual Search */}
        <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Camera className="h-5 w-5 text-[#ff6b00]" />
            <span>Mega Visual Photo Search</span>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#ff6b00]/50 bg-[#061233] p-6 text-center cursor-pointer hover:border-[#ff6b00]">
            <Upload className="h-7 w-7 text-[#ff6b00]" />
            <span className="text-xs font-semibold text-white">
              Upload a product photo (PNG, JPG, WEBP)
            </span>
            <span className="text-[11px] text-slate-400">
              Mega Visual Search identifies the item and finds matching products in our catalog
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
            />
          </label>

          {previewUrl && (
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#061233] p-3">
              <img
                src={previewUrl}
                alt="Uploaded query"
                className="h-16 w-16 rounded-lg object-cover border border-white/15"
              />
              <div className="text-xs space-y-1">
                <div className="font-semibold text-white">
                  {visualLoading ? 'Scanning image with Mega AI...' : visualResult?.detectedItem || 'Image uploaded'}
                </div>
                {visualResult?.visualAttributes && (
                  <div className="flex flex-wrap gap-1">
                    {visualResult.visualAttributes.slice(0, 4).map((attr) => (
                      <span
                        key={attr}
                        className="rounded bg-[#0a1d4e] px-2 py-0.5 text-[10px] text-[#ff9d52]"
                      >
                        {attr}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {visualError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              {visualError}
            </div>
          )}

          {visualMatchedProducts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {visualMatchedProducts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-[#061233] p-2 space-y-2"
                >
                  <button
                    type="button"
                    data-no-white-hover="true"
                    onClick={() => onSelectProduct(p)}
                    className="block w-full aspect-[4/3] overflow-hidden rounded-lg"
                  >
                    <ProductArtwork
                      artworkType={p.artworkType}
                      imageUrl={p.imageUrl}
                      alt={p.name}
                      className="h-full w-full"
                    />
                  </button>
                  <div className="text-[11px] font-semibold text-white truncate">{p.name}</div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num text-xs font-bold text-[#ff9d52]">
                      ${p.price}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddToCart(p.id, 1)}
                      className="rounded bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

// ── 2. MEGA TOGETHER (GROUP BUYING) ─────────────────────────────────────────
const GroupBuyCard: React.FC<{
  gb: GroupBuyCampaign;
  currentUser: UserAccount | null;
  onJoin: (groupId: string) => void;
  onClaimGroupOrder: (gb: GroupBuyCampaign) => void;
  onToast: (msg: string) => void;
}> = ({ gb, currentUser, onJoin, onClaimGroupOrder, onToast }) => {
  const countdown = useCountdown(gb.expiresAt);
  const count = gb.participants.length;
  const pct = Math.min(100, Math.round((count / gb.targetParticipants) * 100));
  const joined = currentUser ? gb.participants.some((p) => p.userId === currentUser.id) : false;
  const shareText = encodeURIComponent(
    `Join my Mega Together Group Buy for ${gb.productName} at $${gb.groupPrice}! Link: ${window.location.origin}/?group=${gb.id}`
  );

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 flex flex-col justify-between space-y-3">
      <div className="flex gap-3">
        <img
          src={gb.imageUrl}
          alt={gb.productName}
          className="h-20 w-20 rounded-xl object-cover shrink-0 border border-white/10"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              className={`rounded px-2 py-0.5 font-bold ${
                gb.status === 'unlocked'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-[#ff6b00]/20 text-[#ff9d52]'
              }`}
            >
              {gb.status === 'unlocked' ? 'GROUP DISCOUNT UNLOCKED' : `Ends in ${countdown}`}
            </span>
          </div>
          <h4 className="text-sm font-bold text-white truncate">{gb.productName}</h4>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="font-mono-num text-base font-bold text-[#ff9d52]">
              ${gb.groupPrice.toFixed(2)}
            </span>
            <span className="text-xs text-slate-400 line-through">
              ${gb.originalPrice.toFixed(2)}
            </span>
          </div>
          <div className="text-[11px] text-slate-300">
            Host: {gb.creatorName} · {gb.sellerName}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-200 tabular-nums">
          <span>
            Participants: <strong>{count}</strong> / {gb.targetParticipants}
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#061233]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#ff6b00] to-amber-400"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {gb.status === 'unlocked' ? (
          <button
            type="button"
            onClick={() => onClaimGroupOrder(gb)}
            className="flex-1 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-[#061233]"
          >
            Order at Group Price (${gb.groupPrice.toFixed(2)})
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onJoin(gb.id)}
            className="flex-1 rounded-xl bg-[#ff6b00] py-2 text-xs font-bold text-white"
          >
            {joined ? 'Joined (Waiting Others)' : 'Join Group Buy (-20%)'}
          </button>
        )}
        <a
          href={`https://wa.me/?text=${shareText}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs font-semibold text-emerald-300"
        >
          WhatsApp
        </a>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(`${window.location.origin}/?group=${gb.id}`).catch(() => {});
            onToast('Group Buy invite link copied!');
          }}
          className="rounded-xl border border-white/15 bg-[#061233] p-2 text-slate-200"
          aria-label="Copy group invite link"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const MegaTogetherView: React.FC<{
  groupBuys: GroupBuyCampaign[];
  products: Product[];
  currentUser: UserAccount | null;
  onRefresh: () => Promise<void>;
  onClaimGroupOrder: (gb: GroupBuyCampaign) => void;
  onToast: (msg: string) => void;
}> = ({ groupBuys, products, currentUser, onRefresh, onClaimGroupOrder, onToast }) => {
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [targetCount, setTargetCount] = useState(3);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast('Sign in to start a group buy campaign.');
      return;
    }
    try {
      await apiRequest('/api/group-buys', {
        method: 'POST',
        body: JSON.stringify({ productId: selectedProdId, targetParticipants: targetCount }),
      });
      await onRefresh();
      onToast('Mega Together campaign created! Share with friends to unlock 20% off.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create group buy.');
    }
  };

  const handleJoin = async (id: string) => {
    if (!currentUser) {
      onToast('Sign in to join this group purchase.');
      return;
    }
    try {
      const res = await apiRequest<{ unlocked: boolean }>(`/api/group-buys/${id}/join`, {
        method: 'POST',
      });
      await onRefresh();
      onToast(
        res.unlocked
          ? 'Group target reached! Special 20% group price unlocked!'
          : 'Joined Mega Together group!'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not join group buy.');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
            <Users className="h-4 w-4" />
            <span>Mega Together · Social Group Buying</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            Team Up &amp; Unlock 20% Group Discounts
          </h2>
          <p className="text-xs text-slate-300">
            Start a campaign or join an active group. Share on WhatsApp to unlock the group rate automatically.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProdId}
            onChange={(e) => setSelectedProdId(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white max-w-[210px]"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (${p.price})
              </option>
            ))}
          </select>
          <select
            value={targetCount}
            onChange={(e) => setTargetCount(Number(e.target.value))}
            className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
          >
            {[2, 3, 5, 10].map((n) => (
              <option key={n} value={n}>
                {n} Shoppers
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
          >
            + Start Group Buy
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {groupBuys.map((gb) => (
          <GroupBuyCard
            key={gb.id}
            gb={gb}
            currentUser={currentUser}
            onJoin={handleJoin}
            onClaimGroupOrder={onClaimGroupOrder}
            onToast={onToast}
          />
        ))}
      </div>
    </section>
  );
};

// ── 3. MEGA AUCTION ─────────────────────────────────────────────────────────
const AuctionCard: React.FC<{
  auction: AuctionItem;
  currentUser: UserAccount | null;
  onPlaceBid: (auctionId: string, amount: number) => Promise<void>;
}> = ({ auction, currentUser, onPlaceBid }) => {
  const countdown = useCountdown(auction.endsAt);
  const minNext = auction.currentBid + auction.minIncrement;
  const [bidAmount, setBidAmount] = useState(String(minNext));

  useEffect(() => {
    setBidAmount(String(auction.currentBid + auction.minIncrement));
  }, [auction.currentBid, auction.minIncrement]);

  const isSellerSelf = currentUser?.id === auction.sellerId;

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex gap-3">
          <img
            src={auction.imageUrl}
            alt={auction.productName}
            className="h-20 w-20 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <span className="inline-flex items-center gap-1 rounded bg-[#ff6b00]/20 px-2 py-0.5 text-[10px] font-bold text-[#ff9d52]">
              <Clock className="h-3 w-3" /> {countdown}
            </span>
            <h4 className="text-sm font-bold text-white leading-snug">{auction.title}</h4>
            <div className="text-[11px] text-slate-300">Seller: {auction.sellerName}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#061233] p-3 text-xs tabular-nums">
          <div>
            <div className="text-slate-400">Current Highest Bid</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400">
              ${auction.currentBid.toFixed(2)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-slate-400">Highest Bidder</div>
            <div className="font-semibold text-white truncate">
              {auction.highestBidderName || 'Opening Bid'}
            </div>
          </div>
        </div>

        {auction.bids.length > 0 && (
          <div className="space-y-1 max-h-24 overflow-y-auto text-[11px] text-slate-300">
            {auction.bids.slice(0, 3).map((b) => (
              <div key={b.id} className="flex justify-between">
                <span>{b.userName}</span>
                <span className="font-mono-num text-[#ff9d52]">${b.amount.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {isSellerSelf ? (
        <div className="rounded-xl border border-white/10 bg-[#061233] py-2 text-center text-[11px] text-slate-300">
          Your live auction (self-bidding disabled)
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="number"
            min={minNext}
            step={1}
            value={bidAmount}
            onChange={(e) => setBidAmount(e.target.value)}
            className="w-24 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs font-mono-num text-white"
          />
          <button
            type="button"
            onClick={() => onPlaceBid(auction.id, Number(bidAmount))}
            className="flex-1 rounded-xl bg-[#ff6b00] py-2 text-xs font-bold text-white"
          >
            Place Bid (Min ${minNext})
          </button>
        </div>
      )}
    </div>
  );
};

export const MegaAuctionView: React.FC<{
  auctions: AuctionItem[];
  products: Product[];
  currentUser: UserAccount | null;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ auctions, products, currentUser, onRefresh, onToast }) => {
  const isSeller = currentUser?.role === 'seller' || currentUser?.role === 'both';
  const myProducts = products.filter((p) => p.sellerId === currentUser?.id);
  const [prodId, setProdId] = useState(myProducts[0]?.id || products[0]?.id || '');
  const [startPrice, setStartPrice] = useState('120');

  const handlePlaceBid = async (auctionId: string, amount: number) => {
    if (!currentUser) {
      onToast('Sign in to participate in Mega Auctions.');
      return;
    }
    try {
      await apiRequest(`/api/auctions/${auctionId}/bid`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      await onRefresh();
      onToast(`Bid of $${amount.toFixed(2)} placed!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bid rejected.');
    }
  };

  const handleCreateAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auctions', {
        method: 'POST',
        body: JSON.stringify({
          productId: prodId,
          startPrice: Number(startPrice) || 100,
          minIncrement: 10,
          durationHours: 24,
        }),
      });
      await onRefresh();
      onToast('Live auction started!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to start auction.');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
            <Gavel className="h-4 w-4" />
            <span>Mega Auction · Competitive Live Bidding</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            Bid on Flagship Electronics &amp; Collectibles
          </h2>
          <p className="text-xs text-slate-300">
            Real-time validated bids with minimum increments and anti-self-bidding protection.
          </p>
        </div>

        {isSeller && myProducts.length > 0 && (
          <form onSubmit={handleCreateAuction} className="flex flex-wrap items-center gap-2">
            <select
              value={prodId}
              onChange={(e) => setProdId(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white max-w-[180px]"
            >
              {myProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={5}
              value={startPrice}
              onChange={(e) => setStartPrice(e.target.value)}
              placeholder="Start ($)"
              className="w-24 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
            >
              + Launch Auction
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {auctions.map((a) => (
          <AuctionCard
            key={a.id}
            auction={a}
            currentUser={currentUser}
            onPlaceBid={handlePlaceBid}
          />
        ))}
      </div>
    </section>
  );
};

// ── 4. MEGA LIVE SHOPPING ───────────────────────────────────────────────────
export const MegaLiveView: React.FC<{
  liveSessions: LiveSession[];
  products: Product[];
  currentUser: UserAccount | null;
  onAddToCart: (productId: string, qty?: number) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ liveSessions, products, currentUser, onAddToCart, onRefresh, onToast }) => {
  const isSeller = currentUser?.role === 'seller' || currentUser?.role === 'both';
  const [activeId, setActiveId] = useState(liveSessions[0]?.id || '');
  const activeSession = liveSessions.find((s) => s.id === activeId) || liveSessions[0];
  const [commentText, setCommentText] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newProdId, setNewProdId] = useState(products[0]?.id || '');
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (cameraOn && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch(() => {
          setCameraOn(false);
          onToast('Camera permission denied or unavailable.');
        });
    }
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, onToast]);

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ id: string }>('/api/live-sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim() || 'Live Product Showcase',
          featuredProductId: newProdId,
          promoCode: 'ALEX15',
        }),
      });
      setNewTitle('');
      setActiveId(res.id);
      await onRefresh();
      onToast('Live shopping broadcast is now ON AIR!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to start live stream.');
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !commentText.trim()) return;
    if (!currentUser) {
      onToast('Sign in to chat in Live Shopping.');
      return;
    }
    try {
      await apiRequest(`/api/live-sessions/${activeSession.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ message: commentText.trim() }),
      });
      setCommentText('');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send comment.');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
            <Radio className="h-4 w-4 text-rose-400" />
            <span>Mega Live · Interactive Seller Showcases</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            Watch Live Product Demos &amp; Shop Pinned Deals
          </h2>
        </div>

        {isSeller && (
          <form onSubmit={handleGoLive} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Broadcast title..."
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <select
              value={newProdId}
              onChange={(e) => setNewProdId(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white max-w-[170px]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
            >
              Go Live Now
            </button>
          </form>
        )}
      </div>

      {activeSession && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Broadcast Stage */}
          <div className="lg:col-span-7 rounded-2xl border border-white/15 bg-[#040c24] overflow-hidden flex flex-col justify-between">
            <div className="relative aspect-video bg-[#061233] flex items-center justify-center overflow-hidden">
              {cameraOn ? (
                <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              ) : (
                <img
                  src={activeSession.productImage || products[0]?.imageUrl}
                  alt={activeSession.productName}
                  className="h-full w-full object-cover opacity-85"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#040c24] via-transparent to-[#040c24]/60" />

              <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white">
                  <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                  LIVE
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#061233]/80 px-2.5 py-1 text-[11px] text-white">
                  <Eye className="h-3.5 w-3.5 text-[#ff9d52]" />
                  {activeSession.viewerCount} watching
                </span>
              </div>

              {isSeller && (
                <button
                  type="button"
                  onClick={() => setCameraOn((c) => !c)}
                  className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-lg bg-[#061233]/85 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Video className="h-3.5 w-3.5 text-[#ff6b00]" />
                  <span>{cameraOn ? 'Stop Camera' : 'Preview Seller Camera'}</span>
                </button>
              )}

              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#ff9d52]">
                    {activeSession.sellerName}
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {activeSession.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onAddToCart(activeSession.featuredProductId, 1)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white shadow-lg"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>
                    Buy Pinned: {activeSession.productName} (${activeSession.productPrice})
                  </span>
                </button>
              </div>
            </div>

            {liveSessions.length > 1 && (
              <div className="flex gap-2 p-3 overflow-x-auto border-t border-white/10">
                {liveSessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold shrink-0 ${
                      s.id === activeSession.id
                        ? 'bg-[#ff6b00] text-white'
                        : 'bg-[#0a1d4e] text-slate-300'
                    }`}
                  >
                    {s.sellerName}: {s.title.slice(0, 26)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Chat Feed */}
          <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#0a1d4e] p-4 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2 font-semibold text-sm text-white">
                <MessageSquare className="h-4 w-4 text-[#ff6b00]" />
                <span>Live Viewer Chat</span>
              </div>
              {activeSession.promoCode && (
                <span className="rounded bg-[#ff6b00]/20 px-2 py-0.5 text-[11px] font-bold text-[#ff9d52]">
                  Code: {activeSession.promoCode}
                </span>
              )}
            </div>

            <div className="flex-1 max-h-64 overflow-y-auto space-y-2 pr-1">
              {activeSession.comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-white/10 bg-[#061233] p-2.5 text-xs"
                >
                  <span className="font-bold text-[#ff9d52]">{c.userName}: </span>
                  <span className="text-slate-100">{c.message}</span>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendComment} className="flex gap-2 pt-2 border-t border-white/10">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Ask about sizing, Kogi delivery, or price..."
                className="flex-1 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white focus:border-[#ff6b00] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#ff6b00] px-3.5 py-2 text-xs font-bold text-white"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

// ── 5. CUSTOMER ACCOUNT & SECURITY SETTINGS ─────────────────────────────────
export const AccountSettingsView: React.FC<{
  currentUser: UserAccount;
  priceAlerts: PriceAlert[];
  orders: Order[];
  configStatus: ServiceConfigStatus;
  onUserUpdated: (user: UserAccount) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({
  currentUser,
  priceAlerts,
  orders,
  configStatus,
  onUserUpdated,
  onRefresh,
  onToast,
}) => {
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [address, setAddress] = useState(currentUser.deliveryAddresses?.[0] || '');
  const [verifyCode, setVerifyCode] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [disputeOrderId, setDisputeOrderId] = useState(orders[0]?.id || '');
  const [disputeReason, setDisputeReason] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          deliveryAddresses: address.trim() ? [address.trim()] : [],
        }),
      });
      onUserUpdated(res.user);
      onToast('Profile & delivery address saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleResendVerify = async () => {
    try {
      const res = await apiRequest<{ emailDispatch?: { status: string; error?: string } }>(
        '/api/auth/resend-verification',
        { method: 'POST' }
      );
      if (res.emailDispatch?.status === 'not_configured') {
        onToast('Resend email not configured. Add RESEND_API_KEY in Settings > Secrets.');
      } else {
        onToast('Verification email sent to your inbox!');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Please wait before resending.');
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      onUserUpdated(res.user);
      setVerifyCode('');
      onToast('Email address verified!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ emailDispatch?: { status: string } }>(
        '/api/account/change-email',
        {
          method: 'POST',
          body: JSON.stringify({ newEmail: newEmail.trim() }),
        }
      );
      setNewEmail('');
      onToast(
        res.emailDispatch?.status === 'sent'
          ? 'Confirmation link & code sent to your new email!'
          : 'Configure RESEND_API_KEY in Settings > Secrets to send confirmation email.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not change email.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currPass, newPassword: newPass }),
      });
      setCurrPass('');
      setNewPass('');
      onToast('Password updated securely!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to change password.');
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/disputes', {
        method: 'POST',
        body: JSON.stringify({ orderId: disputeOrderId, reason: disputeReason }),
      });
      setDisputeReason('');
      onToast('Order dispute submitted to Mega Store resolution desk.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit dispute.');
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Profile Photo Uploader + Profile & Verification */}
      <div className="lg:col-span-6 space-y-5">
        <ProfilePhotoUploader
          currentAvatarUrl={currentUser.avatarUrl}
          fullName={currentUser.fullName}
          onUserUpdated={onUserUpdated}
        />
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3.5"
        >
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#ff6b00]" />
            <span>Profile &amp; Saved Kogi Delivery Address</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone Number"
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white"
            />
          </div>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Default Kogi Delivery Address (e.g. Ganaja Junction, Lokoja)"
            className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white"
          >
            Save Profile
          </button>
        </form>

        {/* Email Verification & Change Email */}
        <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#ff6b00]" />
              <span>Email Verification &amp; Recovery</span>
            </h3>
            {currentUser.emailVerified ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </span>
            ) : (
              <span className="rounded bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-300">
                Unverified
              </span>
            )}
          </div>

          <div className="text-xs text-slate-300">
            Current Email: <strong className="text-white">{currentUser.email}</strong>
          </div>

          {!currentUser.emailVerified && (
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#061233] p-3.5">
              {!configStatus.emailConfigured && !configStatus.resendConfigured && (
                <p className="text-[11px] text-amber-300">
                  Set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY in Settings &gt; Secrets to
                  dispatch 6-digit verification emails.
                </p>
              )}
              <form onSubmit={handleVerifyCode} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="6-digit verification code"
                  className="flex-1 rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff6b00] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Verify Code
                </button>
                <button
                  type="button"
                  onClick={handleResendVerify}
                  className="rounded-lg border border-white/15 bg-[#0a1d4e] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Resend Email
                </button>
              </form>
            </div>
          )}

          <form onSubmit={handleChangeEmail} className="flex gap-2">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Update email address..."
              className="flex-1 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl border border-[#ff6b00]/50 bg-[#ff6b00]/20 px-3.5 py-2 text-xs font-bold text-white"
            >
              Change Email
            </button>
          </form>

          {/* Marketing Email Opt-Out Preference */}
          <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#061233] px-3.5 py-2.5 text-xs cursor-pointer">
            <div>
              <div className="font-semibold text-white">Promotional &amp; Campaign Emails</div>
              <div className="text-[11px] text-slate-400">
                Transactional order &amp; security OTP emails remain active
              </div>
            </div>
            <input
              type="checkbox"
              checked={!currentUser.emailOptOut}
              onChange={async (e) => {
                try {
                  const res = await apiRequest<{ emailOptOut: boolean }>(
                    '/api/account/email-preferences',
                    {
                      method: 'PATCH',
                      body: JSON.stringify({ emailOptOut: !e.target.checked }),
                    }
                  );
                  onUserUpdated({ ...currentUser, emailOptOut: res.emailOptOut });
                  onToast(
                    res.emailOptOut
                      ? 'Promotional emails paused.'
                      : 'Subscribed to Mega Store flash sale newsletters.'
                  );
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to save preference.');
                }
              }}
              className="h-4 w-4 accent-[#F58220]"
            />
          </label>
        </div>
      </div>

      {/* Password, Price Alerts & Disputes */}
      <div className="lg:col-span-6 space-y-5">
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#ff6b00]" />
            <span>Change Password</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              required
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder="Current password"
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <input
              type="password"
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New strong password (8+)"
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
          >
            Update Password
          </button>
        </form>

        {/* Price Drop Alerts */}
        <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#ff6b00]" />
            <span>My Price Drop &amp; Restock Alerts ({priceAlerts.length})</span>
          </h3>
          {priceAlerts.length === 0 ? (
            <p className="text-xs text-slate-300">
              Open any product details and select Price Tracker to get email alerts on price drops.
            </p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {priceAlerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{al.productName}</div>
                    <div className="text-[11px] text-slate-300 tabular-nums">
                      Target: ${al.targetPrice.toFixed(2)} · Now: ${al.currentPrice.toFixed(2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/price-alerts/${al.id}`, { method: 'DELETE' });
                      await onRefresh();
                    }}
                    className="rounded p-1.5 text-rose-300"
                    aria-label="Remove alert"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dispute Submission */}
        <form
          onSubmit={handleSubmitDispute}
          className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-white">
            Buyer Protection &amp; Order Dispute
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={disputeOrderId}
              onChange={(e) => setDisputeOrderId(e.target.value)}
              placeholder="Order ID (e.g. MS-1050)"
              className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe issue for resolution..."
              className="sm:col-span-2 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-white/15 bg-[#061233] px-4 py-2 text-xs font-bold text-white"
          >
            Submit Dispute
          </button>
        </form>
      </div>
    </section>
  );
};

// ── 6. KOGI DISPATCH & DELIVERY AGENT PORTAL (MODE A + MODE B LIVE GPS) ─────
export const DeliveryPortalView: React.FC<{
  orders: Order[];
  suborders?: SellerSuborder[];
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ orders, suborders = [], onUpdateStatus, onRefresh, onToast }) => {
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [proofNotes, setProofNotes] = useState<Record<string, string>>({});
  const [streamingSubId, setStreamingSubId] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stopLiveGps = async (subId: string) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setStreamingSubId(null);
    try {
      await apiRequest(`/api/delivery/shipments/${subId}/toggle-gps`, {
        method: 'POST',
        body: JSON.stringify({ enabled: false }),
      });
      await onRefresh();
      onToast('Live GPS sharing stopped.');
    } catch {
      // ignore
    }
  };

  const startLiveGps = async (subId: string) => {
    if (!navigator.geolocation) {
      onToast('Browser Geolocation API is unavailable on this device.');
      return;
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    try {
      await apiRequest(`/api/delivery/shipments/${subId}/toggle-gps`, {
        method: 'POST',
        body: JSON.stringify({ enabled: true }),
      });
      setStreamingSubId(subId);
      onToast('Streaming real browser GPS coordinates to buyer tracker...');
      watchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          try {
            await apiRequest(`/api/delivery/shipments/${subId}/gps`, {
              method: 'POST',
              body: JSON.stringify({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              }),
            });
          } catch {
            // ignore transient push failure
          }
        },
        (err) => {
          onToast(`GPS permission error: ${err.message}`);
          setStreamingSubId(null);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to start GPS sharing.');
    }
  };

  const handleConfirmOtp = async (orderId: string) => {
    try {
      await apiRequest(`/api/orders/${orderId}/confirm-delivery-otp`, {
        method: 'POST',
        body: JSON.stringify({
          otp: (otpInputs[orderId] || '').trim(),
          proofNote: proofNotes[orderId] || 'Signed and paid on delivery',
        }),
      });
      await onRefresh();
      onToast(`Order #${orderId} verified & marked Delivered & Paid!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'OTP verification failed.');
    }
  };

  return (
    <section className="space-y-5">
      <div className="rounded-[14px] border border-[#E2E8F0] bg-[#102B50] p-5 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F58220]">
            <Truck className="h-4 w-4" />
            <span>Mega Delivery &amp; Kogi State Dispatch Network</span>
          </div>
          <h2 className="font-display text-2xl font-bold mt-1">
            Dispatch Queue, Real-Time GPS &amp; Delivery OTP
          </h2>
        </div>
      </div>

      {/* Mode B Real Courier GPS Suborders */}
      {suborders.length > 0 && (
        <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#102B50]">
            Courier Live GPS &amp; Tracking Checkpoints ({suborders.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {suborders.slice(0, 8).map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num font-bold text-[#102B50]">
                    {sub.trackingCode || `Suborder #${sub.id}`}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#F58220] border border-[#E2E8F0]">
                    {sub.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-[#172033]">
                  <strong>{sub.customerName}</strong> · {sub.kogiZone}
                </div>
                {sub.status !== 'delivered' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {streamingSubId === sub.id ? (
                      <button
                        type="button"
                        onClick={() => stopLiveGps(sub.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC3545] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Radio className="h-3.5 w-3.5 animate-pulse" />
                        <span>Stop Live GPS</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startLiveGps(sub.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#102B50] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#F58220]"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        <span>Share Real Courier GPS</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {orders.map((o) => (
          <div
            key={o.id}
            className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-sm font-bold text-[#102B50]">#{o.id}</span>
              <span className="rounded-md bg-[#F4F6F9] border border-[#E2E8F0] px-2.5 py-1 text-xs font-semibold text-[#102B50]">
                {o.status}
              </span>
            </div>
            <div className="text-xs text-[#172033] space-y-1">
              <div>
                <strong>{o.customerName}</strong> · {o.customerPhone}
              </div>
              <div className="flex items-center gap-1.5 text-[#64748B]">
                <MapPin className="h-3.5 w-3.5 text-[#F58220]" />
                <span>
                  {o.kogiZone} — {o.shippingAddress}
                </span>
              </div>
              <div className="font-mono-num text-[#16A36A] font-bold">
                {o.paymentMethod} · Collect/Total: ${o.total.toFixed(2)}
              </div>
            </div>

            {o.status !== 'Delivered & Paid' && (
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                {o.status === 'Pending Confirmation' && (
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(o.id, 'Out for Delivery (Kogi)')}
                    className="w-full rounded-xl bg-[#102B50] py-2 text-xs font-semibold text-white"
                  >
                    Mark Out for Delivery (Kogi)
                  </button>
                )}
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={otpInputs[o.id] || ''}
                    onChange={(e) => setOtpInputs((p) => ({ ...p, [o.id]: e.target.value }))}
                    placeholder="Customer 6-digit OTP"
                    className="w-36 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs text-[#172033]"
                  />
                  <input
                    type="text"
                    value={proofNotes[o.id] || ''}
                    onChange={(e) => setProofNotes((p) => ({ ...p, [o.id]: e.target.value }))}
                    placeholder="Recipient signature/note"
                    className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs text-[#172033]"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmOtp(o.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#F58220] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>Confirm Delivery</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

// ── 7. INDEPENDENT SELLER STOREFRONT VIEW ───────────────────────────────────
export const SellerStorefrontView: React.FC<{
  sellerId: string;
  currentUser: UserAccount | null;
  followedSellerIds: string[];
  onToggleFollowSeller: (sellerId: string) => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (productId: string, qty?: number) => void;
  onToast: (msg: string) => void;
}> = ({
  sellerId,
  currentUser,
  followedSellerIds,
  onToggleFollowSeller,
  onSelectProduct,
  onAddToCart,
  onToast,
}) => {
  const [data, setData] = useState<{
    seller: SellerSummary & { joinedAt: string };
    products: Product[];
  } | null>(null);
  const [msgText, setMsgText] = useState('');

  useEffect(() => {
    apiRequest<{ seller: SellerSummary & { joinedAt: string }; products: Product[] }>(
      `/api/sellers/${sellerId}/storefront`
    )
      .then(setData)
      .catch(() => {});
  }, [sellerId]);

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-10 text-center text-sm text-slate-300">
        Loading Seller Storefront...
      </div>
    );
  }

  const isFollowing = followedSellerIds.includes(sellerId);

  const handleMessageSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast('Sign in to message this seller.');
      return;
    }
    try {
      await apiRequest(`/api/sellers/${sellerId}/message`, {
        method: 'POST',
        body: JSON.stringify({ message: msgText.trim() }),
      });
      setMsgText('');
      onToast(`Message sent directly to ${data.seller.name}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0a1d4e] via-[#10296d] to-[#08173e] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-[#ff6b00]" />
              <h2 className="font-display text-2xl font-bold text-white">{data.seller.name}</h2>
              {data.seller.verified && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified Seller
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 max-w-2xl">
              {data.seller.bio || 'Verified vendor on Mega Store supporting Kogi Delivery Before Pay.'}
            </p>
            <div className="text-xs text-slate-400">
              {data.products.length} products · {data.seller.followersCount} followers · Plan:{' '}
              <span className="uppercase text-[#ff9d52]">{data.seller.plan}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFollowSeller(sellerId)}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                isFollowing
                  ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                  : 'bg-[#ff6b00] text-white'
              }`}
            >
              {isFollowing ? 'Following Store' : '+ Follow Store'}
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(`${window.location.origin}/?seller=${sellerId}`)
                  .catch(() => {});
                onToast('Seller storefront link copied!');
              }}
              className="rounded-xl border border-white/15 bg-[#061233] p-2 text-white"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleMessageSeller} className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
          <input
            type="text"
            required
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            placeholder={`Send an inquiry to ${data.seller.name}...`}
            className="flex-1 rounded-xl border border-white/15 bg-[#061233] px-3.5 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
          >
            Message Seller
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {data.products.map((product) => (
          <article
            key={product.id}
            className="rounded-2xl border border-white/15 bg-[#0a1d4e] overflow-hidden flex flex-col justify-between"
          >
            <button
              type="button"
              data-no-white-hover="true"
              onClick={() => onSelectProduct(product)}
              className="block aspect-[4/3] w-full overflow-hidden"
            >
              <ProductArtwork
                artworkType={product.artworkType}
                imageUrl={product.imageUrl}
                alt={product.name}
                className="h-full w-full"
              />
            </button>
            <div className="p-3.5 space-y-2">
              <div className="text-xs font-semibold text-white truncate">{product.name}</div>
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-[#ff9d52]">
                  ${product.price.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => onAddToCart(product.id, 1)}
                  className="rounded-lg bg-[#ff6b00] px-3 py-1 text-xs font-bold text-white"
                >
                  + Add
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

// ── 8. PRODUCT COMPARISON MODAL ─────────────────────────────────────────────
export const ProductCompareModal: React.FC<{
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemoveCompare: (id: string) => void;
  onAddToCart: (id: string, qty?: number) => void;
}> = ({ open, products, onClose, onRemoveCompare, onAddToCart }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040c24]/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-auto rounded-2xl border border-white/15 bg-[#08173e] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <GitCompare className="h-5 w-5 text-[#ff6b00]" />
            <span>Compare Mega Store Products ({products.length}/4)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {products.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-300">
            Select Compare on any product card to inspect specs side by side.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/15 bg-[#061233] p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onRemoveCompare(p.id)}
                      className="text-[11px] text-rose-300"
                    >
                      Remove
                    </button>
                  </div>
                  <ProductArtwork
                    artworkType={p.artworkType}
                    imageUrl={p.imageUrl}
                    alt={p.name}
                    className="h-28 w-full rounded-lg"
                  />
                  <div className="text-xs font-bold text-white">{p.name}</div>
                  <div className="space-y-1 text-[11px] text-slate-300 border-t border-white/10 pt-2">
                    <div className="flex justify-between">
                      <span>Price:</span>
                      <strong className="text-[#ff9d52]">${p.price.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Brand:</span>
                      <span className="text-white">{p.brand}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Rating:</span>
                      <span className="text-amber-400">{p.rating} ★</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Stock:</span>
                      <span>{p.stock} units</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Affiliate:</span>
                      <span className="text-emerald-400">{p.affiliateCommissionPct}%</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddToCart(p.id, 1)}
                  className="w-full rounded-lg bg-[#ff6b00] py-2 text-xs font-bold text-white"
                >
                  + Add to Bag
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

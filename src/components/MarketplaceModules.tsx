import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Cookie,
  Copy,
  Eye,
  Flame,
  Gavel,
  Gift,
  GitCompare,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  PackageCheck,
  Plus,
  Radio,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatNaira } from '../lib/currency';
import {
  AuctionItem,
  GroupBuyCampaign,
  LiveSession,
  NotificationItem,
  Order,
  OrderStatus,
  PriceAlert,
  Product,
  PromotionCampaign,
  SellerSuborder,
  SellerSummary,
  ServiceConfigStatus,
  SupportTicket,
  UserAccount,
} from '../types/store';
import { OrderInvoiceButton } from './AdminAdvancedModules';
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

// ── 1. PROMOTIONS, FLASH SALES, BUY 2 GET 1 & COUPONS SHOWCASE ───────────────
export const PromotionsShowcaseView: React.FC<{
  products: Product[];
  promotions: PromotionCampaign[];
  activePromoCode: string | null;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (productId: string, qty?: number) => void;
  onApplyPromo: (code: string) => void;
  onToast: (msg: string) => void;
}> = ({
  products,
  promotions,
  activePromoCode,
  onSelectProduct,
  onAddToCart,
  onApplyPromo,
  onToast,
}) => {
  const activePromos = promotions.filter((pr) => pr.isActive);
  const flashDeals = products.filter((p) => p.isFlashSale || (p.originalPrice && p.originalPrice > p.price));

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-[#ff6b00]/35 bg-gradient-to-r from-[#0a1d4e] via-[#10296d] to-[#08173e] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#ff9d52]">
            <Flame className="h-4 w-4" />
            <span>Mega Store Deals, Flash Sales &amp; Promotional Campaigns</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Active Coupons, Buy 2 Get 1 &amp; Naira Markdowns
          </h2>
          <p className="text-xs text-slate-300">
            Claim official marketplace coupon codes, bundle discounts, and time-limited flash sales.
          </p>
        </div>
      </div>

      {/* Active Promotional Campaigns */}
      {activePromos.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activePromos.map((promo) => (
            <div
              key={promo.id}
              className="rounded-2xl border border-[#ff6b00]/30 bg-[#0a1d4e] p-5 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-[#ff6b00]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#ff9d52]">
                    {promo.type.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Ends {new Date(promo.endAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-white">{promo.title}</h3>
                {promo.subtitle && <p className="text-xs text-slate-300">{promo.subtitle}</p>}
                {promo.minOrderAmount ? (
                  <p className="text-[11px] text-emerald-300">
                    Min order: {formatNaira(promo.minOrderAmount, 0)}
                  </p>
                ) : null}
              </div>

              {promo.code ? (
                <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onApplyPromo(promo.code!)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                      activePromoCode === promo.code
                        ? 'bg-emerald-500 text-[#061233]'
                        : 'bg-[#ff6b00] text-white'
                    }`}
                  >
                    {activePromoCode === promo.code
                      ? `Applied: ${promo.code}`
                      : `Apply Code ${promo.code}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(promo.code!).catch(() => {});
                      onToast(`Copied promo code ${promo.code}`);
                    }}
                    className="rounded-xl border border-white/15 bg-[#061233] p-2 text-slate-200"
                    title="Copy coupon code"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff9d52] pt-2 border-t border-white/10">
                  <Gift className="h-4 w-4" />
                  <span>Applied automatically on qualifying orders</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Markdown & Flash Deal Grid */}
      <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Tag className="h-4 w-4 text-[#ff6b00]" />
            <span>Top Discounted Marketplace Deals ({flashDeals.length})</span>
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {flashDeals.slice(0, 12).map((p) => {
            const pct =
              p.originalPrice && p.originalPrice > p.price
                ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)
                : 0;
            return (
              <article
                key={p.id}
                className="rounded-xl border border-white/15 bg-[#061233] overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-40">
                  <button
                    type="button"
                    data-no-white-hover="true"
                    onClick={() => onSelectProduct(p)}
                    className="h-full w-full block"
                  >
                    <ProductArtwork
                      artworkType={p.artworkType}
                      imageUrl={p.imageUrl}
                      alt={p.name}
                      className="h-full w-full"
                    />
                  </button>
                  {pct > 0 && (
                    <span className="absolute left-2 top-2 rounded bg-[#ff6b00] px-2 py-0.5 text-[10px] font-bold text-white">
                      -{pct}% OFF
                    </span>
                  )}
                </div>
                <div className="p-3 space-y-2">
                  <button
                    type="button"
                    data-no-white-hover="true"
                    onClick={() => onSelectProduct(p)}
                    className="text-left text-xs font-bold text-white line-clamp-2"
                  >
                    {p.name}
                  </button>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-mono-num text-sm font-bold text-[#ff9d52]">
                      {formatNaira(p.price, 0)}
                    </span>
                    {p.originalPrice && (
                      <span className="text-[11px] text-slate-400 line-through">
                        {formatNaira(p.originalPrice, 0)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddToCart(p.id, 1)}
                    className="w-full rounded-lg bg-[#ff6b00] py-1.5 text-xs font-bold text-white"
                  >
                    + Add to Cart
                  </button>
                </div>
              </article>
            );
          })}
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
    `Join my Mega Together Group Buy for ${gb.productName} at ${formatNaira(gb.groupPrice)}! Link: ${window.location.origin}/?group=${gb.id}`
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
              {formatNaira(gb.groupPrice)}
            </span>
            <span className="text-xs text-slate-400 line-through">
              {formatNaira(gb.originalPrice)}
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
            Order at Group Price ({formatNaira(gb.groupPrice)})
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
                {p.name} ({formatNaira(p.price, 0)})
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
              {formatNaira(auction.currentBid)}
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
                <span className="font-mono-num text-[#ff9d52]">{formatNaira(b.amount)}</span>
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
            step={100}
            value={bidAmount}
            onChange={(e) => setBidAmount(e.target.value)}
            className="w-28 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs font-mono-num text-white"
          />
          <button
            type="button"
            onClick={() => onPlaceBid(auction.id, Number(bidAmount))}
            className="flex-1 rounded-xl bg-[#ff6b00] py-2 text-xs font-bold text-white"
          >
            Place Bid (Min {formatNaira(minNext, 0)})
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
  const [startPrice, setStartPrice] = useState('25000');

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
      onToast(`Bid of ${formatNaira(amount)} placed!`);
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
          startPrice: Number(startPrice) || 25000,
          minIncrement: 1000,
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
              min={500}
              value={startPrice}
              onChange={(e) => setStartPrice(e.target.value)}
              placeholder="Start (₦)"
              className="w-28 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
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
                    Buy Pinned: {activeSession.productName} ({formatNaira(activeSession.productPrice, 0)})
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

// ── 5. CUSTOMER ACCOUNT, ORDERS, REVIEWS, SUPPORT, NOTIFICATIONS & SECURITY ──
interface PendingReviewEntry {
  productId: string;
  productName: string;
  orderId: string;
  orderedAt: string;
  imageUrl?: string;
}

export const AccountSettingsView: React.FC<{
  currentUser: UserAccount;
  priceAlerts: PriceAlert[];
  orders: Order[];
  notifications?: NotificationItem[];
  configStatus: ServiceConfigStatus;
  onUserUpdated: (user: UserAccount) => void;
  onRefresh: () => Promise<void>;
  onTrackOrder?: (trackingCode: string) => void;
  onToast: (msg: string) => void;
}> = ({
  currentUser,
  priceAlerts,
  orders,
  notifications = [],
  configStatus,
  onUserUpdated,
  onRefresh,
  onTrackOrder,
  onToast,
}) => {
  const [acctTab, setAcctTab] = useState<
    'profile' | 'orders' | 'reviews' | 'notifications' | 'support' | 'security'
  >('profile');

  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [addresses, setAddresses] = useState<string[]>(currentUser.deliveryAddresses || []);
  const [newAddress, setNewAddress] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [disputeOrderId, setDisputeOrderId] = useState(orders[0]?.id || '');
  const [disputeReason, setDisputeReason] = useState('');

  // Pending Reviews
  const [pendingReviews, setPendingReviews] = useState<PendingReviewEntry[]>([]);
  const [reviewRating, setReviewRating] = useState<Record<string, number>>({});
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});

  // Support Tickets
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [tktSubject, setTktSubject] = useState('');
  const [tktCategory, setTktCategory] = useState('Order Support');
  const [tktOrderId, setTktOrderId] = useState(orders[0]?.id || '');
  const [tktMessage, setTktMessage] = useState('');

  // Cookie Preferences
  const [cookiePrefs, setCookiePrefs] = useState({
    essential: true,
    analytics: true,
    marketing: true,
  });

  useEffect(() => {
    setAddresses(currentUser.deliveryAddresses || []);
  }, [currentUser.deliveryAddresses]);

  useEffect(() => {
    if (acctTab === 'reviews') {
      apiRequest<{ pendingReviews?: PendingReviewEntry[]; pendingItems?: PendingReviewEntry[] }>(
        '/api/account/pending-reviews'
      )
        .then((res) => setPendingReviews(res.pendingReviews || res.pendingItems || []))
        .catch(() => {});
    }
    if (acctTab === 'support') {
      apiRequest<{ tickets: SupportTicket[] }>('/api/support-tickets')
        .then((res) => setTickets(res.tickets || []))
        .catch(() => {});
    }
    if (acctTab === 'security') {
      apiRequest<{ essential?: boolean; analytics?: boolean; marketing?: boolean; preferences?: { essential?: boolean; analytics?: boolean; marketing?: boolean } }>(
        '/api/cookie-preferences'
      )
        .then((res) => {
          const p = res.preferences || res;
          setCookiePrefs({
            essential: true,
            analytics: p.analytics !== false,
            marketing: p.marketing !== false,
          });
        })
        .catch(() => {});
    }
  }, [acctTab]);

  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  const persistAddresses = async (nextAddresses: string[], msg: string) => {
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim() || currentUser.fullName,
          phone: phone.trim(),
          deliveryAddresses: nextAddresses,
        }),
      });
      onUserUpdated(res.user);
      setAddresses(nextAddresses);
      onToast(msg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newAddress.trim() ? [...addresses, newAddress.trim()] : addresses;
    await persistAddresses(cleaned, 'Profile & saved delivery addresses updated!');
    if (newAddress.trim()) setNewAddress('');
  };

  const handleResendVerify = async () => {
    try {
      const res = await apiRequest<{ emailDispatch?: { status: string; error?: string } }>(
        '/api/auth/resend-verification',
        { method: 'POST' }
      );
      if (res.emailDispatch?.status === 'not_configured') {
        onToast('Email service not configured. Add SMTP or RESEND_API_KEY in Settings > Secrets.');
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
          : 'Configure SMTP/RESEND_API_KEY in Settings > Secrets to send confirmation email.'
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

  const handleSubmitPendingReview = async (item: PendingReviewEntry) => {
    const rating = reviewRating[item.productId] || 5;
    const comment = (reviewComment[item.productId] || '').trim() || 'Great product quality and fast Kogi delivery!';
    try {
      await apiRequest(`/api/products/${item.productId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      setPendingReviews((prev) => prev.filter((x) => x.productId !== item.productId));
      await onRefresh();
      onToast(`Thank you! Review posted for ${item.productName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to post review.');
    }
  };

  const handleMarkNotificationsRead = async (id?: string) => {
    try {
      await apiRequest('/api/notifications/read', {
        method: 'PATCH',
        body: JSON.stringify(id ? { id } : {}),
      });
      await onRefresh();
      onToast(id ? 'Notification marked read' : 'All notifications marked read');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update notifications.');
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/support-tickets', {
        method: 'POST',
        body: JSON.stringify({
          userName: currentUser.fullName,
          userEmail: currentUser.email,
          subject: tktSubject.trim(),
          category: tktCategory,
          orderId: tktOrderId.trim(),
          message: tktMessage.trim(),
        }),
      });
      setTktSubject('');
      setTktMessage('');
      const res = await apiRequest<{ tickets: SupportTicket[] }>('/api/support-tickets');
      setTickets(res.tickets || []);
      onToast('Support ticket submitted! Our desk will respond shortly.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit ticket.');
    }
  };

  const handleSaveCookies = async (next: { essential: boolean; analytics: boolean; marketing: boolean }) => {
    setCookiePrefs(next);
    try {
      await apiRequest('/api/cookie-preferences', {
        method: 'POST',
        body: JSON.stringify(next),
      });
      onToast('Privacy & cookie preferences saved.');
    } catch {
      onToast('Preferences updated locally.');
    }
  };

  return (
    <section className="space-y-5">
      {/* Account Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-[#0a1d4e] p-3">
        {[
          { id: 'profile', label: 'Profile & Addresses', icon: ShieldCheck },
          { id: 'orders', label: `Orders & Receipts (${orders.length})`, icon: Package },
          { id: 'reviews', label: 'Pending Reviews', icon: Star },
          {
            id: 'notifications',
            label: `Notifications${unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}`,
            icon: Bell,
          },
          { id: 'support', label: 'Support & Disputes', icon: HelpCircle },
          { id: 'security', label: 'Security & Cookies', icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          const active = acctTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAcctTab(t.id as typeof acctTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[#ff6b00] text-white'
                  : 'border border-white/15 bg-[#061233] text-slate-200 hover:border-[#ff6b00]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* PROFILE & SAVED ADDRESSES */}
      {acctTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                <span>Personal Details &amp; Address Book</span>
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

              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-slate-300">
                  Saved Delivery Addresses ({addresses.length})
                </div>
                {addresses.map((addr, i) => (
                  <div
                    key={`${addr}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#061233] px-3 py-2 text-xs text-slate-200"
                  >
                    <span className="truncate">
                      {i === 0 ? '★ Default: ' : ''}
                      {addr}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {i > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const reordered = [addr, ...addresses.filter((_, idx) => idx !== i)];
                            persistAddresses(reordered, 'Default delivery address updated!');
                          }}
                          className="text-[11px] font-semibold text-[#ff9d52]"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = addresses.filter((_, idx) => idx !== i);
                          persistAddresses(next, 'Address removed');
                        }}
                        className="text-rose-300"
                        aria-label="Delete address"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="Add Kogi / Nigeria delivery address (e.g. Ganaja Junction, Lokoja)"
                    className="flex-1 rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAddress.trim()) return;
                      const next = [...addresses, newAddress.trim()];
                      setNewAddress('');
                      persistAddresses(next, 'New delivery address added!');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#ff6b00]/40 bg-[#ff6b00]/20 px-3 py-2 text-xs font-bold text-[#ff9d52]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white"
              >
                Save Profile Details
              </button>
            </form>
          </div>

          {/* Email Verification & Change Email */}
          <div className="lg:col-span-6 space-y-5">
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
                      Set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY in Settings &gt; Secrets
                      to dispatch 6-digit verification emails.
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
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {priceAlerts.map((al) => (
                    <div
                      key={al.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{al.productName}</div>
                        <div className="text-[11px] text-slate-300 tabular-nums">
                          Target: {formatNaira(al.targetPrice)} · Now: {formatNaira(al.currentPrice)}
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
          </div>
        </div>
      )}

      {/* ORDERS HISTORY & RECEIPTS */}
      {acctTab === 'orders' && (
        <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Package className="h-5 w-5 text-[#ff6b00]" />
            <span>Your Orders, Tracking &amp; Downloadable Invoices ({orders.length})</span>
          </h3>
          {orders.length === 0 ? (
            <p className="text-xs text-slate-300 py-6 text-center">
              You have not placed any orders yet.
            </p>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-white/10 bg-[#061233] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-white">#{order.id}</span>
                      <span className="rounded bg-[#0a1d4e] px-2 py-0.5 text-[11px] font-semibold text-[#ff9d52]">
                        {order.status}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          order.paymentVerified
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {order.paymentVerified
                          ? 'Payment Verified'
                          : order.paymentStatus || 'Pending Payment Verification'}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      {order.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {order.kogiZone} · {new Date(order.createdAt).toLocaleString()}
                      {order.deliveryOtp ? ` · Delivery OTP: ${order.deliveryOtp}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono-num text-base font-bold text-white mr-1">
                      {formatNaira(order.total)}
                    </span>
                    {order.trackingCode && onTrackOrder && (
                      <button
                        type="button"
                        onClick={() => onTrackOrder(order.trackingCode!)}
                        className="rounded-lg bg-[#ff6b00] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Track {order.trackingCode}
                      </button>
                    )}
                    <OrderInvoiceButton order={order} onToast={onToast} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PENDING REVIEWS */}
      {acctTab === 'reviews' && (
        <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Star className="h-5 w-5 text-[#ff6b00]" />
            <span>Pending Product Reviews ({pendingReviews.length})</span>
          </h3>
          {pendingReviews.length === 0 ? (
            <p className="text-xs text-slate-300 py-6 text-center">
              All delivered orders have been reviewed. Delivered items waiting for your rating will appear here.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingReviews.map((item) => (
                <div
                  key={`${item.orderId}-${item.productId}`}
                  className="rounded-xl border border-white/10 bg-[#061233] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          className="h-12 w-12 rounded-lg object-cover border border-white/10"
                        />
                      )}
                      <div>
                        <div className="text-sm font-bold text-white">{item.productName}</div>
                        <div className="text-[11px] text-slate-400">
                          Order #{item.orderId} · Delivered
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            setReviewRating((r) => ({ ...r, [item.productId]: star }))
                          }
                          className={
                            (reviewRating[item.productId] || 5) >= star
                              ? 'text-amber-400'
                              : 'text-slate-600'
                          }
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={reviewComment[item.productId] || ''}
                      onChange={(e) =>
                        setReviewComment((c) => ({ ...c, [item.productId]: e.target.value }))
                      }
                      placeholder="Write your honest review of quality & delivery..."
                      className="flex-1 rounded-xl border border-white/15 bg-[#0a1d4e] px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleSubmitPendingReview(item)}
                      className="rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white"
                    >
                      Submit Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* IN-APP NOTIFICATION CENTRE */}
      {acctTab === 'notifications' && (
        <div className="rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#ff6b00]" />
              <span>Notification Centre ({notifications.length})</span>
            </h3>
            {unreadNotifications > 0 && (
              <button
                type="button"
                onClick={() => handleMarkNotificationsRead()}
                className="rounded-xl bg-[#ff6b00] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                Mark All Read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-300 py-6 text-center">
              No notifications yet. Order updates, payment confirmations, and promotions appear here.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.isRead && handleMarkNotificationsRead(n.id)}
                  className={`rounded-xl border p-3.5 text-xs space-y-1 cursor-pointer ${
                    n.isRead
                      ? 'border-white/10 bg-[#061233] text-slate-300'
                      : 'border-[#ff6b00] bg-[#ff6b00]/10 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{n.title}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p>{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CUSTOMER SUPPORT & DISPUTES */}
      {acctTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSubmitTicket}
            className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
          >
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#ff6b00]" />
              <span>Customer Service Centre · Open Ticket</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={tktCategory}
                onChange={(e) => setTktCategory(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
              >
                <option value="Order Support">Order Support</option>
                <option value="Bank Payment Verification">Bank Payment Verification</option>
                <option value="Delivery & Tracking">Delivery &amp; Tracking</option>
                <option value="Refund Request">Refund Request</option>
                <option value="Account Help">Account Help</option>
              </select>
              <input
                type="text"
                value={tktOrderId}
                onChange={(e) => setTktOrderId(e.target.value)}
                placeholder="Order ID (Optional)"
                className="rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
              />
            </div>
            <input
              type="text"
              required
              value={tktSubject}
              onChange={(e) => setTktSubject(e.target.value)}
              placeholder="Ticket Subject..."
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={tktMessage}
              onChange={(e) => setTktMessage(e.target.value)}
              placeholder="Explain how our team can assist you..."
              className="w-full rounded-xl border border-white/15 bg-[#061233] p-3 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#ff6b00] px-5 py-2 text-xs font-bold text-white"
            >
              Send Support Ticket
            </button>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-xs font-bold text-[#ff9d52]">Your Ticket History ({tickets.length})</div>
              {tickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-white/10 bg-[#061233] p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">{t.subject}</span>
                    <span className="uppercase text-[10px] text-[#ff9d52] font-bold">{t.status}</span>
                  </div>
                  <p className="text-slate-300">{t.message}</p>
                  {t.adminReply && (
                    <div className="rounded bg-[#0a1d4e] p-2 text-emerald-300">
                      <strong>Admin Reply:</strong> {t.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </form>

          <form
            onSubmit={handleSubmitDispute}
            className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-white">
              Buyer Protection &amp; Order Dispute
            </h3>
            <p className="text-xs text-slate-300">
              File an official dispute if an item arrived damaged, missing, or needs refund review.
            </p>
            <input
              type="text"
              required
              value={disputeOrderId}
              onChange={(e) => setDisputeOrderId(e.target.value)}
              placeholder="Order ID (e.g. MS-1050)"
              className="w-full rounded-xl border border-white/15 bg-[#061233] px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe issue for resolution..."
              className="w-full rounded-xl border border-white/15 bg-[#061233] p-3 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl border border-white/15 bg-[#061233] px-4 py-2 text-xs font-bold text-white hover:border-[#ff6b00]"
            >
              Submit Dispute
            </button>
          </form>
        </div>
      )}

      {/* SECURITY & COOKIE PREFERENCES */}
      {acctTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleChangePassword}
            className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3"
          >
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#ff6b00]" />
              <span>Account Password &amp; Security</span>
            </h3>
            <p className="text-xs text-slate-300">
              Your authenticated session stays securely signed in for 15 days unless you sign out.
            </p>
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

          <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0a1d4e] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Cookie className="h-4 w-4 text-[#ff6b00]" />
              <span>Cookie &amp; Privacy Preferences</span>
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3">
                <div>
                  <div className="font-bold text-white">Essential Session &amp; Cart Cookies</div>
                  <div className="text-[11px] text-slate-400">Always active for 15-day login &amp; checkout</div>
                </div>
                <span className="text-emerald-400 font-bold">Required</span>
              </div>
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Analytics &amp; Storefront Performance</div>
                  <div className="text-[11px] text-slate-400">Helps improve search &amp; regional dispatch</div>
                </div>
                <input
                  type="checkbox"
                  checked={cookiePrefs.analytics}
                  onChange={(e) =>
                    handleSaveCookies({ ...cookiePrefs, analytics: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#ff6b00]"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061233] p-3 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Promotional &amp; Personalized Offers</div>
                  <div className="text-[11px] text-slate-400">Show relevant flash deals &amp; bundles</div>
                </div>
                <input
                  type="checkbox"
                  checked={cookiePrefs.marketing}
                  onChange={(e) =>
                    handleSaveCookies({ ...cookiePrefs, marketing: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#ff6b00]"
                />
              </label>
            </div>
          </div>
        </div>
      )}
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
                {o.paymentMethod} · Collect/Total: {formatNaira(o.total)}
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
                  {formatNaira(product.price)}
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
                      <strong className="text-[#ff9d52]">{formatNaira(p.price)}</strong>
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

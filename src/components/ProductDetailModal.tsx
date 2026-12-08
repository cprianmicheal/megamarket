import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BellRing,
  GitCompare,
  Heart,
  MessageCircleQuestion,
  Minus,
  PlayCircle,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  TrendingDown,
  Truck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatNaira } from '../lib/currency';
import { Product, UserAccount } from '../types/store';
import { ProductArtwork } from './ProductArtwork';

interface ReviewItem {
  id: string;
  userName: string;
  rating: number;
  comment: string;
  mediaUrl: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

interface QuestionItem {
  id: string;
  userName: string;
  question: string;
  answer: string;
  answeredBy: string;
  createdAt: string;
}

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  currentUser: UserAccount | null;
  isWishlisted: boolean;
  isCompared: boolean;
  isFollowingSeller: boolean;
  onClose: () => void;
  onSelectProduct?: (product: Product) => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (
    productId: string,
    quantity: number,
    selectedColor?: string,
    selectedSize?: string
  ) => void;
  onToggleCompare: (productId: string) => void;
  onToggleFollowSeller: (sellerId: string) => void;
  onOpenSellerStorefront: (sellerId: string) => void;
  onToast: (msg: string) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts = [],
  currentUser,
  isWishlisted,
  isCompared,
  isFollowingSeller,
  onClose,
  onSelectProduct,
  onToggleWishlist,
  onAddToCart,
  onToggleCompare,
  onToggleFollowSeller,
  onOpenSellerStorefront,
  onToast,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [detailTab, setDetailTab] = useState<'overview' | 'reviews' | 'qa' | 'price'>('overview');
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');

  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revMediaUrl, setRevMediaUrl] = useState('');
  const [newQuestion, setNewQuestion] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [targetPrice, setTargetPrice] = useState('');

  useEffect(() => {
    if (!product) return;
    setQuantity(1);
    setActiveMediaIndex(0);
    setShowVideo(false);
    setSelectedColor(product.colors?.[0] || '');
    setSelectedSize(product.sizes?.[0] || '');
    setTargetPrice(String(Math.max(100, Math.round(product.price * 0.85))));
    apiRequest<{ reviews: ReviewItem[]; questions: QuestionItem[] }>(
      `/api/products/${product.id}/community`
    )
      .then((res) => {
        setReviews(res.reviews);
        setQuestions(res.questions);
      })
      .catch(() => {});
  }, [product]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list = [product.imageUrl, ...(product.images || [])].filter(
      (x): x is string => Boolean(x)
    );
    return Array.from(new Set(list));
  }, [product]);

  const relatedProducts = useMemo(() => {
    if (!product || allProducts.length === 0) return [];
    const explicit = (product.relatedProductIds || [])
      .map((id) => allProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p && p.id !== product.id));
    if (explicit.length >= 3) return explicit.slice(0, 4);
    const sameCat = allProducts.filter(
      (p) => p.id !== product.id && p.category === product.category
    );
    return Array.from(new Set([...explicit, ...sameCat])).slice(0, 4);
  }, [product, allProducts]);

  if (!product) return null;

  const discountPct =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : product.flashDiscountPct || 0;

  const reloadCommunity = async () => {
    const res = await apiRequest<{ reviews: ReviewItem[]; questions: QuestionItem[] }>(
      `/api/products/${product.id}/community`
    );
    setReviews(res.reviews);
    setQuestions(res.questions);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast('Sign in to post a verified review.');
      return;
    }
    try {
      await apiRequest(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: revRating,
          comment: revComment.trim(),
          mediaUrl: revMediaUrl.trim(),
        }),
      });
      setRevComment('');
      setRevMediaUrl('');
      await reloadCommunity();
      onToast('Review published!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to post review.');
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast('Sign in to ask a product question.');
      return;
    }
    try {
      await apiRequest(`/api/products/${product.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({ question: newQuestion.trim() }),
      });
      setNewQuestion('');
      await reloadCommunity();
      onToast('Question posted to seller & community.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to post question.');
    }
  };

  const handleAnswerQuestion = async (qid: string) => {
    const text = (answerDrafts[qid] || '').trim();
    if (!text) return;
    try {
      await apiRequest(`/api/questions/${qid}/answer`, {
        method: 'POST',
        body: JSON.stringify({ answer: text }),
      });
      setAnswerDrafts((d) => ({ ...d, [qid]: '' }));
      await reloadCommunity();
      onToast('Answer saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save answer.');
    }
  };

  const handleSetPriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onToast('Sign in to activate Price Drop alerts.');
      return;
    }
    try {
      await apiRequest('/api/price-alerts', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          targetPrice: Number(targetPrice) || product.price * 0.9,
          notifyRestock: true,
        }),
      });
      onToast(`Price alert set for ${formatNaira(Number(targetPrice))}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to set price alert.');
    }
  };

  const handleShare = () => {
    const url = `${window.location.origin}/?product=${product.id}${
      currentUser?.affiliateCode ? `&ref=${currentUser.affiliateCode}` : ''
    }`;
    navigator.clipboard?.writeText(url).catch(() => {});
    onToast('Product link copied for sharing!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white text-[#172033] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product preview"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#102B50] border border-[#E2E8F0] shadow-xs hover:bg-[#F4F6F9]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Multi-Image Gallery & Video Column */}
          <div className="md:col-span-5 bg-[#F4F6F9] flex flex-col justify-between p-4 gap-3">
            {showVideo && product.videoUrl ? (
              <div className="w-full aspect-square rounded-xl border border-[#E2E8F0] bg-black overflow-hidden flex items-center justify-center">
                <video src={product.videoUrl} controls className="h-full w-full object-contain" />
              </div>
            ) : (
              <ProductArtwork
                artworkType={product.artworkType}
                imageUrl={galleryImages[activeMediaIndex] || product.imageUrl}
                alt={product.name}
                className="w-full aspect-square rounded-xl border border-[#E2E8F0] bg-white"
              />
            )}

            {(galleryImages.length > 1 || product.videoUrl) && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {galleryImages.map((img, i) => (
                  <button
                    key={`${img}-${i}`}
                    type="button"
                    onClick={() => {
                      setShowVideo(false);
                      setActiveMediaIndex(i);
                    }}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${
                      !showVideo && activeMediaIndex === i
                        ? 'border-[#F58220]'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <img src={img} alt={`${product.name} view ${i + 1}`} className="h-full w-full object-cover" />
                  </button>
                ))}
                {product.videoUrl && (
                  <button
                    type="button"
                    onClick={() => setShowVideo(true)}
                    className={`h-14 w-14 shrink-0 flex flex-col items-center justify-center rounded-lg border-2 bg-[#102B50] text-white text-[10px] font-bold ${
                      showVideo ? 'border-[#F58220]' : 'border-[#E2E8F0]'
                    }`}
                  >
                    <PlayCircle className="h-5 w-5 text-[#F58220]" />
                    <span>Video</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="md:col-span-7 flex flex-col justify-between p-5 sm:p-6 space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#F58220]">
                <button
                  type="button"
                  onClick={() => {
                    onOpenSellerStorefront(product.sellerId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold hover:underline"
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>{product.sellerName}</span>
                  {product.sellerVerified && (
                    <BadgeCheck className="h-3.5 w-3.5 text-[#16A36A]" />
                  )}
                </button>
                <span aria-hidden="true" className="text-[#64748B]">·</span>
                <span className="text-[#64748B] font-medium">
                  {product.category}
                  {product.subcategory ? ` / ${product.subcategory}` : ''}
                </span>
                {product.sku && (
                  <span className="font-mono-num text-[10px] text-[#64748B]">
                    SKU: {product.sku}
                  </span>
                )}
                {product.stock <= 10 && product.stock > 0 && (
                  <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#DC3545]">
                    Only {product.stock} left!
                  </span>
                )}
                {product.stock === 0 && (
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    Out of Stock
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl font-bold text-[#102B50] leading-tight">
                {product.name}
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 rounded bg-[#F58220] px-2 py-0.5 font-bold text-white tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-white text-white" />
                  {product.rating.toFixed(1)}
                </span>
                <span className="text-[#64748B] tabular-nums">
                  {Math.max(product.reviewCount, reviews.length)} reviews
                </span>
                <button
                  type="button"
                  onClick={() => onToggleFollowSeller(product.sellerId)}
                  className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isFollowingSeller
                      ? 'border-emerald-200 bg-emerald-50 text-[#16A36A]'
                      : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#102B50]'
                  }`}
                >
                  {isFollowingSeller ? 'Following Seller' : '+ Follow Seller'}
                </button>
              </div>

              <div className="flex items-baseline gap-3 pt-1 tabular-nums">
                <span className="font-display text-3xl font-extrabold text-[#102B50]">
                  {formatNaira(product.price)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="text-sm text-[#64748B] line-through">
                    {formatNaira(product.originalPrice)}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="rounded-md bg-[#F58220]/15 px-2 py-0.5 text-xs font-extrabold text-[#F58220]">
                    -{discountPct}%
                  </span>
                )}
              </div>

              {/* Color & Size Variations */}
              {(product.colors?.length || product.sizes?.length) && (
                <div className="space-y-2 pt-1">
                  {product.colors && product.colors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-[#64748B] mr-1">Color:</span>
                      {product.colors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setSelectedColor(c)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            selectedColor === c
                              ? 'border-[#F58220] bg-orange-50 text-[#102B50]'
                              : 'border-[#E2E8F0] bg-white text-[#64748B]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                  {product.sizes && product.sizes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-[#64748B] mr-1">Option / Size:</span>
                      {product.sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedSize(s)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            selectedSize === s
                              ? 'border-[#F58220] bg-orange-50 text-[#102B50]'
                              : 'border-[#E2E8F0] bg-white text-[#64748B]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pt-1 pb-2 text-xs">
                {[
                  { id: 'overview', label: 'Details & Specs' },
                  { id: 'reviews', label: `Reviews (${reviews.length})` },
                  { id: 'qa', label: `Q&A (${questions.length})` },
                  { id: 'price', label: 'Price Tracker' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id as typeof detailTab)}
                    className={`rounded-lg px-2.5 py-1 font-semibold ${
                      detailTab === t.id
                        ? 'bg-[#102B50] text-white'
                        : 'bg-[#F4F6F9] text-[#64748B] border border-[#E2E8F0]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {detailTab === 'overview' && (
                <div className="space-y-3 pt-1">
                  <p className="text-xs sm:text-sm text-[#172033] leading-relaxed">
                    {product.description}
                  </p>
                  {product.specs && product.specs.length > 0 && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] divide-y divide-[#E2E8F0] text-xs">
                      {product.specs.map((sp, i) => (
                        <div key={`${sp.label}-${i}`} className="flex justify-between px-3 py-1.5">
                          <span className="text-[#64748B]">{sp.label}</span>
                          <span className="font-semibold text-[#102B50]">{sp.value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs text-[#64748B]">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-[#16A36A] shrink-0" />
                      <span>
                        {product.shippingInfo ||
                          'Delivery Before Pay across Kogi State, Bank Transfer & Paystack'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#F58220] shrink-0" />
                      <span>
                        {product.stock} in stock · Affiliate commission:{' '}
                        {product.affiliateCommissionPct}%
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'reviews' && (
                <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                  {reviews.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Be the first verified shopper to review this item.
                    </p>
                  ) : (
                    reviews.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#102B50]">{r.userName}</span>
                          <span className="text-[#F58220] font-bold">{r.rating} ★</span>
                        </div>
                        {r.verifiedPurchase && (
                          <span className="text-[10px] font-semibold text-[#16A36A]">
                            ✓ Verified Mega Store Purchase
                          </span>
                        )}
                        <p className="text-[#172033]">{r.comment}</p>
                        {r.mediaUrl && (
                          <a
                            href={r.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-[#F58220] underline"
                          >
                            View attached buyer photo/video
                          </a>
                        )}
                      </div>
                    ))
                  )}

                  <form onSubmit={handleSubmitReview} className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#64748B]">Rating:</span>
                      <select
                        value={revRating}
                        onChange={(e) => setRevRating(Number(e.target.value))}
                        className="rounded border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1 text-[#172033]"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Stars
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      value={revComment}
                      onChange={(e) => setRevComment(e.target.value)}
                      placeholder="Write your product review..."
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs text-[#172033]"
                    />
                    <input
                      type="url"
                      value={revMediaUrl}
                      onChange={(e) => setRevMediaUrl(e.target.value)}
                      placeholder="Optional photo/video URL"
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs text-[#172033]"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#F58220] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Submit Review
                    </button>
                  </form>
                </div>
              )}

              {detailTab === 'qa' && (
                <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                  {questions.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No questions asked yet.</p>
                  ) : (
                    questions.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] p-2.5 text-xs space-y-1.5"
                      >
                        <div className="font-semibold text-[#102B50] flex items-center gap-1.5">
                          <MessageCircleQuestion className="h-3.5 w-3.5 text-[#F58220]" />
                          <span>{q.question}</span>
                        </div>
                        {q.answer ? (
                          <div className="pl-5 text-[#16A36A]">
                            <strong>{q.answeredBy}:</strong> {q.answer}
                          </div>
                        ) : (
                          currentUser && (
                            <div className="flex gap-1.5 pl-5">
                              <input
                                type="text"
                                value={answerDrafts[q.id] || ''}
                                onChange={(e) =>
                                  setAnswerDrafts((d) => ({ ...d, [q.id]: e.target.value }))
                                }
                                placeholder="Reply to buyer..."
                                className="flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] text-[#172033]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAnswerQuestion(q.id)}
                                className="rounded bg-[#F58220] px-2.5 py-1 text-[10px] font-bold text-white"
                              >
                                Answer
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    ))
                  )}
                  <form onSubmit={handleAskQuestion} className="flex gap-2 pt-2 border-t border-[#E2E8F0]">
                    <input
                      type="text"
                      required
                      value={newQuestion}
                      onChange={(e) => setNewQuestion(e.target.value)}
                      placeholder="Ask the seller about specs or Kogi delivery..."
                      className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-1.5 text-xs text-[#172033]"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#102B50] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Ask
                    </button>
                  </form>
                </div>
              )}

              {detailTab === 'price' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#102B50]">
                    <TrendingDown className="h-4 w-4 text-[#16A36A]" />
                    <span>Recorded Price History</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(product.priceHistory || [{ price: product.price, recordedAt: product.createdAt }]).map(
                      (pt, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-2 text-center tabular-nums"
                        >
                          <div className="font-bold text-[#102B50]">{formatNaira(pt.price)}</div>
                          <div className="text-[10px] text-[#64748B]">
                            {new Date(pt.recordedAt).toLocaleDateString()}
                          </div>
                        </div>
                      )
                    )}
                  </div>

                  <form
                    onSubmit={handleSetPriceAlert}
                    className="rounded-xl border border-[#F58220]/35 bg-[#F4F6F9] p-3 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 font-bold text-[#102B50]">
                      <BellRing className="h-3.5 w-3.5 text-[#F58220]" />
                      <span>Set Target Price Drop &amp; Restock Alert</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={targetPrice}
                        onChange={(e) => setTargetPrice(e.target.value)}
                        className="w-28 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#172033]"
                      />
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-[#F58220] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Notify Me When Price Drops
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="rounded p-1 text-[#102B50]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[20px] text-center text-xs font-bold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))}
                    aria-label="Increase quantity"
                    className="rounded p-1 text-[#102B50]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label="Toggle wishlist"
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                    isWishlisted
                      ? 'border-[#F58220] bg-orange-50 text-[#F58220]'
                      : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#102B50]'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleCompare(product.id)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    isCompared
                      ? 'border-[#F58220] bg-orange-50 text-[#F58220]'
                      : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#102B50]'
                  }`}
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-xs font-semibold text-[#102B50]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock === 0}
                onClick={() => {
                  onAddToCart(
                    product.id,
                    quantity,
                    selectedColor || undefined,
                    selectedSize || undefined
                  );
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white shadow-xs hover:bg-[#e07114] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>
                  {product.stock === 0
                    ? 'Currently Out of Stock'
                    : `Add to Bag · ${formatNaira(product.price * quantity)}`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Related Products Strip */}
        {relatedProducts.length > 0 && (
          <div className="border-t border-[#E2E8F0] bg-[#F4F6F9] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#102B50]">
              Customers Also Viewed in {product.category}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct?.(rel)}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left hover:border-[#F58220] transition"
                >
                  <ProductArtwork
                    artworkType={rel.artworkType}
                    imageUrl={rel.imageUrl}
                    alt={rel.name}
                    className="w-full aspect-square rounded-lg mb-2"
                  />
                  <div className="text-xs font-semibold text-[#102B50] line-clamp-1">
                    {rel.name}
                  </div>
                  <div className="font-mono-num text-xs font-bold text-[#F58220]">
                    {formatNaira(rel.price)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

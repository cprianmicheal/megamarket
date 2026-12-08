import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  RefreshCw,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CONCIERGE_BG_IMAGE, MEGA_STORE_LOGO } from '../data/initialStoreData';
import { apiRequest, getClientPolicyToken, setClientPolicyToken } from '../lib/api';
import type { PolicyDocument } from '../types/store';

/* ── STAGE 1: PREMIUM WELCOME SPLASH SCREEN ───────────────────────────────── */
interface WelcomeSplashStageProps {
  onComplete: () => void;
}

export const WelcomeSplashStage: React.FC<WelcomeSplashStageProps> = ({ onComplete }) => {
  const [imageReady, setImageReady] = useState(false);

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#061233] flex flex-col items-center justify-center p-4 sm:p-8 select-none"
      onClick={() => {
        if (imageReady) onComplete();
      }}
    >
      {/* Navy, Orange & White ambient architectural treatment */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FF6B00]/20 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#0A1D4E] blur-3xl opacity-90" />
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#061233] via-[#FF6B00] to-white" />
      </div>

      {/* Centered full-screen responsive customer-care portrait preserving natural proportions */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.75, ease: 'easeOut' }}
        onAnimationComplete={() => {
          window.setTimeout(() => {
            onComplete();
          }, 650);
        }}
        className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center"
      >
        <div className="relative w-full overflow-hidden rounded-3xl border-2 border-white/20 bg-white shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-[#FF6B00]" />
          <img
            src={CONCIERGE_BG_IMAGE}
            alt="Mega Store Customer Care"
            referrerPolicy="no-referrer"
            onLoad={() => setImageReady(true)}
            className="w-full max-h-[78vh] object-contain mx-auto bg-gradient-to-b from-white via-slate-50 to-[#0A1D4E]/10"
          />
          <div className="bg-[#061233] px-5 py-3 flex items-center justify-between border-t border-white/15">
            <div className="bg-white rounded-xl px-3 py-1.5 shadow-sm">
              <img
                src={MEGA_STORE_LOGO}
                alt="Mega Store"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </div>
            <div className="h-2 w-16 rounded-full bg-gradient-to-r from-[#FF6B00] to-white/70 animate-pulse" />
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/* ── STAGE 2: REAL RESOURCE LOADING ANIMATION ─────────────────────────────── */
interface LoadingStageProps {
  progressPct: number;
  statusLabel: string;
  error: string | null;
  onRetry: () => void;
}

export const ResourceLoadingStage: React.FC<LoadingStageProps> = ({
  progressPct,
  statusLabel,
  error,
  onRetry,
}) => {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-[#061233] via-[#0A1D4E] to-[#040c24] text-white flex items-center justify-center p-4 sm:p-8">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-1/4 left-1/3 h-72 w-72 rounded-full bg-[#FF6B00]/15 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-72 w-72 rounded-full bg-white/5 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/15 bg-[#061233]/90 p-7 sm:p-9 shadow-[0_28px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl text-center space-y-6"
      >
        <div className="mx-auto inline-flex items-center justify-center rounded-2xl bg-white px-5 py-3 shadow-lg">
          <img
            src={MEGA_STORE_LOGO}
            alt="Mega Store"
            className="h-11 sm:h-12 w-auto object-contain"
          />
        </div>

        {!error ? (
          <>
            {/* Dual-ring Navy & Orange animated spinner */}
            <div className="relative mx-auto h-16 w-16 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-[#0A1D4E]" />
              <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[#FF6B00] border-r-[#FF6B00]" />
              <div className="h-7 w-7 rounded-full bg-[#FF6B00]/20 flex items-center justify-center">
                <div className="h-3 w-3 rounded-full bg-[#FF6B00]" />
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Preparing your shopping experience...
              </h2>
              <p className="text-xs text-slate-300">{statusLabel}</p>
            </div>

            {/* Real progress tied to async bootstrap & policy completion */}
            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0A1D4E] border border-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-[#ff984d] transition-all duration-300 ease-out"
                  style={{ width: `${Math.min(100, Math.max(8, progressPct))}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-400">
                <span>Syncing session &amp; storefront</span>
                <span className="text-[#FF6B00] font-mono-num">{progressPct}%</span>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-white">Connection Interrupted</h2>
              <p className="text-xs text-rose-200 leading-relaxed">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-[#FF6B00] py-3 text-sm font-bold text-white hover:bg-white hover:text-[#061233] transition shadow-lg"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Loading Mega Store
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};

/* ── STAGE 3: MANDATORY CUSTOMER POLICY & AGREEMENT ───────────────────────── */
interface PolicyAgreementStageProps {
  policy: PolicyDocument;
  onAccepted: (acceptedAt: string) => void;
}

export const PolicyAgreementStage: React.FC<PolicyAgreementStageProps> = ({
  policy,
  onAccepted,
}) => {
  const [expandedNums, setExpandedNums] = useState<number[]>([1]);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedMsg, setConfirmedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [docModal, setDocModal] = useState<'terms' | 'privacy' | null>(null);

  const toggleSection = (num: number) => {
    setExpandedNums((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const allExpanded = expandedNums.length >= policy.sections.length;
  const toggleAll = () => {
    setExpandedNums(allExpanded ? [] : policy.sections.map((s) => s.number));
  };

  const handleAccept = async () => {
    if (!agreed || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiRequest<{
        ok: boolean;
        accepted: boolean;
        acceptedAt: string;
        policyToken?: string;
      }>('/api/policies/accept', {
        method: 'POST',
        body: JSON.stringify({
          policyVersion: policy.version,
          agreed: true,
          policyToken: getClientPolicyToken() || undefined,
        }),
      });
      if (res.policyToken) {
        setClientPolicyToken(res.policyToken);
      }
      setConfirmedMsg(`Policy v${policy.version} accepted and recorded (${new Date(res.acceptedAt).toLocaleTimeString()}).`);
      window.setTimeout(() => {
        onAccepted(res.acceptedAt);
      }, 600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save policy acceptance. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#061233] via-[#0A1D4E] to-[#061233] text-white py-6 sm:py-10 px-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mx-auto max-w-3xl rounded-3xl bg-white text-[#061233] shadow-[0_32px_90px_rgba(0,0,0,0.55)] overflow-hidden border border-white/20"
      >
        {/* Top Navy + Orange Banner */}
        <div className="bg-[#061233] text-white px-6 py-6 sm:px-8 border-b-4 border-[#FF6B00] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FF6B00]/20 border border-[#FF6B00]/40 px-3 py-1 text-[11px] font-bold text-[#ff9d52]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Customer Policy Agreement · Version {policy.version}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              {policy.title || 'Welcome to Mega Store'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {policy.subheading || 'Please read and accept our policies before continuing.'}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-4 py-2 shrink-0 self-start sm:self-center shadow">
            <img src={MEGA_STORE_LOGO} alt="Mega Store" className="h-9 w-auto object-contain" />
          </div>
        </div>

        {/* Policy Body */}
        <div className="p-5 sm:p-8 space-y-5">
          {/* Quick Document Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDocModal('terms')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#061233] text-white text-xs font-bold hover:bg-[#FF6B00] transition"
              >
                <FileText className="w-3.5 h-3.5" />
                View Complete Terms &amp; Conditions
              </button>
              <button
                type="button"
                onClick={() => setDocModal('privacy')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-[#061233] border border-slate-300 text-xs font-bold hover:border-[#FF6B00] transition"
              >
                <Shield className="w-3.5 h-3.5 text-[#FF6B00]" />
                View Complete Privacy Policy
              </button>
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="text-xs font-bold text-[#FF6B00] hover:text-[#061233] transition"
            >
              {allExpanded ? 'Collapse All Sections' : 'Expand All 10 Sections'}
            </button>
          </div>

          {/* 10 Expandable Policy Sections */}
          <div className="space-y-2.5 max-h-[46vh] overflow-y-auto pr-1">
            {policy.sections.map((section) => {
              const open = expandedNums.includes(section.number);
              return (
                <div
                  key={section.number}
                  className={`rounded-2xl border transition ${
                    open ? 'border-[#FF6B00]/60 bg-orange-50/30' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(section.number)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-3">
                      <span className="h-6 w-6 rounded-full bg-[#061233] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {section.number}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[#061233]">{section.title}</div>
                        <div className="text-xs text-slate-600">{section.summary}</div>
                      </div>
                    </div>
                    {open ? (
                      <ChevronUp className="w-4 h-4 text-[#FF6B00] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {open && (
                    <div className="px-4 pb-4 pt-1 pl-13 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-200/70">
                      {section.body}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mandatory Unchecked-by-Default Agreement Checkbox */}
          <label className="flex items-start gap-3 rounded-2xl border-2 border-[#061233]/15 bg-slate-50 p-4 cursor-pointer hover:border-[#FF6B00]/50 transition">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => {
                setAgreed(e.target.checked);
                setErrorMsg(null);
              }}
              className="mt-0.5 h-5 w-5 rounded border-slate-300 accent-[#FF6B00] shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-sm font-semibold text-[#061233] leading-snug">
              I have read, understood and agree to abide by Mega Store&apos;s Terms and Conditions,
              Privacy Policy and other applicable customer policies.
            </span>
          </label>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {confirmedMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{confirmedMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!agreed || submitting || Boolean(confirmedMsg)}
            onClick={handleAccept}
            className="w-full rounded-2xl bg-[#FF6B00] py-3.5 px-6 text-sm sm:text-base font-extrabold text-white shadow-[0_10px_28px_rgba(255,107,0,0.35)] hover:bg-[#061233] transition disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {submitting
              ? 'Recording Policy Acceptance...'
              : confirmedMsg
                ? 'Confirmed · Entering Mega Store...'
                : 'Accept & Continue'}
          </button>
        </div>
      </motion.div>

      {/* Full Terms / Privacy Modal */}
      {docModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white text-[#061233] shadow-2xl overflow-hidden border border-slate-200">
            <div className="bg-[#061233] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {docModal === 'terms' ? 'Complete Terms & Conditions' : 'Complete Privacy Policy'}
                </h3>
                <p className="text-xs text-slate-300">Mega Store Policy Version {policy.version}</p>
              </div>
              <button
                type="button"
                onClick={() => setDocModal(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 max-h-[65vh] overflow-y-auto text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {docModal === 'terms' ? policy.fullTerms : policy.fullPrivacy}
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setDocModal(null)}
                className="px-5 py-2 rounded-xl bg-[#061233] text-white text-xs font-bold hover:bg-[#FF6B00] transition"
              >
                Close Document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

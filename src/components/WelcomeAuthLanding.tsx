import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { CONCIERGE_BG_IMAGE, MEGA_STORE_LOGO } from '../data/initialStoreData';
import { apiRequest, getClientPolicyToken, setClientUserToken } from '../lib/api';
import { AccountRole, PolicyDocument, ServiceConfigStatus, UserAccount } from '../types/store';

interface WelcomeAuthLandingProps {
  configStatus: ServiceConfigStatus;
  activePolicy?: PolicyDocument | null;
  onAuthenticated: (account: UserAccount, toastMessage: string) => void;
  onContinueAsGuest?: () => void;
}

export function validateStrongPassword(pw: string) {
  return {
    minLength: pw.length >= 8,
    hasUpper: /[A-Z]/.test(pw),
    hasLower: /[a-z]/.test(pw),
    hasDigit: /\d/.test(pw),
    hasSpecial: /[^A-Za-z0-9]/.test(pw),
  };
}

interface AuthResponse {
  user: UserAccount;
  token: string;
  verificationRequired?: boolean;
  emailDispatch?: {
    status: 'sent' | 'failed' | 'not_configured';
    error?: string;
  };
}

export const WelcomeAuthLanding: React.FC<WelcomeAuthLandingProps> = ({
  configStatus,
  activePolicy,
  onAuthenticated,
  onContinueAsGuest,
}) => {
  const [tab, setTab] = useState<'register' | 'login' | 'forgot' | 'verify'>('register');
  const [role, setRole] = useState<AccountRole>('seller');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Pending Email OTP Verification state
  const [pendingUser, setPendingUser] = useState<UserAccount | null>(null);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Quick Email Permission State
  const [emailPermInput, setEmailPermInput] = useState('');
  const [emailPermStep, setEmailPermStep] = useState(false);

  // Register form
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot password form
  const [resetEmail, setResetEmail] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const pwRules = useMemo(() => validateStrongPassword(regPassword), [regPassword]);
  const pwValid =
    pwRules.minLength &&
    pwRules.hasUpper &&
    pwRules.hasLower &&
    pwRules.hasDigit &&
    pwRules.hasSpecial;

  const resetPwRules = useMemo(() => validateStrongPassword(newPassword), [newPassword]);
  const resetPwValid =
    resetPwRules.minLength &&
    resetPwRules.hasUpper &&
    resetPwRules.hasLower &&
    resetPwRules.hasDigit &&
    resetPwRules.hasSpecial;

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  const handleQuickEmailAllow = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/quick-email', {
        method: 'POST',
        body: JSON.stringify({
          email: emailPermInput.trim(),
          role,
          policyToken: getClientPolicyToken() || undefined,
        }),
      });
      setClientUserToken(res.token, res.user);
      onAuthenticated(
        res.user,
        res.emailDispatch?.status === 'sent'
          ? `Welcome ${res.user.fullName}! Verification email sent to ${res.user.email}.`
          : `Signed in as ${res.user.fullName} (15-day session active)`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with email.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!pwValid) {
      setError(
        'Password must be at least 8 characters with uppercase, lowercase, digit, and special character.'
      );
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: regEmail.trim(),
          phone: phone.trim(),
          businessName: businessName.trim(),
          role,
          password: regPassword,
          confirmPassword,
          policyToken: getClientPolicyToken() || undefined,
        }),
      });
      setClientUserToken(res.token, res.user);
      if (res.verificationRequired && !res.user.emailVerified) {
        setPendingUser(res.user);
        setOtpEmail(res.user.email);
        setOtpCode('');
        setResendCooldown(60);
        setTab('verify');
        setInfoMsg(
          res.emailDispatch?.status === 'sent'
            ? `6-digit verification code sent to ${res.user.email}.`
            : `Account created! Enter your 6-digit email verification code (or click Resend once SMTP/Resend is configured).`
        );
      } else {
        onAuthenticated(res.user, `Welcome to Mega Store, ${res.user.fullName}!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ verified: boolean; user: UserAccount }>(
        '/api/auth/verify-email',
        {
          method: 'POST',
          body: JSON.stringify({ email: otpEmail, code: otpCode.trim() }),
        }
      );
      onAuthenticated(res.user, `Email verified! Welcome to Mega Store, ${res.user.fullName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setError(null);
    try {
      const res = await apiRequest<{ emailDispatch?: { status: string } }>(
        '/api/auth/resend-verification',
        {
          method: 'POST',
          body: JSON.stringify({ email: otpEmail }),
        }
      );
      setResendCooldown(60);
      setInfoMsg(
        res.emailDispatch?.status === 'sent'
          ? `Fresh 6-digit verification code dispatched to ${otpEmail}.`
          : `New verification code generated for ${otpEmail}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code yet.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
          policyToken: getClientPolicyToken() || undefined,
        }),
      });
      setClientUserToken(res.token, res.user);
      onAuthenticated(res.user, `Welcome back, ${res.user.fullName} (15-day session active)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        sent: boolean;
        message: string;
        emailDispatch?: { status: string; error?: string };
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      setResetRequested(true);
      if (res.emailDispatch?.status === 'not_configured') {
        setError(
          'Email service not configured: set RESEND_API_KEY and EMAIL_FROM in Settings > Secrets to receive automatic password reset emails.'
        );
      } else {
        setInfoMsg(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!resetPwValid) {
      setError(
        'New password must be 8+ chars with uppercase, lowercase, digit, and special character.'
      );
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail.trim(),
          code: enteredCode.trim(),
          newPassword,
        }),
      });
      setInfoMsg('Password reset complete! Please sign in with your new password.');
      setResetRequested(false);
      setEnteredCode('');
      setNewPassword('');
      setTab('login');
      setLoginEmail(resetEmail.trim().toLowerCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired reset code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#061233] text-white flex flex-col justify-between">
      {/* Full-bleed Retail Concierge Background */}
      <div className="fixed inset-0 z-0">
        <img
          src={CONCIERGE_BG_IMAGE}
          alt="Mega Store Retail Concierge Agent"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#061233]/95 via-[#0a1d4e]/85 to-[#061233]/75" />
      </div>

      {/* Top Logo Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 py-5 sm:px-8">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-2 shadow-xl">
          <img
            src={MEGA_STORE_LOGO}
            alt="Mega Store — Shop Smart. Live Better."
            className="h-10 sm:h-12 w-auto object-contain"
          />
        </div>
        <div className="hidden sm:flex items-center gap-2 rounded-full border border-white/20 bg-[#061233]/75 px-4 py-2 text-xs text-slate-200 backdrop-blur-md">
          <ShieldCheck className="h-4 w-4 text-[#ff6b00]" />
          <span>15-Day Trusted Session · Kogi State Pay-on-Delivery, Bank Transfer &amp; Paystack</span>
        </div>
      </header>

      {/* Center Content Grid */}
      <main className="relative z-10 mx-auto grid w-full max-w-[1280px] grid-cols-1 items-center gap-8 px-4 py-6 sm:px-8 lg:grid-cols-12">
        {/* Left Welcome Message */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ff6b00]/40 bg-[#ff6b00]/15 px-3.5 py-1.5 text-xs font-semibold text-[#ff9d52]">
            <span>Mega Store Nigeria · Multi-Vendor Digital Marketplace</span>
          </div>

          <h1
            className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            Welcome to <span className="text-[#ff6b00]">Mega Store</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-200 max-w-xl leading-relaxed">
            Shop Smart. Live Better. Launch your Verified Vendor storefront, earn Affiliate
            commissions, join Mega Together group deals, or order with Delivery Before Pay across
            Kogi State.
          </p>

          {onContinueAsGuest && (
            <div>
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="inline-flex items-center gap-2 rounded-xl border border-[#ff6b00] bg-[#ff6b00]/20 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-[#ff6b00] transition"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Browse &amp; Shop as Guest</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            {[
              {
                title: 'Business Account',
                desc: 'Verified vendor storefront, KYC badge & Kogi dispatch',
                icon: Store,
              },
              {
                title: 'Affiliate Marketer',
                desc: 'Share referral links & earn automated commissions',
                icon: Users,
              },
              {
                title: 'Shopper & VIP',
                desc: 'Flash Sales, Buy 2 Get 1, Bank Transfer & Pay on Delivery',
                icon: ShoppingBag,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-xl border border-white/15 bg-[#061233]/75 p-3.5 backdrop-blur-md space-y-1.5"
                >
                  <Icon className="h-5 w-5 text-[#ff6b00]" />
                  <div className="text-sm font-bold text-white">{card.title}</div>
                  <div className="text-xs text-slate-300 leading-snug">{card.desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Premium Auth Card */}
        <div className="lg:col-span-6 lg:pl-6">
          <div className="rounded-2xl border border-white/15 bg-[#061233]/92 p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl space-y-5">
            {!configStatus.emailConfigured && !configStatus.resendConfigured && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>
                  Email delivery service is not yet configured. Add SMTP credentials (
                  <strong className="text-white">SMTP_HOST</strong>,{' '}
                  <strong className="text-white">SMTP_USER</strong>,{' '}
                  <strong className="text-white">SMTP_PASS</strong>) or{' '}
                  <strong className="text-white">RESEND_API_KEY</strong> in Settings &gt; Secrets
                  to dispatch 6-digit verification &amp; reset emails.
                </span>
              </div>
            )}

            {/* Quick Email Permission Grant */}
            <div className="rounded-xl border border-[#ff6b00]/35 bg-[#0a1d4e]/85 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Mail className="h-4 w-4 text-[#ff6b00]" />
                  <span>Quick Login with Your Email Account</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEmailPermStep((s) => !s);
                    setError(null);
                  }}
                  className="rounded-lg bg-[#ff6b00] px-3 py-1.5 text-xs font-bold text-white"
                >
                  {emailPermStep ? 'Hide' : 'Allow Email'}
                </button>
              </div>
              {emailPermStep && (
                <form onSubmit={handleQuickEmailAllow} className="space-y-2.5 pt-1">
                  <p className="text-[11px] text-slate-300">
                    Grant one-click email permission to enter Mega Store (15-day encrypted session).
                    Select your account type below first.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      required
                      value={emailPermInput}
                      onChange={(e) => setEmailPermInput(e.target.value)}
                      placeholder="Enter your email address..."
                      className="flex-1 rounded-xl border border-white/15 bg-[#061233] px-3.5 py-2 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ff6b00] px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
                    >
                      <span>{loading ? 'Connecting...' : 'Grant Permission & Enter'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#040c24] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-lg py-2 ${
                  tab === 'register' ? 'bg-[#ff6b00] text-white' : 'text-slate-300'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-lg py-2 ${
                  tab === 'login' ? 'bg-[#ff6b00] text-white' : 'text-slate-300'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('forgot');
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`rounded-lg py-2 ${
                  tab === 'forgot' ? 'bg-[#ff6b00] text-white' : 'text-slate-300'
                }`}
              >
                Forgot Password
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
                {infoMsg}
              </div>
            )}

            {/* Account Type Selector */}
            {(tab === 'register' || emailPermStep) && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Choose Your Account Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'seller', label: 'Business / Seller', icon: Store },
                    { id: 'affiliate', label: 'Affiliate Marketer', icon: Users },
                    { id: 'both', label: 'Seller + Affiliate', icon: ShieldCheck },
                    { id: 'buyer', label: 'Shopper Only', icon: User },
                    { id: 'delivery_agent', label: 'Kogi Dispatch Rider', icon: Truck },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = role === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRole(opt.id as AccountRole)}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-semibold text-left ${
                          active
                            ? 'border-[#ff6b00] bg-[#ff6b00]/20 text-white'
                            : 'border-white/15 bg-[#0a1d4e]/60 text-slate-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[#ff6b00]" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* REGISTER TAB */}
            {tab === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                  />
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone Number"
                      className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                    />
                  </div>
                </div>

                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                />

                {(role === 'seller' || role === 'both') && (
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Business / Store Name (e.g. Lokoja Gadgets)"
                    className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Password (8+ Strong)"
                      className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                    />
                  </div>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm Password"
                    className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  {[
                    { ok: pwRules.minLength, label: '8+ chars' },
                    { ok: pwRules.hasUpper, label: 'Uppercase' },
                    { ok: pwRules.hasLower, label: 'Lowercase' },
                    { ok: pwRules.hasDigit, label: 'Digit' },
                    { ok: pwRules.hasSpecial, label: 'Special (!@#)' },
                  ].map((r) => (
                    <span
                      key={r.label}
                      className={`inline-flex items-center gap-1 ${
                        r.ok ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{r.label}</span>
                    </span>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#ff6b00] py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(255,107,0,0.35)]"
                >
                  {loading ? 'Creating Account...' : 'Create Account & Enter Mega Store'}
                </button>
              </form>
            )}

            {/* LOGIN TAB */}
            {tab === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#ff6b00] py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(255,107,0,0.35)]"
                >
                  {loading ? 'Signing In...' : 'Sign In (Stay Logged In 15 Days)'}
                </button>
                <div className="text-[11px] text-slate-300 space-y-0.5">
                  <div>
                    Demo Seller/Affiliate:{' '}
                    <span className="font-mono-num text-[#ff9d52]">kemi@digitalhub.ng</span> /{' '}
                    <span className="font-mono-num text-[#ff9d52]">MegaStore@2026</span>
                  </div>
                  <div>
                    Kogi Dispatch Rider:{' '}
                    <span className="font-mono-num text-[#ff9d52]">dispatch@megastore.com</span> /{' '}
                    <span className="font-mono-num text-[#ff9d52]">Rider@2026</span>
                  </div>
                </div>
              </form>
            )}

            {/* FORGOT PASSWORD TAB */}
            {tab === 'forgot' && (
              <div className="space-y-3.5">
                {!resetRequested ? (
                  <form onSubmit={handleRequestReset} className="space-y-3">
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="Enter your account email"
                      className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#ff6b00] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-xl bg-[#ff6b00] py-3 text-sm font-bold text-white"
                    >
                      {loading ? 'Sending...' : 'Send Reset Link & Code to Email'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmReset} className="space-y-3">
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={enteredCode}
                        onChange={(e) => setEnteredCode(e.target.value)}
                        placeholder="Enter 6-digit code from your email"
                        className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 py-2.5 pl-10 pr-3.5 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                      />
                    </div>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password (8+ chars, Upper, Lower, Digit, Special)"
                      className="w-full rounded-xl border border-white/15 bg-[#0a1d4e]/60 px-3.5 py-2.5 text-sm text-white focus:border-[#ff6b00] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-xl bg-[#ff6b00] py-3 text-sm font-bold text-white"
                    >
                      {loading ? 'Saving...' : 'Verify Code & Save New Password'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* VERIFY 6-DIGIT EMAIL OTP TAB */}
            {tab === 'verify' && (
              <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-white">
                    Verify Your Email Address
                  </h3>
                  <p className="text-xs text-slate-300">
                    Enter the 6-digit verification code sent to{' '}
                    <strong className="text-[#ff9d52]">{otpEmail}</strong> (expires in 15 minutes).
                  </p>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-white/20 bg-[#0a1d4e]/75 py-3 text-center font-mono-num text-2xl font-extrabold tracking-[0.4em] text-white focus:border-[#ff6b00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full rounded-xl bg-[#ff6b00] py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(255,107,0,0.35)] disabled:opacity-60"
                >
                  {loading ? 'Verifying...' : 'Confirm 6-Digit Verification Code'}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={resendCooldown > 0}
                    onClick={handleResendOtp}
                    className="font-bold text-[#ff9d52] disabled:text-slate-400"
                  >
                    {resendCooldown > 0
                      ? `Resend code in ${resendCooldown}s`
                      : 'Resend 6-Digit Code'}
                  </button>
                  {pendingUser && (
                    <button
                      type="button"
                      onClick={() =>
                        onAuthenticated(
                          pendingUser,
                          `Signed in as ${pendingUser.fullName}. Verify your email anytime in Account Settings.`
                        )
                      }
                      className="text-slate-300 hover:text-white"
                    >
                      Verify later in Settings →
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-[1280px] px-4 py-4 sm:px-8 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
        <span>© 2026 Mega Store · Shop Smart. Live Better.</span>
        <div className="flex flex-wrap items-center gap-3">
          {activePolicy && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="w-3 h-3" /> Customer Policy Accepted
            </span>
          )}
          <span>Kogi State Pay-on-Delivery &amp; Multi-Vendor Digital Marketplace</span>
        </div>
      </footer>
    </div>
  );
};

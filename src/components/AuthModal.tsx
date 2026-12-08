import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Store,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setClientUserToken } from '../lib/api';
import { AccountRole, UserAccount } from '../types/store';
import { validateStrongPassword } from './WelcomeAuthLanding';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register' | 'forgot';
  onClose: () => void;
  onAuthenticated: (account: UserAccount, toastMessage: string) => void;
}

interface AuthResponse {
  user: UserAccount;
  token: string;
  verificationRequired?: boolean;
  emailDispatch?: { status: string; error?: string };
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'verify'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AccountRole>('both');
  const [businessName, setBusinessName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [pendingUser, setPendingUser] = useState<UserAccount | null>(null);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [resetEmail, setResetEmail] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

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

  if (!open) return null;

  const switchMode = (next: 'login' | 'register' | 'forgot') => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      setClientUserToken(res.token, res.user);
      onAuthenticated(res.user, `Signed in as ${res.user.fullName}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
          role,
          businessName: businessName.trim(),
          password: regPassword,
          confirmPassword,
        }),
      });
      setClientUserToken(res.token, res.user);
      if (res.verificationRequired && !res.user.emailVerified) {
        setPendingUser(res.user);
        setOtpEmail(res.user.email);
        setOtpCode('');
        setResendCooldown(60);
        setMode('verify');
        setSuccessMsg(
          res.emailDispatch?.status === 'sent'
            ? `A 6-digit verification code was sent to ${res.user.email}.`
            : `Account created for ${res.user.email}. Enter the 6-digit verification code or resend once SMTP/Resend is configured.`
        );
      } else {
        onAuthenticated(res.user, `Account created! Welcome to Mega Store, ${res.user.fullName}`);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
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
      onClose();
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
      setSuccessMsg(
        res.emailDispatch?.status === 'sent'
          ? `Fresh 6-digit code sent to ${otpEmail}.`
          : `New verification code generated for ${otpEmail}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please wait before resending.');
    }
  };

  const handleRequestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        sent: boolean;
        message: string;
        emailDispatch?: { status: string };
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      setResetRequested(true);
      if (res.emailDispatch?.status === 'not_configured') {
        setError('Email delivery service not configured: set SMTP credentials or RESEND_API_KEY.');
      } else {
        setSuccessMsg(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!resetPwValid) {
      setError(
        'New password must be 8+ characters with uppercase, lowercase, digit, and special character.'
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
      setSuccessMsg('Password updated! Sign in with your new password.');
      setResetRequested(false);
      setEnteredCode('');
      setNewPassword('');
      setMode('login');
      setLoginEmail(resetEmail.trim().toLowerCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 text-[#172033] shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#102B50]">
              {mode === 'login'
                ? 'Sign In to Mega Store'
                : mode === 'register'
                  ? 'Create Mega Store Account'
                  : mode === 'verify'
                    ? 'Verify Your Email Address'
                    : 'Reset Your Password'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Sessions stay active for 30 days on your device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F6F9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode !== 'verify' && (
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F4F6F9] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 ${
                mode === 'login' ? 'bg-[#102B50] text-white' : 'text-[#64748B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 ${
                mode === 'register' ? 'bg-[#102B50] text-white' : 'text-[#64748B]'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className={`rounded-lg py-2 ${
                mode === 'forgot' ? 'bg-[#102B50] text-white' : 'text-[#64748B]'
              }`}
            >
              Forgot Password
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-[#DC3545]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-[#16A36A]">
            {successMsg}
          </div>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <p className="text-xs text-[#64748B]">
              Enter the 6-digit verification code sent to{' '}
              <strong className="text-[#102B50]">{otpEmail}</strong> (expires in 15 minutes).
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-3 text-center font-mono-num text-2xl font-extrabold tracking-[0.4em] text-[#102B50] focus:border-[#F58220] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white disabled:opacity-60"
            >
              {loading ? 'Verifying Code...' : 'Verify 6-Digit Code'}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={handleResendOtp}
                className="font-bold text-[#102B50] disabled:text-[#64748B]"
              >
                {resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : 'Resend 6-Digit Code'}
              </button>
              {pendingUser && (
                <button
                  type="button"
                  onClick={() => {
                    onAuthenticated(
                      pendingUser,
                      `Signed in as ${pendingUser.fullName}. Verify your email in Settings anytime.`
                    );
                    onClose();
                  }}
                  className="text-[#64748B] hover:text-[#102B50]"
                >
                  Verify later in Account Settings
                </button>
              )}
            </div>
          </form>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2.5 pl-10 pr-3.5 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#64748B]">Password</label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-semibold text-[#F58220]"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2.5 pl-10 pr-3.5 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white shadow-xs"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">Phone Number</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2 pl-9 pr-3 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#64748B]">Email Address</label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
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
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold text-left ${
                      active
                        ? 'border-[#F58220] bg-[#F58220]/10 text-[#102B50]'
                        : 'border-[#E2E8F0] bg-[#F4F6F9] text-[#64748B]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#F58220]" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {(role === 'seller' || role === 'both') && (
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Store / Business Name"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
              />
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Password (8+ strong)"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { ok: pwRules.minLength, label: '8+ chars' },
                { ok: pwRules.hasUpper, label: 'Uppercase' },
                { ok: pwRules.hasLower, label: 'Lowercase' },
                { ok: pwRules.hasDigit, label: 'Digit' },
                { ok: pwRules.hasSpecial, label: 'Special' },
              ].map((r) => (
                <span
                  key={r.label}
                  className={`inline-flex items-center gap-1 ${
                    r.ok ? 'text-[#16A36A] font-semibold' : 'text-[#64748B]'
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
              className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white shadow-xs"
            >
              {loading ? 'Creating...' : 'Create Account & Send 6-Digit Code'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="space-y-4">
            {!resetRequested ? (
              <form onSubmit={handleRequestResetCode} className="space-y-4">
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white"
                >
                  {loading ? 'Sending...' : 'Send Reset Link & Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3.5">
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    required
                    value={enteredCode}
                    onChange={(e) => setEnteredCode(e.target.value)}
                    placeholder="Enter 6-digit email code"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] py-2.5 pl-10 pr-3.5 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                  />
                </div>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New strong password (8+ chars)"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F9] px-3.5 py-2.5 text-sm text-[#172033] focus:border-[#F58220] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#F58220] py-3 text-sm font-bold text-white"
                >
                  {loading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

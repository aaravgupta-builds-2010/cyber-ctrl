import React, { useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { BrandLogo, HackerSilhouetteWatermark } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../i18n';

type AuthMode = 'signin' | 'signup';

export const AuthPage: React.FC = () => {
  const { settings, updateSettings } = useApp();
  const { signIn, signUp, isConfigured } = useAuth();
  const { t } = useTranslation();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isConfigured) {
      setErrorMsg(t.auth.configMissingBody);
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setErrorMsg(t.auth.nameRequired);
        return;
      }
      if (password.length < 6) {
        setErrorMsg(t.auth.passwordTooShort);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(t.auth.passwordMismatch);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else {
        const res = await signUp(fullName, email, password);
        if (res.needsEmailVerification) {
          setInfoMsg(
            res.alreadyRegisteredHint
              ? t.auth.alreadyRegisteredNotice
              : t.auth.emailVerifyNotice,
          );
          setMode('signin');
          setPassword('');
          setConfirmPassword('');
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Authentication failed. Please check your credentials and try again.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen cyber-grid-bg text-slate-100 flex flex-col">
      <div className="siren-backdrop" aria-hidden="true">
        <div className="siren-horizon-wash" />
        <div className="siren-lobe-red" />
        <div className="siren-lobe-blue" />
      </div>

      {/* Top Accessibility & Language Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-400 font-medium hidden sm:block">
          {t.brand.creator}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() =>
              updateSettings({
                language: settings.language === 'en' ? 'hi' : 'en',
                voiceLanguage: settings.language === 'en' ? 'hi-IN' : 'en-IN',
              })
            }
            className="btn-cyber btn-cyber-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-cyan-200"
          >
            <Globe className="w-4 h-4 text-cyan-300" />
            <span>{settings.language === 'en' ? 'हिंदी' : 'English'}</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ seniorMode: !settings.seniorMode })}
            aria-pressed={settings.seniorMode}
            className={`btn-cyber inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold ${
              settings.seniorMode
                ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100'
                : 'btn-cyber-secondary'
            }`}
          >
            <Accessibility className="w-4 h-4 text-sky-300" />
            <span>{settings.seniorMode ? t.common.seniorOnShort : t.common.seniorShort}</span>
          </button>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-lg space-y-5">
          {/* Brand Header Card */}
          <div className="relative overflow-hidden cyber-glass rounded-3xl p-6 sm:p-8 space-y-6">
            <HackerSilhouetteWatermark className="absolute -right-8 -top-6 w-44 h-44 text-cyan-300 opacity-35" />

            <div className="relative z-10">
              <BrandLogo />
            </div>

            {!isConfigured && (
              <div className="rounded-2xl bg-amber-950/50 border border-amber-400/50 p-4 text-amber-100 text-sm space-y-1">
                <p className="font-bold">{t.auth.configMissingTitle}</p>
                <p>{t.auth.configMissingBody}</p>
              </div>
            )}

            {/* Mode Switcher */}
            <div className="relative z-10 grid grid-cols-2 gap-2 p-1.5 rounded-2xl cyber-subpanel">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`btn-cyber flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-sm sm:text-base ${
                  mode === 'signin'
                    ? 'btn-cyber-primary'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>{t.auth.signInTab}</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`btn-cyber flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-sm sm:text-base ${
                  mode === 'signup'
                    ? 'btn-cyber-primary'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>{t.auth.signUpTab}</span>
              </button>
            </div>

            <div className="relative z-10 space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {mode === 'signin' ? t.auth.signInTitle : t.auth.signUpTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {mode === 'signin' ? t.auth.signInSub : t.auth.signUpSub}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="relative z-10 rounded-2xl bg-red-950/60 border border-red-400/60 p-3.5 flex items-start gap-2.5 text-red-100 text-sm font-semibold"
              >
                <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="relative z-10 rounded-2xl bg-emerald-950/60 border border-emerald-400/60 p-3.5 flex items-start gap-2.5 text-emerald-100 text-sm font-semibold"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="relative z-10 space-y-4">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-sm font-semibold text-slate-300 mb-1.5"
                  >
                    {t.auth.fullNameLabel}
                  </label>
                  <div className="relative">
                    <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.auth.fullNamePlaceholder}
                      className="cyber-input w-full rounded-xl pl-11 pr-4 py-3"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-semibold text-slate-300 mb-1.5"
                >
                  {t.auth.emailLabel}
                </label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className="cyber-input w-full rounded-xl pl-11 pr-4 py-3"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-semibold text-slate-300 mb-1.5"
                >
                  {t.auth.passwordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    className="cyber-input w-full rounded-xl pl-11 pr-12 py-3"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-cyan-300 min-h-[38px]!"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-sm font-semibold text-slate-300 mb-1.5"
                  >
                    {t.auth.confirmPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t.auth.confirmPasswordPlaceholder}
                      className="cyber-input w-full rounded-xl pl-11 pr-4 py-3"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !isConfigured}
                className="btn-cyber btn-cyber-primary w-full flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl font-black text-base sm:text-lg"
              >
                {mode === 'signin' ? (
                  <>
                    <LogIn className="w-5 h-5" />
                    <span>{submitting ? t.auth.signingIn : t.auth.signInBtn}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-5 h-5" />
                    <span>{submitting ? t.auth.signingUp : t.auth.signUpBtn}</span>
                  </>
                )}
              </button>
            </form>

            <div className="relative z-10 text-center">
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="text-sm font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-4 min-h-[40px]!"
              >
                {mode === 'signin' ? t.auth.switchToSignUp : t.auth.switchToSignIn}
              </button>
            </div>

            <div className="relative z-10 cyber-subpanel rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>{t.auth.securityNote}</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

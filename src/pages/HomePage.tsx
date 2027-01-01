import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  MessageSquareWarning,
  PhoneCall,
  QrCode,
  KeyRound,
  ShieldCheck,
  BookOpen,
  ArrowRight,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';
import type { CombinedAssessment } from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../i18n';
import { evaluateDeterministicRisk, maskSensitiveInfo } from '../utils/riskEngine';
import { readTransientDraft, writeTransientDraft } from '../utils/storage';
import { HackerSilhouetteWatermark } from '../components/BrandLogo';
import { RiskResultCard } from '../components/RiskResultCard';
import { AWARENESS_CARDS } from '../data/awarenessCards';

interface HomeSessionDraft {
  clipboardResult?: CombinedAssessment | null;
  showPasteFallback?: boolean;
  fallbackText?: string;
}

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const {
    setActiveTab,
    setCheckSubTab,
    setMoreSubView,
    stats,
    drillProgress,
    recordRiskCheck,
    safeWord,
  } = useApp();
  const { t, language } = useTranslation();

  const homeDraftKey = `cyber_ctrl_home_draft_${user?.id || 'active'}`;
  const initialDraftRef = useRef<HomeSessionDraft | null>(null);
  if (initialDraftRef.current === null) {
    initialDraftRef.current = readTransientDraft<HomeSessionDraft>(homeDraftKey, {});
  }

  const [clipboardResult, setClipboardResult] = useState<CombinedAssessment | null>(
    () => initialDraftRef.current?.clipboardResult ?? null,
  );
  const [showPasteFallback, setShowPasteFallback] = useState(
    () => initialDraftRef.current?.showPasteFallback ?? false,
  );
  const [fallbackText, setFallbackText] = useState(
    () => initialDraftRef.current?.fallbackText ?? '',
  );
  const [clipboardNote, setClipboardNote] = useState<string | null>(null);

  useEffect(() => {
    writeTransientDraft<HomeSessionDraft>(homeDraftKey, {
      clipboardResult,
      showPasteFallback,
      fallbackText,
    });
  }, [homeDraftKey, clipboardResult, showPasteFallback, fallbackText]);

  const runClipboardCheck = (text: string) => {
    const emptyQuestions = {
      unexpectedContact: false,
      urgencyOrFear: false,
      askedForSecrecy: false,
      claimedAuthority: false,
      askedMoneyOrSensitive: false,
    };
    const det = evaluateDeterministicRisk(text, emptyQuestions, language);
    recordRiskCheck(det.riskLevel);
    const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];
    setClipboardResult({
      finalRiskLevel: det.riskLevel,
      deterministic: det,
      geminiStatus: 'not_requested',
      maskedPreview: maskSensitiveInfo(text, extraSecrets),
      timestamp: new Date().toISOString(),
    });
  };

  const handleCheckWhatICopied = async () => {
    setClipboardNote(null);
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      setShowPasteFallback(true);
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setClipboardNote(t.home.clipboardEmptyError);
        setShowPasteFallback(true);
        return;
      }
      setShowPasteFallback(false);
      runClipboardCheck(text);
    } catch {
      // Browser denied clipboard read permission -> show instant paste fallback
      setShowPasteFallback(true);
    }
  };

  return (
    <div className="space-y-7">
      {/* Hero Banner with original faint silhouette */}
      <section className="relative overflow-hidden rounded-3xl cyber-glass p-6 sm:p-8 lg:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-64 h-64 rounded-full bg-cyan-400/10 blur-3xl"
        />
        <HackerSilhouetteWatermark className="absolute -right-6 -bottom-8 w-52 h-52 sm:w-60 sm:h-60 text-cyan-300 opacity-45" />
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-bold uppercase tracking-wider shadow-[0_0_16px_-6px_rgba(34,211,238,0.5)]">
            <ShieldCheck className="w-4 h-4 text-cyan-300" />
            <span>{t.brand.tagline}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-black tracking-tight text-white leading-[1.15]">
            {t.home.heroTitle}
          </h1>
          <p className="text-slate-200/95 text-base sm:text-lg leading-relaxed max-w-xl">
            {t.home.heroSub}
          </p>

          {/* Feature 10: Explicit Clipboard Checker */}
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={handleCheckWhatICopied}
              className="btn-cyber btn-cyber-primary inline-flex items-center justify-center gap-3 px-6 py-4 rounded-2xl font-black text-base sm:text-lg"
            >
              <ClipboardCheck className="w-6 h-6 shrink-0" />
              <span>{t.home.checkCopiedBtn}</span>
            </button>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {t.home.checkCopiedHint}
            </p>
          </div>
        </div>
      </section>

      {/* Clipboard Fallback Paste Box */}
      {showPasteFallback && (
        <section className="rounded-3xl cyber-glass border-amber-400/45 p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2.5 text-amber-300 font-bold">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <h3>{t.home.clipboardFallbackTitle}</h3>
          </div>
          {clipboardNote && <p className="text-sm text-slate-300">{clipboardNote}</p>}
          <textarea
            rows={3}
            value={fallbackText}
            onChange={(e) => setFallbackText(e.target.value)}
            placeholder={t.home.clipboardPlaceholder}
            className="cyber-input w-full rounded-2xl p-3.5"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                if (fallbackText.trim()) runClipboardCheck(fallbackText);
              }}
              className="btn-cyber btn-cyber-primary px-5 py-3 rounded-xl font-extrabold"
            >
              {t.home.clipboardRunCheck}
            </button>
            <button
              type="button"
              onClick={() => setShowPasteFallback(false)}
              className="btn-cyber btn-cyber-secondary px-4 py-3 rounded-xl font-semibold"
            >
              {t.common.close}
            </button>
          </div>
        </section>
      )}

      {/* Instant Clipboard Check Output */}
      {clipboardResult && (
        <section aria-label="Clipboard check result" className="space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setClipboardResult(null)}
              className="btn-cyber btn-cyber-secondary text-sm px-3.5 py-1.5 rounded-xl min-h-[38px]!"
            >
              {t.common.clear}
            </button>
          </div>
          <RiskResultCard assessment={clipboardResult} />
        </section>
      )}

      {/* Quick Safety Tools */}
      <section className="space-y-3.5">
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
          {t.home.quickActionsTitle}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('check');
              setCheckSubTab('message');
            }}
            className="group cyber-glass cyber-glass-interactive rounded-2xl p-5 text-left flex items-start gap-4"
          >
            <div className="p-3 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/35 shrink-0">
              <MessageSquareWarning className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-white group-hover:text-cyan-200 transition-colors">
                  {t.home.qaMessage}
                </h3>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-300 transition-colors shrink-0" />
              </div>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">{t.home.qaMessageDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('live-guard')}
            className="group cyber-glass cyber-glass-interactive rounded-2xl p-5 text-left border-red-400/35 hover:border-red-400/65 flex items-start gap-4"
          >
            <div className="p-3 rounded-xl bg-red-500/15 text-red-300 border border-red-400/40 shrink-0">
              <PhoneCall className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-white group-hover:text-red-200 transition-colors">
                  {t.home.qaLiveGuard}
                </h3>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-red-300 transition-colors shrink-0" />
              </div>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">{t.home.qaLiveGuardDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('check');
              setCheckSubTab('screenshot-qr');
            }}
            className="group cyber-glass cyber-glass-interactive rounded-2xl p-5 text-left flex items-start gap-4"
          >
            <div className="p-3 rounded-xl bg-blue-500/15 text-sky-300 border border-sky-400/35 shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-white group-hover:text-sky-200 transition-colors">
                  {t.home.qaQrLink}
                </h3>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-300 transition-colors shrink-0" />
              </div>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">{t.home.qaQrLinkDesc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('family')}
            className="group cyber-glass cyber-glass-interactive rounded-2xl p-5 text-left flex items-start gap-4"
          >
            <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-white group-hover:text-emerald-200 transition-colors">
                  {t.home.qaSafeWord}
                </h3>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-300 transition-colors shrink-0" />
              </div>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">{t.home.qaSafeWordDesc}</p>
            </div>
          </button>
        </div>
      </section>

      {/* Genuine Protection Dashboard */}
      <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">
            {t.home.dashboardTitle}
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">{t.home.dashboardSub}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="cyber-subpanel rounded-2xl p-4 border-t-2 border-t-cyan-400/70">
            <p className="text-2xl sm:text-3xl font-black text-cyan-300 tabular-nums">
              {stats.totalChecks}
            </p>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">{t.home.statChecks}</p>
          </div>
          <div className="cyber-subpanel rounded-2xl p-4 border-red-500/25 border-t-2 border-t-red-400/80">
            <p className="text-2xl sm:text-3xl font-black text-red-400 tabular-nums">
              {stats.highRiskCount}
            </p>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">{t.home.statHighRisk}</p>
          </div>
          <div className="cyber-subpanel rounded-2xl p-4 border-amber-500/25 border-t-2 border-t-amber-400/80">
            <p className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums">
              {stats.beCarefulCount}
            </p>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">{t.home.statCareful}</p>
          </div>
          <div className="cyber-subpanel rounded-2xl p-4 border-emerald-500/25 border-t-2 border-t-emerald-400/80">
            <p className="text-2xl sm:text-3xl font-black text-emerald-300 tabular-nums">
              {drillProgress.completedIds.length}/8
            </p>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">{t.home.statDrills}</p>
          </div>
        </div>
      </section>

      {/* Offline Scam Awareness Preview */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-cyan-400" />
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {t.home.awarenessPreviewTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('more');
              setMoreSubView('awareness');
            }}
            className="btn-cyber btn-cyber-secondary inline-flex items-center gap-1.5 text-sm font-bold text-cyan-200 px-3.5 py-2 rounded-xl min-h-[40px]!"
          >
            <span>{t.home.viewAllAwareness}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AWARENESS_CARDS.slice(0, 2).map((card) => (
            <div key={card.id} className="cyber-glass rounded-2xl p-5 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-200 border border-cyan-400/35">
                  {language === 'hi' ? card.tagHi : card.tagEn}
                </span>
                <h3 className="font-bold text-lg text-white leading-snug">
                  {language === 'hi' ? card.titleHi : card.titleEn}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {language === 'hi' ? card.summaryHi : card.summaryEn}
                </p>
              </div>
              <p className="text-sm font-semibold text-amber-200 bg-amber-950/30 border border-amber-400/25 rounded-xl px-3 py-2 mt-2">
                {language === 'hi' ? card.ruleHi : card.ruleEn}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

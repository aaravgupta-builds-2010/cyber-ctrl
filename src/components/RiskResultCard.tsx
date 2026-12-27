import React, { useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  Info,
  Volume2,
  Square,
  MessageCircle,
  AlertOctagon,
  Sparkles,
  Lock,
} from 'lucide-react';
import type { CombinedAssessment, RiskLevel } from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n';
import { speakText, stopSpeaking } from '../utils/speech';
import { buildWhatsAppAlertUrl } from '../utils/whatsapp';

const RISK_STYLES: Record<
  RiskLevel,
  { border: string; bg: string; badge: string; iconWrap: string; icon: React.ReactNode }
> = {
  high_risk: {
    border: 'border-red-500/75 shadow-[0_16px_42px_-18px_rgba(239,68,68,0.45)]',
    bg: 'bg-gradient-to-br from-red-950/55 via-[#130b1e]/90 to-[#080d1e]/95',
    badge: 'bg-gradient-to-r from-red-600 to-rose-600 text-white border border-red-300/40',
    iconWrap: 'bg-red-500/20 border-red-400/50',
    icon: <ShieldAlert className="w-7 h-7 text-red-300" />,
  },
  be_careful: {
    border: 'border-amber-400/70 shadow-[0_16px_42px_-18px_rgba(245,158,11,0.35)]',
    bg: 'bg-gradient-to-br from-amber-950/45 via-[#121629]/90 to-[#080d1e]/95',
    badge: 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border border-amber-200/50',
    iconWrap: 'bg-amber-500/20 border-amber-400/50',
    icon: <AlertTriangle className="w-7 h-7 text-amber-300" />,
  },
  no_known_warning_signs: {
    border: 'border-sky-400/45 shadow-[0_16px_42px_-18px_rgba(34,211,238,0.22)]',
    bg: 'bg-gradient-to-br from-[#0e1b38]/88 to-[#070d1e]/94',
    badge: 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/45',
    iconWrap: 'bg-cyan-500/15 border-cyan-400/40',
    icon: <Info className="w-7 h-7 text-cyan-300" />,
  },
};

export const RiskResultCard: React.FC<{ assessment: CombinedAssessment }> = ({ assessment }) => {
  const { t, language } = useTranslation();
  const { settings, contacts, safeWord, openPanic, setActiveTab } = useApp();
  const [speaking, setSpeaking] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const style = RISK_STYLES[assessment.finalRiskLevel];
  const riskLabel = t.risk[assessment.finalRiskLevel];

  const mergedReasons =
    assessment.gemini && assessment.gemini.reasons.length > 0
      ? Array.from(new Set([...assessment.deterministic.reasons, ...assessment.gemini.reasons])).slice(0, 3)
      : assessment.deterministic.reasons.slice(0, 3);

  const mergedNextSteps =
    assessment.gemini && assessment.gemini.next_steps.length > 0
      ? Array.from(new Set([...assessment.deterministic.nextSteps, ...assessment.gemini.next_steps])).slice(0, 4)
      : assessment.deterministic.nextSteps;

  const handleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const textToRead = `${riskLabel}. ${mergedReasons.join(' ')} ${mergedNextSteps.join(' ')}`;
    const res = speakText(textToRead, settings.voiceLanguage);
    if (!res.ok) {
      setTtsError(res.error ?? 'Speech unavailable');
      setSpeaking(false);
    } else {
      setTtsError(null);
      setSpeaking(true);
    }
  };

  const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];
  const firstContact = contacts[0];

  return (
    <div
      className={`rounded-3xl border-2 backdrop-blur-md p-5 sm:p-6 space-y-5 ${style.border} ${style.bg}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className={`p-2.5 rounded-2xl border ${style.iconWrap}`}>{style.icon}</div>
          <div>
            <span
              className={`inline-block px-3.5 py-1 rounded-full text-xs sm:text-sm font-black uppercase tracking-wider ${style.badge}`}
            >
              {riskLabel}
            </span>
            <p className="text-xs text-slate-400 mt-1.5 font-medium tabular-nums">
              {new Date(assessment.timestamp).toLocaleTimeString()}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSpeak}
          className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-cyan-100 font-semibold text-sm"
        >
          {speaking ? <Square className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
          <span>{speaking ? t.voice.stopReading : t.voice.readAloud}</span>
        </button>
      </div>

      {ttsError && (
        <p className="text-sm text-amber-200 bg-amber-950/45 border border-amber-400/40 rounded-xl p-3">
          {ttsError}
        </p>
      )}

      {/* Detected Patterns */}
      {assessment.deterministic.patterns.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300/90">
            {t.risk.detectedPatterns}
          </h4>
          <div className="flex flex-wrap gap-2">
            {assessment.deterministic.patterns.map((pat) => (
              <span
                key={pat}
                className="px-3 py-1 rounded-lg bg-[#050b1a]/85 border border-sky-400/25 text-sm font-semibold text-cyan-200"
              >
                {pat}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Up to 3 Reasons */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300/90">
          {t.risk.topReasons}
        </h4>
        <ul className="space-y-2 list-disc pl-5 text-slate-100 leading-relaxed">
          {mergedReasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      </div>

      {/* Actionable Next Steps */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300/90">
          {t.risk.nextSteps}
        </h4>
        <ul className="space-y-2 text-slate-100">
          {mergedNextSteps.map((step, idx) => (
            <li key={idx} className="cyber-subpanel rounded-xl px-4 py-3 leading-relaxed">
              {step}
            </li>
          ))}
        </ul>
      </div>

      {/* Optional Gemini Second Opinion block */}
      {assessment.geminiStatus === 'success' && assessment.gemini && (
        <div className="cyber-subpanel rounded-2xl border-cyan-400/35 p-4 space-y-2">
          <div className="flex items-center gap-2 text-cyan-300 font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>
              {t.risk.aiSecondOpinion}: {assessment.gemini.pattern}
            </span>
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{t.risk.maskedSentInfo}</span>
          </p>
          {assessment.deterministic.riskLevel !== assessment.gemini.risk_level && (
            <p className="text-xs text-amber-300 font-medium">{t.risk.aiCannotDowngrade}</p>
          )}
        </div>
      )}

      {(assessment.geminiStatus === 'error' || assessment.geminiStatus === 'unavailable') && (
        <div
          role="status"
          className="rounded-xl bg-amber-950/45 border border-amber-400/50 p-3.5 text-sm text-amber-100 space-y-1"
        >
          <p className="font-bold text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t.risk.aiErrorTitle}</span>
          </p>
          <p className="text-amber-100/90">{assessment.geminiError || t.risk.aiUnavailableNote}</p>
        </div>
      )}

      {/* Never declare safe disclaimer */}
      <div className="cyber-subpanel rounded-xl p-3.5 text-sm text-slate-300 leading-relaxed">
        {t.risk.neverSafeNotice}
      </div>

      {/* Quick Action Buttons on Warning */}
      <div className="flex flex-wrap gap-3 pt-1">
        {firstContact ? (
          <a
            href={buildWhatsAppAlertUrl(
              firstContact.phone,
              assessment.maskedPreview || assessment.deterministic.patterns.join(', '),
              language,
              extraSecrets,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-touch btn-cyber btn-cyber-emerald inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold"
          >
            <MessageCircle className="w-5 h-5" />
            <span>
              {t.family.sendWhatsApp} ({firstContact.name})
            </span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('family')}
            className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-cyan-200 font-bold"
          >
            <MessageCircle className="w-5 h-5" />
            <span>{t.nav.family}</span>
          </button>
        )}

        {assessment.finalRiskLevel === 'high_risk' && (
          <button
            type="button"
            onClick={() => openPanic(false)}
            className="btn-panic inline-flex items-center gap-2 px-5 py-3 rounded-xl font-black tracking-wide"
          >
            <AlertOctagon className="w-5 h-5" />
            <span>{t.panic.buttonLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};

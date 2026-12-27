import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  Mic,
  Square,
  AlertOctagon,
  Phone,
  MessageCircle,
  BookmarkPlus,
  CheckCircle2,
  Sparkles,
  Info,
} from 'lucide-react';
import type { CallGuardMatch, CombinedAssessment } from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n';
import { matchCallGuardTranscript } from '../utils/callGuardRules';
import { maskSensitiveInfo } from '../utils/riskEngine';
import { runCombinedTextAnalysis } from '../utils/aiAnalysisClient';
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionSupported,
  mapSpeechError,
  type SpeechRecognitionLike,
} from '../utils/speech';
import { buildTelUrl, buildWhatsAppAlertUrl } from '../utils/whatsapp';
import { ConsentModal } from '../components/ConsentModal';
import { RiskResultCard } from '../components/RiskResultCard';

const TYPED_CALL_CHECKLIST = [
  {
    id: 'tc_digital_arrest',
    en: 'Caller says "Digital Arrest" / CBI / Police / Customs / Arrest Warrant',
    hi: 'कॉलर कह रहा है "डिजिटल अरेस्ट" / CBI / पुलिस / कस्टम्स / वारंट',
    phrase: 'digital arrest cbi police arrest warrant',
  },
  {
    id: 'tc_secrecy',
    en: 'Caller says "Do not tell anyone" or "Stay on the call"',
    hi: 'कॉलर कह रहा है "किसी को मत बताना" या "कॉल मत काटना"',
    phrase: 'do not tell anyone stay on the call',
  },
  {
    id: 'tc_otp',
    en: 'Caller asks for OTP, UPI PIN, or Card CVV',
    hi: 'कॉलर OTP, UPI PIN या कार्ड CVV मांग रहा है',
    phrase: 'share your otp pin batao',
  },
  {
    id: 'tc_screen',
    en: 'Caller asks to install AnyDesk / TeamViewer / share screen',
    hi: 'कॉलर AnyDesk / TeamViewer या स्क्रीन शेयर करने को कह रहा है',
    phrase: 'install anydesk share your screen',
  },
  {
    id: 'tc_safe_account',
    en: 'Caller tells you to transfer money to a "Safe / RBI Account"',
    hi: 'कॉलर "सेफ / RBI अकाउंट" में पैसे ट्रांसफर करने को कह रहा है',
    phrase: 'transfer money to a safe account',
  },
];

export const LiveGuardPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    contacts,
    safeWord,
    appendCallTranscriptToComplaint,
    recordRiskCheck,
  } = useApp();
  const { t, language } = useTranslation();

  const [active, setActive] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [matches, setMatches] = useState<CallGuardMatch[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [aiConsentOpen, setAiConsentOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAssessment, setAiAssessment] = useState<CombinedAssessment | null>(null);

  const activeRef = useRef(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef('');
  const matchedRuleIdsRef = useRef<Set<string>>(new Set());
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  const speechSupported = isSpeechRecognitionSupported();
  const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];

  const evaluateTranscript = (fullText: string) => {
    const found = matchCallGuardTranscript(fullText, languageRef.current);
    const newlyAdded = found.filter((m) => !matchedRuleIdsRef.current.has(m.ruleId));
    if (newlyAdded.length === 0) return;

    for (const m of newlyAdded) {
      matchedRuleIdsRef.current.add(m.ruleId);
    }
    setMatches((prev) => [...prev, ...newlyAdded]);
    recordRiskCheck('high_risk');
    if (!settings.effectsOff && 'vibrate' in navigator) {
      try {
        navigator.vibrate([250, 120, 250]);
      } catch {
        // Ignore vibration errors
      }
    }
  };

  const stopCallGuard = (wipeTranscript = true) => {
    activeRef.current = false;
    setActive(false);
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    setInterimText('');
    if (wipeTranscript) {
      transcriptRef.current = '';
      matchedRuleIdsRef.current.clear();
      setTranscript('');
      setMatches([]);
      setAiAssessment(null);
      setSavedNotice(false);
    }
  };

  useEffect(() => {
    return () => {
      activeRef.current = false;
      recRef.current?.abort();
    };
  }, []);

  const startCallGuard = async () => {
    setStatusError(null);
    setSavedNotice(false);
    setAiAssessment(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusError(
        language === 'hi'
          ? 'माइक्रोफ़ोन एक्सेस उपलब्ध नहीं है। नीचे दी गई चेकलिस्ट का उपयोग करें।'
          : 'Microphone access is unavailable in this browser. Use the typed checklist below.',
      );
      return;
    }

    // Request microphone permission each time explicitly; never store audio!
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Release raw media stream immediately; SpeechRecognition handles live mic input without recording
      stream.getTracks().forEach((tr) => tr.stop());
    } catch {
      setStatusError(mapSpeechError('not-allowed', language));
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatusError(t.voice.unsupported);
      return;
    }

    const launchRecognition = () => {
      if (!activeRef.current) return;
      const rec = new Ctor();
      rec.lang = settings.voiceLanguage;
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const seg = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += seg + ' ';
          } else {
            interim += seg;
          }
        }
        setInterimText(interim);
        if (finalChunk.trim()) {
          const combined = `${transcriptRef.current} ${finalChunk}`.trim();
          transcriptRef.current = combined;
          setTranscript(combined);
          evaluateTranscript(`${combined} ${interim}`.trim());
        } else if (interim.trim()) {
          evaluateTranscript(`${transcriptRef.current} ${interim}`.trim());
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setStatusError(mapSpeechError(ev.error, languageRef.current));
          stopCallGuard(false);
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setStatusError(mapSpeechError(ev.error, languageRef.current));
        }
      };

      rec.onend = () => {
        if (activeRef.current) {
          // Automatically restart speech recognition cleanly while Live Guard is active
          window.setTimeout(launchRecognition, 250);
        }
      };

      try {
        recRef.current = rec;
        rec.start();
      } catch {
        setStatusError(mapSpeechError(undefined, languageRef.current));
        stopCallGuard(false);
      }
    };

    activeRef.current = true;
    setActive(true);
    launchRecognition();
  };

  const handleSaveToComplaintKit = () => {
    const content = [transcript, interimText].filter(Boolean).join(' ').trim();
    if (!content) return;
    appendCallTranscriptToComplaint(content);
    setSavedNotice(true);
  };

  const runOptionalGeminiOnTranscript = async () => {
    setAiConsentOpen(false);
    const full = [transcript, interimText].filter(Boolean).join(' ').trim();
    if (!full) return;

    setAiLoading(true);
    try {
      const result = await runCombinedTextAnalysis({
        rawText: full,
        language,
        extraSecrets,
        unavailableNote: t.risk.aiUnavailableNote,
      });

      setAiAssessment(result);
      recordRiskCheck(result.finalRiskLevel);

      // AI can escalate call guard matches if none matched locally, never downgrade existing matches
      if (
        result.geminiStatus === 'success' &&
        result.gemini &&
        (result.gemini.risk_level === 'high_risk' || result.gemini.risk_level === 'be_careful') &&
        matches.length === 0
      ) {
        setMatches([
          {
            ruleId: 'gemini_escalated',
            category: result.gemini.pattern,
            matchedPhrase: result.gemini.reasons[0] || result.gemini.pattern,
            severity: result.gemini.risk_level,
            timestamp: result.timestamp,
          },
        ]);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const hasHighRiskMatch = matches.some((m) => m.severity === 'high_risk');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block px-3.5 py-1 rounded-full bg-red-500/20 border border-red-400/50 text-red-200 text-xs font-black tracking-wider uppercase mb-2.5 shadow-[0_0_16px_-6px_rgba(239,68,68,0.55)]">
            {t.liveGuard.badgePriority}
          </span>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
            {t.liveGuard.title}
          </h1>
        </div>

        <select
          aria-label={t.voice.voiceLangLabel}
          value={settings.voiceLanguage}
          onChange={(e) =>
            updateSettings({ voiceLanguage: e.target.value as 'en-IN' | 'hi-IN' })
          }
          className="cyber-input rounded-xl px-4 py-2.5 font-semibold"
        >
          <option value="en-IN">English / Hinglish (en-IN)</option>
          <option value="hi-IN">हिन्दी / Hinglish (hi-IN)</option>
        </select>
      </div>

      {/* Prominent STOP Warning Banner when Scam Phrase Matched */}
      {matches.length > 0 && (
        <div
          role="alert"
          className={`rounded-3xl bg-gradient-to-br from-[#230914] via-[#130a1e] to-[#0b1328] border-2 p-6 space-y-4 shadow-2xl ${
            settings.effectsOff ? 'border-red-500' : 'emergency-lighting'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-2xl bg-red-500/20 border border-red-400/55 text-red-300 shrink-0">
              <AlertOctagon className="w-9 h-9" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-red-300 tracking-tight">
                {t.liveGuard.stopWarningTitle}
              </h2>
              <p className="text-lg sm:text-xl font-bold text-white mt-1 leading-snug">
                {t.liveGuard.stopWarningBody}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {matches.map((m) => (
              <span
                key={m.ruleId}
                className={`px-3 py-1.5 rounded-xl text-sm font-bold border ${
                  m.severity === 'high_risk'
                    ? 'bg-red-600/30 border-red-400/70 text-red-100'
                    : 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                }`}
              >
                {m.category}: “{m.matchedPhrase}”
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={buildTelUrl('1930')}
              className="btn-touch btn-cyber btn-cyber-danger inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl font-black"
            >
              <Phone className="w-5 h-5" />
              <span>{t.common.call1930}</span>
            </a>

            {contacts.map((c) => (
              <a
                key={c.id}
                href={buildWhatsAppAlertUrl(
                  c.phone,
                  `Live Call Guard detected: ${matches.map((m) => m.category).join(', ')}`,
                  language,
                  extraSecrets,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-touch btn-cyber btn-cyber-emerald inline-flex items-center gap-2 px-4 py-3.5 rounded-2xl font-bold"
              >
                <MessageCircle className="w-5 h-5" />
                <span>
                  {t.panic.whatsappBtn}: {c.name}
                </span>
              </a>
            ))}
          </div>
          {!hasHighRiskMatch && (
            <p className="text-sm text-amber-200">{t.risk.neverSafeNotice}</p>
          )}
        </div>
      )}

      {/* Honest Browser Limitation & Privacy Notice */}
      <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shrink-0 mt-0.5">
            <Info className="w-5 h-5" />
          </div>
          <div className="space-y-2 text-sm sm:text-base leading-relaxed">
            <p className="font-bold text-cyan-200">{t.liveGuard.limitationTitle}</p>
            <p className="text-slate-200">{t.liveGuard.limitationBody}</p>
            <p className="text-slate-400 text-sm">{t.liveGuard.privacyNotice}</p>
          </div>
        </div>
      </div>

      {/* Main Speakerphone Controls */}
      <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`p-3.5 rounded-2xl border ${
                active
                  ? 'bg-red-500/20 border-red-400 text-red-300 shadow-[0_0_24px_-6px_rgba(239,68,68,0.6)]'
                  : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300'
              }`}
            >
              <PhoneCall className="w-7 h-7" />
            </div>
            <div>
              <p className="font-bold text-white text-lg">
                {active ? t.liveGuard.listeningStatus : t.liveGuard.idleStatus}
              </p>
              {!speechSupported && (
                <p className="text-sm text-amber-300 mt-0.5">{t.voice.unsupported}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {!active ? (
              <button
                type="button"
                onClick={startCallGuard}
                className="btn-cyber btn-cyber-primary inline-flex items-center gap-2.5 px-6 py-4 rounded-2xl font-black text-base sm:text-lg"
              >
                <Mic className="w-6 h-6" />
                <span>{t.liveGuard.startBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => stopCallGuard(true)}
                className="btn-cyber btn-cyber-danger inline-flex items-center gap-2.5 px-6 py-4 rounded-2xl font-black text-base sm:text-lg"
              >
                <Square className="w-5 h-5" />
                <span>{t.liveGuard.stopBtn}</span>
              </button>
            )}
          </div>
        </div>

        {statusError && (
          <div className="rounded-xl bg-amber-950/50 border border-amber-400/50 p-3.5 text-amber-200 text-sm">
            {statusError}
          </div>
        )}

        {/* Live Temporary Transcript */}
        {(active || transcript || interimText) && (
          <div className="space-y-3 pt-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300/90">
              {t.liveGuard.transcriptTitle}
            </h3>
            <div className="cyber-subpanel rounded-2xl p-4 min-h-24 text-slate-100 leading-relaxed">
              <span>{transcript}</span>
              {interimText && <span className="text-cyan-300/85"> {interimText}</span>}
              {!transcript && !interimText && (
                <span className="text-slate-500">{t.liveGuard.noMatchesYet}</span>
              )}
            </div>

            {matches.length === 0 && (
              <p className="text-sm text-amber-200">{t.liveGuard.noMatchesYet}</p>
            )}

            {(transcript || interimText) && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleSaveToComplaintKit}
                  className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-cyan-200 font-bold"
                >
                  {savedNotice ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <BookmarkPlus className="w-4 h-4 text-cyan-300" />
                  )}
                  <span>
                    {savedNotice ? t.liveGuard.savedToComplaint : t.liveGuard.saveToComplaint}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => setAiConsentOpen(true)}
                  className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold"
                >
                  <Sparkles className="w-4 h-4 text-cyan-300" />
                  <span>{aiLoading ? t.common.loading : t.liveGuard.optionalAiTranscript}</span>
                </button>
              </div>
            )}

            {aiAssessment && (
              <div className="pt-2">
                <RiskResultCard assessment={aiAssessment} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Typed On-Call Checklist Fallback */}
      <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3.5">
        <h2 className="text-xl font-extrabold text-white tracking-tight">
          {t.liveGuard.fallbackTitle}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">{t.liveGuard.fallbackSub}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {TYPED_CALL_CHECKLIST.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                const label = language === 'hi' ? item.hi : item.en;
                setTranscript((prev) => (prev ? `${prev}\n${label}` : label));
                evaluateTranscript(item.phrase);
              }}
              className="btn-cyber cyber-subpanel text-left p-4 rounded-2xl hover:border-red-400/65 hover:bg-red-950/20 text-slate-100 font-semibold leading-snug"
            >
              {language === 'hi' ? item.hi : item.en}
            </button>
          ))}
        </div>
      </section>

      <ConsentModal
        open={aiConsentOpen}
        previewText={maskSensitiveInfo(`${transcript} ${interimText}`, extraSecrets)}
        onCancel={() => setAiConsentOpen(false)}
        onConfirm={runOptionalGeminiOnTranscript}
      />
    </div>
  );
};

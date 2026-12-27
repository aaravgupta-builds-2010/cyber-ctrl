import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Phone,
  MessageCircle,
  X,
  Wind,
  ShieldAlert,
  ExternalLink,
  FileText,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n';
import { buildTelUrl, buildWhatsAppAlertUrl } from '../utils/whatsapp';

export const PanicButton: React.FC = () => {
  const {
    panicOpen,
    setPanicOpen,
    panicInitialPaidMode,
    openPanic,
    contacts,
    safeWord,
    settings,
    setActiveTab,
    setMoreSubView,
  } = useApp();
  const { t, language } = useTranslation();

  const [secondsLeft, setSecondsLeft] = useState(12);
  const [alreadyPaidView, setAlreadyPaidView] = useState(false);

  useEffect(() => {
    if (!panicOpen) return;
    setSecondsLeft(12);
    setAlreadyPaidView(panicInitialPaidMode);
  }, [panicOpen, panicInitialPaidMode]);

  useEffect(() => {
    if (!panicOpen || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [panicOpen, secondsLeft]);

  const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];

  return (
    <>
      {/* Always-visible floating Panic Button for mobile/tablet & quick access */}
      <button
        type="button"
        onClick={() => openPanic(false)}
        aria-label={t.panic.buttonLabel}
        className="lg:hidden btn-panic fixed right-4 bottom-20 z-40 flex items-center gap-2.5 px-5 py-3.5 rounded-full font-black text-white tracking-wide"
      >
        <AlertOctagon className="w-6 h-6 shrink-0" />
        <span className="text-sm tracking-wider">{t.panic.buttonLabel}</span>
      </button>

      {/* Fullscreen Panic Mode Modal */}
      {panicOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="panic-modal-title"
          className="fixed inset-0 z-50 bg-[#030611]/92 backdrop-blur-md overflow-y-auto p-4 sm:p-6 flex items-start sm:items-center justify-center"
        >
          <div
            className={`w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#0f1730] to-[#080d1d] border-2 p-5 sm:p-8 space-y-6 shadow-2xl ${
              settings.effectsOff ? 'border-red-500' : 'emergency-lighting'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-red-500/25 to-blue-600/20 border border-red-400/60 text-red-300 shadow-[0_0_24px_-6px_rgba(239,68,68,0.5)]">
                  <AlertOctagon className="w-9 h-9" />
                </div>
                <div>
                  <h2 id="panic-modal-title" className="text-2xl sm:text-4xl font-black text-red-300 tracking-tight">
                    {t.panic.title}
                  </h2>
                  <p className="text-slate-200 mt-1 text-base sm:text-lg leading-relaxed">{t.panic.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPanicOpen(false)}
                aria-label={t.common.close}
                className="btn-cyber btn-cyber-secondary p-3 rounded-xl text-slate-200"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Calm Breathing Countdown */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-950/60 to-cyan-950/40 border border-sky-400/35 p-4 sm:p-5 flex items-center gap-4">
              <div className="flex-shrink-0 w-16 h-16 rounded-full bg-cyan-500/20 border-2 border-cyan-300 flex items-center justify-center shadow-[0_0_20px_-4px_rgba(34,211,238,0.45)]">
                <span className="text-2xl font-black text-cyan-100 tabular-nums">{secondsLeft}s</span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs sm:text-sm uppercase tracking-wider">
                  <Wind className="w-4 h-4" />
                  <span>{t.panic.breatheLabel}</span>
                </div>
                <p className="text-slate-100 font-medium leading-relaxed">
                  {secondsLeft > 0 ? t.panic.breatheHold : t.panic.breatheComplete}
                </p>
              </div>
            </div>

            {/* Immediate Hang-Up Instruction */}
            <div className="rounded-2xl bg-red-950/55 border border-red-400/50 p-4 text-red-50 font-bold text-base sm:text-lg leading-relaxed">
              {t.panic.hangUpAdvice}
            </div>

            {/* Primary Helpline + Already Paid Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={buildTelUrl('1930')}
                className="btn-touch btn-cyber btn-cyber-danger flex items-center justify-center gap-2.5 px-5 py-4 rounded-2xl font-black text-lg"
              >
                <Phone className="w-6 h-6" />
                <span>{t.common.call1930}</span>
              </a>

              <button
                type="button"
                onClick={() => setAlreadyPaidView((v) => !v)}
                className={`btn-cyber flex items-center justify-center gap-2 px-5 py-4 rounded-2xl font-bold text-base border ${
                  alreadyPaidView
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-200 shadow-lg'
                    : 'bg-amber-500/15 text-amber-200 border-amber-400/50 hover:bg-amber-500/25'
                }`}
              >
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>{t.panic.alreadyPaidBtn}</span>
              </button>
            </div>

            {/* I Already Paid Flow */}
            {alreadyPaidView && (
              <div className="rounded-2xl bg-amber-950/45 border border-amber-400/45 p-5 space-y-4">
                <h3 className="text-xl font-extrabold text-amber-200">{t.panic.alreadyPaidTitle}</h3>
                <ul className="space-y-2 text-slate-100 font-medium">
                  {t.panic.alreadyPaidSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href="https://cybercrime.gov.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-touch btn-cyber btn-cyber-blue inline-flex items-center gap-2 px-4 py-3 rounded-xl font-bold"
                  >
                    <ExternalLink className="w-5 h-5" />
                    <span>{t.common.openCybercrime}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setPanicOpen(false);
                      setActiveTab('more');
                      setMoreSubView('complaint');
                    }}
                    className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-3 rounded-xl text-cyan-200 font-bold"
                  >
                    <FileText className="w-5 h-5" />
                    <span>{t.panic.openComplaintKit}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Trusted Family Contacts Calling + WhatsApp */}
            <div className="space-y-3">
              <h3 className="text-lg font-bold text-slate-100">{t.panic.trustedContactsTitle}</h3>
              {contacts.length === 0 ? (
                <div className="cyber-subpanel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-slate-300 text-base">{t.panic.noContactsHint}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPanicOpen(false);
                      setActiveTab('family');
                    }}
                    className="btn-cyber btn-cyber-secondary px-4 py-2.5 rounded-xl text-cyan-200 font-bold whitespace-nowrap"
                  >
                    {t.nav.family}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {contacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="cyber-subpanel rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-slate-100 text-lg">{contact.name}</p>
                        <p className="text-sm text-slate-400">
                          {contact.relation} • {contact.phone}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={buildTelUrl(contact.phone)}
                          className="btn-touch btn-cyber btn-cyber-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
                        >
                          <Phone className="w-4 h-4" />
                          <span>{t.panic.callBtn}</span>
                        </a>
                        <a
                          href={buildWhatsAppAlertUrl(
                            contact.phone,
                            'Emergency Panic Stop triggered inside Cyber CTRL',
                            language,
                            extraSecrets,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-touch btn-cyber btn-cyber-blue inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{t.panic.whatsappBtn}</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

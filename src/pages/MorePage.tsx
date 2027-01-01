import React, { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  FileText,
  BookOpen,
  Shield,
  Settings,
  ArrowLeft,
  Award,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Copy,
  Download,
  ExternalLink,
  Phone,
  AlertTriangle,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  LogOut,
  UserCheck,
} from 'lucide-react';
import type { CombinedAssessment } from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../i18n';
import { DRILL_SCENARIOS, FIVE_STOP_SIGNS } from '../data/drillScenarios';
import { AWARENESS_CARDS } from '../data/awarenessCards';
import { buildComplaintPlainText, downloadComplaintPdf } from '../utils/pdfGenerator';
import { buildTelUrl } from '../utils/whatsapp';
import { evaluateDeterministicRisk, maskSensitiveInfo } from '../utils/riskEngine';
import {
  EMPTY_FIVE_QUESTIONS,
  buildComplaintAnalysisText,
  prepareMaskedTextForBackend,
  runCombinedTextAnalysis,
} from '../utils/aiAnalysisClient';
import { ConsentModal } from '../components/ConsentModal';
import { RiskResultCard } from '../components/RiskResultCard';
import { readTransientDraft, writeTransientDraft } from '../utils/storage';

interface MoreSessionDraft {
  selectedScenarioIdx?: number;
  newTime?: string;
  newEvent?: string;
  complaintAssessment?: CombinedAssessment | null;
}

export const MorePage: React.FC = () => {
  const {
    moreSubView,
    setMoreSubView,
    drillProgress,
    recordDrillAnswer,
    complaintDraft,
    updateComplaintDraft,
    settings,
    updateSettings,
    wipeAllData,
    safeWord,
    recordRiskCheck,
    profile,
  } = useApp();
  const { user, signOut, signingOut } = useAuth();
  const { t, language } = useTranslation();

  const moreDraftKey = `cyber_ctrl_more_draft_${user?.id || 'active'}`;
  const initialMoreDraftRef = useRef<MoreSessionDraft | null>(null);
  if (initialMoreDraftRef.current === null) {
    initialMoreDraftRef.current = readTransientDraft<MoreSessionDraft>(moreDraftKey, {});
  }

  // Drill local selection state
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState(() => {
    const idx = initialMoreDraftRef.current?.selectedScenarioIdx ?? 0;
    return idx >= 0 && idx < DRILL_SCENARIOS.length ? idx : 0;
  });

  // Complaint Kit timeline & analysis state
  const [newTime, setNewTime] = useState(() => initialMoreDraftRef.current?.newTime ?? '');
  const [newEvent, setNewEvent] = useState(() => initialMoreDraftRef.current?.newEvent ?? '');
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [complaintAssessment, setComplaintAssessment] = useState<CombinedAssessment | null>(
    () => initialMoreDraftRef.current?.complaintAssessment ?? null,
  );
  const [complaintAiLoading, setComplaintAiLoading] = useState(false);
  const [complaintConsentOpen, setComplaintConsentOpen] = useState(false);
  const [complaintAnalyzeNotice, setComplaintAnalyzeNotice] = useState<string | null>(null);

  useEffect(() => {
    writeTransientDraft<MoreSessionDraft>(moreDraftKey, {
      selectedScenarioIdx,
      newTime,
      newEvent,
      complaintAssessment,
    });
  }, [moreDraftKey, selectedScenarioIdx, newTime, newEvent, complaintAssessment]);

  // Privacy deletion confirmation state
  const [dataDeletedBanner, setDataDeletedBanner] = useState(false);

  // Settings logout confirmation dialog state
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const renderBackHeader = (title: string) => (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => setMoreSubView('menu')}
        className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
      >
        <ArrowLeft className="w-5 h-5 text-cyan-300" />
        <span>{t.common.back}</span>
      </button>
      <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
        {title}
      </h1>
    </div>
  );

  // MENU VIEW
  if (moreSubView === 'menu') {
    const menuItems = [
      {
        id: 'drill' as const,
        title: t.more.drillTitle,
        desc: t.more.drillDesc,
        icon: <Gamepad2 className="w-6 h-6 text-cyan-300" />,
        iconWrap: 'bg-cyan-500/15 border-cyan-400/35',
        badge: `${drillProgress.completedIds.length}/8`,
      },
      {
        id: 'complaint' as const,
        title: t.more.complaintTitle,
        desc: t.more.complaintDesc,
        icon: <FileText className="w-6 h-6 text-amber-300" />,
        iconWrap: 'bg-amber-500/15 border-amber-400/35',
      },
      {
        id: 'awareness' as const,
        title: t.more.awarenessTitle,
        desc: t.more.awarenessDesc,
        icon: <BookOpen className="w-6 h-6 text-sky-300" />,
        iconWrap: 'bg-blue-500/15 border-sky-400/35',
      },
      {
        id: 'privacy' as const,
        title: t.more.privacyTitle,
        desc: t.more.privacyDesc,
        icon: <Shield className="w-6 h-6 text-emerald-300" />,
        iconWrap: 'bg-emerald-500/15 border-emerald-400/35',
      },
      {
        id: 'settings' as const,
        title: t.more.settingsTitle,
        desc: t.more.settingsDesc,
        icon: <Settings className="w-6 h-6 text-slate-200" />,
        iconWrap: 'bg-slate-500/15 border-sky-400/25',
      },
    ];

    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
          {t.more.title}
        </h1>
        <div className="space-y-3.5">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMoreSubView(item.id)}
              className="group w-full cyber-glass cyber-glass-interactive rounded-2xl p-5 text-left flex items-center gap-4"
            >
              <div className={`p-3 rounded-xl border shrink-0 ${item.iconWrap}`}>{item.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-bold text-lg text-white group-hover:text-cyan-200 transition-colors">
                    {item.title}
                  </h2>
                  {item.badge && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">{item.desc}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-cyan-300 transition-colors shrink-0" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // SCAM DRILL (8 SCENARIOS + 5 STOP SIGNS)
  if (moreSubView === 'drill') {
    const scenario = DRILL_SCENARIOS[selectedScenarioIdx];
    const recorded = drillProgress.answers[scenario.id];

    return (
      <div className="space-y-6">
        {renderBackHeader(t.more.drillTitle)}

        {/* Score & Badges */}
        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="cyber-subpanel rounded-2xl p-4 border-t-2 border-t-cyan-400/70">
              <p className="text-2xl sm:text-3xl font-black text-cyan-300 tabular-nums">
                {drillProgress.totalPoints}
              </p>
              <p className="text-sm text-slate-300 mt-0.5">{t.drill.pointsLabel}</p>
            </div>
            <div className="cyber-subpanel rounded-2xl p-4 border-t-2 border-t-emerald-400/70">
              <p className="text-2xl sm:text-3xl font-black text-emerald-300 tabular-nums">
                {drillProgress.completedIds.length}/8
              </p>
              <p className="text-sm text-slate-300 mt-0.5">{t.drill.completedLabel}</p>
            </div>
          </div>

          <div>
            <p className="text-sm font-bold text-slate-300 mb-2">{t.drill.badgesTitle}</p>
            {drillProgress.badges.length === 0 ? (
              <p className="text-sm text-slate-400">{t.drill.noBadges}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {drillProgress.badges.map((badge) => {
                  const hiBadgeMap: Record<string, string> = {
                    'First Line of Defense': 'रक्षा की पहली पंक्ति',
                    'Scam Spotter': 'स्कैम पहचानकर्ता',
                    'Family Cyber Guardian': 'परिवार साइबर रक्षक',
                    '100-Point Shield': '100-अंक सुरक्षा कवच',
                  };
                  return (
                    <span
                      key={badge}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-sm font-bold"
                    >
                      <Award className="w-4 h-4" />
                      {language === 'hi' ? (hiBadgeMap[badge] ?? badge) : badge}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* The 5 Stop Signs */}
        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-red-300">{t.drill.stopSignsTitle}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {FIVE_STOP_SIGNS.map((sign) => (
              <div
                key={sign.key}
                className="cyber-subpanel rounded-2xl border-red-400/30 p-3.5 space-y-1"
              >
                <p className="font-black text-cyan-300 text-sm">
                  {language === 'hi' ? sign.hi : sign.en}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {language === 'hi' ? sign.descHi : sign.descEn}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Scenario Selector */}
        <div className="flex flex-wrap gap-2">
          {DRILL_SCENARIOS.map((sc, idx) => {
            const done = drillProgress.completedIds.includes(sc.id);
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedScenarioIdx(idx)}
                className={`btn-cyber px-3.5 py-2 rounded-xl text-sm font-bold border ${
                  idx === selectedScenarioIdx
                    ? 'btn-cyber-primary'
                    : done
                      ? 'bg-emerald-950/55 text-emerald-200 border-emerald-400/45'
                      : 'btn-cyber-secondary'
                }`}
              >
                #{idx + 1} {done ? '✓' : ''}
              </button>
            );
          })}
        </div>

        {/* Active Scenario Card */}
        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {language === 'hi' ? scenario.titleHi : scenario.titleEn}
            </h2>
            <span className="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-bold tabular-nums">
              +{scenario.points} {t.drill.pointsLabel}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {scenario.stopSigns.map((s) => {
              const signDef = FIVE_STOP_SIGNS.find((item) => item.key === s);
              return (
                <span
                  key={s}
                  className="px-2.5 py-0.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-bold"
                >
                  {signDef ? (language === 'hi' ? signDef.hi : signDef.en) : s}
                </span>
              );
            })}
          </div>

          <p className="cyber-subpanel text-slate-100 text-base sm:text-lg leading-relaxed rounded-2xl p-4">
            {language === 'hi' ? scenario.situationHi : scenario.situationEn}
          </p>

          <div className="space-y-2.5">
            {scenario.options.map((opt, idx) => {
              const isSelected = recorded?.selectedIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    recordDrillAnswer(scenario.id, idx, opt.isCorrect, scenario.points)
                  }
                  className={`btn-cyber w-full text-left p-4 rounded-2xl border font-semibold ${
                    isSelected
                      ? opt.isCorrect
                        ? 'bg-emerald-950/55 border-emerald-400 text-emerald-100'
                        : 'bg-red-950/55 border-red-400 text-red-100'
                      : 'cyber-subpanel hover:border-cyan-400/55 text-slate-100'
                  }`}
                >
                  {language === 'hi' ? opt.labelHi : opt.labelEn}
                </button>
              );
            })}
          </div>

          {recorded && (
            <div
              className={`rounded-2xl p-4 border flex items-start gap-3 ${
                scenario.options[recorded.selectedIndex]?.isCorrect
                  ? 'bg-emerald-950/45 border-emerald-400/60 text-emerald-100'
                  : 'bg-amber-950/45 border-amber-400/60 text-amber-100'
              }`}
            >
              {scenario.options[recorded.selectedIndex]?.isCorrect ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-300 flex-shrink-0" />
              ) : (
                <XCircle className="w-6 h-6 text-red-300 flex-shrink-0" />
              )}
              <p className="leading-relaxed">
                {language === 'hi'
                  ? scenario.options[recorded.selectedIndex]?.feedbackHi
                  : scenario.options[recorded.selectedIndex]?.feedbackEn}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // COMPLAINT KIT
  if (moreSubView === 'complaint') {
    const plainDraft = buildComplaintPlainText(complaintDraft, language);

    const handleCopyDraft = async () => {
      try {
        await navigator.clipboard.writeText(plainDraft);
        setCopiedDraft(true);
        window.setTimeout(() => setCopiedDraft(false), 2000);
      } catch {
        // Ignore clipboard failure silently
      }
    };

    const handleAddTimeline = () => {
      if (!newEvent.trim()) return;
      updateComplaintDraft({
        timeline: [
          ...complaintDraft.timeline,
          { id: `tl_${Date.now()}`, time: newTime.trim(), event: newEvent.trim() },
        ],
      });
      setNewTime('');
      setNewEvent('');
    };

    const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];
    const fullComplaintText = buildComplaintAnalysisText(complaintDraft);

    const handleComplaintLocalCheck = () => {
      if (!fullComplaintText) {
        setComplaintAnalyzeNotice(t.complaint.analyzeEmpty);
        return;
      }
      setComplaintAnalyzeNotice(null);
      const det = evaluateDeterministicRisk(fullComplaintText, EMPTY_FIVE_QUESTIONS, language);
      recordRiskCheck(det.riskLevel);
      setComplaintAssessment({
        finalRiskLevel: det.riskLevel,
        deterministic: det,
        geminiStatus: 'not_requested',
        maskedPreview: maskSensitiveInfo(fullComplaintText, extraSecrets),
        timestamp: new Date().toISOString(),
      });
    };

    const handleOpenComplaintAi = () => {
      if (!fullComplaintText) {
        setComplaintAnalyzeNotice(t.complaint.analyzeEmpty);
        return;
      }
      setComplaintAnalyzeNotice(null);
      setComplaintConsentOpen(true);
    };

    const runComplaintGeminiAnalysis = async () => {
      setComplaintConsentOpen(false);
      if (!fullComplaintText) return;
      setComplaintAiLoading(true);
      try {
        const result = await runCombinedTextAnalysis({
          rawText: fullComplaintText,
          language,
          extraSecrets,
          unavailableNote: t.risk.aiUnavailableNote,
        });
        recordRiskCheck(result.finalRiskLevel);
        setComplaintAssessment(result);
      } finally {
        setComplaintAiLoading(false);
      }
    };

    return (
      <div className="space-y-6">
        {renderBackHeader(t.more.complaintTitle)}

        <div className="rounded-2xl bg-amber-950/45 border border-amber-400/45 p-4 text-amber-100 font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="leading-relaxed">{t.complaint.disclaimer}</span>
          <div className="flex flex-wrap gap-2 flex-shrink-0">
            <a
              href={buildTelUrl('1930')}
              className="btn-touch btn-cyber btn-cyber-danger inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-sm"
            >
              <Phone className="w-4 h-4" />
              <span>1930</span>
            </a>
            <a
              href="https://cybercrime.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-touch btn-cyber btn-cyber-blue inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-sm"
            >
              <ExternalLink className="w-4 h-4" />
              <span>cybercrime.gov.in</span>
            </a>
          </div>
        </div>

        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t.complaint.dateTime}
              </label>
              <input
                type="text"
                value={complaintDraft.incidentDateTime}
                onChange={(e) => updateComplaintDraft({ incidentDateTime: e.target.value })}
                placeholder="26 Dec 2026, 4:30 PM"
                className="cyber-input w-full rounded-xl px-3.5 py-3"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t.complaint.amount}
              </label>
              <input
                type="text"
                value={complaintDraft.amountInvolved}
                onChange={(e) => updateComplaintDraft({ amountInvolved: e.target.value })}
                placeholder="₹25,000"
                className="cyber-input w-full rounded-xl px-3.5 py-3"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t.complaint.txId}
              </label>
              <input
                type="text"
                value={complaintDraft.transactionId}
                onChange={(e) => updateComplaintDraft({ transactionId: e.target.value })}
                placeholder="UTR / Reference ID"
                className="cyber-input w-full rounded-xl px-3.5 py-3"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t.complaint.suspect}
              </label>
              <input
                type="text"
                value={complaintDraft.suspectHandleOrPhone}
                onChange={(e) => updateComplaintDraft({ suspectHandleOrPhone: e.target.value })}
                placeholder="+91... or suspect@upi"
                className="cyber-input w-full rounded-xl px-3.5 py-3"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1.5">
              {t.complaint.description}
            </label>
            <textarea
              rows={4}
              value={complaintDraft.description}
              onChange={(e) => updateComplaintDraft({ description: e.target.value })}
              className="cyber-input w-full rounded-xl p-3.5"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1.5">
              {t.complaint.evidence}
            </label>
            <textarea
              rows={3}
              value={complaintDraft.evidenceNotes}
              onChange={(e) => updateComplaintDraft({ evidenceNotes: e.target.value })}
              className="cyber-input w-full rounded-xl p-3.5"
            />
          </div>

          {/* Editable Incident Timeline */}
          <div className="space-y-3 pt-2">
            <h3 className="font-bold text-cyan-300 text-sm uppercase tracking-wider">
              {t.complaint.timelineTitle}
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                placeholder={t.complaint.timePlaceholder}
                className="cyber-input sm:w-40 rounded-xl px-3 py-2.5"
              />
              <input
                type="text"
                value={newEvent}
                onChange={(e) => setNewEvent(e.target.value)}
                placeholder={t.complaint.eventPlaceholder}
                className="cyber-input flex-1 rounded-xl px-3 py-2.5"
              />
              <button
                type="button"
                onClick={handleAddTimeline}
                className="btn-cyber btn-cyber-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>{t.complaint.addTimelineEvent}</span>
              </button>
            </div>

            {complaintDraft.timeline.map((item) => (
              <div
                key={item.id}
                className="cyber-subpanel flex items-center gap-2 rounded-xl p-2.5"
              >
                <input
                  type="text"
                  value={item.time}
                  onChange={(e) =>
                    updateComplaintDraft({
                      timeline: complaintDraft.timeline.map((tItem) =>
                        tItem.id === item.id ? { ...tItem, time: e.target.value } : tItem,
                      ),
                    })
                  }
                  className="cyber-input w-28 rounded-lg px-2.5 py-1.5 text-sm text-cyan-200"
                />
                <input
                  type="text"
                  value={item.event}
                  onChange={(e) =>
                    updateComplaintDraft({
                      timeline: complaintDraft.timeline.map((tItem) =>
                        tItem.id === item.id ? { ...tItem, event: e.target.value } : tItem,
                      ),
                    })
                  }
                  className="cyber-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateComplaintDraft({
                      timeline: complaintDraft.timeline.filter((tItem) => tItem.id !== item.id),
                    })
                  }
                  aria-label="Remove timeline entry"
                  className="p-2 rounded-lg text-red-400 hover:bg-red-950/50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Copy, Analyze & Download PDF */}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleCopyDraft}
              className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-cyan-200 font-bold"
            >
              <Copy className="w-5 h-5 text-cyan-300" />
              <span>{copiedDraft ? t.common.copied : t.complaint.copyDraft}</span>
            </button>

            <button
              type="button"
              onClick={handleComplaintLocalCheck}
              className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-cyan-100 font-bold"
            >
              <ShieldCheck className="w-5 h-5 text-cyan-300" />
              <span>{t.complaint.analyzeLocalBtn}</span>
            </button>

            <button
              type="button"
              disabled={complaintAiLoading}
              onClick={handleOpenComplaintAi}
              className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-sky-100 font-bold"
            >
              <Sparkles className="w-5 h-5 text-cyan-300" />
              <span>{complaintAiLoading ? t.common.loading : t.complaint.analyzeAiBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => downloadComplaintPdf(complaintDraft, language)}
              className="btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-black"
            >
              <Download className="w-5 h-5" />
              <span>{t.complaint.downloadPdf}</span>
            </button>
          </div>

          {complaintAnalyzeNotice && (
            <p className="text-sm text-amber-300 font-medium">{complaintAnalyzeNotice}</p>
          )}
        </div>

        {complaintAssessment && <RiskResultCard assessment={complaintAssessment} />}

        <ConsentModal
          open={complaintConsentOpen}
          previewText={prepareMaskedTextForBackend(fullComplaintText, extraSecrets)}
          onCancel={() => setComplaintConsentOpen(false)}
          onConfirm={runComplaintGeminiAnalysis}
        />
      </div>
    );
  }

  // AWARENESS CARDS
  if (moreSubView === 'awareness') {
    return (
      <div className="space-y-6">
        {renderBackHeader(t.more.awarenessTitle)}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AWARENESS_CARDS.map((card) => (
            <article
              key={card.id}
              className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-200 border border-cyan-400/40">
                  {language === 'hi' ? card.tagHi : card.tagEn}
                </span>
                <h2 className="text-xl font-extrabold text-white leading-snug">
                  {language === 'hi' ? card.titleHi : card.titleEn}
                </h2>
                <p className="text-slate-200 leading-relaxed">
                  {language === 'hi' ? card.summaryHi : card.summaryEn}
                </p>
              </div>
              <p className="text-sm font-bold text-amber-200 bg-amber-950/35 border border-amber-400/35 rounded-xl p-3.5 leading-relaxed">
                {language === 'hi' ? card.ruleHi : card.ruleEn}
              </p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  // PRIVACY CENTRE
  if (moreSubView === 'privacy') {
    return (
      <div className="space-y-6">
        {renderBackHeader(t.more.privacyTitle)}

        {dataDeletedBanner && (
          <div className="rounded-2xl bg-emerald-950/50 border border-emerald-400/60 p-4 text-emerald-200 font-bold">
            {t.privacy.deleteConfirm}
          </div>
        )}

        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="text-xl font-extrabold text-emerald-300">{t.privacy.staysLocalTitle}</h2>
          <ul className="list-disc pl-5 space-y-2 text-slate-200 leading-relaxed">
            {t.privacy.staysLocalItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="text-xl font-extrabold text-cyan-300">{t.privacy.geminiTitle}</h2>
          <ul className="list-disc pl-5 space-y-2 text-slate-200 leading-relaxed">
            {t.privacy.geminiItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="text-xl font-extrabold text-sky-300">{t.privacy.micTitle}</h2>
          <ul className="list-disc pl-5 space-y-2 text-slate-200 leading-relaxed">
            {t.privacy.micItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-red-950/45 to-[#0b1124]/95 border-2 border-red-500/60 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-red-300">
            <AlertTriangle className="w-6 h-6" />
            <h2 className="text-xl font-extrabold">{t.privacy.deleteTitle}</h2>
          </div>
          <p className="text-slate-200 leading-relaxed">{t.privacy.deleteDesc}</p>
          <button
            type="button"
            onClick={async () => {
              await wipeAllData();
              setDataDeletedBanner(true);
            }}
            className="btn-cyber btn-cyber-danger px-5 py-3.5 rounded-2xl font-black"
          >
            {t.privacy.deleteBtn}
          </button>
        </div>
      </div>
    );
  }

  // SETTINGS
  return (
    <div className="space-y-6">
      {renderBackHeader(t.more.settingsTitle)}

      <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-sky-400/15 pb-5">
          <div>
            <p className="font-bold text-lg text-white">{t.common.languageLabel}</p>
            <p className="text-sm text-slate-400 mt-0.5">English / हिन्दी</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ language: 'en', voiceLanguage: 'en-IN' })}
              className={`btn-cyber px-4 py-2.5 rounded-xl font-bold border ${
                settings.language === 'en' ? 'btn-cyber-primary' : 'btn-cyber-secondary'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ language: 'hi', voiceLanguage: 'hi-IN' })}
              className={`btn-cyber px-4 py-2.5 rounded-xl font-bold border ${
                settings.language === 'hi' ? 'btn-cyber-primary' : 'btn-cyber-secondary'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 border-b border-sky-400/15 pb-5 cursor-pointer">
          <div>
            <p className="font-bold text-lg text-white">{t.common.seniorMode}</p>
            <p className="text-sm text-slate-400 mt-0.5">{t.common.seniorModeDesc}</p>
          </div>
          <input
            type="checkbox"
            checked={settings.seniorMode}
            onChange={(e) => updateSettings({ seniorMode: e.target.checked })}
            className="w-6 h-6 accent-cyan-400 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="font-bold text-lg text-white">{t.common.effectsOff}</p>
            <p className="text-sm text-slate-400 mt-0.5">
              {language === 'hi'
                ? 'चमक, बैकग्राउंड ग्रिड और एनिमेशन बंद करें'
                : 'Turn off background grid, glow, and motion animations'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.effectsOff}
            onChange={(e) => updateSettings({ effectsOff: e.target.checked })}
            className="w-6 h-6 accent-cyan-400 shrink-0"
          />
        </label>
      </div>

      {user && (
        <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-sky-400/15 pb-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white tracking-tight">
                {t.common.accountSectionTitle}
              </h2>
              <p className="text-sm text-slate-400">{t.common.accountSignedInAs}</p>
            </div>
          </div>

          <div className="cyber-subpanel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-bold text-lg text-white truncate">
                {profile?.fullName?.trim() || user.email}
              </p>
              {user.email && (
                <p className="text-sm text-cyan-200/85 truncate">{user.email}</p>
              )}
            </div>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => setLogoutConfirmOpen(true)}
              className="btn-cyber btn-cyber-secondary border-cyan-400/50 hover:border-cyan-300 text-cyan-100 inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl font-bold shrink-0 shadow-[0_0_20px_-8px_rgba(34,211,238,0.4)]"
            >
              <LogOut className="w-5 h-5 text-cyan-300" />
              <span>{signingOut ? t.common.loggingOut : t.common.logout}</span>
            </button>
          </div>
        </section>
      )}

      {logoutConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          className="fixed inset-0 z-50 bg-[#02050e]/85 backdrop-blur-md p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md rounded-3xl cyber-glass border-cyan-400/45 p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 shrink-0">
                <LogOut className="w-6 h-6" />
              </div>
              <h3
                id="logout-confirm-title"
                className="text-xl font-extrabold text-white tracking-tight"
              >
                {t.common.logoutConfirmTitle}
              </h3>
            </div>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {t.common.logoutConfirmBody}
            </p>

            <div className="flex flex-wrap justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={signingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="btn-cyber btn-cyber-secondary px-4 py-2.5 rounded-xl font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={async () => {
                  await signOut();
                  setLogoutConfirmOpen(false);
                }}
                className="btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-extrabold"
              >
                <LogOut className="w-4 h-4" />
                <span>{signingOut ? t.common.loggingOut : t.common.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

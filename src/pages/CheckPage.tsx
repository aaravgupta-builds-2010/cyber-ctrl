import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Sparkles,
  Upload,
  Camera,
  QrCode,
  Link2,
  RotateCcw,
  Crop,
  AlertTriangle,
  EyeOff,
} from 'lucide-react';
import type {
  CombinedAssessment,
  DecodedQrUpi,
  FiveQuestionsState,
  LinkUpiAnalysis,
} from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../i18n';
import {
  evaluateDeterministicRisk,
  maskSensitiveInfo,
} from '../utils/riskEngine';
import { runCombinedImageAnalysis, runCombinedTextAnalysis } from '../utils/aiAnalysisClient';
import { analyzeLinkOrUpi } from '../utils/linkUpiChecker';
import {
  decodeQrFromFile,
  decodeQrFromImageData,
  parseQrPayload,
} from '../utils/qrUpiParser';
import { VoiceInputBar } from '../components/VoiceInputBar';
import { RiskResultCard } from '../components/RiskResultCard';
import { ConsentModal } from '../components/ConsentModal';
import { readTransientDraft, writeTransientDraft } from '../utils/storage';

interface RedactBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CheckSessionDraft {
  messageText?: string;
  questions?: FiveQuestionsState;
  msgAssessment?: CombinedAssessment | null;
  linkInput?: string;
  linkResult?: LinkUpiAnalysis | null;
  qrManualText?: string;
  qrDecoded?: DecodedQrUpi | null;
  screenshotDataUrl?: string;
  redactBoxes?: RedactBox[];
  cropBox?: RedactBox | null;
  imageAssessment?: CombinedAssessment | null;
}

function getCheckDraftKey(userId: string | undefined): string {
  return `cyber_ctrl_check_draft_${userId || 'active'}`;
}

function encodeImageForSessionDraft(img: HTMLImageElement): string | undefined {
  try {
    const maxW = 720;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return dataUrl.length <= 2_000_000 ? dataUrl : undefined;
  } catch {
    return undefined;
  }
}

export const CheckPage: React.FC = () => {
  const { user } = useAuth();
  const {
    checkSubTab,
    setCheckSubTab,
    prefillCheckMessage,
    setPrefillCheckMessage,
    safeWord,
    recordRiskCheck,
  } = useApp();
  const { t, language } = useTranslation();

  const draftKey = getCheckDraftKey(user?.id);
  const initialDraftRef = useRef<CheckSessionDraft | null>(null);
  if (initialDraftRef.current === null) {
    initialDraftRef.current = readTransientDraft<CheckSessionDraft>(draftKey, {});
  }

  // --- Sub-tab 1: Message & 5 Quick Questions ---
  const [messageText, setMessageText] = useState(
    prefillCheckMessage || initialDraftRef.current.messageText || '',
  );
  const [questions, setQuestions] = useState<FiveQuestionsState>(
    () =>
      initialDraftRef.current?.questions ?? {
        unexpectedContact: false,
        urgencyOrFear: false,
        askedForSecrecy: false,
        claimedAuthority: false,
        askedMoneyOrSensitive: false,
      },
  );
  const [msgAssessment, setMsgAssessment] = useState<CombinedAssessment | null>(
    () => initialDraftRef.current?.msgAssessment ?? null,
  );
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [textConsentOpen, setTextConsentOpen] = useState(false);

  useEffect(() => {
    if (prefillCheckMessage) {
      setMessageText(prefillCheckMessage);
      setPrefillCheckMessage('');
    }
  }, [prefillCheckMessage, setPrefillCheckMessage]);

  const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];

  const handleLocalCheck = () => {
    const det = evaluateDeterministicRisk(messageText, questions, language);
    recordRiskCheck(det.riskLevel);
    setMsgAssessment({
      finalRiskLevel: det.riskLevel,
      deterministic: det,
      geminiStatus: 'not_requested',
      maskedPreview: maskSensitiveInfo(messageText, extraSecrets),
      timestamp: new Date().toISOString(),
    });
  };

  const runGeminiTextAnalysis = async () => {
    setTextConsentOpen(false);
    setGeminiLoading(true);
    try {
      const result = await runCombinedTextAnalysis({
        rawText: messageText,
        language,
        questions,
        extraSecrets,
        unavailableNote: t.risk.aiUnavailableNote,
      });
      recordRiskCheck(result.finalRiskLevel);
      setMsgAssessment(result);
    } finally {
      setGeminiLoading(false);
    }
  };

  // --- Sub-tab 2: Screenshot Redaction/Crop + QR Scanner ---
  const [originalImage, setOriginalImage] = useState<HTMLImageElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [redactBoxes, setRedactBoxes] = useState<RedactBox[]>(
    () => initialDraftRef.current?.redactBoxes ?? [],
  );
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [cropToolActive, setCropToolActive] = useState(false);
  const [cropBox, setCropBox] = useState<RedactBox | null>(
    () => initialDraftRef.current?.cropBox ?? null,
  );
  const [imageConsentOpen, setImageConsentOpen] = useState(false);
  const [imageAssessment, setImageAssessment] = useState<CombinedAssessment | null>(
    () => initialDraftRef.current?.imageAssessment ?? null,
  );
  const [imageAiLoading, setImageAiLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // QR states
  const [qrDecoded, setQrDecoded] = useState<DecodedQrUpi | null>(
    () => initialDraftRef.current?.qrDecoded ?? null,
  );
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrManualText, setQrManualText] = useState(
    () => initialDraftRef.current?.qrManualText ?? '',
  );
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  // Restore volatile screenshot preview from sessionStorage if tab was discarded by OS
  useEffect(() => {
    const savedDataUrl = initialDraftRef.current?.screenshotDataUrl;
    if (!savedDataUrl) return;
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      setOriginalImage(img);
      setLoadedImage(img);
    };
    img.src = savedDataUrl;
    return () => {
      active = false;
    };
  }, []);

  // Redraw screenshot canvas whenever image, redactions, or crop box change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;
    const maxW = 720;
    const scale = Math.min(1, maxW / loadedImage.naturalWidth);
    canvas.width = Math.round(loadedImage.naturalWidth * scale);
    canvas.height = Math.round(loadedImage.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(loadedImage, 0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#000000';
    for (const box of redactBoxes) {
      ctx.fillRect(box.x, box.y, box.w, box.h);
    }

    if (dragStart && dragCurrent) {
      const rx = Math.min(dragStart.x, dragCurrent.x);
      const ry = Math.min(dragStart.y, dragCurrent.y);
      const rw = Math.abs(dragCurrent.x - dragStart.x);
      const rh = Math.abs(dragCurrent.y - dragStart.y);
      if (cropToolActive) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(rx, ry, rw, rh);
      }
    }

    if (cropBox) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.strokeRect(cropBox.x, cropBox.y, cropBox.w, cropBox.h);
    }
  }, [loadedImage, redactBoxes, dragStart, dragCurrent, cropToolActive, cropBox, imageAssessment, imageAiLoading]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setOriginalImage(img);
      setLoadedImage(img);
      setRedactBoxes([]);
      setCropBox(null);
      setCropToolActive(false);
      setImageAssessment(null);
      const encoded = encodeImageForSessionDraft(img);
      writeTransientDraft<CheckSessionDraft>(draftKey, {
        screenshotDataUrl: encoded,
        redactBoxes: [],
        cropBox: null,
        imageAssessment: null,
      });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const applyCropNow = () => {
    if (!canvasRef.current || !cropBox || cropBox.w < 16 || cropBox.h < 16) return;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.round(cropBox.w);
    outCanvas.height = Math.round(cropBox.h);
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      canvasRef.current,
      cropBox.x,
      cropBox.y,
      cropBox.w,
      cropBox.h,
      0,
      0,
      outCanvas.width,
      outCanvas.height,
    );
    const croppedImg = new Image();
    croppedImg.onload = () => {
      setLoadedImage(croppedImg);
      setRedactBoxes([]);
      setCropBox(null);
      setCropToolActive(false);
      const encoded = encodeImageForSessionDraft(croppedImg);
      writeTransientDraft<CheckSessionDraft>(draftKey, {
        screenshotDataUrl: encoded,
        redactBoxes: [],
        cropBox: null,
      });
    };
    croppedImg.src = outCanvas.toDataURL('image/png');
  };

  const runGeminiImageAnalysis = async () => {
    setImageConsentOpen(false);
    if (!canvasRef.current) return;
    setImageAiLoading(true);
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.82);
    const base64 = dataUrl.split(',')[1];
    try {
      const result = await runCombinedImageAnalysis({
        imageBase64: base64,
        mimeType: 'image/jpeg',
        language,
        unavailableNote: t.risk.aiUnavailableNote,
      });
      if (result.geminiStatus === 'success') {
        recordRiskCheck(result.finalRiskLevel);
      }
      setImageAssessment(result);
    } finally {
      setImageAiLoading(false);
    }
  };

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.cancelAnimationFrame(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startQrCamera = async () => {
    setQrError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setQrError(
        language === 'hi'
          ? 'इस ब्राउज़र में लाइव कैमरा स्कैनिंग उपलब्ध नहीं है। नीचे QR फोटो अपलोड करें या पाठ पेस्ट करें।'
          : 'Live camera QR scanning is not available in this browser. Upload a QR image or paste QR text below.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      window.setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();

        const scanCanvas = document.createElement('canvas');
        const tick = () => {
          if (!streamRef.current || !videoRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            scanCanvas.width = video.videoWidth;
            scanCanvas.height = video.videoHeight;
            const ctx = scanCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
              const imgData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
              const decoded = decodeQrFromImageData(imgData);
              if (decoded) {
                const parsed = parseQrPayload(decoded, language);
                setQrDecoded(parsed);
                recordRiskCheck(parsed.linkCheck?.riskLevel ?? 'be_careful');
                stopCamera();
                return;
              }
            }
          }
          scanTimerRef.current = window.requestAnimationFrame(tick);
        };
        scanTimerRef.current = window.requestAnimationFrame(tick);
      }, 100);
    } catch {
      setQrError(
        language === 'hi'
          ? 'कैमरा की अनुमति नहीं मिली या कैमरा अनुपलब्ध है। कृपया QR फोटो अपलोड करें।'
          : 'Camera permission was denied or camera is unavailable. Please upload a QR image or paste text below.',
      );
      stopCamera();
    }
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrError(null);
    try {
      const raw = await decodeQrFromFile(file);
      if (!raw) {
        setQrError(
          language === 'hi'
            ? 'इस तस्वीर में स्पष्ट QR कोड नहीं मिला। कृपया स्पष्ट फोटो अपलोड करें या नीचे पाठ पेस्ट करें।'
            : 'No readable QR code found in that image. Try a clearer crop or paste the QR/UPI text manually.',
        );
        return;
      }
      const parsed = parseQrPayload(raw, language);
      setQrDecoded(parsed);
      recordRiskCheck(parsed.linkCheck?.riskLevel ?? 'be_careful');
    } catch {
      setQrError(
        language === 'hi'
          ? 'तस्वीर से QR पढ़ने में समस्या आई। नीचे मैन्युअल विकल्प का उपयोग करें।'
          : 'Could not read QR from image. Use the manual paste fallback below.',
      );
    }
  };

  // --- Sub-tab 3: Link & UPI Checker ---
  const [linkInput, setLinkInput] = useState(() => initialDraftRef.current?.linkInput ?? '');
  const [linkResult, setLinkResult] = useState<LinkUpiAnalysis | null>(
    () => initialDraftRef.current?.linkResult ?? null,
  );

  useEffect(() => {
    writeTransientDraft<CheckSessionDraft>(draftKey, {
      messageText,
      questions,
      msgAssessment,
      linkInput,
      linkResult,
      qrManualText,
      qrDecoded,
      redactBoxes,
      cropBox,
      imageAssessment,
    });
  }, [
    draftKey,
    messageText,
    questions,
    msgAssessment,
    linkInput,
    linkResult,
    qrManualText,
    qrDecoded,
    redactBoxes,
    cropBox,
    imageAssessment,
  ]);

  const handleLinkInspect = () => {
    const res = analyzeLinkOrUpi(linkInput, language);
    setLinkResult(res);
    if (linkInput.trim()) {
      recordRiskCheck(res.riskLevel);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
        {t.check.title}
      </h1>

      {/* Sub-navigation Tabs */}
      <div className="cyber-glass rounded-2xl p-1.5 grid grid-cols-3 gap-1.5">
        {(
          [
            { id: 'message', label: t.check.tabMessage },
            { id: 'screenshot-qr', label: t.check.tabScreenshotQr },
            { id: 'link-upi', label: t.check.tabLinkUpi },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCheckSubTab(tab.id)}
            className={`px-3 py-3 rounded-xl font-bold text-xs sm:text-sm md:text-base transition-all duration-150 ${
              checkSubTab === tab.id
                ? 'btn-cyber-primary shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-sky-950/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: AI SCAM CHECKER */}
      {checkSubTab === 'message' && (
        <div className="space-y-5">
          <div className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
            <label htmlFor="scam-msg-input" className="block font-bold text-white text-lg">
              {t.check.messageLabel}
            </label>

            <VoiceInputBar
              onTranscript={(spoken) =>
                setMessageText((prev) => (prev ? `${prev} ${spoken}` : spoken))
              }
            />

            <textarea
              id="scam-msg-input"
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={t.check.messagePlaceholder}
              className="cyber-input w-full rounded-2xl p-4 leading-relaxed"
            />

            {/* 5 Quick Questions */}
            <div className="space-y-2.5 pt-1">
              <h3 className="font-bold text-cyan-300 text-sm uppercase tracking-wider">
                {t.check.fiveQuestionsTitle}
              </h3>
              <div className="space-y-2">
                {(
                  [
                    ['unexpectedContact', t.check.q1],
                    ['urgencyOrFear', t.check.q2],
                    ['askedForSecrecy', t.check.q3],
                    ['claimedAuthority', t.check.q4],
                    ['askedMoneyOrSensitive', t.check.q5],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      questions[key]
                        ? 'bg-cyan-500/12 border-cyan-400/55 text-white'
                        : 'cyber-subpanel hover:border-sky-400/35 text-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={questions[key]}
                      onChange={(e) =>
                        setQuestions((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="mt-1 w-5 h-5 accent-cyan-400 flex-shrink-0"
                    />
                    <span className="leading-snug">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={handleLocalCheck}
                className="btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-6 py-4 rounded-2xl font-black text-base sm:text-lg"
              >
                <ShieldCheck className="w-6 h-6 shrink-0" />
                <span>{t.check.runLocalCheck}</span>
              </button>

              <button
                type="button"
                disabled={geminiLoading || !messageText.trim()}
                onClick={() => setTextConsentOpen(true)}
                className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-4 rounded-2xl text-cyan-200 font-bold"
              >
                <Sparkles className="w-5 h-5 text-cyan-300 shrink-0" />
                <span>{geminiLoading ? t.common.loading : t.check.askGeminiBtn}</span>
              </button>
            </div>
          </div>

          {msgAssessment && <RiskResultCard assessment={msgAssessment} />}
        </div>
      )}

      {/* TAB 2: SCREENSHOT & QR CHECKER */}
      {checkSubTab === 'screenshot-qr' && (
        <div className="space-y-6">
          {/* Screenshot Analysis */}
          <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {t.check.screenshotTitle}
            </h2>
            <div className="rounded-2xl bg-amber-950/40 border border-amber-400/45 p-4 flex items-start gap-3 text-amber-100">
              <EyeOff className="w-6 h-6 flex-shrink-0 mt-0.5 text-amber-300" />
              <p className="text-sm sm:text-base font-medium leading-relaxed">
                {t.check.screenshotWarn}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="btn-touch btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl font-extrabold cursor-pointer">
                <Upload className="w-5 h-5" />
                <span>{t.check.uploadScreenshot}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleScreenshotUpload}
                  className="hidden"
                />
              </label>

              {loadedImage && (
                <>
                  <button
                    type="button"
                    onClick={() => setCropToolActive((v) => !v)}
                    className={`btn-cyber inline-flex items-center gap-2 px-4 py-3 rounded-xl font-bold border ${
                      cropToolActive
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : 'btn-cyber-secondary'
                    }`}
                  >
                    <Crop className="w-4 h-4" />
                    <span>{cropToolActive ? t.check.cropModeOn : t.check.cropArea}</span>
                  </button>
                  {cropBox && (
                    <button
                      type="button"
                      onClick={applyCropNow}
                      className="btn-cyber btn-cyber-emerald px-4 py-3 rounded-xl font-bold"
                    >
                      {t.check.applyCrop}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (originalImage) {
                        setLoadedImage(originalImage);
                        writeTransientDraft<CheckSessionDraft>(draftKey, {
                          screenshotDataUrl: encodeImageForSessionDraft(originalImage),
                          redactBoxes: [],
                          cropBox: null,
                        });
                      }
                      setRedactBoxes([]);
                      setCropBox(null);
                      setCropToolActive(false);
                    }}
                    className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-3 rounded-xl font-semibold"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{t.check.resetRedaction}</span>
                  </button>
                </>
              )}
            </div>

            {loadedImage && (
              <div className="space-y-3">
                <p className="text-sm text-cyan-300 font-medium">
                  {cropToolActive ? t.check.cropHint : t.check.redactHint}
                </p>
                <div className="overflow-auto rounded-2xl border border-sky-400/25 bg-black/90 p-2">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={(e) => {
                      const pt = getCanvasPoint(e);
                      setDragStart(pt);
                      setDragCurrent(pt);
                    }}
                    onPointerMove={(e) => {
                      if (!dragStart) return;
                      setDragCurrent(getCanvasPoint(e));
                    }}
                    onPointerUp={() => {
                      if (dragStart && dragCurrent) {
                        const box = {
                          x: Math.min(dragStart.x, dragCurrent.x),
                          y: Math.min(dragStart.y, dragCurrent.y),
                          w: Math.abs(dragCurrent.x - dragStart.x),
                          h: Math.abs(dragCurrent.y - dragStart.y),
                        };
                        if (box.w > 6 && box.h > 6) {
                          if (cropToolActive) setCropBox(box);
                          else setRedactBoxes((prev) => [...prev, box]);
                        }
                      }
                      setDragStart(null);
                      setDragCurrent(null);
                    }}
                    className="max-w-full h-auto touch-none cursor-crosshair mx-auto"
                  />
                </div>

                <button
                  type="button"
                  disabled={imageAiLoading}
                  onClick={() => setImageConsentOpen(true)}
                  className="btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-black"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>{imageAiLoading ? t.common.loading : t.check.analyzeRedactedAi}</span>
                </button>
              </div>
            )}

            {imageAssessment && <RiskResultCard assessment={imageAssessment} />}

            <div className="cyber-subpanel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-100">{t.check.rulesFallbackTitle}</p>
                <p className="text-sm text-slate-400 mt-0.5">{t.check.rulesFallbackDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckSubTab('message')}
                className="btn-cyber btn-cyber-secondary px-4 py-2.5 rounded-xl text-cyan-200 font-bold whitespace-nowrap"
              >
                {t.check.tabMessage}
              </button>
            </div>
          </section>

          {/* On-Device QR Code Analysis */}
          <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
                <QrCode className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-extrabold text-white tracking-tight">
                {t.check.qrTitle}
              </h2>
            </div>

            <div className="rounded-2xl bg-red-950/45 border border-red-400/50 p-4 text-red-100 font-bold leading-relaxed">
              {t.check.qrRuleBanner}
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="btn-touch btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl font-extrabold cursor-pointer">
                <Upload className="w-5 h-5" />
                <span>{t.check.qrUploadBtn}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileUpload}
                  className="hidden"
                />
              </label>

              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startQrCamera}
                  className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-cyan-200 font-bold"
                >
                  <Camera className="w-5 h-5 text-cyan-300" />
                  <span>{t.check.qrCameraBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="btn-cyber btn-cyber-danger inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold"
                >
                  <span>{t.check.qrStopCamera}</span>
                </button>
              )}
            </div>

            {cameraActive && (
              <div className="rounded-2xl overflow-hidden border-2 border-cyan-400/60 bg-black max-w-md shadow-[0_0_24px_-6px_rgba(34,211,238,0.4)]">
                <video ref={videoRef} playsInline muted className="w-full h-auto" />
              </div>
            )}

            {qrError && (
              <div className="rounded-xl bg-amber-950/45 border border-amber-400/45 p-3.5 text-amber-200 text-sm">
                {qrError}
              </div>
            )}

            {/* Manual Fallback for QR payload */}
            <div className="space-y-2 pt-1">
              <label htmlFor="qr-manual-input" className="block text-sm font-semibold text-slate-300">
                {t.check.qrManualFallbackLabel}
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="qr-manual-input"
                  type="text"
                  value={qrManualText}
                  onChange={(e) => setQrManualText(e.target.value)}
                  placeholder="upi://pay?pa=example@ybl&pn=Name&am=500"
                  className="cyber-input flex-1 rounded-xl px-3.5 py-3"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!qrManualText.trim()) return;
                    const parsed = parseQrPayload(qrManualText, language);
                    setQrDecoded(parsed);
                    recordRiskCheck(parsed.linkCheck?.riskLevel ?? 'be_careful');
                  }}
                  className="btn-cyber btn-cyber-secondary px-5 py-3 rounded-xl text-cyan-200 font-bold"
                >
                  {t.common.analyze}
                </button>
              </div>
            </div>

            {/* Decoded QR Output */}
            {qrDecoded && (
              <div className="cyber-subpanel rounded-2xl border-cyan-400/45 p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider">
                    {t.check.qrUnverifiedBadge}
                  </span>
                  <span className="text-xs text-slate-400">{t.check.qrNeverPays}</span>
                </div>

                {qrDecoded.isUpiUri ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/20">
                      <p className="text-slate-400 text-xs uppercase tracking-wider">
                        {t.check.qrRecipientName}
                      </p>
                      <p className="font-bold text-white text-base mt-1">
                        {qrDecoded.payeeName || 'Not specified'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/20">
                      <p className="text-slate-400 text-xs uppercase tracking-wider">
                        {t.check.qrUpiId}
                      </p>
                      <p className="font-mono font-bold text-cyan-300 text-base break-all mt-1">
                        {qrDecoded.payeeAddress || 'Not specified'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/20">
                      <p className="text-slate-400 text-xs uppercase tracking-wider">
                        {t.check.qrAmount}
                      </p>
                      <p className="font-bold text-amber-300 text-base mt-1">
                        {qrDecoded.amount ? `₹${qrDecoded.amount}` : 'Open / Not fixed'}
                      </p>
                    </div>
                    {qrDecoded.note && (
                      <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/20">
                        <p className="text-slate-400 text-xs uppercase tracking-wider">
                          {t.check.qrNote}
                        </p>
                        <p className="font-semibold text-slate-200 mt-1">{qrDecoded.note}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#071024] border border-sky-400/20 font-mono text-sm text-slate-200 break-all">
                    {qrDecoded.rawText}
                  </div>
                )}

                {qrDecoded.linkCheck && (
                  <div className="rounded-xl bg-[#071024] border border-sky-400/25 p-4 space-y-2">
                    <p className="font-bold text-cyan-300">
                      {t.risk[qrDecoded.linkCheck.riskLevel]}
                    </p>
                    <ul className="list-disc pl-5 text-sm text-slate-200 space-y-1">
                      {qrDecoded.linkCheck.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: LINK & UPI CHECKER */}
      {checkSubTab === 'link-upi' && (
        <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
              <Link2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {t.check.linkTitle}
            </h2>
          </div>

          <div className="cyber-subpanel rounded-2xl border-cyan-400/30 p-4 text-sm sm:text-base text-slate-200 leading-relaxed">
            {t.check.linkWarning}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder={t.check.linkPlaceholder}
              className="cyber-input flex-1 rounded-2xl px-4 py-3.5"
            />
            <button
              type="button"
              onClick={handleLinkInspect}
              className="btn-cyber btn-cyber-primary px-6 py-3.5 rounded-2xl font-black"
            >
              {t.check.linkCheckBtn}
            </button>
          </div>

          {linkResult && linkResult.normalizedInput && (
            <div
              className={`rounded-2xl border-2 p-5 space-y-4 ${
                linkResult.riskLevel === 'high_risk'
                  ? 'border-red-500/75 bg-gradient-to-br from-red-950/45 to-[#080d1e]/95'
                  : linkResult.riskLevel === 'be_careful'
                    ? 'border-amber-400/70 bg-gradient-to-br from-amber-950/35 to-[#080d1e]/95'
                    : 'border-sky-400/45 bg-gradient-to-br from-[#0e1b38]/85 to-[#070d1e]/95'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-sm font-black bg-[#050b1a] border border-sky-400/35 text-white">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  {t.risk[linkResult.riskLevel]}
                </span>
                <span className="text-xs font-mono text-slate-400 break-all">
                  {linkResult.normalizedInput}
                </span>
              </div>

              {linkResult.flags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {linkResult.flags.map((f) => (
                    <span
                      key={f}
                      className="px-3 py-1 rounded-lg bg-[#050b1a] border border-amber-400/30 text-sm font-semibold text-amber-200"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              )}

              <ul className="list-disc pl-5 space-y-1.5 text-slate-100 leading-relaxed">
                {linkResult.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>

              <div className="space-y-1.5 pt-1 text-sm text-slate-300">
                {linkResult.nextSteps.map((s, i) => (
                  <p key={i}>• {s}</p>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <ConsentModal
        open={textConsentOpen}
        previewText={maskSensitiveInfo(messageText, extraSecrets)}
        onCancel={() => setTextConsentOpen(false)}
        onConfirm={runGeminiTextAnalysis}
      />

      <ConsentModal
        open={imageConsentOpen}
        previewText="Redacted screenshot image (JPEG)"
        onCancel={() => setImageConsentOpen(false)}
        onConfirm={runGeminiImageAnalysis}
      />
    </div>
  );
};

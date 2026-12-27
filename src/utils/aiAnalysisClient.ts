import type {
  CombinedAssessment,
  ComplaintDraft,
  FiveQuestionsState,
  GeminiAssessmentResult,
  Language,
} from '../types/cyber';
import {
  evaluateDeterministicRisk,
  maskSensitiveInfo,
  maxRiskLevel,
} from './riskEngine';

const BACKEND_MAX_TEXT_CHARS = 3500;
const FRONTEND_TIMEOUT_MS = 22_000;

export const EMPTY_FIVE_QUESTIONS: FiveQuestionsState = {
  unexpectedContact: false,
  urgencyOrFear: false,
  askedForSecrecy: false,
  claimedAuthority: false,
  askedMoneyOrSensitive: false,
};

/**
 * Assembles the full Complaint Kit content (including any saved Live Call Guard
 * transcript in evidenceNotes) so both deterministic rules and optional AI see
 * the complete context.
 */
export function buildComplaintAnalysisText(draft: ComplaintDraft): string {
  const sections: string[] = [];

  if (draft.description.trim()) {
    sections.push(`Incident Description:\n${draft.description.trim()}`);
  }
  if (draft.evidenceNotes.trim()) {
    sections.push(`Evidence & Saved Transcript:\n${draft.evidenceNotes.trim()}`);
  }
  if (draft.suspectHandleOrPhone.trim()) {
    sections.push(`Suspect Contact / UPI: ${draft.suspectHandleOrPhone.trim()}`);
  }
  if (draft.timeline.length > 0) {
    const timelineLines = draft.timeline
      .map((entry) => `${entry.time ? `${entry.time}: ` : ''}${entry.event}`.trim())
      .filter(Boolean);
    if (timelineLines.length > 0) {
      sections.push(`Timeline:\n${timelineLines.join('\n')}`);
    }
  }

  return sections.join('\n\n').trim();
}

export function prepareMaskedTextForBackend(rawText: string, extraSecrets: string[] = []): string {
  const masked = maskSensitiveInfo(rawText, extraSecrets).trim();
  if (masked.length <= BACKEND_MAX_TEXT_CHARS) return masked;
  return masked.slice(0, BACKEND_MAX_TEXT_CHARS);
}

function isValidGeminiPayload(data: unknown): data is GeminiAssessmentResult {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  const validLevel =
    obj.risk_level === 'high_risk' ||
    obj.risk_level === 'be_careful' ||
    obj.risk_level === 'no_known_warning_signs';
  return (
    validLevel &&
    typeof obj.pattern === 'string' &&
    obj.pattern.trim().length > 0 &&
    Array.isArray(obj.reasons) &&
    obj.reasons.length > 0 &&
    Array.isArray(obj.next_steps) &&
    obj.next_steps.length > 0
  );
}

async function callAnalyzeEndpoint(
  payload: Record<string, unknown>,
  language: Language,
  unavailableNote: string,
  fetchImpl: typeof fetch,
): Promise<
  | { ok: true; data: GeminiAssessmentResult }
  | { ok: false; statusKind: 'unavailable' | 'error'; message: string }
> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), FRONTEND_TIMEOUT_MS);

  try {
    const resp = await fetchImpl('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawBody = await resp.text();
    let parsed: unknown = null;
    if (rawBody.trim()) {
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        parsed = null;
      }
    }

    if (!resp.ok || !isValidGeminiPayload(parsed)) {
      const serverMsg =
        parsed &&
        typeof parsed === 'object' &&
        'message' in parsed &&
        typeof (parsed as { message?: unknown }).message === 'string'
          ? (parsed as { message: string }).message
          : unavailableNote;

      return {
        ok: false,
        statusKind: resp.status === 503 || resp.status === 504 ? 'unavailable' : 'error',
        message: serverMsg,
      };
    }

    return { ok: true, data: parsed };
  } catch (err: unknown) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    const timeoutMsg =
      language === 'hi'
        ? 'Gemini AI अनुरोध का समय समाप्त हो गया। स्थानीय नियम-आधारित सुरक्षा सक्रिय है।'
        : 'Gemini AI request timed out. Deterministic local safety checks remain active.';
    return {
      ok: false,
      statusKind: 'unavailable',
      message: aborted ? timeoutMsg : unavailableNote,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export interface CombinedAnalysisOptions {
  rawText: string;
  language: Language;
  questions?: FiveQuestionsState;
  extraSecrets?: string[];
  unavailableNote: string;
  fetchImpl?: typeof fetch;
}

/**
 * Runs deterministic evaluation first, then sends masked text to `/api/analyze`
 * with explicit user consent. Guarantees:
 * - Deterministic results are always preserved if Gemini fails or is unavailable.
 * - Gemini can never downgrade a deterministic risk level.
 * - Non-JSON responses, timeouts, and network errors surface clear errors.
 */
export async function runCombinedTextAnalysis({
  rawText,
  language,
  questions = EMPTY_FIVE_QUESTIONS,
  extraSecrets = [],
  unavailableNote,
  fetchImpl = fetch,
}: CombinedAnalysisOptions): Promise<CombinedAssessment> {
  const det = evaluateDeterministicRisk(rawText, questions, language);
  const masked = prepareMaskedTextForBackend(rawText, extraSecrets);
  const timestamp = new Date().toISOString();

  if (!masked) {
    return {
      finalRiskLevel: det.riskLevel,
      deterministic: det,
      geminiStatus: 'error',
      geminiError: unavailableNote,
      maskedPreview: '',
      timestamp,
    };
  }

  const res = await callAnalyzeEndpoint(
    {
      mode: 'text',
      language,
      text: masked,
      consentGranted: true,
    },
    language,
    unavailableNote,
    fetchImpl,
  );

  if (!res.ok) {
    return {
      finalRiskLevel: det.riskLevel,
      deterministic: det,
      geminiStatus: res.statusKind,
      geminiError: res.message,
      maskedPreview: masked,
      timestamp,
    };
  }

  // Highest detected risk ALWAYS wins: AI can never downgrade deterministic warnings
  return {
    finalRiskLevel: maxRiskLevel(det.riskLevel, res.data.risk_level),
    deterministic: det,
    gemini: res.data,
    geminiStatus: 'success',
    maskedPreview: masked,
    timestamp,
  };
}

export interface CombinedImageAnalysisOptions {
  imageBase64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  language: Language;
  unavailableNote: string;
  fetchImpl?: typeof fetch;
}

export async function runCombinedImageAnalysis({
  imageBase64,
  mimeType,
  language,
  unavailableNote,
  fetchImpl = fetch,
}: CombinedImageAnalysisOptions): Promise<CombinedAssessment> {
  const baselineDet = evaluateDeterministicRisk(
    '',
    {
      ...EMPTY_FIVE_QUESTIONS,
      unexpectedContact: true,
    },
    language,
  );
  const timestamp = new Date().toISOString();

  const res = await callAnalyzeEndpoint(
    {
      mode: 'image',
      language,
      imageBase64,
      mimeType,
      consentGranted: true,
    },
    language,
    unavailableNote,
    fetchImpl,
  );

  if (!res.ok) {
    return {
      finalRiskLevel: baselineDet.riskLevel,
      deterministic: baselineDet,
      geminiStatus: res.statusKind,
      geminiError: res.message,
      maskedPreview: '[Redacted Screenshot]',
      timestamp,
    };
  }

  return {
    finalRiskLevel: maxRiskLevel(baselineDet.riskLevel, res.data.risk_level),
    deterministic: baselineDet,
    gemini: res.data,
    geminiStatus: 'success',
    maskedPreview: '[Redacted Screenshot]',
    timestamp,
  };
}

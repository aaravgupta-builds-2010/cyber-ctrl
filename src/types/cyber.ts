export type Language = 'en' | 'hi';

export type MainTab = 'home' | 'check' | 'live-guard' | 'family' | 'more';

export type CheckSubTab = 'message' | 'screenshot-qr' | 'link-upi';

export type MoreSubView = 'menu' | 'drill' | 'complaint' | 'awareness' | 'privacy' | 'settings';

export type RiskLevel = 'high_risk' | 'be_careful' | 'no_known_warning_signs';

export interface FiveQuestionsState {
  unexpectedContact: boolean;
  urgencyOrFear: boolean;
  askedForSecrecy: boolean;
  claimedAuthority: boolean;
  askedMoneyOrSensitive: boolean;
}

export interface DeterministicAssessment {
  riskLevel: RiskLevel;
  patterns: string[];
  reasons: string[];
  nextSteps: string[];
  matchedRuleIds: string[];
  mandatoryHighRiskTriggered: boolean;
}

export interface GeminiAssessmentResult {
  risk_level: RiskLevel;
  pattern: string;
  reasons: string[];
  next_steps: string[];
}

export interface CombinedAssessment {
  finalRiskLevel: RiskLevel;
  deterministic: DeterministicAssessment;
  gemini?: GeminiAssessmentResult;
  geminiStatus: 'not_requested' | 'success' | 'error' | 'unavailable';
  geminiError?: string;
  maskedPreview: string;
  timestamp: string;
}

export interface TrustedContact {
  id: string;
  name: string;
  relation: string;
  phone: string; // E.164 e.g. +919876543210
}

export interface SafeWordConfig {
  question: string;
  secretWord: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  kdfSalt: string | null;
  kdfIterations: number;
}

export interface DrillProgress {
  completedIds: string[];
  totalPoints: number;
  badges: string[];
  answers: Record<string, { selectedIndex: number; correct: boolean }>;
}

export interface TimelineEntry {
  id: string;
  time: string;
  event: string;
}

export interface ComplaintDraft {
  incidentDateTime: string;
  amountInvolved: string;
  transactionId: string;
  suspectHandleOrPhone: string;
  description: string;
  evidenceNotes: string;
  timeline: TimelineEntry[];
  updatedAt: string;
}

export interface ProtectionStats {
  totalChecks: number;
  highRiskCount: number;
  beCarefulCount: number;
  noWarningSignsCount: number;
  lastCheckAt: string | null;
}

export interface AppSettings {
  language: Language;
  voiceLanguage: 'en-IN' | 'hi-IN';
  seniorMode: boolean;
  effectsOff: boolean;
}

export interface LinkUpiAnalysis {
  inputType: 'url' | 'upi' | 'unknown';
  normalizedInput: string;
  riskLevel: RiskLevel;
  flags: string[];
  reasons: string[];
  nextSteps: string[];
  details: {
    domain?: string;
    isShortener?: boolean;
    isRawIp?: boolean;
    isPunycode?: boolean;
    lookalikeBrand?: string;
    hasAtSymbol?: boolean;
    isHttpOnly?: boolean;
    upiHandle?: string;
    upiProvider?: string;
  };
}

export interface DecodedQrUpi {
  rawText: string;
  isUpiUri: boolean;
  payeeAddress?: string; // pa
  payeeName?: string; // pn
  amount?: string; // am
  currency?: string; // cu
  note?: string; // tn
  merchantCode?: string; // mc
  isUrl: boolean;
  linkCheck?: LinkUpiAnalysis;
}

export interface CallGuardMatch {
  ruleId: string;
  category: string;
  matchedPhrase: string;
  severity: 'high_risk' | 'be_careful';
  timestamp: string;
}

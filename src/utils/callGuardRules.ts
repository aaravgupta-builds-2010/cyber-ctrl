import type { CallGuardMatch, Language } from '../types/cyber';
import { evaluateContextualScamSignals } from './scamPatterns';

interface CallGuardRule {
  id: string;
  severity: 'high_risk' | 'be_careful';
  categoryEn: string;
  categoryHi: string;
  pattern: RegExp;
}

/**
 * Deterministic English, Hindi, and Hinglish live-call phrase detector.
 * Works completely offline without Gemini.
 */
export const CALL_GUARD_RULES: CallGuardRule[] = [
  {
    id: 'cg_digital_arrest',
    severity: 'high_risk',
    categoryEn: 'Digital Arrest Threat',
    categoryHi: 'डिजिटल अरेस्ट की धमकी',
    pattern:
      /\b(digital\s*arrest|under\s*digital\s*house\s*arrest|digital\s*custody|arrest\s*warrant|non[\s-]?bailable\s*warrant)\b|डिजिटल\s*अरेस्ट|गिरफ्तारी\s*वारंट|अरेस्ट\s*वारंट/i,
  },
  {
    id: 'cg_authority_impersonation',
    severity: 'high_risk',
    categoryEn: 'CBI / Police / Customs Threat',
    categoryHi: 'CBI / पुलिस / कस्टम्स की धमकी',
    pattern:
      /\b(cbi\s*(officer|headquarters|case)|crime\s*branch|ncb|narcotics|customs\s*(officer|department|parcel)|enforcement\s*directorate|police\s*case|fir\s*registered|money\s*laundering|drugs\s*in\s*(your\s*)?parcel|trai\s*disconnect)\b|सीबीआई|क्राइम\s*ब्रांच|पुलिस\s*केस|कस्टम्स|पार्सल\s*में\s*ड्रग्स|एफआईआर/i,
  },
  {
    id: 'cg_secrecy_isolation',
    severity: 'high_risk',
    categoryEn: 'Secrecy / Stay on Call Demand',
    categoryHi: 'बात छुपाने / कॉल न काटने का दबाव',
    pattern:
      /\b(do\s*not\s*tell\s*anyone|don't\s*tell\s*anyone|keep\s*it\s*secret|don't\s*hang\s*up|stay\s*on\s*(the\s*)?call|do\s*not\s*cut\s*(the\s*)?call|mat\s*batana|kisi\s*ko\s*mat\s*batao|call\s*mat\s*kaatna|phone\s*mat\s*rakhna|chup\s*raho)\b|किसी\s*को\s*मत\s*बता|कॉल\s*मत\s*काट|फोन\s*मत\s*रख/i,
  },
  {
    id: 'cg_otp_sharing',
    severity: 'high_risk',
    categoryEn: 'OTP / PIN Request',
    categoryHi: 'OTP या PIN पूछना',
    pattern:
      /\b(share\s*(your\s*)?otp|tell\s*(me\s*)?(the\s*)?otp|read\s*(the\s*)?otp|otp\s*batao|otp\s*bataiye|otp\s*do|pin\s*batao|upi\s*pin|cvv\s*number|verification\s*code\s*batao)\b|ओटीपी\s*(बता|भेज|दो)|पिन\s*बता/i,
  },
  {
    id: 'cg_remote_app_screen_share',
    severity: 'high_risk',
    categoryEn: 'Screen Share / Remote App Install',
    categoryHi: 'स्क्रीन शेयर / ऐप इंस्टॉल करने को कहना',
    pattern:
      /\b(install\s*(this|the)\s*app|download\s*(anydesk|teamviewer|quicksupport|rustdesk)|anydesk|teamviewer|rustdesk|share\s*(your\s*)?screen|screen\s*share\s*karo|screen\s*share\s*kijiye|app\s*install\s*karo)\b|ऐप\s*(इंस्टॉल|डाउनलोड)\s*करो|स्क्रीन\s*शेयर\s*करो/i,
  },
  {
    id: 'cg_safe_account_transfer',
    severity: 'high_risk',
    categoryEn: 'Transfer to "Safe Account"',
    categoryHi: '"सेफ अकाउंट" में पैसे ट्रांसफर',
    pattern:
      /\b(transfer\s*(money|funds|amount)\s*(to\s*)?(a\s*)?(safe|rbi|reserve|verification|government|secret)\s*account|safe\s*account\s*mein\s*bhejo|rbi\s*account\s*mein\s*transfer|verification\s*payment|paise\s*transfer\s*karo)\b|सुरक्षित\s*खाते\s*में\s*भेज|आरबीआई\s*अकाउंट\s*में\s*पैसे/i,
  },
];

export function matchCallGuardTranscript(
  transcript: string,
  language: Language = 'en',
): CallGuardMatch[] {
  const clean = transcript.trim();
  if (!clean) return [];

  const matches: CallGuardMatch[] = [];
  const now = new Date().toISOString();

  const contextual = evaluateContextualScamSignals(clean);
  if (contextual.matched && contextual.severity !== 'no_known_warning_signs') {
    matches.push({
      ruleId:
        contextual.severity === 'high_risk'
          ? 'cg_bank_fee_freeze_scam'
          : 'cg_verify_account_kyc',
      category:
        contextual.severity === 'high_risk'
          ? language === 'hi'
            ? 'नकली बैंक / सेवा शुल्क व खाता फ्रीज धमकी'
            : 'Bank / Service Impersonation Fee & Freeze Threat'
          : language === 'hi'
            ? 'खाता सत्यापन / KYC दबाव'
            : 'Account Verification / KYC Pressure',
      matchedPhrase: contextual.matchedPhrase,
      severity: contextual.severity,
      timestamp: now,
    });
  }

  for (const rule of CALL_GUARD_RULES) {
    const found = clean.match(rule.pattern);
    if (found) {
      matches.push({
        ruleId: rule.id,
        category: language === 'hi' ? rule.categoryHi : rule.categoryEn,
        matchedPhrase: found[0],
        severity: rule.severity,
        timestamp: now,
      });
    }
  }

  return matches;
}

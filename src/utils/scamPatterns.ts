import type { RiskLevel } from '../types/cyber';

export interface ContextualScamSignals {
  impersonation: boolean;
  feeOrPaymentDemand: boolean;
  disconnectionOrFreezeThreat: boolean;
  urgencyOrCoercion: boolean;
  kycOrVerificationLure: boolean;
}

export interface ContextualScamMatch {
  matched: boolean;
  severity: RiskLevel;
  signals: ContextualScamSignals;
  matchedPhrase: string;
}

// Claims to represent or call from a bank, card/KYC/fraud department, RBI/NPCI, or utility support.
// Excludes first/second-person possessive phrases like "from my bank account" or physical "bank branch".
const IMPERSONATION_PATTERN =
  /\b(?:(?:i\s*(?:am|'m)|we\s*(?:are|'re)|this\s+is|calling|speaking|call|alert|notice)\s+(?:from|on\s+behalf\s+of)\s+(?!my\b|your\b|our\b|their\b)(?:[a-z0-9&.'-]+\s+){0,3}(?:bank|banking|credit\s*card|debit\s*card|card|kyc|upi|npci|rbi|telecom|electricity|power)\b|from\s+(?!my\b|your\b|the\b|a\b|an\b|this\b|that\b)(?:[a-z0-9&.'-]{2,20}\s+){1,3}bank\b(?!\s+(?:account|statement|branch|balance))|\b(?:bank|kyc|card|fraud|verification|compliance)\s+(?:official|officer|manager|representative|executive|agent|department|security|fraud\s*(?:team|cell|desk|department)|kyc\s*(?:team|cell|desk|department)|verification\s*(?:team|desk|department)|customer\s*(?:care|support)|head\s*office)\b|(?:[a-z0-9&.'-]+\s+){0,2}(?:bank|kyc|card|department)\s+se\s+(?:bol|call|baat)\b)\b|बैंक\s*(?:से\s*बोल|से\s*बात|अधिकारी|मैनेजर|कर्मचारी|प्रतिनिधि|कस्टमर\s*केयर|केवाईसी\s*विभाग|धोखाधड़ी\s*विभाग|की\s*तरफ\s*से)|केवाईसी\s*(?:टीम|विभाग)|कार्ड\s*विभाग/i;

// Coerced payments, upfront/continuation/maintenance/service fees, or explicit pay commands with amounts.
// Deliberately ignores benign questions ("what is the annual fee") and past passive deductions ("deducted ₹200").
const FEE_OR_PAYMENT_DEMAND_PATTERN =
  /\b(?:(?:account|card|kyc|service|sim|banking)?\s*(?:continuation|reactivation|activation|reinstatement|regularis(?:ation)|regulariz(?:ation)|unblock(?:ing)?|unfreez(?:e|ing)|clearance|verification|anti[\s-]?fraud|hold[\s-]?release|non[\s-]?suspension)\s*(?:fee|fees|charge|charges|deposit|payment)|(?:you\s*(?:have\s*to|must|need\s*to|are\s*required\s*to|will\s*have\s*to)|required\s+to|mandatory\s+to)\s*(?:pay|send|transfer|deposit|clear|remit|settle)|(?:pay|send|transfer|deposit|remit|clear)\s+(?:a\s+|an\s+|the\s+|your\s+)?(?:(?:rs\.?|inr|₹|\$)\s*[\d,]+(?:\.\d+)?|[\d,]+\s*(?:rupees?|rs\.?|inr|rupaye)|(?:continuation|maintenance|service|kyc|processing|advance|penalty|verification|reactivation|activation)\s*(?:fee|fees|charges?|amount|deposit))|(?:rs\.?|inr|₹|\$)\s*[\d,]+(?:\.\d+)?\s*(?:as\s+(?:an?\s+)?|for\s+(?:the\s+)?)?(?:[a-z]+\s+){0,2}(?:fee|fees|charge|charges|deposit|penalty)|(?:fee|fees|charge|charges|paise|rupaye|amount)\s*(?:pay|jama|bhej(?:na|ni|ne|o)?|transfer|den[ai])\s*(?:karo|kijiye|karein|hoga|hogi|honge|padega|padegi)|(?:pay|jama|bhej(?:o|na)|transfer)\s*(?:karo|kijiye|karein)\s*(?:rs\.?|inr|₹)?\s*[\d,]+)\b|(?:खाता|अकाउंट|सेवा)\s*(?:चालू|जारी|एक्टिव|अनलॉक|अनफ्रीज|बचाने)\s*(?:रखने\s*)?(?:के\s*लिए\s*)?(?:शुल्क|फीस|चार्ज|पैसे|रुपये)|(?:शुल्क|फीस|चार्ज|जुर्माना|रुपये|पैसे|₹\s*[\d,]+)\s*(?:देना|देनी|जमा\s*कर(?:ना|नी|ें|ो)|भेज(?:ना|नी|ें|ो)|ट्रांसफर\s*कर(?:ें|ो|ना)|चुकाना)|एडवांस\s*फीस|कंटिन्यूएशन\s*फीस|मेंटेनेंस\s*(?:फीस|शुल्क)|सर्विस\s*(?:फीस|शुल्क)/i;

// Threats of freezing, blocking, suspending, deactivating, closing, or disconnecting accounts/services.
const DISCONNECTION_OR_FREEZE_THREAT_PATTERN =
  /\b(?:(?:your|the)?\s*(?:bank\s*)?(?:account|a\/c|card|debit\s*card|credit\s*card|netbanking|upi|kyc|sim|number|connection|power|electricity|service)\s*(?:will\s*be|would\s*be|shall\s*be|is\s*going\s*to\s*be|is\s*about\s*to\s*be|may\s*be|gets?|has\s*been|is)?\s*(?:(?:temporarily|permanently|immediately|already|now)\s+)?(?:frozen|freeze|blocked|block|suspended|suspend|deactivated|deactivate|terminated|closed|disconnected|disconnect|restricted|put\s*on\s*hold|locked)|(?:freeze|block|suspend|deactivate|terminate|close|disconnect|lock)\s+(?:your\s+)?(?:bank\s*)?(?:account|a\/c|card|upi|kyc|sim|service|connection)|(?:otherwise|or\s*else|failing\s*which|unless\s*(?:you|it\s*is))\b.{0,50}\b(?:frozen|freeze|blocked|block|suspended|suspend|deactivated|closed|disconnected|deactivation|hold|locked)|(?:avoid|prevent|stop)\s+(?:account\s+|card\s+|service\s+)?(?:freezing|freeze|blocking|block|suspension|deactivation|closure|disconnection)|(?:khata|account|a\/c|card|kyc|sim|upi|service|bijli|connection)\s*(?:freeze|band|block|suspend|deactivate|close|disconnect|hold)\s*(?:ho\s*jayega|ho\s*jaega|kar\s*diya\s*jayega|kar\s*denge|ho\s*sakta\s*hai)|(?:warna|nahi\s*toh?|varna)\b.{0,50}\b(?:freeze|band|block|suspend|deactivate|close)|khata\s*(?:freeze|band|block)\s*ho\s*jayega)\b|(?:खाता|अकाउंट|कार्ड|केवाईसी|सिम|यूपीआई|सेवा|कनेक्शन)\s*(?:फ्रीज|बंद|ब्लॉक|निलंबित|सस्पेंड|रद्द|निष्क्रिय)\s*(?:हो\s*जाएगा|कर\s*दिया\s*जाएगा|कर\s*देंगे|हो\s*सकता\s*है)|(?:वरना|नहीं\s*तो|अन्यथा).{0,50}(?:फ्रीज|बंद|ब्लॉक|निलंबित|सस्पेंड|रद्द)/i;

// Artificial time pressure, final warning framing, or secrecy demands.
const URGENCY_OR_COERCION_PATTERN =
  /\b(?:urgent(?:ly)?|immediately|right\s*now|right\s*away|within\s*\d+\s*(?:min(?:ute)?s?|hours?|hrs?)|today\s*only|tonight|last\s*(?:chance|warning|notice)|final\s*(?:notice|warning)|before\s*(?:midnight|eod|\d+\s*(?:am|pm))|do\s*not\s*(?:tell|inform)|don't\s*(?:tell|inform)|stay\s*on\s*(?:the\s*)?call|don't\s*hang\s*up|abhi|turant|jaldi|fauran|aaj\s*hi|sirf\s*\d+\s*(?:minute|ghante)|aakhri\s*mauka|kisi\s*ko\s*mat\s*bata(?:na|o)|call\s*mat\s*kaat(?:na|o))\b|तुरंत|अभी\s*के\s*अभी|फौरन|जल्दी\s*करें|अंतिम\s*चेतावनी|आखिरी\s*मौका|\d+\s*(?:मिनट|घंटे)\s*(?:में|के\s*अंदर)|किसी\s*को\s*मत\s*बता|कॉल\s*मत\s*काट/i;

// Unsolicited KYC / re-verification / account update lures.
const KYC_OR_VERIFICATION_LURE_PATTERN =
  /\b(?:kyc\s*(?:update|pending|expired?|incomplete|verification|suspended|re-?verification|karwa(?:na|o|iye)?|complete\s*karo)|update\s*(?:your\s*)?(?:kyc|pan|aadhaar|bank\s*details)|verify\s*(?:your\s*)?(?:bank\s*)?(?:account|kyc|card)\s*(?:immediately|now|here|today))\b|केवाईसी\s*(?:अपडेट|पेंडिंग|अधूरी|समाप्त|सत्यापन|करवा)|खाता\s*(?:सत्यापित|वेरीफाई)\s*करें/i;

/**
 * Generalised, multi-signal contextual detector for bank/service impersonation,
 * unexpected continuation/maintenance/service fees, payment demands, KYC pressure,
 * urgency, and account-freezing / disconnection threats across EN, HI, and Hinglish.
 */
export function evaluateContextualScamSignals(text: string): ContextualScamMatch {
  const clean = text.trim();
  const emptySignals: ContextualScamSignals = {
    impersonation: false,
    feeOrPaymentDemand: false,
    disconnectionOrFreezeThreat: false,
    urgencyOrCoercion: false,
    kycOrVerificationLure: false,
  };

  if (!clean) {
    return {
      matched: false,
      severity: 'no_known_warning_signs',
      signals: emptySignals,
      matchedPhrase: '',
    };
  }

  const impMatch = clean.match(IMPERSONATION_PATTERN);
  const feeMatch = clean.match(FEE_OR_PAYMENT_DEMAND_PATTERN);
  const freezeMatch = clean.match(DISCONNECTION_OR_FREEZE_THREAT_PATTERN);
  const urgencyMatch = clean.match(URGENCY_OR_COERCION_PATTERN);
  const kycMatch = clean.match(KYC_OR_VERIFICATION_LURE_PATTERN);

  const signals: ContextualScamSignals = {
    impersonation: Boolean(impMatch),
    feeOrPaymentDemand: Boolean(feeMatch),
    disconnectionOrFreezeThreat: Boolean(freezeMatch),
    urgencyOrCoercion: Boolean(urgencyMatch),
    kycOrVerificationLure: Boolean(kycMatch),
  };

  const parts = [
    impMatch?.[0],
    feeMatch?.[0],
    freezeMatch?.[0],
    urgencyMatch?.[0],
    kycMatch?.[0],
  ].filter((v): v is string => Boolean(v));

  const matchedPhrase = parts.slice(0, 3).join(' / ');

  // High-Risk Combinations:
  // 1) Bank/department impersonation + coerced fee/payment demand
  // 2) Coerced fee/payment demand + account-freeze / service-disconnection threat
  // 3) Bank/department impersonation + freeze/disconnection threat + urgency or KYC pressure
  if (
    (signals.impersonation && signals.feeOrPaymentDemand) ||
    (signals.feeOrPaymentDemand && signals.disconnectionOrFreezeThreat) ||
    (signals.impersonation &&
      signals.disconnectionOrFreezeThreat &&
      (signals.urgencyOrCoercion || signals.kycOrVerificationLure))
  ) {
    return {
      matched: true,
      severity: 'high_risk',
      signals,
      matchedPhrase,
    };
  }

  // Borderline / Single-threat warning (verify independently, never high-risk without corroboration)
  if (signals.disconnectionOrFreezeThreat || signals.kycOrVerificationLure) {
    return {
      matched: true,
      severity: 'be_careful',
      signals,
      matchedPhrase,
    };
  }

  return {
    matched: false,
    severity: 'no_known_warning_signs',
    signals,
    matchedPhrase: '',
  };
}

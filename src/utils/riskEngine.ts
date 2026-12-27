import type {
  DeterministicAssessment,
  FiveQuestionsState,
  Language,
  RiskLevel,
} from '../types/cyber';
import { analyzeLinkOrUpi } from './linkUpiChecker';
import { evaluateContextualScamSignals } from './scamPatterns';

const RISK_RANK: Record<RiskLevel, number> = {
  no_known_warning_signs: 0,
  be_careful: 1,
  high_risk: 2,
};

export function maxRiskLevel(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_RANK[a] >= RISK_RANK[b] ? a : b;
}

/**
 * Masks sensitive personal, banking, and family safe-word data before any optional AI call
 * or WhatsApp alert generation.
 */
export function maskSensitiveInfo(input: string, extraSecrets: string[] = []): string {
  let masked = input;

  // Mask configured Family Safe Words / secrets case-insensitively
  for (const secret of extraSecrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 2) {
      const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      masked = masked.replace(new RegExp(escaped, 'gi'), '[SAFE_WORD_REDACTED]');
    }
  }

  // Mask PAN-like identifiers (ABCDE1234F)
  masked = masked.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, '[PAN_REDACTED]');

  // Mask Aadhaar / long account / card numbers (8 to 19 digits, allowing spaces/dashes)
  masked = masked.replace(/\b(?:\d[ -]?){8,19}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length < 8) return match;
    return `[NUM_REDACTED_${digits.slice(-2)}]`;
  });

  // Mask 4-8 digit OTPs/PINs near OTP/PIN/CVV context (even with connecting words like "is" or "number")
  masked = masked.replace(
    /\b(otp|pin|cvv|mpin|code|passcode|ओटीपी)\b((?:\s+(?:is|no\.?|number|है))?[\s:=-]*)(\d{3,8})\b/gi,
    '$1$2[CODE_REDACTED]',
  );

  // Mask email addresses
  masked = masked.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]');

  // Mask UPI IDs partially (keep handle hint, hide username)
  masked = masked.replace(/\b([a-zA-Z0-9._-]{2,})@([a-zA-Z0-9.-]{2,})\b/g, '***@$2');

  return masked;
}

interface RuleDefinition {
  id: string;
  mandatoryHighRisk?: boolean;
  severity: RiskLevel;
  pattern: RegExp;
  labelEn: string;
  labelHi: string;
  reasonEn: string;
  reasonHi: string;
}

const DETERMINISTIC_RULES: RuleDefinition[] = [
  {
    id: 'otp_or_pin_request',
    mandatoryHighRisk: true,
    severity: 'high_risk',
    pattern:
      /\b(otp|one[\s-]?time[\s-]?password|upi[\s-]?pin|mpin|atm[\s-]?pin|cvv|card[\s-]?pin)\b|ओटीपी|यूपीआई\s*पिन|पिन\s*बता/i,
    labelEn: 'OTP / PIN Request',
    labelHi: 'OTP या PIN की मांग',
    reasonEn: 'Asks for an OTP, PIN, or CVV. Banks and police NEVER ask for these.',
    reasonHi: 'इसमें OTP, PIN या CVV मांगा गया है। बैंक या पुलिस कभी भी यह नहीं मांगते।',
  },
  {
    id: 'screen_share_remote_app',
    mandatoryHighRisk: true,
    severity: 'high_risk',
    pattern:
      /\b(anydesk|teamviewer|quicksupport|rustdesk|airdroid|screen[\s-]?shar(e|ing)|remote[\s-]?access|apk\s*install|install\s+this\s+app)\b|स्क्रीन\s*शेयर|ऐप\s*डाउनलोड/i,
    labelEn: 'Screen Sharing / Remote Control',
    labelHi: 'स्क्रीन शेयर / रिमोट ऐप',
    reasonEn: 'Asks to share your screen or install remote-control/APK apps that expose your banking apps.',
    reasonHi: 'स्क्रीन शेयर करने या अनजान/रिमोट ऐप इंस्टॉल करने को कहा गया है जिससे आपका फोन हैक हो सकता है।',
  },
  {
    id: 'digital_arrest_authority_threat',
    mandatoryHighRisk: true,
    severity: 'high_risk',
    pattern:
      /\b(digital[\s-]?arrest|arrest[\s-]?warrant|cbi|ncb|enforcement[\s-]?directorate|cyber[\s-]?crime[\s-]?branch|narcotics|money[\s-]?laundering|trai\s+disconnect|parcel\s+(seized|held)|customs\s+officer|video\s+interrogation|skype\s+call\s+police)\b|डिजिटल\s*अरेस्ट|गिरफ्तारी\s*वारंट|सीबीआई|नारकोटिक्स|कस्टम्स|पार्सल\s*जब्त/i,
    labelEn: 'Digital Arrest / Law Enforcement Threat',
    labelHi: 'डिजिटल अरेस्ट / पुलिस-सीबीआई धमकी',
    reasonEn: 'Threatens arrest, police/CBI/customs action, or seized parcels. "Digital arrest" does not exist in law.',
    reasonHi: 'पुलिस, सीबीआई, कस्टम्स या डिजिटल अरेस्ट की धमकी दी गई है। कानून में "डिजिटल अरेस्ट" जैसा कुछ नहीं होता।',
  },
  {
    id: 'safe_account_transfer',
    mandatoryHighRisk: true,
    severity: 'high_risk',
    pattern:
      /\b(safe[\s-]?account|rbi[\s-]?account|reserve[\s-]?account|escrow[\s-]?verification|transfer\s+for\s+verification|refundable\s+security\s+deposit)\b|सुरक्षित\s*खाते|आरबीआई\s*खाते|जांच\s*के\s*लिए\s*पैसे/i,
    labelEn: 'Fake "Safe Account" Transfer',
    labelHi: 'नकली "सेफ अकाउंट" में ट्रांसफर',
    reasonEn: 'Asks you to move money to a "safe" or "RBI verification" account. This is a classic theft tactic.',
    reasonHi: 'जांच या सुरक्षा के नाम पर किसी "सेफ अकाउंट" में पैसे भेजने को कहा गया है। यह ठगी का तरीका है।',
  },
  {
    id: 'refund_qr_collect',
    severity: 'high_risk',
    pattern:
      /\b(scan\s*(the\s*)?qr\s*(to\s*)?(receive|get|claim)|enter\s*(upi\s*)?pin\s*(to\s*)?(receive|get)|accept\s+request\s+to\s+receive|refund\s+qr)\b|पैसे\s*(पाने|लेने)\s*के\s*लिए\s*(qr|क्यूआर|पिन)/i,
    labelEn: 'Refund QR / PIN-to-Receive Trap',
    labelHi: 'रिफंड QR / पैसे पाने का झांसा',
    reasonEn: 'Claims you must scan a QR or enter your PIN to receive money. You NEVER enter a PIN to receive funds.',
    reasonHi: 'पैसे पाने के लिए QR स्कैन या UPI PIN डालने को कहा गया है। पैसे लेने के लिए कभी PIN नहीं डालना पड़ता।',
  },
  {
    id: 'kyc_account_block',
    severity: 'be_careful',
    pattern:
      /\b(kyc\s*(update|pending|expired|suspend)|account\s*(will\s*be\s*)?(blocked|suspended|frozen)|sim\s*(card\s*)?(block|deactivat)|pan\s*(card\s*)?update|electricity\s*(bill|power)\s*(disconnect|cut))\b|केवाईसी|खाता\s*बंद|सिम\s*बंद|बिजली\s*कनेक्शन/i,
    labelEn: 'Fake KYC / Service Disconnection',
    labelHi: 'नकली KYC / सेवा बंद करने की धमकी',
    reasonEn: 'Threatens bank account, SIM, PAN, or electricity cut-off unless you act through an unverified link or number.',
    reasonHi: 'खाता, सिम या बिजली बंद होने का डर दिखाकर तुरंत अपडेट करने को कहा गया है।',
  },
  {
    id: 'urgency_and_secrecy',
    severity: 'be_careful',
    pattern:
      /\b(urgent|immediately|within\s*\d+\s*(min|minute|hour)|do\s*not\s*tell|don't\s*tell|keep\s*(this\s*)?secret|stay\s*on\s*(the\s*)?call|disconnect\s*not\s*allowed)\b|तुरंत|अभी\s*करें|किसी\s*को\s*मत\s*बता|कॉल\s*मत\s*काट/i,
    labelEn: 'Urgency or Secrecy Pressure',
    labelHi: 'जल्दबाजी और गोपनीयता का दबाव',
    reasonEn: 'Creates artificial panic, time pressure, or tells you not to inform family members.',
    reasonHi: 'तुरंत कार्रवाई करने और परिवार वालों को न बताने का दबाव डाला जा रहा है।',
  },
  {
    id: 'lottery_job_investment_bait',
    severity: 'be_careful',
    pattern:
      /\b(congratulations\s+you\s+won|lottery|kbc\s+winner|prepaid\s+task|youtube\s+like\s+earn|part[\s-]?time\s+job\s+daily|guaranteed\s+(return|profit)|double\s+your\s+money|vip\s+trading\s+group|telegram\s+task)\b|लॉटरी|इनाम|घर\s*बैठे\s*कमाएं|दोगुना\s*मुनाफा/i,
    labelEn: 'Lottery / Task Job / Investment Bait',
    labelHi: 'लॉटरी / आसान नौकरी / ज्यादा मुनाफे का लालच',
    reasonEn: 'Promises easy money, prize winnings, or guaranteed investment returns—often requiring upfront fees.',
    reasonHi: 'आसान कमाई, लॉटरी इनाम या गारंटीड मुनाफे का लालच दिया गया है।',
  },
  {
    id: 'relative_emergency_money',
    severity: 'be_careful',
    pattern:
      /\b(hospital\s+emergency|met\s+with\s+an?\s+accident|lost\s+my\s+phone|new\s+number.*send\s+money|stuck\s+at\s+airport|bail\s+money)\b|एक्सीडेंट|अस्पताल|नया\s*नंबर.*पैसे\s*भेज/i,
    labelEn: 'Relative-in-Trouble Claim',
    labelHi: 'रिश्तेदार की मुसीबत का बहाना',
    reasonEn: 'Claims an urgent family emergency from an unfamiliar number or asks for quick money without independent verification.',
    reasonHi: 'अचानक किसी मुसीबत या दुर्घटना का हवाला देकर तुरंत पैसे मांगे जा रहे हैं।',
  },
];

export function evaluateDeterministicRisk(
  rawText: string,
  questions: FiveQuestionsState,
  language: Language = 'en',
): DeterministicAssessment {
  const text = rawText.trim();
  const matchedRules: RuleDefinition[] = [];
  let highestRisk: RiskLevel = 'no_known_warning_signs';
  let mandatoryHighRiskTriggered = false;

  for (const rule of DETERMINISTIC_RULES) {
    if (text && rule.pattern.test(text)) {
      matchedRules.push(rule);
      highestRisk = maxRiskLevel(highestRisk, rule.severity);
      if (rule.mandatoryHighRisk) {
        mandatoryHighRiskTriggered = true;
      }
    }
  }

  if (text) {
    const contextual = evaluateContextualScamSignals(text);
    if (contextual.matched && contextual.severity === 'high_risk') {
      const bankFeeRule: RuleDefinition = {
        id: 'bank_impersonation_fee_freeze',
        mandatoryHighRisk: true,
        severity: 'high_risk',
        pattern: /./,
        labelEn: 'Bank / Service Impersonation Fee & Freeze Threat',
        labelHi: 'नकली बैंक / सेवा शुल्क और खाता फ्रीज की धमकी',
        reasonEn:
          'Combines caller impersonation, an unexpected fee or payment demand, urgency/KYC pressure, or account-freezing threats. Real banks NEVER demand upfront fees to avoid an account freeze.',
        reasonHi:
          'बैंक/सेवा अधिकारी बनकर अनपेक्षित शुल्क/भुगतान की मांग, KYC दबाव या खाता फ्रीज करने की धमकी दी जा रही है। असली बैंक खाता बचाने के लिए कभी ऐसी फीस नहीं मांगते।',
      };
      matchedRules.unshift(bankFeeRule);
      highestRisk = maxRiskLevel(highestRisk, 'high_risk');
      mandatoryHighRiskTriggered = true;
    } else if (
      contextual.matched &&
      contextual.severity === 'be_careful' &&
      !matchedRules.some((r) => r.id === 'kyc_account_block')
    ) {
      const borderlineRule: RuleDefinition = {
        id: 'contextual_account_freeze_or_kyc',
        severity: 'be_careful',
        pattern: /./,
        labelEn: 'Account Status / KYC Pressure',
        labelHi: 'खाता स्थिति / KYC दबाव',
        reasonEn:
          'Mentions account freezing, blocking, or pending KYC. Verify independently through your official banking app or branch before taking action.',
        reasonHi:
          'खाता फ्रीज/ब्लॉक होने या KYC लंबित होने का उल्लेख है। कोई कदम उठाने से पहले आधिकारिक बैंक ऐप या शाखा से पुष्टि करें।',
      };
      matchedRules.push(borderlineRule);
      highestRisk = maxRiskLevel(highestRisk, 'be_careful');
    }
  }

  // Extract embedded URLs or UPI IDs and run Link/UPI checker
  const urlMatches = text.match(/https?:\/\/[^\s]+|www\.[^\s]+|\b\d{1,3}(?:\.\d{1,3}){3}\b/gi) ?? [];
  const upiMatches = text.match(/\b[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}\b/g) ?? [];
  const extractedPatterns: string[] = [];
  const extractedReasons: string[] = [];

  for (const candidate of [...urlMatches.slice(0, 3), ...upiMatches.slice(0, 3)]) {
    const check = analyzeLinkOrUpi(candidate, language);
    if (check.riskLevel !== 'no_known_warning_signs') {
      highestRisk = maxRiskLevel(highestRisk, check.riskLevel);
      extractedPatterns.push(...check.flags);
      extractedReasons.push(...check.reasons);
    }
  }

  // Evaluate the 5 quick questions
  const checkedCount = [
    questions.unexpectedContact,
    questions.urgencyOrFear,
    questions.askedForSecrecy,
    questions.claimedAuthority,
    questions.askedMoneyOrSensitive,
  ].filter(Boolean).length;

  if (
    checkedCount >= 3 ||
    (questions.askedMoneyOrSensitive && (questions.claimedAuthority || questions.askedForSecrecy))
  ) {
    highestRisk = maxRiskLevel(highestRisk, 'high_risk');
  } else if (checkedCount >= 1) {
    highestRisk = maxRiskLevel(highestRisk, 'be_careful');
  }

  // If multiple Be Careful rules hit simultaneously, escalate to High Risk
  if (matchedRules.length >= 2 && highestRisk === 'be_careful') {
    highestRisk = 'high_risk';
  }

  const patterns = Array.from(
    new Set([
      ...matchedRules.map((r) => (language === 'hi' ? r.labelHi : r.labelEn)),
      ...extractedPatterns,
    ]),
  );

  const reasons: string[] = [];
  for (const rule of matchedRules) {
    const r = language === 'hi' ? rule.reasonHi : rule.reasonEn;
    if (!reasons.includes(r)) reasons.push(r);
  }
  for (const er of extractedReasons) {
    if (!reasons.includes(er)) reasons.push(er);
  }

  if (questions.askedForSecrecy && reasons.length < 3) {
    reasons.push(
      language === 'hi'
        ? 'आपने बताया कि कॉलर/संदेश आपसे बात गुप्त रखने को कह रहा है — यह धोखाधड़ी का बड़ा संकेत है।'
        : 'You indicated they asked you to keep this secret — secrecy is a major scam warning sign.',
    );
  }
  if (questions.askedMoneyOrSensitive && reasons.length < 3) {
    reasons.push(
      language === 'hi'
        ? 'पैसे, OTP, पिन या निजी जानकारी की मांग की गई है।'
        : 'Money, OTP, PIN, or sensitive personal information was requested.',
    );
  }
  if (questions.claimedAuthority && reasons.length < 3) {
    reasons.push(
      language === 'hi'
        ? 'संदेश/कॉलर पुलिस, बैंक या सरकारी अधिकारी होने का दावा कर रहा है।'
        : 'The sender claims to represent a bank, police, or government authority.',
    );
  }
  if (questions.urgencyOrFear && reasons.length < 3) {
    reasons.push(
      language === 'hi'
        ? 'तुरंत कार्रवाई करने या डर पैदा करने की कोशिश की जा रही है।'
        : 'Urgency or fear is being used to stop you from thinking or verifying.',
    );
  }
  if (questions.unexpectedContact && reasons.length < 3) {
    reasons.push(
      language === 'hi'
        ? 'यह संपर्क अचानक और बिना आपकी पहल के आया है।'
        : 'This contact arrived unexpectedly without you initiating it.',
    );
  }

  const trimmedReasons = reasons.slice(0, 3);
  if (trimmedReasons.length === 0) {
    trimmedReasons.push(
      language === 'hi'
        ? 'दिए गए शब्दों में कोई ज्ञात स्कैम पैटर्न नहीं मिला, लेकिन फिर भी सावधान रहें और स्वतंत्र रूप से जांच करें।'
        : 'No known scam phrases matched in the text provided, but scammers constantly change wording. Never treat an unverified request as safe.',
    );
  }

  const nextSteps =
    highestRisk === 'high_risk'
      ? language === 'hi'
        ? [
            'रुकें। अभी कोई पैसा न भेजें और OTP/PIN साझा न करें।',
            'अगर कॉल पर हैं तो तुरंत फोन काट दें और परिवार के किसी भरोसेमंद सदस्य को बताएं।',
            'कोई संदिग्ध लिंक न खोलें और कोई स्क्रीन-शेयरिंग ऐप इंस्टॉल न करें।',
            'यदि पैसा कट गया है तो तुरंत 1930 पर कॉल करें और cybercrime.gov.in पर रिपोर्ट करें।',
          ]
        : [
            'STOP. Do not pay, transfer money, or share any OTP, PIN, or password.',
            'If on a call, hang up immediately and alert a trusted family member.',
            'Do not click any links or install screen-sharing apps.',
            'If you already paid, call your bank and 1930 immediately, then report at cybercrime.gov.in.',
          ]
      : highestRisk === 'be_careful'
        ? language === 'hi'
          ? [
              'जल्दबाजी में कोई भुगतान या लिंक क्लिक न करें।',
              'अपने बैंक या रिश्तेदार के पुराने सेव किए गए नंबर पर खुद कॉल करके पुष्टि करें।',
              'अपने परिवार के भरोसेमंद सदस्य से एक बार सलाह लें।',
            ]
          : [
              'Pause before paying or clicking anything.',
              'Verify independently using an official app or a phone number you already saved.',
              'Check with a trusted family member before taking action.',
            ]
        : language === 'hi'
          ? [
              'चेतावनी के ज्ञात संकेत नहीं मिले, फिर भी इसे सुरक्षित न मानें।',
              'पैसे या निजी जानकारी देने से पहले आधिकारिक स्रोत से स्वयं पुष्टि करें।',
            ]
          : [
              'No known warning signs matched, but this does NOT guarantee the message is safe.',
              'Still verify independently before sending money or sharing personal details.',
            ];

  return {
    riskLevel: highestRisk,
    patterns,
    reasons: trimmedReasons,
    nextSteps,
    matchedRuleIds: matchedRules.map((r) => r.id),
    mandatoryHighRiskTriggered,
  };
}

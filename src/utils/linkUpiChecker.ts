import type { Language, LinkUpiAnalysis, RiskLevel } from '../types/cyber';
import { maxRiskLevel } from './riskEngine';

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'rb.gy',
  'is.gd',
  'cutt.ly',
  'ow.ly',
  'shorturl.at',
  'rebrand.ly',
  'tiny.cc',
  'buff.ly',
  's.id',
  'lnkd.in',
  'short.io',
  'v.gd',
  'clck.ru',
]);

const SUSPICIOUS_TLDS = new Set([
  'xyz',
  'top',
  'click',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'zip',
  'mov',
  'icu',
  'buzz',
  'cam',
  'work',
  'support',
]);

const PROTECTED_BRANDS: Array<{ name: string; officialDomains: string[] }> = [
  { name: 'SBI', officialDomains: ['sbi.co.in', 'onlinesbi.sbi', 'onlinesbi.com'] },
  { name: 'HDFC Bank', officialDomains: ['hdfcbank.com'] },
  { name: 'ICICI Bank', officialDomains: ['icicibank.com'] },
  { name: 'Axis Bank', officialDomains: ['axisbank.com'] },
  { name: 'Kotak Bank', officialDomains: ['kotak.com'] },
  { name: 'PNB', officialDomains: ['pnbindia.in'] },
  { name: 'RBI', officialDomains: ['rbi.org.in'] },
  { name: 'Paytm', officialDomains: ['paytm.com'] },
  { name: 'PhonePe', officialDomains: ['phonepe.com'] },
  { name: 'Google Pay', officialDomains: ['pay.google.com'] },
  { name: 'NPCI / BHIM', officialDomains: ['npci.org.in', 'bhimupi.org.in'] },
  { name: 'UIDAI / Aadhaar', officialDomains: ['uidai.gov.in', 'myaadhaar.uidai.gov.in'] },
  { name: 'Income Tax', officialDomains: ['incometax.gov.in', 'incometaxindia.gov.in'] },
  { name: 'India Post', officialDomains: ['indiapost.gov.in'] },
  { name: 'Parivahan', officialDomains: ['parivahan.gov.in'] },
  { name: 'CyberCrime Gov', officialDomains: ['cybercrime.gov.in'] },
  { name: 'Amazon', officialDomains: ['amazon.in', 'amazon.com'] },
  { name: 'Flipkart', officialDomains: ['flipkart.com'] },
  { name: 'Airtel', officialDomains: ['airtel.in'] },
  { name: 'Jio', officialDomains: ['jio.com'] },
];

const KNOWN_UPI_HANDLES = new Set([
  'oksbi',
  'okicici',
  'okhdfcbank',
  'okaxis',
  'ybl',
  'ibl',
  'axl',
  'paytm',
  'ptyes',
  'ptaxis',
  'ptsbi',
  'pthdfc',
  'upi',
  'apl',
  'rapl',
  'fbl',
  'sbi',
  'icici',
  'hdfcbank',
  'kotak',
  'indus',
  'barodampay',
  'pnb',
  'cnrb',
  'federal',
  'yesbank',
  'axisbank',
  'jio',
  'airtel',
  'postbank',
  'naviaxis',
  'pingpay',
  'waaxis',
  'wahdfcbank',
  'waicici',
  'wasbi',
  'superyes',
  'fam',
  'slice',
]);

const SUSPICIOUS_UPI_KEYWORDS =
  /\b(refund|kyc|support|helpdesk|helpline|care|customer|police|cbi|customs|cashback|prize|lottery|verify|official|officer|rbi|court|reward|claim|parcel)\b/i;

function isRawIpAddress(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return true;
  if (clean.includes(':')) return true; // IPv6 literal
  return false;
}

function normalizeHomoglyphs(str: string): string {
  return str
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w');
}

function detectLookalikeBrand(hostname: string): string | undefined {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const deobfuscated = normalizeHomoglyphs(host);

  for (const brand of PROTECTED_BRANDS) {
    const isOfficial = brand.officialDomains.some(
      (official) => host === official || host.endsWith(`.${official}`),
    );
    if (isOfficial) continue;

    const brandTokens = brand.name
      .toLowerCase()
      .split(/[\s/]+/)
      .filter((t) => t.length >= 3);

    for (const token of brandTokens) {
      if (host.includes(token) || deobfuscated.includes(token)) {
        return brand.name;
      }
    }
    // Specific check for sbi typos like sb1, sbl
    if (brand.name === 'SBI' && /(^|[.-])sb[1il]($|[.-])/.test(host)) {
      return 'SBI';
    }
  }
  return undefined;
}

/**
 * Analyzes a URL or UPI ID purely through pattern checks without EVER opening,
 * fetching, or initiating any payment.
 */
export function analyzeLinkOrUpi(rawInput: string, language: Language = 'en'): LinkUpiAnalysis {
  const trimmed = rawInput.trim();
  const flags: string[] = [];
  const reasons: string[] = [];
  let riskLevel: RiskLevel = 'no_known_warning_signs';

  if (!trimmed) {
    return {
      inputType: 'unknown',
      normalizedInput: '',
      riskLevel: 'no_known_warning_signs',
      flags: [],
      reasons: [
        language === 'hi'
          ? 'कृपया जांचने के लिए कोई लिंक या UPI आईडी दर्ज करें।'
          : 'Enter a link or UPI ID to inspect.',
      ],
      nextSteps: [],
      details: {},
    };
  }

  // Handle upi://pay?pa=... URI directly
  if (/^upi:\/\/pay/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const pa = parsed.searchParams.get('pa') ?? '';
      if (pa) {
        const inner = analyzeLinkOrUpi(pa, language);
        return {
          ...inner,
          normalizedInput: trimmed,
        };
      }
    } catch {
      // fall through
    }
  }

  // Determine if input is a UPI ID (no protocol, no slash, has @)
  const looksLikeUpi =
    !/^https?:\/\//i.test(trimmed) &&
    !trimmed.includes('/') &&
    /^[a-zA-Z0-9._-]{1,}@[a-zA-Z0-9.-]{2,}$/.test(trimmed);

  if (looksLikeUpi) {
    const [localPart, handleRaw] = trimmed.split('@');
    const handle = handleRaw.toLowerCase();

    if (SUSPICIOUS_UPI_KEYWORDS.test(localPart)) {
      riskLevel = maxRiskLevel(riskLevel, 'high_risk');
      flags.push(language === 'hi' ? 'संदिग्ध UPI नाम' : 'Suspicious UPI Name Pattern');
      reasons.push(
        language === 'hi'
          ? `UPI आईडी "${localPart}" में refund/KYC/support/police जैसे शब्द हैं, जिनका इस्तेमाल ठग करते हैं।`
          : `UPI ID "${localPart}" contains high-risk lure or authority words (such as refund, KYC, support, or police).`,
      );
    }

    if (!KNOWN_UPI_HANDLES.has(handle)) {
      riskLevel = maxRiskLevel(riskLevel, 'be_careful');
      flags.push(language === 'hi' ? 'अपरिचित UPI हैंडल' : 'Unrecognized UPI Handle');
      reasons.push(
        language === 'hi'
          ? `@${handle} सामान्य बैंक/ऐप हैंडल सूची में नहीं मिला। भुगतान से पहले नाम और पहचान जांचें।`
          : `@${handle} is not in the common PSP handle list. Verify the recipient independently before paying.`,
      );
    }

    if (handle.includes('.')) {
      riskLevel = maxRiskLevel(riskLevel, 'be_careful');
      flags.push(language === 'hi' ? 'UPI हैंडल में डॉट' : 'Unusual Domain-Like UPI Handle');
      reasons.push(
        language === 'hi'
          ? 'असली UPI आईडी के @ के बाद आमतौर पर डॉट (.com/.in) नहीं होता—यह ईमेल या नकली आईडी हो सकती है।'
          : 'Genuine UPI handles rarely contain dots (.com/.in) after @—this may be an email address or spoofed handle.',
      );
    }

    if (reasons.length === 0) {
      reasons.push(
        language === 'hi'
          ? 'इस UPI पैटर्न में कोई ज्ञात संदिग्ध शब्द नहीं दिखा, लेकिन पैटर्न जांच मालिक या वैधता साबित नहीं कर सकती।'
          : 'No suspicious keywords detected in this UPI pattern, but pattern checks CANNOT prove who owns a UPI ID or whether it is legitimate.',
      );
    }

    return {
      inputType: 'upi',
      normalizedInput: trimmed,
      riskLevel,
      flags,
      reasons,
      nextSteps: [
        language === 'hi'
          ? 'पैसे प्राप्त करने के लिए कभी भी UPI PIN नहीं डालना पड़ता।'
          : 'Remember: receiving money NEVER requires scanning a QR or entering your UPI PIN.',
        language === 'hi'
          ? 'नाम केवल बैंकिंग ऐप में दिखने वाले सत्यापित नाम से मिलाएं और परिवार से पूछें।'
          : 'Pattern checks cannot establish ownership. Confirm directly with the person via a trusted saved number.',
      ],
      details: {
        upiHandle: trimmed,
        upiProvider: handle,
      },
    };
  }

  // Otherwise parse as URL / domain
  const urlCandidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlCandidate);
  } catch {
    return {
      inputType: 'unknown',
      normalizedInput: trimmed,
      riskLevel: 'be_careful',
      flags: [language === 'hi' ? 'अमान्य लिंक प्रारूप' : 'Malformed Link Structure'],
      reasons: [
        language === 'hi'
          ? 'यह लिंक मानक URL जैसा नहीं दिखता। अनजान लिंक न खोलें।'
          : 'This text does not form a valid standard web link. Do not open unverified links.',
      ],
      nextSteps: [
        language === 'hi'
          ? 'सीधे आधिकारिक वेबसाइट या ऐप पर जाएं।'
          : 'Visit official websites by typing their known address directly or using the official app.',
      ],
      details: {},
    };
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const isHttpOnly = /^http:\/\//i.test(trimmed);
  const hasAtSymbol = parsedUrl.username !== '' || trimmed.includes('@');
  const isShortener = SHORTENER_DOMAINS.has(hostname.replace(/^www\./, ''));
  const isRawIp = isRawIpAddress(hostname);
  const isPunycode = hostname.includes('xn--') || /[^\x00-\x7F]/.test(trimmed);
  const lookalikeBrand = detectLookalikeBrand(hostname);
  const tld = hostname.split('.').pop() ?? '';
  const subdomainCount = hostname.split('.').length;

  if (lookalikeBrand) {
    riskLevel = maxRiskLevel(riskLevel, 'high_risk');
    flags.push(
      language === 'hi'
        ? `नकली ${lookalikeBrand} जैसा डोमेन`
        : `Lookalike ${lookalikeBrand} Domain`,
    );
    reasons.push(
      language === 'hi'
        ? `डोमेन "${hostname}" ${lookalikeBrand} की नकल करता दिख रहा है लेकिन यह आधिकारिक डोमेन नहीं है।`
        : `Domain "${hostname}" imitates ${lookalikeBrand} but does NOT match the official domain.`,
    );
  }

  if (isRawIp) {
    riskLevel = maxRiskLevel(riskLevel, 'high_risk');
    flags.push(language === 'hi' ? 'सीधा IP पता' : 'Raw IP Address Link');
    reasons.push(
      language === 'hi'
        ? 'असली बैंक और सरकारी वेबसाइट नाम के बजाय सीधे IP नंबर (जैसे 192.168...) का उपयोग नहीं करतीं।'
        : 'Legitimate banks and government portals do not send raw IP addresses instead of proper domain names.',
    );
  }

  if (hasAtSymbol) {
    riskLevel = maxRiskLevel(riskLevel, 'high_risk');
    flags.push(language === 'hi' ? 'URL में भ्रामक @ चिह्न' : 'Deceptive @ Symbol in URL');
    reasons.push(
      language === 'hi'
        ? 'लिंक में "@" चिह्न असली गंतव्य वेबसाइट को छिपाने के लिए इस्तेमाल किया जाता है।'
        : 'The "@" symbol in a web link can disguise the true destination server.',
    );
  }

  if (isPunycode) {
    riskLevel = maxRiskLevel(riskLevel, 'high_risk');
    flags.push(language === 'hi' ? 'नकली अक्षर / Punycode' : 'Suspicious / Homoglyph Characters');
    reasons.push(
      language === 'hi'
        ? 'इस लिंक में विशेष/गैर-अंग्रेजी अक्षर या "xn--" हैं, जिनका उपयोग नकली वेबसाइट बनाने के लिए किया जाता है।'
        : 'Contains Punycode ("xn--") or non-standard characters often used to spoof real brand names.',
    );
  }

  if (isShortener) {
    riskLevel = maxRiskLevel(riskLevel, 'be_careful');
    flags.push(language === 'hi' ? 'छोटा किया गया लिंक (Shortener)' : 'Shortened Link');
    reasons.push(
      language === 'hi'
        ? `छोटा लिंक (${hostname}) असली वेबसाइट को छिपाता है। बिना पुष्टि इसे न खोलें।`
        : `Shortened links (${hostname}) hide the real destination website. Treat unexpected short links with caution.`,
    );
  }

  if (SUSPICIOUS_TLDS.has(tld) || subdomainCount >= 4) {
    riskLevel = maxRiskLevel(riskLevel, 'be_careful');
    flags.push(language === 'hi' ? 'संदिग्ध डोमेन संरचना' : 'Suspicious Domain Structure');
    reasons.push(
      language === 'hi'
        ? `डोमेन संरचना (${hostname}) असामान्य सबडोमेन या कम भरोसेमंद .${tld} एक्सटेंशन का उपयोग करती है।`
        : `Domain structure (${hostname}) uses excessive subdomains or a high-risk .${tld} extension.`,
    );
  }

  if (isHttpOnly) {
    riskLevel = maxRiskLevel(riskLevel, 'be_careful');
    flags.push(language === 'hi' ? 'असुरक्षित HTTP लिंक' : 'Unencrypted HTTP Link');
    reasons.push(
      language === 'hi'
        ? 'यह लिंक HTTPS के बजाय असुरक्षित HTTP का उपयोग करता है।'
        : 'Uses unencrypted http:// instead of https://.',
    );
  }

  if (reasons.length === 0) {
    reasons.push(
      language === 'hi'
        ? 'कोई ज्ञात संदिग्ध पैटर्न नहीं मिला, लेकिन यह लिंक सुरक्षित होने का प्रमाण नहीं है। पैटर्न जांच वेबसाइट के असली मालिक की पुष्टि नहीं कर सकती।'
        : 'No known suspicious link patterns detected, but this does NOT mean the link is safe. Pattern-based checks cannot establish website ownership or legitimacy.',
    );
  }

  return {
    inputType: 'url',
    normalizedInput: trimmed,
    riskLevel,
    flags,
    reasons: reasons.slice(0, 3),
    nextSteps: [
      language === 'hi'
        ? 'Cyber CTRL इस लिंक को अपने आप नहीं खोलता। संदिग्ध होने पर खुद भी न खोलें।'
        : 'Cyber CTRL never opens submitted links. Do not tap unexpected links.',
      language === 'hi'
        ? 'आधिकारिक वेबसाइट पर जाने के लिए स्वयं टाइप करें या आधिकारिक ऐप का उपयोग करें।'
        : 'To verify, open the official bank/service app directly instead of using links in messages.',
    ],
    details: {
      domain: hostname,
      isShortener,
      isRawIp,
      isPunycode,
      lookalikeBrand,
      hasAtSymbol,
      isHttpOnly,
    },
  };
}

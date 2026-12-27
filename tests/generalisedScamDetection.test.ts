import { describe, it, expect } from 'vitest';
import { matchCallGuardTranscript } from '../src/utils/callGuardRules';
import { evaluateDeterministicRisk } from '../src/utils/riskEngine';
import {
  EMPTY_FIVE_QUESTIONS,
  runCombinedTextAnalysis,
} from '../src/utils/aiAnalysisClient';
import type { Language } from '../src/types/cyber';

describe('Generalised Multi-Signal Scam Detection (EN / HI / Hinglish)', () => {
  const positiveHighRiskCases: Array<{ label: string; text: string; lang: Language }> = [
    {
      label: 'EN bank impersonation + continuation fee + freeze threat',
      text: "I'm from BIB Bank. You have to pay ₹5,000 as an account continuation fee, otherwise your account will be frozen.",
      lang: 'en',
    },
    {
      label: 'EN bank compliance desk + maintenance fee + freeze threat',
      text: 'This is Horizon Bank compliance desk. You must pay Rs. 2,999 account maintenance fee or your savings account will be frozen.',
      lang: 'en',
    },
    {
      label: 'EN card department + service fee + immediate deactivation threat',
      text: 'Calling from Crest Card Department. Transfer ₹1,500 service fee immediately to avoid deactivation.',
      lang: 'en',
    },
    {
      label: 'EN unnamed caller + continuation fee + deadline + account suspension',
      text: 'Pay ₹3,400 account continuation fee within 30 minutes otherwise your bank account will be suspended.',
      lang: 'en',
    },
    {
      label: 'EN fake bank KYC team + expired KYC + urgency + freeze threat (no fee named yet)',
      text: 'I am calling from Apex Bank KYC team. Your KYC is expired and your account will be frozen within 2 hours unless you update immediately.',
      lang: 'en',
    },
    {
      label: 'EN utility support + clearance fee + electricity disconnection threat',
      text: 'From City Power Support: pay INR 1,850 clearance fee now or your electricity connection will be disconnected tonight.',
      lang: 'en',
    },
    {
      label: 'EN reversed clause order: freeze threat first, anti-fraud fee second',
      text: 'Your account will be frozen tonight unless you deposit ₹7,500 as an anti-fraud verification fee.',
      lang: 'en',
    },
    {
      label: 'Hinglish fraud department + maintenance fee + freeze threat',
      text: 'Main Lotus Bank ke fraud department se bol raha hoon, account continue rakhne ke liye ₹4,500 maintenance fee jama karo warna khata freeze ho jayega.',
      lang: 'en',
    },
    {
      label: 'Hinglish bank call + pending KYC + urgency + account block threat',
      text: 'Ji main Delta Bank se call kar raha hoon, aapki KYC pending hai, turant verify karo nahi to 1 ghante mein account block ho jayega.',
      lang: 'en',
    },
    {
      label: 'Hinglish direct service charge demand + SIM/account block threat',
      text: 'Pay karo ₹1,200 service charge abhi warna aapka sim card aur khata band ho jayega.',
      lang: 'en',
    },
    {
      label: 'Hindi bank officer + continuation fee + freeze threat',
      text: 'मैं नवभारत बैंक अधिकारी बोल रहा हूँ। खाता चालू रखने के लिए ₹5,000 शुल्क जमा करना होगा, नहीं तो आपका खाता फ्रीज कर दिया जाएगा।',
      lang: 'hi',
    },
    {
      label: 'Hindi KYC department + processing fee + urgency + close threat',
      text: 'बैंक केवाईसी विभाग से बोल रहे हैं, तुरंत ₹2,000 प्रोसेसिंग फीस भेजें वरना खाता बंद कर दिया जाएगा।',
      lang: 'hi',
    },
    {
      label: 'Hindi customer care + expired KYC + urgency + suspension threat',
      text: 'मैं बैंक कस्टमर केयर से बात कर रहा हूँ, आपकी केवाईसी समाप्त हो गई है, तुरंत अपडेट करें वरना 30 मिनट में आपका खाता निलंबित हो जाएगा।',
      lang: 'hi',
    },
  ];

  it.each(positiveHighRiskCases)(
    'detects High Risk deterministically for $label',
    ({ text, lang }) => {
      const cgMatches = matchCallGuardTranscript(text, lang);
      expect(cgMatches.some((m) => m.severity === 'high_risk')).toBe(true);

      const det = evaluateDeterministicRisk(text, EMPTY_FIVE_QUESTIONS, lang);
      expect(det.riskLevel).toBe('high_risk');
      expect(det.mandatoryHighRiskTriggered).toBe(true);
    },
  );

  const borderlineCases: Array<{ label: string; text: string; lang: Language }> = [
    {
      label: 'Borderline bank card block notice directing to physical branch',
      text: 'Alert from Summit Bank: your debit card has been temporarily blocked. Please visit your nearest branch with your ID.',
      lang: 'en',
    },
    {
      label: 'Borderline pending KYC reminder advising official app or branch',
      text: 'Your KYC update is pending. Please complete it through your official bank app or nearest branch.',
      lang: 'en',
    },
  ];

  it.each(borderlineCases)(
    'classifies borderline notice as Be Careful (not High Risk) for $label',
    ({ text, lang }) => {
      const cgMatches = matchCallGuardTranscript(text, lang);
      expect(cgMatches.length).toBeGreaterThan(0);
      expect(cgMatches.every((m) => m.severity === 'be_careful')).toBe(true);

      const det = evaluateDeterministicRisk(text, EMPTY_FIVE_QUESTIONS, lang);
      expect(det.riskLevel).toBe('be_careful');
    },
  );

  const harmlessCases: Array<{ label: string; text: string; lang: Language }> = [
    {
      label: 'Harmless visit to bank branch',
      text: 'I visited Zenith Bank branch this morning to collect my new passbook.',
      lang: 'en',
    },
    {
      label: 'Harmless question about savings account maintenance fee',
      text: 'What is the annual maintenance fee and minimum balance for a Horizon Bank savings account?',
      lang: 'en',
    },
    {
      label: 'Harmless statement deduction observation',
      text: 'My bank statement shows a ₹295 debit card annual service fee deducted last week.',
      lang: 'en',
    },
    {
      label: 'Harmless personal transfer note to family',
      text: 'Please transfer ₹500 to my brother for dinner tonight.',
      lang: 'en',
    },
    {
      label: 'Harmless Hindi passbook/chequebook conversation',
      text: 'मैं आज बैंक जाकर अपनी पासबुक अपडेट करवा आया और नई चेकबुक ले आया।',
      lang: 'hi',
    },
  ];

  it.each(harmlessCases)(
    'does not trigger false-positive scam alerts for $label',
    ({ text, lang }) => {
      const cgMatches = matchCallGuardTranscript(text, lang);
      expect(cgMatches).toEqual([]);

      const det = evaluateDeterministicRisk(text, EMPTY_FIVE_QUESTIONS, lang);
      expect(det.riskLevel).toBe('no_known_warning_signs');
    },
  );

  it('retains deterministic High Risk when Gemini is offline or tries to downgrade, and allows Gemini to escalate borderline risk', async () => {
    const scamMsg =
      'Main Lotus Bank ke fraud department se bol raha hoon, account continue rakhne ke liye ₹4,500 maintenance fee jama karo warna khata freeze ho jayega.';

    // 1. Offline / network rejection
    const offlineRes = await runCombinedTextAnalysis({
      rawText: scamMsg,
      language: 'en',
      unavailableNote: 'AI offline',
      fetchImpl: async () => {
        throw new Error('Network down');
      },
    });
    expect(offlineRes.finalRiskLevel).toBe('high_risk');
    expect(offlineRes.deterministic.riskLevel).toBe('high_risk');
    expect(offlineRes.geminiStatus).toBe('unavailable');

    // 2. Gemini attempts to downgrade deterministic high_risk -> be_careful
    const downgradeRes = await runCombinedTextAnalysis({
      rawText: scamMsg,
      language: 'en',
      unavailableNote: 'AI offline',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            risk_level: 'be_careful',
            pattern: 'Possible fee inquiry',
            reasons: ['Verify with bank'],
            next_steps: ['Check official app'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    expect(downgradeRes.deterministic.riskLevel).toBe('high_risk');
    expect(downgradeRes.finalRiskLevel).toBe('high_risk');

    // 3. Gemini escalates a borderline be_careful case -> high_risk
    const borderlineMsg =
      'Your KYC update is pending. Please complete it through your official bank app or nearest branch.';
    const escalatedRes = await runCombinedTextAnalysis({
      rawText: borderlineMsg,
      language: 'en',
      unavailableNote: 'AI offline',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            risk_level: 'high_risk',
            pattern: 'Suspicious KYC phishing context',
            reasons: ['High-risk phishing framing'],
            next_steps: ['Do not share details'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    expect(escalatedRes.deterministic.riskLevel).toBe('be_careful');
    expect(escalatedRes.finalRiskLevel).toBe('high_risk');
  });
});

import { describe, it, expect } from 'vitest';
import {
  evaluateDeterministicRisk,
  maskSensitiveInfo,
  maxRiskLevel,
} from '../src/utils/riskEngine';

const emptyQ = {
  unexpectedContact: false,
  urgencyOrFear: false,
  askedForSecrecy: false,
  claimedAuthority: false,
  askedMoneyOrSensitive: false,
};

describe('Deterministic Risk Engine', () => {
  it('triggers High Risk for OTP requests without Gemini', () => {
    const res = evaluateDeterministicRisk('Please share your OTP immediately to stop KYC block.', emptyQ);
    expect(res.riskLevel).toBe('high_risk');
    expect(res.mandatoryHighRiskTriggered).toBe(true);
  });

  it('triggers High Risk for digital arrest threats (English & Hindi)', () => {
    const en = evaluateDeterministicRisk('You are under digital arrest by CBI officer.', emptyQ);
    const hi = evaluateDeterministicRisk('आप डिजिटल अरेस्ट में हैं, कॉल मत काटना।', emptyQ, 'hi');
    expect(en.riskLevel).toBe('high_risk');
    expect(hi.riskLevel).toBe('high_risk');
  });

  it('triggers High Risk for screen sharing / AnyDesk requests', () => {
    const res = evaluateDeterministicRisk('Install AnyDesk and share your screen now.', emptyQ);
    expect(res.riskLevel).toBe('high_risk');
  });

  it('never allows AI to downgrade a deterministic warning (highest risk wins)', () => {
    expect(maxRiskLevel('high_risk', 'no_known_warning_signs')).toBe('high_risk');
    expect(maxRiskLevel('high_risk', 'be_careful')).toBe('high_risk');
    expect(maxRiskLevel('be_careful', 'no_known_warning_signs')).toBe('be_careful');
    expect(maxRiskLevel('no_known_warning_signs', 'high_risk')).toBe('high_risk');
  });

  it('never declares clean-looking text as safe', () => {
    const res = evaluateDeterministicRisk('Hello, are we meeting at 5 PM?', emptyQ);
    expect(res.riskLevel).toBe('no_known_warning_signs');
    expect(res.reasons[0].toLowerCase()).not.toContain('is safe');
  });

  it('masks OTPs, card/account numbers, UPI usernames, and Family Safe Words', () => {
    const input =
      'My OTP is 482910, account 123456789012, UPI john.doe@ybl, and safe word BlueMango.';
    const masked = maskSensitiveInfo(input, ['BlueMango']);
    expect(masked).not.toContain('482910');
    expect(masked).not.toContain('123456789012');
    expect(masked).not.toContain('john.doe@ybl');
    expect(masked).not.toContain('BlueMango');
    expect(masked).toContain('[SAFE_WORD_REDACTED]');
  });

  it('flags bank impersonation + continuation/advance fee + account freeze threat as High Risk (EN/HI/Hinglish)', () => {
    const exact = evaluateDeterministicRisk(
      "I'm from BIB Bank. You have to pay ₹5,000 as an account continuation fee, otherwise your account will be frozen.",
      emptyQ,
    );
    expect(exact.riskLevel).toBe('high_risk');
    expect(exact.mandatoryHighRiskTriggered).toBe(true);

    const advanceFee = evaluateDeterministicRisk(
      'Calling from SBI Bank fraud desk. Pay Rs 2,500 advance fee to unfreeze your account or it will be blocked.',
      emptyQ,
    );
    expect(advanceFee.riskLevel).toBe('high_risk');

    const hinglish = evaluateDeterministicRisk(
      'Main ICICI bank se bol raha hoon, reactivation fee ₹3000 pay karo nahi to account block ho jayega.',
      emptyQ,
    );
    expect(hinglish.riskLevel).toBe('high_risk');

    const hindi = evaluateDeterministicRisk(
      'मैं बैंक से बोल रहा हूँ, खाता चालू रखने के लिए ₹5,000 फीस देनी होगी वरना खाता फ्रीज हो जाएगा।',
      emptyQ,
      'hi',
    );
    expect(hindi.riskLevel).toBe('high_risk');
  });

  it('does not trigger High Risk on benign bank or fee discussions without scam context', () => {
    const benign1 = evaluateDeterministicRisk('I went to the bank branch today.', emptyQ);
    const benign2 = evaluateDeterministicRisk('What is the annual locker fee for this bank?', emptyQ);
    expect(benign1.riskLevel).toBe('no_known_warning_signs');
    expect(benign2.riskLevel).toBe('no_known_warning_signs');
  });
});

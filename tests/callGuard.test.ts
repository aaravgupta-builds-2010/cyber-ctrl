import { describe, it, expect } from 'vitest';
import { matchCallGuardTranscript } from '../src/utils/callGuardRules';

describe('Live Call Guard Phrase Rules (EN / HI / Hinglish)', () => {
  it('detects English digital arrest and CBI threats', () => {
    const matches = matchCallGuardTranscript('I am calling from CBI headquarters. You are under digital arrest.');
    expect(matches.some((m) => m.ruleId === 'cg_digital_arrest')).toBe(true);
    expect(matches.some((m) => m.ruleId === 'cg_authority_impersonation')).toBe(true);
  });

  it('detects Hinglish secrecy, OTP, and remote app instructions', () => {
    const matches = matchCallGuardTranscript(
      'Kisi ko mat batana, call mat kaatna, jaldi se AnyDesk install karo aur OTP batao',
    );
    const ids = matches.map((m) => m.ruleId);
    expect(ids).toContain('cg_secrecy_isolation');
    expect(ids).toContain('cg_remote_app_screen_share');
    expect(ids).toContain('cg_otp_sharing');
  });

  it('detects Hindi safe-account transfer demand', () => {
    const matches = matchCallGuardTranscript('जांच के लिए तुरंत सुरक्षित खाते में भेज दें', 'hi');
    expect(matches.some((m) => m.ruleId === 'cg_safe_account_transfer')).toBe(true);
  });

  it('detects the exact BIB Bank continuation fee & account freeze reproduction scenario as High Risk', () => {
    const matches = matchCallGuardTranscript(
      "I'm from BIB Bank. You have to pay ₹5,000 as an account continuation fee, otherwise your account will be frozen.",
    );
    expect(matches.some((m) => m.ruleId === 'cg_bank_fee_freeze_scam' && m.severity === 'high_risk')).toBe(true);
  });

  it('detects Hindi & Hinglish bank impersonation fee and freeze threats as High Risk', () => {
    const hinglish = matchCallGuardTranscript(
      'Main HDFC bank se bol raha hoon, account continue rakhne ke liye 5000 rupaye jama karo warna khata freeze ho jayega.',
    );
    const hindi = matchCallGuardTranscript(
      'मैं बैंक अधिकारी बोल रहा हूँ, खाता चालू रखने के लिए ₹5,000 शुल्क जमा करें वरना आपका खाता फ्रीज हो जाएगा।',
      'hi',
    );
    expect(hinglish.some((m) => m.severity === 'high_risk')).toBe(true);
    expect(hindi.some((m) => m.severity === 'high_risk')).toBe(true);
  });

  it('does not falsely flag benign mentions of a bank or normal fees', () => {
    expect(matchCallGuardTranscript('I visited my bank branch today to update my passbook.')).toEqual([]);
    expect(matchCallGuardTranscript('What is the annual maintenance fee for a savings account?')).toEqual([]);
    expect(matchCallGuardTranscript('My bank statement showed a normal ₹200 service fee.')).toEqual([]);
  });
});

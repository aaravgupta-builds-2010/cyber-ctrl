import { describe, it, expect } from 'vitest';
import { analyzeLinkOrUpi } from '../src/utils/linkUpiChecker';
import { parseQrPayload } from '../src/utils/qrUpiParser';

describe('Link, UPI, and QR Checkers', () => {
  it('flags lookalike bank domains without opening them', () => {
    const res = analyzeLinkOrUpi('https://sb1-kyc-update.xyz/login');
    expect(res.riskLevel).toBe('high_risk');
    expect(res.details.lookalikeBrand).toBe('SBI');
  });

  it('flags URL shorteners and raw IP addresses', () => {
    const shortener = analyzeLinkOrUpi('https://bit.ly/3xFakeKyc');
    const rawIp = analyzeLinkOrUpi('http://198.51.100.42/verify');
    expect(shortener.riskLevel).toBe('be_careful');
    expect(shortener.details.isShortener).toBe(true);
    expect(rawIp.riskLevel).toBe('high_risk');
    expect(rawIp.details.isRawIp).toBe(true);
  });

  it('flags suspicious lure UPI IDs', () => {
    const res = analyzeLinkOrUpi('refund.helpdesk@ybl');
    expect(res.inputType).toBe('upi');
    expect(res.riskLevel).toBe('high_risk');
  });

  it('never labels a normal URL or UPI as safe', () => {
    const res = analyzeLinkOrUpi('https://example.org');
    expect(res.riskLevel).toBe('no_known_warning_signs');
    expect(res.reasons[0]).toContain('NOT mean the link is safe');
  });

  it('parses UPI QR URIs accurately without initiating payment', () => {
    const parsed = parseQrPayload('upi://pay?pa=refund.officer@ybl&pn=Quick%20Refund&am=4999&cu=INR');
    expect(parsed.isUpiUri).toBe(true);
    expect(parsed.payeeAddress).toBe('refund.officer@ybl');
    expect(parsed.payeeName).toBe('Quick Refund');
    expect(parsed.amount).toBe('4999');
    expect(parsed.linkCheck?.riskLevel).toBe('high_risk');
  });
});

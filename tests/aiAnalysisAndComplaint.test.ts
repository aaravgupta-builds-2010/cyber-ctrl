import { describe, it, expect } from 'vitest';
import {
  buildComplaintAnalysisText,
  runCombinedImageAnalysis,
  runCombinedTextAnalysis,
} from '../src/utils/aiAnalysisClient';
import type { ComplaintDraft } from '../src/types/cyber';

const SAMPLE_TRANSCRIPT =
  "I'm from BIB Bank. You have to pay ₹5,000 as an account continuation fee, otherwise your account will be frozen.";

describe('Complaint Kit Transcript Assembly & Gemini AI Integration', () => {
  it('includes the complete saved transcript from Complaint Kit in the analysis payload', async () => {
    const draft: ComplaintDraft = {
      incidentDateTime: '27 Dec 2026, 2:30 PM',
      amountInvolved: '₹5,000',
      transactionId: '',
      suspectHandleOrPhone: 'Unknown caller',
      description: 'Received suspicious bank call',
      evidenceNotes: `[Live Call Guard Transcript saved on 27/12/2026]:\n${SAMPLE_TRANSCRIPT}`,
      timeline: [{ id: 't1', time: '2:30 PM', event: 'Caller threatened account freeze' }],
      updatedAt: new Date().toISOString(),
    };

    const assembled = buildComplaintAnalysisText(draft);
    expect(assembled).toContain(SAMPLE_TRANSCRIPT);
    expect(assembled).toContain('Caller threatened account freeze');

    let capturedBody: Record<string, unknown> | null = null;
    const mockFetch: typeof fetch = async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          risk_level: 'high_risk',
          pattern: 'Fake Bank Continuation Fee',
          reasons: ['Bank impersonation demanding upfront fee'],
          next_steps: ['Hang up immediately'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await runCombinedTextAnalysis({
      rawText: assembled,
      language: 'en',
      unavailableNote: 'AI unavailable',
      fetchImpl: mockFetch,
    });

    expect(capturedBody).not.toBeNull();
    expect(capturedBody!.consentGranted).toBe(true);
    expect(capturedBody!.mode).toBe('text');
    expect(String(capturedBody!.text)).toContain(SAMPLE_TRANSCRIPT);
    expect(res.geminiStatus).toBe('success');
    expect(res.finalRiskLevel).toBe('high_risk');
  });

  it('retains deterministic High Risk results and shows clear error when Gemini fails or returns non-JSON', async () => {
    const mock502Fetch: typeof fetch = async () =>
      new Response('Bad Gateway HTML', { status: 502 });

    const res502 = await runCombinedTextAnalysis({
      rawText: SAMPLE_TRANSCRIPT,
      language: 'en',
      unavailableNote: 'AI unavailable fallback note',
      fetchImpl: mock502Fetch,
    });

    expect(res502.finalRiskLevel).toBe('high_risk');
    expect(res502.deterministic.riskLevel).toBe('high_risk');
    expect(res502.geminiStatus).toBe('error');
    expect(res502.geminiError).toBe('AI unavailable fallback note');

    const mock503Fetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ error: 'GEMINI_NOT_CONFIGURED', message: 'Server missing key' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );

    const res503 = await runCombinedTextAnalysis({
      rawText: SAMPLE_TRANSCRIPT,
      language: 'en',
      unavailableNote: 'AI unavailable fallback note',
      fetchImpl: mock503Fetch,
    });

    expect(res503.finalRiskLevel).toBe('high_risk');
    expect(res503.geminiStatus).toBe('unavailable');
    expect(res503.geminiError).toBe('Server missing key');
  });

  it('never allows Gemini AI to lower a deterministic High Risk level', async () => {
    const mockDowngradeAttempt: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          risk_level: 'no_known_warning_signs',
          pattern: 'Routine bank inquiry',
          reasons: ['Mentions bank fee'],
          next_steps: ['Verify with bank'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const res = await runCombinedTextAnalysis({
      rawText: SAMPLE_TRANSCRIPT,
      language: 'en',
      unavailableNote: 'AI unavailable',
      fetchImpl: mockDowngradeAttempt,
    });

    expect(res.deterministic.riskLevel).toBe('high_risk');
    expect(res.gemini?.risk_level).toBe('no_known_warning_signs');
    expect(res.finalRiskLevel).toBe('high_risk');
  });

  it('handles 504 timeout and image analysis via shared client without lowering baseline caution', async () => {
    const imgTimeout = await runCombinedImageAnalysis({
      imageBase64: 'ZmFrZQ==',
      mimeType: 'image/jpeg',
      language: 'en',
      unavailableNote: 'AI unavailable',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: 'AI_TIMEOUT', message: 'Gemini AI took too long to respond.' }),
          { status: 504, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    expect(imgTimeout.finalRiskLevel).toBe('be_careful');
    expect(imgTimeout.geminiStatus).toBe('unavailable');
    expect(imgTimeout.geminiError).toContain('too long');
  });
});

import type { Language } from '../types/cyber';
import { maskSensitiveInfo } from './riskEngine';

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

/**
 * Validates phone numbers with explicit international country code (e.g. +919876543210).
 */
export function validatePhoneWithCountryCode(
  rawPhone: string,
  language: Language = 'en',
): PhoneValidationResult {
  const cleaned = rawPhone.replace(/[\s()-]/g, '').trim();
  if (!cleaned.startsWith('+')) {
    return {
      valid: false,
      normalized: cleaned,
      error:
        language === 'hi'
          ? 'कृपया देश कोड के साथ नंबर लिखें (जैसे +919876543210)।'
          : 'Include the country code starting with + (for example, +919876543210).',
    };
  }

  const digits = cleaned.slice(1);
  if (!/^\d{8,15}$/.test(digits)) {
    return {
      valid: false,
      normalized: cleaned,
      error:
        language === 'hi'
          ? 'देश कोड के बाद 8 से 15 अंक होने चाहिए।'
          : 'Phone number must have 8 to 15 digits after +.',
    };
  }

  return {
    valid: true,
    normalized: `+${digits}`,
  };
}

/**
 * Builds a wa.me link with sensitive information & safe words masked.
 * Never claims the message was sent automatically.
 */
export function buildWhatsAppAlertUrl(
  phoneE164: string,
  contextSummary: string,
  language: Language = 'en',
  extraSecrets: string[] = [],
): string {
  const digits = phoneE164.replace(/\D/g, '');
  const maskedContext = maskSensitiveInfo(contextSummary.trim(), extraSecrets).slice(0, 320);

  const message =
    language === 'hi'
      ? `🚨 Cyber CTRL परिवार चेतावनी:\nमुझे एक संदिग्ध कॉल या संदेश मिला है। मैं भुगतान करने से पहले रुक गया/गई हूं और आपकी मदद चाहता/चाहती हूं।\n\nसारांश (निजी जानकारी छिपाई गई): ${maskedContext || 'संदिग्ध भुगतान/ओटीपी अनुरोध'}\n\nकृपया मुझे अभी कॉल करें।`
      : `🚨 Cyber CTRL Family Alert:\nI received a suspicious call or message and paused before paying or sharing details.\n\nSummary (sensitive info masked): ${maskedContext || 'Suspicious payment or OTP request'}\n\nPlease call me back to help verify.`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildTelUrl(phoneOrShortcode: string): string {
  const cleaned = phoneOrShortcode.replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

import jsQR from 'jsqr';
import type { DecodedQrUpi, Language } from '../types/cyber';
import { analyzeLinkOrUpi } from './linkUpiChecker';

/**
 * Parses a decoded QR payload string, extracting UPI payment metadata when present
 * and running pattern-based safety checks without ever initiating any payment.
 */
export function parseQrPayload(rawText: string, language: Language = 'en'): DecodedQrUpi {
  const trimmed = rawText.trim();
  const isUpiUri = /^upi:\/\/pay/i.test(trimmed);
  const isUrl = /^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed);

  if (isUpiUri) {
    try {
      const parsed = new URL(trimmed);
      const pa = parsed.searchParams.get('pa') ?? undefined;
      const pn = parsed.searchParams.get('pn') ?? undefined;
      const am = parsed.searchParams.get('am') ?? undefined;
      const cu = parsed.searchParams.get('cu') ?? undefined;
      const tn = parsed.searchParams.get('tn') ?? undefined;
      const mc = parsed.searchParams.get('mc') ?? undefined;

      return {
        rawText: trimmed,
        isUpiUri: true,
        payeeAddress: pa,
        payeeName: pn,
        amount: am,
        currency: cu ?? 'INR',
        note: tn,
        merchantCode: mc,
        isUrl: false,
        linkCheck: pa ? analyzeLinkOrUpi(pa, language) : undefined,
      };
    } catch {
      // fall through
    }
  }

  return {
    rawText: trimmed,
    isUpiUri: false,
    isUrl,
    linkCheck: analyzeLinkOrUpi(trimmed, language),
  };
}

/**
 * Decodes QR code from an HTMLImageElement or HTMLCanvasElement using jsQR on-device.
 */
export function decodeQrFromImageData(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ?? null;
}

export async function decodeQrFromFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = objectUrl;
    });

    // Try native BarcodeDetector first if available
    const win = window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => {
        detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
      };
    };
    if (win.BarcodeDetector) {
      try {
        const detector = new win.BarcodeDetector({ formats: ['qr_code'] });
        const codes = await detector.detect(img);
        if (codes.length > 0 && codes[0].rawValue) {
          return codes[0].rawValue;
        }
      } catch {
        // Fallback to jsQR below
      }
    }

    // Scale large images down cleanly for fast jsQR scanning
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    return decodeQrFromImageData(imageData);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

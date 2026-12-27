import type { Language } from '../types/cyber';

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakText(
  text: string,
  voiceLang: 'en-IN' | 'hi-IN',
): { ok: boolean; error?: string } {
  if (!isSpeechSynthesisSupported()) {
    return {
      ok: false,
      error:
        voiceLang === 'hi-IN'
          ? 'इस ब्राउज़र में टेक्स्ट पढ़कर सुनाने (Speech Synthesis) की सुविधा उपलब्ध नहीं है।'
          : 'Text-to-speech is not supported in this browser.',
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voiceLang;
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase() === voiceLang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(voiceLang.slice(0, 2).toLowerCase()));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    window.speechSynthesis.speak(utterance);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        voiceLang === 'hi-IN'
          ? 'आवाज़ चलाने में समस्या आई। कृपया परिणाम स्क्रीन पर पढ़ें।'
          : 'Unable to play voice output. Please read the result on screen.',
    };
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function mapSpeechError(errorCode: string | undefined, language: Language): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return language === 'hi'
        ? 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग से माइक अनुमति दें या नीचे टाइप करें।'
        : 'Microphone permission was denied. Allow mic access in browser settings or use typing below.';
    case 'no-speech':
      return language === 'hi'
        ? 'कोई आवाज़ सुनाई नहीं दी। कृपया थोड़ा तेज बोलें या टाइप करें।'
        : 'No speech was detected. Try speaking closer to the mic or typing.';
    case 'network':
      return language === 'hi'
        ? 'ब्राउज़र की स्पीच सेवा के लिए नेटवर्क की आवश्यकता है। टाइपिंग मोड का उपयोग करें।'
        : 'Browser speech recognition requires an active network connection. Use typing fallback instead.';
    case 'audio-capture':
      return language === 'hi'
        ? 'कोई माइक्रोफ़ोन नहीं मिला। कृपया टाइपिंग विकल्प का उपयोग करें।'
        : 'No working microphone was found. Use the typing fallback instead.';
    default:
      return language === 'hi'
        ? 'स्पीच पहचान बाधित हुई। आप नीचे टाइप करके जांच जारी रख सकते हैं।'
        : 'Speech recognition was interrupted. You can continue using typing below.';
  }
}

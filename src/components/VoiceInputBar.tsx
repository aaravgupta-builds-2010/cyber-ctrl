import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n';
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionSupported,
  mapSpeechError,
  type SpeechRecognitionLike,
} from '../utils/speech';

interface VoiceInputBarProps {
  onTranscript: (text: string) => void;
}

export const VoiceInputBar: React.FC<VoiceInputBarProps> = ({ onTranscript }) => {
  const { settings, updateSettings } = useApp();
  const { t, language } = useTranslation();
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = isSpeechRecognitionSupported();

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(t.voice.unsupported);
      return;
    }

    setErrorMsg(null);
    const rec = new Ctor();
    rec.lang = settings.voiceLanguage;
    rec.continuous = false;
    rec.interimResults = false;

    rec.onresult = (event) => {
      let captured = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        captured += event.results[i][0].transcript + ' ';
      }
      if (captured.trim()) {
        onTranscript(captured.trim());
      }
    };

    rec.onerror = (ev) => {
      setErrorMsg(mapSpeechError(ev.error, language));
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
    };

    try {
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setErrorMsg(t.voice.unsupported);
      setListening(false);
    }
  };

  return (
    <div className="cyber-subpanel rounded-2xl p-3.5 sm:p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <label htmlFor="voice-lang-select" className="text-sm font-semibold text-slate-300">
            {t.voice.voiceLangLabel}:
          </label>
          <select
            id="voice-lang-select"
            value={settings.voiceLanguage}
            onChange={(e) =>
              updateSettings({ voiceLanguage: e.target.value as 'en-IN' | 'hi-IN' })
            }
            className="cyber-input rounded-xl px-3 py-2 text-sm font-medium"
          >
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">हिन्दी (Hindi)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={toggleListening}
          disabled={!supported}
          className={`btn-cyber inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm ${
            !supported
              ? 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed'
              : listening
                ? 'btn-cyber-danger'
                : 'btn-cyber-secondary text-cyan-200'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-cyan-300" />}
          <span>{listening ? t.voice.micStop : t.voice.micStart}</span>
        </button>
      </div>

      {listening && <p className="text-sm text-cyan-300 font-medium">{t.voice.listening}</p>}
      {!supported && <p className="text-sm text-amber-300">{t.voice.unsupported}</p>}
      {errorMsg && supported && <p className="text-sm text-amber-300">{errorMsg}</p>}
    </div>
  );
};

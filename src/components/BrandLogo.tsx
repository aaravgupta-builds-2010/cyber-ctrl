import React, { useState } from 'react';
import { useTranslation } from '../i18n';

export const HackerSilhouetteWatermark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 240 240"
    fill="none"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Original faint hooded-silhouette & shield outline (no government/police emblems) */}
    <path
      d="M120 24C86 24 62 50 56 88L46 146C42 170 58 192 84 198L120 206L156 198C182 192 198 170 194 146L184 88C178 50 154 24 120 24Z"
      stroke="currentColor"
      strokeWidth="2"
      strokeDasharray="6 6"
      opacity="0.3"
    />
    <path
      d="M120 44C95 44 76 66 72 96L68 128C82 114 99 108 120 108C141 108 158 114 172 128L168 96C164 66 145 44 120 44Z"
      fill="currentColor"
      opacity="0.1"
    />
    <path
      d="M72 152C82 132 98 122 120 122C142 122 158 132 168 152L176 192C158 202 140 208 120 208C100 208 82 202 64 192L72 152Z"
      fill="currentColor"
      opacity="0.12"
    />
    <rect x="92" y="88" width="20" height="4" rx="2" fill="#22d3ee" opacity="0.55" />
    <rect x="128" y="88" width="20" height="4" rx="2" fill="#38bdf8" opacity="0.55" />
  </svg>
);

export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { t } = useTranslation();
  const [pressed, setPressed] = useState(false);

  const handleKeycapTap = () => {
    setPressed(true);
    window.setTimeout(() => setPressed(false), 180);
  };

  return (
    <div className="flex flex-col">
      <div className="inline-flex items-center gap-2.5">
        <span
          className={`font-black tracking-tight text-slate-50 drop-shadow-[0_2px_10px_rgba(56,189,248,0.2)] ${
            compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[1.85rem]'
          }`}
        >
          {t.brand.cyber}
        </span>
        <button
          type="button"
          onClick={handleKeycapTap}
          aria-label="Cyber CTRL keycap"
          className={`ctrl-keycap ${pressed ? 'is-pressed' : ''} ${
            compact
              ? 'text-sm sm:text-base px-2.5 py-0.5 min-h-[34px]!'
              : 'text-lg sm:text-xl min-h-[40px]!'
          }`}
        >
          <span className="bg-gradient-to-b from-white to-cyan-200 bg-clip-text text-transparent">
            {t.brand.ctrl}
          </span>
        </button>
      </div>
      {!compact && (
        <p className="mt-2 text-xs sm:text-sm text-sky-200/85 font-medium tracking-wide">
          {t.brand.tagline}
        </p>
      )}
    </div>
  );
};

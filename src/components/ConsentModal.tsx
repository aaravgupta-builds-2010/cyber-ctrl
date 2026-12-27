import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useTranslation } from '../i18n';

interface ConsentModalProps {
  open: boolean;
  previewText?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConsentModal: React.FC<ConsentModalProps> = ({
  open,
  previewText,
  onCancel,
  onConfirm,
}) => {
  const { t } = useTranslation();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-modal-title"
      className="fixed inset-0 z-50 bg-[#02050e]/85 backdrop-blur-md p-4 flex items-center justify-center"
    >
      <div className="w-full max-w-lg rounded-3xl cyber-glass border-cyan-400/45 p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 id="consent-modal-title" className="text-xl font-extrabold text-white tracking-tight">
              {t.check.consentTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t.common.close}
            className="btn-cyber btn-cyber-secondary p-2.5 rounded-xl text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-slate-200 text-base leading-relaxed">{t.check.consentBody}</p>

        {previewText && (
          <div className="cyber-subpanel rounded-2xl p-3.5 text-xs text-sky-100/90 max-h-28 overflow-y-auto font-mono leading-relaxed">
            {previewText}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="btn-cyber btn-cyber-secondary px-4 py-2.5 rounded-xl font-semibold"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-cyber btn-cyber-primary px-5 py-2.5 rounded-xl font-extrabold"
          >
            {t.check.consentAccept}
          </button>
        </div>
      </div>
    </div>
  );
};

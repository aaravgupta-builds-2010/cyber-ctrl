import React, { useEffect, useState } from 'react';
import {
  Users,
  Phone,
  MessageCircle,
  Trash2,
  UserPlus,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRightCircle,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTranslation } from '../i18n';
import {
  buildTelUrl,
  buildWhatsAppAlertUrl,
  validatePhoneWithCountryCode,
} from '../utils/whatsapp';

export const FamilyPage: React.FC = () => {
  const {
    contacts,
    addContact,
    removeContact,
    safeWord,
    safeWordLocked,
    lockedSafeWordQuestion,
    unlockSafeWord,
    setSafeWordConfig,
  } = useApp();
  const { t, language } = useTranslation();

  // Contacts form state
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [phone, setPhone] = useState('+91');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [contactSaving, setContactSaving] = useState(false);
  const [alertNote, setAlertNote] = useState('');
  const [nextContactIdx, setNextContactIdx] = useState(0);

  // Safe Word state
  const [question, setQuestion] = useState(safeWord?.question ?? '');
  const [secretInput, setSecretInput] = useState(safeWord?.secretWord ?? '');
  const [revealWord, setRevealWord] = useState(false);
  const [safeSavedMsg, setSafeSavedMsg] = useState(false);
  const [safeWordSaving, setSafeWordSaving] = useState(false);
  const [safeWordError, setSafeWordError] = useState<string | null>(null);

  // Unlock prompt state (only shown if IndexedDB key was cleared on this browser)
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    setQuestion(safeWord?.question ?? lockedSafeWordQuestion ?? '');
    setSecretInput(safeWord?.secretWord ?? '');
  }, [safeWord, lockedSafeWordQuestion]);

  const extraSecrets = safeWord?.secretWord ? [safeWord.secretWord] : [];

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || contactSaving) return;
    const validation = validatePhoneWithCountryCode(phone, language);
    if (!validation.valid) {
      setPhoneError(validation.error ?? 'Invalid phone number');
      return;
    }
    setPhoneError(null);
    setContactSaving(true);
    try {
      await addContact({
        name: name.trim(),
        relation: relation.trim() || (language === 'hi' ? 'परिवार' : 'Family'),
        phone: validation.normalized,
      });
      setName('');
      setRelation('');
      setPhone('+91');
    } catch (err: unknown) {
      setPhoneError(err instanceof Error ? err.message : 'Failed to save contact');
    } finally {
      setContactSaving(false);
    }
  };

  const handleUnlockSafeWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword || unlocking) return;
    setUnlockError(null);
    setUnlocking(true);
    try {
      const ok = await unlockSafeWord(unlockPassword);
      if (!ok) {
        setUnlockError(t.family.unlockWrongPassword);
      } else {
        setUnlockPassword('');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleSaveSafeWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !secretInput.trim() || safeWordSaving) return;
    setSafeWordError(null);
    setSafeWordSaving(true);
    try {
      const ok = await setSafeWordConfig(
        {
          question: question.trim(),
          secretWord: secretInput.trim(),
          updatedAt: new Date().toISOString(),
        },
        unlockPassword || undefined,
      );
      if (!ok) {
        setSafeWordError(t.family.unlockDesc);
        return;
      }
      setRevealWord(false);
      setUnlockPassword('');
      setSafeSavedMsg(true);
      window.setTimeout(() => setSafeSavedMsg(false), 2500);
    } catch (err: unknown) {
      setSafeWordError(err instanceof Error ? err.message : 'Failed to save Safe Word');
    } finally {
      setSafeWordSaving(false);
    }
  };

  const activeContact = contacts.length > 0 ? contacts[nextContactIdx % contacts.length] : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
        {t.family.title}
      </h1>

      {/* Trusted Family Contacts & WhatsApp Alerts */}
      <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">
            {t.family.contactsTitle}
          </h2>
        </div>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          {t.family.contactsSub}
        </p>

        <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.family.nameLabel}
            className="cyber-input rounded-xl px-3.5 py-3"
          />
          <input
            type="text"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            placeholder={t.family.relationLabel}
            className="cyber-input rounded-xl px-3.5 py-3"
          />
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t.family.phoneLabel}
            className="cyber-input rounded-xl px-3.5 py-3"
          />

          {phoneError && (
            <p className="sm:col-span-3 text-sm text-red-400 font-semibold">{phoneError}</p>
          )}

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={contactSaving}
              className="btn-cyber btn-cyber-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl font-black"
            >
              <UserPlus className="w-5 h-5" />
              <span>{t.family.addContactBtn}</span>
            </button>
          </div>
        </form>

        {/* Optional Context Note */}
        <div className="space-y-2">
          <label htmlFor="wa-context" className="block text-sm font-semibold text-slate-300">
            {t.family.alertContextLabel}
          </label>
          <input
            id="wa-context"
            type="text"
            value={alertNote}
            onChange={(e) => setAlertNote(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'जैसे: अनजान कॉलर KYC के लिए OTP मांग रहा है'
                : 'e.g. Caller claiming to be police asked for money'
            }
            className="cyber-input w-full rounded-xl px-3.5 py-3"
          />
        </div>

        {/* Alert Next Contact Queue */}
        {activeContact && contacts.length > 1 && (
          <div className="rounded-2xl bg-gradient-to-r from-cyan-950/50 to-blue-950/40 border border-cyan-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-cyan-300 font-bold">
                {t.family.nextInQueue} ({(nextContactIdx % contacts.length) + 1}/{contacts.length})
              </p>
              <p className="font-bold text-white text-lg">
                {activeContact.name} ({activeContact.relation})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildWhatsAppAlertUrl(activeContact.phone, alertNote, language, extraSecrets)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-touch btn-cyber btn-cyber-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.family.sendWhatsApp}</span>
              </a>
              <button
                type="button"
                onClick={() => setNextContactIdx((i) => (i + 1) % contacts.length)}
                className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
              >
                <ArrowRightCircle className="w-4 h-4 text-cyan-300" />
                <span>{t.family.alertNextBtn}</span>
              </button>
            </div>
          </div>
        )}

        {/* Saved Contacts List */}
        {contacts.length === 0 ? (
          <p className="text-slate-400 text-sm">{t.family.noContacts}</p>
        ) : (
          <div className="space-y-3">
            {contacts.map((c) => (
              <div
                key={c.id}
                className="cyber-subpanel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-white text-lg">{c.name}</p>
                  <p className="text-sm text-slate-400">
                    {c.relation} • {c.phone}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={buildTelUrl(c.phone)}
                    className="btn-touch btn-cyber btn-cyber-blue inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.family.callDirect}</span>
                  </a>
                  <a
                    href={buildWhatsAppAlertUrl(c.phone, alertNote, language, extraSecrets)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-touch btn-cyber btn-cyber-emerald inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.family.sendWhatsApp}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void removeContact(c.id)}
                    aria-label={`${t.common.delete} ${c.name}`}
                    className="btn-cyber p-2.5 rounded-xl bg-red-950/35 border border-red-400/30 text-red-300 hover:bg-red-950/60 hover:border-red-400/60"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Feature 11: Family Safe Word */}
      <section className="cyber-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">
            {t.family.safeWordTitle}
          </h2>
        </div>

        <div className="cyber-subpanel rounded-2xl border-cyan-400/30 p-4 flex items-start gap-2.5 text-sm text-cyan-100 leading-relaxed">
          <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5 text-cyan-300" />
          <span>{t.family.safeWordWarning}</span>
        </div>

        {safeWordLocked && (
          <form
            onSubmit={handleUnlockSafeWord}
            className="rounded-2xl bg-amber-950/45 border border-amber-400/50 p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-amber-200 font-bold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{t.family.unlockTitle}</span>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{t.family.unlockDesc}</p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder={t.family.unlockPasswordPlaceholder}
                className="cyber-input flex-1 rounded-xl px-3.5 py-2.5"
              />
              <button
                type="submit"
                disabled={unlocking || !unlockPassword}
                className="btn-cyber btn-cyber-primary px-4 py-2.5 rounded-xl font-bold"
              >
                {unlocking ? t.family.unlockingBtn : t.family.unlockBtn}
              </button>
            </div>
            {unlockError && <p className="text-sm text-red-300 font-semibold">{unlockError}</p>}
          </form>
        )}

        <form onSubmit={handleSaveSafeWord} className="space-y-3.5">
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1.5">
              {t.family.questionLabel}
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'जैसे: हमारी शादी किस शहर में हुई थी?'
                  : 'e.g. What was our first pet’s name?'
              }
              className="cyber-input w-full rounded-xl px-3.5 py-3"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1.5">
              {t.family.secretLabel}
            </label>
            <input
              type={revealWord ? 'text' : 'password'}
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="••••••"
              className="cyber-input w-full rounded-xl px-3.5 py-3"
            />
          </div>

          {safeWordError && (
            <p className="text-sm text-red-400 font-semibold">{safeWordError}</p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="submit"
              disabled={safeWordSaving}
              className="btn-cyber btn-cyber-primary px-5 py-3 rounded-xl font-black"
            >
              {t.family.saveSafeWord}
            </button>
            <button
              type="button"
              onClick={() => setRevealWord((v) => !v)}
              className="btn-cyber btn-cyber-secondary inline-flex items-center gap-2 px-4 py-3 rounded-xl font-semibold"
            >
              {revealWord ? <EyeOff className="w-4 h-4 text-cyan-300" /> : <Eye className="w-4 h-4 text-cyan-300" />}
              <span>{revealWord ? t.family.hideWord : t.family.revealWord}</span>
            </button>
            {safeSavedMsg && (
              <span className="self-center text-sm font-bold text-emerald-300">
                {t.family.savedLocally}
              </span>
            )}
          </div>
        </form>

        {/* Test the Caller screen */}
        <div className="rounded-2xl bg-gradient-to-br from-blue-950/45 to-[#081229]/90 border border-sky-400/35 p-5 space-y-3.5">
          <h3 className="text-lg font-extrabold text-sky-200">{t.family.testCallerTitle}</h3>
          {safeWord && (
            <div className="cyber-subpanel rounded-xl p-4 space-y-1.5">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {t.family.questionLabel}:
              </p>
              <p className="font-bold text-white text-lg">{safeWord.question}</p>
              <p className="text-sm text-cyan-300 pt-1">
                {t.family.secretLabel}:{' '}
                <span className="font-mono font-bold">
                  {revealWord ? safeWord.secretWord : `•••••••• ${t.family.hiddenLabel}`}
                </span>
              </p>
            </div>
          )}
          <ul className="space-y-2 text-slate-100 leading-relaxed">
            {t.family.testCallerSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};

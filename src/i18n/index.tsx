import React, { createContext, useContext } from 'react';
import type { Language } from '../types/cyber';
import { en, type TranslationDict } from './en';
import { hi } from './hi';

interface LanguageContextValue {
  language: Language;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  t: en,
});

export const LanguageProvider: React.FC<{
  language: Language;
  children: React.ReactNode;
}> = ({ language, children }) => {
  const t = language === 'hi' ? hi : en;
  return <LanguageContext.Provider value={{ language, t }}>{children}</LanguageContext.Provider>;
};

export function useTranslation() {
  return useContext(LanguageContext);
}

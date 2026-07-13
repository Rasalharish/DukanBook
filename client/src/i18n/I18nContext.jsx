import { createContext, useContext, useState, useCallback } from 'react';
import en from './en.json';
import hi from './hi.json';
import ta from './ta.json';
import ml from './ml.json';

const locales = { en, hi, ta, ml };

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('khata_lang') || 'en');

  const t = useCallback((key) => {
    const keys = key.split('.');
    let value = locales[lang];
    for (const k of keys) {
      value = value?.[k];
    }
    return value ?? key;
  }, [lang]);

  const switchLang = (newLang) => {
    localStorage.setItem('khata_lang', newLang);
    setLang(newLang);
  };

  return (
    <I18nContext.Provider value={{ t, lang, switchLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

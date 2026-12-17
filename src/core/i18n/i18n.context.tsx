'use client';

/**
 * Client i18n (`en` / `bn`) for the storefront and admin.
 * The choice is kept in `localStorage` (`melo_lang`) and synced across tabs.
 *
 * Every `useI18n()` call reads the language through `useSyncExternalStore`, which renders the
 * server value (English) while that component hydrates and switches right after. Reading it once
 * in the provider instead breaks parts of the page that hydrate later (the navbar sits in a
 * Suspense boundary): they would hydrate in Bangla against English HTML and be rebuilt.
 */
import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore, ReactNode } from 'react';
import { EN, TranslationType } from './en';
import { BN } from './bn';

type SupportedLanguage = 'en' | 'bn';

interface I18nContextType {
  language: SupportedLanguage;
  t: TranslationType;
  setLanguage: (lang: SupportedLanguage) => void;
  toggleLanguage: () => void;
}

const STORAGE_KEY = 'melo_lang';

let current: SupportedLanguage | null = null;
const listeners = new Set<() => void>();
let storageListening = false;

function readSavedLanguage(): SupportedLanguage {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!storageListening) {
    storageListening = true;
    // Another tab changed the language.
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        current = e.newValue === 'bn' ? 'bn' : 'en';
        notify();
      }
    });
  }
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): SupportedLanguage {
  if (current === null) current = readSavedLanguage();
  return current;
}

const getServerSnapshot = (): SupportedLanguage => 'en';

function setLanguage(lang: SupportedLanguage) {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Private mode or storage full: the choice still applies to this visit.
  }
  notify();
}

/** Marks the part of the tree where `useI18n` may be used. */
const I18nContext = createContext(false);

/** Mounted in the root layout; `useI18n` must be called below it. */
export function I18nProvider({ children }: { children: ReactNode }) {
  return (
    <I18nContext.Provider value={true}>
      <DocumentLanguage />
      {children}
    </I18nContext.Provider>
  );
}

/** Keeps `<html lang>` in step with the chosen language, so screen readers pronounce Bangla correctly. */
function DocumentLanguage() {
  const language = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return null;
}

/** Returns `{ language, t, setLanguage, toggleLanguage }`; throws if called outside `I18nProvider`. */
export function useI18n(): I18nContextType {
  if (!useContext(I18nContext)) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  const language = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(
    () => ({
      language,
      t: language === 'bn' ? BN : EN,
      setLanguage,
      toggleLanguage: () => setLanguage(language === 'en' ? 'bn' : 'en'),
    }),
    [language]
  );
}

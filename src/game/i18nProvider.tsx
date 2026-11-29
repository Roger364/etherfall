import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  LANGS,
  detectLang,
  getLang,
  langMeta,
  setActiveLang,
  t as translate,
  tr as translateContent,
  type Lang,
} from './i18n';

interface I18nContextValue {
  lang: Lang;
  locale: string;
  setLang: (lang: Lang) => void;
  t: typeof translate;
  tr: typeof translateContent;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => detectLang());

  const setLang = useCallback((next: Lang) => {
    setActiveLang(next);
    setLangState(next);
  }, []);

  useEffect(() => {
    setActiveLang(lang);
  }, [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      locale: langMeta(lang).locale,
      setLang,
      t: translate,
      tr: translateContent,
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Components are always rendered inside LangProvider; this keeps standalone
    // use (tests, storybook) working with the module-level language.
    return {
      lang: getLang(),
      locale: langMeta().locale,
      setLang: setActiveLang,
      t: translate,
      tr: translateContent,
    };
  }
  return ctx;
}

export { LANGS };
export type { Lang };

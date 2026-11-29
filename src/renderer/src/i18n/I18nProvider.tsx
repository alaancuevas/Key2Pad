import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { translate, type Language, type TranslationKey } from './translations'

interface I18nContextValue {
  lang: Language
  setLang: (lang: Language) => void
  t: (key: TranslationKey) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }): JSX.Element {
  const [lang, setLangState] = useState<Language>('es')

  useEffect(() => {
    window.key2pad.getConfig('language').then((v) => {
      if (v === 'es' || v === 'en') setLangState(v)
    }).catch(() => {})
  }, [])

  const setLang = (next: Language): void => {
    setLangState(next)
    window.key2pad.setConfig('language', next).catch(() => {})
  }

  const t = (key: TranslationKey): string => translate(key, lang)

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be inside I18nProvider')
  return ctx
}

import { create } from 'zustand'
import en from './en.json'
import uk from './uk.json'

export type Locale = 'en' | 'uk'
export type TextKey = keyof typeof en

export const dictionaries: Record<Locale, Record<TextKey, string>> = { en, uk }

export function translate(locale: Locale, key: TextKey, vars?: Record<string, string | number>): string {
  const text = dictionaries[locale][key]
  return vars ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(vars[name] ?? match)) : text
}

export const useLocale = create<{ locale: Locale; setLocale: (locale: Locale) => void }>((set) => ({
  locale: 'en',
  setLocale: (locale) => set({ locale }),
}))

export function useT() {
  const locale = useLocale((s) => s.locale)
  return (key: TextKey, vars?: Record<string, string | number>) => translate(locale, key, vars)
}

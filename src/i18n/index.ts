import { createI18n } from 'vue-i18n'
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  isAppLocale,
  type AppLocale,
} from './types'
import zh from './locales/zh.json'
import en from './locales/en.json'
import ja from './locales/ja.json'
import ko from './locales/ko.json'
import hi from './locales/hi.json'
import type { MessageSchema } from './schema'

export type { MessageSchema }
export type { AppLocale }
export { APP_LOCALES, DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LOCALE_BCP47, isAppLocale } from './types'

function readStoredLocale(): AppLocale {
  try {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (isAppLocale(raw)) return raw
  } catch {
    /* ignore */
  }
  return DEFAULT_LOCALE
}

export const i18n = createI18n({
  legacy: false,
  locale: readStoredLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages: {
    zh,
    en,
    ja,
    ko,
    hi,
  },
})

export function setI18nLocale(locale: AppLocale) {
  i18n.global.locale.value = locale
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    /* ignore */
  }
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale
}

/** 启动时同步 html lang */
setI18nLocale(readStoredLocale())

export default i18n

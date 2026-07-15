/** 应用支持的语言（中文为默认） */
export type AppLocale = 'zh' | 'en' | 'ja' | 'ko' | 'hi'

export const APP_LOCALES: readonly AppLocale[] = ['zh', 'en', 'ja', 'ko', 'hi'] as const

export const DEFAULT_LOCALE: AppLocale = 'zh'

export const LOCALE_STORAGE_KEY = 'ai-film-locale'

/** localeCompare / Intl 用的 BCP 47 标签 */
export const LOCALE_BCP47: Record<AppLocale, string> = {
  zh: 'zh-CN',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
  hi: 'hi',
}

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (APP_LOCALES as readonly string[]).includes(value)
}

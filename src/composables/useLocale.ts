import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  APP_LOCALES,
  DEFAULT_LOCALE,
  setI18nLocale,
  type AppLocale,
} from '@/i18n'

/**
 * 语言切换 composable
 * - 持久化到 localStorage（ai-film-locale）
 * - 默认中文 zh
 */
export function useLocale() {
  const { locale, t } = useI18n()

  const currentLocale = computed({
    get: () => (isLocale(locale.value) ? locale.value : DEFAULT_LOCALE),
    set: (value: AppLocale) => setI18nLocale(value),
  })

  const localeOptions = computed(() =>
    APP_LOCALES.map((code) => ({
      code,
      label: t(`locale.${code}`),
    })),
  )

  function setLocale(next: AppLocale) {
    setI18nLocale(next)
  }

  return {
    t,
    locale: currentLocale,
    localeOptions,
    setLocale,
    supportedLocales: APP_LOCALES,
  }
}

function isLocale(value: string): value is AppLocale {
  return (APP_LOCALES as readonly string[]).includes(value)
}

/**
 * Merge time.* relative labels into locale JSON.
 * Run: node scripts/patch-time-i18n.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/i18n/locales')

const time = {
  zh: {
    justNow: '\u521a\u521a',
    minutesAgo: '{n} \u5206\u949f\u524d',
    hoursAgo: '{n} \u5c0f\u65f6\u524d',
    daysAgo: '{n} \u5929\u524d',
    monthDay: '{m}\u6708{d}\u65e5',
  },
  en: {
    justNow: 'Just now',
    minutesAgo: '{n} min ago',
    hoursAgo: '{n} h ago',
    daysAgo: '{n} d ago',
    monthDay: '{m}/{d}',
  },
  ja: {
    justNow: '\u305f\u3063\u305f\u4eca',
    minutesAgo: '{n} \u5206\u524d',
    hoursAgo: '{n} \u6642\u9593\u524d',
    daysAgo: '{n} \u65e5\u524d',
    monthDay: '{m}\u6708{d}\u65e5',
  },
  ko: {
    justNow: '\ubc29\uae08',
    minutesAgo: '{n}\ubd84 \uc804',
    hoursAgo: '{n}\uc2dc\uac04 \uc804',
    daysAgo: '{n}\uc77c \uc804',
    monthDay: '{m}\uc6d4 {d}\uc77c',
  },
  hi: {
    justNow: '\u0905\u092d\u0940',
    minutesAgo: '{n} \u092e\u093f\u0928\u091f \u092a\u0939\u0932\u0947',
    hoursAgo: '{n} \u0918\u0902\u091f\u0947 \u092a\u0939\u0932\u0947',
    daysAgo: '{n} \u0926\u093f\u0928 \u092a\u0939\u0932\u0947',
    monthDay: '{d}/{m}',
  },
}

for (const code of Object.keys(time)) {
  const path = join(dir, `${code}.json`)
  const data = JSON.parse(readFileSync(path, 'utf8'))
  data.time = time[code]
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log(code, data.time.justNow)
}

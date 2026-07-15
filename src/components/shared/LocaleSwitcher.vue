<script setup lang="ts">
import { useLocale } from '@/composables/useLocale'
import type { AppLocale } from '@/i18n'

/** 界面语言切换 */
const { t, locale, localeOptions, setLocale } = useLocale()

function onChange(e: Event) {
  const value = (e.target as HTMLSelectElement).value as AppLocale
  setLocale(value)
}
</script>

<template>
  <label class="locale-switcher">
    <span class="locale-switcher-label">{{ t('locale.label') }}</span>
    <select class="locale-switcher-select" :value="locale" :aria-label="t('locale.label')" @change="onChange">
      <option v-for="opt in localeOptions" :key="opt.code" :value="opt.code">
        {{ opt.label }}
      </option>
    </select>
  </label>
</template>

<style scoped>
.locale-switcher {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.locale-switcher-label {
  font-size: 12px;
  color: var(--text-muted, #64748b);
}

.locale-switcher-select {
  width: 100%;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface, var(--bg));
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.locale-switcher-select:focus {
  outline: 2px solid var(--accent, #6366f1);
  outline-offset: 1px;
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import { useLocale } from '@/composables/useLocale'
import type { AppLocale } from '@/i18n'

/** 界面语言切换（自定义下拉，避免原生 select 系统弹层） */
const { t, locale, localeOptions, setLocale } = useLocale()

const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)

const currentLabel = computed(() => {
  const hit = localeOptions.value.find((o) => o.code === locale.value)
  return hit?.label ?? locale.value
})

function toggle() {
  open.value = !open.value
}

function pick(code: AppLocale) {
  setLocale(code)
  open.value = false
}

function onDocPointerDown(e: PointerEvent) {
  const el = e.target as Node | null
  if (!el || !rootRef.value?.contains(el)) open.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown)
})
</script>

<template>
  <div ref="rootRef" class="locale-switcher" :class="{ open }">
    <span class="locale-switcher-label">{{ t('locale.label') }}</span>
    <button
      type="button"
      class="locale-switcher-trigger"
      :aria-label="t('locale.label')"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="locale-switcher-value">{{ currentLabel }}</span>
      <NavIcon name="chevronDown" class="locale-switcher-chevron" />
    </button>
    <div
      v-if="open"
      class="locale-switcher-menu"
      role="listbox"
      :aria-label="t('locale.label')"
      @click.stop
    >
      <button
        v-for="opt in localeOptions"
        :key="opt.code"
        type="button"
        class="locale-switcher-item"
        role="option"
        :aria-selected="locale === opt.code"
        :class="{ active: locale === opt.code }"
        @click="pick(opt.code)"
      >
        <span>{{ opt.label }}</span>
        <NavIcon v-if="locale === opt.code" name="check" class="locale-switcher-check" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.locale-switcher {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.locale-switcher-label {
  font-size: 12px;
  color: var(--text2, var(--text-muted, #64748b));
}

.locale-switcher-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 90%, transparent);
  backdrop-filter: blur(14px);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.locale-switcher.open .locale-switcher-trigger,
.locale-switcher-trigger:hover {
  background: var(--card);
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 40%, var(--border));
}

.locale-switcher-value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.locale-switcher-chevron {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  opacity: 0.7;
  transition: transform 0.15s ease;
}

.locale-switcher.open .locale-switcher-chevron {
  transform: rotate(180deg);
}

.locale-switcher-menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 40;
  min-width: 140px;
  padding: 8px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, var(--bg));
  backdrop-filter: blur(18px);
  box-shadow: 0 18px 48px var(--shadow);
  color: var(--text);
}

.locale-switcher-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: none;
  border-radius: 12px;
  background: transparent;
  padding: 10px 12px;
  font: inherit;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
  text-align: left;
}

.locale-switcher-item:hover,
.locale-switcher-item.active {
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 14%, transparent);
}

.locale-switcher-item.active {
  color: var(--nav-active-solid, #6366f1);
  font-weight: 600;
}

.locale-switcher-check {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  opacity: 0.9;
}

.locale-switcher-check :deep(.icon),
.locale-switcher-chevron :deep(.icon) {
  width: 14px;
  height: 14px;
}
</style>

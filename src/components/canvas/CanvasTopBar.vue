<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'
import { useTheme } from '@/composables/useTheme'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import {
  CANVAS_ASPECT_OPTIONS,
  CANVAS_STYLE_CATS,
  CANVAS_STYLE_PRESETS,
  type CanvasStyleCat,
} from '@/types/canvas'
import type { ProjectTreeNode, WorkflowStageId } from '@/types'
import type { NavOrigin } from '@/utils/navOrigin'
import { mergeOrigin, originBackLocation } from '@/utils/navOrigin'

type MenuKey = 'style' | 'ratio' | 'episode' | null

const props = defineProps<{
  returnProjectId?: string
  returnEpisodeId?: string
  returnFrom?: WorkflowStageId | null
  projectName?: string
  episodeName?: string
  episodes?: ProjectTreeNode[]
  canvasProjectMode?: boolean
  navOrigin?: NavOrigin
}>()

const emit = defineEmits<{
  switchEpisode: [id: string]
}>()

const { t } = useI18n()
const router = useRouter()
const { themeIconKey, toggleTheme } = useTheme()
const canvas = useCanvasDocument()

const openMenu = ref<MenuKey>(null)
const styleCat = ref<CanvasStyleCat>('all')
const styleQuery = ref('')
const showStyleSearch = ref(false)

const title = computed({
  get: () => canvas.doc.value?.title ?? '',
  set: (v: string) => canvas.setTitle(v),
})

const aspectRatio = computed({
  get: () => canvas.doc.value?.aspectRatio ?? '9:16',
  set: (v: string) => {
    canvas.setAspectRatio(v)
    void canvas.persist()
  },
})

const styleLabel = computed({
  get: () => canvas.doc.value?.styleLabel ?? '',
  set: (v: string) => {
    canvas.setStyleLabel(v)
    void canvas.persist()
  },
})

const canReturnWorkspace = computed(
  () => !!props.returnProjectId && !!props.returnEpisodeId && !!props.returnFrom,
)

const canReturnStudio = computed(
  () => !!props.returnProjectId && (props.canvasProjectMode || !props.returnFrom),
)

const returnLabel = computed(() => {
  if (props.returnFrom === 'assets') return t('canvas.returnToAssets')
  if (props.returnFrom === 'script') return t('canvas.returnToScript')
  if (props.returnFrom === 'storyboard') return t('canvas.returnToWorkspace')
  if (props.navOrigin === 'home') return t('common.backHome')
  if (props.canvasProjectMode || !props.returnFrom) return t('canvas.returnToProjects')
  return t('canvas.returnToWorkspace')
})

const episodeList = computed(() =>
  (props.episodes ?? []).filter((n) => n.type === 'episode').sort((a, b) => a.order - b.order),
)

const showEpisodeSwitcher = computed(
  () => !!props.canvasProjectMode && episodeList.value.length > 0,
)

const styleTriggerLabel = computed(() => {
  const id = styleLabel.value
  if (!id) return t('canvas.styleLibrary')
  if (id === 'custom') return t('canvas.videoConsole.styles.custom')
  const key = `canvas.videoConsole.styles.${id}`
  const translated = t(key)
  return translated === key ? id : translated
})

const aspectTriggerLabel = computed(() => {
  const opt = CANVAS_ASPECT_OPTIONS.find((r) => r.id === aspectRatio.value)
  if (!opt) return aspectRatio.value
  return t(`canvas.ratios.${opt.labelKey}`)
})

const filteredStyles = computed(() => {
  const q = styleQuery.value.trim().toLowerCase()
  return CANVAS_STYLE_PRESETS.filter((s) => {
    if (styleCat.value !== 'all' && s.cat !== styleCat.value) return false
    if (!q) return true
    const name = t(`canvas.videoConsole.styles.${s.id}`).toLowerCase()
    return name.includes(q) || s.id.toLowerCase().includes(q)
  })
})

function toggleMenu(key: Exclude<MenuKey, null>) {
  openMenu.value = openMenu.value === key ? null : key
  if (openMenu.value !== 'style') {
    showStyleSearch.value = false
    styleQuery.value = ''
  }
}

function closeMenus() {
  openMenu.value = null
  showStyleSearch.value = false
}

function onDocPointerDown(e: PointerEvent) {
  const el = e.target as HTMLElement | null
  if (el?.closest?.('.ff-menu-root')) return
  closeMenus()
}

function pickStyle(id: string) {
  styleLabel.value = id
  closeMenus()
}

function pickAspect(id: string) {
  aspectRatio.value = id
  closeMenus()
}

function onThemeClick(e: MouseEvent) {
  toggleTheme(e.clientX, e.clientY)
}

function goHome() {
  router.push('/')
}

async function goBackStudio() {
  await canvas.persist({ flush: true })
  await router.push(originBackLocation(props.navOrigin ?? 'studio', 'canvas'))
}

async function goBackWorkspace() {
  if (canReturnWorkspace.value) {
    await canvas.persist({ flush: true })
    await router.push({
      name: 'project-workspace',
      params: { id: props.returnProjectId },
      query: mergeOrigin(
        {
          episodeId: props.returnEpisodeId,
          stage: props.returnFrom ?? 'assets',
        },
        props.navOrigin ?? 'studio',
      ),
    })
    return
  }
  if (canReturnStudio.value) {
    await goBackStudio()
  }
}

function onPickEpisode(id: string) {
  openMenu.value = null
  emit('switchEpisode', id)
}

async function onTitleBlur() {
  await canvas.persist()
}

function outputCanvasJson() {
  const json = canvas.exportWorkflowJson()
  console.log('[FilmFlow Canvas JSON]\n' + json)
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown)
})
</script>

<template>
  <header class="ff-top">
    <div class="ff-top-left-wrap">
      <button
        v-if="canReturnWorkspace || canReturnStudio"
        type="button"
        class="ff-chip ff-return"
        :title="returnLabel"
        @click="goBackWorkspace"
      >
        <NavIcon name="back" />
        <span>{{ returnLabel }}</span>
      </button>
      <button
        v-else
        type="button"
        class="ff-brand-name"
        :title="t('common.backHome')"
        @click="goHome"
      >
        {{ t('common.brand') }}
      </button>
      <div class="ff-top-left">
        <div v-if="projectName" class="ff-scope-meta">
          <span class="ff-scope-project">{{ projectName }}</span>
          <span v-if="episodeName" class="ff-scope-sep">/</span>
          <div v-if="showEpisodeSwitcher" class="ff-menu-root ff-ep-root">
            <button
              type="button"
              class="ff-chip ff-ep-trigger"
              :class="{ open: openMenu === 'episode' }"
              @click="toggleMenu('episode')"
            >
              <span>{{ episodeName }}</span>
              <NavIcon name="chevronDown" />
            </button>
            <div v-if="openMenu === 'episode'" class="ff-pop ff-ep-menu">
              <button
                v-for="ep in episodeList"
                :key="ep.id"
                type="button"
                class="ff-ep-item"
                :class="{ active: ep.id === returnEpisodeId }"
                @click="onPickEpisode(ep.id)"
              >
                {{ ep.name?.trim() || t('projects.untitledEpisode') }}
              </button>
            </div>
          </div>
          <span v-else-if="episodeName" class="ff-scope-episode">{{ episodeName }}</span>
        </div>
        <input
          v-model="title"
          class="ff-title"
          :placeholder="t('canvas.untitled')"
          @blur="onTitleBlur"
        />
        <span class="ff-saved">{{ t('canvas.savedLocal') }}</span>
      </div>
    </div>
    <div class="ff-top-right">
      <button
        type="button"
        class="ff-chip ff-output-json"
        :title="t('canvas.outputJson')"
        @click="outputCanvasJson"
      >
        <NavIcon name="fileText" />
        <span>{{ t('canvas.outputJson') }}</span>
      </button>

      <div class="ff-menu-root">
        <button
          type="button"
          class="ff-chip"
          :class="{ open: openMenu === 'style' }"
          :aria-expanded="openMenu === 'style'"
          @click="toggleMenu('style')"
        >
          <NavIcon name="style" />
          <span class="ff-chip-label">{{ styleTriggerLabel }}</span>
          <NavIcon name="chevronDown" />
        </button>
        <div
          v-if="openMenu === 'style'"
          class="ff-pop ff-style-pop"
          role="dialog"
          :aria-label="t('canvas.styleLibrary')"
          @click.stop
        >
          <div class="ff-style-head">
            <strong>{{ t('canvas.styleLibrary') }}</strong>
            <div class="ff-style-tabs">
              <button
                v-for="cat in CANVAS_STYLE_CATS"
                :key="cat"
                type="button"
                class="ff-style-tab"
                :class="{ active: styleCat === cat }"
                @click="styleCat = cat"
              >
                {{ t(`canvas.videoConsole.styleCats.${cat}`) }}
              </button>
            </div>
            <button
              type="button"
              class="ff-style-search-btn"
              :class="{ active: showStyleSearch }"
              :title="t('canvas.videoConsole.styleSearch')"
              @click="showStyleSearch = !showStyleSearch"
            >
              <NavIcon name="search" />
            </button>
          </div>
          <input
            v-if="showStyleSearch"
            v-model="styleQuery"
            class="ff-style-search"
            type="search"
            :placeholder="t('canvas.videoConsole.styleSearch')"
          />
          <div class="ff-style-grid">
            <button
              type="button"
              class="ff-style-card is-custom"
              :class="{ active: styleLabel === 'custom' }"
              @click="pickStyle('custom')"
            >
              <span class="ff-style-custom-ico">
                <NavIcon name="plus" />
              </span>
              <span>{{ t('canvas.videoConsole.styles.custom') }}</span>
            </button>
            <button
              v-for="s in filteredStyles"
              :key="s.id"
              type="button"
              class="ff-style-card"
              :class="[`tone-${s.tone}`, { active: styleLabel === s.id }]"
              @click="pickStyle(s.id)"
            >
              <span class="ff-style-card-label">{{
                t(`canvas.videoConsole.styles.${s.id}`)
              }}</span>
              <span v-if="styleLabel === s.id" class="ff-style-check">
                <NavIcon name="check" />
              </span>
            </button>
          </div>
        </div>
      </div>

      <div class="ff-menu-root">
        <button
          type="button"
          class="ff-chip"
          :class="{ open: openMenu === 'ratio' }"
          :aria-expanded="openMenu === 'ratio'"
          :aria-label="t('canvas.aspectRatio')"
          @click="toggleMenu('ratio')"
        >
          <NavIcon name="aspect" />
          <span>{{ aspectTriggerLabel }}</span>
          <NavIcon name="chevronDown" />
        </button>
        <div
          v-if="openMenu === 'ratio'"
          class="ff-pop ff-ratio-pop"
          role="listbox"
          :aria-label="t('canvas.aspectRatio')"
          @click.stop
        >
          <button
            v-for="r in CANVAS_ASPECT_OPTIONS"
            :key="r.id"
            type="button"
            class="ff-ratio-item"
            :class="{ active: aspectRatio === r.id }"
            role="option"
            :aria-selected="aspectRatio === r.id"
            @click="pickAspect(r.id)"
          >
            <span class="ff-ratio-ico" :data-shape="r.icon" aria-hidden="true" />
            <span>{{ t(`canvas.ratios.${r.labelKey}`) }}</span>
            <NavIcon v-if="aspectRatio === r.id" name="check" class="ff-ratio-check" />
          </button>
        </div>
      </div>

      <LocaleSwitcher />
      <button type="button" class="ff-ghost" @click="onThemeClick">
        <NavIcon :name="themeIconKey" />
      </button>
    </div>
  </header>
</template>

<style scoped>
.ff-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  pointer-events: none;
}
.ff-top-left-wrap,
.ff-top-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  pointer-events: auto;
}
.ff-top-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 88%, transparent);
  backdrop-filter: blur(14px);
}
.ff-scope-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 280px;
  font-size: 12px;
  color: var(--text2);
  white-space: nowrap;
}
.ff-scope-project {
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
}
.ff-scope-sep {
  opacity: 0.5;
}
.ff-ep-root {
  position: relative;
}
.ff-ep-trigger {
  max-width: 140px;
}
.ff-ep-trigger span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.ff-ep-menu {
  left: 0;
  right: auto;
  min-width: 180px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ff-ep-item {
  border: none;
  background: transparent;
  color: var(--text);
  text-align: left;
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
}
.ff-ep-item:hover,
.ff-ep-item.active {
  background: var(--card);
}
.ff-brand-name {
  border: none;
  background: var(--nav-item-active);
  padding: 0;
  cursor: pointer;
  font: inherit;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.03em;
  white-space: nowrap;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 3px 8px var(--nav-item-shadow));
  transition: transform 0.15s ease, filter 0.15s ease;
}
.ff-brand-name:hover {
  transform: scale(1.03);
  filter: drop-shadow(0 4px 12px var(--nav-item-shadow)) brightness(1.06);
}
.ff-return {
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 38%, var(--border));
  color: var(--nav-active-solid, #6366f1);
  font-weight: 600;
}
.ff-title {
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  min-width: 72px;
  max-width: 200px;
}
.ff-saved {
  font-size: 11px;
  color: var(--text3);
  white-space: nowrap;
}
.ff-ghost {
  border: none;
  background: transparent;
  color: var(--text);
  width: 34px;
  height: 34px;
  border-radius: 10px;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-ghost:hover {
  background: var(--card);
}
.ff-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 90%, transparent);
  backdrop-filter: blur(14px);
  color: var(--text);
  border-radius: 999px;
  padding: 7px 12px;
  font-size: 12px;
  cursor: pointer;
  max-width: 220px;
}
.ff-chip:hover,
.ff-chip.open {
  background: var(--card);
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 40%, var(--border));
}
.ff-chip-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-output-json {
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 38%, var(--border));
  color: var(--nav-active-solid, #6366f1);
}
.ff-chip :deep(.icon) {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.ff-menu-root {
  position: relative;
}

.ff-pop {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 40;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, var(--bg));
  backdrop-filter: blur(18px);
  box-shadow: 0 18px 48px var(--shadow);
  color: var(--text);
}

.ff-style-pop {
  width: min(720px, calc(100vw - 24px));
  max-height: min(480px, 70vh);
  overflow: auto;
  padding: 14px;
}
.ff-style-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.ff-style-head strong {
  font-size: 15px;
  font-weight: 650;
  color: var(--text);
  flex-shrink: 0;
}
.ff-style-tabs {
  display: flex;
  gap: 6px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
}
.ff-style-tab {
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 70%, transparent);
  color: var(--text2);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.ff-style-tab.active {
  background: var(--nav-active);
  border-color: transparent;
  color: #fff;
}
.ff-style-search-btn {
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  color: var(--text2);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-style-search-btn.active {
  border-color: color-mix(in srgb, var(--nav-active-solid) 45%, var(--border));
  color: var(--nav-active-solid);
}
.ff-style-search {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  outline: none;
  background: color-mix(in srgb, var(--card) 55%, transparent);
  color: var(--text);
}
.ff-style-search::placeholder {
  color: var(--text3);
}
.ff-style-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
.ff-style-card {
  position: relative;
  aspect-ratio: 4 / 3;
  border: 1px solid transparent;
  border-radius: 14px;
  overflow: hidden;
  cursor: pointer;
  padding: 0;
  color: #fff;
  text-align: center;
  background: var(--card);
}
.ff-style-card.active {
  border-color: var(--nav-active-solid);
  box-shadow: 0 0 0 1px var(--nav-active-solid), 0 8px 24px var(--glow);
}
.ff-style-card.is-custom {
  background: color-mix(in srgb, var(--card) 80%, transparent);
  color: var(--text2);
  border-color: var(--border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
}
.ff-style-card.is-custom.active {
  color: var(--nav-active-solid);
  border-color: var(--nav-active-solid);
}
.ff-style-custom-ico {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--sidebar-bg) 80%, transparent);
  border: 1px solid var(--border);
  display: grid;
  place-items: center;
  color: inherit;
}
.ff-style-card-label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 22px 8px 10px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.62), transparent);
}
.ff-style-check {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--nav-active);
  display: grid;
  place-items: center;
  color: #fff;
}
.ff-style-check :deep(.icon) {
  width: 12px;
  height: 12px;
}
.ff-style-card.tone-cyber {
  background: linear-gradient(145deg, #0f172a, #7c3aed 55%, #22d3ee);
}
.ff-style-card.tone-desert {
  background: linear-gradient(145deg, #92400e, #f59e0b 50%, #fde68a);
}
.ff-style-card.tone-palace {
  background: linear-gradient(145deg, #3b1d1d, #b45309 55%, #fcd34d);
}
.ff-style-card.tone-noir {
  background: linear-gradient(145deg, #0c0a09, #334155 60%, #64748b);
}
.ff-style-card.tone-blossom {
  background: linear-gradient(145deg, #9d174d, #fda4af 50%, #fce7f3);
}
.ff-style-card.tone-film {
  background: linear-gradient(145deg, #57534e, #a8a29e 45%, #f5f5f4);
}
.ff-style-card.tone-soft {
  background: linear-gradient(145deg, #9a3412, #fb923c 50%, #fed7aa);
}
.ff-style-card.tone-mountain {
  background: linear-gradient(145deg, #1e3a5f, #64748b 50%, #cbd5e1);
}
.ff-style-card.tone-retro {
  background: linear-gradient(145deg, #44403c, #a8a29e 40%, #d6d3d1);
}
.ff-style-card.tone-night {
  background: linear-gradient(145deg, #111827, #1e3a8a 55%, #f59e0b);
}
.ff-style-card.tone-neon {
  background: linear-gradient(145deg, #020617, #db2777 45%, #22d3ee);
}

.ff-ratio-pop {
  min-width: 200px;
  padding: 8px;
}
.ff-ratio-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  border: none;
  border-radius: 12px;
  background: transparent;
  padding: 10px 12px;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
  text-align: left;
}
.ff-ratio-item:hover,
.ff-ratio-item.active {
  background: color-mix(in srgb, var(--nav-active-solid) 14%, transparent);
}
.ff-ratio-item.active {
  color: var(--nav-active-solid);
  font-weight: 600;
}
.ff-ratio-check {
  margin-left: auto;
  opacity: 0.9;
}
.ff-ratio-check :deep(.icon) {
  width: 14px;
  height: 14px;
}
.ff-ratio-ico {
  width: 18px;
  height: 14px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  flex-shrink: 0;
  opacity: 0.75;
}
.ff-ratio-ico[data-shape='landscape'] {
  width: 18px;
  height: 11px;
}
.ff-ratio-ico[data-shape='cinema'] {
  width: 20px;
  height: 8px;
}
.ff-ratio-ico[data-shape='portrait'] {
  width: 10px;
  height: 16px;
}
.ff-ratio-ico[data-shape='softPortrait'] {
  width: 12px;
  height: 16px;
}
.ff-ratio-ico[data-shape='classic'] {
  width: 15px;
  height: 12px;
}
.ff-ratio-ico[data-shape='square'] {
  width: 14px;
  height: 14px;
}

.ff-top-right :deep(.locale-switcher) {
  width: auto;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}
.ff-top-right :deep(.locale-switcher-label) {
  display: none;
}
.ff-top-right :deep(.locale-switcher-trigger) {
  width: auto;
  min-width: 88px;
  padding: 7px 12px;
  font-size: 12px;
}
.ff-top-right :deep(.locale-switcher-menu) {
  left: auto;
  right: 0;
  min-width: 148px;
}

@media (max-width: 900px) {
  .ff-style-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>

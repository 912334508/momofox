<script setup lang="ts">
/**
 * 视频节点 · 编辑栏（仅本 kind）
 * 对齐参考截图：风格库 / 模型选择 / 画幅下拉 + 分辨率 / 时长 / 参考模式等。
 */
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import { videoConfigFromData, videoConfigToDataPatch } from '@/canvas/workflow'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import type { CanvasFlowNode } from '@/types/canvas'

type MenuKey =
  | 'style'
  | 'model'
  | 'ratio'
  | 'resolution'
  | 'duration'
  | 'refMode'
  | 'more'
  | null

type StyleCat = 'all' | 'live' | '2d' | '3d'

const VIDEO_MODELS = [
  {
    id: 'seedance_2_fast',
    labelKey: 'fastVip',
    descKey: 'fastVipDesc',
    vip: true,
  },
  {
    id: 'seedance_2',
    labelKey: 'vip',
    descKey: 'vipDesc',
    vip: true,
  },
  {
    id: 'seedance_2_mini',
    labelKey: 'mini',
    descKey: 'miniDesc',
    vip: false,
  },
] as const

const STYLE_PRESETS = [
  { id: 'cyberpunk', cat: '2d' as const, tone: 'cyber' },
  { id: 'retroAtompunk', cat: '3d' as const, tone: 'desert' },
  { id: 'palaceIntrigue', cat: 'live' as const, tone: 'palace' },
  { id: 'domesticSuspense', cat: 'live' as const, tone: 'noir' },
  { id: 'ancientIdol', cat: 'live' as const, tone: 'blossom' },
  { id: 'japaneseYouth', cat: 'live' as const, tone: 'film' },
  { id: 'koreanDrama', cat: 'live' as const, tone: 'soft' },
  { id: 'wuxia', cat: 'live' as const, tone: 'mountain' },
  { id: 'ninetiesMovie', cat: 'live' as const, tone: 'retro' },
  { id: 'retroHollywood', cat: 'live' as const, tone: 'night' },
  { id: 'neonCyber', cat: '2d' as const, tone: 'neon' },
] as const

const RATIO_OPTIONS = [
  { id: 'auto', icon: 'auto' },
  { id: '16:9', icon: 'landscape' },
  { id: '21:9', icon: 'cinema' },
  { id: '9:16', icon: 'portrait' },
  { id: '4:3', icon: 'classic' },
] as const

const RESOLUTIONS = ['480P', '720P', '1080P'] as const
const DURATIONS = [5, 10, 15] as const
const REF_MODES = ['full', 'subject', 'frames'] as const

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const openMenu = ref<MenuKey>(null)
const styleCat = ref<StyleCat>('all')
const styleQuery = ref('')
const showStyleSearch = ref(false)
const seedDraft = ref('')

const config = computed(() => videoConfigFromData(props.node.data))
const generating = computed(() => config.value.status === 'running')
const styleValue = computed(() => config.value.styleLabel || 'cyberpunk')
const ratioValue = computed(() => config.value.ratio || '16:9')
const resolutionValue = computed(() => config.value.resolution || '720P')
const durationValue = computed(() => config.value.duration || 10)
const refModeValue = computed(() => config.value.refMode || 'full')
const modelValue = computed(() => config.value.model || VIDEO_MODELS[0].id)

const incomingRefs = computed(() => bridge?.getIncomingRefs(props.node.id) ?? [])
const refThumb = computed(() => {
  const hit = incomingRefs.value.find(
    (r) =>
      !!r.mediaUrl &&
      (r.kind === 'image' ||
        r.kind === 'prop' ||
        r.kind === 'character' ||
        r.kind === 'scene'),
  )
  return hit?.mediaUrl || config.value.thumbUrl || ''
})
const showRef = computed(() => !!refThumb.value)
const refEdgeId = computed(
  () =>
    incomingRefs.value.find(
      (r) =>
        !!r.mediaUrl &&
        (r.kind === 'image' ||
          r.kind === 'prop' ||
          r.kind === 'character' ||
          r.kind === 'scene'),
    )?.edgeId,
)

const styleLabel = computed(() => {
  if (styleValue.value === 'custom') return t('canvas.videoConsole.styles.custom')
  const key = `canvas.videoConsole.styles.${styleValue.value}`
  const translated = t(key)
  return translated === key ? styleValue.value : translated
})

const modelMeta = computed(
  () => VIDEO_MODELS.find((m) => m.id === modelValue.value) ?? VIDEO_MODELS[0],
)

const modelShortLabel = computed(() =>
  t(`canvas.videoConsole.models.${modelMeta.value.labelKey}`),
)

const ratioLabel = computed(() => {
  const id = ratioValue.value
  if (id === 'auto') return t('canvas.videoConsole.ratios.auto')
  if (id === '16:9') return t('canvas.videoConsole.ratios.landscape')
  if (id === '21:9') return t('canvas.videoConsole.ratios.cinema')
  if (id === '9:16') return t('canvas.videoConsole.ratios.portrait')
  return id
})

const refModeLabel = computed(() =>
  t(`canvas.videoConsole.refModes.${refModeValue.value}`),
)

const filteredStyles = computed(() => {
  const q = styleQuery.value.trim().toLowerCase()
  return STYLE_PRESETS.filter((s) => {
    if (styleCat.value !== 'all' && s.cat !== styleCat.value) return false
    if (!q) return true
    const name = t(`canvas.videoConsole.styles.${s.id}`).toLowerCase()
    return name.includes(q) || s.id.toLowerCase().includes(q)
  })
})

const creditCost = computed(() => {
  const base = modelValue.value === 'seedance_2_mini' ? 6 : 11
  const resMul = resolutionValue.value === '1080P' ? 1.4 : resolutionValue.value === '480P' ? 0.7 : 1
  return Math.max(1, Math.round(base * durationValue.value * resMul))
})

function patch(p: Parameters<typeof videoConfigToDataPatch>[0], persist = false) {
  bridge?.onUpdateData(props.node.id, videoConfigToDataPatch(p), persist)
}

function closeMenus() {
  openMenu.value = null
  showStyleSearch.value = false
}

function toggleMenu(key: Exclude<MenuKey, null>) {
  openMenu.value = openMenu.value === key ? null : key
  if (key === 'more') seedDraft.value = config.value.seed || ''
  if (key !== 'style') showStyleSearch.value = false
}

function onDocPointerDown(ev: PointerEvent) {
  const el = ev.target as HTMLElement | null
  if (!el?.closest?.('.ff-video-menu-root')) closeMenus()
}

function soon() {
  window.alert(t('canvas.videoConsole.comingSoon'))
}

function onClearRef() {
  if (refEdgeId.value) {
    bridge?.removeIncomingRef(refEdgeId.value)
    return
  }
  patch({ thumbUrl: undefined }, true)
}

function pickStyle(id: string) {
  patch({ styleLabel: id }, true)
  closeMenus()
}

function pickModel(id: string) {
  patch({ model: id }, true)
  closeMenus()
}

function pickRatio(id: string) {
  patch({ ratio: id }, true)
  closeMenus()
}

function pickResolution(v: string) {
  patch({ resolution: v }, true)
  closeMenus()
}

function pickDuration(v: number) {
  patch({ duration: v }, true)
  closeMenus()
}

function pickRefMode(v: string) {
  patch({ refMode: v }, true)
  closeMenus()
}

function commitSeed() {
  const v = seedDraft.value.trim()
  patch({ seed: v || undefined }, true)
}

function insertCameraHint() {
  const hint = t('canvas.videoConsole.cameraHint')
  const cur = config.value.prompt || ''
  const next = cur.trim() ? `${cur.trim()}，${hint}` : hint
  patch({ prompt: next }, true)
}

function onGenerate() {
  void bridge?.onGenerate()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    kind="video"
    :enabled="true"
    frame-class="is-video"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div class="ff-edit-top">
        <div v-if="showRef" class="ff-ref">
          <img :src="refThumb" :alt="config.title || ''" />
          <button
            type="button"
            class="ff-ref-x"
            :title="t('canvas.videoConsole.removeRef')"
            @click="onClearRef"
          >
            ×
          </button>
        </div>

        <div class="ff-prompt-wrap">
          <textarea
            :value="config.prompt"
            rows="2"
            :placeholder="t('canvas.videoConsole.promptPlaceholder')"
            autocomplete="off"
            :style="{ height: `${Math.max(promptHeight, 64)}px` }"
            @mousedown.stop
            @input="patch({ prompt: ($event.target as HTMLTextAreaElement).value })"
          />
          <button
            type="button"
            class="ff-expand-hint"
            :title="t('canvas.videoConsole.utils.expand')"
            tabindex="-1"
            @click="soon"
          >
            <NavIcon name="expand" />
          </button>
        </div>
      </div>

      <div class="ff-edit-foot" @click.stop>
        <button
          type="button"
          class="ff-ico"
          :title="t('canvas.videoConsole.upload')"
          @click="soon"
        >
          <NavIcon name="plus" />
        </button>
        <button
          type="button"
          class="ff-ico"
          :title="t('canvas.videoConsole.mention')"
          @click="soon"
        >
          <NavIcon name="at" />
        </button>

        <!-- 风格库 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill"
            :class="{ open: openMenu === 'style' }"
            @click="toggleMenu('style')"
          >
            <NavIcon name="style" />
            <span class="ff-pill-text">{{ styleLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'style'" class="ff-style-panel" @click.stop>
            <div class="ff-style-head">
              <strong>{{ t('canvas.videoConsole.styleLibrary') }}</strong>
              <div class="ff-style-tabs">
                <button
                  v-for="cat in (['all', 'live', '2d', '3d'] as const)"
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
                :class="{ active: styleValue === 'custom' }"
                @click="pickStyle('custom')"
              >
                <span class="ff-style-custom-ico">
                  <NavIcon name="pencil" />
                </span>
                <span>{{ t('canvas.videoConsole.styles.custom') }}</span>
              </button>
              <button
                v-for="s in filteredStyles"
                :key="s.id"
                type="button"
                class="ff-style-card"
                :class="[`tone-${s.tone}`, { active: styleValue === s.id }]"
                @click="pickStyle(s.id)"
              >
                <span class="ff-style-card-label">{{
                  t(`canvas.videoConsole.styles.${s.id}`)
                }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 模型选择 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill"
            :class="{ open: openMenu === 'model' }"
            @click="toggleMenu('model')"
          >
            <NavIcon name="sliders" />
            <span class="ff-pill-text">{{ modelShortLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'model'" class="ff-drop-panel ff-model-panel" @click.stop>
            <div class="ff-drop-title">{{ t('canvas.videoConsole.modelSelect') }}</div>
            <button
              v-for="m in VIDEO_MODELS"
              :key="m.id"
              type="button"
              class="ff-model-item"
              :class="{ active: modelValue === m.id }"
              @click="pickModel(m.id)"
            >
              <span class="ff-model-ico" aria-hidden="true">
                <NavIcon name="sliders" />
              </span>
              <span class="ff-model-body">
                <span class="ff-model-name">
                  {{ t(`canvas.videoConsole.models.${m.labelKey}Full`) }}
                  <i v-if="m.vip" class="ff-vip" aria-hidden="true" />
                </span>
                <small>{{ t(`canvas.videoConsole.models.${m.descKey}`) }}</small>
              </span>
              <NavIcon v-if="modelValue === m.id" name="check" class="ff-model-check" />
            </button>
          </div>
        </div>

        <!-- 画幅 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill ff-pill-compact"
            :class="{ open: openMenu === 'ratio' }"
            @click="toggleMenu('ratio')"
          >
            <NavIcon name="aspect" />
            <span class="ff-pill-text">{{ ratioLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'ratio'" class="ff-drop-panel ff-ratio-panel" @click.stop>
            <button
              v-for="r in RATIO_OPTIONS"
              :key="r.id"
              type="button"
              class="ff-ratio-item"
              :class="{ active: ratioValue === r.id }"
              @click="pickRatio(r.id)"
            >
              <span class="ff-ratio-ico" :data-shape="r.icon" aria-hidden="true" />
              <span>{{
                r.id === 'auto'
                  ? t('canvas.videoConsole.ratios.auto')
                  : r.id === '16:9'
                    ? t('canvas.videoConsole.ratios.landscape')
                    : r.id === '21:9'
                      ? t('canvas.videoConsole.ratios.cinema')
                      : r.id === '9:16'
                        ? t('canvas.videoConsole.ratios.portrait')
                        : r.id
              }}</span>
              <NavIcon v-if="ratioValue === r.id" name="check" />
            </button>
          </div>
        </div>

        <!-- 分辨率 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill ff-pill-sm"
            :class="{ open: openMenu === 'resolution' }"
            @click="toggleMenu('resolution')"
          >
            <span class="ff-pill-text">{{ resolutionValue }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'resolution'" class="ff-drop-panel ff-simple-panel" @click.stop>
            <button
              v-for="r in RESOLUTIONS"
              :key="r"
              type="button"
              class="ff-simple-item"
              :class="{ active: resolutionValue === r }"
              @click="pickResolution(r)"
            >
              {{ r }}
              <NavIcon v-if="resolutionValue === r" name="check" />
            </button>
          </div>
        </div>

        <!-- 时长 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill ff-pill-sm"
            :class="{ open: openMenu === 'duration' }"
            @click="toggleMenu('duration')"
          >
            <span class="ff-pill-text">{{ durationValue }}s</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'duration'" class="ff-drop-panel ff-simple-panel" @click.stop>
            <button
              v-for="d in DURATIONS"
              :key="d"
              type="button"
              class="ff-simple-item"
              :class="{ active: durationValue === d }"
              @click="pickDuration(d)"
            >
              {{ d }}s
              <NavIcon v-if="durationValue === d" name="check" />
            </button>
          </div>
        </div>

        <!-- 参考模式 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-pill ff-pill-sm"
            :class="{ open: openMenu === 'refMode' }"
            @click="toggleMenu('refMode')"
          >
            <span class="ff-pill-text">{{ refModeLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'refMode'" class="ff-drop-panel ff-simple-panel" @click.stop>
            <button
              v-for="m in REF_MODES"
              :key="m"
              type="button"
              class="ff-simple-item"
              :class="{ active: refModeValue === m }"
              @click="pickRefMode(m)"
            >
              {{ t(`canvas.videoConsole.refModes.${m}`) }}
              <NavIcon v-if="refModeValue === m" name="check" />
            </button>
          </div>
        </div>

        <button
          type="button"
          class="ff-pill ff-pill-sm"
          :title="t('canvas.videoConsole.camera')"
          @click="insertCameraHint"
        >
          <NavIcon name="camera" />
          <span class="ff-pill-text">{{ t('canvas.videoConsole.camera') }}</span>
        </button>

        <!-- 更多 -->
        <div class="ff-video-menu-root ff-pill-wrap">
          <button
            type="button"
            class="ff-ico"
            :class="{ open: openMenu === 'more' }"
            :title="t('canvas.videoConsole.more')"
            @click="toggleMenu('more')"
          >
            <NavIcon name="moreHoriz" />
          </button>
          <div v-if="openMenu === 'more'" class="ff-drop-panel ff-more-panel" @click.stop>
            <label class="ff-seed-row">
              <span>Seed</span>
              <input
                v-model="seedDraft"
                type="text"
                :placeholder="t('canvas.videoConsole.seedOptional')"
                @change="commitSeed"
                @keydown.enter="commitSeed"
              />
            </label>
            <button type="button" class="ff-more-item" @click="soon">
              <NavIcon name="book" />
              <span>{{ t('canvas.videoConsole.presets') }}</span>
            </button>
          </div>
        </div>

        <div class="ff-foot-right">
          <button
            type="button"
            class="ff-ico"
            :title="t('canvas.videoConsole.enhance')"
            @click="soon"
          >
            <NavIcon name="sparkle" />
          </button>
          <span class="ff-cost" :title="t('canvas.videoConsole.creditHint')">
            <i class="ff-cost-gem" aria-hidden="true" />
            {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-send"
            :disabled="generating"
            :title="t('canvas.generate')"
            @click="onGenerate"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </div>
    </template>
  </EditBarShell>
</template>

<style scoped>
:deep(.ff-edit-bar.is-video) {
  border-radius: 22px;
  padding: 14px 16px 12px;
  border-color: #ebebef;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
  max-width: min(960px, calc(100vw - 16px));
}
.ff-edit-top {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.ff-ref {
  position: relative;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 999px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1px solid #e8e8ec;
}
.ff-ref img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-ref-x {
  position: absolute;
  top: 1px;
  right: 1px;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 999px;
  background: rgba(63, 63, 70, 0.72);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}
.ff-prompt-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
}
.ff-prompt-wrap textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: none;
  min-height: 64px;
  max-height: 360px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.55;
  padding-right: 28px;
  overflow-y: auto;
}
.ff-prompt-wrap textarea::placeholder {
  color: #a1a1aa;
}
.ff-expand-hint {
  position: absolute;
  top: 0;
  right: 0;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #a1a1aa;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-expand-hint:hover {
  background: #f4f4f5;
  color: #52525b;
}
.ff-edit-foot {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
  margin-top: 10px;
  min-height: 40px;
}
.ff-ico {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-ico:hover,
.ff-ico.open,
.ff-pill:hover,
.ff-pill.open {
  background: #f4f4f5;
}
.ff-pill-wrap {
  position: relative;
}
.ff-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 200px;
  height: 32px;
  padding: 0 8px;
  border: none;
  border-radius: 999px;
  color: #3f3f46;
  background: transparent;
  cursor: pointer;
  font: inherit;
}
.ff-pill-compact {
  max-width: 148px;
}
.ff-pill-sm {
  max-width: 96px;
}
.ff-pill-text {
  font-size: 12px;
  font-weight: 500;
  color: #27272a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 140px;
}
.ff-pill-sm .ff-pill-text {
  max-width: 64px;
}
.ff-pill > :deep(.icon:last-child) {
  width: 12px;
  height: 12px;
  opacity: 0.55;
  flex-shrink: 0;
  pointer-events: none;
}
.ff-foot-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.ff-cost {
  font-size: 12px;
  font-weight: 600;
  color: #52525b;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 4px;
}
.ff-cost-gem {
  width: 10px;
  height: 10px;
  background: linear-gradient(135deg, #a78bfa, #7c3aed);
  transform: rotate(45deg);
  border-radius: 1.5px;
  display: inline-block;
}
.ff-send {
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  background: #71717a;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-send:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.ff-send:not(:disabled):hover {
  background: #52525b;
}
.ff-ico :deep(.icon),
.ff-pill :deep(.icon),
.ff-expand-hint :deep(.icon),
.ff-send :deep(.icon),
.ff-style-search-btn :deep(.icon),
.ff-more-item :deep(.icon),
.ff-model-item :deep(.icon),
.ff-ratio-item :deep(.icon),
.ff-simple-item :deep(.icon),
.ff-style-custom-ico :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-ico :deep(.icon svg),
.ff-pill :deep(.icon svg),
.ff-expand-hint :deep(.icon svg),
.ff-send :deep(.icon svg),
.ff-style-search-btn :deep(.icon svg),
.ff-more-item :deep(.icon svg),
.ff-model-item :deep(.icon svg),
.ff-ratio-item :deep(.icon svg),
.ff-simple-item :deep(.icon svg),
.ff-style-custom-ico :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* —— 下拉通用 —— */
.ff-drop-panel {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 30;
  min-width: 200px;
  padding: 10px;
  border-radius: 18px;
  background: #fff;
  border: 1px solid #ececf0;
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.12);
}
.ff-drop-title {
  padding: 4px 8px 10px;
  font-size: 13px;
  font-weight: 500;
  color: #71717a;
}

/* 风格库 */
.ff-style-panel {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 30;
  width: min(640px, calc(100vw - 32px));
  max-height: min(420px, 60vh);
  overflow: auto;
  padding: 14px;
  border-radius: 18px;
  background: #fff;
  border: 1px solid #ececf0;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.14);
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
  color: #18181b;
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
  border: 1px solid #e4e4e7;
  background: #fff;
  color: #3f3f46;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.ff-style-tab.active {
  background: #18181b;
  border-color: #18181b;
  color: #fff;
}
.ff-style-search-btn {
  width: 32px;
  height: 32px;
  border: 1px solid #e4e4e7;
  border-radius: 999px;
  background: #fff;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-style-search {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 10px;
  border: 1px solid #e4e4e7;
  border-radius: 10px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  outline: none;
}
.ff-style-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.ff-style-card {
  position: relative;
  aspect-ratio: 4 / 3;
  border: none;
  border-radius: 14px;
  overflow: hidden;
  cursor: pointer;
  padding: 0;
  color: #fff;
  text-align: center;
  background: #e4e4e7;
}
.ff-style-card.active {
  outline: 2px solid #7c3aed;
  outline-offset: 1px;
}
.ff-style-card.is-custom {
  background: #f4f4f5;
  color: #52525b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
}
.ff-style-custom-ico {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid #e4e4e7;
  display: grid;
  place-items: center;
  color: #3f3f46;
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

/* 模型 */
.ff-model-panel {
  width: 320px;
  padding: 12px 10px;
}
.ff-model-item {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  border: none;
  border-radius: 14px;
  background: transparent;
  padding: 10px;
  text-align: left;
  cursor: pointer;
  color: #27272a;
}
.ff-model-item:hover,
.ff-model-item.active {
  background: #f4f4f5;
}
.ff-model-ico {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: #f4f4f5;
  color: #52525b;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.ff-model-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ff-model-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 650;
}
.ff-model-body small {
  font-size: 11px;
  color: #a1a1aa;
  line-height: 1.4;
}
.ff-vip {
  width: 9px;
  height: 9px;
  background: #7c3aed;
  transform: rotate(45deg);
  border-radius: 1px;
  display: inline-block;
}
.ff-model-check {
  color: #3f3f46;
  flex-shrink: 0;
  margin-top: 4px;
}

/* 画幅 */
.ff-ratio-panel {
  min-width: 180px;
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
  color: #27272a;
  cursor: pointer;
  text-align: left;
}
.ff-ratio-item:hover,
.ff-ratio-item.active {
  background: #f4f4f5;
}
.ff-ratio-item :deep(.icon) {
  margin-left: auto;
  opacity: 0.7;
}
.ff-ratio-ico {
  width: 18px;
  height: 14px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  flex-shrink: 0;
  opacity: 0.75;
  position: relative;
}
.ff-ratio-ico[data-shape='auto'] {
  width: 16px;
  height: 14px;
}
.ff-ratio-ico[data-shape='auto']::after {
  content: '';
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  height: 2px;
  background: currentColor;
  opacity: 0.7;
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
.ff-ratio-ico[data-shape='classic'] {
  width: 15px;
  height: 12px;
}

/* 简单列表 */
.ff-simple-panel {
  min-width: 120px;
  padding: 8px;
}
.ff-simple-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: none;
  border-radius: 12px;
  background: transparent;
  padding: 10px 12px;
  font-size: 13px;
  color: #27272a;
  cursor: pointer;
}
.ff-simple-item:hover,
.ff-simple-item.active {
  background: #f4f4f5;
}

/* 更多 */
.ff-more-panel {
  right: 0;
  left: auto;
  min-width: 200px;
  padding: 8px;
}
.ff-seed-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  font-size: 13px;
  color: #27272a;
}
.ff-seed-row input {
  width: 88px;
  border: none;
  outline: none;
  background: transparent;
  text-align: right;
  font: inherit;
  font-size: 12px;
  color: #a1a1aa;
}
.ff-more-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  border: none;
  border-radius: 12px;
  background: transparent;
  padding: 10px 12px;
  font-size: 13px;
  color: #27272a;
  cursor: pointer;
}
.ff-more-item:hover {
  background: #f4f4f5;
}

:root[data-theme='dark'] .ff-pill-text {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-ico,
:root[data-theme='dark'] .ff-pill {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-ico:hover,
:root[data-theme='dark'] .ff-ico.open,
:root[data-theme='dark'] .ff-pill:hover,
:root[data-theme='dark'] .ff-pill.open {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-ref {
  background: #2a3140;
  border-color: #4b5568;
}
:root[data-theme='dark'] .ff-drop-panel,
:root[data-theme='dark'] .ff-style-panel {
  background: #1e2330;
  border-color: #4b5568;
}
:root[data-theme='dark'] .ff-style-head strong,
:root[data-theme='dark'] .ff-model-name,
:root[data-theme='dark'] .ff-ratio-item,
:root[data-theme='dark'] .ff-simple-item,
:root[data-theme='dark'] .ff-seed-row,
:root[data-theme='dark'] .ff-more-item {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-style-tab {
  background: #1e2330;
  border-color: #4b5568;
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-style-tab.active {
  background: #f4f4f5;
  border-color: #f4f4f5;
  color: #18181b;
}
:root[data-theme='dark'] .ff-model-item:hover,
:root[data-theme='dark'] .ff-model-item.active,
:root[data-theme='dark'] .ff-ratio-item:hover,
:root[data-theme='dark'] .ff-ratio-item.active,
:root[data-theme='dark'] .ff-simple-item:hover,
:root[data-theme='dark'] .ff-simple-item.active,
:root[data-theme='dark'] .ff-more-item:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-model-ico {
  background: #2a3140;
  color: #e4e4e7;
}
</style>

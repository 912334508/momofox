<script setup lang="ts">
/**
 * 视频节点 · 编辑栏（仅本 kind）
 * 对齐参考截图：风格库 / 模型选择 / 画幅下拉 + 分辨率 / 时长 / 参考模式等。
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import CanvasRefMentionPicker from '@/components/canvas/edit/CanvasRefMentionPicker.vue'
import { kindIcon } from '@/canvas/registry'
import { videoConfigFromData, videoConfigToDataPatch } from '@/canvas/workflow'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import {
  createMentionChip,
  deletePlainCharsBeforeCaret,
  getPlainBeforeCaret,
  hydratePromptRoot,
  insertNodeAtCaret,
  isPromptEditorEmpty,
  matchIncompleteMention,
  serializePromptRoot,
} from '@/canvas/promptMention'
import type { CanvasMentionAsset } from '@/data/mock/canvas-ref-mention'
import type { CanvasFlowNode, CanvasIncomingRef, CanvasNodeKind } from '@/types/canvas'
import { CANVAS_STYLE_PRESETS } from '@/types/canvas'

const MEDIA_REF_KINDS: readonly CanvasNodeKind[] = [
  'image',
  'prop',
  'character',
  'scene',
  'video',
  'audio',
]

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

const STYLE_PRESETS = CANVAS_STYLE_PRESETS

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

type RefView = {
  edgeId: string
  kind: CanvasNodeKind
  mediaUrl?: string
  title: string
  isMedia: boolean
  isText: boolean
  isScript: boolean
  canMention: boolean
}

function refTitle(item: CanvasIncomingRef) {
  const name = item.title?.trim()
  if (name) return name
  return t(`canvas.kind.${item.kind}`)
}

const refViews = computed<RefView[]>(() =>
  incomingRefs.value.map((item) => {
    const title = refTitle(item)
    const isText = item.kind === 'text'
    const isScript = item.kind === 'script'
    return {
      edgeId: item.edgeId,
      kind: item.kind,
      mediaUrl: item.mediaUrl,
      title,
      isMedia: MEDIA_REF_KINDS.includes(item.kind),
      isText,
      isScript,
      canMention: !isText && !isScript,
    }
  }),
)

const mentionOpen = ref(false)
const mentionBtn = ref<HTMLElement | null>(null)
const mentionAnchor = ref<DOMRect | null>(null)
const mentionSeed = ref('')
const mentionAutoFocusSearch = ref(true)
const mentionFromInput = ref(false)
const promptEl = ref<HTMLElement | null>(null)
const promptEmpty = ref(true)
const promptFocused = ref(false)
let suppressHydrate = false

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

function removeRef(edgeId: string) {
  bridge?.removeIncomingRef(edgeId)
}

function syncPromptFromEditor() {
  const el = promptEl.value
  if (!el) return
  suppressHydrate = true
  const serialized = serializePromptRoot(el)
  promptEmpty.value = isPromptEditorEmpty(el)
  patch({ prompt: serialized })
  void nextTick(() => {
    suppressHydrate = false
  })
}

function hydrateIfNeeded(raw: string) {
  const el = promptEl.value
  if (!el || suppressHydrate || promptFocused.value) return
  if (serializePromptRoot(el) === raw) return
  hydratePromptRoot(el, raw)
  promptEmpty.value = isPromptEditorEmpty(el)
}

function onPromptInput() {
  syncPromptFromEditor()
  void nextTick(() => checkMentionFromInput())
}

function onPromptKeyup(ev: KeyboardEvent) {
  if (ev.isComposing) return
  if (ev.key === '@' || ev.key === '＠' || ev.key.length === 1 || ev.key === 'Process') {
    checkMentionFromInput()
  }
}

function onPromptKeydown(ev: KeyboardEvent) {
  if (ev.isComposing) return
  if (ev.key === 'Escape' && mentionOpen.value) {
    ev.preventDefault()
    mentionOpen.value = false
    mentionFromInput.value = false
    return
  }
  if (ev.key === '@' || ev.key === '＠') {
    void nextTick(() => checkMentionFromInput())
  }
}

function refreshMentionAnchor(fromPrompt = false) {
  const el = fromPrompt ? promptEl.value : mentionBtn.value
  mentionAnchor.value = el?.getBoundingClientRect() ?? null
}

function openMentionPicker(opts: {
  fromInput?: boolean
  seed?: string
  fromPrompt?: boolean
  autoFocusSearch?: boolean
}) {
  mentionFromInput.value = !!opts.fromInput
  mentionSeed.value = opts.seed ?? ''
  mentionAutoFocusSearch.value = opts.autoFocusSearch !== false
  refreshMentionAnchor(!!opts.fromPrompt)
  mentionOpen.value = true
  closeMenus()
}

function toggleMention() {
  if (mentionOpen.value && !mentionFromInput.value) {
    mentionOpen.value = false
    return
  }
  openMentionPicker({ fromInput: false, autoFocusSearch: true })
}

function checkMentionFromInput() {
  const el = promptEl.value
  if (!el) return
  const plainBefore = getPlainBeforeCaret(el)
  const hit = matchIncompleteMention(plainBefore)
  if (hit) {
    mentionFromInput.value = true
    mentionSeed.value = hit.partial
    mentionAutoFocusSearch.value = false
    refreshMentionAnchor(true)
    if (!mentionOpen.value) mentionOpen.value = true
    return
  }
  if (mentionOpen.value && mentionFromInput.value) {
    mentionOpen.value = false
    mentionFromInput.value = false
    mentionSeed.value = ''
  }
}

function insertMentionChip(asset: CanvasMentionAsset) {
  const el = promptEl.value
  if (!el) return
  const chip = createMentionChip(asset.name, asset.thumb)

  if (mentionFromInput.value) {
    const plainBefore = getPlainBeforeCaret(el)
    const hit = matchIncompleteMention(plainBefore)
    if (hit) {
      deletePlainCharsBeforeCaret(hit.length)
    }
  } else {
    el.focus()
    const sel = window.getSelection()
    if (sel) {
      const range = document.createRange()
      range.selectNodeContents(el)
      range.collapse(false)
      sel.removeAllRanges()
      sel.addRange(range)
    }
    const cur = serializePromptRoot(el)
    if (cur && !/\s$/.test(cur)) {
      insertNodeAtCaret(el, document.createTextNode(' '), false)
    }
  }

  insertNodeAtCaret(el, chip)
  syncPromptFromEditor()
}

function onMentionSelect(asset: CanvasMentionAsset) {
  insertMentionChip(asset)
  mentionFromInput.value = false
  mentionSeed.value = ''
}

function onMentionClose() {
  mentionOpen.value = false
  mentionFromInput.value = false
  mentionSeed.value = ''
}

function onWindowChange() {
  if (!mentionOpen.value) return
  refreshMentionAnchor(mentionFromInput.value)
}

function onChipAtClick(item: RefView) {
  const el = promptEl.value
  if (!el) return
  el.focus()
  const sel = window.getSelection()
  if (sel) {
    const range = document.createRange()
    range.selectNodeContents(el)
    range.collapse(false)
    sel.removeAllRanges()
    sel.addRange(range)
  }
  const cur = serializePromptRoot(el)
  if (cur && !/\s$/.test(cur)) {
    insertNodeAtCaret(el, document.createTextNode(' '), false)
  }
  insertNodeAtCaret(el, createMentionChip(item.title, item.mediaUrl))
  syncPromptFromEditor()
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
  const el = promptEl.value
  const cur = el ? serializePromptRoot(el) : config.value.prompt || ''
  const next = cur.trim() ? `${cur.trim()}，${hint}` : hint
  patch({ prompt: next }, true)
  if (el) {
    hydratePromptRoot(el, next)
    promptEmpty.value = isPromptEditorEmpty(el)
  }
}

function onGenerate() {
  void bridge?.onGenerate()
}

watch(
  () => props.node.data.prompt,
  (raw) => {
    hydrateIfNeeded(raw || '')
  },
)

watch(
  () => props.node.id,
  () => {
    void nextTick(() => {
      const el = promptEl.value
      if (!el) return
      hydratePromptRoot(el, props.node.data.prompt || '')
      promptEmpty.value = isPromptEditorEmpty(el)
    })
  },
)

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
  window.addEventListener('resize', onWindowChange)
  window.addEventListener('scroll', onWindowChange, true)
  void nextTick(() => {
    const el = promptEl.value
    if (!el) return
    hydratePromptRoot(el, props.node.data.prompt || '')
    promptEmpty.value = isPromptEditorEmpty(el)
  })
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  window.removeEventListener('resize', onWindowChange)
  window.removeEventListener('scroll', onWindowChange, true)
})
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    kind="video"
    :enabled="true"
    frame-class="is-video"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask', '.ff-video-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div
        v-if="refViews.length"
        class="ff-video-refs"
        :aria-label="t('canvas.characterConsole.refs')"
      >
        <div
          v-for="item in refViews"
          :key="item.edgeId"
          class="ff-video-ref"
          :class="{
            'is-media': item.isMedia,
            'is-text': item.isText,
            'is-script': item.isScript,
            'is-empty': item.isMedia && !item.mediaUrl,
          }"
          :title="item.title"
        >
          <div class="ff-video-ref-card">
            <img
              v-if="item.mediaUrl"
              class="ff-video-ref-img"
              :src="item.mediaUrl"
              alt=""
            />
            <span v-else class="ff-video-ref-placeholder" aria-hidden="true">
              <NavIcon :name="kindIcon(item.kind)" />
            </span>
            <button
              type="button"
              class="ff-video-ref-x"
              :title="t('canvas.videoConsole.removeRef')"
              @click.stop="removeRef(item.edgeId)"
            >
              ×
            </button>
            <button
              v-if="item.canMention"
              type="button"
              class="ff-video-ref-at"
              :title="t('canvas.videoConsole.mention')"
              @click.stop="onChipAtClick(item)"
            >
              <NavIcon name="at" />
            </button>
          </div>
        </div>
      </div>

      <div class="ff-prompt-wrap">
        <div
          ref="promptEl"
          class="ff-video-prompt"
          data-ff-mention-prompt
          contenteditable="true"
          role="textbox"
          aria-multiline="true"
          :data-placeholder="t('canvas.videoConsole.promptPlaceholder')"
          :data-empty="promptEmpty ? '1' : '0'"
          :style="{ minHeight: `${Math.max(promptHeight, 64)}px` }"
          spellcheck="false"
          @mousedown.stop
          @focus="promptFocused = true"
          @blur="promptFocused = false"
          @input="onPromptInput"
          @keydown="onPromptKeydown"
          @keyup="onPromptKeyup"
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
          ref="mentionBtn"
          type="button"
          class="ff-ico"
          data-ff-mention-trigger
          :title="t('canvas.videoConsole.mention')"
          :aria-expanded="mentionOpen"
          @click="toggleMention"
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
          <span class="ff-action-credit" :title="t('canvas.videoConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-action-send"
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

  <CanvasRefMentionPicker
    :open="mentionOpen"
    :anchor-rect="mentionAnchor"
    :seed-query="mentionSeed"
    :auto-focus-search="mentionAutoFocusSearch"
    @close="onMentionClose"
    @select="onMentionSelect"
  />
</template>

<style scoped>
:deep(.ff-edit-bar.is-video) {
  border-radius: 22px;
  padding: 14px 16px 12px;
  border-color: #ebebef;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
  max-width: min(960px, calc(100vw - 16px));
}
.ff-video-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 12px;
  margin-bottom: 10px;
  max-width: 100%;
}
.ff-video-ref {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 52px;
  flex: 0 0 auto;
}
.ff-video-ref-card {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
}
:root[data-theme='dark'] .ff-video-ref-card {
  background: #2a3140;
  border-color: #3f4654;
}
.ff-video-ref-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-video-ref-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-video-ref-placeholder {
  background: #2a3140;
}
.ff-video-ref-placeholder :deep(.icon) {
  width: 22px;
  height: 22px;
  display: inline-flex;
}
.ff-video-ref-placeholder :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}
.ff-video-ref-x {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.72);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  z-index: 1;
}
.ff-video-ref-x:hover {
  background: rgba(24, 24, 27, 0.92);
}
.ff-video-ref-at {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.78);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  z-index: 1;
}
.ff-video-ref-at:hover {
  background: var(--primary);
}
.ff-video-ref-at :deep(.icon) {
  width: 11px;
  height: 11px;
  display: inline-flex;
}
.ff-video-ref-at :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.ff-prompt-wrap {
  position: relative;
  min-width: 0;
}
.ff-video-prompt {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 64px;
  max-height: 360px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
  padding-right: 28px;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.ff-video-prompt[data-empty='1']:before {
  content: attr(data-placeholder);
  color: #a1a1aa;
  pointer-events: none;
}
.ff-video-prompt :deep(.ff-mention-chip) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  margin: 0 2px;
  padding: 1px 8px 1px 3px;
  border-radius: 8px;
  border: 1px solid #e4e4e7;
  background: #f4f4f5;
  color: #18181b;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
  vertical-align: middle;
  user-select: none;
  cursor: default;
}
.ff-video-prompt :deep(.ff-mention-chip-img) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  overflow: hidden;
  flex-shrink: 0;
  background: #e4e4e7;
}
.ff-video-prompt :deep(.ff-mention-chip-img img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-video-prompt :deep(.ff-mention-chip-ph) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  background: #e4e4e7;
  color: #a1a1aa;
  font-size: 10px;
  flex-shrink: 0;
}
.ff-video-prompt :deep(.ff-mention-chip-name) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 160px;
}
:root[data-theme='dark'] .ff-video-prompt :deep(.ff-mention-chip) {
  border-color: #3f4654;
  background: #2a3140;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-video-prompt :deep(.ff-mention-chip-img),
:root[data-theme='dark'] .ff-video-prompt :deep(.ff-mention-chip-ph) {
  background: #3f4654;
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
.ff-ico :deep(.icon),
.ff-pill :deep(.icon),
.ff-expand-hint :deep(.icon),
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
  background: color-mix(in srgb, var(--sidebar-bg) 94%, var(--bg));
  border: 1px solid var(--border);
  box-shadow: 0 16px 40px var(--shadow);
  backdrop-filter: blur(18px);
  color: var(--text);
}
.ff-drop-title {
  padding: 4px 8px 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text2);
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
  background: color-mix(in srgb, var(--sidebar-bg) 94%, var(--bg));
  border: 1px solid var(--border);
  box-shadow: 0 18px 48px var(--shadow);
  backdrop-filter: blur(18px);
  color: var(--text);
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
.ff-style-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.ff-style-card.tone-cyber {
  background: linear-gradient(145deg, #0f172a, var(--primary) 55%, #22d3ee);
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
  color: var(--text);
}
.ff-model-item:hover,
.ff-model-item.active {
  background: color-mix(in srgb, var(--nav-active-solid) 14%, transparent);
}
.ff-model-ico {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--card) 80%, transparent);
  color: var(--text2);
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
  color: var(--text);
}
.ff-model-body small {
  font-size: 11px;
  color: var(--text3);
  line-height: 1.4;
}
.ff-vip {
  width: 9px;
  height: 9px;
  background: var(--nav-active-solid);
  transform: rotate(45deg);
  border-radius: 1px;
  display: inline-block;
}
.ff-model-check {
  color: var(--nav-active-solid);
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
  color: var(--text);
  cursor: pointer;
}
.ff-simple-item:hover,
.ff-simple-item.active {
  background: color-mix(in srgb, var(--nav-active-solid) 14%, transparent);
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
  color: var(--text);
}
.ff-seed-row input {
  width: 88px;
  border: none;
  outline: none;
  background: transparent;
  text-align: right;
  font: inherit;
  font-size: 12px;
  color: var(--text3);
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
  color: var(--text);
  cursor: pointer;
}
.ff-more-item:hover {
  background: color-mix(in srgb, var(--nav-active-solid) 14%, transparent);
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
</style>

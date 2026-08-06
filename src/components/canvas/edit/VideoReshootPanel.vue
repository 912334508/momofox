<script setup lang="ts">
/**
 * 视频节点 · 片段重拍
 * 上：预览 + 胶片轴选区；下：提示词 + 模型栏 → 发送生成视频节点
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  VIDEO_CLIP_MIN_DURATION,
  buildFilmstripFrames,
  clampClipRange,
  createFrameScheduler,
  createThrottledVideoSeek,
  formatClipDuration,
  formatClipRange,
  seekVideoElement,
  trackDeltaTime,
} from '@/canvas/videoClip'

export type VideoReshootSubmitPayload = {
  startSec: number
  endSec: number
  durationSec: number
  sourceDurationSec: number
  prompt: string
  model: string
  resolution: string
  styleLabel: string
  camera: string
}

const RESHOOT_MODELS = [
  { id: 'seedance_2_fast', labelKey: 'fastVip' as const, vip: true },
  { id: 'seedance_2', labelKey: 'vip' as const, vip: true },
  { id: 'seedance_2_mini', labelKey: 'mini' as const, vip: false },
]

const STYLE_PRESETS = [
  { id: 'cyberpunk' },
  { id: 'retroAtompunk' },
  { id: 'palaceIntrigue' },
  { id: 'domesticSuspense' },
  { id: 'ancientIdol' },
  { id: 'japaneseYouth' },
  { id: 'koreanDrama' },
  { id: 'wuxia' },
  { id: 'ninetiesMovie' },
  { id: 'retroHollywood' },
  { id: 'neonCyber' },
] as const

const RESOLUTIONS = ['480P', '720P', '1080P'] as const

const CAMERA_PRESETS = [
  { id: 'pushIn' as const },
  { id: 'orbit' as const },
  { id: 'pullOut' as const },
  { id: 'pan' as const },
  { id: 'static' as const },
] as const

type MenuKey = 'style' | 'model' | 'resolution' | 'camera' | null

const props = defineProps<{
  open: boolean
  videoUrl: string
  poster?: string
  initialPrompt?: string
  initialModel?: string
  initialResolution?: string
  initialStyle?: string
  submitting?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: VideoReshootSubmitPayload]
}>()

const { t } = useI18n()

const trackRef = ref<HTMLElement | null>(null)
const panelRoot = ref<HTMLElement | null>(null)
const previewRef = ref<HTMLVideoElement | null>(null)
const promptRef = ref<HTMLTextAreaElement | null>(null)

const frames = ref<string[]>([])
const duration = ref(0)
const loadingStrip = ref(false)
const startSec = ref(0)
const endSec = ref(6)
const playheadSec = ref(0)
const playing = ref(false)

const prompt = ref('')
const modelId = ref(RESHOOT_MODELS[0].id)
const resolution = ref<(typeof RESOLUTIONS)[number]>('720P')
const styleId = ref<string>('cyberpunk')
const cameraId = ref<(typeof CAMERA_PRESETS)[number]['id'] | ''>('')
const openMenu = ref<MenuKey>(null)

type DragKind = 'start' | 'end' | 'range' | 'playhead' | null
const dragKind = ref<DragKind>(null)
const dragOriginX = ref(0)
const dragStartAt = ref(0)
const dragEndAt = ref(0)
const dragPlayheadAt = ref(0)
let dragTrackWidth = 0
let dragClientX = 0
const dragScheduler = createFrameScheduler()
const previewSeek = createThrottledVideoSeek(() => previewRef.value)

const selectionDuration = computed(() => Math.max(endSec.value - startSec.value, 0))
/** 随把手拖动实时刷新（含 0.1s） */
const rangeLabel = computed(() => formatClipRange(startSec.value, endSec.value))
const startPct = computed(() =>
  duration.value > 0 ? (startSec.value / duration.value) * 100 : 0,
)
const endPct = computed(() =>
  duration.value > 0 ? (endSec.value / duration.value) * 100 : 100,
)
const rangeWidthPct = computed(() => Math.max(endPct.value - startPct.value, 0))
const playheadInRangePct = computed(() => {
  const span = Math.max(endSec.value - startSec.value, 0.001)
  return ((playheadSec.value - startSec.value) / span) * 100
})

const modelLabel = computed(() => {
  const m = RESHOOT_MODELS.find((x) => x.id === modelId.value) ?? RESHOOT_MODELS[0]
  return t(`canvas.videoConsole.models.${m.labelKey}`)
})

const styleLabel = computed(() => {
  if (!styleId.value || styleId.value === 'custom') {
    return t('canvas.videoConsole.styles.custom')
  }
  const key = `canvas.videoConsole.styles.${styleId.value}`
  const translated = t(key)
  // 过长时 pill 仍显示「风格」主干，悬停看全名
  if (translated === key) return t('canvas.videoReshoot.style')
  return translated.length > 8 ? t('canvas.videoReshoot.style') : translated
})

const styleFullLabel = computed(() => {
  if (!styleId.value) return t('canvas.videoReshoot.style')
  if (styleId.value === 'custom') return t('canvas.videoConsole.styles.custom')
  const key = `canvas.videoConsole.styles.${styleId.value}`
  const translated = t(key)
  return translated === key ? styleId.value : translated
})

const cameraLabel = computed(() => {
  if (!cameraId.value) return t('canvas.videoConsole.camera')
  return t(`canvas.videoReshoot.cameras.${cameraId.value}`)
})

const creditCost = computed(() => {
  const base = modelId.value === 'seedance_2_mini' ? 18 : modelId.value === 'seedance_2' ? 28 : 22
  const resMul = resolution.value === '1080P' ? 1.5 : resolution.value === '480P' ? 0.8 : 1
  const durMul = Math.max(selectionDuration.value, 1)
  return Math.max(1, Math.round(base * durMul * resMul))
})

const canSubmit = computed(
  () =>
    !!props.videoUrl &&
    duration.value > 0 &&
    selectionDuration.value >= VIDEO_CLIP_MIN_DURATION - 0.001 &&
    !props.submitting &&
    !loadingStrip.value,
)

function toggleMenu(key: Exclude<MenuKey, null>) {
  openMenu.value = openMenu.value === key ? null : key
}

function soon() {
  window.alert(t('canvas.videoConsole.comingSoon'))
}

function insertAtCursor(text: string) {
  const el = promptRef.value
  const cur = prompt.value
  if (!el) {
    const next = cur.trim() ? `${cur.trim()} ${text}` : text
    prompt.value = next
    return
  }
  const start = el.selectionStart ?? cur.length
  const end = el.selectionEnd ?? cur.length
  const next = cur.slice(0, start) + text + cur.slice(end)
  prompt.value = next
  nextTick(() => {
    const pos = start + text.length
    el.focus()
    el.setSelectionRange(pos, pos)
  })
}

function onAddAsset() {
  soon()
}

function onMention() {
  insertAtCursor('@')
}

function pickStyle(id: string) {
  styleId.value = id
  openMenu.value = null
}

function pickModel(id: string) {
  modelId.value = id
  openMenu.value = null
}

function pickResolution(r: (typeof RESOLUTIONS)[number]) {
  resolution.value = r
  openMenu.value = null
}

function pickCamera(id: (typeof CAMERA_PRESETS)[number]['id']) {
  cameraId.value = id
  openMenu.value = null
  const hint = t(`canvas.videoReshoot.cameras.${id}Hint`)
  const cur = prompt.value
  if (!cur.includes(hint)) {
    insertAtCursor(cur.trim() ? `，${hint}` : hint)
  }
}

function pausePreview() {
  const v = previewRef.value
  if (!v) return
  v.pause()
  playing.value = false
}

async function togglePlay() {
  const v = previewRef.value
  if (!v || duration.value <= 0) return
  if (!v.paused) {
    pausePreview()
    return
  }
  previewSeek.cancel()
  let t = playheadSec.value
  if (t < startSec.value || t >= endSec.value - 0.05) {
    t = startSec.value
    playheadSec.value = t
  }
  try {
    await seekVideoElement(v, t)
    await v.play()
    playing.value = true
  } catch {
    playing.value = false
  }
}

function onPreviewTimeUpdate() {
  const v = previewRef.value
  if (!v || dragKind.value) return
  const ct = v.currentTime
  playheadSec.value = ct
  if (playing.value && ct >= endSec.value - 0.04) {
    pausePreview()
    playheadSec.value = startSec.value
    void seekVideoElement(v, startSec.value)
  }
}

function onPreviewMeta() {
  const v = previewRef.value
  if (!v) return
  const d = Number.isFinite(v.duration) ? v.duration : 0
  if (d <= 0) return
  if (duration.value <= 0 || Math.abs(duration.value - d) > 1) {
    duration.value = d
    if (endSec.value <= startSec.value || endSec.value > d) {
      const defaultEnd = Math.min(Math.max(Math.min(10, d * 0.4), VIDEO_CLIP_MIN_DURATION), d)
      startSec.value = Math.min(Math.max(d * 0.1, 0), Math.max(d - defaultEnd, 0))
      endSec.value = Math.min(startSec.value + defaultEnd, d)
      playheadSec.value = startSec.value
    }
  }
}

function applyRange(s: number, e: number) {
  const next = clampClipRange(s, e, duration.value)
  startSec.value = next.start
  endSec.value = next.end
  if (playheadSec.value < next.start || playheadSec.value > next.end) {
    playheadSec.value = next.start
  }
}

function applyDragFromPointer(clientX: number) {
  const kind = dragKind.value
  if (!kind || duration.value <= 0) return
  if (dragTrackWidth <= 1) {
    dragTrackWidth = trackRef.value?.getBoundingClientRect().width ?? 0
  }
  const dTime = trackDeltaTime(clientX, dragOriginX.value, dragTrackWidth, duration.value)
  const min = VIDEO_CLIP_MIN_DURATION
  const dur = duration.value

  if (kind === 'start') {
    const nextStart = Math.min(
      Math.max(dragStartAt.value + dTime, 0),
      dragEndAt.value - min,
    )
    applyRange(nextStart, dragEndAt.value)
    playheadSec.value = nextStart
    previewSeek.seek(nextStart)
  } else if (kind === 'end') {
    const nextEnd = Math.max(
      Math.min(dragEndAt.value + dTime, dur),
      dragStartAt.value + min,
    )
    applyRange(dragStartAt.value, nextEnd)
    playheadSec.value = Math.min(Math.max(playheadSec.value, dragStartAt.value), nextEnd)
    previewSeek.seek(playheadSec.value)
  } else if (kind === 'range') {
    const len = dragEndAt.value - dragStartAt.value
    let s = dragStartAt.value + dTime
    let e = s + len
    if (s < 0) {
      s = 0
      e = len
    }
    if (e > dur) {
      e = dur
      s = e - len
    }
    applyRange(s, e)
    playheadSec.value = s
    previewSeek.seek(s)
  } else if (kind === 'playhead') {
    const t = Math.min(
      Math.max(dragPlayheadAt.value + dTime, startSec.value),
      endSec.value,
    )
    playheadSec.value = t
    previewSeek.seek(t)
  }
}

function onPointerDown(kind: DragKind, ev: PointerEvent) {
  if (!kind || duration.value <= 0 || dragKind.value) return
  ev.preventDefault()
  ev.stopPropagation()
  pausePreview()
  dragKind.value = kind
  dragOriginX.value = ev.clientX
  dragClientX = ev.clientX
  dragStartAt.value = startSec.value
  dragEndAt.value = endSec.value
  dragPlayheadAt.value = playheadSec.value
  dragTrackWidth = trackRef.value?.getBoundingClientRect().width ?? 0
  try {
    ;(ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId)
  } catch {
    /* ignore */
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(ev: PointerEvent) {
  if (!dragKind.value) return
  dragClientX = ev.clientX
  dragScheduler.schedule(() => applyDragFromPointer(dragClientX))
}

function onPointerUp() {
  if (dragKind.value) {
    dragScheduler.flush()
    applyDragFromPointer(dragClientX)
    previewSeek.flush()
  } else {
    dragScheduler.cancel()
  }
  dragKind.value = null
  dragTrackWidth = 0
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
}

function sanitizeReshootPrompt(raw?: string) {
  const s = (raw || '').trim()
  if (!s) return ''
  if (
    /^(截取|Clip|切り取り|잘라내기|क्लिप)\s/i.test(s) &&
    /\d{1,2}:\d{2}/.test(s)
  ) {
    return ''
  }
  if (
    /^(片段重拍|部分再撮影|구간 재촬영|Reshoot|खंड रीशूट)/i.test(s) &&
    /\d{1,2}:\d{2}/.test(s)
  ) {
    return ''
  }
  return s
}

function onSubmit() {
  if (!canSubmit.value) return
  pausePreview()
  emit('submit', {
    startSec: startSec.value,
    endSec: endSec.value,
    durationSec: selectionDuration.value,
    sourceDurationSec: duration.value,
    prompt: prompt.value.trim(),
    model: modelId.value,
    resolution: resolution.value,
    styleLabel: styleId.value,
    camera: cameraId.value || '',
  })
}

async function loadFilmstrip() {
  if (!props.videoUrl) {
    frames.value = []
    duration.value = 0
    return
  }
  loadingStrip.value = true
  try {
    const result = await buildFilmstripFrames(props.videoUrl)
    frames.value = result.frames
    const d =
      result.duration > 0
        ? result.duration
        : Number.isFinite(previewRef.value?.duration)
          ? (previewRef.value!.duration as number)
          : 0
    if (d > 0) {
      duration.value = d
      const defaultEnd = Math.min(Math.max(Math.min(10, d * 0.4), VIDEO_CLIP_MIN_DURATION), d)
      startSec.value = Math.min(Math.max(d * 0.1, 0), Math.max(d - defaultEnd, 0))
      endSec.value = Math.min(startSec.value + defaultEnd, d)
      playheadSec.value = startSec.value
      await nextTick()
      previewSeek.seek(startSec.value)
      previewSeek.flush()
    }
  } finally {
    loadingStrip.value = false
  }
}

function resetState() {
  pausePreview()
  previewSeek.cancel()
  dragScheduler.cancel()
  frames.value = []
  duration.value = 0
  startSec.value = 0
  endSec.value = 6
  playheadSec.value = 0
  playing.value = false
  // 不带入「截取 00:02—00:04」类系统文案，输入框仅保留用户创作提示词
  prompt.value = sanitizeReshootPrompt(props.initialPrompt)
  modelId.value = props.initialModel || RESHOOT_MODELS[0].id
  resolution.value =
    (RESOLUTIONS.find((r) => r === props.initialResolution) as (typeof RESOLUTIONS)[number]) ||
    '720P'
  styleId.value =
    props.initialStyle &&
    (props.initialStyle === 'custom' ||
      STYLE_PRESETS.some((s) => s.id === props.initialStyle))
      ? props.initialStyle
      : 'cyberpunk'
  cameraId.value = ''
  openMenu.value = null
  dragKind.value = null
  dragTrackWidth = 0
}

function onDocPointerDown(ev: PointerEvent) {
  const el = panelRoot.value
  if (!el) return
  const target = ev.target as Node
  if (!el.contains(target)) {
    openMenu.value = null
    return
  }
  if (openMenu.value && !(target as HTMLElement).closest?.('.ff-reshoot-menu-root')) {
    openMenu.value = null
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      resetState()
      await nextTick()
      if (previewRef.value) previewRef.value.load()
      await loadFilmstrip()
    } else {
      pausePreview()
      onPointerUp()
      previewSeek.cancel()
      dragScheduler.cancel()
      openMenu.value = null
    }
  },
)

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  onPointerUp()
  previewSeek.cancel()
  dragScheduler.cancel()
  pausePreview()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-reshoot-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        ref="panelRoot"
        class="ff-reshoot-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.videoReshoot.title')"
        @click.stop
      >
        <header class="ff-reshoot-head">
          <div>
            <h3>{{ t('canvas.videoReshoot.title') }}</h3>
            <p>{{ t('canvas.videoReshoot.subtitle') }}</p>
          </div>
          <button
            type="button"
            class="ff-reshoot-close"
            :title="t('common.close')"
            @click="emit('close')"
          >
            <NavIcon name="close" />
          </button>
        </header>

        <!-- 上：预览 + 阶段选区 -->
        <div class="ff-reshoot-top">
          <div class="ff-reshoot-preview">
            <video
              ref="previewRef"
              class="ff-reshoot-video"
              :src="videoUrl"
              :poster="poster || undefined"
              playsinline
              preload="auto"
              @loadedmetadata="onPreviewMeta"
              @timeupdate="onPreviewTimeUpdate"
              @ended="playing = false"
              @play="playing = true"
              @pause="playing = false"
              @click="togglePlay"
            />
            <button
              type="button"
              class="ff-reshoot-play"
              :title="playing ? t('canvas.videoReshoot.pause') : t('canvas.videoReshoot.play')"
              @click.stop="togglePlay"
            >
              <NavIcon :name="playing ? 'pause' : 'play'" />
            </button>
          </div>

          <div class="ff-reshoot-range-row">
            <span class="ff-reshoot-range-badge" :title="t('canvas.videoReshoot.rangeBadge')">
              <NavIcon name="videoPlay" />
              {{ rangeLabel }}
            </span>
            <span class="ff-reshoot-range-len">{{ formatClipDuration(selectionDuration) }}</span>
            <span class="ff-reshoot-range-hint">{{ t('canvas.videoReshoot.segmentHint') }}</span>
          </div>

          <div
            ref="trackRef"
            class="ff-reshoot-track"
            :class="{ loading: loadingStrip }"
          >
            <div class="ff-reshoot-film">
              <div
                v-for="(src, i) in frames"
                :key="i"
                class="ff-reshoot-frame"
                :style="src ? { backgroundImage: `url(${src})` } : undefined"
              />
              <div v-if="!frames.length" class="ff-reshoot-loading">
                {{
                  loadingStrip
                    ? t('canvas.videoReshoot.loadingStrip')
                    : t('canvas.videoReshoot.stripFallback')
                }}
              </div>
            </div>

            <div class="ff-reshoot-shade left" :style="{ width: `${startPct}%` }" />
            <div class="ff-reshoot-shade right" :style="{ width: `${100 - endPct}%` }" />

            <div
              class="ff-reshoot-range"
              :style="{ left: `${startPct}%`, width: `${rangeWidthPct}%` }"
              @pointerdown="onPointerDown('range', $event)"
            >
              <button
                type="button"
                class="ff-reshoot-handle left"
                :aria-label="t('canvas.videoReshoot.startHandle')"
                @pointerdown.stop="onPointerDown('start', $event)"
              />
              <button
                type="button"
                class="ff-reshoot-handle right"
                :aria-label="t('canvas.videoReshoot.endHandle')"
                @pointerdown.stop="onPointerDown('end', $event)"
              />
              <div
                class="ff-reshoot-playhead"
                :style="{ left: `${playheadInRangePct}%` }"
                @pointerdown.stop="onPointerDown('playhead', $event)"
              />
            </div>
          </div>
        </div>

        <!-- 下：编辑框 + 参数栏（+ / @ / 风格 / 模型 / 分辨率 / 运镜） -->
        <div class="ff-reshoot-editor">
          <textarea
            ref="promptRef"
            v-model="prompt"
            class="ff-reshoot-textarea"
            rows="4"
            :placeholder="t('canvas.videoReshoot.promptPlaceholder')"
          />

          <div class="ff-reshoot-bar">
            <div class="ff-reshoot-bar-left">
              <button
                type="button"
                class="ff-reshoot-ico"
                :title="t('canvas.videoConsole.upload')"
                @click="onAddAsset"
              >
                <NavIcon name="plus" />
              </button>
              <button
                type="button"
                class="ff-reshoot-ico"
                :title="t('canvas.videoConsole.mention')"
                @click="onMention"
              >
                <NavIcon name="at" />
              </button>

              <div class="ff-reshoot-menu-root">
                <button
                  type="button"
                  class="ff-reshoot-pill"
                  :class="{ open: openMenu === 'style' }"
                  :title="styleFullLabel"
                  @click="toggleMenu('style')"
                >
                  <NavIcon name="style" />
                  <span>{{ styleLabel }}</span>
                  <NavIcon name="chevronDown" />
                </button>
                <div v-if="openMenu === 'style'" class="ff-reshoot-drop ff-reshoot-drop-wide" role="listbox">
                  <button
                    type="button"
                    role="option"
                    :class="{ active: styleId === 'custom' }"
                    @click="pickStyle('custom')"
                  >
                    {{ t('canvas.videoConsole.styles.custom') }}
                  </button>
                  <button
                    v-for="s in STYLE_PRESETS"
                    :key="s.id"
                    type="button"
                    role="option"
                    :class="{ active: styleId === s.id }"
                    @click="pickStyle(s.id)"
                  >
                    {{ t(`canvas.videoConsole.styles.${s.id}`) }}
                  </button>
                </div>
              </div>

              <div class="ff-reshoot-menu-root">
                <button
                  type="button"
                  class="ff-reshoot-pill"
                  :class="{ open: openMenu === 'model' }"
                  @click="toggleMenu('model')"
                >
                  <NavIcon name="sliders" />
                  <span>{{ modelLabel }}</span>
                  <NavIcon name="chevronDown" />
                </button>
                <div v-if="openMenu === 'model'" class="ff-reshoot-drop ff-reshoot-drop-wide" role="listbox">
                  <button
                    v-for="m in RESHOOT_MODELS"
                    :key="m.id"
                    type="button"
                    role="option"
                    :class="{ active: modelId === m.id }"
                    @click="pickModel(m.id)"
                  >
                    <span>{{ t(`canvas.videoConsole.models.${m.labelKey}Full`) }}</span>
                  </button>
                </div>
              </div>

              <div class="ff-reshoot-menu-root">
                <button
                  type="button"
                  class="ff-reshoot-pill"
                  :class="{ open: openMenu === 'resolution' }"
                  @click="toggleMenu('resolution')"
                >
                  <span>{{ resolution }}</span>
                  <NavIcon name="chevronDown" />
                </button>
                <div v-if="openMenu === 'resolution'" class="ff-reshoot-drop" role="listbox">
                  <button
                    v-for="r in RESOLUTIONS"
                    :key="r"
                    type="button"
                    role="option"
                    :class="{ active: resolution === r }"
                    @click="pickResolution(r)"
                  >
                    {{ r }}
                  </button>
                </div>
              </div>

              <div class="ff-reshoot-menu-root">
                <button
                  type="button"
                  class="ff-reshoot-pill"
                  :class="{ open: openMenu === 'camera' }"
                  :title="t('canvas.videoConsole.camera')"
                  @click="toggleMenu('camera')"
                >
                  <NavIcon name="camera" />
                  <span>{{ cameraLabel }}</span>
                  <NavIcon name="chevronDown" />
                </button>
                <div v-if="openMenu === 'camera'" class="ff-reshoot-drop" role="listbox">
                  <button
                    v-for="c in CAMERA_PRESETS"
                    :key="c.id"
                    type="button"
                    role="option"
                    :class="{ active: cameraId === c.id }"
                    @click="pickCamera(c.id)"
                  >
                    {{ t(`canvas.videoReshoot.cameras.${c.id}`) }}
                  </button>
                </div>
              </div>
            </div>

            <div class="ff-reshoot-bar-right">
              <span class="ff-action-credit" :title="t('canvas.videoConsole.creditHint')">
                <i class="ff-action-credit-gem" aria-hidden="true" />
                {{ creditCost }}
              </span>
              <button
                type="button"
                class="ff-reshoot-send"
                :disabled="!canSubmit"
                :title="t('canvas.videoReshoot.submit')"
                @click="onSubmit"
              >
                <NavIcon name="sendUp" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-reshoot-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-reshoot-dialog {
  width: min(560px, calc(100vw - 24px));
  max-height: min(90vh, 720px);
  overflow: auto;
  padding: 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-reshoot-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
}
.ff-reshoot-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.ff-reshoot-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #18181b;
}
.ff-reshoot-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #71717a;
  line-height: 1.4;
}
:root[data-theme='dark'] .ff-reshoot-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-reshoot-head p {
  color: #a1a1aa;
}
.ff-reshoot-close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #71717a;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-reshoot-close:hover {
  background: #f4f4f5;
  color: #18181b;
}
:root[data-theme='dark'] .ff-reshoot-close:hover {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-reshoot-close :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-reshoot-close :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}

.ff-reshoot-top {
  margin-bottom: 12px;
}
.ff-reshoot-preview {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(100%, 420px);
  margin: 0 auto 10px;
  border-radius: 12px;
  overflow: hidden;
  background: #0f121a;
  aspect-ratio: 16 / 9;
  max-height: 200px;
}
.ff-reshoot-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center center;
  display: block;
  margin: 0 auto;
  cursor: pointer;
  background: #0f121a;
}
.ff-reshoot-play {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 999px;
  background: rgba(15, 18, 26, 0.62);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  backdrop-filter: blur(4px);
}
.ff-reshoot-play:hover {
  background: rgba(15, 18, 26, 0.78);
}
.ff-reshoot-play :deep(.icon) {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-reshoot-play :deep(svg) {
  width: 100%;
  height: 100%;
  fill: currentColor;
  stroke: none;
}
.ff-reshoot-range-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.ff-reshoot-range-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: #f4f4f5;
  color: #3f3f46;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
:root[data-theme='dark'] .ff-reshoot-range-badge {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-reshoot-range-badge :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-reshoot-range-badge :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-reshoot-range-len {
  font-size: 12px;
  font-weight: 700;
  color: var(--nav-active-solid, #7c3aed);
  font-variant-numeric: tabular-nums;
}
.ff-reshoot-range-hint {
  font-size: 11px;
  color: #a1a1aa;
  margin-left: auto;
}

.ff-reshoot-track {
  position: relative;
  height: 56px;
  border-radius: 10px;
  user-select: none;
  touch-action: none;
  overflow: visible;
  contain: layout style;
}
.ff-reshoot-track.loading {
  opacity: 0.9;
}
.ff-reshoot-film {
  position: absolute;
  inset: 0;
  display: flex;
  border-radius: 10px;
  overflow: hidden;
  background: #18181b;
}
.ff-reshoot-frame {
  flex: 1 0 0;
  min-width: 0;
  height: 100%;
  background: #27272a center/cover no-repeat;
  border-right: 1px solid rgba(255, 255, 255, 0.45);
}
.ff-reshoot-frame:last-child {
  border-right: none;
}
.ff-reshoot-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  font-size: 12px;
  background: #1f2937;
  z-index: 1;
}
.ff-reshoot-shade {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
  background: rgba(0, 0, 0, 0.5);
  pointer-events: none;
}
.ff-reshoot-shade.left {
  left: 0;
}
.ff-reshoot-shade.right {
  right: 0;
}
.ff-reshoot-range {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 3;
  box-sizing: border-box;
  border: 2px solid #fff;
  border-radius: 8px;
  cursor: grab;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.18);
}
.ff-reshoot-range:active {
  cursor: grabbing;
}
.ff-reshoot-handle {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 8px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: #18181b;
  box-shadow: 0 0 0 2px #fff;
  cursor: ew-resize;
  z-index: 4;
}
.ff-reshoot-handle.left {
  left: -4px;
}
.ff-reshoot-handle.right {
  right: -4px;
}
.ff-reshoot-playhead {
  position: absolute;
  top: -6px;
  bottom: -4px;
  width: 2px;
  margin-left: -1px;
  background: var(--nav-active-solid, #8b5cf6);
  z-index: 5;
  cursor: ew-resize;
  border-radius: 2px;
  will-change: left;
  pointer-events: auto;
}
.ff-reshoot-playhead::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -35%);
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--nav-active-solid, #8b5cf6);
  box-shadow: 0 0 0 2px #fff;
}

.ff-reshoot-editor {
  border: 1px solid #e4e4e7;
  border-radius: 16px;
  background: #fafafa;
  padding: 12px 12px 10px;
}
:root[data-theme='dark'] .ff-reshoot-editor {
  border-color: #3f4654;
  background: #1a1f2b;
}
.ff-reshoot-textarea {
  width: 100%;
  min-height: 96px;
  border: none;
  resize: vertical;
  background: transparent;
  color: #18181b;
  font-size: 13px;
  line-height: 1.55;
  outline: none;
  font-family: inherit;
}
:root[data-theme='dark'] .ff-reshoot-textarea {
  color: #f4f4f5;
}
.ff-reshoot-textarea::placeholder {
  color: #a1a1aa;
}

.ff-reshoot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
  flex-wrap: wrap;
}
.ff-reshoot-bar-left,
.ff-reshoot-bar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ff-reshoot-ico {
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
.ff-reshoot-ico:hover {
  border-color: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 40%, #e4e4e7);
  background: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 8%, #fff);
}
:root[data-theme='dark'] .ff-reshoot-ico {
  border-color: #3f4654;
  background: #1e2330;
  color: #a1a1aa;
}
.ff-reshoot-ico :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-reshoot-ico :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-reshoot-menu-root {
  position: relative;
}
.ff-reshoot-pill {
  height: 32px;
  max-width: 132px;
  padding: 0 10px;
  border: 1px solid #e4e4e7;
  border-radius: 999px;
  background: #fff;
  color: #52525b;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}
.ff-reshoot-pill > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-reshoot-pill.open,
.ff-reshoot-pill:hover {
  border-color: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 40%, #e4e4e7);
  background: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 8%, #fff);
}
:root[data-theme='dark'] .ff-reshoot-pill {
  border-color: #3f4654;
  background: #1e2330;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-reshoot-pill.open,
:root[data-theme='dark'] .ff-reshoot-pill:hover {
  border-color: #4b5568;
  background: #2a3140;
  color: #e4e4e7;
}
.ff-reshoot-pill :deep(.icon) {
  width: 13px;
  height: 13px;
  display: inline-flex;
}
.ff-reshoot-pill :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-reshoot-drop {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  z-index: 4;
  min-width: 140px;
  max-height: 240px;
  overflow: auto;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid #e4e4e7;
  background: #fff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ff-reshoot-drop-wide {
  min-width: 200px;
}
:root[data-theme='dark'] .ff-reshoot-drop {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-reshoot-drop button {
  height: 34px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  padding: 0 10px;
  font-size: 12px;
  color: #3f3f46;
  cursor: pointer;
}
:root[data-theme='dark'] .ff-reshoot-drop button {
  color: #e4e4e7;
}
.ff-reshoot-drop button:hover,
.ff-reshoot-drop button.active {
  background: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 12%, transparent);
  color: var(--nav-active-solid, #7c3aed);
}
.ff-reshoot-send {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 6px 16px var(--ff-action-shadow);
}
.ff-reshoot-send:hover:not(:disabled) {
  filter: brightness(1.06);
}
.ff-reshoot-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ff-reshoot-send :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-reshoot-send :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
}
</style>

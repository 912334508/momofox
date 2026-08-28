<script setup lang="ts">
/**
 * 图片节点 · 扩图弹窗
 * 可拖动画幅；上限 4096px；确认后由上层新增节点（研发阶段用测试图）。
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  IMAGE_OUTPAINT_MAX_PX,
  IMAGE_OUTPAINT_RATIOS,
  IMAGE_OUTPAINT_SCALE_PRESETS,
  applyOutpaintScale,
  clampOutpaintFrame,
  fitFrameToRatio,
  isOutpaintAtLimit,
  outpaintRatioValue,
  type ImageOutpaintPayload,
  type ImageOutpaintRatio,
  type OutpaintHandle,
} from '@/canvas/outpaint'

const OUTPAINT_CREDIT_COST = 1
const HANDLES: OutpaintHandle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']

const props = defineProps<{
  open: boolean
  nodeId: string
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: ImageOutpaintPayload]
}>()

const { t } = useI18n()
const stageRef = ref<HTMLElement | null>(null)
const ratio = ref<ImageOutpaintRatio>('original')
const source = reactive({ width: 1024, height: 1024 })
const frame = reactive({ width: 1024, height: 1024 })
const generating = ref(false)

let drag:
  | {
      handle: OutpaintHandle
      pointerId: number
      startX: number
      startY: number
      startW: number
      startH: number
      pxPerClient: number
    }
  | null = null

const scaleX = computed(() => (source.width ? frame.width / source.width : 1))
const scaleY = computed(() => (source.height ? frame.height / source.height : 1))
const atLimit = computed(() => isOutpaintAtLimit(frame))
const frameAspect = computed(() => frame.width / Math.max(1, frame.height))

const frameStyle = computed(() => {
  const aspect = frameAspect.value
  return {
    aspectRatio: String(aspect),
    width: aspect >= 1 ? 'min(100%, 520px)' : 'auto',
    height: aspect >= 1 ? 'auto' : 'min(100%, 520px)',
    maxWidth: '100%',
    maxHeight: '100%',
  }
})

const imageStyle = computed(() => ({
  width: `${(source.width / Math.max(1, frame.width)) * 100}%`,
  height: `${(source.height / Math.max(1, frame.height)) * 100}%`,
}))

function formatScale(value: number) {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1)
}

function formatPx(value: number) {
  return Math.round(value).toLocaleString()
}

function resetFrame() {
  frame.width = source.width
  frame.height = source.height
}

function setFrame(next: { width: number; height: number }) {
  const clamped = clampOutpaintFrame(next, source.width, source.height)
  frame.width = clamped.width
  frame.height = clamped.height
}

function onImageLoad(ev: Event) {
  const img = ev.target as HTMLImageElement
  const width = img.naturalWidth || img.width || 1024
  const height = img.naturalHeight || img.height || 1024
  source.width = width
  source.height = height
  applyRatio(ratio.value, true)
}

function applyRatio(next: ImageOutpaintRatio, resetToMin = false) {
  ratio.value = next
  if (resetToMin) {
    const aspect = outpaintRatioValue(next, source.width, source.height)
    if (!aspect) {
      resetFrame()
      return
    }
    setFrame(
      fitFrameToRatio(
        { width: source.width, height: source.height },
        source.width,
        source.height,
        next,
      ),
    )
    return
  }
  setFrame(fitFrameToRatio(frame, source.width, source.height, next))
}

function applyScalePreset(scale: number) {
  setFrame(applyOutpaintScale(source.width, source.height, scale, ratio.value))
}

function beginDrag(ev: PointerEvent, handle: OutpaintHandle) {
  if (ev.button !== 0) return
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.querySelector('.ff-outpaint-frame')?.getBoundingClientRect()
  if (!rect || rect.width <= 0) return
  ev.preventDefault()
  ev.stopPropagation()
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  drag = {
    handle,
    pointerId: ev.pointerId,
    startX: ev.clientX,
    startY: ev.clientY,
    startW: frame.width,
    startH: frame.height,
    pxPerClient: frame.width / rect.width,
  }
}

function onPointerMove(ev: PointerEvent) {
  if (!drag || drag.pointerId !== ev.pointerId) return
  const dx = (ev.clientX - drag.startX) * drag.pxPerClient
  const dy = (ev.clientY - drag.startY) * drag.pxPerClient
  const { handle, startW, startH } = drag
  let nextW = startW
  let nextH = startH

  if (handle.includes('e')) nextW = startW + dx * 2
  if (handle.includes('w')) nextW = startW - dx * 2
  if (handle.includes('s')) nextH = startH + dy * 2
  if (handle.includes('n')) nextH = startH - dy * 2

  // 单边手柄只改一轴
  if (handle === 'e' || handle === 'w') nextH = startH
  if (handle === 'n' || handle === 's') nextW = startW

  const aspect = outpaintRatioValue(ratio.value, source.width, source.height)
  if (aspect) {
    if (handle === 'e' || handle === 'w') {
      nextH = nextW / aspect
    } else if (handle === 'n' || handle === 's') {
      nextW = nextH * aspect
    } else {
      // 角点：以变化更大的轴为主锁定比例
      const byW = { width: nextW, height: nextW / aspect }
      const byH = { width: nextH * aspect, height: nextH }
      const preferW = Math.abs(nextW - startW) >= Math.abs(nextH - startH)
      nextW = preferW ? byW.width : byH.width
      nextH = preferW ? byW.height : byH.height
    }
  }

  setFrame({ width: nextW, height: nextH })
}

function onPointerUp(ev: PointerEvent) {
  if (!drag || drag.pointerId !== ev.pointerId) return
  drag = null
}

function onGenerate() {
  if (generating.value || !props.imageUrl) return
  generating.value = true
  emit('generate', {
    nodeId: props.nodeId,
    sourceImageUrl: props.imageUrl,
    sourceWidth: source.width,
    sourceHeight: source.height,
    frameWidth: frame.width,
    frameHeight: frame.height,
    ratio: ratio.value,
    scaleX: scaleX.value,
    scaleY: scaleY.value,
  })
  generating.value = false
}

function onKeydown(ev: KeyboardEvent) {
  if (props.open && ev.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    ratio.value = 'original'
    generating.value = false
    if (source.width && source.height) resetFrame()
  },
)

window.addEventListener('pointermove', onPointerMove)
window.addEventListener('pointerup', onPointerUp)
window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-outpaint-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click.self="emit('close')"
    >
      <section
        class="ff-outpaint-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.outpaint.title')"
        @click.stop
      >
        <header class="ff-outpaint-head">
          <h2>{{ t('canvas.outpaint.title') }}</h2>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div ref="stageRef" class="ff-outpaint-stage">
          <div class="ff-outpaint-meta">
            <div>
              W:{{ formatScale(scaleX) }}x&nbsp;&nbsp;H:{{ formatScale(scaleY) }}x
            </div>
            <div>
              {{ t('canvas.outpaint.afterSize', { w: formatPx(frame.width), h: formatPx(frame.height) }) }}
              &nbsp;&nbsp;
              {{ t('canvas.outpaint.sourceSize', { w: formatPx(source.width), h: formatPx(source.height) }) }}
            </div>
            <div v-if="atLimit" class="ff-outpaint-limit">
              {{ t('canvas.outpaint.limitTip', { max: IMAGE_OUTPAINT_MAX_PX }) }}
            </div>
          </div>

          <div class="ff-outpaint-frame" :style="frameStyle">
            <img
              v-if="imageUrl"
              :src="imageUrl"
              alt=""
              draggable="false"
              :style="imageStyle"
              @load="onImageLoad"
            />
            <button
              v-for="handle in HANDLES"
              :key="handle"
              type="button"
              class="ff-outpaint-handle"
              :class="`is-${handle}`"
              :aria-label="t('canvas.outpaint.resize')"
              @pointerdown="beginDrag($event, handle)"
            />
          </div>
        </div>

        <div class="ff-outpaint-scales">
          <button
            v-for="item in IMAGE_OUTPAINT_SCALE_PRESETS"
            :key="item"
            type="button"
            class="ff-outpaint-scale"
            @click="applyScalePreset(item)"
          >
            {{ item }}x
          </button>
        </div>

        <footer class="ff-outpaint-foot">
          <div class="ff-outpaint-ratios">
            <button
              v-for="item in IMAGE_OUTPAINT_RATIOS"
              :key="item"
              type="button"
              class="ff-outpaint-ratio"
              :class="{ active: ratio === item }"
              @click="applyRatio(item)"
            >
              <i class="ff-outpaint-ratio-icon" :data-ratio="item" aria-hidden="true" />
              <span>
                {{ item === 'original' ? t('canvas.outpaint.originalRatio') : item }}
              </span>
            </button>
          </div>

          <button
            type="button"
            class="ff-outpaint-generate"
            :disabled="generating || !imageUrl"
            @click="onGenerate"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.outpaint.generate') }}</span>
            <span class="ff-outpaint-credit">
              <i class="ff-action-credit-gem" aria-hidden="true" />
              +{{ OUTPAINT_CREDIT_COST }}
            </span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-outpaint-mask {
  position: fixed;
  inset: 0;
  z-index: 1360;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-outpaint-panel {
  width: min(920px, calc(100vw - 28px));
  max-height: calc(100vh - 40px);
  overflow: auto;
  border: 1px solid #e8e8ec;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.2);
  display: flex;
  flex-direction: column;
}
:root[data-theme='dark'] .ff-outpaint-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
}
.ff-outpaint-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 8px;
}
.ff-outpaint-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.ff-outpaint-head > button {
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-outpaint-head > button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-outpaint-head > button {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-outpaint-head > button:hover {
  background: #2a3140;
}
.ff-outpaint-stage {
  position: relative;
  margin: 0 16px;
  min-height: 420px;
  height: min(56vh, 520px);
  border-radius: 16px;
  background: #ececf1;
  display: grid;
  place-items: center;
  overflow: hidden;
}
:root[data-theme='dark'] .ff-outpaint-stage {
  background: #1e2330;
}
.ff-outpaint-meta {
  position: absolute;
  top: 14px;
  left: 16px;
  z-index: 2;
  color: #3f3f46;
  font-size: 12px;
  line-height: 1.55;
  pointer-events: none;
}
:root[data-theme='dark'] .ff-outpaint-meta {
  color: #d4d4d8;
}
.ff-outpaint-limit {
  display: inline-flex;
  margin-top: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.88);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
}
.ff-outpaint-frame {
  position: relative;
  display: grid;
  place-items: center;
  border: 1.5px solid #18181b;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
  background-color: #d4d4d8;
  background-image:
    linear-gradient(45deg, #c4c4c8 25%, transparent 25%),
    linear-gradient(-45deg, #c4c4c8 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #c4c4c8 75%),
    linear-gradient(-45deg, transparent 75%, #c4c4c8 75%);
  background-size: 18px 18px;
  background-position: 0 0, 0 9px, 9px -9px, -9px 0;
}
:root[data-theme='dark'] .ff-outpaint-frame {
  border-color: #f4f4f5;
  background-color: #3f4654;
  background-image:
    linear-gradient(45deg, #2a3140 25%, transparent 25%),
    linear-gradient(-45deg, #2a3140 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #2a3140 75%),
    linear-gradient(-45deg, transparent 75%, #2a3140 75%);
}
.ff-outpaint-frame img {
  display: block;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}
.ff-outpaint-handle {
  position: absolute;
  z-index: 3;
  border: 1.5px solid #18181b;
  background: #fff;
  padding: 0;
  box-sizing: border-box;
}
:root[data-theme='dark'] .ff-outpaint-handle {
  border-color: #f4f4f5;
  background: #27272a;
}
.ff-outpaint-handle.is-nw,
.ff-outpaint-handle.is-ne,
.ff-outpaint-handle.is-sw,
.ff-outpaint-handle.is-se {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.ff-outpaint-handle.is-n,
.ff-outpaint-handle.is-s {
  width: 28px;
  height: 8px;
  border-radius: 999px;
  left: 50%;
  transform: translateX(-50%);
  cursor: ns-resize;
}
.ff-outpaint-handle.is-e,
.ff-outpaint-handle.is-w {
  width: 8px;
  height: 28px;
  border-radius: 999px;
  top: 50%;
  transform: translateY(-50%);
  cursor: ew-resize;
}
.ff-outpaint-handle.is-nw { top: -6px; left: -6px; cursor: nwse-resize; }
.ff-outpaint-handle.is-ne { top: -6px; right: -6px; cursor: nesw-resize; }
.ff-outpaint-handle.is-sw { bottom: -6px; left: -6px; cursor: nesw-resize; }
.ff-outpaint-handle.is-se { bottom: -6px; right: -6px; cursor: nwse-resize; }
.ff-outpaint-handle.is-n { top: -4px; }
.ff-outpaint-handle.is-s { bottom: -4px; }
.ff-outpaint-handle.is-e { right: -4px; }
.ff-outpaint-handle.is-w { left: -4px; }
.ff-outpaint-scales {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: -18px auto 0;
  position: relative;
  z-index: 2;
  width: max-content;
  padding: 6px;
  border: 1px solid #e4e4e7;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.1);
}
:root[data-theme='dark'] .ff-outpaint-scales {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-outpaint-scale {
  min-width: 52px;
  height: 34px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #3f3f46;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.ff-outpaint-scale:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-outpaint-scale {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-outpaint-scale:hover {
  background: #2a3140;
}
.ff-outpaint-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 16px 16px;
  flex-wrap: wrap;
}
.ff-outpaint-ratios {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ff-outpaint-ratio {
  min-width: 64px;
  height: 54px;
  padding: 6px 10px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: #52525b;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 11px;
  cursor: pointer;
}
.ff-outpaint-ratio.active {
  background: #f4f4f5;
  color: #18181b;
  font-weight: 600;
}
:root[data-theme='dark'] .ff-outpaint-ratio {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-outpaint-ratio.active {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-outpaint-ratio-icon {
  width: 18px;
  height: 14px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  opacity: 0.85;
}
.ff-outpaint-ratio-icon[data-ratio='original'] { width: 16px; height: 16px; }
.ff-outpaint-ratio-icon[data-ratio='16:9'] { width: 22px; height: 12px; }
.ff-outpaint-ratio-icon[data-ratio='4:3'] { width: 18px; height: 14px; }
.ff-outpaint-ratio-icon[data-ratio='1:1'] { width: 14px; height: 14px; }
.ff-outpaint-ratio-icon[data-ratio='3:4'] { width: 14px; height: 18px; }
.ff-outpaint-ratio-icon[data-ratio='9:16'] { width: 12px; height: 20px; }
.ff-outpaint-generate {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: var(--primary-fg);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
  transition: transform 0.15s ease, filter 0.15s ease;
}
.ff-outpaint-generate:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-outpaint-generate:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
  transform: none;
}
.ff-outpaint-credit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: 2px;
  opacity: 0.95;
}
.ff-outpaint-head :deep(.icon),
.ff-outpaint-generate :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-outpaint-head :deep(svg),
.ff-outpaint-generate :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-outpaint-generate :deep(svg) {
  stroke: #fff;
  stroke-width: 2.1;
}
@media (max-width: 720px) {
  .ff-outpaint-stage {
    min-height: 320px;
    height: 48vh;
  }
  .ff-outpaint-foot {
    flex-direction: column;
    align-items: stretch;
  }
  .ff-outpaint-generate {
    width: 100%;
    justify-content: center;
  }
}
</style>

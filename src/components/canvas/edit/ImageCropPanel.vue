<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  IMAGE_CROP_RATIOS,
  type ImageCropPayload,
  type ImageCropRatio,
  type NormalizedCropRect,
} from '@/canvas/crop'

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se'
type DragMode = 'move' | ResizeHandle

const props = defineProps<{
  open: boolean
  nodeId: string
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  apply: [payload: ImageCropPayload]
}>()

const { t } = useI18n()
const stageRef = ref<HTMLElement | null>(null)
const ratio = ref<ImageCropRatio>('free')
const imageAspect = ref(4 / 3)
const applying = ref(false)
const errorMessage = ref('')
const crop = reactive<NormalizedCropRect>({
  x: 0.1,
  y: 0.1,
  width: 0.8,
  height: 0.8,
})

let drag:
  | {
      mode: DragMode
      pointerId: number
      clientX: number
      clientY: number
      start: NormalizedCropRect
    }
  | null = null

const cropStyle = computed(() => ({
  left: `${crop.x * 100}%`,
  top: `${crop.y * 100}%`,
  width: `${crop.width * 100}%`,
  height: `${crop.height * 100}%`,
}))
const stageStyle = computed(() => ({ aspectRatio: String(imageAspect.value) }))

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function ratioNumber(value: ImageCropRatio) {
  if (value === 'free') return null
  const [width, height] = value.split(':').map(Number)
  return width / height
}

function setCrop(next: NormalizedCropRect) {
  crop.x = next.x
  crop.y = next.y
  crop.width = next.width
  crop.height = next.height
}

function resetCrop() {
  ratio.value = 'free'
  setCrop({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 })
  errorMessage.value = ''
}

function applyRatio(nextRatio: ImageCropRatio) {
  ratio.value = nextRatio
  errorMessage.value = ''
  const target = ratioNumber(nextRatio)
  if (!target) return
  const maxWidth = 0.82
  const maxHeight = 0.82
  let width = maxWidth
  let height = (width * imageAspect.value) / target
  if (height > maxHeight) {
    height = maxHeight
    width = (height * target) / imageAspect.value
  }
  setCrop({
    x: (1 - width) / 2,
    y: (1 - height) / 2,
    width,
    height,
  })
}

function onImageLoad(ev: Event) {
  const image = ev.target as HTMLImageElement
  if (!image.naturalWidth || !image.naturalHeight) return
  imageAspect.value = image.naturalWidth / image.naturalHeight
  applyRatio(ratio.value)
}

function beginDrag(ev: PointerEvent, mode: DragMode) {
  if (ev.button !== 0) return
  drag = {
    mode,
    pointerId: ev.pointerId,
    clientX: ev.clientX,
    clientY: ev.clientY,
    start: { ...crop },
  }
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
  ev.preventDefault()
  ev.stopPropagation()
}

function onDrag(ev: PointerEvent) {
  if (!drag || ev.pointerId !== drag.pointerId) return
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  const dx = (ev.clientX - drag.clientX) / Math.max(rect.width, 1)
  const dy = (ev.clientY - drag.clientY) / Math.max(rect.height, 1)
  const start = drag.start

  if (drag.mode === 'move') {
    crop.x = clamp(start.x + dx, 0, 1 - start.width)
    crop.y = clamp(start.y + dy, 0, 1 - start.height)
    return
  }

  const east = drag.mode === 'ne' || drag.mode === 'se'
  const south = drag.mode === 'sw' || drag.mode === 'se'
  const target = ratioNumber(ratio.value)
  const minWidth = 0.08
  const minHeight = 0.08

  if (!target) {
    const anchorX = east ? start.x : start.x + start.width
    const anchorY = south ? start.y : start.y + start.height
    const movingX = east ? start.x + start.width + dx : start.x + dx
    const movingY = south ? start.y + start.height + dy : start.y + dy
    const nextX = east ? anchorX : clamp(movingX, 0, anchorX - minWidth)
    const nextY = south ? anchorY : clamp(movingY, 0, anchorY - minHeight)
    const nextRight = east ? clamp(movingX, anchorX + minWidth, 1) : anchorX
    const nextBottom = south ? clamp(movingY, anchorY + minHeight, 1) : anchorY
    setCrop({
      x: nextX,
      y: nextY,
      width: nextRight - nextX,
      height: nextBottom - nextY,
    })
    return
  }

  const anchorX = east ? start.x : start.x + start.width
  const anchorY = south ? start.y : start.y + start.height
  const widthFromX = start.width + (east ? dx : -dx)
  const heightFromY = start.height + (south ? dy : -dy)
  const widthFromY = (heightFromY * target) / imageAspect.value
  let width =
    Math.abs(widthFromX - start.width) >= Math.abs(widthFromY - start.width)
      ? widthFromX
      : widthFromY
  const maxWidthByX = east ? 1 - anchorX : anchorX
  const maxHeight = south ? 1 - anchorY : anchorY
  const maxWidthByY = (maxHeight * target) / imageAspect.value
  width = clamp(width, minWidth, Math.max(minWidth, Math.min(maxWidthByX, maxWidthByY)))
  const height = (width * imageAspect.value) / target
  setCrop({
    x: east ? anchorX : anchorX - width,
    y: south ? anchorY : anchorY - height,
    width,
    height,
  })
}

function endDrag(ev: PointerEvent) {
  if (drag && ev.pointerId !== drag.pointerId) return
  drag = null
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

async function createCroppedImage() {
  let drawableUrl = props.imageUrl
  let temporaryUrl = ''
  try {
    const response = await fetch(props.imageUrl)
    if (response.ok) {
      temporaryUrl = URL.createObjectURL(await response.blob())
      drawableUrl = temporaryUrl
    }
  } catch {
    // 后续仍尝试直接加载；同源或 data URL 无需 fetch。
  }

  try {
    const image = await loadImage(drawableUrl)
    const sourceWidth = Math.max(1, Math.round(image.naturalWidth * crop.width))
    const sourceHeight = Math.max(1, Math.round(image.naturalHeight * crop.height))
    const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight))
    const output = document.createElement('canvas')
    output.width = Math.max(1, Math.round(sourceWidth * scale))
    output.height = Math.max(1, Math.round(sourceHeight * scale))
    const context = output.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    context.drawImage(
      image,
      Math.round(image.naturalWidth * crop.x),
      Math.round(image.naturalHeight * crop.y),
      sourceWidth,
      sourceHeight,
      0,
      0,
      output.width,
      output.height,
    )
    return output.toDataURL('image/jpeg', 0.92)
  } finally {
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl)
  }
}

async function onApply() {
  if (applying.value || !props.imageUrl) return
  applying.value = true
  errorMessage.value = ''
  try {
    const croppedImageUrl = await createCroppedImage()
    emit('apply', {
      nodeId: props.nodeId,
      sourceImageUrl: props.imageUrl,
      croppedImageUrl,
      ratio: ratio.value,
      crop: { ...crop },
    })
    emit('close')
  } catch {
    errorMessage.value = t('canvas.crop.failed')
  } finally {
    applying.value = false
  }
}

function onKeydown(ev: KeyboardEvent) {
  if (props.open && ev.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) resetCrop()
  },
)

window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-crop-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click.self="emit('close')"
    >
      <section
        class="ff-crop-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.crop.title')"
        @click.stop
      >
        <header class="ff-crop-head">
          <div>
            <h2>{{ t('canvas.crop.title') }}</h2>
            <p>{{ t('canvas.crop.subtitle') }}</p>
          </div>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-crop-body">
          <div class="ff-crop-visual">
            <div ref="stageRef" class="ff-crop-stage" :style="stageStyle">
              <img :src="imageUrl" alt="" draggable="false" @load="onImageLoad" />
              <div
                class="ff-crop-frame"
                :style="cropStyle"
                @pointerdown="beginDrag($event, 'move')"
              >
                <i class="ff-crop-grid is-v1" />
                <i class="ff-crop-grid is-v2" />
                <i class="ff-crop-grid is-h1" />
                <i class="ff-crop-grid is-h2" />
                <button
                  v-for="handle in (['nw', 'ne', 'sw', 'se'] as ResizeHandle[])"
                  :key="handle"
                  type="button"
                  class="ff-crop-handle"
                  :class="`is-${handle}`"
                  :aria-label="t('canvas.crop.resize')"
                  @pointerdown="beginDrag($event, handle)"
                />
              </div>
            </div>
          </div>

          <aside class="ff-crop-controls">
            <h3>{{ t('canvas.crop.ratio') }}</h3>
            <div class="ff-ratio-grid">
              <button
                v-for="item in IMAGE_CROP_RATIOS"
                :key="item"
                type="button"
                class="ff-action-chip"
                :class="{ active: ratio === item }"
                @click="applyRatio(item)"
              >
                {{ item === 'free' ? t('canvas.crop.free') : item }}
              </button>
            </div>
            <p class="ff-crop-help">{{ t('canvas.crop.dragHint') }}</p>
            <p v-if="errorMessage" class="ff-crop-error">{{ errorMessage }}</p>
            <div class="ff-crop-actions">
              <button type="button" class="ff-crop-reset" @click="resetCrop">
                <NavIcon name="rotate" />
                {{ t('canvas.crop.reset') }}
              </button>
              <button
                type="button"
                class="ff-crop-apply"
                :disabled="applying || !imageUrl"
                @click="onApply"
              >
                <NavIcon v-if="!applying" name="sendUp" />
                {{ applying ? t('canvas.crop.applying') : t('canvas.crop.apply') }}
              </button>
            </div>
          </aside>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-crop-mask {
  position: fixed;
  inset: 0;
  z-index: 1260;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.4);
  backdrop-filter: blur(3px);
}
.ff-crop-panel {
  width: min(760px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  border: 1px solid #e4e4e7;
  border-radius: 20px;
  background: #f8f8fa;
  color: #18181b;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.2);
}
.ff-crop-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 9px;
}
.ff-crop-head h2,
.ff-crop-head p {
  margin: 0;
}
.ff-crop-head h2 {
  font-size: 15px;
  font-weight: 650;
}
.ff-crop-head p {
  margin-top: 4px;
  color: #71717a;
  font-size: 12px;
}
.ff-crop-head > button {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-crop-head > button:hover {
  background: #eaeaee;
}
.ff-crop-body {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(250px, 0.8fr);
  gap: 14px;
  padding: 4px 16px 16px;
}
.ff-crop-visual {
  min-width: 0;
  min-height: 360px;
  border-radius: 16px;
  background:
    linear-gradient(45deg, #dedee2 25%, transparent 25%),
    linear-gradient(-45deg, #dedee2 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #dedee2 75%),
    linear-gradient(-45deg, transparent 75%, #dedee2 75%),
    #ededf0;
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.ff-crop-stage {
  position: relative;
  width: 100%;
  max-width: 100%;
  max-height: min(56vh, 430px);
  overflow: hidden;
  user-select: none;
  background: #d4d4d8;
}
.ff-crop-stage > img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
.ff-crop-frame {
  position: absolute;
  z-index: 2;
  box-sizing: border-box;
  border: 2px solid #fff;
  cursor: move;
  touch-action: none;
  box-shadow:
    0 0 0 9999px rgba(9, 9, 11, 0.58),
    0 0 0 1px rgba(24, 24, 27, 0.5);
}
.ff-crop-grid {
  position: absolute;
  background: rgba(255, 255, 255, 0.55);
  pointer-events: none;
}
.ff-crop-grid.is-v1,
.ff-crop-grid.is-v2 {
  top: 0;
  bottom: 0;
  width: 1px;
}
.ff-crop-grid.is-v1 {
  left: 33.333%;
}
.ff-crop-grid.is-v2 {
  left: 66.666%;
}
.ff-crop-grid.is-h1,
.ff-crop-grid.is-h2 {
  left: 0;
  right: 0;
  height: 1px;
}
.ff-crop-grid.is-h1 {
  top: 33.333%;
}
.ff-crop-grid.is-h2 {
  top: 66.666%;
}
.ff-crop-handle {
  position: absolute;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  background: transparent;
  touch-action: none;
}
.ff-crop-handle::before,
.ff-crop-handle::after {
  content: '';
  position: absolute;
  background: #fff;
  border-radius: 2px;
}
.ff-crop-handle::before {
  width: 14px;
  height: 3px;
}
.ff-crop-handle::after {
  width: 3px;
  height: 14px;
}
.ff-crop-handle.is-nw {
  left: -5px;
  top: -5px;
  cursor: nwse-resize;
}
.ff-crop-handle.is-ne {
  right: -5px;
  top: -5px;
  cursor: nesw-resize;
}
.ff-crop-handle.is-sw {
  left: -5px;
  bottom: -5px;
  cursor: nesw-resize;
}
.ff-crop-handle.is-se {
  right: -5px;
  bottom: -5px;
  cursor: nwse-resize;
}
.ff-crop-handle.is-nw::before,
.ff-crop-handle.is-ne::before {
  top: 3px;
}
.ff-crop-handle.is-sw::before,
.ff-crop-handle.is-se::before {
  bottom: 3px;
}
.ff-crop-handle.is-nw::after,
.ff-crop-handle.is-sw::after {
  left: 3px;
}
.ff-crop-handle.is-ne::after,
.ff-crop-handle.is-se::after {
  right: 3px;
}
.ff-crop-controls {
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 14px;
  border: 1px solid #e4e4e7;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
}
.ff-crop-controls h3 {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
}
.ff-ratio-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.ff-ratio-grid .ff-action-chip {
  width: 100%;
  height: 42px;
  border-radius: 11px;
  font-size: 13px;
}
.ff-crop-help {
  margin: 14px 2px 0;
  color: #71717a;
  font-size: 12px;
  line-height: 1.5;
}
.ff-crop-error {
  margin: 10px 2px 0;
  color: #dc2626;
  font-size: 12px;
}
.ff-crop-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 18px;
}
.ff-crop-reset,
.ff-crop-apply {
  min-height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  cursor: pointer;
}
.ff-crop-reset {
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: #52525b;
}
.ff-crop-reset:hover {
  background: #f4f4f5;
}
.ff-crop-apply {
  min-width: 110px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: var(--primary-fg);
  font-weight: 600;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
  transition: transform 0.15s ease, filter 0.15s ease;
}
.ff-crop-apply:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-crop-apply:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
  transform: none;
  filter: none;
}
.ff-crop-head :deep(.icon),
.ff-crop-reset :deep(.icon),
.ff-crop-apply :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-crop-head :deep(svg),
.ff-crop-reset :deep(svg),
.ff-crop-apply :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-crop-apply :deep(svg) {
  stroke: #fff;
  stroke-width: 2.1;
}
:root[data-theme='dark'] .ff-crop-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-crop-head p,
:root[data-theme='dark'] .ff-crop-help {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-crop-head > button {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-crop-head > button:hover,
:root[data-theme='dark'] .ff-crop-reset:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-crop-controls {
  border-color: #3f4654;
  background: #1e2330;
}
:root[data-theme='dark'] .ff-ratio-grid .ff-action-chip {
  border-color: #4b5568;
  background: #252b38;
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-ratio-grid .ff-action-chip:hover:not(.active) {
  background: #343b4d;
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-ratio-grid .ff-action-chip.active {
  border-color: transparent;
  background: var(--ff-action-bg);
  color: var(--primary-fg);
}
:root[data-theme='dark'] .ff-crop-reset {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-crop-apply {
  background: var(--ff-action-bg);
  color: var(--primary-fg);
}
@media (max-width: 720px) {
  .ff-crop-body {
    grid-template-columns: 1fr;
  }
  .ff-crop-visual {
    min-height: 300px;
  }
  .ff-ratio-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 520px) {
  .ff-crop-mask {
    padding: 8px;
  }
  .ff-crop-panel {
    width: calc(100vw - 16px);
    max-height: calc(100vh - 16px);
  }
}
</style>

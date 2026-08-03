<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import { getNodeDefinition } from '@/canvas/registry'
import {
  INPAINT_CREDIT_COST,
  INPAINT_RESOLUTIONS,
  type ImageInpaintPayload,
  type InpaintTool,
} from '@/canvas/inpaint'
import type { CanvasNodeKind } from '@/types/canvas'

type Point = { x: number; y: number }
type Stroke = {
  tool: InpaintTool
  size: number
  points: Point[]
}

const props = defineProps<{
  open: boolean
  nodeId: string
  nodeKind: CanvasNodeKind
  imageUrl: string
  initialPrompt: string
  initialModel: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: ImageInpaintPayload]
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const stageRef = ref<HTMLElement | null>(null)
const referenceInputRef = ref<HTMLInputElement | null>(null)
const tool = ref<InpaintTool>('brush')
const brushSize = ref(48)
const prompt = ref('')
const model = ref('')
const resolution = ref<(typeof INPAINT_RESOLUTIONS)[number]>('2K')
const strokes = ref<Stroke[]>([])
const drawing = ref(false)
const imageAspect = ref(4 / 3)
const uploadedReferenceUrl = ref('')
const hiddenIncomingReference = ref(false)
let activeStroke: Stroke | null = null
let resizeObserver: ResizeObserver | null = null
let referenceObjectUrl: string | null = null

const models = computed(() => getNodeDefinition(props.nodeKind)?.models ?? [])
const incomingReference = computed(
  () =>
    bridge
      ?.getIncomingRefs(props.nodeId)
      .find((item) => item.mediaUrl && item.mediaUrl !== props.imageUrl)?.mediaUrl ?? '',
)
const referenceUrl = computed(
  () =>
    uploadedReferenceUrl.value ||
    (hiddenIncomingReference.value ? '' : incomingReference.value),
)
const hasMask = computed(() => strokes.value.some((stroke) => stroke.points.length > 0))
const creditCost = computed(() => INPAINT_CREDIT_COST[resolution.value])
const canGenerate = computed(
  () => !!props.imageUrl && hasMask.value && !!prompt.value.trim(),
)
const stageStyle = computed(() => ({ aspectRatio: String(imageAspect.value) }))
const brushPreviewStyle = computed(() => ({
  width: `${Math.max(6, Math.min(28, brushSize.value * 0.42))}px`,
  height: `${Math.max(6, Math.min(28, brushSize.value * 0.42))}px`,
}))

function pointFromEvent(ev: PointerEvent): Point | null {
  const canvas = canvasRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  return {
    x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height)),
  }
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
  mask = false,
) {
  const first = stroke.points[0]
  if (!first) return
  const toolScale = stroke.tool === 'eraser' ? 1.2 : 1
  const lineWidth = Math.max(1, stroke.size * toolScale * (Math.min(width, height) / 560))
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = lineWidth
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  // destination-out 会使用颜色的 alpha；擦除必须为完全不透明，否则会留下淡紫残影。
  ctx.strokeStyle =
    stroke.tool === 'eraser'
      ? '#000000'
      : mask
        ? '#ffffff'
        : 'rgba(124, 58, 237, 0.58)'
  ctx.fillStyle = ctx.strokeStyle
  if (stroke.points.length === 1) {
    ctx.beginPath()
    ctx.arc(first.x * width, first.y * height, lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(first.x * width, first.y * height)
    for (let index = 1; index < stroke.points.length; index += 1) {
      const point = stroke.points[index]
      ctx.lineTo(point.x * width, point.y * height)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function redrawCanvas() {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(rect.width * dpr)
  const height = Math.round(rect.height * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  strokes.value.forEach((stroke) => drawStroke(ctx, stroke, width, height))
}

function onPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const point = pointFromEvent(ev)
  if (!point) return
  drawing.value = true
  activeStroke = { tool: tool.value, size: brushSize.value, points: [point] }
  strokes.value.push(activeStroke)
  try {
    canvasRef.value?.setPointerCapture(ev.pointerId)
  } catch {
    // Synthetic pointers and a few embedded browsers do not expose an active pointer.
  }
  redrawCanvas()
  ev.preventDefault()
}

function onPointerMove(ev: PointerEvent) {
  if (!drawing.value || !activeStroke) return
  const point = pointFromEvent(ev)
  if (!point) return
  const previous = activeStroke.points[activeStroke.points.length - 1]
  if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.002) return
  activeStroke.points.push(point)
  redrawCanvas()
}

function onPointerUp(ev: PointerEvent) {
  if (!drawing.value) return
  drawing.value = false
  activeStroke = null
  if (canvasRef.value?.hasPointerCapture(ev.pointerId)) {
    canvasRef.value.releasePointerCapture(ev.pointerId)
  }
}

function undo() {
  strokes.value.pop()
  redrawCanvas()
}

function clearMask() {
  strokes.value = []
  redrawCanvas()
}

function exportMaskDataUrl() {
  const stage = stageRef.value
  const aspect = stage
    ? stage.clientWidth / Math.max(stage.clientHeight, 1)
    : imageAspect.value
  const width = aspect >= 1 ? 1024 : Math.max(512, Math.round(1024 * aspect))
  const height = aspect >= 1 ? Math.max(512, Math.round(1024 / aspect)) : 1024
  const output = document.createElement('canvas')
  output.width = width
  output.height = height
  const ctx = output.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)
  strokes.value.forEach((stroke) => {
    const normalizedStroke =
      stroke.tool === 'eraser' ? { ...stroke, tool: 'brush' as const } : stroke
    if (stroke.tool === 'eraser') {
      ctx.save()
      ctx.globalCompositeOperation = 'source-over'
      const first = stroke.points[0]
      if (first) {
        const lineWidth = Math.max(1, stroke.size * (Math.min(width, height) / 560))
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.lineWidth = lineWidth
        ctx.strokeStyle = '#000000'
        ctx.fillStyle = '#000000'
        ctx.beginPath()
        if (stroke.points.length === 1) {
          ctx.arc(first.x * width, first.y * height, lineWidth / 2, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.moveTo(first.x * width, first.y * height)
          stroke.points.slice(1).forEach((point) => ctx.lineTo(point.x * width, point.y * height))
          ctx.stroke()
        }
      }
      ctx.restore()
      return
    }
    drawStroke(ctx, normalizedStroke, width, height, true)
  })
  return output.toDataURL('image/png')
}

function onImageLoad(ev: Event) {
  const image = ev.target as HTMLImageElement
  if (image.naturalWidth && image.naturalHeight) {
    imageAspect.value = image.naturalWidth / image.naturalHeight
    void nextTick(redrawCanvas)
  }
}

function pickReference() {
  referenceInputRef.value?.click()
}

function onReferenceChange(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (referenceObjectUrl) URL.revokeObjectURL(referenceObjectUrl)
  referenceObjectUrl = URL.createObjectURL(file)
  uploadedReferenceUrl.value = referenceObjectUrl
  hiddenIncomingReference.value = false
  input.value = ''
}

function removeReference() {
  if (referenceObjectUrl) {
    URL.revokeObjectURL(referenceObjectUrl)
    referenceObjectUrl = null
  }
  uploadedReferenceUrl.value = ''
  hiddenIncomingReference.value = true
}

function resetPanel() {
  prompt.value = props.initialPrompt
  model.value = props.initialModel || models.value[0]?.id || ''
  resolution.value = '2K'
  tool.value = 'brush'
  brushSize.value = 48
  hiddenIncomingReference.value = false
  removeReference()
  hiddenIncomingReference.value = false
  clearMask()
}

async function onGenerate() {
  if (!canGenerate.value) return
  const payload: ImageInpaintPayload = {
    nodeId: props.nodeId,
    sourceImageUrl: props.imageUrl,
    maskDataUrl: exportMaskDataUrl(),
    prompt: prompt.value.trim(),
    model: model.value,
    resolution: resolution.value,
    referenceImageUrl: referenceUrl.value || undefined,
  }
  emit('generate', payload)
  bridge?.onUpdateData(
    props.nodeId,
    {
      prompt: payload.prompt,
      model: payload.model,
      resolution: payload.resolution,
    },
    false,
  )
  emit('close')
  await bridge?.onGenerate()
}

function onKeydown(ev: KeyboardEvent) {
  if (!props.open) return
  if (ev.key === 'Escape') emit('close')
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
    ev.preventDefault()
    undo()
  }
}

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    resetPanel()
    await nextTick()
    resizeObserver?.disconnect()
    resizeObserver = new ResizeObserver(redrawCanvas)
    if (stageRef.value) resizeObserver.observe(stageRef.value)
    redrawCanvas()
  },
)

window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  resizeObserver?.disconnect()
  if (referenceObjectUrl) URL.revokeObjectURL(referenceObjectUrl)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-inpaint-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click.self="emit('close')"
    >
      <section
        class="ff-inpaint-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.inpaint.title')"
        @click.stop
      >
        <header class="ff-inpaint-head">
          <div>
            <h2>{{ t('canvas.inpaint.title') }}</h2>
            <p>{{ t('canvas.inpaint.subtitle') }}</p>
          </div>
          <button
            type="button"
            class="ff-inpaint-close"
            :title="t('common.close')"
            @click="emit('close')"
          >
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-inpaint-body">
          <div class="ff-inpaint-visual">
            <div ref="stageRef" class="ff-inpaint-stage" :style="stageStyle">
              <img :src="imageUrl" alt="" draggable="false" @load="onImageLoad" />
              <canvas
                ref="canvasRef"
                :class="`is-${tool}`"
                :aria-label="t('canvas.inpaint.canvasLabel')"
                @pointerdown="onPointerDown"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp"
                @pointercancel="onPointerUp"
              />
              <span v-if="!hasMask" class="ff-inpaint-hint">
                {{ t('canvas.inpaint.drawHint') }}
              </span>
            </div>
          </div>

          <aside class="ff-inpaint-side">
            <section class="ff-inpaint-tools">
              <div class="ff-section-title">
                <span>{{ t('canvas.inpaint.selectionArea') }}</span>
                <button
                  type="button"
                  :disabled="!hasMask"
                  :title="t('canvas.inpaint.clear')"
                  @click="clearMask"
                >
                  {{ t('canvas.inpaint.clear') }}
                </button>
              </div>
              <div class="ff-tool-row">
                <button
                  type="button"
                  class="ff-tool-button"
                  :class="{ active: tool === 'brush' }"
                  :aria-pressed="tool === 'brush'"
                  @click="tool = 'brush'"
                >
                  <NavIcon name="pencil" />
                  <span>{{ t('canvas.inpaint.brush') }}</span>
                </button>
                <button
                  type="button"
                  class="ff-tool-button"
                  :class="{ active: tool === 'eraser' }"
                  :aria-pressed="tool === 'eraser'"
                  @click="tool = 'eraser'"
                >
                  <NavIcon name="eraser" />
                  <span>{{ t('canvas.inpaint.eraser') }}</span>
                </button>
                <button
                  type="button"
                  class="ff-tool-icon"
                  :disabled="!hasMask"
                  :title="t('canvas.inpaint.undo')"
                  @click="undo"
                >
                  <NavIcon name="undo" />
                </button>
              </div>
              <label class="ff-brush-size">
                <span>{{ t('canvas.inpaint.brushSize') }}</span>
                <i :style="brushPreviewStyle" />
                <input v-model.number="brushSize" type="range" min="8" max="120" step="2" />
                <output>{{ brushSize }}</output>
              </label>
            </section>

            <section class="ff-inpaint-composer">
              <div class="ff-prompt-main">
                <div v-if="referenceUrl" class="ff-inpaint-reference">
                  <img :src="referenceUrl" alt="" />
                  <button
                    type="button"
                    :title="t('canvas.imageConsole.removeRef')"
                    @click="removeReference"
                  >
                    ×
                  </button>
                </div>
                <textarea
                  v-model="prompt"
                  rows="4"
                  :placeholder="t('canvas.inpaint.promptPlaceholder')"
                />
              </div>
              <div class="ff-composer-foot">
                <button
                  type="button"
                  class="ff-composer-icon"
                  :title="t('canvas.inpaint.addReference')"
                  @click="pickReference"
                >
                  <NavIcon name="plus" />
                </button>
                <label class="ff-composer-pill">
                  <NavIcon name="sliders" />
                  <select v-model="model" :aria-label="t('canvas.inpaint.model')">
                    <option v-for="item in models" :key="item.id" :value="item.id">
                      {{ item.label }}
                    </option>
                  </select>
                  <NavIcon name="chevronDown" />
                </label>
                <label class="ff-composer-pill">
                  <NavIcon name="aspect" />
                  <select v-model="resolution" :aria-label="t('canvas.inpaint.resolution')">
                    <option v-for="item in INPAINT_RESOLUTIONS" :key="item" :value="item">
                      {{ item }}
                    </option>
                  </select>
                  <NavIcon name="chevronDown" />
                </label>
                <div class="ff-composer-actions">
                  <span class="ff-inpaint-cost" :title="t('canvas.imageConsole.creditHint')">
                    <i aria-hidden="true" />
                    + {{ creditCost }}
                  </span>
                  <button
                    type="button"
                    class="ff-inpaint-send"
                    :disabled="!canGenerate"
                    :title="t('canvas.generate')"
                    @click="onGenerate"
                  >
                    <NavIcon name="sendUp" />
                  </button>
                </div>
              </div>
              <input
                ref="referenceInputRef"
                class="ff-reference-input"
                type="file"
                accept="image/*"
                @change="onReferenceChange"
              />
            </section>
          </aside>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-inpaint-mask {
  position: fixed;
  inset: 0;
  z-index: 1260;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(3px);
}
.ff-inpaint-panel {
  width: min(760px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  border: 1px solid #e4e4e7;
  border-radius: 20px;
  background: #f8f8fa;
  color: #18181b;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.2);
}
.ff-inpaint-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 9px;
}
.ff-inpaint-head h2,
.ff-inpaint-head p {
  margin: 0;
}
.ff-inpaint-head h2 {
  font-size: 15px;
  font-weight: 650;
}
.ff-inpaint-head p {
  margin-top: 4px;
  color: #71717a;
  font-size: 12px;
}
.ff-inpaint-close {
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
.ff-inpaint-close:hover {
  background: #eaeaee;
}
.ff-inpaint-body {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(290px, 0.9fr);
  gap: 14px;
  padding: 4px 16px 16px;
}
.ff-inpaint-visual {
  min-width: 0;
  min-height: 360px;
  border-radius: 16px;
  background:
    linear-gradient(45deg, #e5e5e8 25%, transparent 25%),
    linear-gradient(-45deg, #e5e5e8 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e5e5e8 75%),
    linear-gradient(-45deg, transparent 75%, #e5e5e8 75%),
    #f1f1f3;
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.ff-inpaint-stage {
  position: relative;
  width: 100%;
  max-height: min(56vh, 430px);
  max-width: 100%;
  overflow: hidden;
  user-select: none;
  background: #d4d4d8;
}
.ff-inpaint-stage img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.ff-inpaint-stage canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
}
.ff-inpaint-stage canvas.is-brush {
  cursor: crosshair;
}
.ff-inpaint-stage canvas.is-eraser {
  cursor: cell;
}
.ff-inpaint-hint {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  padding: 7px 11px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.72);
  color: #fff;
  font-size: 12px;
  pointer-events: none;
  backdrop-filter: blur(6px);
}
.ff-inpaint-side {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ff-inpaint-tools,
.ff-inpaint-composer {
  border: 1px solid #e4e4e7;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
}
.ff-inpaint-tools {
  padding: 14px;
}
.ff-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  color: #27272a;
  font-size: 13px;
  font-weight: 600;
}
.ff-section-title button {
  border: 0;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  cursor: pointer;
}
.ff-section-title button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-tool-row {
  display: grid;
  grid-template-columns: 1fr 1fr 40px;
  gap: 6px;
}
.ff-tool-button,
.ff-tool-icon {
  height: 40px;
  border: 1px solid #e4e4e7;
  border-radius: 11px;
  background: #fafafa;
  color: #52525b;
  cursor: pointer;
}
.ff-tool-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 12px;
}
.ff-tool-icon {
  display: grid;
  place-items: center;
}
.ff-tool-button:hover,
.ff-tool-icon:hover:not(:disabled) {
  background: #f4f4f5;
}
.ff-tool-button.active {
  border-color: #7c3aed;
  background: #f3e8ff;
  color: #6d28d9;
  box-shadow: 0 0 0 1px rgba(124, 58, 237, 0.08);
}
.ff-tool-icon:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ff-brush-size {
  display: grid;
  grid-template-columns: auto 28px 1fr 30px;
  align-items: center;
  gap: 9px;
  margin-top: 14px;
  color: #71717a;
  font-size: 12px;
}
.ff-brush-size i {
  justify-self: center;
  border-radius: 50%;
  background: #7c3aed;
}
.ff-brush-size input {
  width: 100%;
  accent-color: #7c3aed;
}
.ff-brush-size output {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ff-inpaint-composer {
  margin-top: auto;
  padding: 13px 14px 12px;
}
.ff-prompt-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.ff-prompt-main textarea {
  flex: 1;
  width: 100%;
  min-height: 112px;
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: #27272a;
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
}
.ff-prompt-main textarea::placeholder {
  color: #a1a1aa;
}
.ff-inpaint-reference {
  position: relative;
  width: 54px;
  height: 54px;
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px solid #e4e4e7;
  border-radius: 10px;
  background: #f4f4f5;
}
.ff-inpaint-reference img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ff-inpaint-reference button {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 17px;
  height: 17px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(24, 24, 27, 0.72);
  color: #fff;
  cursor: pointer;
}
.ff-composer-foot {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 10px;
  flex-wrap: wrap;
}
.ff-composer-icon {
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-composer-icon:hover,
.ff-composer-pill:hover {
  background: #f4f4f5;
}
.ff-composer-pill {
  position: relative;
  height: 34px;
  max-width: 150px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border-radius: 999px;
}
.ff-composer-pill select {
  min-width: 0;
  max-width: 100px;
  padding-right: 12px;
  appearance: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: #27272a;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.ff-composer-pill :deep(.icon:last-child) {
  width: 11px;
  height: 11px;
  opacity: 0.55;
  pointer-events: none;
}
.ff-composer-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}
.ff-inpaint-cost {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #52525b;
  font-size: 12px;
  font-weight: 600;
}
.ff-inpaint-cost i {
  width: 9px;
  height: 9px;
  border-radius: 1.5px;
  background: linear-gradient(135deg, #a78bfa, #7c3aed);
  transform: rotate(45deg);
}
.ff-inpaint-send {
  width: 42px;
  height: 42px;
  border: 0;
  border-radius: 50%;
  background: #27272a;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-inpaint-send:hover:not(:disabled) {
  background: #18181b;
}
.ff-inpaint-send:disabled {
  opacity: 0.32;
  cursor: not-allowed;
}
.ff-reference-input {
  display: none;
}
.ff-inpaint-close :deep(.icon),
.ff-tool-button :deep(.icon),
.ff-tool-icon :deep(.icon),
.ff-composer-icon :deep(.icon),
.ff-composer-pill :deep(.icon),
.ff-inpaint-send :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-inpaint-close :deep(svg),
.ff-tool-button :deep(svg),
.ff-tool-icon :deep(svg),
.ff-composer-icon :deep(svg),
.ff-composer-pill :deep(svg),
.ff-inpaint-send :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
:root[data-theme='dark'] .ff-inpaint-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-inpaint-head p {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-inpaint-close {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-inpaint-close:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-inpaint-tools,
:root[data-theme='dark'] .ff-inpaint-composer {
  border-color: #3f4654;
  background: #1e2330;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.24);
}
:root[data-theme='dark'] .ff-section-title,
:root[data-theme='dark'] .ff-prompt-main textarea,
:root[data-theme='dark'] .ff-composer-pill select {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-tool-button,
:root[data-theme='dark'] .ff-tool-icon {
  border-color: #4b5568;
  background: #252b38;
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-tool-button:hover,
:root[data-theme='dark'] .ff-tool-icon:hover:not(:disabled),
:root[data-theme='dark'] .ff-composer-icon:hover,
:root[data-theme='dark'] .ff-composer-pill:hover {
  background: #343b4d;
}
:root[data-theme='dark'] .ff-tool-button.active {
  border-color: #a78bfa;
  background: rgba(124, 58, 237, 0.24);
  color: #c4b5fd;
}
:root[data-theme='dark'] .ff-composer-icon {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-inpaint-cost {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-inpaint-send {
  background: #f4f4f5;
  color: #18181b;
}
@media (max-width: 820px) {
  .ff-inpaint-body {
    grid-template-columns: 1fr;
  }
  .ff-inpaint-visual {
    min-height: 360px;
  }
}
@media (max-width: 520px) {
  .ff-inpaint-mask {
    padding: 8px;
  }
  .ff-inpaint-panel {
    width: calc(100vw - 16px);
    max-height: calc(100vh - 16px);
  }
  .ff-inpaint-body {
    padding: 4px 12px 14px;
  }
  .ff-inpaint-head {
    padding: 14px 12px 10px;
  }
  .ff-inpaint-visual {
    min-height: 280px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ff-inpaint-panel * {
    scroll-behavior: auto !important;
    transition: none !important;
  }
}
</style>

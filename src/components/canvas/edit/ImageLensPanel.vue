<script setup lang="ts">
/** 图片节点 · 镜头调节面板（UI + 参数采集） */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  DEFAULT_LENS_PARAMS,
  LENS_ANGLE_MAX,
  LENS_ANGLE_MIN,
  LENS_CREDIT_COST,
  LENS_SHOT_SIZES,
  normalizeLensAngle,
  projectLensPoint,
  type ImageLensParams,
  type ImageLensPayload,
  type LensShotSize,
} from '@/canvas/lens'

const props = defineProps<{
  open: boolean
  nodeId: string
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: ImageLensPayload]
}>()

const { t } = useI18n()
const params = reactive<ImageLensParams>({ ...DEFAULT_LENS_PARAMS })
const sphereRef = ref<HTMLElement | null>(null)
const draggingCamera = ref(false)
const lastPointer = ref<{ x: number; y: number } | null>(null)
const cameraPoint = computed(() => projectLensPoint(params.horizontal, params.vertical))

const cameraStyle = computed(() => {
  const point = cameraPoint.value
  return {
    left: `${50 + point.x * 45}%`,
    top: `${50 + point.y * 45}%`,
    transform: `translate(-50%, -50%) scale(${point.scale})`,
    zIndex: 5,
    opacity: point.behind ? 0.65 : 1,
  }
})

const frustumStyle = computed(() => {
  const x = cameraPoint.value.x * 45
  const y = cameraPoint.value.y * 45
  const length = Math.hypot(x, y)
  const angle = (Math.atan2(y, x) * 180) / Math.PI + 90
  return {
    left: '50%',
    top: '50%',
    height: `${Math.max(length * 0.92, 7)}%`,
    opacity: length < 1.5 ? 0 : cameraPoint.value.behind ? 0.2 : 0.48,
    transform: `translate(-50%, -100%) rotate(${angle}deg)`,
    transformOrigin: '50% 100%',
    zIndex: cameraPoint.value.behind ? 1 : 3,
  }
})

const targetStyle = computed(() => {
  const h = Math.sin((params.horizontal * Math.PI) / 180) * 18
  const v = Math.sin((params.vertical * Math.PI) / 180) * 18
  return {
    transform: `translate(-50%, -50%) perspective(160px) rotateY(${h}deg) rotateX(${-v}deg)`,
  }
})

const shotScale = computed(() => {
  const scales: Record<LensShotSize, number> = {
    closeup: 1.55,
    mediumClose: 1.28,
    medium: 1,
    full: 0.78,
    long: 0.58,
  }
  return scales[params.shotSize]
})

watch(
  () => props.open,
  (open) => {
    if (open) Object.assign(params, { ...DEFAULT_LENS_PARAMS, prompt: '' })
  },
)

function displayAngle(value: number) {
  const rounded = Math.round(value)
  return Object.is(rounded, -0) ? 0 : rounded
}

function setAngle(axis: 'horizontal' | 'vertical', value: number) {
  params[axis] = normalizeLensAngle(value)
}

function angleTrackStyle(value: number) {
  const percent = ((value - LENS_ANGLE_MIN) / (LENS_ANGLE_MAX - LENS_ANGLE_MIN)) * 100
  const start = Math.min(50, percent)
  return {
    left: `${start}%`,
    width: `${Math.abs(percent - 50)}%`,
  }
}

function resetParams() {
  Object.assign(params, { ...DEFAULT_LENS_PARAMS, prompt: '' })
}

function onCameraPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const target = ev.target as Element
  if (!target.closest('.ff-camera-marker')) return
  const sphere = sphereRef.value
  if (!sphere) return
  draggingCamera.value = true
  lastPointer.value = { x: ev.clientX, y: ev.clientY }
  sphere.setPointerCapture(ev.pointerId)
  ev.preventDefault()
}

function onCameraPointerMove(ev: PointerEvent) {
  if (!draggingCamera.value || !lastPointer.value) return
  const sphere = sphereRef.value
  if (!sphere) return
  const radius = Math.min(sphere.clientWidth, sphere.clientHeight) / 2
  if (radius <= 0) return
  const dx = (ev.clientX - lastPointer.value.x) / radius
  const dy = (ev.clientY - lastPointer.value.y) / radius
  lastPointer.value = { x: ev.clientX, y: ev.clientY }
  const degreesPerRadius = 150
  setAngle('horizontal', params.horizontal + dx * degreesPerRadius)
  setAngle('vertical', params.vertical - dy * degreesPerRadius)
}

function onCameraPointerUp(ev: PointerEvent) {
  if (!draggingCamera.value) return
  draggingCamera.value = false
  lastPointer.value = null
  if (sphereRef.value?.hasPointerCapture(ev.pointerId)) {
    sphereRef.value.releasePointerCapture(ev.pointerId)
  }
}

function onGenerate() {
  const payload: ImageLensPayload = {
    nodeId: props.nodeId,
    sourceImageUrl: props.imageUrl,
    lens: {
      horizontal: displayAngle(params.horizontal),
      vertical: displayAngle(params.vertical),
      shotSize: params.shotSize,
      promptEnabled: params.promptEnabled,
      prompt: params.promptEnabled ? params.prompt.trim() : '',
    },
  }
  emit('generate', payload)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-lens-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click.self="emit('close')"
    >
      <section
        class="ff-lens-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.lens.title')"
        @click.stop
      >
        <header class="ff-lens-head">
          <h2>{{ t('canvas.lens.title') }}</h2>
          <button
            type="button"
            class="ff-lens-close"
            :title="t('common.close')"
            @click="emit('close')"
          >
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-lens-body">
          <div class="ff-lens-visual-col">
            <div
              ref="sphereRef"
              class="ff-lens-sphere"
              :class="{
                'is-camera-behind': cameraPoint.behind,
                'is-dragging-camera': draggingCamera,
              }"
              @pointerdown="onCameraPointerDown"
              @pointermove="onCameraPointerMove"
              @pointerup="onCameraPointerUp"
              @pointercancel="onCameraPointerUp"
            >
              <svg class="ff-lens-grid" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="42" />
                <ellipse cx="50" cy="50" rx="42" ry="15" />
                <ellipse cx="50" cy="50" rx="15" ry="42" />
                <path d="M8 50h84M50 8v84" />
              </svg>

              <div
                v-if="cameraPoint.behind"
                class="ff-camera-frustum is-behind"
                :style="frustumStyle"
                aria-hidden="true"
              />
              <div
                v-if="cameraPoint.behind"
                class="ff-camera-marker is-behind"
                :style="cameraStyle"
                aria-hidden="true"
              >
                <i class="ff-camera-body" />
                <i class="ff-camera-lens" />
              </div>

              <div class="ff-lens-subject">
                <img
                  v-if="imageUrl"
                  :src="imageUrl"
                  alt=""
                  :style="{ transform: `scale(${shotScale})` }"
                />
                <span v-else />
                <i class="ff-lens-target" :style="targetStyle" />
              </div>

              <div
                v-if="!cameraPoint.behind"
                class="ff-camera-frustum"
                :style="frustumStyle"
                aria-hidden="true"
              />
              <div
                v-if="!cameraPoint.behind"
                class="ff-camera-marker"
                :style="cameraStyle"
                aria-hidden="true"
              >
                <i class="ff-camera-body" />
                <i class="ff-camera-lens" />
              </div>
            </div>

            <div class="ff-lens-readout">
              <span>{{ t('canvas.lens.horizontal') }}: {{ displayAngle(params.horizontal) }}°</span>
              <span>{{ t('canvas.lens.vertical') }}: {{ displayAngle(params.vertical) }}°</span>
            </div>
          </div>

          <div class="ff-lens-controls">
            <label class="ff-lens-control">
              <span>{{ t('canvas.lens.horizontal') }}</span>
              <div class="ff-range-row">
                <div class="ff-range-wrap">
                  <i class="ff-range-active" :style="angleTrackStyle(params.horizontal)" />
                  <input
                    :value="params.horizontal"
                    type="range"
                    :min="LENS_ANGLE_MIN"
                    :max="LENS_ANGLE_MAX"
                    step="1"
                    :aria-label="t('canvas.lens.horizontal')"
                    @input="setAngle('horizontal', Number(($event.target as HTMLInputElement).value))"
                  />
                </div>
                <strong>{{ displayAngle(params.horizontal) }}°</strong>
              </div>
            </label>

            <label class="ff-lens-control">
              <span>{{ t('canvas.lens.vertical') }}</span>
              <div class="ff-range-row">
                <div class="ff-range-wrap">
                  <i class="ff-range-active" :style="angleTrackStyle(params.vertical)" />
                  <input
                    :value="params.vertical"
                    type="range"
                    :min="LENS_ANGLE_MIN"
                    :max="LENS_ANGLE_MAX"
                    step="1"
                    :aria-label="t('canvas.lens.vertical')"
                    @input="setAngle('vertical', Number(($event.target as HTMLInputElement).value))"
                  />
                </div>
                <strong>{{ displayAngle(params.vertical) }}°</strong>
              </div>
            </label>

            <div class="ff-lens-control">
              <span>{{ t('canvas.lens.shotSize') }}</span>
              <div class="ff-shot-row">
                <div class="ff-shot-segments" role="group" :aria-label="t('canvas.lens.shotSize')">
                  <button
                    v-for="shot in LENS_SHOT_SIZES"
                    :key="shot"
                    type="button"
                    :class="{ active: params.shotSize === shot }"
                    :title="t(`canvas.lens.shotSizes.${shot}`)"
                    @click="params.shotSize = shot"
                  />
                </div>
                <strong>{{ t(`canvas.lens.shotSizes.${params.shotSize}`) }}</strong>
              </div>
            </div>

            <div class="ff-lens-prompt">
              <div>
                <span>{{ t('canvas.lens.prompt') }}</span>
                <button
                  type="button"
                  class="ff-lens-switch"
                  :class="{ on: params.promptEnabled }"
                  :aria-pressed="params.promptEnabled"
                  :aria-label="t('canvas.lens.prompt')"
                  @click="params.promptEnabled = !params.promptEnabled"
                >
                  <i />
                </button>
              </div>
              <textarea
                v-model="params.prompt"
                rows="3"
                :disabled="!params.promptEnabled"
                :placeholder="t('canvas.lens.promptPlaceholder')"
              />
            </div>
          </div>
        </div>

        <footer class="ff-lens-foot">
          <button type="button" class="ff-lens-reset" @click="resetParams">
            <NavIcon name="rotate" />
            {{ t('canvas.lens.reset') }}
          </button>
          <div class="ff-lens-actions">
            <span class="ff-action-credit" :title="t('canvas.imageConsole.creditHint')">
              <i class="ff-action-credit-gem" aria-hidden="true" />
              {{ LENS_CREDIT_COST }}
            </span>
            <button
              type="button"
              class="ff-action-send"
              :disabled="!imageUrl"
              :title="t('canvas.generate')"
              @click="onGenerate"
            >
              <NavIcon name="sendUp" />
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-lens-mask {
  position: fixed;
  inset: 0;
  z-index: 1250;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.ff-lens-panel {
  width: min(760px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  border: 1px solid #e8e8ec;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.18);
}
:root[data-theme='dark'] .ff-lens-panel {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-lens-head,
.ff-lens-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ff-lens-head {
  padding: 17px 20px 8px;
}
.ff-lens-head h2 {
  margin: 0;
  font-size: 16px;
  color: #18181b;
}
:root[data-theme='dark'] .ff-lens-head h2 {
  color: #f4f4f5;
}
.ff-lens-close,
.ff-lens-reset {
  border: none;
  background: transparent;
  color: #52525b;
  cursor: pointer;
}
.ff-lens-close {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: grid;
  place-items: center;
}
.ff-lens-close:hover,
.ff-lens-reset:hover {
  background: #f4f4f5;
}
.ff-lens-close :deep(.icon),
.ff-lens-reset :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-lens-close :deep(svg),
.ff-lens-reset :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
}
.ff-lens-body {
  display: grid;
  grid-template-columns: minmax(270px, 1fr) minmax(280px, 1.05fr);
  gap: 28px;
  padding: 10px 24px 14px;
}
.ff-lens-visual-col {
  min-width: 0;
}
.ff-lens-sphere {
  position: relative;
  width: min(320px, 100%);
  margin: auto;
  aspect-ratio: 1;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  border: 1px solid #e4e4e7;
  border-radius: 50%;
  background:
    radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.95), transparent 30%),
    radial-gradient(circle, #f7f7f9, #e5e5eb 62%, #cbccd5);
  box-shadow: inset 0 -16px 36px rgba(15, 23, 42, 0.09);
}
:root[data-theme='dark'] .ff-lens-sphere {
  border-color: #4b5568;
  background: radial-gradient(circle, #3f4654, #252b38 62%, #131823);
}
.ff-lens-grid {
  position: absolute;
  inset: 5%;
  width: 90%;
  height: 90%;
  z-index: 0;
  pointer-events: none;
}
.ff-lens-grid * {
  fill: none;
  stroke: rgba(113, 113, 122, 0.25);
  stroke-width: 0.65;
  stroke-dasharray: 1.3 1.7;
}
.ff-lens-grid circle {
  stroke-dasharray: none;
}
.ff-lens-subject {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  width: 25%;
  height: 31%;
  overflow: hidden;
  transform: translate(-50%, -50%);
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  border-radius: 7px;
  background: #e4e4e7;
  box-shadow: 0 5px 16px rgba(15, 23, 42, 0.14);
}
.ff-lens-subject img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s ease;
}
.ff-lens-target {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 72%;
  aspect-ratio: 1;
  border: 1px solid rgba(255, 255, 255, 0.86);
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 0 10px rgba(196, 181, 253, 0.24);
  pointer-events: none;
}
.ff-camera-frustum {
  position: absolute;
  width: 26%;
  clip-path: polygon(44% 0%, 56% 0%, 100% 100%, 0% 100%);
  background: linear-gradient(
    to top,
    rgba(196, 181, 253, 0.08),
    rgba(196, 181, 253, 0.38)
  );
  pointer-events: none;
}
.ff-camera-frustum.is-behind {
  filter: saturate(0.75);
}
.ff-camera-marker {
  position: absolute;
  width: 35px;
  height: 28px;
  transform-origin: center;
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
  filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.22));
}
.ff-lens-sphere.is-dragging-camera .ff-camera-marker {
  cursor: grabbing;
}
.ff-camera-marker i {
  pointer-events: none;
}
.ff-camera-marker.is-behind {
  filter: grayscale(0.25) drop-shadow(0 2px 3px rgba(15, 23, 42, 0.18));
}
.ff-camera-body {
  position: absolute;
  left: 4px;
  top: 7px;
  width: 24px;
  height: 17px;
  border-radius: 5px;
  background: linear-gradient(145deg, #71717a, #27272a);
  transform: rotate(-8deg);
}
.ff-camera-body::before {
  content: '';
  position: absolute;
  left: 4px;
  top: -5px;
  width: 11px;
  height: 6px;
  border-radius: 3px 3px 0 0;
  background: #52525b;
}
.ff-camera-lens {
  position: absolute;
  right: 0;
  top: 9px;
  width: 12px;
  height: 13px;
  border-radius: 3px 7px 7px 3px;
  background: linear-gradient(90deg, #3f3f46, #18181b);
}
.ff-lens-readout {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 8px 4px 0;
  font-size: 12px;
  color: #71717a;
  font-variant-numeric: tabular-nums;
}
.ff-lens-controls {
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding-top: 8px;
}
.ff-lens-control > span,
.ff-lens-prompt span {
  display: block;
  margin-bottom: 9px;
  font-size: 13px;
  font-weight: 500;
  color: #52525b;
}
.ff-range-row,
.ff-shot-row {
  display: flex;
  align-items: center;
  gap: 14px;
}
.ff-range-row strong,
.ff-shot-row strong {
  min-width: 58px;
  text-align: right;
  color: #3f3f46;
  font-size: 13px;
  font-weight: 500;
}
.ff-range-wrap {
  position: relative;
  flex: 1;
  height: 24px;
}
.ff-range-wrap::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 9px;
  height: 7px;
  border-radius: 999px;
  background: #f1f1f3;
}
.ff-range-active {
  position: absolute;
  top: 9px;
  height: 7px;
  border-radius: 999px;
  background: var(--ff-action-bg);
}
.ff-range-wrap input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 24px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}
.ff-range-wrap input::-webkit-slider-thumb {
  width: 18px;
  height: 18px;
  appearance: none;
  border: 2px solid #fff;
  border-radius: 50%;
  background: var(--nav-active-solid, #8b5cf6);
  box-shadow: 0 2px 8px var(--ff-action-shadow);
}
.ff-range-wrap input::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: var(--nav-active-solid, #8b5cf6);
  box-shadow: 0 2px 8px var(--ff-action-shadow);
}
.ff-shot-segments {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
}
.ff-shot-segments button {
  height: 14px;
  border: none;
  border-radius: 999px;
  background: #f0f0f2;
  cursor: pointer;
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.ff-shot-segments button.active {
  background: var(--ff-action-bg);
  box-shadow: 0 2px 8px var(--ff-action-shadow);
}
.ff-lens-prompt > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ff-lens-switch {
  position: relative;
  width: 40px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: #d4d4d8;
  cursor: pointer;
}
.ff-lens-switch.on {
  background: var(--ff-action-bg);
  box-shadow: 0 2px 8px var(--ff-action-shadow);
}
.ff-lens-switch i {
  position: absolute;
  left: 2px;
  top: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}
.ff-lens-switch.on i {
  transform: translateX(18px);
}
.ff-lens-prompt textarea {
  width: 100%;
  min-height: 84px;
  box-sizing: border-box;
  resize: vertical;
  border: 1px solid #e4e4e7;
  border-radius: 12px;
  background: #fafafa;
  padding: 11px 13px;
  color: #18181b;
  font: inherit;
}
.ff-lens-prompt textarea:disabled {
  opacity: 0.45;
}
.ff-lens-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 22px 17px;
}
.ff-lens-reset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: 9px;
}
.ff-lens-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
:root[data-theme='dark'] .ff-lens-close,
:root[data-theme='dark'] .ff-lens-reset,
:root[data-theme='dark'] .ff-lens-control > span,
:root[data-theme='dark'] .ff-lens-prompt span,
:root[data-theme='dark'] .ff-range-row strong,
:root[data-theme='dark'] .ff-shot-row strong {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-range-wrap::before,
:root[data-theme='dark'] .ff-shot-segments button {
  background: #343b4d;
}
:root[data-theme='dark'] .ff-shot-segments button.active {
  background: var(--ff-action-bg);
  color: #fff;
  box-shadow: 0 2px 8px var(--ff-action-shadow);
}
:root[data-theme='dark'] .ff-lens-prompt textarea {
  border-color: #4b5568;
  background: #2a3140;
  color: #f4f4f5;
}
@media (max-width: 680px) {
  .ff-lens-body {
    grid-template-columns: 1fr;
  }
}
</style>

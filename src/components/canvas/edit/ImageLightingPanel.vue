<script setup lang="ts">
/**
 * 图片节点 · 打光效果面板
 * UI + 参数采集；生成时向外抛出 payload（现阶段由父级 console.log）。
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  DEFAULT_LIGHTING_PARAMS,
  LIGHTING_ANCHORS,
  LIGHTING_AZIMUTH_PRESETS,
  LIGHTING_CREDIT_COST,
  LIGHTING_TEMPERATURE_MAX,
  LIGHTING_TEMPERATURE_MIN,
  anglesToDirection,
  anglesToSpherePoint,
  clampVertical,
  directionToAngles,
  matchLightingAzimuth,
  nearestLightingAnchor,
  normalizeHorizontal,
  orbitLightingDirection,
  type ImageLightingParams,
  type ImageLightingPayload,
  type LightingAzimuth,
  type LightingDirection,
} from '@/canvas/lighting'

const props = defineProps<{
  open: boolean
  nodeId: string
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: ImageLightingPayload]
}>()

const { t } = useI18n()

const params = reactive<ImageLightingParams>({ ...DEFAULT_LIGHTING_PARAMS })
const sphereRef = ref<HTMLElement | null>(null)
const dragging = ref(false)
const snapping = ref(false)
const lastPointer = ref<{ x: number; y: number } | null>(null)
const dragDirection = ref<LightingDirection | null>(null)
let snapTimer: ReturnType<typeof setTimeout> | null = null
let moveFrame: number | null = null
let pendingDx = 0
let pendingDy = 0

const AZIMUTH_IDS: LightingAzimuth[] = ['left', 'top', 'right', 'front', 'bottom', 'back']
const SPHERE_DRAW_SCALE = 47
const ANCHOR_POINT_BY_ID = new Map(
  LIGHTING_ANCHORS.map((anchor) => [
    anchor.id,
    anglesToSpherePoint(anchor.horizontal, anchor.vertical),
  ]),
)
const ANCHOR_DIRECTION_BY_ID = new Map(
  LIGHTING_ANCHORS.map((anchor) => [
    anchor.id,
    anglesToDirection(anchor.horizontal, anchor.vertical),
  ]),
)

function gridPath(points: Array<{ horizontal: number; vertical: number }>) {
  return points
    .map(({ horizontal, vertical }, index) => {
      const point = anglesToSpherePoint(horizontal, vertical)
      const x = 50 + point.x * SPHERE_DRAW_SCALE
      const y = 50 + point.y * SPHERE_DRAW_SCALE
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')
}

function angleSteps(start: number, end: number, step = 5) {
  const values: number[] = []
  for (let value = start; value <= end; value += step) values.push(value)
  return values
}

const sphereGridPaths = [
  ...[45, 0, -45].flatMap((vertical) => [
    {
      side: 'front',
      axis: 'latitude',
      d: gridPath(angleSteps(-90, 90).map((horizontal) => ({ horizontal, vertical }))),
    },
    {
      side: 'back',
      axis: 'latitude',
      d: gridPath(angleSteps(90, 270).map((horizontal) => ({ horizontal, vertical }))),
    },
  ]),
  ...[0, 45, 90, 135].flatMap((horizontal) => [
    {
      side: Math.cos((horizontal * Math.PI) / 180) >= 0 ? 'front' : 'back',
      axis: 'meridian',
      d: gridPath(angleSteps(-90, 90).map((vertical) => ({ horizontal, vertical }))),
    },
    {
      side: Math.cos(((horizontal + 180) * Math.PI) / 180) >= 0 ? 'front' : 'back',
      axis: 'meridian',
      d: gridPath(
        angleSteps(-90, 90).map((vertical) => ({
          horizontal: horizontal + 180,
          vertical,
        })),
      ),
    },
  ]),
]

const lightPoint = computed(() => anglesToSpherePoint(params.horizontal, params.vertical))
const nearestAnchorId = computed(
  () =>
    nearestLightingAnchor(
      dragDirection.value ?? anglesToDirection(params.horizontal, params.vertical),
    ).id,
)
const nearbyAnchorIds = computed(() => {
  const current =
    dragDirection.value ?? anglesToDirection(params.horizontal, params.vertical)
  return new Set(
    LIGHTING_ANCHORS.map((anchor) => {
      const direction = ANCHOR_DIRECTION_BY_ID.get(anchor.id)!
      return {
        id: anchor.id,
        similarity:
          current.x * direction.x + current.y * direction.y + current.z * direction.z,
      }
    })
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5)
      .map((anchor) => anchor.id),
  )
})
const anchorPoints = computed(() =>
  LIGHTING_ANCHORS.map((anchor) => ({
    ...anchor,
    point: ANCHOR_POINT_BY_ID.get(anchor.id)!,
    visible: dragging.value && nearbyAnchorIds.value.has(anchor.id),
    active: dragging.value
      ? anchor.id === nearestAnchorId.value
      : anchor.horizontal === params.horizontal && anchor.vertical === params.vertical,
  })),
)

function displayAngle(value: number) {
  const rounded = Math.round(value)
  return Object.is(rounded, -0) ? 0 : rounded
}

const lightDotStyle = computed(() => {
  const p = lightPoint.value
  const softnessScale = params.softness === 'soft' ? 1.18 : 0.92
  const px = (10 + p.size * 8) * softnessScale
  return {
    left: `${50 + p.x * SPHERE_DRAW_SCALE}%`,
    top: `${50 + p.y * SPHERE_DRAW_SCALE}%`,
    width: `${px}px`,
    height: `${px}px`,
    zIndex: p.behind ? 1 : 4,
    opacity: p.behind ? 0.85 : 1,
  }
})

function anchorPointStyle(point: ReturnType<typeof anglesToSpherePoint>) {
  return {
    left: `${50 + point.x * SPHERE_DRAW_SCALE}%`,
    top: `${50 + point.y * SPHERE_DRAW_SCALE}%`,
    zIndex: point.behind ? 3 : 4,
    opacity: point.behind ? 0.3 + point.size * 0.25 : 0.68 + point.size * 0.32,
    '--ff-anchor-size': `${4.5 + point.size * 4.5}px`,
  }
}

const sphereStyle = computed(() => {
  const warmth = Math.max(
    0,
    Math.min(
      1,
      (params.colorTemperature - LIGHTING_TEMPERATURE_MIN) /
        (LIGHTING_TEMPERATURE_MAX - LIGHTING_TEMPERATURE_MIN),
    ),
  )
  const warm = [255, 166, 92]
  const cool = [164, 204, 255]
  const neutral = [245, 247, 255]
  const mix = warmth < 0.58 ? warmth / 0.58 : (warmth - 0.58) / 0.42
  const from = warmth < 0.58 ? warm : neutral
  const to = warmth < 0.58 ? neutral : cool
  const rgb = from.map((value, index) => Math.round(value + (to[index] - value) * mix))
  const lightAlpha = 0.22 + params.brightness * 0.0062
  return {
    '--ff-light-rgb': rgb.join(', '),
    '--ff-light-alpha': String(lightAlpha),
    '--ff-light-mid-alpha': String(lightAlpha * 0.62),
    '--ff-light-shadow-alpha': String(lightAlpha * 0.25),
  }
})

/** 光锥：球心 → 光源方向（对齐小云雀蓝色光柱） */
const lightBeamStyle = computed(() => {
  const lx = lightPoint.value.x * SPHERE_DRAW_SCALE
  const ly = lightPoint.value.y * SPHERE_DRAW_SCALE
  const len = Math.hypot(lx, ly)
  const angle = (Math.atan2(ly, lx) * 180) / Math.PI + 90
  const behind = lightPoint.value.behind
  return {
    left: '50%',
    top: '50%',
    height: `${Math.max(len * 0.9, behind && len < 2 ? 10 : 4)}%`,
    opacity: len < 1.2 && !behind ? 0 : behind ? 0.55 : 0.92,
    zIndex: behind ? 1 : 3,
    transform: `translate(-50%, -100%) rotate(${angle}deg)`,
    transformOrigin: '50% 100%',
  }
})

watch(
  () => props.open,
  (open) => {
    if (open) {
      Object.assign(params, { ...DEFAULT_LIGHTING_PARAMS, prompt: '' })
      snapping.value = false
    }
  },
)

function setAngles(horizontal: number, vertical: number) {
  const h = normalizeHorizontal(horizontal)
  const v = clampVertical(vertical)
  params.horizontal = h
  params.vertical = v
  params.azimuth = matchLightingAzimuth(h, v)
}

function applyAzimuth(id: LightingAzimuth) {
  const preset = LIGHTING_AZIMUTH_PRESETS[id]
  params.azimuth = id
  params.horizontal = preset.horizontal
  params.vertical = preset.vertical
}

function setBrightness(value: number) {
  params.brightness = value
}

function setColorTemperature(value: number) {
  params.colorTemperature = value
  params.colorTemp = value < 4300 ? 'warm' : value > 5900 ? 'cool' : 'neutral'
}

function resetParams() {
  Object.assign(params, { ...DEFAULT_LIGHTING_PARAMS, prompt: '' })
}

function sphereRadius() {
  const el = sphereRef.value
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  return Math.min(rect.width, rect.height) / 2
}

function onSpherePointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const el = sphereRef.value
  if (!el) return
  if (snapTimer) clearTimeout(snapTimer)
  snapping.value = false
  dragging.value = true
  pendingDx = 0
  pendingDy = 0
  lastPointer.value = { x: ev.clientX, y: ev.clientY }
  dragDirection.value = anglesToDirection(params.horizontal, params.vertical)
  el.setPointerCapture(ev.pointerId)
}

function flushSphereMove() {
  moveFrame = null
  if (pendingDx === 0 && pendingDy === 0) return
  const nextDir = orbitLightingDirection(
    dragDirection.value ?? anglesToDirection(params.horizontal, params.vertical),
    pendingDx,
    pendingDy,
  )
  pendingDx = 0
  pendingDy = 0
  dragDirection.value = nextDir
  const next = directionToAngles(nextDir)
  setAngles(next.horizontal, next.vertical)
}

function onSpherePointerMove(ev: PointerEvent) {
  if (!dragging.value || !lastPointer.value) return
  const radius = sphereRadius()
  if (radius <= 0) return
  const dx = (ev.clientX - lastPointer.value.x) / radius
  const dy = (ev.clientY - lastPointer.value.y) / radius
  lastPointer.value = { x: ev.clientX, y: ev.clientY }
  if (dx === 0 && dy === 0) return
  pendingDx += dx
  pendingDy += dy
  if (moveFrame === null) moveFrame = requestAnimationFrame(flushSphereMove)
}

function onSpherePointerUp(ev: PointerEvent) {
  if (!dragging.value) return
  if (moveFrame !== null) {
    cancelAnimationFrame(moveFrame)
    flushSphereMove()
  }
  const releasedDirection =
    dragDirection.value ?? anglesToDirection(params.horizontal, params.vertical)
  const anchor = nearestLightingAnchor(releasedDirection)
  dragging.value = false
  lastPointer.value = null
  dragDirection.value = null
  snapping.value = true
  setAngles(anchor.horizontal, anchor.vertical)
  snapTimer = setTimeout(() => {
    snapping.value = false
    snapTimer = null
  }, 180)
  sphereRef.value?.releasePointerCapture(ev.pointerId)
}

onBeforeUnmount(() => {
  if (moveFrame !== null) cancelAnimationFrame(moveFrame)
  if (snapTimer) clearTimeout(snapTimer)
})

function onGenerate() {
  const horizontal = displayAngle(params.horizontal)
  const vertical = displayAngle(params.vertical)
  const payload: ImageLightingPayload = {
    nodeId: props.nodeId,
    sourceImageUrl: props.imageUrl,
    lighting: {
      horizontal,
      vertical,
      azimuth: matchLightingAzimuth(horizontal, vertical),
      brightness: params.brightness,
      softness: params.softness,
      colorTemp: params.colorTemp,
      colorTemperature: params.colorTemperature,
      promptEnabled: params.promptEnabled,
      prompt: params.promptEnabled ? params.prompt.trim() : '',
    },
  }
  emit('generate', payload)
}

function onMaskClick(ev: MouseEvent) {
  if (ev.target === ev.currentTarget) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-lighting-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click="onMaskClick"
    >
      <div
        class="ff-lighting-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.lighting.title')"
        @click.stop
      >
        <header class="ff-lighting-head">
          <h2>{{ t('canvas.lighting.title') }}</h2>
          <button
            type="button"
            class="ff-lighting-close"
            :title="t('common.close')"
            @click="emit('close')"
          >
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-lighting-body">
          <div class="ff-lighting-sphere-col">
            <div
              ref="sphereRef"
              class="ff-sphere"
              :class="{
                'is-dragging': dragging,
                'is-snapping': snapping,
                'is-light-behind': lightPoint.behind,
              }"
              :style="sphereStyle"
              @pointerdown="onSpherePointerDown"
              @pointermove="onSpherePointerMove"
              @pointerup="onSpherePointerUp"
              @pointercancel="onSpherePointerUp"
            >
              <svg class="ff-sphere-depth" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="46" />
                <path
                  v-for="(gridPathItem, index) in sphereGridPaths"
                  v-show="dragging"
                  :key="`${gridPathItem.side}-${gridPathItem.axis}-${index}`"
                  :class="[`is-${gridPathItem.side}`, `is-${gridPathItem.axis}`]"
                  :d="gridPathItem.d"
                />
              </svg>
              <div
                v-for="anchor in anchorPoints"
                v-show="anchor.visible"
                :key="anchor.id"
                class="ff-light-anchor"
                :class="{ active: anchor.active, behind: anchor.point.behind }"
                :style="anchorPointStyle(anchor.point)"
                aria-hidden="true"
              />
              <div
                v-if="lightPoint.behind"
                class="ff-sphere-beam is-behind-beam"
                :style="lightBeamStyle"
                aria-hidden="true"
              />
              <div
                v-if="lightPoint.behind"
                class="ff-sphere-light is-behind"
                :style="lightDotStyle"
              />
              <div class="ff-sphere-subject">
                <img v-if="imageUrl" :src="imageUrl" alt="" />
                <span v-else class="ff-sphere-empty" />
              </div>
              <div
                v-if="!lightPoint.behind"
                class="ff-sphere-beam"
                :style="lightBeamStyle"
                aria-hidden="true"
              />
              <div
                v-if="!lightPoint.behind"
                class="ff-sphere-light"
                :style="lightDotStyle"
              />
            </div>
            <div class="ff-sphere-meta">
              <span>{{ t('canvas.lighting.mainLight') }}</span>
              <span>{{ displayAngle(params.horizontal) }}° / {{ displayAngle(params.vertical) }}°</span>
            </div>
          </div>

          <div class="ff-lighting-controls">
            <section class="ff-control-section">
              <h3>{{ t('canvas.lighting.global') }}</h3>
              <label class="ff-slider-row">
                <span>{{ t('canvas.lighting.brightness') }}</span>
                <input
                  :value="params.brightness"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  @input="setBrightness(Number(($event.target as HTMLInputElement).value))"
                />
                <output>{{ params.brightness }}%</output>
              </label>
              <label class="ff-slider-row ff-temperature-row">
                <span>{{ t('canvas.lighting.colorTemp') }}</span>
                <input
                  :value="params.colorTemperature"
                  type="range"
                  :min="LIGHTING_TEMPERATURE_MIN"
                  :max="LIGHTING_TEMPERATURE_MAX"
                  step="100"
                  @input="setColorTemperature(Number(($event.target as HTMLInputElement).value))"
                />
                <output>{{ params.colorTemperature }} K</output>
              </label>
            </section>

            <section class="ff-control-section">
              <h3>{{ t('canvas.lighting.mainLight') }}</h3>
              <div class="ff-azimuth">
                <button
                  v-for="id in AZIMUTH_IDS"
                  :key="id"
                  type="button"
                  class="ff-chip"
                  :class="{ active: params.azimuth === id }"
                  @click="applyAzimuth(id)"
                >
                  {{ t(`canvas.lighting.azimuthOpts.${id}`) }}
                </button>
              </div>
            </section>

          </div>
        </div>

        <footer class="ff-lighting-foot">
          <button type="button" class="ff-reset" @click="resetParams">
            <NavIcon name="rotate" />
            <span>{{ t('canvas.lighting.reset') }}</span>
          </button>
          <div class="ff-foot-right">
            <span class="ff-cost" :title="t('canvas.imageConsole.creditHint')">
              + {{ LIGHTING_CREDIT_COST }}
            </span>
            <button
              type="button"
              class="ff-send"
              :title="t('canvas.generate')"
              :disabled="!imageUrl"
              @click="onGenerate"
            >
              <NavIcon name="sendUp" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-lighting-mask {
  position: fixed;
  inset: 0;
  z-index: 1250;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.ff-lighting-panel {
  width: min(720px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  border-radius: 20px;
  border: 1px solid #e8e8ec;
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.18);
  display: flex;
  flex-direction: column;
}
:root[data-theme='dark'] .ff-lighting-panel {
  border-color: #4b5568;
  background: #1e2330;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}
.ff-lighting-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 8px;
}
.ff-lighting-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #18181b;
}
:root[data-theme='dark'] .ff-lighting-head h2 {
  color: #f4f4f5;
}
.ff-lighting-close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-lighting-close:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-lighting-close {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-lighting-close:hover {
  background: #2a3140;
}
.ff-lighting-close :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-lighting-close :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-lighting-body {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) minmax(260px, 1.1fr);
  gap: 20px;
  padding: 8px 20px 12px;
}
@media (max-width: 640px) {
  .ff-lighting-body {
    grid-template-columns: 1fr;
  }
}
.ff-lighting-sphere-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.ff-sphere {
  --ff-light-deep: 96, 165, 250;
  --ff-light-bright: 191, 219, 254;
  --ff-light-dot-core: #93c5fd;
  --ff-light-dot-body: #312e81;
  position: relative;
  width: min(280px, 100%);
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.9) 0%, transparent 28%),
    radial-gradient(circle at 50% 50%, #f4f4f8 0%, #e4e4ec 52%, #c9c9d4 100%);
  border: 1px solid #e4e4e7;
  cursor: grab;
  touch-action: none;
  user-select: none;
  overflow: hidden;
  box-shadow:
    inset 0 10px 28px rgba(255, 255, 255, 0.55),
    inset 0 -14px 32px rgba(24, 24, 27, 0.1),
    0 8px 24px rgba(15, 23, 42, 0.06);
  perspective: 480px;
}
.ff-sphere.is-warm-light {
  --ff-light-deep: 251, 146, 60;
  --ff-light-bright: 254, 215, 170;
  --ff-light-dot-core: #fed7aa;
  --ff-light-dot-body: #9a3412;
}
.ff-sphere.is-neutral-light {
  --ff-light-deep: 113, 113, 122;
  --ff-light-bright: 228, 228, 231;
  --ff-light-dot-core: #fafafa;
  --ff-light-dot-body: #3f3f46;
}
.ff-sphere.is-cool-light {
  --ff-light-deep: 96, 165, 250;
  --ff-light-bright: 191, 219, 254;
  --ff-light-dot-core: #93c5fd;
  --ff-light-dot-body: #312e81;
}
.ff-sphere.is-dragging {
  cursor: grabbing;
}
.ff-sphere.is-light-behind {
  box-shadow:
    inset 0 10px 28px rgba(255, 255, 255, 0.4),
    inset 0 -14px 36px rgba(37, 99, 235, 0.08),
    0 8px 24px rgba(15, 23, 42, 0.06);
}
:root[data-theme='dark'] .ff-sphere {
  background:
    radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.08) 0%, transparent 28%),
    radial-gradient(circle at 50% 50%, #3f4654 0%, #2a3140 52%, #151a24 100%);
  border-color: #4b5568;
}
.ff-sphere-3d {
  position: absolute;
  inset: 6%;
  width: 88%;
  height: 88%;
  pointer-events: none;
  z-index: 0;
  overflow: visible;
}
.ff-sphere-equator,
.ff-sphere-meridian,
.ff-sphere-rim {
  fill: none;
  stroke: rgba(113, 113, 122, 0.35);
  stroke-width: 0.7;
}
.ff-sphere-equator {
  stroke-dasharray: 1.2 1.6;
}
.ff-sphere-meridian {
  stroke-dasharray: 1.2 1.6;
}
.ff-sphere-rim {
  stroke: rgba(113, 113, 122, 0.28);
  stroke-dasharray: none;
}
:root[data-theme='dark'] .ff-sphere-equator,
:root[data-theme='dark'] .ff-sphere-meridian,
:root[data-theme='dark'] .ff-sphere-rim {
  stroke: rgba(161, 161, 170, 0.35);
}
.ff-sphere-beam {
  position: absolute;
  width: 22%;
  border-radius: 40% 40% 8% 8%;
  background: linear-gradient(
    to top,
    rgba(var(--ff-light-deep), 0.14) 0%,
    rgba(var(--ff-light-deep), 0.62) 40%,
    rgba(var(--ff-light-bright), 0.78) 100%
  );
  /* 元素顶部连接光源点，底部连接主体：由窄到宽扩散 */
  clip-path: polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%);
  pointer-events: none;
  transition: width 0.2s ease, filter 0.2s ease, opacity 0.2s ease;
}
.ff-sphere.is-soft-light .ff-sphere-beam {
  width: 34%;
  border-radius: 50% 50% 18% 18%;
  clip-path: polygon(46% 0%, 54% 0%, 100% 100%, 0% 100%);
  filter: blur(4px);
  background: linear-gradient(
    to top,
    rgba(var(--ff-light-deep), 0.08) 0%,
    rgba(var(--ff-light-deep), 0.38) 45%,
    rgba(var(--ff-light-bright), 0.58) 100%
  );
}
.ff-sphere.is-hard-light .ff-sphere-beam {
  width: 16%;
  border-radius: 18% 18% 3px 3px;
  clip-path: polygon(43% 0%, 57% 0%, 82% 100%, 18% 100%);
  filter: none;
  background: linear-gradient(
    to top,
    rgba(var(--ff-light-deep), 0.16) 0%,
    rgba(var(--ff-light-deep), 0.7) 48%,
    rgba(var(--ff-light-bright), 0.9) 100%
  );
}
.ff-sphere-beam.is-behind-beam {
  background: linear-gradient(
    to top,
    rgba(var(--ff-light-deep), 0.08) 0%,
    rgba(var(--ff-light-deep), 0.42) 45%,
    rgba(var(--ff-light-bright), 0.62) 100%
  );
  filter: saturate(0.85);
}
.ff-sphere.is-soft-light .ff-sphere-beam.is-behind-beam {
  filter: blur(4px) saturate(0.8);
}
.ff-sphere.is-hard-light .ff-sphere-beam.is-behind-beam {
  filter: saturate(0.9);
}
.ff-sphere-subject {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 28%;
  height: 34%;
  transform: translate(-50%, -50%) translateZ(12px);
  border-radius: 6px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
  pointer-events: none;
  z-index: 2;
}
.ff-sphere.is-light-behind .ff-sphere-subject {
  box-shadow:
    0 4px 14px rgba(15, 23, 42, 0.14),
    0 0 0 1px rgba(var(--ff-light-deep), 0.15);
}
:root[data-theme='dark'] .ff-sphere-subject {
  background: #27272a;
  border-color: rgba(63, 63, 70, 0.9);
}
.ff-sphere-subject img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-sphere-empty {
  display: block;
  width: 100%;
  height: 100%;
  background: #e4e4e7;
}
.ff-sphere-light {
  position: absolute;
  border-radius: 50%;
  background: #18181b;
  border: 2px solid #fff;
  box-shadow:
    0 0 0 3px rgba(var(--ff-light-deep), 0.35),
    0 2px 8px rgba(0, 0, 0, 0.25);
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition: width 0.12s ease, height 0.12s ease, opacity 0.12s ease;
}
.ff-sphere.is-soft-light .ff-sphere-light {
  background: radial-gradient(
    circle at 42% 38%,
    var(--ff-light-dot-core) 0%,
    var(--ff-light-dot-body) 48%,
    #111827 80%
  );
  border: 1px solid rgba(255, 255, 255, 0.82);
  box-shadow:
    0 0 0 4px rgba(var(--ff-light-deep), 0.2),
    0 0 18px 8px rgba(var(--ff-light-deep), 0.3),
    0 2px 8px rgba(0, 0, 0, 0.2);
}
.ff-sphere.is-hard-light .ff-sphere-light {
  background: #09090b;
  border: 2px solid rgb(var(--ff-light-bright));
  box-shadow:
    0 0 0 2px rgba(var(--ff-light-deep), 0.65),
    0 2px 5px rgba(0, 0, 0, 0.32);
}
.ff-sphere-light.is-behind {
  background: #1e293b;
  border: 2px dashed rgb(var(--ff-light-deep));
  box-shadow:
    0 0 0 2px rgba(var(--ff-light-deep), 0.2),
    0 0 16px rgba(var(--ff-light-deep), 0.35);
}
.ff-sphere.is-soft-light .ff-sphere-light.is-behind {
  background: radial-gradient(
    circle at 42% 38%,
    var(--ff-light-dot-core) 0%,
    var(--ff-light-dot-body) 48%,
    #111827 80%
  );
  border: 1px dashed rgb(var(--ff-light-bright));
  box-shadow:
    0 0 0 3px rgba(var(--ff-light-deep), 0.16),
    0 0 16px 6px rgba(var(--ff-light-deep), 0.24);
}
.ff-sphere.is-hard-light .ff-sphere-light.is-behind {
  border: 2px dashed rgb(var(--ff-light-deep));
  box-shadow: 0 0 0 1px rgba(var(--ff-light-deep), 0.25);
}
:root[data-theme='dark'] .ff-sphere-light {
  border-color: rgb(var(--ff-light-bright));
}
:root[data-theme='dark'] .ff-sphere-light.is-behind {
  background: #0f172a;
  border-color: rgb(var(--ff-light-deep));
}
.ff-sphere-angles {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  align-self: stretch;
  gap: 6px;
  padding-right: 4px;
}
.ff-angle-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.ff-angle-label {
  min-width: 88px;
  text-align: right;
  font-size: 12px;
  color: #71717a;
  font-variant-numeric: tabular-nums;
}
:root[data-theme='dark'] .ff-angle-label {
  color: #a1a1aa;
}
.ff-angle-btn {
  width: 24px;
  height: 24px;
  border: 1px solid #e4e4e7;
  border-radius: 7px;
  background: #fff;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}
.ff-angle-btn:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-angle-btn {
  border-color: #4b5568;
  background: #2a3140;
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-angle-btn:hover {
  background: #343b4d;
}
.ff-angle-btn :deep(.icon) {
  width: 12px;
  height: 12px;
  display: inline-flex;
}
.ff-angle-btn :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.ff-lighting-controls {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.ff-ctrl-row {
  display: grid;
  grid-template-columns: 48px 1fr;
  gap: 10px;
  align-items: center;
}
.ff-ctrl-prompt {
  grid-template-columns: 1fr;
  align-items: stretch;
}
.ff-ctrl-label {
  font-size: 13px;
  color: #52525b;
  font-weight: 500;
}
:root[data-theme='dark'] .ff-ctrl-label {
  color: #a1a1aa;
}
.ff-azimuth {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ff-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid #e4e4e7;
  background: #fff;
  color: #3f3f46;
  font-size: 12px;
  cursor: pointer;
}
.ff-chip:hover {
  background: #f4f4f5;
}
.ff-chip.active {
  background: #18181b;
  border-color: #18181b;
  color: #fff;
}
:root[data-theme='dark'] .ff-chip {
  border-color: #4b5568;
  background: #2a3140;
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-chip:hover {
  background: #343b4d;
}
:root[data-theme='dark'] .ff-chip.active {
  background: #f4f4f5;
  border-color: #f4f4f5;
  color: #18181b;
}
.ff-seg-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.ff-seg {
  flex: 1;
  display: grid;
  gap: 3px;
  height: 28px;
  padding: 3px;
  border-radius: 8px;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
}
.ff-seg-4 {
  grid-template-columns: repeat(4, 1fr);
}
.ff-seg-2 {
  grid-template-columns: repeat(2, 1fr);
}
.ff-seg-temp {
  grid-template-columns: repeat(3, 1fr);
  background: linear-gradient(90deg, #f5c4a8 0%, #ececef 50%, #a8c8f5 100%);
}
:root[data-theme='dark'] .ff-seg {
  background: #2a3140;
  border-color: #4b5568;
}
:root[data-theme='dark'] .ff-seg-temp {
  background: linear-gradient(90deg, #8a4f35 0%, #3f4654 50%, #355a8a 100%);
}
.ff-seg-btn {
  border: none;
  border-radius: 5px;
  background: transparent;
  cursor: pointer;
  min-width: 0;
}
.ff-seg-btn.active {
  background: #18181b;
}
:root[data-theme='dark'] .ff-seg-btn.active {
  background: #f4f4f5;
}
.ff-seg-value {
  flex-shrink: 0;
  min-width: 52px;
  text-align: right;
  font-size: 12px;
  color: #52525b;
}
:root[data-theme='dark'] .ff-seg-value {
  color: #a1a1aa;
}
.ff-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.ff-switch {
  width: 40px;
  height: 22px;
  border: none;
  border-radius: 999px;
  background: #d4d4d8;
  position: relative;
  cursor: pointer;
  padding: 0;
  transition: background 0.15s ease;
}
.ff-switch.on {
  background: #7c3aed;
}
.ff-switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.15s ease;
}
.ff-switch.on i {
  transform: translateX(18px);
}
.ff-ctrl-prompt textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  min-height: 72px;
  border-radius: 12px;
  border: 1px solid #e4e4e7;
  background: #fafafa;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.45;
  color: #18181b;
  font-family: inherit;
}
.ff-ctrl-prompt textarea:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ff-ctrl-prompt textarea:focus {
  outline: none;
  border-color: #a1a1aa;
  background: #fff;
}
:root[data-theme='dark'] .ff-ctrl-prompt textarea {
  border-color: #4b5568;
  background: #2a3140;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-ctrl-prompt textarea:focus {
  border-color: #71717a;
  background: #343b4d;
}
.ff-lighting-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 18px 16px;
  gap: 12px;
}
.ff-reset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #52525b;
  font-size: 13px;
  cursor: pointer;
}
.ff-reset:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-reset {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-reset:hover {
  background: #2a3140;
}
.ff-reset :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-reset :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
}
.ff-foot-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ff-cost {
  font-size: 13px;
  font-weight: 600;
  color: #71717a;
}
:root[data-theme='dark'] .ff-cost {
  color: #a1a1aa;
}
.ff-send {
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  background: #18181b;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-send:hover:not(:disabled) {
  background: #27272a;
}
.ff-send:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
:root[data-theme='dark'] .ff-send {
  background: #f4f4f5;
  color: #18181b;
}
:root[data-theme='dark'] .ff-send:hover:not(:disabled) {
  background: #e4e4e7;
}
.ff-send :deep(.icon) {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-send :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}

/* TapNow 风格：深色摄影灯位控制台 */
.ff-lighting-mask {
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(2px);
}
.ff-lighting-panel,
:root[data-theme='dark'] .ff-lighting-panel {
  width: min(700px, calc(100vw - 32px));
  border: 1px solid #3b3b3f;
  border-radius: 16px;
  background: #29292c;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.42);
}
.ff-lighting-head {
  padding: 12px 14px 4px;
}
.ff-lighting-head h2,
:root[data-theme='dark'] .ff-lighting-head h2 {
  color: #f4f4f5;
  font-size: 14px;
}
.ff-lighting-close,
:root[data-theme='dark'] .ff-lighting-close {
  color: #a1a1aa;
}
.ff-lighting-close:hover,
:root[data-theme='dark'] .ff-lighting-close:hover {
  background: #38383c;
}
.ff-lighting-body {
  grid-template-columns: minmax(290px, 1.08fr) minmax(270px, 0.92fr);
  gap: 16px;
  padding: 6px 14px 10px;
}
.ff-lighting-sphere-col {
  position: relative;
  border-radius: 12px;
  background: #242426;
  padding: 10px;
  gap: 8px;
}
.ff-view-tabs {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 8;
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: #38383c;
}
.ff-view-tabs button {
  height: 24px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #85858d;
  font-size: 11px;
  cursor: pointer;
}
.ff-view-tabs button.active {
  background: #535358;
  color: #fff;
}
.ff-sphere {
  --ff-light-rgb: 245, 247, 255;
  --ff-light-alpha: 0.53;
  width: min(272px, 100%);
  border: 0;
  background:
    radial-gradient(circle at 30% 22%, rgba(255, 255, 255, 0.13), transparent 26%),
    radial-gradient(circle at 68% 76%, rgba(0, 0, 0, 0.2), transparent 48%),
    radial-gradient(circle at 44% 40%, #505055 0%, #434348 57%, #343438 100%);
  box-shadow:
    inset 8px 10px 24px rgba(255, 255, 255, 0.025),
    inset -16px -20px 38px rgba(0, 0, 0, 0.24),
    0 12px 28px rgba(0, 0, 0, 0.16);
}
:root[data-theme='dark'] .ff-sphere {
  background:
    radial-gradient(circle at 30% 22%, rgba(255, 255, 255, 0.13), transparent 26%),
    radial-gradient(circle at 68% 76%, rgba(0, 0, 0, 0.2), transparent 48%),
    radial-gradient(circle at 44% 40%, #505055 0%, #434348 57%, #343438 100%);
  border: 0;
}
.ff-sphere::after {
  content: '';
  position: absolute;
  inset: 8%;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.025);
  pointer-events: none;
}
.ff-sphere-depth {
  position: absolute;
  inset: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.ff-sphere-depth circle {
  fill: none;
  stroke: rgba(255, 255, 255, 0.075);
  stroke-width: 0.38;
}
.ff-sphere-depth path {
  fill: none;
  stroke-width: 0.48;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-sphere-depth path.is-latitude {
  stroke-width: 0.55;
}
.ff-sphere-depth path.is-front {
  stroke: rgba(255, 255, 255, 0.19);
}
.ff-sphere-depth path.is-back {
  stroke: rgba(255, 255, 255, 0.065);
  stroke-dasharray: 0.8 1.8;
}
.ff-light-anchor {
  position: absolute;
  width: var(--ff-anchor-size, 6px);
  height: var(--ff-anchor-size, 6px);
  border-radius: 50%;
  background: rgba(242, 242, 245, 0.78);
  border: 1px solid rgba(20, 20, 22, 0.68);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.58),
    inset 0 1px 1px rgba(255, 255, 255, 0.28);
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition: width 0.13s ease, height 0.13s ease, background 0.13s ease,
    box-shadow 0.13s ease;
}
.ff-light-anchor.behind {
  border: 1px solid rgba(210, 210, 218, 0.42);
  background: rgba(24, 24, 27, 0.38);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
}
.ff-light-anchor.active {
  width: calc(var(--ff-anchor-size, 6px) + 5px);
  height: calc(var(--ff-anchor-size, 6px) + 5px);
  background: rgb(var(--ff-light-rgb));
  box-shadow:
    0 0 0 3px rgba(var(--ff-light-rgb), 0.18),
    0 0 14px rgba(var(--ff-light-rgb), 0.82);
}
.ff-sphere-beam,
.ff-sphere-beam.is-behind-beam {
  width: 20%;
  border-radius: 50% 50% 8% 8%;
  background: linear-gradient(
    to top,
    rgba(var(--ff-light-rgb), 0.04) 0%,
    rgba(var(--ff-light-rgb), var(--ff-light-mid-alpha)) 54%,
    rgba(var(--ff-light-rgb), var(--ff-light-alpha)) 100%
  );
  filter: blur(2px);
  mix-blend-mode: screen;
  will-change: height, transform, opacity;
}
.ff-sphere-light,
.ff-sphere-light.is-behind,
:root[data-theme='dark'] .ff-sphere-light,
:root[data-theme='dark'] .ff-sphere-light.is-behind {
  background: rgb(var(--ff-light-rgb));
  border: 1px solid rgba(255, 255, 255, 0.86);
  box-shadow:
    0 0 5px rgba(var(--ff-light-rgb), 0.92),
    0 0 16px rgba(var(--ff-light-rgb), var(--ff-light-alpha));
}
.ff-sphere-light.is-behind {
  border-style: dashed;
  opacity: 0.72 !important;
}
.ff-sphere-light {
  will-change: left, top;
}
.ff-sphere.is-snapping .ff-sphere-light {
  transition:
    left 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    top 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.18s ease,
    height 0.18s ease,
    opacity 0.18s ease;
}
.ff-sphere.is-snapping .ff-sphere-beam {
  transition:
    height 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.18s ease;
}
.ff-sphere-subject,
:root[data-theme='dark'] .ff-sphere-subject {
  width: 24%;
  height: 22%;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 2px;
  background: #333;
  transform: translate(-50%, -50%) translateZ(18px);
  box-shadow:
    -8px 2px 20px rgba(var(--ff-light-rgb), var(--ff-light-shadow-alpha)),
    0 6px 15px rgba(0, 0, 0, 0.35);
  transition: transform 0.2s ease;
}
.ff-sphere-meta {
  width: 100%;
  display: flex;
  justify-content: space-between;
  color: #8f8f96;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.ff-lighting-controls {
  gap: 0;
  padding: 2px 2px 0;
}
.ff-control-section {
  padding: 10px 0 13px;
  border-bottom: 1px solid #3a3a3e;
}
.ff-control-section:last-child {
  border-bottom: 0;
}
.ff-control-section h3 {
  margin: 0 0 10px;
  color: #f0f0f2;
  font-size: 12px;
  font-weight: 600;
}
.ff-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 24px;
  margin-bottom: 8px;
}
.ff-section-head h3 {
  margin: 0;
}
.ff-slider-row {
  display: grid;
  grid-template-columns: 38px minmax(80px, 1fr) 64px;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  color: #a4a4ab;
  font-size: 11px;
}
.ff-slider-row input[type='range'] {
  width: 100%;
  height: 3px;
  margin: 0;
  appearance: none;
  border-radius: 999px;
  outline: none;
  background: #45454a;
  cursor: pointer;
}
.ff-slider-row input[type='range']::-webkit-slider-thumb {
  width: 11px;
  height: 11px;
  appearance: none;
  border: 1px solid rgba(0, 0, 0, 0.15);
  border-radius: 50%;
  background: #ececef;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
}
.ff-slider-row input[type='range']::-moz-range-thumb {
  width: 11px;
  height: 11px;
  border: 0;
  border-radius: 50%;
  background: #ececef;
}
.ff-temperature-row input[type='range'] {
  background: linear-gradient(90deg, #e49a60 0%, #f1eee8 54%, #86b6d9 100%);
}
.ff-slider-row input:disabled {
  opacity: 0.28;
  cursor: not-allowed;
}
.ff-slider-row output {
  min-width: 0;
  padding: 6px 8px;
  border-radius: 8px;
  background: #353539;
  color: #d7d7db;
  text-align: center;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.ff-azimuth {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.ff-chip,
:root[data-theme='dark'] .ff-chip {
  height: 28px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #343438;
  color: #929299;
  font-size: 11px;
}
.ff-chip:hover,
:root[data-theme='dark'] .ff-chip:hover {
  background: #414146;
  color: #e4e4e7;
}
.ff-chip.active,
:root[data-theme='dark'] .ff-chip.active {
  border-color: #696970;
  background: #5a5a60;
  color: #fff;
}
.ff-switch {
  width: 34px;
  height: 18px;
  background: #4a4a4f;
}
.ff-switch.on {
  background: #e5e5e7;
}
.ff-switch i {
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  background: #909096;
}
.ff-switch.on i {
  transform: translateX(16px);
  background: #2b2b2e;
}
.ff-lighting-foot {
  padding: 7px 14px 12px;
  border-top: none;
}
.ff-reset,
:root[data-theme='dark'] .ff-reset {
  color: #a1a1aa;
}
.ff-reset:hover,
:root[data-theme='dark'] .ff-reset:hover {
  background: #38383c;
}
.ff-send,
:root[data-theme='dark'] .ff-send {
  width: 38px;
  height: 38px;
  background: #f4f4f5;
  color: #202023;
}
.ff-send:hover:not(:disabled),
:root[data-theme='dark'] .ff-send:hover:not(:disabled) {
  background: #fff;
}
/* 弹窗跟随全局主题；灯光球自身始终保持深色摄影背景。 */
.ff-lighting-panel {
  border-color: #e4e4e7;
  background: #fff;
  box-shadow: 0 22px 60px rgba(15, 23, 42, 0.18);
}
.ff-lighting-head h2 {
  color: #18181b;
}
.ff-lighting-close {
  color: #52525b;
}
.ff-lighting-close:hover {
  background: #f4f4f5;
}
.ff-lighting-sphere-col {
  background: #f5f5f6;
}
.ff-sphere-meta {
  color: #71717a;
}
.ff-control-section {
  border-color: #e4e4e7;
}
.ff-control-section h3 {
  color: #27272a;
}
.ff-slider-row {
  color: #71717a;
}
.ff-slider-row input[type='range'] {
  background-color: #d4d4d8;
}
.ff-slider-row input[type='range']::-webkit-slider-thumb {
  background: #fff;
  border-color: #a1a1aa;
}
.ff-slider-row input[type='range']::-moz-range-thumb {
  background: #fff;
  border: 1px solid #a1a1aa;
}
.ff-slider-row output {
  background: #f4f4f5;
  color: #3f3f46;
}
.ff-chip {
  background: #f4f4f5;
  color: #71717a;
}
.ff-chip:hover {
  background: #e4e4e7;
  color: #27272a;
}
.ff-chip.active {
  border-color: #52525b;
  background: #52525b;
  color: #fff;
}
.ff-lighting-foot {
  border-color: #e4e4e7;
}
.ff-reset {
  color: #52525b;
}
.ff-reset:hover {
  background: #f4f4f5;
}
.ff-send {
  background: #27272a;
  color: #fff;
}
.ff-send:hover:not(:disabled) {
  background: #18181b;
}
:root[data-theme='dark'] .ff-lighting-sphere-col {
  background: #1e2330;
}
:root[data-theme='dark'] .ff-lighting-panel {
  border-color: #4b5568;
  background: #1e2330;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}
:root[data-theme='dark'] .ff-sphere-meta,
:root[data-theme='dark'] .ff-slider-row {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-control-section {
  border-color: #3a3a3e;
}
:root[data-theme='dark'] .ff-control-section h3 {
  color: #f0f0f2;
}
:root[data-theme='dark'] .ff-slider-row input[type='range'] {
  background-color: #45454a;
}
:root[data-theme='dark'] .ff-slider-row output {
  background: #353539;
  color: #d7d7db;
}
@media (max-width: 640px) {
  .ff-lighting-body {
    grid-template-columns: 1fr;
  }
  .ff-lighting-sphere-col {
    padding-top: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ff-light-anchor,
  .ff-sphere-subject {
    transition: none;
  }
}
</style>

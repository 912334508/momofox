<script setup lang="ts">
/**
 * 角色节点 · 人像质感弹窗
 * 预设网格 + 强度 + 分辨率，确认后新增节点。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  PORTRAIT_CREDIT_BY_RESOLUTION,
  PORTRAIT_INTENSITIES,
  PORTRAIT_PRESETS,
  PORTRAIT_RESOLUTIONS,
  type PortraitGeneratePayload,
  type PortraitIntensity,
  type PortraitPresetId,
  type PortraitResolution,
} from '@/data/mock/character-portrait'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: PortraitGeneratePayload]
}>()

const { t } = useI18n()
const presetId = ref<PortraitPresetId>('natural')
const intensity = ref<PortraitIntensity>('standard')
const resolution = ref<PortraitResolution>('2K')
const resolutionOpen = ref(false)
const resolutionRoot = ref<HTMLElement | null>(null)

const creditCost = computed(() => PORTRAIT_CREDIT_BY_RESOLUTION[resolution.value])

watch(
  () => props.open,
  (open) => {
    if (!open) {
      resolutionOpen.value = false
      return
    }
    presetId.value = 'natural'
    intensity.value = 'standard'
    resolution.value = '2K'
  },
)

function onGenerate() {
  emit('generate', {
    presetId: presetId.value,
    intensity: intensity.value,
    resolution: resolution.value,
    creditCost: creditCost.value,
  })
}

function onDocPointerDown(ev: PointerEvent) {
  if (!resolutionOpen.value || !resolutionRoot.value) return
  if (!resolutionRoot.value.contains(ev.target as Node)) resolutionOpen.value = false
}

function onKeydown(ev: KeyboardEvent) {
  if (props.open && ev.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-portrait-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-portrait-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.characterPortrait.title')"
        @click.stop
      >
        <header class="ff-portrait-head">
          <div>
            <h2>{{ t('canvas.characterPortrait.title') }}</h2>
            <p>{{ t('canvas.characterPortrait.subtitle') }}</p>
          </div>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-portrait-grid">
          <button
            v-for="item in PORTRAIT_PRESETS"
            :key="item.id"
            type="button"
            class="ff-portrait-card"
            :class="{ active: presetId === item.id }"
            @click="presetId = item.id"
          >
            <strong>{{ t(`canvas.characterPortrait.presets.${item.nameKey}.title`) }}</strong>
            <span>{{ t(`canvas.characterPortrait.presets.${item.nameKey}.desc`) }}</span>
          </button>
        </div>

        <div class="ff-portrait-intensity">
          <span>{{ t('canvas.characterPortrait.intensity') }}</span>
          <div class="ff-portrait-segment" role="group" :aria-label="t('canvas.characterPortrait.intensity')">
            <button
              v-for="item in PORTRAIT_INTENSITIES"
              :key="item"
              type="button"
              :class="{ active: intensity === item }"
              @click="intensity = item"
            >
              {{ t(`canvas.characterPortrait.intensities.${item}`) }}
            </button>
          </div>
        </div>

        <footer class="ff-portrait-foot">
          <div ref="resolutionRoot" class="ff-portrait-menu">
            <button
              type="button"
              class="ff-portrait-pill"
              :aria-expanded="resolutionOpen"
              @click="resolutionOpen = !resolutionOpen"
            >
              <span>{{ resolution }}</span>
              <NavIcon name="chevronDown" />
            </button>
            <div v-if="resolutionOpen" class="ff-portrait-drop" role="listbox">
              <button
                v-for="item in PORTRAIT_RESOLUTIONS"
                :key="item"
                type="button"
                role="option"
                :class="{ active: resolution === item }"
                @click="resolution = item; resolutionOpen = false"
              >
                {{ item }}
              </button>
            </div>
          </div>

          <button type="button" class="ff-portrait-generate" @click="onGenerate">
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.characterPortrait.generate', { n: creditCost }) }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-portrait-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(15, 18, 26, 0.36);
  backdrop-filter: blur(4px);
}
.ff-portrait-panel {
  width: min(560px, calc(100vw - 28px));
  max-height: calc(100vh - 40px);
  overflow: auto;
  border: 1px solid #e8e8ec;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.18);
}
:root[data-theme='dark'] .ff-portrait-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
}
.ff-portrait-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 18px 8px;
}
.ff-portrait-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-portrait-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-portrait-head p {
  color: #a1a1aa;
}
.ff-portrait-head > button {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #71717a;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-portrait-head > button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-portrait-head > button {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-portrait-head > button:hover {
  background: #2a3140;
}
.ff-portrait-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  padding: 10px 18px 6px;
}
.ff-portrait-card {
  min-height: 78px;
  padding: 14px 14px 12px;
  border: 1px solid #ececf0;
  border-radius: 14px;
  background: #fafafa;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ff-portrait-card strong {
  color: #18181b;
  font-size: 14px;
  font-weight: 650;
}
.ff-portrait-card span {
  color: #71717a;
  font-size: 12px;
  line-height: 1.45;
}
.ff-portrait-card:hover {
  background: #f4f4f5;
}
.ff-portrait-card.active {
  border-color: #18181b;
  background: #f4f4f5;
  box-shadow: inset 0 0 0 1px #18181b;
}
:root[data-theme='dark'] .ff-portrait-card {
  border-color: #3f4654;
  background: #1e2330;
}
:root[data-theme='dark'] .ff-portrait-card strong {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-portrait-card span {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-portrait-card:hover,
:root[data-theme='dark'] .ff-portrait-card.active {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-portrait-card.active {
  border-color: #f4f4f5;
  box-shadow: inset 0 0 0 1px #f4f4f5;
}
.ff-portrait-intensity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}
.ff-portrait-intensity > span {
  color: #52525b;
  font-size: 13px;
  font-weight: 500;
}
:root[data-theme='dark'] .ff-portrait-intensity > span {
  color: #d4d4d8;
}
.ff-portrait-segment {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: #f4f4f5;
  gap: 2px;
}
:root[data-theme='dark'] .ff-portrait-segment {
  background: #1e2330;
}
.ff-portrait-segment button {
  min-width: 56px;
  height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.ff-portrait-segment button.active {
  background: #fff;
  color: #18181b;
  font-weight: 650;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-portrait-segment button.active {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-portrait-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 8px 18px 18px;
}
.ff-portrait-menu {
  position: relative;
}
.ff-portrait-pill {
  height: 42px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: #f4f4f5;
  color: #18181b;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}
.ff-portrait-pill:hover {
  background: #ececf0;
}
:root[data-theme='dark'] .ff-portrait-pill {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-portrait-drop {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  z-index: 5;
  min-width: 88px;
  padding: 8px;
  border: 1px solid #e4e4e7;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.14);
}
:root[data-theme='dark'] .ff-portrait-drop {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-portrait-drop button {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #27272a;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ff-portrait-drop button.active,
.ff-portrait-drop button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-portrait-drop button {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-portrait-drop button.active,
:root[data-theme='dark'] .ff-portrait-drop button:hover {
  background: #2a3140;
}
.ff-portrait-generate {
  height: 42px;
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
}
.ff-portrait-generate:hover {
  filter: brightness(1.06);
}
.ff-portrait-head :deep(.icon),
.ff-portrait-pill :deep(.icon),
.ff-portrait-generate :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
}
.ff-portrait-head :deep(svg),
.ff-portrait-pill :deep(svg),
.ff-portrait-generate :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-portrait-generate :deep(svg) {
  stroke: #fff;
  stroke-width: 2.1;
}
@media (max-width: 520px) {
  .ff-portrait-grid {
    grid-template-columns: 1fr;
  }
  .ff-portrait-intensity {
    flex-direction: column;
    align-items: stretch;
  }
  .ff-portrait-segment {
    width: 100%;
  }
  .ff-portrait-segment button {
    flex: 1;
  }
}
</style>

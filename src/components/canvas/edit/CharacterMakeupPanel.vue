<script setup lang="ts">
/**
 * 角色节点 · 妆容调节弹窗
 * Tab 分类 + 示例图网格（mock）+ 分辨率 / 模型 + 生成。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { getNodeDefinition } from '@/canvas/registry'
import { defaultModelFor } from '@/types/canvas'
import {
  MAKEUP_CATEGORIES,
  MAKEUP_CREDIT_BY_RESOLUTION,
  MAKEUP_RESOLUTIONS,
  makeupStylesByCategory,
  type MakeupCategoryId,
  type MakeupGeneratePayload,
  type MakeupResolution,
} from '@/data/mock/character-makeup'

const CUSTOM_ID = '__custom__'

const props = defineProps<{
  open: boolean
  imageUrl: string
  initialModel?: string
}>()

const emit = defineEmits<{
  close: []
  generate: [payload: MakeupGeneratePayload]
}>()

const { t } = useI18n()
const category = ref<MakeupCategoryId>('modern')
const selectedId = ref('commute-nude')
const resolution = ref<MakeupResolution>('2K')
const model = ref(props.initialModel || defaultModelFor('character'))
const customPreview = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const resolutionOpen = ref(false)
const modelOpen = ref(false)
const resolutionRoot = ref<HTMLElement | null>(null)
const modelRoot = ref<HTMLElement | null>(null)

const models = computed(() => getNodeDefinition('character')?.models ?? [])
const styles = computed(() => makeupStylesByCategory(category.value))
const creditCost = computed(() => MAKEUP_CREDIT_BY_RESOLUTION[resolution.value])
const selectedStyle = computed(() => styles.value.find((item) => item.id === selectedId.value))
const selectedLabel = computed(() => {
  if (selectedId.value === CUSTOM_ID) return t('canvas.characterMakeup.custom')
  const key = selectedStyle.value?.nameKey
  return key ? t(`canvas.characterMakeup.styles.${key}`) : t('canvas.characterMakeup.none')
})
const modelLabel = computed(
  () => models.value.find((item) => item.id === model.value)?.label || model.value,
)
const referenceUrl = computed(() => {
  if (selectedId.value === CUSTOM_ID) return customPreview.value
  return selectedStyle.value?.thumbUrl || props.imageUrl
})

watch(
  () => props.open,
  (open) => {
    if (!open) {
      resolutionOpen.value = false
      modelOpen.value = false
      return
    }
    category.value = 'modern'
    selectedId.value = 'commute-nude'
    resolution.value = '2K'
    const fallback = defaultModelFor('character')
    const preferred = props.initialModel || fallback
    model.value = models.value.some((item) => item.id === preferred) ? preferred : fallback
  },
)

watch(category, () => {
  if (selectedId.value === CUSTOM_ID) return
  const first = styles.value[0]
  selectedId.value = first?.id || CUSTOM_ID
})

function pickStyle(id: string) {
  selectedId.value = id
}

function openCustomPicker() {
  fileInputRef.value?.click()
}

function onCustomFile(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (customPreview.value.startsWith('blob:')) URL.revokeObjectURL(customPreview.value)
  customPreview.value = URL.createObjectURL(file)
  selectedId.value = CUSTOM_ID
  input.value = ''
}

function onGenerate() {
  if (!props.imageUrl) return
  if (selectedId.value === CUSTOM_ID && !customPreview.value) return
  const style = selectedStyle.value
  emit('generate', {
    category: category.value,
    styleId: selectedId.value,
    styleNameKey: style?.nameKey || 'custom',
    referenceUrl: referenceUrl.value,
    resolution: resolution.value,
    model: model.value,
    creditCost: creditCost.value,
    custom: selectedId.value === CUSTOM_ID,
  })
}

function onDocPointerDown(ev: PointerEvent) {
  const target = ev.target as Node
  if (resolutionOpen.value && resolutionRoot.value && !resolutionRoot.value.contains(target)) {
    resolutionOpen.value = false
  }
  if (modelOpen.value && modelRoot.value && !modelRoot.value.contains(target)) {
    modelOpen.value = false
  }
}

function onKeydown(ev: KeyboardEvent) {
  if (!props.open) return
  if (ev.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  if (customPreview.value.startsWith('blob:')) URL.revokeObjectURL(customPreview.value)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-makeup-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-makeup-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.characterMakeup.title')"
        @click.stop
      >
        <header class="ff-makeup-head">
          <h2>{{ t('canvas.characterMakeup.title') }}</h2>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-makeup-tabs" role="tablist">
          <button
            v-for="item in MAKEUP_CATEGORIES"
            :key="item"
            type="button"
            role="tab"
            class="ff-makeup-tab"
            :class="{ active: category === item }"
            :aria-selected="category === item"
            @click="category = item"
          >
            {{ t(`canvas.characterMakeup.categories.${item}`) }}
          </button>
        </div>

        <div class="ff-makeup-grid">
          <button
            type="button"
            class="ff-makeup-card is-custom"
            :class="{ active: selectedId === CUSTOM_ID }"
            @click="openCustomPicker"
          >
            <span v-if="customPreview" class="ff-makeup-thumb">
              <img :src="customPreview" alt="" />
            </span>
            <span v-else class="ff-makeup-custom-body">
              <NavIcon name="upload" />
              <span>{{ t('canvas.characterMakeup.custom') }}</span>
            </span>
            <i v-if="selectedId === CUSTOM_ID" class="ff-makeup-check" aria-hidden="true">
              <NavIcon name="check" />
            </i>
          </button>

          <button
            v-for="item in styles"
            :key="item.id"
            type="button"
            class="ff-makeup-card"
            :class="{ active: selectedId === item.id }"
            @click="pickStyle(item.id)"
          >
            <span class="ff-makeup-thumb">
              <img :src="item.thumbUrl" alt="" loading="lazy" />
              <span class="ff-makeup-name">{{ t(`canvas.characterMakeup.styles.${item.nameKey}`) }}</span>
            </span>
            <i v-if="selectedId === item.id" class="ff-makeup-check" aria-hidden="true">
              <NavIcon name="check" />
            </i>
          </button>
        </div>

        <footer class="ff-makeup-foot">
          <div class="ff-makeup-current">
            <span>{{ t('canvas.characterMakeup.current') }}</span>
            <strong>{{ selectedLabel }}</strong>
          </div>

          <div class="ff-makeup-controls">
            <div ref="resolutionRoot" class="ff-makeup-menu">
              <button
                type="button"
                class="ff-makeup-pill"
                :aria-expanded="resolutionOpen"
                @click="resolutionOpen = !resolutionOpen; modelOpen = false"
              >
                <span>{{ resolution }}</span>
                <NavIcon name="chevronDown" />
              </button>
              <div v-if="resolutionOpen" class="ff-makeup-drop" role="listbox">
                <button
                  v-for="item in MAKEUP_RESOLUTIONS"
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

            <div ref="modelRoot" class="ff-makeup-menu">
              <button
                type="button"
                class="ff-makeup-pill is-model"
                :aria-expanded="modelOpen"
                :aria-label="t('canvas.characterMakeup.modelSelect')"
                @click="modelOpen = !modelOpen; resolutionOpen = false"
              >
                <NavIcon name="sliders" />
                <span>{{ modelLabel }}</span>
                <NavIcon name="chevronDown" />
              </button>
              <div v-if="modelOpen" class="ff-makeup-drop is-model" role="listbox">
                <button
                  v-for="item in models"
                  :key="item.id"
                  type="button"
                  role="option"
                  :class="{ active: model === item.id }"
                  @click="model = item.id; modelOpen = false"
                >
                  <NavIcon name="sliders" />
                  <span>{{ item.label }}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              class="ff-makeup-generate"
              :disabled="!imageUrl || (selectedId === CUSTOM_ID && !customPreview)"
              @click="onGenerate"
            >
              <NavIcon name="sendUp" />
              <span>{{ t('canvas.characterMakeup.generate', { n: creditCost }) }}</span>
            </button>
          </div>
        </footer>

        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          class="ff-makeup-file"
          @change="onCustomFile"
        />
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-makeup-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(15, 18, 26, 0.36);
  backdrop-filter: blur(4px);
}
.ff-makeup-panel {
  width: min(720px, calc(100vw - 28px));
  max-height: calc(100vh - 40px);
  overflow: auto;
  border: 1px solid #e8e8ec;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.18);
}
:root[data-theme='dark'] .ff-makeup-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
}
.ff-makeup-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 6px;
}
.ff-makeup-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.ff-makeup-head > button {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #71717a;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-makeup-head > button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-makeup-head > button {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-makeup-head > button:hover {
  background: #2a3140;
}
.ff-makeup-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 8px 16px 12px;
  padding: 4px;
  border-radius: 14px;
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-makeup-tabs {
  background: #1e2330;
}
.ff-makeup-tab {
  height: 36px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ff-makeup-tab.active {
  background: #fff;
  color: #18181b;
  font-weight: 650;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-makeup-tab.active {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-makeup-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  padding: 0 16px 8px;
}
.ff-makeup-card {
  position: relative;
  aspect-ratio: 1;
  border: 2px solid transparent;
  border-radius: 12px;
  padding: 0;
  background: #f4f4f5;
  overflow: hidden;
  cursor: pointer;
}
.ff-makeup-card.active {
  border-color: #18181b;
}
:root[data-theme='dark'] .ff-makeup-card {
  background: #1e2330;
}
:root[data-theme='dark'] .ff-makeup-card.active {
  border-color: #f4f4f5;
}
.ff-makeup-card.is-custom {
  display: grid;
  place-items: center;
}
.ff-makeup-custom-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #71717a;
  font-size: 12px;
  padding: 8px;
  text-align: center;
}
.ff-makeup-thumb {
  display: block;
  width: 100%;
  height: 100%;
  position: relative;
}
.ff-makeup-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-makeup-name {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18px 6px 8px;
  background: linear-gradient(transparent, rgba(15, 23, 42, 0.72));
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  text-align: center;
  line-height: 1.25;
}
.ff-makeup-check {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #18181b;
  color: #fff;
  display: grid;
  place-items: center;
}
:root[data-theme='dark'] .ff-makeup-check {
  background: var(--nav-active-solid, #8b5cf6);
}
.ff-makeup-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 16px;
  flex-wrap: wrap;
  border-top: 1px solid #f0f0f3;
}
:root[data-theme='dark'] .ff-makeup-foot {
  border-top-color: #2a3140;
}
.ff-makeup-current {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.ff-makeup-current span {
  color: #a1a1aa;
  font-size: 12px;
}
.ff-makeup-current strong {
  color: #18181b;
  font-size: 15px;
  font-weight: 700;
}
:root[data-theme='dark'] .ff-makeup-current strong {
  color: #f4f4f5;
}
.ff-makeup-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}
.ff-makeup-menu {
  position: relative;
}
.ff-makeup-pill {
  height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 12px;
  background: #f4f4f5;
  color: #18181b;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.ff-makeup-pill.is-model {
  max-width: 180px;
  font-weight: 500;
}
.ff-makeup-pill.is-model > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-makeup-pill:hover {
  background: #ececf0;
}
:root[data-theme='dark'] .ff-makeup-pill {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-makeup-drop {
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
.ff-makeup-drop.is-model {
  min-width: 180px;
}
:root[data-theme='dark'] .ff-makeup-drop {
  border-color: #4b5568;
  background: #1e2330;
}
.ff-makeup-drop button {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #27272a;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ff-makeup-drop button.active,
.ff-makeup-drop button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-makeup-drop button {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-makeup-drop button.active,
:root[data-theme='dark'] .ff-makeup-drop button:hover {
  background: #2a3140;
}
.ff-makeup-generate {
  height: 42px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
}
.ff-makeup-generate:hover:not(:disabled) {
  filter: brightness(1.06);
}
.ff-makeup-generate:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}
.ff-makeup-file {
  display: none;
}
.ff-makeup-head :deep(.icon),
.ff-makeup-custom-body :deep(.icon),
.ff-makeup-check :deep(.icon),
.ff-makeup-pill :deep(.icon),
.ff-makeup-drop :deep(.icon),
.ff-makeup-generate :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  flex-shrink: 0;
}
.ff-makeup-head :deep(svg),
.ff-makeup-custom-body :deep(svg),
.ff-makeup-check :deep(svg),
.ff-makeup-pill :deep(svg),
.ff-makeup-drop :deep(svg),
.ff-makeup-generate :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-makeup-generate :deep(svg) {
  stroke: #fff;
  stroke-width: 2.1;
}
@media (max-width: 720px) {
  .ff-makeup-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .ff-makeup-foot {
    flex-direction: column;
    align-items: stretch;
  }
  .ff-makeup-controls {
    margin-left: 0;
    justify-content: flex-end;
  }
}
</style>

<script setup lang="ts">
/**
 * 图片节点 · 旋转弹窗
 * 左侧预览，右侧选择旋转/翻转；确认后输出处理后的图片。
 * 正式环境会再上传服务器保存；当前先本地 canvas 生成结果图。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  IMAGE_ROTATE_ACTIONS,
  type ImageRotateAction,
  type ImageRotatePayload,
} from '@/canvas/rotate'

const props = defineProps<{
  open: boolean
  nodeId: string
  imageUrl: string
}>()

const emit = defineEmits<{
  close: []
  apply: [payload: ImageRotatePayload]
}>()

const { t } = useI18n()
const action = ref<ImageRotateAction>('right90')
const applying = ref(false)
const errorMessage = ref('')

const previewStyle = computed(() => {
  switch (action.value) {
    case 'left90':
      return { transform: 'rotate(-90deg)' }
    case 'right90':
      return { transform: 'rotate(90deg)' }
    case 'rotate180':
      return { transform: 'rotate(180deg)' }
    case 'flipHorizontal':
      return { transform: 'scaleX(-1)' }
    case 'flipVertical':
      return { transform: 'scaleY(-1)' }
    default:
      return {}
  }
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    action.value = 'right90'
    errorMessage.value = ''
    applying.value = false
  },
)

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.crossOrigin = 'anonymous'
    img.src = url
  })
}

async function createRotatedImage(): Promise<string> {
  let temporaryUrl = ''
  try {
    let drawableUrl = props.imageUrl
    if (!drawableUrl.startsWith('data:') && !drawableUrl.startsWith('blob:')) {
      const response = await fetch(props.imageUrl)
      if (!response.ok) throw new Error('fetch failed')
      const blob = await response.blob()
      temporaryUrl = URL.createObjectURL(blob)
      drawableUrl = temporaryUrl
    }
    const image = await loadImage(drawableUrl)
    const width = image.naturalWidth || image.width
    const height = image.naturalHeight || image.height
    const swap = action.value === 'left90' || action.value === 'right90'
    const canvas = document.createElement('canvas')
    canvas.width = swap ? height : width
    canvas.height = swap ? width : height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')

    ctx.translate(canvas.width / 2, canvas.height / 2)
    switch (action.value) {
      case 'left90':
        ctx.rotate(-Math.PI / 2)
        break
      case 'right90':
        ctx.rotate(Math.PI / 2)
        break
      case 'rotate180':
        ctx.rotate(Math.PI)
        break
      case 'flipHorizontal':
        ctx.scale(-1, 1)
        break
      case 'flipVertical':
        ctx.scale(1, -1)
        break
    }
    ctx.drawImage(image, -width / 2, -height / 2, width, height)
    return canvas.toDataURL('image/jpeg', 0.92)
  } finally {
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl)
  }
}

async function onApply() {
  if (applying.value || !props.imageUrl) return
  applying.value = true
  errorMessage.value = ''
  try {
    const rotatedImageUrl = await createRotatedImage()
    emit('apply', {
      nodeId: props.nodeId,
      sourceImageUrl: props.imageUrl,
      rotatedImageUrl,
      action: action.value,
    })
    emit('close')
  } catch {
    errorMessage.value = t('canvas.rotate.failed')
  } finally {
    applying.value = false
  }
}

function onKeydown(ev: KeyboardEvent) {
  if (props.open && ev.key === 'Escape') emit('close')
}

window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-rotate-mask nodrag nopan nowheel"
      role="presentation"
      @mousedown.stop
      @wheel.stop
      @click.self="emit('close')"
    >
      <section
        class="ff-rotate-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.rotate.title')"
        @click.stop
      >
        <header class="ff-rotate-head">
          <div>
            <h2>{{ t('canvas.rotate.title') }}</h2>
            <p>{{ t('canvas.rotate.subtitle') }}</p>
          </div>
          <button type="button" :title="t('common.close')" @click="emit('close')">
            <NavIcon name="close" />
          </button>
        </header>

        <div class="ff-rotate-body">
          <div class="ff-rotate-visual">
            <div class="ff-rotate-stage">
              <img
                v-if="imageUrl"
                :src="imageUrl"
                alt=""
                draggable="false"
                :style="previewStyle"
              />
              <div v-else class="ff-rotate-empty">{{ t('canvas.rotate.noImage') }}</div>
            </div>
          </div>

          <aside class="ff-rotate-controls">
            <h3>{{ t('canvas.rotate.angle') }}</h3>
            <div class="ff-rotate-options">
              <button
                v-for="item in IMAGE_ROTATE_ACTIONS"
                :key="item"
                type="button"
                class="ff-action-chip"
                :class="{ active: action === item }"
                @click="action = item"
              >
                {{ t(`canvas.rotate.actions.${item}`) }}
              </button>
            </div>
            <p class="ff-rotate-help">{{ t('canvas.rotate.help') }}</p>
            <p v-if="errorMessage" class="ff-rotate-error">{{ errorMessage }}</p>
            <div class="ff-rotate-actions">
              <button type="button" class="ff-rotate-reset" @click="action = 'right90'">
                <NavIcon name="rotate" />
                {{ t('canvas.rotate.reset') }}
              </button>
              <button
                type="button"
                class="ff-rotate-apply"
                :disabled="applying || !imageUrl"
                @click="onApply"
              >
                <NavIcon v-if="!applying" name="sendUp" />
                {{ applying ? t('canvas.rotate.applying') : t('canvas.rotate.apply') }}
              </button>
            </div>
          </aside>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-rotate-mask {
  position: fixed;
  inset: 0;
  z-index: 1260;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.34);
  backdrop-filter: blur(4px);
}
.ff-rotate-panel {
  width: min(860px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  border: 1px solid #e8e8ec;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.18);
}
:root[data-theme='dark'] .ff-rotate-panel {
  border-color: #4b5568;
  background: #171b24;
  color: #f4f4f5;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}
.ff-rotate-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px 8px;
}
.ff-rotate-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.ff-rotate-head p {
  margin: 6px 0 0;
  color: #71717a;
  font-size: 12px;
}
:root[data-theme='dark'] .ff-rotate-head p {
  color: #a1a1aa;
}
.ff-rotate-head > button {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #52525b;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-rotate-head > button:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-rotate-head > button {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-rotate-head > button:hover {
  background: #2a3140;
}
.ff-rotate-body {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(240px, 0.85fr);
  gap: 16px;
  padding: 8px 20px 20px;
}
.ff-rotate-visual {
  min-height: 360px;
  border-radius: 16px;
  background: #f4f4f5;
  display: grid;
  place-items: center;
  overflow: hidden;
}
:root[data-theme='dark'] .ff-rotate-visual {
  background: #1e2330;
}
.ff-rotate-stage {
  width: min(100%, 420px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
}
.ff-rotate-stage img {
  max-width: 78%;
  max-height: 78%;
  object-fit: contain;
  border-radius: 10px;
  transition: transform 0.2s ease;
  transform-origin: center center;
}
.ff-rotate-empty {
  color: #a1a1aa;
  font-size: 13px;
}
.ff-rotate-controls {
  display: flex;
  flex-direction: column;
  min-height: 360px;
  padding: 16px;
  border: 1px solid #ececf0;
  border-radius: 16px;
  background: #fafafa;
}
:root[data-theme='dark'] .ff-rotate-controls {
  border-color: #3f4654;
  background: #1e2330;
}
.ff-rotate-controls h3 {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
}
.ff-rotate-options {
  display: grid;
  gap: 8px;
}
.ff-rotate-options .ff-action-chip {
  width: 100%;
  height: 40px;
  border-radius: 11px;
  justify-content: flex-start;
  padding: 0 14px;
}
.ff-rotate-help {
  margin: 14px 2px 0;
  color: #71717a;
  font-size: 12px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-rotate-help {
  color: #a1a1aa;
}
.ff-rotate-error {
  margin: 10px 2px 0;
  color: #dc2626;
  font-size: 12px;
}
.ff-rotate-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 18px;
}
.ff-rotate-reset,
.ff-rotate-apply {
  min-height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  cursor: pointer;
}
.ff-rotate-reset {
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: #52525b;
}
.ff-rotate-reset:hover {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-rotate-reset {
  color: #d4d4d8;
}
:root[data-theme='dark'] .ff-rotate-reset:hover {
  background: #2a3140;
}
.ff-rotate-apply {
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
.ff-rotate-apply:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-rotate-apply:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
  transform: none;
  filter: none;
}
.ff-rotate-head :deep(.icon),
.ff-rotate-reset :deep(.icon),
.ff-rotate-apply :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-rotate-head :deep(svg),
.ff-rotate-reset :deep(svg),
.ff-rotate-apply :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-rotate-apply :deep(svg) {
  stroke: #fff;
  stroke-width: 2.1;
}
@media (max-width: 720px) {
  .ff-rotate-body {
    grid-template-columns: 1fr;
  }
  .ff-rotate-visual,
  .ff-rotate-controls {
    min-height: 280px;
  }
}
</style>

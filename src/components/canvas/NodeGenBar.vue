<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useVueFlow } from '@vue-flow/core'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { CanvasFlowNode, CanvasIncomingRef } from '@/types/canvas'
import { canGenerateKind, getNodeDefinition } from '@/canvas/registry'

const FLOW_ID = 'filmflow-canvas'

const props = defineProps<{
  node: CanvasFlowNode | null
  generating?: boolean
  incomingRefs?: CanvasIncomingRef[]
}>()

const emit = defineEmits<{
  updatePrompt: [value: string]
  updateModel: [value: string]
  updateBody: [value: string]
  generate: []
  removeParam: [edgeId: string]
}>()

const { t } = useI18n()
const { viewport, onNodeDrag, onNodeDragStop, onMove, onMoveEnd } = useVueFlow(FLOW_ID)

const barRef = ref<HTMLElement | null>(null)
const anchor = ref({ top: 0, left: 0, width: 360, visible: false })

let anchorRaf = 0

const models = computed(() =>
  props.node ? (getNodeDefinition(props.node.type)?.models ?? []) : [],
)

const canGenerate = computed(() =>
  props.node ? canGenerateKind(props.node.type) : false,
)

const isTextNode = computed(() => props.node?.type === 'text')

const refs = computed(() => props.incomingRefs ?? [])

const frameHint = computed(() => {
  if (props.node?.type === 'video') return t('canvas.frameHint')
  if (props.node?.type === 'text') return t('canvas.params.hint')
  return ''
})

const costHint = computed(() => {
  if (!props.node) return ''
  if (props.node.type === 'video') return '30'
  if (props.node.type === 'image') return '4'
  if (props.node.type === 'audio') return '10'
  return '1'
})

function chipLabel(refItem: CanvasIncomingRef) {
  if (refItem.kind === 'image') {
    return refItem.title || t('canvas.kind.image')
  }
  const text = refItem.bodyText || refItem.prompt || refItem.title
  if (!text) return t('canvas.kind.text')
  return text.length > 28 ? `${text.slice(0, 28)}…` : text
}

function updateAnchor() {
  const node = props.node
  if (!node || !canGenerate.value) {
    anchor.value = { ...anchor.value, visible: false }
    return
  }

  // 文本全屏编辑时不叠一层生成栏
  if (document.querySelector('.ff-text-fs-mask')) {
    anchor.value = { ...anchor.value, visible: false }
    return
  }

  const el = document.querySelector(
    `.vue-flow__node[data-id="${CSS.escape(node.id)}"]`,
  ) as HTMLElement | null

  if (!el) {
    anchor.value = { ...anchor.value, visible: false }
    return
  }

  const rect = el.getBoundingClientRect()
  const gap = 14
  const width = Math.min(640, window.innerWidth - 16)

  let left = rect.left + rect.width / 2 - width / 2
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8))

  // 始终贴在节点下方，避免盖住上方格式工具栏
  const top = rect.bottom + gap

  const onScreen =
    rect.bottom > 40 &&
    rect.top < window.innerHeight - 40 &&
    rect.right > 40 &&
    rect.left < window.innerWidth - 40

  anchor.value = { top, left, width, visible: onScreen }
}

function scheduleAnchor() {
  if (anchorRaf) return
  anchorRaf = requestAnimationFrame(() => {
    anchorRaf = 0
    updateAnchor()
  })
}

watch(
  () => [
    props.node?.id,
    props.node?.position?.x,
    props.node?.position?.y,
    props.node?.data?.width,
    props.node?.data?.height,
    viewport.value?.x,
    viewport.value?.y,
    viewport.value?.zoom,
    props.incomingRefs?.length,
  ],
  async () => {
    await nextTick()
    scheduleAnchor()
    // 栏出现后用真实高度再校准一次
    requestAnimationFrame(() => scheduleAnchor())
  },
  { flush: 'post' },
)

const offs = [
  onNodeDrag(scheduleAnchor),
  onNodeDragStop(scheduleAnchor),
  onMove(scheduleAnchor),
  onMoveEnd(scheduleAnchor),
]

onMounted(() => {
  scheduleAnchor()
  window.addEventListener('resize', scheduleAnchor)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', scheduleAnchor)
  if (anchorRaf) cancelAnimationFrame(anchorRaf)
  for (const off of offs) {
    if (typeof off === 'function') off()
  }
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="node && canGenerate && anchor.visible"
      ref="barRef"
      class="ff-gen-bar nodrag nopan nowheel"
      :style="{
        top: `${anchor.top}px`,
        left: `${anchor.left}px`,
        width: `${anchor.width}px`,
      }"
      @wheel.stop
      @mousedown.stop
    >
      <div class="ff-gen-body">
        <p v-if="frameHint" class="ff-frame-hint">{{ frameHint }}</p>

        <div v-if="isTextNode && refs.length" class="ff-params">
          <div class="ff-param-chips">
            <div
              v-for="refItem in refs"
              :key="refItem.edgeId"
              class="ff-param-chip"
              :class="`kind-${refItem.kind}`"
            >
              <img
                v-if="refItem.kind === 'image' && refItem.mediaUrl"
                class="ff-param-thumb"
                :src="refItem.mediaUrl"
                alt=""
              />
              <span v-else class="ff-param-ico" aria-hidden="true">
                <NavIcon :name="refItem.kind === 'image' ? 'imageFrame' : 'textLines'" />
              </span>
              <span class="ff-param-text">{{ chipLabel(refItem) }}</span>
              <button
                type="button"
                class="ff-param-x"
                :title="t('canvas.params.remove')"
                @click="emit('removeParam', refItem.edgeId)"
              >
                ×
              </button>
            </div>
          </div>
        </div>

        <textarea
          :value="node.data.prompt"
          rows="2"
          :placeholder="t('canvas.promptPlaceholder')"
          autocomplete="off"
          @mousedown.stop
          @input="emit('updatePrompt', ($event.target as HTMLTextAreaElement).value)"
        />
      </div>
      <div class="ff-gen-foot">
        <select
          :value="node.data.model"
          @change="emit('updateModel', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option>
        </select>
        <span v-if="node.type === 'video'" class="ff-meta">
          {{ node.data.ratio }} · {{ node.data.duration }}s
        </span>
        <span v-else-if="node.type === 'image'" class="ff-meta">{{ node.data.ratio }}</span>
        <span class="ff-cost">{{ costHint }}</span>
        <button
          type="button"
          class="ff-gen-btn"
          :disabled="generating || node.data.status === 'running'"
          @click="emit('generate')"
        >
          {{ node.data.status === 'running' ? t('canvas.generating') : t('canvas.generate') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-gen-bar {
  position: fixed;
  z-index: 1100;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, #0a0c10);
  backdrop-filter: blur(18px);
  box-shadow: 0 16px 40px var(--shadow);
  padding: 12px 14px;
  pointer-events: auto;
  will-change: top, left;
}
.ff-gen-body textarea {
  width: 100%;
  resize: vertical;
  min-height: 56px;
  max-height: 180px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: 1.5;
}
.ff-frame-hint {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text3);
}
.ff-params {
  margin-bottom: 8px;
}
.ff-param-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ff-param-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  border-radius: 10px;
  padding: 4px 6px 4px 4px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  border: 1px solid color-mix(in srgb, var(--border) 90%, transparent);
  font-size: 12px;
  color: var(--text2);
}
.ff-param-thumb {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  object-fit: cover;
  flex-shrink: 0;
}
.ff-param-ico {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--text) 8%, transparent);
  flex-shrink: 0;
  color: var(--text3);
}
.ff-param-ico :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.ff-param-ico :deep(.icon svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
}
.ff-param-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 220px;
}
.ff-param-x {
  border: none;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  line-height: 1;
  padding: 0;
  flex-shrink: 0;
}
.ff-param-x:hover {
  background: rgba(239, 68, 68, 0.16);
  color: #f87171;
}
.ff-gen-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.ff-gen-foot select {
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--text);
  padding: 6px 8px;
  font-size: 12px;
}
.ff-meta,
.ff-cost {
  font-size: 12px;
  color: var(--text2);
}
.ff-cost {
  margin-left: auto;
}
.ff-gen-btn {
  border: none;
  border-radius: 999px;
  padding: 8px 16px;
  cursor: pointer;
  color: #fff;
  background: var(--nav-item-active);
  box-shadow: 0 6px 16px var(--nav-item-shadow);
  font-size: 13px;
}
.ff-gen-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>

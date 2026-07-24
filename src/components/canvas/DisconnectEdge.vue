<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useVueFlow,
  type EdgeProps,
} from '@vue-flow/core'
import NavIcon from '@/components/shared/NavIcon.vue'

const FLOW_ID = 'filmflow-canvas'

defineOptions({ inheritAttrs: false })

const props = defineProps<EdgeProps>()

const { t } = useI18n()
const { removeEdges } = useVueFlow(FLOW_ID)

const bridge = inject<{ selectedNodeId?: Ref<string | null> } | null>('ffCanvas', null)

/** 仅与当前选中模块相连的线才流动 */
const isActive = computed(() => {
  const id = bridge?.selectedNodeId?.value
  if (!id) return false
  return props.source === id || props.target === id
})

const hovered = ref(false)
let leaveTimer: ReturnType<typeof setTimeout> | null = null

const path = computed(() =>
  getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
  }),
)

const edgePath = computed(() => path.value[0])
const labelX = computed(() => path.value[1])
const labelY = computed(() => path.value[2])

const labelStyle = computed(() => ({
  position: 'absolute' as const,
  transform: `translate(-50%, -50%) translate(${labelX.value}px, ${labelY.value}px)`,
  pointerEvents: 'all' as const,
  zIndex: 4,
}))

function clearLeaveTimer() {
  if (!leaveTimer) return
  clearTimeout(leaveTimer)
  leaveTimer = null
}

function onEnter() {
  clearLeaveTimer()
  hovered.value = true
}

function onLeave() {
  clearLeaveTimer()
  leaveTimer = setTimeout(() => {
    leaveTimer = null
    hovered.value = false
  }, 120)
}

function onCut(ev: MouseEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  removeEdges([props.id])
}

onBeforeUnmount(() => {
  clearLeaveTimer()
})
</script>

<template>
  <g
    class="ff-disconnect-edge"
    :class="{ hovered, active: isActive }"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
  >
    <path class="ff-edge-base" :d="edgePath" fill="none" />
    <path v-if="isActive" class="ff-edge-flow" :d="edgePath" fill="none" />
    <BaseEdge
      :id="id"
      :path="edgePath"
      :marker-end="markerEnd"
      :style="{ stroke: 'transparent', strokeWidth: 1 }"
      :interaction-width="28"
    />
  </g>

  <EdgeLabelRenderer>
    <div
      v-show="hovered"
      class="ff-edge-cut-wrap nodrag nopan"
      :style="labelStyle"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
    >
      <button
        type="button"
        class="ff-edge-cut"
        :title="t('canvas.disconnectEdge')"
        :aria-label="t('canvas.disconnectEdge')"
        @click="onCut"
        @mousedown.stop
        @pointerdown.stop
      >
        <NavIcon name="scissors" />
      </button>
    </div>
  </EdgeLabelRenderer>
</template>

<style scoped>
/* 与加号共用主题色令牌 */
.ff-disconnect-edge {
  --ff-theme: var(--nav-active-solid);
}

/* 默认：灰色静态线 */
.ff-edge-base {
  stroke: rgba(148, 163, 184, 0.55);
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ff-disconnect-edge.hovered .ff-edge-base,
.ff-disconnect-edge.active .ff-edge-base {
  stroke: color-mix(in srgb, var(--ff-theme) 35%, rgba(148, 163, 184, 0.55));
  stroke-width: 2;
}

/* 选中关联：主题色流动段（与加号同色） */
.ff-edge-flow {
  stroke: var(--ff-theme);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 6 16;
  animation: ff-edge-flow 0.9s linear infinite;
  pointer-events: none;
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--ff-theme) 60%, transparent));
}

.ff-disconnect-edge.hovered.active .ff-edge-flow {
  stroke-width: 2.75;
  animation-duration: 0.7s;
}

@keyframes ff-edge-flow {
  to {
    stroke-dashoffset: -22;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ff-edge-flow {
    animation: none;
    stroke-dasharray: 8 10;
    opacity: 0.9;
  }
}

.ff-edge-cut-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.ff-edge-cut {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
  background: color-mix(in srgb, var(--bg) 92%, white);
  color: var(--text2);
  box-shadow: 0 6px 18px var(--shadow);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  transition: background 0.15s, color 0.15s, border-color 0.15s, transform 0.15s;
}

.ff-edge-cut :deep(svg) {
  width: 14px;
  height: 14px;
}

.ff-edge-cut:hover {
  background: rgba(239, 68, 68, 0.12);
  border-color: color-mix(in srgb, #f87171 55%, var(--border));
  color: #ef4444;
  transform: scale(1.06);
}
</style>

import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
} from 'vue'
import { useVueFlow } from '@vue-flow/core'
import { CANVAS_FLOAT_GAP, FF_RESIZING_CLASS } from '@/canvas/floatLayout'

const FLOW_ID = 'filmflow-canvas'
const FLOW_ROOT = '.ff-flow'

function flowRootRect() {
  return (
    (document.querySelector(`${FLOW_ROOT} .vue-flow__viewport`) as HTMLElement | null) ??
    (document.querySelector(FLOW_ROOT) as HTMLElement | null)
  )?.getBoundingClientRect() ?? null
}

/**
 * 多选浮动栏锚点：相对选中节点包围盒顶部中心。
 */
export function useSelectionFloatAnchor(options: {
  nodeIds: Ref<string[]>
  enabled: Ref<boolean>
  extraDeps?: Ref<unknown>
}) {
  const flow = useVueFlow(FLOW_ID)
  const anchor = ref({ top: 0, left: 0, visible: false })
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  const offs: Array<(() => void) | undefined | void> = []

  function updateAnchor() {
    if (!options.enabled.value || options.nodeIds.value.length < 2) {
      anchor.value = { ...anchor.value, visible: false }
      return false
    }
    if (document.body.classList.contains(FF_RESIZING_CLASS)) return anchor.value.visible

    const vp = flow.viewport.value
    const root = flowRootRect()
    if (!vp || !root) {
      anchor.value = { ...anchor.value, visible: false }
      return false
    }

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let count = 0

    for (const id of options.nodeIds.value) {
      const node = flow.findNode(id)
      if (!node) continue
      const data = node.data as { width?: number; height?: number } | undefined
      const w = node.dimensions?.width ?? data?.width ?? 280
      const h = node.dimensions?.height ?? data?.height ?? 280
      minX = Math.min(minX, node.position.x)
      minY = Math.min(minY, node.position.y)
      maxX = Math.max(maxX, node.position.x + w)
      maxY = Math.max(maxY, node.position.y + h)
      count += 1
    }

    if (count < 2 || !Number.isFinite(minX)) {
      anchor.value = { ...anchor.value, visible: false }
      return false
    }

    const zoom = vp.zoom
    const left = root.left + vp.x + ((minX + maxX) / 2) * zoom
    const top = root.top + vp.y + minY * zoom
    const onScreen =
      top < window.innerHeight &&
      top > -80 &&
      left > -40 &&
      left < window.innerWidth + 40

    anchor.value = { top, left, visible: onScreen }
    return onScreen
  }

  function scheduleRetry() {
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (!updateAnchor()) {
        void nextTick(() => updateAnchor())
      }
    }, 48)
  }

  function bind() {
    offs.push(flow.onViewportChangeEnd(() => updateAnchor()))
    offs.push(flow.onViewportChange(() => updateAnchor()))
    offs.push(flow.onNodeDrag(() => updateAnchor()))
    offs.push(flow.onNodeDragStop(() => updateAnchor()))
    window.addEventListener('resize', updateAnchor)
    window.addEventListener('scroll', updateAnchor, true)
  }

  function unbind() {
    for (const off of offs) off?.()
    offs.length = 0
    window.removeEventListener('resize', updateAnchor)
    window.removeEventListener('scroll', updateAnchor, true)
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  onMounted(() => {
    bind()
    scheduleRetry()
  })
  onBeforeUnmount(unbind)

  watch(
    [options.nodeIds, options.enabled, () => options.extraDeps?.value],
    () => {
      void nextTick(() => {
        if (!updateAnchor()) scheduleRetry()
      })
    },
    { immediate: true, deep: true },
  )

  return { anchor, CANVAS_FLOAT_GAP, updateAnchor }
}

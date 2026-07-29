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

export type FloatAnchorSide = 'above' | 'below'

export interface UseNodeFloatAnchorOptions {
  nodeId: Ref<string | null | undefined>
  enabled: Ref<boolean>
  side: FloatAnchorSide
  hideWhenMasks?: string[]
  extraDeps?: Ref<unknown>
}

function findNodeElement(nodeId: string): HTMLElement | null {
  const escaped = CSS.escape(nodeId)
  const selectors = [
    `.vue-flow__node[data-id="${escaped}"]`,
    `.vue-flow__node[id="${escaped}"]`,
    `${FLOW_ROOT} [data-id="${escaped}"]`,
    `${FLOW_ROOT} .vue-flow__node[data-id="${escaped}"]`,
  ]
  for (const sel of selectors) {
    const el = document.querySelector(sel) as HTMLElement | null
    if (el) return el
  }
  return null
}

function isMaskOpen(sel: string) {
  const el = document.querySelector(sel) as HTMLElement | null
  if (!el) return false
  const style = getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  if (Number(style.opacity) < 0.01) return false
  const r = el.getBoundingClientRect()
  return r.width > 2 && r.height > 2
}

function flowRootRect() {
  return (
    (document.querySelector(`${FLOW_ROOT} .vue-flow__viewport`) as HTMLElement | null) ??
    (document.querySelector(FLOW_ROOT) as HTMLElement | null)
  )?.getBoundingClientRect() ?? null
}

/**
 * 浮动栏相对节点定位（选中态最多 1～2 个实例共用）。
 * DOM 测不到时回退到 Vue Flow 坐标换算，避免 only-render-visible-elements 导致编辑栏消失。
 */
export function useNodeFloatAnchor(options: UseNodeFloatAnchorOptions) {
  const flow = useVueFlow(FLOW_ID)
  const anchor = ref({ top: 0, left: 0, visible: false })
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  const offs: Array<(() => void) | undefined | void> = []

  function updateFromFlowCoords(nodeId: string): boolean {
    const node = flow.findNode(nodeId)
    const vp = flow.viewport.value
    const root = flowRootRect()
    if (!node || !vp || !root) return false

    const data = node.data as { width?: number; height?: number } | undefined
    const w = node.dimensions?.width ?? data?.width ?? 280
    const h = node.dimensions?.height ?? data?.height ?? 280
    const zoom = vp.zoom

    const left = root.left + vp.x + node.position.x * zoom + (w * zoom) / 2
    const top =
      root.top +
      vp.y +
      node.position.y * zoom +
      (options.side === 'below' ? h * zoom + CANVAS_FLOAT_GAP : 0)

    anchor.value = { top, left, visible: true }
    return true
  }

  function updateAnchor() {
    if (!options.enabled.value || !options.nodeId.value) {
      anchor.value = { ...anchor.value, visible: false }
      return false
    }
    if (document.body.classList.contains(FF_RESIZING_CLASS)) return anchor.value.visible

    const masks = options.hideWhenMasks ?? ['.ff-text-fs-mask', '.ff-image-fs-mask']
    for (const sel of masks) {
      if (isMaskOpen(sel)) {
        anchor.value = { ...anchor.value, visible: false }
        return false
      }
    }

    const nodeId = options.nodeId.value
    const el = findNodeElement(nodeId)

    if (el) {
      const rect = el.getBoundingClientRect()
      if (rect.width >= 2 && rect.height >= 2) {
        const left = rect.left + rect.width / 2
        const top =
          options.side === 'below' ? rect.bottom + CANVAS_FLOAT_GAP : rect.top
        const onScreen =
          rect.bottom > 0 &&
          rect.top < window.innerHeight &&
          rect.right > 0 &&
          rect.left < window.innerWidth
        anchor.value = { top, left, visible: onScreen }
        return onScreen
      }
    }

    return updateFromFlowCoords(nodeId)
  }

  function clearRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  function scheduleAnchor(retries = 12) {
    clearRetry()
    const tick = (left: number) => {
      requestAnimationFrame(() => {
        const ok = updateAnchor()
        if (ok || left <= 0 || !options.enabled.value) return
        if (left > 1) {
          tick(left - 1)
        } else {
          retryTimer = setTimeout(() => {
            retryTimer = null
            if (!options.enabled.value) return
            if (!updateAnchor()) scheduleAnchor(8)
          }, 50)
        }
      })
    }
    void nextTick(() => tick(retries))
  }

  watch(
    () =>
      [
        options.nodeId.value,
        options.enabled.value,
        flow.viewport.value?.x,
        flow.viewport.value?.y,
        flow.viewport.value?.zoom,
        options.extraDeps?.value,
      ] as const,
    () => {
      if (!options.enabled.value) {
        clearRetry()
        anchor.value = { ...anchor.value, visible: false }
        return
      }
      scheduleAnchor(12)
    },
    { flush: 'post', immediate: true },
  )

  let resizeObs: ResizeObserver | null = null

  function bindResizeObs() {
    resizeObs?.disconnect()
    resizeObs = null
    const id = options.nodeId.value
    if (!id || !options.enabled.value) return
    const el = findNodeElement(id)
    if (!el) return
    resizeObs = new ResizeObserver(() => {
      if (document.body.classList.contains(FF_RESIZING_CLASS)) return
      updateAnchor()
    })
    resizeObs.observe(el)
  }

  watch(
    () => [options.nodeId.value, options.enabled.value] as const,
    () => {
      void nextTick(() => bindResizeObs())
    },
    { flush: 'post', immediate: true },
  )

  const onWinResize = () => scheduleAnchor(4)
  const onNodeResized = () => scheduleAnchor(4)

  function bindFlow(fn: unknown, handler: () => void) {
    if (typeof fn !== 'function') return
    const off = fn.call(flow, handler)
    if (typeof off === 'function') offs.push(off)
  }

  onMounted(() => {
    scheduleAnchor(12)
    bindResizeObs()
    window.addEventListener('resize', onWinResize)
    window.addEventListener('ff-node-resized', onNodeResized)
    bindFlow(flow.onNodeDrag, () => scheduleAnchor(4))
    bindFlow(flow.onNodeDragStop, () => scheduleAnchor(4))
    bindFlow(flow.onMove, () => scheduleAnchor(2))
    bindFlow(flow.onMoveEnd, () => scheduleAnchor(4))
  })

  onBeforeUnmount(() => {
    clearRetry()
    window.removeEventListener('resize', onWinResize)
    window.removeEventListener('ff-node-resized', onNodeResized)
    resizeObs?.disconnect()
    resizeObs = null
    for (const off of offs) {
      if (typeof off === 'function') off()
    }
  })

  return { anchor, scheduleAnchor, updateAnchor }
}

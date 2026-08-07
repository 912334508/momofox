import { ref } from 'vue'

/** 画布小地图开关 — 默认关闭，由底栏定位按钮切换 */
const minimapOpen = ref(false)

export function useCanvasMinimap() {
  function toggleMinimap() {
    minimapOpen.value = !minimapOpen.value
  }

  function closeMinimap() {
    minimapOpen.value = false
  }

  return {
    minimapOpen,
    toggleMinimap,
    closeMinimap,
  }
}

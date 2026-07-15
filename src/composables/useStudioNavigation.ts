import { ref } from 'vue'
import type { StudioPanelId } from '@/types'

/** 创作工作台导航项（文案走 i18n：studio.*） */
export const STUDIO_NAV: { id: StudioPanelId; icon: string }[] = [
  { id: 'projects', icon: 'projects' },
  { id: 'assets', icon: 'assets' },
]

/**
 * 创作工作台面板导航
 * 管理「项目库 / 资产库」选中态与进出场动画
 */
export function useStudioNavigation() {
  const currentPanel = ref<StudioPanelId>('projects')
  const exitingPanel = ref<StudioPanelId | null>(null)
  const enteringPanel = ref<StudioPanelId | null>(null)
  const bounceIconId = ref<StudioPanelId | null>(null)

  function switchPanel(id: StudioPanelId) {
    if (id === currentPanel.value) return

    exitingPanel.value = currentPanel.value
    enteringPanel.value = id
    currentPanel.value = id
    bounceIconId.value = id

    setTimeout(() => {
      exitingPanel.value = null
      enteringPanel.value = null
      bounceIconId.value = null
    }, 560)
  }

  function panelClass(id: StudioPanelId) {
    const isCurrent = currentPanel.value === id
    const isExiting = exitingPanel.value === id
    const isEntering = enteringPanel.value === id

    return {
      active: isCurrent && !isExiting,
      'exit-left': isExiting,
      'enter-right': isEntering,
    }
  }

  return {
    currentPanel,
    bounceIconId,
    switchPanel,
    panelClass,
  }
}

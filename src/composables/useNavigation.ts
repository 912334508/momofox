import { ref, computed, watch, nextTick, type Ref } from 'vue'
import type { PanelId, NavItem } from '@/types'

/**
 * 面板导航 composable
 * 管理侧边栏选中态、面板切换动画、导航列表居中滚动
 */
export function useNavigation(navItems: Ref<NavItem[]>) {
  const currentPanel = ref<PanelId>('create')
  const exitingPanel = ref<PanelId | null>(null)
  const enteringPanel = ref<PanelId | null>(null)
  const bounceIconId = ref<PanelId | null>(null)
  const navListRef = ref<HTMLElement | null>(null)

  /** 主导航（排除 profile，profile 在底部单独渲染） */
  const mainNav = computed(() => navItems.value.filter((n) => n.id !== 'profile'))

  /** 切换面板，触发进出场动画 */
  function switchPanel(id: PanelId) {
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

    nextTick(() => scrollNavToCenter(id))
  }

  /** 将当前导航项滚动到列表可视区域中央 */
  function scrollNavToCenter(id: PanelId) {
    const list = navListRef.value
    if (!list) return

    const idx = mainNav.value.findIndex((n) => n.id === id)
    if (idx < 0) return

    const items = list.querySelectorAll('.nav-item')
    const item = items[idx] as HTMLElement | undefined
    if (!item) return

    const listH = list.clientHeight
    const itemTop = item.offsetTop
    const itemH = item.offsetHeight
    const target = itemTop - listH / 2 + itemH / 2
    const maxScroll = list.scrollHeight - listH
    list.scrollTo({ top: Math.max(0, Math.min(target, maxScroll)), behavior: 'smooth' })
  }

  /** 判断面板 CSS 状态类 */
  function panelClass(id: PanelId) {
    const isCurrent = currentPanel.value === id
    const isExiting = exitingPanel.value === id
    const isEntering = enteringPanel.value === id

    return {
      active: isCurrent && !isExiting,
      'exit-left': isExiting,
      'enter-right': isEntering,
    }
  }

  watch(currentPanel, (id) => nextTick(() => scrollNavToCenter(id)))

  return {
    currentPanel,
    mainNav,
    navListRef,
    bounceIconId,
    switchPanel,
    scrollNavToCenter,
    panelClass,
  }
}

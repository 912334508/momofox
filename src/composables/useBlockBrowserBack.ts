import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'

/**
 * 首页拦截浏览器后退（地址栏左侧箭头），但不压栈，避免禁用前进（右侧箭头）。
 */
export function useBlockBrowserBack(routeName = 'home') {
  const router = useRouter()
  let popFromHistory = false

  const onPopState = () => {
    popFromHistory = true
  }

  const removeGuard = router.beforeEach((to, from) => {
    if (!popFromHistory) return true
    popFromHistory = false
    if (from.name === routeName && to.name !== routeName) {
      return false
    }
    return true
  })

  onMounted(() => {
    window.addEventListener('popstate', onPopState, true)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('popstate', onPopState, true)
    removeGuard()
  })
}

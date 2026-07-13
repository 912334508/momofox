import { computed, watch, onMounted } from 'vue'
import { useStorage } from '@vueuse/core'
import type { ThemeMode } from '@/types'

/**
 * 主题切换 composable
 * - 持久化到 localStorage
 * - 支持涟漪动画切换
 * - 默认浅色主题
 */
export function useTheme() {
  const theme = useStorage<ThemeMode>('ai-film-theme', 'light')

  /** 当前是否为暗色模式 */
  const isDark = computed(() => theme.value === 'dark')

  /** 主题切换按钮应显示的图标 key */
  const themeIconKey = computed(() => (isDark.value ? 'theme' : 'themeDark'))

  /** 同步 data-theme 到 html 根元素 */
  function applyTheme(mode: ThemeMode) {
    document.documentElement.dataset.theme = mode
  }

  watch(theme, (mode) => applyTheme(mode), { immediate: true })

  /**
   * 带涟漪动画的主题切换
   * @param x 点击位置 X（用于涟漪中心）
   * @param y 点击位置 Y
   */
  function toggleTheme(x: number, y: number) {
    const newTheme: ThemeMode = isDark.value ? 'light' : 'dark'
    const ripple = document.createElement('div')
    ripple.className = 'theme-ripple'
    ripple.style.left = `${x}px`
    ripple.style.top = `${y}px`
    ripple.style.width = '0'
    ripple.style.height = '0'
    ripple.style.background = newTheme === 'light' ? '#F1F5F9' : '#090A0F'
    document.body.appendChild(ripple)

    const maxDim = Math.hypot(window.innerWidth, window.innerHeight) * 2
    ripple
      .animate(
        [
          { width: '0', height: '0', opacity: '1' },
          { width: `${maxDim}px`, height: `${maxDim}px`, opacity: '1' },
        ],
        { duration: 700, easing: 'cubic-bezier(0.4,0,0.2,1)' },
      )
      .onfinish = () => {
        theme.value = newTheme
        ripple.remove()
      }
  }

  onMounted(() => applyTheme(theme.value))

  return { theme, isDark, themeIconKey, toggleTheme }
}

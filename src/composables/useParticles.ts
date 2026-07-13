import { onMounted, onUnmounted, type Ref } from 'vue'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  a: number
}

/**
 * 背景粒子动画 composable
 * 与原型 canvas 粒子效果一致
 */
export function useParticles(canvasRef: Ref<HTMLCanvasElement | null>) {
  let particles: Particle[] = []
  let animId = 0
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function particleCount() {
    return Math.min(160, Math.max(80, Math.floor((window.innerWidth * window.innerHeight) / 11000)))
  }

  function getParticleColor() {
    return (
      getComputedStyle(document.documentElement).getPropertyValue('--particle').trim() ||
      'rgba(99,102,241,0.5)'
    )
  }

  function tintAlpha(color: string, alpha: number) {
    if (color.startsWith('rgba')) return color.replace(/[\d.]+\)$/, `${alpha})`)
    if (color.startsWith('rgb')) return color.replace('rgb', 'rgba').replace(')', `,${alpha})`)
    return color
  }

  function initParticles() {
    const canvas = canvasRef.value
    if (!canvas) return
    particles = Array.from({ length: particleCount() }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 2 + 0.5,
      a: Math.random() * 0.5 + 0.35,
    }))
  }

  function resize() {
    const canvas = canvasRef.value
    if (!canvas) return
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    initParticles()
  }

  function draw() {
    const canvas = canvasRef.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const col = getParticleColor()
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    particles.forEach((p) => {
      if (!reduceMotion) {
        p.x += p.vx
        p.y += p.vy
        if (p.x < 0) p.x = canvas.width
        if (p.x > canvas.width) p.x = 0
        if (p.y < 0) p.y = canvas.height
        if (p.y > canvas.height) p.y = 0
      }
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fillStyle = tintAlpha(col, p.a)
      ctx.fill()
    })

    animId = requestAnimationFrame(draw)
  }

  onMounted(() => {
    resize()
    draw()
    window.addEventListener('resize', resize)
  })

  onUnmounted(() => {
    cancelAnimationFrame(animId)
    window.removeEventListener('resize', resize)
  })
}

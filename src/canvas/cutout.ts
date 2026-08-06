/**
 * 研发阶段：本地简易抠图预览（椭圆软边遮罩 → 透明 PNG）。
 * 正式环境由服务端返回真实抠图结果。
 */
export async function createMockCutoutImage(imageUrl: string): Promise<string> {
  let temporaryUrl = ''
  try {
    let drawableUrl = imageUrl
    if (!drawableUrl.startsWith('data:') && !drawableUrl.startsWith('blob:')) {
      const response = await fetch(imageUrl)
      if (!response.ok) throw new Error('fetch failed')
      const blob = await response.blob()
      temporaryUrl = URL.createObjectURL(blob)
      drawableUrl = temporaryUrl
    }

    const image = await loadImage(drawableUrl)
    const width = image.naturalWidth || image.width
    const height = image.naturalHeight || image.height
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas unavailable')

    ctx.drawImage(image, 0, 0, width, height)

    const gradient = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.22,
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.48,
    )
    gradient.addColorStop(0, 'rgba(0,0,0,1)')
    gradient.addColorStop(0.72, 'rgba(0,0,0,0.92)')
    gradient.addColorStop(1, 'rgba(0,0,0,0)')

    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'

    return canvas.toDataURL('image/png')
  } finally {
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl)
  }
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.crossOrigin = 'anonymous'
    img.src = url
  })
}

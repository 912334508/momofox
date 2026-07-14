/**
 * 数字格式化工具
 * 将大数字转为中文「万/千」单位显示
 */

/** 点击量格式化：4200 → 4.2千，18000 → 1.8万 */
export function formatClicks(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}千`
  return String(n)
}

/** 点赞数格式化 */
export function formatLikes(n: number): string {
  return formatClicks(n)
}

/** 日期格式化：2026-07-12 → 7月12日 */
export function formatDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

/** 相对时间：用于项目库「最近编辑」 */
export function formatRelativeTime(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr

  const diffMs = Date.now() - d.getTime()
  const min = Math.floor(diffMs / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`

  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour} 小时前`

  const day = Math.floor(hour / 24)
  if (day < 7) return `${day} 天前`

  return `${d.getMonth() + 1}月${d.getDate()}日`
}

/** 用量百分比（用于环形图 stroke-dashoffset） */
export function usagePercent(used: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((used / total) * 100)
}

/** 环形图 SVG stroke-dashoffset，周长 264 */
export function doughnutOffset(used: number, total: number): number {
  const circumference = 264
  const pct = usagePercent(used, total)
  return circumference - (circumference * pct) / 100
}

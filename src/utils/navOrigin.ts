import type { LocationQuery, LocationQueryRaw, RouteLocationRaw } from 'vue-router'

/** 创作页从哪进来：首页入口 vs 项目库 */
export type NavOrigin = 'home' | 'studio'

export function readNavOrigin(query: LocationQuery | LocationQueryRaw): NavOrigin {
  return query.origin === 'home' ? 'home' : 'studio'
}

export function mergeOrigin(query: LocationQueryRaw, origin: NavOrigin): LocationQueryRaw {
  if (origin === 'home') return { ...query, origin: 'home' }
  const next = { ...query }
  delete next.origin
  return next
}

export function originBackLocation(
  origin: NavOrigin,
  studioMode?: 'pipeline' | 'canvas',
): RouteLocationRaw {
  if (origin === 'home') return { name: 'home' }
  return {
    name: 'studio',
    query: studioMode ? { mode: studioMode } : {},
  }
}

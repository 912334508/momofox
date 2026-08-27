/**
 * API 客户端配置
 * 后期对接真实 API 时，只需修改 baseURL 与认证逻辑
 */
export const API_CONFIG = {
  /** 原型分支固定走本地 mock，不读 .env 里残留的对接地址 */
  baseURL: '',
  useMock: true,
  /** 请求超时（毫秒） */
  timeout: 15000,
}

/**
 * 通用 HTTP 请求封装
 * 对接 API 后统一走此入口，便于拦截器、错误处理
 */
export async function apiRequest<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_CONFIG.baseURL}${endpoint}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), API_CONFIG.timeout)
  const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...options?.headers,
      },
    })
    if (!res.ok) throw new Error(`API Error: ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

/** 模拟网络延迟，使 mock 加载更接近真实体验 */
export function mockDelay<T>(data: T, ms = 120): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms))
}

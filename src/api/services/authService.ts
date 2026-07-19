import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type { AuthSession, PhoneAuthPayload, SendSmsCodePayload } from '@/types'

const TOKEN_KEY = 'ai-film-token'
const PHONE_KEY = 'ai-film-phone'

/** 鉴权服务 — 手机号验证码登录 / 注册 */
export const authService = {
  async sendSmsCode(payload: SendSmsCodePayload): Promise<{ ok: true; cooldown: number }> {
    if (API_CONFIG.useMock) {
      await mockDelay(null, 480)
      return { ok: true, cooldown: 60 }
    }
    return apiRequest('/auth/sms/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async loginOrRegister(payload: PhoneAuthPayload): Promise<AuthSession> {
    if (API_CONFIG.useMock) {
      await mockDelay(null, 640)
      if (!/^\d{6}$/.test(payload.code)) {
        throw new Error('INVALID_CODE')
      }
      const session: AuthSession = {
        token: `mock_${payload.phone}_${Date.now()}`,
        phone: payload.phone,
        isNewUser: payload.mode === 'register',
      }
      this.persistSession(session)
      return session
    }
    const session = await apiRequest<AuthSession>('/auth/phone', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    this.persistSession(session)
    return session
  },

  persistSession(session: AuthSession) {
    localStorage.setItem(TOKEN_KEY, session.token)
    localStorage.setItem(PHONE_KEY, session.phone)
  },

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  },

  getPhone(): string | null {
    return localStorage.getItem(PHONE_KEY)
  },

  isLoggedIn(): boolean {
    return Boolean(this.getToken())
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(PHONE_KEY)
  },
}

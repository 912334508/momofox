import { API_CONFIG, apiRequest, mockDelay } from '../client'
import type {
  InviteeFilter,
  InviteeRecord,
  ReferralConvertPayload,
  ReferralConvertResult,
  ReferralLedgerItem,
  ReferralMockData,
  ReferralSummary,
  ReferralWithdrawPayload,
  ReferralWithdrawResult,
  WithdrawRequest,
} from '@/types'
import referralData from '@/data/mock/referral.json'

const REFERRAL_STORAGE_KEY = 'filmflow_referral_state_v3'
const BOUND_INVITE_KEY = 'filmflow_bound_invite_code'

type ReferralState = {
  availablePoints: number
  pendingPoints: number
  convertedPoints: number
  withdrawnYuan: number
  ledger: ReferralLedgerItem[]
  withdrawals: WithdrawRequest[]
}

function cloneMock(): ReferralMockData {
  return structuredClone(referralData as ReferralMockData)
}

function readState(): ReferralState | null {
  try {
    const raw = localStorage.getItem(REFERRAL_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as ReferralState
  } catch {
    return null
  }
}

function writeState(state: ReferralState) {
  localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(state))
}

function ensureState(): ReferralState {
  const existing = readState()
  if (existing) return existing
  const base = cloneMock()
  const state: ReferralState = {
    availablePoints: base.summary.availablePoints,
    pendingPoints: base.summary.pendingPoints,
    convertedPoints: base.summary.convertedPoints,
    withdrawnYuan: base.summary.withdrawnYuan,
    ledger: base.ledger,
    withdrawals: base.withdrawals,
  }
  writeState(state)
  return state
}

function buildSummary(): ReferralSummary {
  const base = cloneMock().summary
  const state = ensureState()
  return {
    ...base,
    availablePoints: state.availablePoints,
    pendingPoints: state.pendingPoints,
    convertedPoints: state.convertedPoints,
    withdrawnYuan: state.withdrawnYuan,
  }
}

function maskAccount(account: string) {
  const digits = account.replace(/\s/g, '')
  if (/^1\d{10}$/.test(digits)) return `${digits.slice(0, 3)}****${digits.slice(-4)}`
  if (digits.includes('@')) {
    const [name, domain] = digits.split('@')
    return `${name.slice(0, 2)}***@${domain}`
  }
  return `${digits.slice(0, 2)}****`
}

function maskName(name: string) {
  const trimmed = name.trim()
  if (!trimmed) return '*'
  return `${trimmed[0]}*`
}

function nowIso() {
  return new Date().toISOString()
}

/** 推广 / 邀请奖励服务 */
export const referralService = {
  async getSummary(): Promise<ReferralSummary> {
    if (API_CONFIG.useMock) return mockDelay(buildSummary())
    return apiRequest<ReferralSummary>('/referral/summary')
  },

  async listInvitees(filter: InviteeFilter = 'all'): Promise<InviteeRecord[]> {
    if (API_CONFIG.useMock) {
      const list = cloneMock().invitees
      const filtered =
        filter === 'all'
          ? list
          : filter === 'registered'
            ? list.filter((i) => i.status === 'registered')
            : list.filter((i) => i.status === 'active')
      return mockDelay(filtered)
    }
    return apiRequest<InviteeRecord[]>(`/referral/invitees?filter=${filter}`)
  },

  async listLedger(): Promise<ReferralLedgerItem[]> {
    if (API_CONFIG.useMock) {
      const state = ensureState()
      return mockDelay([...state.ledger].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)))
    }
    return apiRequest<ReferralLedgerItem[]>('/referral/ledger')
  },

  async listWithdrawals(): Promise<WithdrawRequest[]> {
    if (API_CONFIG.useMock) {
      const state = ensureState()
      return mockDelay(
        [...state.withdrawals].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      )
    }
    return apiRequest<WithdrawRequest[]>('/referral/withdrawals')
  },

  async convert(payload: ReferralConvertPayload): Promise<ReferralConvertResult> {
    if (API_CONFIG.useMock) {
      const summary = buildSummary()
      const points = Math.floor(payload.points)
      if (!Number.isFinite(points) || points <= 0) throw new Error('INVALID_POINTS')
      if (points > summary.availablePoints) throw new Error('INSUFFICIENT_POINTS')

      const granted = Math.floor(points * summary.rules.convertRate)
      const state = ensureState()
      state.availablePoints -= points
      state.convertedPoints += granted
      state.ledger.unshift({
        id: `ldg_${Date.now()}`,
        type: 'convert',
        points: -points,
        amountYuan: null,
        noteKey: 'convertCreative',
        createdAt: nowIso(),
      })
      writeState(state)
      return mockDelay(
        {
          convertedPoints: points,
          availablePoints: state.availablePoints,
          creativePointsGranted: granted,
        },
        280,
      )
    }
    return apiRequest<ReferralConvertResult>('/referral/convert', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async withdraw(payload: ReferralWithdrawPayload): Promise<ReferralWithdrawResult> {
    if (API_CONFIG.useMock) {
      const summary = buildSummary()
      const points = Math.floor(payload.points)
      const { rules } = summary
      const minPoints = rules.minWithdrawYuan * rules.pointsPerYuan
      if (!Number.isFinite(points) || points < minPoints) throw new Error('BELOW_MIN')
      if (points > summary.availablePoints) throw new Error('INSUFFICIENT_POINTS')
      if (!payload.realName.trim() || !payload.account.trim() || !payload.idNumber.trim()) {
        throw new Error('INVALID_KYC')
      }

      const amountYuan = points / rules.pointsPerYuan
      const feeYuan = Math.round(amountYuan * rules.withdrawFeeRate * 100) / 100
      const state = ensureState()
      state.availablePoints -= points
      state.withdrawnYuan += amountYuan - feeYuan

      const request: WithdrawRequest = {
        id: `wd_${Date.now()}`,
        points,
        amountYuan: amountYuan - feeYuan,
        feeYuan,
        channel: 'alipay',
        accountMasked: maskAccount(payload.account),
        realNameMasked: maskName(payload.realName),
        status: 'reviewing',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }
      state.withdrawals.unshift(request)
      state.ledger.unshift({
        id: `ldg_${Date.now()}`,
        type: 'withdraw',
        points: -points,
        amountYuan: request.amountYuan,
        noteKey: 'withdrawSubmit',
        createdAt: nowIso(),
      })
      writeState(state)
      return mockDelay({ request, availablePoints: state.availablePoints }, 360)
    }
    return apiRequest<ReferralWithdrawResult>('/referral/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  /** 注册页绑定邀请码（本机演示） */
  bindInviteCode(code: string) {
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) return
    localStorage.setItem(BOUND_INVITE_KEY, trimmed)
  },

  getBoundInviteCode(): string | null {
    return localStorage.getItem(BOUND_INVITE_KEY)
  },
}

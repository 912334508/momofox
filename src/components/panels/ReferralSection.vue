<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocale } from '@/composables/useLocale'
import { LOCALE_BCP47 } from '@/i18n'
import { referralService } from '@/api'
import type {
  InviteeRecord,
  ReferralLedgerItem,
  ReferralSummary,
  WithdrawRequest,
  WithdrawStatus,
} from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

type ReferralTab = 'overview' | 'invitees' | 'withdrawals'

/** 兑换 / 提现统一记录 */
type CashoutRecord = {
  id: string
  kind: 'convert' | 'alipay'
  points: number
  /** 提现金额；兑换为兑入创作积分数 */
  amount: number
  status?: WithdrawStatus
  accountMasked?: string
  realNameMasked?: string
  createdAt: string
}

const { t } = useI18n()
const { locale } = useLocale()

const loading = ref(true)
const summary = ref<ReferralSummary | null>(null)
const invitees = ref<InviteeRecord[]>([])
const ledger = ref<ReferralLedgerItem[]>([])
const withdrawals = ref<WithdrawRequest[]>([])
const activeTab = ref<ReferralTab>('overview')
const copyTip = ref('')
const actionTip = ref('')

const convertOpen = ref(false)
const withdrawOpen = ref(false)
const convertPoints = ref('')
const convertSubmitting = ref(false)
const convertError = ref('')

const withdrawPoints = ref('')
const withdrawRealName = ref('')
const withdrawAccount = ref('')
const withdrawIdNumber = ref('')
const withdrawSubmitting = ref(false)
const withdrawError = ref('')

const mainTabs: { id: ReferralTab; labelKey: string }[] = [
  { id: 'overview', labelKey: 'profile.referral.tabs.overview' },
  { id: 'invitees', labelKey: 'profile.referral.tabs.invitees' },
  { id: 'withdrawals', labelKey: 'profile.referral.tabs.withdrawals' },
]

const dateLocale = computed(() => LOCALE_BCP47[locale.value] || 'zh-CN')

const minWithdrawPoints = computed(() => {
  if (!summary.value) return 500
  return summary.value.rules.minWithdrawYuan * summary.value.rules.pointsPerYuan
})

const convertPreview = computed(() => {
  const n = Math.floor(Number(convertPoints.value))
  if (!summary.value || !Number.isFinite(n) || n <= 0) return 0
  return Math.floor(n * summary.value.rules.convertRate)
})

const withdrawPreviewYuan = computed(() => {
  const n = Math.floor(Number(withdrawPoints.value))
  if (!summary.value || !Number.isFinite(n) || n <= 0) return 0
  const yuan = n / summary.value.rules.pointsPerYuan
  const fee = yuan * summary.value.rules.withdrawFeeRate
  return Math.round((yuan - fee) * 100) / 100
})

const canConvert = computed(() => {
  if (!summary.value || convertSubmitting.value) return false
  const n = Math.floor(Number(convertPoints.value))
  return Number.isFinite(n) && n > 0 && n <= summary.value.availablePoints
})

const canWithdraw = computed(() => {
  if (!summary.value || withdrawSubmitting.value) return false
  const n = Math.floor(Number(withdrawPoints.value))
  if (!Number.isFinite(n) || n < minWithdrawPoints.value) return false
  if (n > summary.value.availablePoints) return false
  if (!withdrawRealName.value.trim() || !withdrawAccount.value.trim() || !withdrawIdNumber.value.trim()) {
    return false
  }
  return true
})

/** 邀请明细只展示已有创作消耗的被邀请人 */
const creativeInvitees = computed(() => invitees.value.filter((i) => i.status === 'active'))

/** 兑换创作积分 + 提现到支付宝 */
const cashoutRecords = computed(() => {
  const rows: CashoutRecord[] = []

  for (const item of ledger.value) {
    if (item.type !== 'convert') continue
    rows.push({
      id: item.id,
      kind: 'convert',
      points: Math.abs(item.points),
      amount: Math.abs(item.points),
      createdAt: item.createdAt,
    })
  }

  for (const item of withdrawals.value) {
    rows.push({
      id: item.id,
      kind: 'alipay',
      points: item.points,
      amount: item.amountYuan,
      status: item.status,
      accountMasked: item.accountMasked,
      realNameMasked: item.realNameMasked,
      createdAt: item.createdAt,
    })
  }

  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
})

async function loadAll() {
  loading.value = true
  try {
    const [s, inv, ldg, wd] = await Promise.all([
      referralService.getSummary(),
      referralService.listInvitees('active'),
      referralService.listLedger(),
      referralService.listWithdrawals(),
    ])
    summary.value = s
    invitees.value = inv
    ledger.value = ldg
    withdrawals.value = wd
  } finally {
    loading.value = false
  }
}

onMounted(loadAll)

function formatTime(iso: string) {
  try {
    return new Intl.DateTimeFormat(dateLocale.value, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function formatYuan(n: number) {
  return t('profile.referral.yuan', { value: n.toLocaleString(undefined, { maximumFractionDigits: 2 }) })
}

function formatUsage(item: InviteeRecord) {
  return t('profile.referral.inviteeUsage', {
    images: item.imageCount.toLocaleString(),
    seconds: item.videoSeconds.toLocaleString(),
  })
}

async function copyText(text: string, tipKey: string) {
  try {
    await navigator.clipboard.writeText(text)
    copyTip.value = t(tipKey)
  } catch {
    copyTip.value = t('profile.referral.copyFailed')
  }
  window.setTimeout(() => {
    copyTip.value = ''
  }, 1800)
}

function openConvert() {
  convertPoints.value = ''
  convertError.value = ''
  convertOpen.value = true
}

function openWithdraw() {
  withdrawPoints.value = String(minWithdrawPoints.value)
  withdrawRealName.value = ''
  withdrawAccount.value = ''
  withdrawIdNumber.value = ''
  withdrawError.value = ''
  withdrawOpen.value = true
}

function closeConvert() {
  if (convertSubmitting.value) return
  convertOpen.value = false
}

function closeWithdraw() {
  if (withdrawSubmitting.value) return
  withdrawOpen.value = false
}

function setConvertMax() {
  if (!summary.value) return
  convertPoints.value = String(summary.value.availablePoints)
}

function setWithdrawMax() {
  if (!summary.value) return
  withdrawPoints.value = String(summary.value.availablePoints)
}

async function submitConvert() {
  if (!canConvert.value) return
  convertSubmitting.value = true
  convertError.value = ''
  try {
    const points = Math.floor(Number(convertPoints.value))
    const res = await referralService.convert({ points })
    if (summary.value) {
      summary.value = { ...summary.value, availablePoints: res.availablePoints }
      summary.value.convertedPoints += res.creativePointsGranted
    }
    ledger.value = await referralService.listLedger()
    convertOpen.value = false
    actionTip.value = t('profile.referral.convertSuccess', { n: res.creativePointsGranted })
    window.setTimeout(() => {
      actionTip.value = ''
    }, 2400)
  } catch (e) {
    const code = e instanceof Error ? e.message : ''
    convertError.value =
      code === 'INSUFFICIENT_POINTS'
        ? t('profile.referral.errInsufficient')
        : t('profile.referral.errGeneric')
  } finally {
    convertSubmitting.value = false
  }
}

async function submitWithdraw() {
  if (!canWithdraw.value) return
  withdrawSubmitting.value = true
  withdrawError.value = ''
  try {
    const points = Math.floor(Number(withdrawPoints.value))
    const res = await referralService.withdraw({
      points,
      channel: 'alipay',
      realName: withdrawRealName.value.trim(),
      account: withdrawAccount.value.trim(),
      idNumber: withdrawIdNumber.value.trim(),
    })
    if (summary.value) {
      summary.value = {
        ...summary.value,
        availablePoints: res.availablePoints,
        withdrawnYuan: summary.value.withdrawnYuan + res.request.amountYuan,
      }
    }
    ledger.value = await referralService.listLedger()
    withdrawals.value = await referralService.listWithdrawals()
    withdrawOpen.value = false
    actionTip.value = t('profile.referral.withdrawSuccess', { yuan: res.request.amountYuan })
    window.setTimeout(() => {
      actionTip.value = ''
    }, 2400)
  } catch (e) {
    const code = e instanceof Error ? e.message : ''
    if (code === 'BELOW_MIN') withdrawError.value = t('profile.referral.errBelowMin')
    else if (code === 'INSUFFICIENT_POINTS') withdrawError.value = t('profile.referral.errInsufficient')
    else if (code === 'INVALID_KYC') {
      withdrawError.value = t('profile.referral.errKyc')
    } else withdrawError.value = t('profile.referral.errGeneric')
  } finally {
    withdrawSubmitting.value = false
  }
}

</script>

<template>
  <div class="referral-section profile-section">
    <p v-if="loading" class="profile-empty-hint">{{ t('common.loading') }}</p>

    <template v-else-if="summary">
      <p v-if="actionTip" class="referral-action-tip" role="status">{{ actionTip }}</p>

      <div class="referral-toolbar">
        <div class="order-filter-tabs referral-tabs" role="tablist" :aria-label="t('profile.menu.referral')">
          <button
            v-for="tab in mainTabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="order-filter-tab"
            :class="{ active: activeTab === tab.id }"
            :aria-selected="activeTab === tab.id"
            @click="activeTab = tab.id"
          >
            {{ t(tab.labelKey) }}
          </button>
        </div>
        <div class="referral-toolbar-actions">
          <button type="button" class="profile-primary-btn referral-toolbar-btn" @click="openConvert">
            {{ t('profile.referral.convertBtn') }}
          </button>
          <button type="button" class="profile-link-btn referral-toolbar-btn" @click="openWithdraw">
            {{ t('profile.referral.withdrawBtn') }}
          </button>
        </div>
      </div>

      <!-- 总览 -->
      <div v-if="activeTab === 'overview'" class="referral-overview">
        <div class="referral-stat-grid">
          <div class="widget referral-stat">
            <span class="referral-stat-icon" aria-hidden="true"><NavIcon name="pricing" /></span>
            <span class="referral-stat-label">{{ t('profile.referral.available') }}</span>
            <strong>{{ summary.availablePoints.toLocaleString() }}</strong>
            <em>{{ t('profile.referral.pointsUnit') }}</em>
          </div>
          <div class="widget referral-stat">
            <span class="referral-stat-icon" aria-hidden="true"><NavIcon name="star" /></span>
            <span class="referral-stat-label">{{ t('profile.referral.lifetime') }}</span>
            <strong>{{ summary.lifetimeEarned.toLocaleString() }}</strong>
            <em>{{ t('profile.referral.pointsUnit') }}</em>
          </div>
          <div class="widget referral-stat">
            <span class="referral-stat-icon" aria-hidden="true"><NavIcon name="download" /></span>
            <span class="referral-stat-label">{{ t('profile.referral.withdrawn') }}</span>
            <strong>{{ formatYuan(summary.withdrawnYuan) }}</strong>
          </div>
          <div class="widget referral-stat">
            <span class="referral-stat-icon" aria-hidden="true"><NavIcon name="sparkle" /></span>
            <span class="referral-stat-label">{{ t('profile.referral.converted') }}</span>
            <strong>{{ summary.convertedPoints.toLocaleString() }}</strong>
          </div>
          <div class="widget referral-stat">
            <span class="referral-stat-icon" aria-hidden="true"><NavIcon name="threeView" /></span>
            <span class="referral-stat-label">{{ t('profile.referral.inviteStats') }}</span>
            <strong>
              {{ t('profile.referral.inviteStatsValue', { total: summary.inviteeCount }) }}
            </strong>
          </div>
        </div>

        <div class="widget referral-share">
          <h4>{{ t('profile.referral.shareTitle') }}</h4>
          <div class="referral-code-row">
            <code class="referral-code">{{ summary.inviteCode }}</code>
            <button
              type="button"
              class="profile-link-btn"
              @click="copyText(summary.inviteCode, 'profile.referral.copiedCode')"
            >
              <NavIcon name="copy" />
              {{ t('profile.referral.copyCode') }}
            </button>
          </div>
          <div class="referral-link-row">
            <span class="referral-link">{{ summary.inviteUrl }}</span>
            <button
              type="button"
              class="profile-link-btn"
              @click="copyText(summary.inviteUrl, 'profile.referral.copiedLink')"
            >
              <NavIcon name="link" />
              {{ t('profile.referral.copyLink') }}
            </button>
          </div>
          <p v-if="copyTip" class="referral-copy-tip" role="status">{{ copyTip }}</p>
        </div>

        <div class="widget referral-earn">
          <h4>{{ t('profile.referral.earnTitle') }}</h4>
          <p class="referral-earn-lead">{{ t('profile.referral.earnLead') }}</p>
          <ul class="referral-rules-list">
            <li>
              {{
                t('profile.referral.rules.image', {
                  points: summary.rules.imagePointsPerImage,
                })
              }}
            </li>
            <li>
              {{
                t('profile.referral.rules.video', {
                  points: summary.rules.videoPointsPerSecond,
                })
              }}
            </li>
            <li>
              {{
                t('profile.referral.rules.rate', {
                  points: summary.rules.pointsPerYuan,
                })
              }}
            </li>
            <li>
              {{ t('profile.referral.rules.settle', { days: summary.rules.settleDays }) }}
            </li>
            <li>{{ t('profile.referral.rules.convert') }}</li>
            <li>
              {{
                t('profile.referral.rules.withdraw', {
                  points: summary.rules.pointsPerYuan,
                  min: summary.rules.minWithdrawYuan,
                })
              }}
            </li>
            <li>{{ t('profile.referral.rules.inviterOnly') }}</li>
          </ul>
        </div>

        <div class="widget referral-examples">
          <h4>{{ t('profile.referral.examplesTitle') }}</h4>
          <p class="referral-earn-lead">{{ t('profile.referral.examplesLead') }}</p>

          <div class="referral-example-card">
            <h5>{{ t('profile.referral.examples.oneTitle') }}</h5>
            <ul class="referral-rules-list">
              <li>{{ t('profile.referral.examples.oneImage') }}</li>
              <li>{{ t('profile.referral.examples.oneVideo') }}</li>
              <li class="referral-example-total">{{ t('profile.referral.examples.oneTotal') }}</li>
            </ul>
          </div>

          <div class="referral-example-card">
            <h5>{{ t('profile.referral.examples.hundredDayTitle') }}</h5>
            <ul class="referral-rules-list">
              <li>{{ t('profile.referral.examples.hundredDayImage') }}</li>
              <li>{{ t('profile.referral.examples.hundredDayVideo') }}</li>
              <li class="referral-example-total">{{ t('profile.referral.examples.hundredDayTotal') }}</li>
            </ul>
          </div>

          <div class="referral-example-card">
            <h5>{{ t('profile.referral.examples.hundredMonthTitle') }}</h5>
            <ul class="referral-rules-list">
              <li>{{ t('profile.referral.examples.hundredMonthImage') }}</li>
              <li>{{ t('profile.referral.examples.hundredMonthVideo') }}</li>
              <li class="referral-example-total">{{ t('profile.referral.examples.hundredMonthTotal') }}</li>
            </ul>
          </div>

          <p class="referral-examples-contact">{{ t('profile.referral.examplesContact') }}</p>
        </div>
      </div>

      <!-- 邀请明细：仅创作记录 -->
      <div v-else-if="activeTab === 'invitees'" class="referral-invitees">
        <div v-if="creativeInvitees.length" class="order-list" role="list">
          <article
            v-for="item in creativeInvitees"
            :key="item.id"
            class="order-row referral-invitee-row"
            role="listitem"
          >
            <div class="order-main">
              <div class="order-title-row">
                <span class="order-title">{{ item.displayName }}</span>
              </div>
              <p class="order-meta">
                <span>{{ item.phoneMasked }}</span>
                <span>{{ formatTime(item.registeredAt) }}</span>
              </p>
              <p class="order-model">{{ formatUsage(item) }}</p>
            </div>
            <div class="order-aside">
              <span class="referral-invitee-earn-label">{{ t('profile.referral.totalEarnings') }}</span>
              <span class="order-points" :class="{ plus: item.contributedPoints > 0 }">
                {{ item.contributedPoints.toLocaleString() }}
                <small>{{ t('profile.referral.pointsUnit') }}</small>
              </span>
            </div>
          </article>
        </div>
        <p v-else class="profile-empty-hint">{{ t('profile.referral.inviteesEmpty') }}</p>
      </div>

      <!-- 兑换与提现：平台积分兑换 + 支付宝提现 -->
      <div v-else-if="activeTab === 'withdrawals'" class="referral-withdrawals">
        <div v-if="cashoutRecords.length" class="order-list" role="list">
          <article
            v-for="item in cashoutRecords"
            :key="item.id"
            class="order-row"
            role="listitem"
          >
            <div class="order-main">
              <div class="order-title-row">
                <span class="order-title">
                  {{
                    item.kind === 'convert'
                      ? t('profile.referral.cashout.convertTitle')
                      : t('profile.referral.cashout.alipayTitle')
                  }}
                </span>
                <span class="order-type" :class="item.kind === 'convert' ? 'convert' : item.status">
                  {{
                    item.kind === 'convert'
                      ? t('profile.referral.cashout.convertDone')
                      : t(`profile.referral.withdrawStatus.${item.status}`)
                  }}
                </span>
              </div>
              <p class="order-meta">
                <template v-if="item.kind === 'convert'">
                  <span>{{ t('profile.referral.cashout.convertMeta', { n: item.amount }) }}</span>
                </template>
                <template v-else>
                  <span>{{ t('profile.referral.channel.alipay') }}</span>
                  <span v-if="item.accountMasked">{{ item.accountMasked }}</span>
                  <span v-if="item.realNameMasked">{{ item.realNameMasked }}</span>
                  <span>{{ formatYuan(item.amount) }}</span>
                </template>
                <span>{{ formatTime(item.createdAt) }}</span>
              </p>
            </div>
            <div class="order-aside">
              <span class="order-points minus">
                -{{ item.points.toLocaleString() }}
                <small>{{ t('profile.referral.pointsUnit') }}</small>
              </span>
            </div>
          </article>
        </div>
        <p v-else class="profile-empty-hint">{{ t('profile.referral.cashoutEmpty') }}</p>
      </div>
    </template>

    <!-- 兑换弹层 -->
    <Teleport to="body">
      <div v-if="convertOpen" class="project-modal-mask" @click.self="closeConvert">
        <div
          class="project-modal referral-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="t('profile.referral.convertTitle')"
        >
          <header class="project-modal-head">
            <h3>{{ t('profile.referral.convertTitle') }}</h3>
            <button type="button" class="project-modal-close" @click="closeConvert">×</button>
          </header>
          <div class="project-modal-body">
            <p class="widget-desc">
              {{
                t('profile.referral.convertHint', {
                  available: summary?.availablePoints ?? 0,
                })
              }}
            </p>
            <label class="feedback-field">
              <span class="feedback-label">{{ t('profile.referral.convertAmount') }}</span>
              <div class="referral-input-row">
                <input
                  v-model="convertPoints"
                  class="feedback-text-input"
                  type="number"
                  min="1"
                  :max="summary?.availablePoints ?? 0"
                  inputmode="numeric"
                />
                <button type="button" class="profile-link-btn" @click="setConvertMax">
                  {{ t('profile.referral.max') }}
                </button>
              </div>
            </label>
            <p class="referral-preview">
              {{ t('profile.referral.convertPreview', { n: convertPreview }) }}
            </p>
            <p v-if="convertError" class="auth-error" role="alert">{{ convertError }}</p>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" :disabled="convertSubmitting" @click="closeConvert">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="profile-primary-btn"
              :disabled="!canConvert"
              @click="submitConvert"
            >
              {{ convertSubmitting ? t('profile.referral.submitting') : t('profile.referral.convertConfirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 提现弹层 -->
    <Teleport to="body">
      <div v-if="withdrawOpen" class="project-modal-mask" @click.self="closeWithdraw">
        <div
          class="project-modal referral-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="t('profile.referral.withdrawTitle')"
        >
          <header class="project-modal-head">
            <h3>{{ t('profile.referral.withdrawTitle') }}</h3>
            <button type="button" class="project-modal-close" @click="closeWithdraw">×</button>
          </header>
          <div class="project-modal-body referral-withdraw-form">
            <p class="widget-desc">
              {{
                t('profile.referral.withdrawHint', {
                  available: summary?.availablePoints ?? 0,
                  min: summary?.rules.minWithdrawYuan ?? 50,
                  minPoints: minWithdrawPoints,
                })
              }}
            </p>

            <label class="feedback-field">
              <span class="feedback-label">{{ t('profile.referral.withdrawAmount') }}</span>
              <div class="referral-input-row">
                <input
                  v-model="withdrawPoints"
                  class="feedback-text-input"
                  type="number"
                  :min="minWithdrawPoints"
                  :max="summary?.availablePoints ?? 0"
                  inputmode="numeric"
                />
                <button type="button" class="profile-link-btn" @click="setWithdrawMax">
                  {{ t('profile.referral.max') }}
                </button>
              </div>
            </label>
            <p class="referral-preview">
              {{ t('profile.referral.withdrawPreview', { yuan: withdrawPreviewYuan }) }}
            </p>

            <label class="feedback-field">
              <span class="feedback-label">{{ t('profile.referral.realName') }}</span>
              <input
                v-model="withdrawRealName"
                class="feedback-text-input"
                type="text"
                autocomplete="name"
                :placeholder="t('profile.referral.realNamePlaceholder')"
              />
            </label>

            <label class="feedback-field">
              <span class="feedback-label">{{ t('profile.referral.idNumber') }}</span>
              <input
                v-model="withdrawIdNumber"
                class="feedback-text-input"
                type="text"
                autocomplete="off"
                :placeholder="t('profile.referral.idNumberPlaceholder')"
              />
            </label>

            <label class="feedback-field">
              <span class="feedback-label">{{ t('profile.referral.alipayAccount') }}</span>
              <input
                v-model="withdrawAccount"
                class="feedback-text-input"
                type="text"
                :placeholder="t('profile.referral.alipayPlaceholder')"
              />
            </label>

            <p class="widget-desc">{{ t('profile.referral.withdrawEta') }}</p>
            <p v-if="withdrawError" class="auth-error" role="alert">{{ withdrawError }}</p>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" :disabled="withdrawSubmitting" @click="closeWithdraw">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="profile-primary-btn"
              :disabled="!canWithdraw"
              @click="submitWithdraw"
            >
              {{
                withdrawSubmitting
                  ? t('profile.referral.submitting')
                  : t('profile.referral.withdrawConfirm')
              }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

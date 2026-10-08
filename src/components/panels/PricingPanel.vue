<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { pricingService } from '@/api'
import PricingBanner from '@/components/panels/PricingBanner.vue'
import type { PricingBannerSlide } from '@/components/panels/PricingBanner.vue'
import type { PricingPlan } from '@/types'

type PayMethod = 'alipay' | 'card'

/** 定价面板 — 积分包一次购买 + 结账（无月/季/年） */
const { t, locale } = useI18n()

const loading = ref(true)
const plans = ref<PricingPlan[]>([])
const basePlanId = ref('standard')

const BANNER_META = [
  {
    id: 'value',
    variant: 'hero' as const,
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'neverExpire',
    variant: 'split' as const,
    image: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1400&q=80',
  },
  {
    id: 'tierSave',
    variant: 'mesh' as const,
    image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
  },
  {
    id: 'seedance',
    variant: 'cinema' as const,
    image: 'https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=1400&q=80',
  },
]

const bannerSlides = computed<PricingBannerSlide[]>(() =>
  BANNER_META.map((item) => ({
    id: item.id,
    variant: item.variant,
    image: item.image,
    kicker: t(`pricing.banners.${item.id}.kicker`),
    title: t(`pricing.banners.${item.id}.title`),
    sub: t(`pricing.banners.${item.id}.sub`),
  })),
)

const payOpen = ref(false)
const payPlan = ref<PricingPlan | null>(null)
const payMethod = ref<PayMethod>('alipay')
const payEmail = ref('ma912334508@gmail.com')
const saveCheckoutInfo = ref(true)
const promoOpen = ref(false)
const promoCode = ref('')
const submitting = ref(false)

const basePlan = computed(
  () => plans.value.find((p) => p.id === basePlanId.value) ?? plans.value[0] ?? null,
)

onMounted(async () => {
  const data = await pricingService.getPricing()
  plans.value = data.plans
  basePlanId.value = data.basePlanId || 'standard'
  loading.value = false
})

function formatMoney(n: number) {
  return n.toLocaleString(locale.value, {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

function formatUnit(n: number) {
  return n.toLocaleString(locale.value, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })
}

function formatPrice(n: number) {
  return `¥${formatMoney(n)}.00`
}

function unitPriceOf(plan: PricingPlan) {
  if (!plan.points) return 0
  return plan.price / plan.points
}

/** 相对标准版（基础计费）的单价与节省说明 */
function compareToBase(plan: PricingPlan) {
  const base = basePlan.value
  if (!base) return null
  const unit = unitPriceOf(plan)
  const baseUnit = unitPriceOf(base)
  if (!baseUnit) return null

  const costAtBase = plan.points * baseUnit
  const savingsYuan = Math.max(0, Math.round(costAtBase - plan.price))
  const savingsPct = Math.max(0, Math.round((1 - unit / baseUnit) * 100))

  return {
    isBase: plan.id === base.id,
    unit,
    baseUnit,
    savingsYuan,
    savingsPct,
    costAtBase: Math.round(costAtBase),
  }
}

function featureText(plan: PricingPlan, key: string) {
  if (key === 'concurrent') {
    if (plan.concurrentTasks === 'unlimited') {
      return t('pricing.features.concurrentUnlimited')
    }
    return t('pricing.features.concurrent', { n: plan.concurrentTasks })
  }
  if (key === 'storage') {
    return t('pricing.features.storage', { n: plan.storageGb })
  }
  return t(`pricing.features.${key}`)
}

function exclusiveText(key: string) {
  return t(`pricing.exclusive.${key}`)
}

function limitedText(key: string) {
  return t(`pricing.limitedOffers.${key}`)
}

function openPay(plan: PricingPlan) {
  payPlan.value = plan
  payMethod.value = 'alipay'
  promoOpen.value = false
  promoCode.value = ''
  submitting.value = false
  payOpen.value = true
}

function closePay() {
  payOpen.value = false
  payPlan.value = null
}

function onApplePay() {
  payMethod.value = 'card'
  submitPay()
}

function submitPay() {
  if (submitting.value || !payPlan.value) return
  submitting.value = true
  window.setTimeout(() => {
    submitting.value = false
    closePay()
  }, 900)
}

const payPoints = computed(() => payPlan.value?.points ?? 0)

const payPlanName = computed(() =>
  payPlan.value ? t(`pricing.plans.${payPlan.value.nameKey}`) : '',
)

const payHeadline = computed(() =>
  t('pricing.pay.subscribeTitle', { plan: payPlanName.value }),
)

const planRows = computed(() =>
  plans.value.map((plan) => ({
    plan,
    compare: compareToBase(plan),
  })),
)

const payCompare = computed(() => (payPlan.value ? compareToBase(payPlan.value) : null))

function onMouseMove(e: MouseEvent) {
  const card = e.currentTarget as HTMLElement
  const r = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
  card.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`)
}
</script>

<template>
  <div v-if="!loading" class="home-v2 pricing-panel pricing-v2">
    <PricingBanner :slides="bannerSlides" />

    <div class="pricing-grid pricing-grid-v2">
      <article
        v-for="row in planRows"
        :key="row.plan.id"
        class="price-card price-card-v2"
        :class="{
          featured: row.plan.featured,
          'accent-blue': row.plan.accent === 'blue',
          'accent-orange': row.plan.accent === 'orange',
        }"
        @mousemove="onMouseMove"
      >
        <div v-if="row.plan.promoKey" class="price-promo">
          {{ t(`pricing.promo.${row.plan.promoKey}`) }}
        </div>

        <h4>{{ t(`pricing.plans.${row.plan.nameKey}`) }}</h4>

        <div class="amount-row">
          <div class="amount">¥{{ formatMoney(row.plan.price) }}</div>
          <span
            v-if="row.plan.originalPrice"
            class="amount-origin"
          >¥{{ formatMoney(row.plan.originalPrice) }}</span>
          <span
            v-if="row.plan.discountOff"
            class="amount-off"
          >{{ t('pricing.discountFlash', { n: row.plan.discountOff }) }}</span>
        </div>

        <div class="points-block">
          <strong>{{ formatMoney(row.plan.points) }}</strong>
          <span>{{ t('pricing.pointsUnit') }}</span>
          <em class="points-forever">{{ t('pricing.pointsNeverExpire') }}</em>
        </div>
        <p class="estimate">
          {{ t('pricing.estimate', {
            images: formatMoney(row.plan.estimateImages),
            videos: formatMoney(row.plan.estimateVideos),
          }) }}
        </p>

        <div v-if="row.compare" class="compare-box" :class="{ base: row.compare.isBase }">
          <template v-if="row.compare.isBase">
            <div class="compare-title">{{ t('pricing.compare.baseTitle') }}</div>
            <p>
              {{ t('pricing.compare.baseBody', {
                unit: formatUnit(row.compare.unit),
              }) }}
            </p>
          </template>
          <template v-else>
            <div class="compare-title">{{ t('pricing.compare.vsBaseTitle') }}</div>
            <p>
              {{ t('pricing.compare.unitLine', {
                unit: formatUnit(row.compare.unit),
                baseUnit: formatUnit(row.compare.baseUnit),
                pct: row.compare.savingsPct,
              }) }}
            </p>
            <p class="compare-save">
              {{ t('pricing.compare.saveLine', {
                cost: formatMoney(row.compare.costAtBase),
                save: formatMoney(row.compare.savingsYuan),
              }) }}
            </p>
          </template>
        </div>

        <button type="button" class="pbtn" @click="openPay(row.plan)">
          {{ t('pricing.subscribe') }}
        </button>

        <div class="price-section">
          <div class="price-section-title">
            <svg class="gift-ico" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path
                fill="currentColor"
                d="M20 7h-2.18A3 3 0 0 0 13 4a3 3 0 0 0-4.82 3H6a2 2 0 0 0-2 2v2h16V9a2 2 0 0 0-2-2ZM9 6a1 1 0 1 1 0 2H8a1 1 0 0 1 1-2Zm6 0a1 1 0 0 1 1 1 1 1 0 0 1-1 1h-1a1 1 0 0 1 0-2h1ZM4 13v7a2 2 0 0 0 2 2h5v-9H4Zm9 9h5a2 2 0 0 0 2-2v-7h-7v9Z"
              />
            </svg>
            {{ t('pricing.limitedTitle') }}
          </div>
          <ul class="offer-list">
            <li v-for="key in row.plan.limitedOfferKeys" :key="key">{{ limitedText(key) }}</li>
          </ul>
        </div>

        <ul class="feat-list">
          <li v-for="key in row.plan.featureKeys" :key="key">{{ featureText(row.plan, key) }}</li>
        </ul>

        <div class="price-section">
          <div class="price-section-title exclusive">{{ t('pricing.exclusiveTitle') }}</div>
          <ul class="feat-list">
            <li v-for="key in row.plan.exclusiveKeys" :key="key">
              {{ exclusiveText(key) }}
              <span
                v-if="key === 'videoAgent' || key === 'director3d'"
                class="new-tag"
              >NEW</span>
            </li>
          </ul>
        </div>
      </article>
    </div>

    <p class="pricing-disclaimer">{{ t('pricing.disclaimer') }}</p>

    <Teleport to="body">
      <div
        v-if="payOpen && payPlan"
        class="pay-mask"
        role="dialog"
        aria-modal="true"
        :aria-label="payHeadline"
        @click.self="closePay"
      >
        <div class="pay-modal">
          <button
            type="button"
            class="pay-close"
            :aria-label="t('common.close')"
            @click="closePay"
          >
            ×
          </button>

          <aside class="pay-left">
            <h3 class="pay-headline">{{ payHeadline }}</h3>
            <p class="pay-hero-price">
              <strong>{{ formatPrice(payPlan.price) }}</strong>
              <span>{{ t('pricing.pay.once') }}</span>
            </p>

            <div class="pay-line">
              <div class="pay-line-main">
                <span>{{ payPlanName }}</span>
                <span>{{ formatPrice(payPlan.price) }}</span>
              </div>
              <p class="pay-line-sub">
                {{ t('pricing.pay.pointsLine', { n: formatMoney(payPoints) }) }}
              </p>
              <p class="pay-line-sub">{{ t('pricing.pointsNeverExpire') }}</p>
              <p
                v-if="payCompare && !payCompare.isBase"
                class="pay-line-sub pay-save"
              >
                {{ t('pricing.pay.compareSave', {
                  pct: payCompare.savingsPct,
                  save: formatMoney(payCompare.savingsYuan),
                }) }}
              </p>
              <p class="pay-line-sub">{{ t('pricing.pay.billedOnce') }}</p>
            </div>

            <div class="pay-sum-row">
              <span>{{ t('pricing.pay.subtotal') }}</span>
              <span>{{ formatPrice(payPlan.price) }}</span>
            </div>

            <button
              v-if="!promoOpen"
              type="button"
              class="pay-promo-btn"
              @click="promoOpen = true"
            >
              {{ t('pricing.pay.addPromo') }}
            </button>
            <div v-else class="pay-promo-field">
              <input
                v-model="promoCode"
                type="text"
                :placeholder="t('pricing.pay.promoPlaceholder')"
              />
              <button type="button" @click="promoOpen = false">
                {{ t('common.cancel') }}
              </button>
            </div>

            <div class="pay-sum-row pay-due">
              <span>{{ t('pricing.pay.dueToday') }}</span>
              <span>{{ formatPrice(payPlan.price) }}</span>
            </div>
          </aside>

          <section class="pay-right">
            <button type="button" class="pay-apple" @click="onApplePay">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M16.4 12.7c0-2 1.6-3 1.7-3.1-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.9-3.5 2.2-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.8 2.1 1.1 0 1.5-.7 2.9-.7s1.7.7 2.9.7c1.2 0 2-1 2.7-2 .8-1.2 1.2-2.3 1.2-2.4-.1 0-2.3-.9-2.3-3.6ZM14.7 6.5c.6-.8 1-1.8.9-2.9-1 .1-2.1.7-2.7 1.5-.6.7-1.1 1.8-1 2.8 1.1.1 2.2-.5 2.8-1.4Z"
                />
              </svg>
              {{ t('pricing.pay.applePay') }}
            </button>

            <div class="pay-or">
              <span>{{ t('pricing.pay.or') }}</span>
            </div>

            <div class="pay-field-block">
              <div class="pay-field-label">{{ t('pricing.pay.contact') }}</div>
              <label class="pay-input">
                <span>{{ t('pricing.pay.email') }}</span>
                <input v-model="payEmail" type="email" autocomplete="email" />
              </label>
            </div>

            <div class="pay-field-block">
              <div class="pay-field-label">{{ t('pricing.pay.method') }}</div>
              <div class="pay-methods" role="radiogroup" :aria-label="t('pricing.pay.method')">
                <label class="pay-method" :class="{ active: payMethod === 'alipay' }">
                  <input v-model="payMethod" type="radio" value="alipay" />
                  <span class="pay-radio" aria-hidden="true" />
                  <span class="pay-method-name">{{ t('pricing.pay.alipay') }}</span>
                  <span class="pay-method-logos alipay" aria-hidden="true">
                    <em>支</em>
                  </span>
                </label>
                <label class="pay-method" :class="{ active: payMethod === 'card' }">
                  <input v-model="payMethod" type="radio" value="card" />
                  <span class="pay-radio" aria-hidden="true" />
                  <span class="pay-method-name">{{ t('pricing.pay.card') }}</span>
                  <span class="pay-method-logos cards" aria-hidden="true">
                    <i class="card-visa">VISA</i>
                    <i class="card-mc" />
                    <i class="card-amex">AMEX</i>
                    <i class="card-union">银联</i>
                  </span>
                </label>
              </div>
            </div>

            <label class="pay-save">
              <input v-model="saveCheckoutInfo" type="checkbox" />
              <span>
                <strong>{{ t('pricing.pay.saveInfo') }}</strong>
                <small>{{ t('pricing.pay.saveInfoHint') }}</small>
              </span>
            </label>

            <button
              type="button"
              class="pay-submit"
              :disabled="submitting"
              @click="submitPay"
            >
              {{ submitting ? t('common.loading') : t('pricing.pay.subscribeBtn') }}
            </button>

            <p class="pay-legal">{{ t('pricing.pay.legal') }}</p>
          </section>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.pricing-v2 {
  padding-bottom: 40px;
}

.pricing-grid-v2 {
  display: grid;
  grid-template-columns: repeat(5, minmax(200px, 1fr));
  gap: 14px;
  overflow-x: auto;
  margin-top: 8px;
  padding-bottom: 8px;
}

.price-card-v2 {
  display: flex;
  flex-direction: column;
  min-width: 220px;
  padding: 22px 18px 20px;
}

.price-card-v2::before {
  pointer-events: none;
}

.price-card-v2 .pbtn {
  position: relative;
  z-index: 1;
}

.price-card-v2.accent-blue {
  border-color: color-mix(in srgb, #3b82f6 70%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, #3b82f6 35%, transparent),
    0 12px 40px color-mix(in srgb, #3b82f6 18%, transparent);
}

.price-card-v2.accent-orange {
  border-color: color-mix(in srgb, #f59e0b 65%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, #f59e0b 30%, transparent);
}

.price-promo {
  margin: -8px 0 12px;
  padding: 6px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, #3b82f6 18%, transparent);
  color: #8ec5ff;
  font-size: 12px;
  line-height: 1.35;
}

.price-card-v2 h4 {
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--text);
  margin: 0 0 10px;
}

.amount-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.price-card-v2 .amount {
  margin: 0;
  font-size: 1.85rem;
}

.amount-origin {
  font-size: 13px;
  color: var(--text3);
  text-decoration: line-through;
}

.amount-off {
  font-size: 12px;
  color: #5b9dff;
  background: color-mix(in srgb, #3b82f6 16%, transparent);
  padding: 2px 6px;
  border-radius: 4px;
}

.price-meta {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text2);
}

.price-meta.muted {
  color: var(--text3);
}

.points-block {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 8px;
  margin: 14px 0 4px;
  font-size: 14px;
  color: var(--text2);
}

.points-block strong {
  font-size: 1.35rem;
  color: var(--text);
  font-weight: 700;
}

.points-forever {
  font-style: normal;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  color: #7dffa3;
  background: color-mix(in srgb, #22c55e 18%, transparent);
}

.estimate {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text3);
  line-height: 1.4;
}

.compare-box {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, #3b82f6 35%, transparent);
  background: color-mix(in srgb, #3b82f6 10%, transparent);
  font-size: 12px;
  line-height: 1.45;
  color: var(--text2);
}

.compare-box.base {
  border-color: color-mix(in srgb, var(--text) 14%, transparent);
  background: color-mix(in srgb, var(--text) 5%, transparent);
}

.compare-title {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 700;
  color: #8ec5ff;
}

.compare-box.base .compare-title {
  color: var(--text2);
}

.compare-box p {
  margin: 0;
}

.compare-save {
  margin-top: 4px !important;
  color: #7dffa3;
  font-weight: 600;
}

.pay-save {
  color: #7dffa3 !important;
}

.price-card-v2 .pbtn {
  margin-top: 0;
  margin-bottom: 16px;
  background: #fff;
  color: #111;
  border: none;
  font-weight: 600;
}

.price-card-v2 .pbtn:hover {
  filter: brightness(0.94);
}

.price-section {
  margin-top: 4px;
}

.price-section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #5b9dff;
  margin-bottom: 6px;
}

.price-section-title.exclusive {
  margin-top: 12px;
  color: var(--text2);
}

.gift-ico {
  flex-shrink: 0;
  opacity: 0.95;
}

.price-card-v2 ul {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 12.5px;
  color: var(--text3);
  line-height: 1.9;
}

.price-card-v2 li::before {
  content: none !important;
}

.price-section ul.offer-list li {
  position: relative;
  padding-left: 14px;
}

.price-section ul.offer-list li::before {
  content: '·' !important;
  position: absolute;
  left: 0;
  color: #5b9dff;
}

.feat-list li {
  position: relative;
  padding-left: 18px;
}

.feat-list li::before {
  content: '✓' !important;
  position: absolute;
  left: 0;
  color: var(--text2);
}

.new-tag {
  display: inline-block;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, #3b82f6 22%, transparent);
  color: #8ec5ff;
  font-size: 10px;
  font-weight: 700;
  vertical-align: middle;
}

.pricing-disclaimer {
  margin-top: 20px;
}

/* —— 订阅结账弹窗 —— */
.pay-mask {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
}

.pay-modal {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  width: min(920px, 100%);
  max-height: min(92vh, 720px);
  overflow: auto;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 28px 90px rgba(0, 0, 0, 0.45);
}

.pay-close {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 3;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #888;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}

.pay-close:hover {
  color: #222;
  background: rgba(0, 0, 0, 0.06);
}

.pay-left {
  padding: 36px 32px 28px;
  background: #1a1a1c;
  color: #f3f3f5;
}

.pay-headline {
  margin: 0 0 10px;
  font-size: 22px;
  font-weight: 700;
}

.pay-hero-price {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 28px;
}

.pay-hero-price strong {
  font-size: 34px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.pay-hero-price span {
  font-size: 15px;
  color: #b0b0b6;
}

.pay-line {
  padding-bottom: 18px;
  margin-bottom: 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.pay-line-main {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 15px;
  font-weight: 500;
}

.pay-line-sub {
  margin: 6px 0 0;
  font-size: 12px;
  color: #8e8e96;
  line-height: 1.45;
}

.pay-sum-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 10px 0;
  font-size: 14px;
  color: #d8d8de;
}

.pay-promo-btn {
  display: block;
  width: 100%;
  margin: 10px 0 16px;
  padding: 12px 14px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 10px;
  background: #2a2a2e;
  color: #ececf0;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.pay-promo-btn:hover {
  background: #323238;
}

.pay-promo-field {
  display: flex;
  gap: 8px;
  margin: 10px 0 16px;
}

.pay-promo-field input {
  flex: 1;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #121214;
  color: #fff;
  font-size: 14px;
}

.pay-promo-field button {
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: #333;
  color: #ddd;
  cursor: pointer;
}

.pay-due {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 16px;
  font-weight: 700;
  color: #fff;
}

.pay-right {
  display: flex;
  flex-direction: column;
  padding: 36px 32px 28px;
  background: #fff;
  color: #1a1a1c;
}

.pay-apple {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 44px;
  border: none;
  border-radius: 8px;
  background: #000;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.pay-apple:hover {
  background: #222;
}

.pay-or {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0;
  color: #9a9aa0;
  font-size: 13px;
}

.pay-or::before,
.pay-or::after {
  content: '';
  flex: 1;
  height: 1px;
  background: #e6e6ea;
}

.pay-field-block {
  margin-bottom: 16px;
}

.pay-field-label {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #222;
}

.pay-input {
  display: block;
  border: 1px solid #d8d8de;
  border-radius: 8px;
  padding: 8px 12px 10px;
  background: #fff;
}

.pay-input span {
  display: block;
  font-size: 12px;
  color: #8a8a92;
  margin-bottom: 2px;
}

.pay-input input {
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: #111;
}

.pay-methods {
  border: 1px solid #d8d8de;
  border-radius: 10px;
  overflow: hidden;
}

.pay-method {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 14px;
  border-bottom: 1px solid #ececf0;
  cursor: pointer;
  background: #fff;
}

.pay-method:last-child {
  border-bottom: none;
}

.pay-method.active {
  background: #f7f9ff;
}

.pay-method input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.pay-radio {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #c5c5cc;
  flex-shrink: 0;
  position: relative;
}

.pay-method.active .pay-radio {
  border-color: #635bff;
}

.pay-method.active .pay-radio::after {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: #635bff;
}

.pay-method-name {
  flex: 1;
  font-size: 14px;
  font-weight: 500;
}

.pay-method-logos {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pay-method-logos.alipay em {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 20px;
  border-radius: 4px;
  background: #1677ff;
  color: #fff;
  font-style: normal;
  font-size: 12px;
  font-weight: 700;
}

.pay-method-logos.cards i {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  min-width: 28px;
  padding: 0 4px;
  border-radius: 3px;
  font-style: normal;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  border: 1px solid #ddd;
  background: #fff;
  color: #333;
}

.card-visa {
  color: #1a1f71 !important;
}

.card-mc {
  width: 22px;
  background:
    radial-gradient(circle at 35% 50%, #eb001b 45%, transparent 46%),
    radial-gradient(circle at 65% 50%, #f79e1b 45%, transparent 46%),
    #fff !important;
}

.card-amex {
  background: #2e77bc !important;
  color: #fff !important;
  border-color: #2e77bc !important;
}

.card-union {
  color: #e21836 !important;
}

.pay-save {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 4px 0 18px;
  cursor: pointer;
}

.pay-save input {
  margin-top: 3px;
  width: 16px;
  height: 16px;
  accent-color: #635bff;
}

.pay-save strong {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: #222;
}

.pay-save small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: #8a8a92;
  line-height: 1.35;
}

.pay-submit {
  width: 100%;
  height: 44px;
  border: none;
  border-radius: 8px;
  background: #7aa7ff;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.pay-submit:hover:not(:disabled) {
  background: #6a98f0;
}

.pay-submit:disabled {
  opacity: 0.7;
  cursor: wait;
}

.pay-legal {
  margin: 14px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: #9a9aa3;
}

@media (max-width: 1200px) {
  .pricing-grid-v2 {
    grid-template-columns: repeat(3, minmax(220px, 1fr));
  }
}

@media (max-width: 860px) {
  .pricing-grid-v2 {
    grid-template-columns: repeat(2, minmax(220px, 1fr));
  }

  .pay-modal {
    grid-template-columns: 1fr;
  }

  .pay-close {
    color: #888;
  }
}

@media (max-width: 560px) {
  .pricing-grid-v2 {
    grid-template-columns: 1fr;
  }
}
</style>

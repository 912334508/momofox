<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { API_CONFIG, authService, referralService } from '@/api'
import type { AuthMode } from '@/types'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'

/**
 * 登录落地页
 * 全屏视频背景 + 居中品牌文案；「去创作」弹出登录注册操作区
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const AUTH_BG_VIDEO = '/auth/season-bg.mp4'

const showMockHint = API_CONFIG.useMock
const mode = ref<AuthMode>(route.name === 'register' ? 'register' : 'login')
const panelOpen = ref(false)
const phone = ref('')
const code = ref('')
const inviteCode = ref('')
const agreed = ref(false)
const sending = ref(false)
const submitting = ref(false)
const cooldown = ref(0)
const errorMsg = ref('')
const videoReady = ref(false)
const videoSrc = ref('')
const videoEl = ref<HTMLVideoElement | null>(null)

const features = computed(() => [
  t('auth.feature1'),
  t('auth.feature2'),
  t('auth.feature3'),
])

let cooldownTimer: ReturnType<typeof setInterval> | null = null
let loadTimer: ReturnType<typeof setTimeout> | null = null

function playBgVideo() {
  const el = videoEl.value
  if (!el) return
  const p = el.play()
  if (p && typeof p.catch === 'function') p.catch(() => undefined)
}

function onVideoCanPlay() {
  videoReady.value = true
  playBgVideo()
}

function onVisibilityChange() {
  const el = videoEl.value
  if (!el || !videoSrc.value) return
  if (document.hidden) el.pause()
  else playBgVideo()
}

function openPanel() {
  panelOpen.value = true
  errorMsg.value = ''
}

function closePanel() {
  panelOpen.value = false
}

function onMaskClick(e: MouseEvent) {
  if (e.target === e.currentTarget) closePanel()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && panelOpen.value) closePanel()
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  document.addEventListener('keydown', onKeydown)
  // /register 或带 open=1 时默认弹出操作区
  if (route.name === 'register' || route.query.open === '1') {
    panelOpen.value = true
  }
  const inviteFromQuery = route.query.invite
  if (typeof inviteFromQuery === 'string' && inviteFromQuery.trim()) {
    inviteCode.value = inviteFromQuery.trim().toUpperCase()
    mode.value = 'register'
    panelOpen.value = true
  }
  const start = () => {
    videoSrc.value = AUTH_BG_VIDEO
  }
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 600 })
  } else {
    loadTimer = setTimeout(start, 80)
  }
})

const phoneValid = computed(() => /^1[3-9]\d{9}$/.test(phone.value.trim()))
const canSendCode = computed(() => phoneValid.value && cooldown.value === 0 && !sending.value)
/** 暂不做校验，接入 API 后再限制 */
const canSubmit = computed(() => !submitting.value)

watch(
  () => route.name,
  (name) => {
    mode.value = name === 'register' ? 'register' : 'login'
    errorMsg.value = ''
  },
)

function switchMode(next: AuthMode) {
  if (mode.value === next) return
  errorMsg.value = ''
  router.replace({ name: next === 'register' ? 'register' : 'login' })
}

function clearCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
}

function startCooldown(seconds: number) {
  clearCooldown()
  cooldown.value = seconds
  cooldownTimer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) clearCooldown()
  }, 1000)
}

async function sendCode() {
  if (!canSendCode.value) return
  errorMsg.value = ''
  sending.value = true
  try {
    const res = await authService.sendSmsCode({
      phone: phone.value.trim() || '13800000000',
      mode: mode.value,
    })
    startCooldown(res.cooldown)
  } catch {
    errorMsg.value = t('auth.sendCodeFailed')
  } finally {
    sending.value = false
  }
}

/** 开发阶段：点击登录/注册直接进首页，不做手机号验证码校验 */
async function submit() {
  if (submitting.value) return
  errorMsg.value = ''
  submitting.value = true
  try {
    if (mode.value === 'register' && inviteCode.value.trim()) {
      referralService.bindInviteCode(inviteCode.value)
    }
    authService.persistSession({
      token: `dev_${Date.now()}`,
      phone: phone.value.trim() || 'guest',
      isNewUser: mode.value === 'register',
    })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect || '/')
  } finally {
    submitting.value = false
  }
}

function onInviteCodeInput(e: Event) {
  inviteCode.value = (e.target as HTMLInputElement).value
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 16)
    .toUpperCase()
}

function onPhoneInput(e: Event) {
  phone.value = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 11)
}

function onCodeInput(e: Event) {
  code.value = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 6)
}

onBeforeUnmount(() => {
  clearCooldown()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  document.removeEventListener('keydown', onKeydown)
  if (loadTimer) clearTimeout(loadTimer)
  const el = videoEl.value
  if (el) {
    el.pause()
    el.removeAttribute('src')
    el.load()
  }
})
</script>

<template>
  <div class="auth-page">
    <div class="auth-media" aria-hidden="true">
      <div class="auth-media-fallback" />
      <video
        v-show="videoSrc"
        ref="videoEl"
        class="auth-video"
        :class="{ 'is-active': videoReady }"
        :src="videoSrc || undefined"
        muted
        loop
        playsinline
        preload="metadata"
        disablepictureinpicture
        @canplay="onVideoCanPlay"
      />
      <div class="auth-media-veil" />
    </div>

    <header class="auth-top">
      <div class="auth-top-logo">
        <img src="/favicon.svg" alt="" width="28" height="28" />
        <span class="auth-top-name">{{ t('common.brand') }}</span>
      </div>
      <button type="button" class="auth-go-create" @click="openPanel">
        {{ t('auth.goCreate') }}
        <span aria-hidden="true">→</span>
      </button>
    </header>

    <main class="auth-hero">
      <h1 class="auth-hero-title">
        <span class="auth-hero-brand">{{ t('common.brand') }}</span>
        <span class="auth-hero-sub">{{ t('auth.heroBadge') }}</span>
      </h1>
      <p class="auth-hero-tagline">{{ t('auth.heroTagline') }}</p>
      <p class="auth-hero-desc">{{ t('auth.heroDesc') }}</p>
      <ul class="auth-hero-features">
        <li v-for="(item, i) in features" :key="i">{{ item }}</li>
      </ul>
    </main>

    <Teleport to="body">
      <div
        v-if="panelOpen"
        class="auth-modal-mask"
        role="dialog"
        aria-modal="true"
        :aria-label="t('auth.goCreate')"
        @click="onMaskClick"
      >
        <aside class="auth-panel">
          <div class="auth-panel-top">
            <div class="auth-panel-logo">
              <img src="/favicon.svg" alt="" width="28" height="28" />
              <span>{{ t('common.brand') }}</span>
            </div>
            <div class="auth-panel-actions">
              <LocaleSwitcher class="auth-locale" />
              <button
                type="button"
                class="auth-panel-close"
                :title="t('common.close')"
                :aria-label="t('common.close')"
                @click="closePanel"
              >
                ×
              </button>
            </div>
          </div>

          <div class="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class="auth-tab"
              :class="{ active: mode === 'login' }"
              :aria-selected="mode === 'login'"
              @click="switchMode('login')"
            >
              {{ t('auth.login') }}
            </button>
            <button
              type="button"
              role="tab"
              class="auth-tab"
              :class="{ active: mode === 'register' }"
              :aria-selected="mode === 'register'"
              @click="switchMode('register')"
            >
              {{ t('auth.register') }}
            </button>
          </div>

          <p class="auth-lead">
            {{ mode === 'login' ? t('auth.loginLead') : t('auth.registerLead') }}
          </p>

          <form class="auth-form" @submit.prevent="submit">
            <label class="auth-field">
              <span class="auth-label">{{ t('auth.phone') }}</span>
              <div class="auth-phone-row">
                <span class="auth-phone-prefix">+86</span>
                <input
                  class="project-form-input auth-input"
                  type="tel"
                  inputmode="numeric"
                  autocomplete="tel"
                  maxlength="11"
                  :placeholder="t('auth.phonePlaceholder')"
                  :value="phone"
                  @input="onPhoneInput"
                />
              </div>
            </label>

            <label class="auth-field">
              <span class="auth-label">{{ t('auth.code') }}</span>
              <div class="auth-code-row">
                <input
                  class="project-form-input auth-input"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  maxlength="6"
                  :placeholder="t('auth.codePlaceholder')"
                  :value="code"
                  @input="onCodeInput"
                />
                <button
                  type="button"
                  class="asset-btn auth-code-btn"
                  :disabled="!canSendCode"
                  @click="sendCode"
                >
                  <template v-if="sending">{{ t('auth.sending') }}</template>
                  <template v-else-if="cooldown > 0">{{ t('auth.resendIn', { n: cooldown }) }}</template>
                  <template v-else>{{ t('auth.sendCode') }}</template>
                </button>
              </div>
            </label>

            <label v-if="mode === 'register'" class="auth-field">
              <span class="auth-label">
                {{ t('auth.inviteCode') }}
                <em class="auth-optional">{{ t('auth.inviteCodeOptional') }}</em>
              </span>
              <input
                class="project-form-input auth-input"
                type="text"
                maxlength="16"
                autocomplete="off"
                :placeholder="t('auth.inviteCodePlaceholder')"
                :value="inviteCode"
                @input="onInviteCodeInput"
              />
            </label>

            <label class="auth-agree">
              <input v-model="agreed" type="checkbox" />
              <span>
                {{ t('auth.agreePrefix') }}
                <RouterLink class="auth-link" :to="{ name: 'terms' }" target="_blank">
                  {{ t('auth.terms') }}
                </RouterLink>
                {{ t('auth.agreeAnd') }}
                <RouterLink class="auth-link" :to="{ name: 'privacy' }" target="_blank">
                  {{ t('auth.privacy') }}
                </RouterLink>
              </span>
            </label>

            <p v-if="errorMsg" class="auth-error" role="alert">{{ errorMsg }}</p>

            <button type="submit" class="asset-btn primary auth-submit" :disabled="!canSubmit">
              {{
                submitting
                  ? t('auth.submitting')
                  : mode === 'login'
                    ? t('auth.loginSubmit')
                    : t('auth.registerSubmit')
              }}
            </button>
          </form>

          <p class="auth-switch-hint">
            <template v-if="mode === 'login'">
              {{ t('auth.noAccount') }}
              <button type="button" class="auth-text-btn" @click="switchMode('register')">
                {{ t('auth.goRegister') }}
              </button>
            </template>
            <template v-else>
              {{ t('auth.hasAccount') }}
              <button type="button" class="auth-text-btn" @click="switchMode('login')">
                {{ t('auth.goLogin') }}
              </button>
            </template>
          </p>

          <footer class="auth-footer">
            <RouterLink class="auth-link" :to="{ name: 'terms' }">{{ t('auth.terms') }}</RouterLink>
            <span class="auth-footer-dot" />
            <RouterLink class="auth-link" :to="{ name: 'privacy' }">{{ t('auth.privacy') }}</RouterLink>
          </footer>

          <p v-if="showMockHint" class="auth-mock-hint">{{ t('auth.devSkipHint') }}</p>
        </aside>
      </div>
    </Teleport>
  </div>
</template>

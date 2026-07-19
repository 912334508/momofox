<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { authService, profileService } from '@/api'
import { doughnutOffset } from '@/utils/format'
import type { UserProfile } from '@/types'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'

/** 个人中心面板 — 用量环图 + 功能入口 */
const { t } = useI18n()
const router = useRouter()
const loading = ref(true)
const profile = ref<UserProfile | null>(null)

onMounted(async () => {
  profile.value = await profileService.getProfile()
  loading.value = false
})

/** 环形图 stroke-dashoffset */
const dashOffset = computed(() => {
  if (!profile.value) return 264
  return doughnutOffset(profile.value.usage.used, profile.value.usage.total)
})

function onLogout() {
  authService.logout()
  router.push({ name: 'login' })
}
</script>

<template>
  <div v-if="!loading && profile" class="profile-grid">
    <!-- 左侧用户信息 -->
    <div class="profile-side">
      <img :src="profile.avatar" :alt="t('profile.avatarAlt')" />
      <h3 class="profile-name">{{ profile.name }}</h3>
      <p class="profile-id">ID: {{ profile.id }}</p>
      <div class="pro-badge">{{ profile.badge }}</div>
    </div>

    <!-- 右侧功能 Widget -->
    <div class="profile-widgets">
      <div class="widget wide">
        <h4>📊 {{ t('profile.monthlyUsage') }}</h4>
        <div class="doughnut-wrap">
          <div class="doughnut">
            <svg width="100" height="100">
              <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border)" stroke-width="8" />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="url(#dg)"
                stroke-width="8"
                stroke-dasharray="264"
                :stroke-dashoffset="dashOffset"
                stroke-linecap="round"
              />
              <defs>
                <linearGradient id="dg" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#6366F1" />
                  <stop offset="100%" stop-color="#8B5CF6" />
                </linearGradient>
              </defs>
            </svg>
            <div class="center">
              <strong>{{ profile.usage.used.toLocaleString() }}</strong>/ {{ profile.usage.total.toLocaleString() }}
            </div>
          </div>
          <div class="stat">
            {{ t('profile.renderedVideos', { count: profile.usage.renderedVideos }) }}<br />
            {{ t('profile.totalMinutes', { count: profile.usage.totalMinutes }) }}<br />
            {{ t('profile.remainingExports', { value: profile.usage.remainingExports }) }}
          </div>
        </div>
      </div>

      <div class="widget wide">
        <h4>🌐 {{ t('profile.language') }}</h4>
        <p class="widget-desc">{{ t('profile.languageDesc') }}</p>
        <LocaleSwitcher />
      </div>

      <div class="widget">
        <h4>💳 {{ t('profile.rechargeOrders') }}</h4>
        <p class="widget-desc">{{ t('profile.rechargeDesc') }}</p>
      </div>
      <div class="widget">
        <h4>💬 {{ t('profile.support') }}</h4>
        <p class="widget-desc"><span class="online-dot" /> {{ t('profile.supportDesc') }}</p>
      </div>
      <div class="widget wide">
        <h4>📝 {{ t('profile.feedback') }}</h4>
        <textarea
          class="feedback-input"
          rows="2"
          :placeholder="t('profile.feedbackPlaceholder')"
        />
      </div>
      <div class="widget">
        <h4>⚙️ {{ t('profile.accountSettings') }}</h4>
        <p class="widget-desc">{{ t('profile.accountSettingsDesc') }}</p>
      </div>
      <div class="widget logout-btn" role="button" tabindex="0" @click="onLogout" @keydown.enter="onLogout">
        <h4>🚪 {{ t('profile.logout') }}</h4>
        <p class="widget-desc">{{ t('profile.logoutDesc') }}</p>
      </div>
    </div>
  </div>
</template>

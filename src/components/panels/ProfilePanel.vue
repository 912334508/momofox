<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { profileService } from '@/api'
import { doughnutOffset } from '@/utils/format'
import type { UserProfile } from '@/types'

/** 个人中心面板 — 用量环图 + 功能入口 */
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
</script>

<template>
  <div v-if="!loading && profile" class="profile-grid">
    <!-- 左侧用户信息 -->
    <div class="profile-side">
      <img :src="profile.avatar" alt="头像" />
      <h3 class="profile-name">{{ profile.name }}</h3>
      <p class="profile-id">ID: {{ profile.id }}</p>
      <div class="pro-badge">{{ profile.badge }}</div>
    </div>

    <!-- 右侧功能 Widget -->
    <div class="profile-widgets">
      <div class="widget wide">
        <h4>📊 本月用量</h4>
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
            已渲染视频：{{ profile.usage.renderedVideos }} 部<br />
            累计耗时：{{ profile.usage.totalMinutes }} 分钟<br />
            剩余积分可用约 {{ profile.usage.remainingExports }}
          </div>
        </div>
      </div>

      <div class="widget">
        <h4>💳 充值订单</h4>
        <p class="widget-desc">查看历史账单与发票 →</p>
      </div>
      <div class="widget">
        <h4>💬 专属客服</h4>
        <p class="widget-desc"><span class="online-dot" /> 在线 · 点击发起对话</p>
      </div>
      <div class="widget wide">
        <h4>📝 意见反馈</h4>
        <textarea class="feedback-input" rows="2" placeholder="告诉我们你的想法 ✨ 遇到 Bug 也可以直接说~" />
      </div>
      <div class="widget">
        <h4>⚙️ 账号设置</h4>
        <p class="widget-desc">密码 · 通知 · 隐私</p>
      </div>
      <div class="widget logout-btn">
        <h4>🚪 退出登录</h4>
        <p class="widget-desc">安全退出当前账号</p>
      </div>
    </div>
  </div>
</template>

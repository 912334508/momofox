<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { chatService } from '@/api'
import type { ChatInfo } from '@/types'

/** 交流群面板 — 微信群二维码 */
const { t } = useI18n()

const loading = ref(true)
const chat = ref<ChatInfo>({
  title: '',
  description: '',
  qrCodeUrl: '',
  hint: '',
})

onMounted(async () => {
  chat.value = await chatService.getChatInfo()
  loading.value = false
})
</script>

<template>
  <div v-if="!loading" class="home-v2 chat-panel">
    <header class="home-sec-header">
      <h2 class="home-sec-title">{{ t('navTitle.chat') }}</h2>
    </header>

    <div class="chat-center">
      <div class="chat-card">
        <h3>{{ chat.title }}</h3>
        <p class="chat-desc">{{ chat.description }}</p>
        <img :src="chat.qrCodeUrl" width="180" height="180" :alt="t('chat.qrAlt')" />
        <p class="chat-hint">{{ chat.hint }}</p>
      </div>
    </div>
  </div>
</template>

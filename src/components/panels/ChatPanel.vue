<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { chatService } from '@/api'
import type { ChatInfo } from '@/types'

/** 交流群面板 — 微信群二维码 */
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
  <div v-if="!loading" class="chat-center">
    <div class="chat-card">
      <h3>{{ chat.title }}</h3>
      <p style="white-space: pre-line">{{ chat.description }}</p>
      <img :src="chat.qrCodeUrl" width="180" height="180" alt="微信群二维码" />
      <p class="chat-hint">{{ chat.hint }}</p>
    </div>
  </div>
</template>

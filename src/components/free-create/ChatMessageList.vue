<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import ChatAttachmentCard from '@/components/free-create/ChatAttachmentCard.vue'
import type { FreeChatMessage } from '@/types'

const props = defineProps<{
  messages: FreeChatMessage[]
  modelLabel: string
  busy?: boolean
}>()

const listRef = ref<HTMLElement | null>(null)

watch(
  () => [props.messages.length, props.busy, props.messages.at(-1)?.content],
  async () => {
    await nextTick()
    const el = listRef.value
    if (el) el.scrollTop = el.scrollHeight
  },
)

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div ref="listRef" class="fc-thread">
    <article
      v-for="msg in messages"
      :key="msg.id"
      class="fc-msg"
      :class="[`role-${msg.role}`, { pending: msg.status === 'sending' }]"
    >
      <div class="fc-msg-avatar" :aria-hidden="true">
        <NavIcon :name="msg.role === 'user' ? 'user' : 'sparkle'" />
      </div>

      <div class="fc-msg-body">
        <header class="fc-msg-head">
          <strong>{{ msg.role === 'user' ? '你' : modelLabel }}</strong>
          <time>{{ formatTime(msg.createdAt) }}</time>
        </header>

        <div v-if="msg.attachments?.length" class="fc-msg-atts">
          <ChatAttachmentCard
            v-for="att in msg.attachments"
            :key="att.id"
            :item="att"
          />
        </div>

        <div v-if="msg.content" class="fc-msg-text">{{ msg.content }}</div>
      </div>
    </article>

    <div v-if="busy" class="fc-msg role-assistant thinking">
      <div class="fc-msg-avatar" aria-hidden="true">
        <NavIcon name="sparkle" />
      </div>
      <div class="fc-msg-body">
        <div class="fc-typing">
          <i /><i /><i />
        </div>
      </div>
    </div>
  </div>
</template>

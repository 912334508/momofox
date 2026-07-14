<script setup lang="ts">
import NavIcon from '@/components/shared/NavIcon.vue'
import type { FreeChatAttachment } from '@/types'

defineProps<{
  item: FreeChatAttachment
  compact?: boolean
}>()

const emit = defineEmits<{
  remove: []
}>()

function kindIcon(kind: FreeChatAttachment['kind']) {
  if (kind === 'image') return 'landscape'
  if (kind === 'video') return 'produce'
  if (kind === 'audio') return 'music'
  return 'file'
}

function kindLabel(kind: FreeChatAttachment['kind']) {
  if (kind === 'image') return '图片'
  if (kind === 'video') return '视频'
  if (kind === 'audio') return '音乐'
  return '文件'
}
</script>

<template>
  <div class="fc-att" :class="[`is-${item.kind}`, { compact }]">
    <button
      v-if="compact"
      type="button"
      class="fc-att-remove"
      title="移除"
      @click.stop="emit('remove')"
    >
      ×
    </button>

    <!-- 图片 -->
    <template v-if="item.kind === 'image' && item.url">
      <a class="fc-att-media" :href="item.url" target="_blank" rel="noopener">
        <img :src="item.url" :alt="item.name" />
      </a>
      <div v-if="!compact" class="fc-att-meta">
        <strong>{{ item.name }}</strong>
        <span>{{ item.sizeLabel || kindLabel(item.kind) }}</span>
      </div>
    </template>

    <!-- 视频 -->
    <template v-else-if="item.kind === 'video' && item.url">
      <div class="fc-att-media fc-att-video">
        <video
          :src="item.url"
          :poster="item.poster"
          controls
          preload="metadata"
          playsinline
        />
        <span v-if="item.durationLabel" class="fc-att-duration">{{ item.durationLabel }}</span>
      </div>
      <div v-if="!compact" class="fc-att-meta">
        <strong>{{ item.name }}</strong>
        <span>{{ item.sizeLabel || '视频' }}</span>
      </div>
    </template>

    <!-- 音乐 -->
    <template v-else-if="item.kind === 'audio'">
      <div class="fc-att-audio">
        <span class="fc-att-icon">
          <NavIcon name="music" />
        </span>
        <div class="fc-att-audio-body">
          <strong>{{ item.name }}</strong>
          <span>{{ [kindLabel('audio'), item.durationLabel, item.sizeLabel].filter(Boolean).join(' · ') }}</span>
          <audio v-if="item.url" :src="item.url" controls preload="metadata" />
        </div>
      </div>
    </template>

    <!-- 文件引用 -->
    <template v-else>
      <div class="fc-att-file">
        <span class="fc-att-icon">
          <NavIcon :name="kindIcon(item.kind)" />
        </span>
        <div>
          <strong>{{ item.name }}</strong>
          <span>{{ [kindLabel(item.kind), item.sizeLabel].filter(Boolean).join(' · ') }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 分镜右侧预览 — 播放当前片段生成视频，支持折叠 */
const props = defineProps<{
  collapsed: boolean
  title: string
  videoUrl: string | null
  poster: string | null
  generating?: boolean
}>()

const emit = defineEmits<{
  'update:collapsed': [value: boolean]
}>()

const videoEl = ref<HTMLVideoElement | null>(null)

const hasVideo = computed(() => !!props.videoUrl)

watch(
  () => props.videoUrl,
  () => {
    if (videoEl.value) {
      videoEl.value.pause()
      videoEl.value.load()
    }
  },
)

watch(
  () => props.collapsed,
  (v) => {
    if (v && videoEl.value) videoEl.value.pause()
  },
)

function toggleCollapse() {
  emit('update:collapsed', !props.collapsed)
}
</script>

<template>
  <aside
    class="sb-preview"
    :class="{ collapsed }"
    aria-label="生成视频预览"
  >
    <button
      v-if="collapsed"
      type="button"
      class="sb-preview-rail"
      title="展开预览"
      @click="toggleCollapse"
    >
      <NavIcon name="panelExpand" />
      <span>预览</span>
    </button>

    <template v-else>
      <header class="sb-preview-head">
        <div class="sb-preview-titles">
          <strong>视频预览</strong>
          <span>{{ title }}</span>
        </div>
        <button
          type="button"
          class="sb-preview-fold"
          title="折叠预览"
          @click="toggleCollapse"
        >
          <NavIcon name="panelCollapse" />
        </button>
      </header>

      <div class="sb-preview-stage">
        <div v-if="generating" class="sb-preview-empty">
          <div class="ep-assets-spinner" />
          <p>正在生成视频…</p>
        </div>

        <video
          v-else-if="hasVideo"
          ref="videoEl"
          class="sb-preview-video"
          :src="videoUrl!"
          :poster="poster || undefined"
          controls
          playsinline
          preload="metadata"
        />

        <div v-else class="sb-preview-empty">
          <div class="sb-preview-empty-ico">
            <NavIcon name="produce" />
          </div>
          <p>暂无生成视频</p>
          <small>点击下方「生成视频」后在此预览</small>
        </div>
      </div>
    </template>
  </aside>
</template>

<script setup lang="ts">
import type { ProjectTreeNode } from '@/types'
import EpisodeVideoList from '@/components/workspace/stages/EpisodeVideoList.vue'

/** 分集视频 — 仅列表；Agent / 自由分镜跳转到独立分镜页 */
defineProps<{
  episode: ProjectTreeNode
  episodes?: ProjectTreeNode[]
  projectName: string
  projectId?: string
}>()

const emit = defineEmits<{
  episodesChanged: []
}>()
</script>

<template>
  <div class="ws-stage sb-stage is-list">
    <EpisodeVideoList
      :episodes="(episodes?.length ? episodes : [episode]).filter((n) => n.type === 'episode')"
      :project-id="projectId || ''"
      @episodes-changed="emit('episodesChanged')"
    />
  </div>
</template>

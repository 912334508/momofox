<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { WorkflowStageId } from '@/types'

/** 工作流主链路：剧本大纲 → 资产库 → 分集视频（截图式胶囊） */
defineProps<{
  activeStage: WorkflowStageId
}>()

const emit = defineEmits<{
  change: [id: WorkflowStageId]
}>()

const { t } = useI18n()

const STAGES: WorkflowStageId[] = ['script', 'assets', 'storyboard']
</script>

<template>
  <nav class="ws-flow-main" aria-label="workflow">
    <button
      v-for="(stage, idx) in STAGES"
      :key="stage"
      type="button"
      class="ws-flow-step"
      :class="{ active: activeStage === stage }"
      @click="emit('change', stage)"
    >
      {{ idx + 1 }}. {{ t(`workflow.${stage}`) }}
    </button>
  </nav>
</template>

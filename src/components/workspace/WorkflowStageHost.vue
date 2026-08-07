<script setup lang="ts">
import type { ProjectTreeNode, WorkflowStageId } from '@/types'
import StageEmpty from '@/components/workspace/stages/StageEmpty.vue'
import ScriptStage from '@/components/workspace/stages/ScriptStage.vue'
import AssetsStage from '@/components/workspace/stages/AssetsStage.vue'
import StoryboardStage from '@/components/workspace/stages/StoryboardStage.vue'

/**
 * 工作流阶段宿主 — 按 stage 切换独立模块
 * 新增阶段：注册到 stageMap 即可，互不影响
 */
defineProps<{
  stage: WorkflowStageId
  episode: ProjectTreeNode | null
  projectName: string
  projectId: string
}>()

const emit = defineEmits<{
  scriptImported: []
  nextStep: []
}>()

const stageMap = {
  script: ScriptStage,
  assets: AssetsStage,
  storyboard: StoryboardStage,
} as const

const STAGE_TITLE: Record<WorkflowStageId, string> = {
  script: '剧本',
  assets: '资产',
  storyboard: '分镜制作',
}
</script>

<template>
  <StageEmpty
    v-if="!episode"
    :title="STAGE_TITLE[stage]"
    :hint="`请先选择或新建一集，再开始${STAGE_TITLE[stage]}`"
  />
  <component
    :is="stageMap[stage]"
    v-else
    :episode="episode"
    :project-name="projectName"
    :project-id="projectId"
    @imported="emit('scriptImported')"
    @next-step="emit('nextStep')"
  />
</template>

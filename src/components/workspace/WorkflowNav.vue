<script setup lang="ts">
import type { WorkflowStageId } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 工作流主链路：剧本 → 资产 → 分镜制作 */
defineProps<{
  activeStage: WorkflowStageId
}>()

const emit = defineEmits<{
  change: [id: WorkflowStageId]
}>()

const STAGES: { id: WorkflowStageId; label: string; icon: string }[] = [
  { id: 'script', label: '剧本', icon: 'script' },
  { id: 'assets', label: '资产', icon: 'assets' },
  { id: 'storyboard', label: '分镜制作', icon: 'storyboard' },
]
</script>

<template>
  <div class="ws-flow">
    <div class="ws-flow-spacer" aria-hidden="true" />
    <div class="ws-flow-main">
      <template v-for="(stage, idx) in STAGES" :key="stage.id">
        <span v-if="idx > 0" class="ws-flow-arrow" aria-hidden="true">
          <NavIcon name="chevronRight" />
        </span>
        <button
          type="button"
          class="ws-flow-step"
          :class="{ active: activeStage === stage.id }"
          @click="emit('change', stage.id)"
        >
          <span class="ws-flow-index">{{ idx + 1 }}</span>
          <NavIcon :name="stage.icon" />
          <span>{{ stage.label }}</span>
        </button>
      </template>
    </div>
    <!-- 阶段操作区（如「确认，进入下一步」由 ScriptStage Teleport 注入） -->
    <div id="ws-flow-actions" class="ws-flow-extra" />
  </div>
</template>

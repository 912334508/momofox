<script setup lang="ts">
/**
 * 模块操作栏宿主：只按 registry.topConsole 挂载。
 * 各 kind 操作栏自包含（inject ffCanvas），此处禁止转发业务事件。
 */
import { computed, type Component } from 'vue'
import { getNodeDefinition } from '@/canvas/registry'
import type { CanvasFlowNode } from '@/types/canvas'

const props = defineProps<{
  node: CanvasFlowNode | null
}>()

function isVueComponent(v: unknown): v is Component {
  return v != null && (typeof v === 'object' || typeof v === 'function')
}

const panel = computed(() => {
  if (!props.node) return null
  const raw = getNodeDefinition(props.node.type)?.topConsole
  return isVueComponent(raw) ? raw : null
})
</script>

<template>
  <component
    :is="panel"
    v-if="node && panel"
    :key="`top-${node.id}`"
    :node="node"
  />
</template>

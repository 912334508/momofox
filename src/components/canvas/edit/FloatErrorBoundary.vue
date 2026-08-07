<script setup lang="ts">
/**
 * 隔离浮动层（操作栏 / 编辑栏）渲染错误，避免一个 kind 的面板拖垮其它栏。
 */
import { onErrorCaptured, ref, watch } from 'vue'

const props = defineProps<{
  /** 切换选中节点时清掉错误，允许重试 */
  resetKey?: string | null
}>()

const error = ref<unknown>(null)

watch(
  () => props.resetKey,
  () => {
    error.value = null
  },
)

onErrorCaptured((err) => {
  error.value = err
  console.error('[FilmFlow canvas float]', err)
  return false
})
</script>

<template>
  <slot v-if="!error" />
</template>

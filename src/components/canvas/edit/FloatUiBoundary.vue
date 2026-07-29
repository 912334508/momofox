<script setup lang="ts">
/**
 * 浮动层错误隔离：操作栏挂了不能拖死编辑栏（反之亦然）。
 */
import { onErrorCaptured, ref } from 'vue'

const failed = ref(false)

onErrorCaptured((err) => {
  console.error('[canvas float ui]', err)
  failed.value = true
  return false
})
</script>

<template>
  <slot v-if="!failed" />
</template>

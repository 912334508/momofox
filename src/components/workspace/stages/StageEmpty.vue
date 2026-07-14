<script setup lang="ts">
/** 未选择剧集时的统一空态 */
defineProps<{
  title: string
  hint?: string
}>()
</script>

<template>
  <div class="ws-stage">
    <header class="ws-stage-head">
      <h2>{{ title }}</h2>
    </header>
    <div class="ws-stage-empty">
      {{ hint || '请先在左侧选择或新建一集' }}
    </div>
  </div>
</template>

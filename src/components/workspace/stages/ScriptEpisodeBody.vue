<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { parseScriptLines } from '@/utils/parseScriptBody'

/** 分集正文 — 仅在父级展开时挂载，解析结果带短缓存 */
const props = defineProps<{
  body: string
}>()

const { t } = useI18n()

const lines = computed(() => parseScriptLines(props.body))
const empty = computed(() => !props.body.trim())
</script>

<template>
  <div v-if="empty" class="sa-ep-placeholder">{{ t('scriptAnalysis.episodePlaceholder') }}</div>
  <div v-else class="sa-ep-body">
    <p
      v-for="(line, i) in lines"
      :key="i"
      class="sa-line"
      :class="`is-${line.kind}`"
    >
      <template v-if="line.kind === 'scene'">### {{ line.text }}</template>
      <template v-else-if="line.kind === 'action'">△ {{ line.text }}</template>
      <template v-else-if="line.kind === 'dialogue'">
        <strong>{{ line.speaker }}</strong>
        <span v-if="line.direction" class="sa-line-dir">({{ line.direction }})</span>
        <span>: {{ line.text }}</span>
      </template>
      <template v-else>{{ line.text }}</template>
    </p>
  </div>
</template>

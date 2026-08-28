<script setup lang="ts">
import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTheme } from '@/composables/useTheme'

/** 全局应用主题，保证登录页弹窗与主站一致 */
useTheme()

const { t } = useI18n()

watchEffect(() => {
  document.title = t('common.brand')
})
</script>

<template>
  <RouterView />
</template>

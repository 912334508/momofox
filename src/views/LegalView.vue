<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

/** 服务条款 / 隐私政策占位页 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const kind = computed(() => (route.name === 'privacy' ? 'privacy' : 'terms'))
const title = computed(() => (kind.value === 'privacy' ? t('auth.privacy') : t('auth.terms')))
const body = computed(() =>
  kind.value === 'privacy' ? t('auth.privacyBody') : t('auth.termsBody'),
)
</script>

<template>
  <div class="legal-page">
    <header class="legal-head">
      <button type="button" class="asset-btn" @click="router.back()">{{ t('common.close') }}</button>
      <h1>{{ title }}</h1>
      <RouterLink class="asset-btn" :to="{ name: 'login' }">{{ t('auth.login') }}</RouterLink>
    </header>
    <article class="legal-body">
      <p v-for="(para, i) in body.split('\n')" :key="i">{{ para }}</p>
    </article>
  </div>
</template>

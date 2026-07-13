<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { pricingService } from '@/api'
import type { PricingPlan } from '@/types'

/** 定价面板 — 四档订阅方案 */
const loading = ref(true)
const plans = ref<PricingPlan[]>([])
const disclaimer = ref('')

onMounted(async () => {
  const data = await pricingService.getPricing()
  plans.value = data.plans
  disclaimer.value = data.disclaimer
  loading.value = false
})

/** 鼠标悬停时更新 radial-gradient 中心点 */
function onMouseMove(e: MouseEvent) {
  const card = e.currentTarget as HTMLElement
  const r = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
  card.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`)
}
</script>

<template>
  <div v-if="!loading">
    <div class="pricing-grid">
      <div
        v-for="plan in plans"
        :key="plan.id"
        class="price-card"
        :class="{ featured: plan.featured }"
        @mousemove="onMouseMove"
      >
        <div v-if="plan.badge" class="badge">{{ plan.badge }}</div>
        <h4>{{ plan.name }}</h4>
        <div class="amount">
          ¥{{ plan.price }}<span class="amount-sub">/月</span>
        </div>
        <ul>
          <li v-for="(feat, i) in plan.features" :key="i">{{ feat }}</li>
        </ul>
        <button class="pbtn">{{ plan.buttonText }}</button>
      </div>
    </div>
    <p class="pricing-disclaimer">{{ disclaimer }}</p>
  </div>
</template>

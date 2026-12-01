<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

export type HomeBannerSlide = {
  id: string
  kicker: string
  title: string
  sub: string
  image: string
}

const props = defineProps<{
  slides: HomeBannerSlide[]
}>()

const { t } = useI18n()

const index = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

function go(i: number) {
  const len = props.slides.length
  if (!len) return
  index.value = (i + len) % len
}

function restart() {
  if (timer) clearInterval(timer)
  if (props.slides.length <= 1) return
  timer = setInterval(() => go(index.value + 1), 5200)
}

function pause() {
  if (timer) clearInterval(timer)
  timer = null
}

onMounted(() => restart())
onUnmounted(() => pause())

watch(
  () => props.slides.length,
  () => {
    index.value = 0
    restart()
  },
)
</script>

<template>
  <div v-if="slides.length" class="banner-stage">
    <div class="hero-banner" data-banner @mouseenter="pause" @mouseleave="restart">
      <div
        class="banner-track"
        :style="{ transform: `translate3d(-${index * 100}%, 0, 0)` }"
      >
        <div v-for="(slide, i) in slides" :key="slide.id" class="banner-slide">
          <div class="banner-copy">
            <div class="banner-kicker">
              <span class="pulse-indicator" />
              {{ slide.kicker }}
            </div>
            <h2 class="banner-title">{{ slide.title }}</h2>
            <p class="banner-sub">{{ slide.sub }}</p>
          </div>
          <div class="banner-visual">
            <img
              :src="slide.image"
              :alt="slide.title"
              :loading="i === 0 ? 'eager' : 'lazy'"
              decoding="async"
            />
            <div class="banner-specks" />
          </div>
        </div>
      </div>
      <button
        v-if="slides.length > 1"
        class="banner-nav-btn prev"
        type="button"
        :aria-label="t('create.home.bannerPrev')"
        @click="go(index - 1); restart()"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <button
        v-if="slides.length > 1"
        class="banner-nav-btn next"
        type="button"
        :aria-label="t('create.home.bannerNext')"
        @click="go(index + 1); restart()"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>
      <div v-if="slides.length > 1" class="banner-dots">
        <button
          v-for="(slide, i) in slides"
          :key="slide.id"
          type="button"
          class="banner-dot"
          :class="{ active: index === i }"
          :aria-label="slide.title"
          @click="go(i); restart()"
        />
      </div>
    </div>
  </div>
</template>

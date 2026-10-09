<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { examplesService } from '@/api'
import NavIcon from '@/components/shared/NavIcon.vue'
import type { ExampleItem, ExampleMediaSlide } from '@/types'
import { currentLocaleTag } from '@/utils/format'

/** 示例全屏展台（旧版设计保留）— 主区轮播 + 底部横向列表 */
const { t } = useI18n()

const loading = ref(true)
const examples = ref<ExampleItem[]>([])
const activeIndex = ref(0)
const slideIndex = ref(0)
const isPlaying = ref(false)
const thumbRailRef = ref<HTMLElement | null>(null)
const heroVideoRef = ref<HTMLVideoElement | null>(null)

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=80&q=80'

onMounted(async () => {
  examples.value = await examplesService.getExamples()
  loading.value = false
  await nextTick()
  tryAutoplay()
})

const activeExample = computed(() => examples.value[activeIndex.value])

const activeSlides = computed<ExampleMediaSlide[]>(() => {
  const ex = activeExample.value
  if (!ex) return []
  if (ex.slides?.length) return ex.slides
  return [{ type: 'image', src: ex.img }]
})

const currentSlide = computed(() => activeSlides.value[slideIndex.value] ?? activeSlides.value[0])

const hasMultipleSlides = computed(() => activeSlides.value.length > 1)

const isVideoSlide = computed(() => currentSlide.value?.type === 'video')

function exampleMediaType(ex: ExampleItem): 'video' | 'image' {
  const slide = ex.slides?.[0]
  return slide?.type === 'video' ? 'video' : 'image'
}

function exampleMediaLabel(ex: ExampleItem) {
  return exampleMediaType(ex) === 'video' ? t('examples.mediaVideo') : t('examples.mediaImage')
}

function formatUpdatedAt(dateStr: string) {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  const datetime = new Intl.DateTimeFormat(currentLocaleTag(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
  return t('examples.updatedAt', { datetime })
}

function pauseVideo() {
  isPlaying.value = false
  const video = heroVideoRef.value
  if (video) video.pause()
}

async function tryAutoplay() {
  if (!isVideoSlide.value) {
    isPlaying.value = false
    return
  }
  await nextTick()
  const video = heroVideoRef.value
  if (!video) return
  try {
    await video.play()
    isPlaying.value = true
  } catch {
    video.muted = true
    try {
      await video.play()
      isPlaying.value = true
    } catch {
      isPlaying.value = false
    }
  }
}

function selectExample(index: number) {
  if (index === activeIndex.value) return
  pauseVideo()
  activeIndex.value = index
  slideIndex.value = 0
  scrollThumbIntoView(index)
}

function prevSlide() {
  if (!hasMultipleSlides.value) return
  pauseVideo()
  slideIndex.value = (slideIndex.value - 1 + activeSlides.value.length) % activeSlides.value.length
}

function nextSlide() {
  if (!hasMultipleSlides.value) return
  pauseVideo()
  slideIndex.value = (slideIndex.value + 1) % activeSlides.value.length
}

async function togglePlay() {
  const video = heroVideoRef.value
  if (!video || !isVideoSlide.value) return
  if (video.paused) {
    try {
      await video.play()
      isPlaying.value = true
    } catch {
      isPlaying.value = false
    }
  } else {
    video.pause()
    isPlaying.value = false
  }
}

function scrollThumbRail(delta: number) {
  const rail = thumbRailRef.value
  if (!rail) return
  rail.scrollBy({ left: delta, behavior: 'smooth' })
}

function selectSlide(index: number) {
  pauseVideo()
  slideIndex.value = index
}

function scrollThumbIntoView(index: number) {
  const rail = thumbRailRef.value
  if (!rail) return
  const thumb = rail.children[index] as HTMLElement | undefined
  if (!thumb) return
  const left = thumb.offsetLeft - rail.clientWidth / 2 + thumb.clientWidth / 2
  rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
}

watch(slideIndex, () => {
  tryAutoplay()
})

watch(activeIndex, (index) => {
  scrollThumbIntoView(index)
  tryAutoplay()
})
</script>

<template>
  <div v-if="!loading && activeExample" class="examples-showcase">
    <div class="ex-showcase-media">
      <video
        v-if="isVideoSlide"
        ref="heroVideoRef"
        class="ex-showcase-media-el"
        :src="currentSlide.src"
        :poster="currentSlide.poster || activeExample.img"
        autoplay
        playsinline
        preload="auto"
        @canplay="tryAutoplay"
        @ended="isPlaying = false"
        @pause="isPlaying = false"
        @play="isPlaying = true"
      />
      <img
        v-else
        class="ex-showcase-media-el"
        :src="currentSlide.src"
        :alt="activeExample.title"
      />

      <div class="ex-showcase-media-dim" aria-hidden="true" />

      <button
        v-if="hasMultipleSlides"
        type="button"
        class="ex-showcase-slide-nav ex-showcase-slide-nav--prev"
        :title="t('examples.slidePrev')"
        @click="prevSlide"
      >
        <NavIcon name="chevronLeft" />
      </button>
      <button
        v-if="hasMultipleSlides"
        type="button"
        class="ex-showcase-slide-nav ex-showcase-slide-nav--next"
        :title="t('examples.slideNext')"
        @click="nextSlide"
      >
        <NavIcon name="chevronRight" />
      </button>

      <div v-if="hasMultipleSlides" class="ex-showcase-dots">
        <button
          v-for="(_, i) in activeSlides"
          :key="i"
          type="button"
          class="ex-showcase-dot"
          :class="{ active: i === slideIndex }"
          @click="selectSlide(i)"
        />
      </div>

      <div class="ex-showcase-controls">
        <button
          v-if="isVideoSlide"
          type="button"
          class="ex-showcase-ctrl ex-showcase-ctrl--circle ex-showcase-ctrl--media"
          :title="isPlaying ? t('examples.pause') : t('examples.play')"
          @click="togglePlay"
        >
          <NavIcon :name="isPlaying ? 'pause' : 'play'" />
        </button>
        <button type="button" class="ex-showcase-ctrl ex-showcase-ctrl--pill">
          <NavIcon name="camera" />
          <span>{{ t('examples.viewProcess') }}</span>
        </button>
        <button type="button" class="ex-showcase-ctrl ex-showcase-ctrl--circle" :title="t('examples.like')">
          <NavIcon name="heart" />
        </button>
        <button type="button" class="ex-showcase-ctrl ex-showcase-ctrl--circle" :title="t('examples.share')">
          <NavIcon name="share" />
        </button>
      </div>
    </div>

    <header class="ex-showcase-top">
      <div class="ex-showcase-top-left">
        <div class="ex-showcase-author">
          <img
            class="ex-showcase-avatar"
            :src="activeExample.authorAvatar || DEFAULT_AVATAR"
            :alt="activeExample.author"
          />
          <span class="ex-showcase-author-name">{{ activeExample.author }}</span>
          <NavIcon v-if="activeExample.verified" name="check" class="ex-showcase-verified" />
        </div>

        <span class="ex-showcase-top-divider" aria-hidden="true" />

        <h1 class="ex-showcase-title">{{ activeExample.title }}</h1>
      </div>

      <div class="ex-showcase-top-right">
        <time class="ex-showcase-updated">{{ formatUpdatedAt(activeExample.updatedAt) }}</time>
        <span v-if="activeExample.hasAiContent" class="ex-showcase-ai-tag">{{ t('examples.aiTag') }}</span>
      </div>
    </header>

    <div class="ex-showcase-rail">
      <button
        type="button"
        class="ex-showcase-rail-nav"
        :title="t('examples.scrollPrev')"
        @click="scrollThumbRail(-280)"
      >
        <NavIcon name="chevronLeft" />
      </button>

      <div class="ex-showcase-rail-inner">
        <div ref="thumbRailRef" class="ex-showcase-thumbs">
          <button
            v-for="(ex, index) in examples"
            :key="ex.id"
            type="button"
            class="ex-showcase-thumb"
            :class="{ active: index === activeIndex }"
            @click="selectExample(index)"
          >
            <img :src="ex.img" :alt="ex.title" />
            <span
              class="ex-showcase-thumb-badge"
              :title="exampleMediaLabel(ex)"
            >
              <NavIcon
                :name="exampleMediaType(ex) === 'video' ? 'videoPlay' : 'imageFrame'"
              />
              <span class="ex-showcase-thumb-badge-text">{{ exampleMediaLabel(ex) }}</span>
            </span>
          </button>
        </div>
      </div>

      <button
        type="button"
        class="ex-showcase-rail-nav"
        :title="t('examples.scrollNext')"
        @click="scrollThumbRail(280)"
      >
        <NavIcon name="chevronRight" />
      </button>
    </div>
  </div>
</template>

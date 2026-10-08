<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

export type PricingBannerVariant = 'hero' | 'split' | 'mesh' | 'cinema'

export type PricingBannerSlide = {
  id: string
  kicker: string
  title: string
  sub: string
  image: string
  variant: PricingBannerVariant
}

const props = defineProps<{
  slides: PricingBannerSlide[]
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
  timer = setInterval(() => go(index.value + 1), 5600)
}

function pause() {
  if (timer) clearInterval(timer)
  timer = null
}

watch(
  () => props.slides.length,
  () => {
    index.value = 0
    restart()
  },
)

onMounted(() => restart())
onUnmounted(() => pause())
</script>

<template>
  <div v-if="slides.length" class="pricing-banner-stage">
    <div
      class="pricing-banner-frame"
      @mouseenter="pause"
      @mouseleave="restart"
    >
      <div
        class="pricing-banner-track"
        :style="{ transform: `translate3d(-${index * 100}%, 0, 0)` }"
      >
        <article
          v-for="slide in slides"
          :key="slide.id"
          class="pricing-banner-slide"
          :class="`is-${slide.variant}`"
        >
          <div
            v-if="slide.variant === 'hero' || slide.variant === 'cinema'"
            class="pricing-banner-bg"
            :style="{ backgroundImage: `url(${slide.image})` }"
          />
          <div v-if="slide.variant === 'mesh'" class="pricing-banner-mesh" aria-hidden="true">
            <span class="blob a" />
            <span class="blob b" />
            <span class="blob c" />
          </div>

          <div class="pricing-banner-inner">
            <div class="pricing-banner-copy">
              <div class="pricing-banner-kicker">
                <span class="pulse" />
                {{ slide.kicker }}
              </div>
              <h2 class="pricing-banner-title">{{ slide.title }}</h2>
              <p class="pricing-banner-sub">{{ slide.sub }}</p>
            </div>

            <div v-if="slide.variant === 'split'" class="pricing-banner-visual">
              <img :src="slide.image" :alt="slide.title" />
              <div class="pricing-banner-specks" />
            </div>
          </div>

          <div v-if="slide.variant === 'cinema'" class="cinema-bars" aria-hidden="true">
            <span />
            <span />
          </div>
        </article>
      </div>

      <button
        v-if="slides.length > 1"
        type="button"
        class="pricing-banner-nav prev"
        :aria-label="t('create.home.bannerPrev')"
        @click="go(index - 1); restart()"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <button
        v-if="slides.length > 1"
        type="button"
        class="pricing-banner-nav next"
        :aria-label="t('create.home.bannerNext')"
        @click="go(index + 1); restart()"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>

      <div v-if="slides.length > 1" class="pricing-banner-dots">
        <button
          v-for="(slide, i) in slides"
          :key="slide.id"
          type="button"
          class="pricing-banner-dot"
          :class="{ active: index === i }"
          :aria-label="slide.title"
          @click="go(i); restart()"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.pricing-banner-stage {
  margin-bottom: 28px;
}

.pricing-banner-frame {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  border: 1px solid color-mix(in srgb, var(--text) 12%, transparent);
  background: #0c0c10;
}

.pricing-banner-track {
  display: flex;
  width: 100%;
  transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}

.pricing-banner-slide {
  position: relative;
  flex: 0 0 100%;
  min-height: 196px;
  overflow: hidden;
}

.pricing-banner-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
}

.pricing-banner-slide.is-hero .pricing-banner-bg {
  filter: saturate(1.05) contrast(1.05);
}

.pricing-banner-slide.is-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    100deg,
    rgba(0, 0, 0, 0.78) 0%,
    rgba(0, 0, 0, 0.4) 48%,
    rgba(0, 0, 0, 0.12) 100%
  );
}

.pricing-banner-slide.is-cinema .pricing-banner-bg {
  transform: scale(1.04);
  filter: grayscale(0.15) contrast(1.1) brightness(0.85);
}

.pricing-banner-slide.is-cinema::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(8, 8, 12, 0.88) 0%, rgba(8, 8, 12, 0.35) 55%, rgba(8, 8, 12, 0.2) 100%),
    linear-gradient(0deg, rgba(0, 0, 0, 0.45), transparent 40%, transparent 60%, rgba(0, 0, 0, 0.45));
}

.cinema-bars {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.cinema-bars span {
  position: absolute;
  left: 0;
  right: 0;
  height: 18px;
  background: #050507;
}

.cinema-bars span:first-child {
  top: 0;
}

.cinema-bars span:last-child {
  bottom: 0;
}

.pricing-banner-mesh {
  position: absolute;
  inset: 0;
  background: radial-gradient(120% 80% at 10% 20%, #1b2740 0%, #0b0d14 55%, #121018 100%);
  overflow: hidden;
}

.pricing-banner-mesh .blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(36px);
  opacity: 0.7;
}

.pricing-banner-mesh .blob.a {
  width: 220px;
  height: 220px;
  top: -40px;
  right: 12%;
  background: #3b82f6;
}

.pricing-banner-mesh .blob.b {
  width: 180px;
  height: 180px;
  bottom: -50px;
  left: 18%;
  background: #22d3ee;
}

.pricing-banner-mesh .blob.c {
  width: 140px;
  height: 140px;
  top: 30%;
  left: 48%;
  background: #a78bfa;
  opacity: 0.45;
}

.pricing-banner-slide.is-split {
  background: linear-gradient(120deg, #101218 0%, #171a24 55%, #0f121a 100%);
}

.pricing-banner-inner {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1.2fr 0.9fr;
  gap: 16px;
  align-items: center;
  min-height: 196px;
  padding: 28px 36px;
}

.pricing-banner-slide.is-hero .pricing-banner-inner,
.pricing-banner-slide.is-mesh .pricing-banner-inner,
.pricing-banner-slide.is-cinema .pricing-banner-inner {
  grid-template-columns: 1fr;
  max-width: 640px;
}

.pricing-banner-copy {
  color: #f5f7fb;
}

.pricing-banner-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: color-mix(in srgb, #fff 78%, transparent);
}

.pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #5b9dff;
  box-shadow: 0 0 0 0 rgba(91, 157, 255, 0.55);
  animation: pricing-pulse 1.8s ease-out infinite;
}

.pricing-banner-slide.is-mesh .pulse {
  background: #22d3ee;
  box-shadow: 0 0 0 0 rgba(34, 211, 238, 0.5);
}

.pricing-banner-slide.is-cinema .pulse {
  background: #f59e0b;
  box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.5);
}

@keyframes pricing-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(91, 157, 255, 0.5);
  }
  70% {
    box-shadow: 0 0 0 10px rgba(91, 157, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(91, 157, 255, 0);
  }
}

.pricing-banner-title {
  margin: 0 0 8px;
  font-size: 28px;
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.pricing-banner-sub {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: color-mix(in srgb, #fff 78%, transparent);
  max-width: 46ch;
}

.pricing-banner-visual {
  position: relative;
  height: 148px;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, #fff 14%, transparent);
}

.pricing-banner-visual img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.pricing-banner-specks {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, rgba(255, 255, 255, 0.35) 0.6px, transparent 0.8px);
  background-size: 18px 18px;
  opacity: 0.35;
  mix-blend-mode: soft-light;
}

.pricing-banner-nav {
  position: absolute;
  top: 50%;
  z-index: 3;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  cursor: pointer;
  backdrop-filter: blur(6px);
}

.pricing-banner-nav:hover {
  background: rgba(0, 0, 0, 0.65);
}

.pricing-banner-nav.prev {
  left: 10px;
}

.pricing-banner-nav.next {
  right: 10px;
}

.pricing-banner-dots {
  position: absolute;
  left: 50%;
  bottom: 12px;
  z-index: 3;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
}

.pricing-banner-dot {
  width: 7px;
  height: 7px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.35);
  cursor: pointer;
  padding: 0;
}

.pricing-banner-dot.active {
  width: 18px;
  background: #fff;
}

@media (max-width: 860px) {
  .pricing-banner-inner {
    grid-template-columns: 1fr;
    padding: 22px 20px 34px;
  }

  .pricing-banner-visual {
    height: 120px;
  }

  .pricing-banner-title {
    font-size: 22px;
  }
}
</style>

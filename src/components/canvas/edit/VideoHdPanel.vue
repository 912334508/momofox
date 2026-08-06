<script setup lang="ts">
/**
 * 视频节点 · 高清弹窗
 * 风格对齐抽帧 / 超分等 media 弹窗
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  VIDEO_HD_RESOLUTIONS,
  VIDEO_HD_VERSIONS,
  defaultVideoHdResolution,
  isVideoHdResolutionEnabled,
  videoHdCreditCost,
  type VideoHdResolution,
  type VideoHdSubmitPayload,
  type VideoHdVersion,
} from '@/canvas/videoHd'

const props = defineProps<{
  open: boolean
  submitting?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: VideoHdSubmitPayload]
}>()

const { t } = useI18n()

const version = ref<VideoHdVersion>('fast')
const resolution = ref<VideoHdResolution>('4k')

const creditCost = computed(() => videoHdCreditCost(version.value, resolution.value))

function setVersion(id: VideoHdVersion) {
  version.value = id
  if (!isVideoHdResolutionEnabled(id, resolution.value)) {
    resolution.value = defaultVideoHdResolution(id)
  }
}

function setResolution(id: VideoHdResolution) {
  if (!isVideoHdResolutionEnabled(version.value, id)) return
  resolution.value = id
}

function onSubmit() {
  if (props.submitting) return
  if (!isVideoHdResolutionEnabled(version.value, resolution.value)) return
  emit('submit', {
    version: version.value,
    resolution: resolution.value,
    creditCost: creditCost.value,
  })
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    version.value = 'fast'
    resolution.value = defaultVideoHdResolution('fast')
  },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ff-video-hd-mask nodrag nopan nowheel"
      role="presentation"
      @click.self="emit('close')"
    >
      <section
        class="ff-video-hd-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="t('canvas.videoHd.title')"
        @click.stop
      >
        <header class="ff-video-hd-head">
          <div>
            <h3>{{ t('canvas.videoHd.title') }}</h3>
            <p>{{ t('canvas.videoHd.subtitle') }}</p>
          </div>
          <span class="ff-action-credit" :title="t('canvas.videoConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" />
            {{ creditCost }}
          </span>
        </header>

        <div class="ff-video-hd-body">
          <div class="ff-video-hd-block">
            <div class="ff-video-hd-label">{{ t('canvas.videoHd.version') }}</div>
            <div
              class="ff-video-hd-options"
              role="radiogroup"
              :aria-label="t('canvas.videoHd.version')"
            >
              <button
                v-for="id in VIDEO_HD_VERSIONS"
                :key="id"
                type="button"
                class="ff-video-hd-opt"
                :class="{ active: version === id }"
                role="radio"
                :aria-checked="version === id"
                @click="setVersion(id)"
              >
                {{ t(`canvas.videoHd.versions.${id}`) }}
              </button>
            </div>
          </div>

          <div class="ff-video-hd-block">
            <div class="ff-video-hd-label">{{ t('canvas.videoHd.resolution') }}</div>
            <div
              class="ff-video-hd-options"
              role="radiogroup"
              :aria-label="t('canvas.videoHd.resolution')"
            >
              <button
                v-for="id in VIDEO_HD_RESOLUTIONS"
                :key="id"
                type="button"
                class="ff-video-hd-opt"
                :class="{
                  active: resolution === id,
                  disabled: !isVideoHdResolutionEnabled(version, id),
                }"
                role="radio"
                :aria-checked="resolution === id"
                :disabled="!isVideoHdResolutionEnabled(version, id)"
                @click="setResolution(id)"
              >
                {{ t(`canvas.videoHd.resolutions.${id}`) }}
              </button>
            </div>
          </div>
        </div>

        <footer class="ff-video-hd-foot">
          <button type="button" class="ff-video-hd-cancel" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="ff-video-hd-submit"
            :disabled="submitting"
            :title="t('canvas.videoHd.submit')"
            @click="onSubmit"
          >
            <NavIcon name="sendUp" />
            <span>{{ t('canvas.videoHd.submit') }}</span>
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-video-hd-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(15, 18, 26, 0.42);
  backdrop-filter: blur(6px);
}
.ff-video-hd-dialog {
  width: min(440px, calc(100vw - 32px));
  padding: 22px 20px 16px;
  border: 1px solid color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 22%, #e4e4e7);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.2);
}
:root[data-theme='dark'] .ff-video-hd-dialog {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 36%, #4b5568);
  background: rgba(30, 35, 48, 0.98);
  box-shadow: 0 22px 56px rgba(0, 0, 0, 0.45);
}
.ff-video-hd-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.ff-video-hd-head h3 {
  margin: 0;
  color: #18181b;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ff-video-hd-head p {
  margin: 8px 0 0;
  color: #71717a;
  font-size: 13px;
  line-height: 1.5;
}
:root[data-theme='dark'] .ff-video-hd-head h3 {
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-video-hd-head p {
  color: #a1a1aa;
}
.ff-video-hd-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-bottom: 22px;
}
.ff-video-hd-label {
  margin-bottom: 10px;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
}
:root[data-theme='dark'] .ff-video-hd-label {
  color: #a1a1aa;
}
.ff-video-hd-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ff-video-hd-opt {
  flex: 1 1 auto;
  min-width: 0;
  height: 40px;
  padding: 0 12px;
  border: 1px solid #e4e4e7;
  border-radius: 12px;
  background: #fff;
  color: #52525b;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}
.ff-video-hd-opt:hover:not(.active):not(:disabled) {
  background: #f4f4f5;
  border-color: #d4d4d8;
}
.ff-video-hd-opt.active {
  border-color: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 55%, #e4e4e7);
  background: color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 12%, #fff);
  color: var(--nav-active-solid, #7c3aed);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid, #8b5cf6) 18%, transparent);
}
.ff-video-hd-opt:disabled,
.ff-video-hd-opt.disabled {
  opacity: 0.38;
  cursor: not-allowed;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-video-hd-opt {
  border-color: #3f4654;
  background: #1a1f2b;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-video-hd-opt:hover:not(.active):not(:disabled) {
  background: #2a3140;
  border-color: #4b5568;
}
:root[data-theme='dark'] .ff-video-hd-opt.active {
  border-color: color-mix(in srgb, var(--nav-active-solid, #818cf8) 50%, #4b5568);
  background: color-mix(in srgb, var(--nav-active-solid, #818cf8) 18%, #1e2330);
  color: #c4b5fd;
}
.ff-video-hd-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.ff-video-hd-cancel {
  height: 40px;
  padding: 0 14px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: #71717a;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ff-video-hd-cancel:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-video-hd-cancel {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-video-hd-cancel:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-video-hd-submit {
  height: 40px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: var(--ff-action-bg);
  color: #fff;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px var(--ff-action-shadow);
  transition:
    transform 0.15s ease,
    filter 0.15s ease,
    opacity 0.15s ease;
}
.ff-video-hd-submit:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.ff-video-hd-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.ff-video-hd-submit :deep(.icon) {
  width: 15px;
  height: 15px;
  display: inline-flex;
  color: #fff;
}
.ff-video-hd-submit :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #fff;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>

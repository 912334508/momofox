<script setup lang="ts">
/**
 * 分镜节点 — 画布上是进度卡片；点进去弹窗编辑场次 / 镜头列表。
 * 场次、镜头各自保留 videoUrl，并可选中为后续生成视频的目标。
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  addStoryboardSegment,
  addStoryboardShot,
  emptyStoryboard,
  patchStoryboardSegment,
  patchStoryboardShot,
  removeStoryboardSegment,
  removeStoryboardShot,
  storyboardCounts,
  storyboardHeadline,
} from '@/canvas/storyboardModel'
import {
  defaultSizeFor,
  type CanvasNodeData,
  type CanvasNodeKind,
  type CanvasStoryboardPayload,
  type CanvasStoryboardSegment,
  type CanvasStoryboardShot,
  type CanvasStoryboardVideoTarget,
} from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)
const kind = computed(() => (props.type || 'storyboard') as CanvasNodeKind)
const defaultSize = computed(() => defaultSizeFor('storyboard'))
const nodeWidth = computed(() => props.data.width ?? defaultSize.value.width)
const nodeHeight = computed(() => props.data.height ?? defaultSize.value.height)

const payload = computed<CanvasStoryboardPayload>(() => props.data.storyboard ?? emptyStoryboard())
const counts = computed(() => storyboardCounts(payload.value))
const headline = computed(() =>
  storyboardHeadline(payload.value, props.data.title?.trim() || t('canvas.storyboard.fallbackTitle')),
)
const generating = computed(() => props.data.status === 'running')
const failed = computed(() => props.data.status === 'error')

const listOpen = ref(false)
const genStep = ref(0)
let genTimer = 0

const steps = computed(() => [
  { key: 'shots', label: t('canvas.storyboard.stepShots') },
  { key: 'assets', label: t('canvas.storyboard.stepAssets') },
  { key: 'prompts', label: t('canvas.storyboard.stepPrompts') },
])

/** 生成中按节拍点亮；完成后三步都勾上 */
const stepDone = computed(() => {
  if (generating.value) return genStep.value
  if (failed.value || counts.value.shots <= 0) return 0
  return 3
})

function onListKeydown(ev: KeyboardEvent) {
  if (ev.key !== 'Escape' || !listOpen.value) return
  ev.preventDefault()
  closeList()
}

function openList() {
  if (generating.value) return
  listOpen.value = true
  window.addEventListener('keydown', onListKeydown)
}

function closeList() {
  listOpen.value = false
  window.removeEventListener('keydown', onListKeydown)
}

watch(
  generating,
  (on) => {
    window.clearInterval(genTimer)
    if (on) closeList()
    if (!on) {
      genStep.value = 0
      return
    }
    genStep.value = 0
    genTimer = window.setInterval(() => {
      if (genStep.value < 3) genStep.value += 1
    }, 280)
  },
  { immediate: true },
)

onMounted(() => {
  if (props.data.width === 560 && props.data.height === 680) {
    bridge?.onUpdateData(
      props.id,
      { width: defaultSize.value.width, height: defaultSize.value.height },
      true,
    )
  }
})

onBeforeUnmount(() => {
  window.clearInterval(genTimer)
  window.removeEventListener('keydown', onListKeydown)
})

const editingKey = ref<string | null>(null)
const draft = ref('')
let cancelEdit = false

function padIndex(index: number) {
  return String(index).padStart(2, '0')
}

function escapeReg(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 旁白、对白记号收成正文，方便整段放进一个输入框 */
function plainPrompt(prompt: string) {
  const narration = t('canvas.storyboard.narration')
  return prompt
    .replace(/\{\s*\}[（(]\s*旁白\s*[）)]/g, narration)
    .replace(/[（(]\s*旁白\s*[）)]/g, narration)
    .replace(/\{([^{}]*)\}/g, (_match, inner: string) => inner.trim())
    .trim()
}

function shotInline(shot: CanvasStoryboardShot) {
  const head = t('canvas.storyboard.shotInline', {
    label: shot.label,
    camera: shot.camera.trim(),
    duration: t('canvas.storyboard.seconds', { n: Math.max(0, shot.durationSec || 0) }),
  })
  const body = plainPrompt(shot.prompt)
  return body ? `${head}\n${body}` : head
}

function parseShotInline(text: string, shot: CanvasStoryboardShot) {
  const normalized = text.replace(/\r\n/g, '\n')
  const breakAt = normalized.indexOf('\n')
  const head = (breakAt === -1 ? normalized : normalized.slice(0, breakAt)).trim()
  const body = breakAt === -1 ? '' : normalized.slice(breakAt + 1).replace(/^\n+/, '').replace(/\s+$/, '')
  const shotWord = escapeReg(t('canvas.storyboard.shot'))
  const cameraWord = escapeReg(t('canvas.storyboard.camera'))
  const durationWord = escapeReg(t('canvas.storyboard.durationLabel'))
  const re = new RegExp(
    `^${shotWord}\\s*[:：]\\s*(.*?)\\s*[,，、]\\s*${cameraWord}\\s*[:：]\\s*(.*)\\s*[,，、]\\s*${durationWord}\\s*[:：]\\s*(\\d+)`,
  )
  const matched = head.match(re)
  if (!matched) return null
  return {
    label: matched[1].trim() || shot.label,
    camera: matched[2].trim(),
    durationSec: Number(matched[3]),
    prompt: body,
    title: '',
  }
}

function writePayload(next: CanvasStoryboardPayload) {
  bridge?.onUpdateData(props.id, { storyboard: next }, true)
}

function writeTarget(target: CanvasStoryboardVideoTarget | undefined) {
  bridge?.onUpdateData(props.id, { storyboardVideoTarget: target }, true)
}

function videoTarget(): CanvasStoryboardVideoTarget | null {
  const target = props.data.storyboardVideoTarget
  if (!target) return null
  const segment = payload.value.episodes
    .flatMap((episode) => episode.segments)
    .find((item) => item.id === target.segmentId)
  if (!segment) return null
  if (target.scope === 'shot' && !segment.shots.some((shot) => shot.id === target.shotId)) return null
  return target
}

const activeVideo = computed(() => videoTarget())

const videoHint = computed(() => {
  const target = activeVideo.value
  if (!target) return ''
  return target.scope === 'scene'
    ? t('canvas.storyboard.videoTargetScene')
    : t('canvas.storyboard.videoTargetShot')
})

function armed(scope: 'scene' | 'shot', segmentId: string, shotId?: string) {
  const target = activeVideo.value
  if (!target || target.scope !== scope || target.segmentId !== segmentId) return false
  return scope === 'scene' || target.shotId === shotId
}

function toggleVideo(scope: 'scene' | 'shot', segmentId: string, shotId?: string) {
  if (armed(scope, segmentId, shotId)) {
    writeTarget(undefined)
    return
  }
  writeTarget(scope === 'shot' ? { scope, segmentId, shotId } : { scope, segmentId })
}

function beginEdit(key: string, value: string) {
  cancelEdit = false
  editingKey.value = key
  draft.value = value
  void nextTick(() => {
    const el = document.querySelector<HTMLElement>(`[data-sb-edit="${CSS.escape(key)}"]`)
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.focus()
      el.select()
    }
  })
}

function onEditKeydown(ev: KeyboardEvent, multiline = false) {
  if (ev.isComposing || ev.keyCode === 229) return
  if (ev.key === 'Escape') {
    ev.preventDefault()
    cancelEdit = true
    editingKey.value = null
    return
  }
  if (ev.key === 'Enter' && (!multiline || ev.metaKey || ev.ctrlKey)) {
    ev.preventDefault()
    ;(ev.target as HTMLElement | null)?.blur()
  }
}

function closeEdit(key: string, apply: (value: string) => void) {
  if (editingKey.value !== key) return
  if (cancelEdit) {
    cancelEdit = false
    editingKey.value = null
    return
  }
  const value = draft.value
  editingKey.value = null
  apply(value)
}

function commitSceneTitle(segment: CanvasStoryboardSegment) {
  closeEdit(`scene:${segment.id}:title`, (value) => {
    const title = value.trim()
    if (title === segment.title) return
    writePayload(patchStoryboardSegment(payload.value, segment.id, { title }))
  })
}

function commitSceneNote(segment: CanvasStoryboardSegment) {
  closeEdit(`scene:${segment.id}:note`, (value) => {
    if (value === segment.sceneLabel) return
    writePayload(patchStoryboardSegment(payload.value, segment.id, { sceneLabel: value.trim() }))
  })
}

function beginShotEdit(shot: CanvasStoryboardShot) {
  const key = `shot:${shot.id}:body`
  if (editingKey.value === key) return
  cancelEdit = false
  editingKey.value = key
  draft.value = shotInline(shot)
}

function onShotInput(ev: Event) {
  const target = ev.target
  if (target instanceof HTMLTextAreaElement) draft.value = target.value
}

function commitShotText(segmentId: string, shot: CanvasStoryboardShot) {
  const key = `shot:${shot.id}:body`
  if (editingKey.value !== key) return
  if (cancelEdit) {
    cancelEdit = false
    editingKey.value = null
    return
  }
  const parsed = parseShotInline(draft.value, shot)
  editingKey.value = null
  if (!parsed) return
  if (
    parsed.label === shot.label &&
    parsed.camera === shot.camera.trim() &&
    parsed.durationSec === shot.durationSec &&
    parsed.prompt === plainPrompt(shot.prompt) &&
    !shot.title.trim()
  ) {
    return
  }
  writePayload(patchStoryboardShot(payload.value, segmentId, shot.id, parsed))
}

function onAddScene(episodeNo?: number) {
  const n = counts.value.scenes + 1
  writePayload(addStoryboardSegment(payload.value, t('canvas.storyboard.newScene', { n }), episodeNo))
}

function onRemoveScene(segmentId: string) {
  const target = props.data.storyboardVideoTarget
  if (target?.segmentId === segmentId) writeTarget(undefined)
  writePayload(removeStoryboardSegment(payload.value, segmentId))
}

function onAddShot(segmentId: string) {
  writePayload(addStoryboardShot(payload.value, segmentId))
}

function onRemoveShot(segmentId: string, shotId: string) {
  const target = props.data.storyboardVideoTarget
  if (target?.scope === 'shot' && target.shotId === shotId) writeTarget(undefined)
  writePayload(removeStoryboardShot(payload.value, segmentId, shotId))
}
</script>

<template>
  <CanvasNodeShell
    :id="id"
    :kind="kind"
    :node-data="data"
    :selected="isActive"
    :width="nodeWidth"
    :height="nodeHeight"
    :min-width="260"
    :min-height="300"
    root-class="ff-storyboard"
    :class="{ 'is-running': generating }"
  >
    <template #body>
      <div class="sb-card" :class="{ 'is-running': generating }" @dblclick.stop="openList">
        <div v-if="generating" class="sb-ring" aria-hidden="true"><i /></div>
        <div v-if="generating" class="sb-sweep" aria-hidden="true" />

        <div class="sb-card-title">
          <NavIcon name="script" />
          <span>{{ headline }}</span>
          <button
            type="button"
            class="sb-delete nodrag nopan"
            :title="t('canvas.deleteNode')"
            @click.stop="bridge?.onDelete(props.id)"
          >
            ×
          </button>
        </div>

        <div class="sb-card-mark" aria-hidden="true">
          <span class="sb-bars"><i /><i /><i /></span>
        </div>

        <ol class="sb-steps">
          <li
            v-for="(step, i) in steps"
            :key="step.key"
            class="sb-step"
            :class="{ done: stepDone > i, current: generating && stepDone === i }"
          >
            <span class="sb-step-top">
              <span class="sb-line" :class="{ on: i > 0 && stepDone >= i, hide: i === 0 }" />
              <span class="sb-dot">
                <svg v-if="stepDone > i" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3.5 8.2 6.4 11 12.5 4.8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <span class="sb-line" :class="{ on: stepDone > i + 1, hide: i === steps.length - 1 }" />
            </span>
            <span class="sb-step-label">{{ step.label }}</span>
          </li>
        </ol>

        <p v-if="failed" class="sb-card-error">
          {{
            !data.errorMessage || data.errorMessage === 'storyboard-generate-failed'
              ? t('canvas.storyboard.generateFailed')
              : data.errorMessage
          }}
        </p>

        <button
          type="button"
          class="sb-open nodrag nopan"
          :disabled="generating"
          @click.stop="openList"
        >
          <span>{{ generating ? t('canvas.storyboard.generating') : t('canvas.storyboard.openList') }}</span>
          <span v-if="!generating" aria-hidden="true">→</span>
        </button>
      </div>
    </template>
  </CanvasNodeShell>

  <Teleport to="body">
    <div
      v-if="listOpen"
      class="ff-text-fs-mask ff-storyboard-mask"
      role="presentation"
      @click.self="closeList"
    >
      <div
        class="sb-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="headline"
        @click.stop
      >
        <button
          type="button"
          class="sb-modal-close"
          :title="t('common.close')"
          :aria-label="t('common.close')"
          @click="closeList"
        >
          <NavIcon name="close" />
        </button>
        <div class="sb-body nowheel">
        <header class="sb-intro">
          <h2 class="sb-film">{{ headline }}</h2>
          <p class="sb-summary">
            {{
              t('canvas.storyboard.summary', {
                name: headline,
                scenes: counts.scenes,
                shots: counts.shots,
              })
            }}
          </p>
          <p v-if="videoHint" class="sb-video-hint">{{ videoHint }}</p>
          <p v-if="failed" class="sb-error">
            {{
              !data.errorMessage || data.errorMessage === 'storyboard-generate-failed'
                ? t('canvas.storyboard.generateFailed')
                : data.errorMessage
            }}
          </p>
        </header>

        <div v-if="generating && !counts.scenes" class="sb-loading">
          {{ t('canvas.storyboard.generating') }}
        </div>

        <div v-else-if="!counts.scenes" class="sb-empty">
          <p>{{ t('canvas.storyboard.empty') }}</p>
          <button type="button" class="sb-add" @click.stop="onAddScene()">
            <NavIcon name="plus" />
            <span>{{ t('canvas.storyboard.addScene') }}</span>
          </button>
        </div>

        <div v-else class="sb-episodes">
          <section v-for="episode in payload.episodes" :key="episode.episodeNo" class="sb-episode">
            <h3 v-if="payload.episodes.length > 1" class="sb-episode-name">{{ episode.name }}</h3>

            <article
              v-for="segment in episode.segments"
              :key="segment.id"
              class="sb-scene"
              :class="{ armed: armed('scene', segment.id) }"
            >
              <div class="sb-scene-head">
                <span class="sb-badge sb-badge-scene">
                  {{ t('canvas.storyboard.scene') }} {{ padIndex(segment.index) }}
                </span>
                <input
                  v-if="editingKey === `scene:${segment.id}:title`"
                  v-model="draft"
                  class="sb-title-input nodrag nopan"
                  :data-sb-edit="`scene:${segment.id}:title`"
                  :aria-label="t('canvas.storyboard.editTitle')"
                  @keydown.stop="onEditKeydown"
                  @blur="commitSceneTitle(segment)"
                />
                <button
                  v-else
                  type="button"
                  class="sb-title"
                  :title="t('canvas.storyboard.editTitle')"
                  @click.stop="beginEdit(`scene:${segment.id}:title`, segment.title)"
                >
                  {{ segment.title || t('canvas.storyboard.sceneTitlePh') }}
                </button>
                <span class="sb-dur">{{ t('canvas.storyboard.seconds', { n: segment.durationSec }) }}</span>
                <button
                  type="button"
                  class="sb-video"
                  :class="{ on: armed('scene', segment.id), ready: !!segment.videoUrl }"
                  :aria-pressed="armed('scene', segment.id)"
                  :title="segment.videoUrl ? t('canvas.storyboard.hasVideo') : t('canvas.storyboard.genVideo')"
                  @click.stop="toggleVideo('scene', segment.id)"
                >
                  <NavIcon name="videoPlay" />
                </button>
                <button
                  type="button"
                  class="sb-icon"
                  :title="t('canvas.storyboard.addShot')"
                  @click.stop="onAddShot(segment.id)"
                >
                  <NavIcon name="plus" />
                </button>
                <button
                  type="button"
                  class="sb-icon danger"
                  :title="t('canvas.storyboard.deleteScene')"
                  @click.stop="onRemoveScene(segment.id)"
                >
                  ×
                </button>
              </div>

              <div class="sb-field">
                <span class="sb-k">{{ t('canvas.storyboard.sceneNote') }}</span>
                <textarea
                  v-if="editingKey === `scene:${segment.id}:note`"
                  v-model="draft"
                  class="sb-area nodrag nopan"
                  rows="2"
                  :data-sb-edit="`scene:${segment.id}:note`"
                  :aria-label="t('canvas.storyboard.sceneNote')"
                  @keydown.stop="onEditKeydown($event, true)"
                  @blur="commitSceneNote(segment)"
                />
                <button
                  v-else
                  type="button"
                  class="sb-v"
                  :class="{ placeholder: !segment.sceneLabel.trim() }"
                  @click.stop="beginEdit(`scene:${segment.id}:note`, segment.sceneLabel)"
                >
                  {{ segment.sceneLabel.trim() || t('canvas.storyboard.emptyField') }}
                </button>
              </div>

              <div v-if="segment.assets.length" class="sb-assets">
                <span class="sb-k">{{ t('canvas.storyboard.assets') }}</span>
                <span v-for="asset in segment.assets" :key="asset.id" class="sb-asset">{{ asset.name }}</span>
              </div>

              <div class="sb-shots">
                <article
                  v-for="shot in segment.shots"
                  :key="shot.id"
                  class="sb-shot"
                  :class="{ armed: armed('shot', segment.id, shot.id) }"
                >
                  <div class="sb-shot-actions">
                    <button
                      type="button"
                      class="sb-video"
                      :class="{ on: armed('shot', segment.id, shot.id), ready: !!shot.videoUrl }"
                      :aria-pressed="armed('shot', segment.id, shot.id)"
                      :title="shot.videoUrl ? t('canvas.storyboard.hasVideo') : t('canvas.storyboard.genVideo')"
                      @click.stop="toggleVideo('shot', segment.id, shot.id)"
                    >
                      <NavIcon name="videoPlay" />
                    </button>
                    <button
                      type="button"
                      class="sb-icon danger"
                      :title="t('canvas.storyboard.deleteShot')"
                      @click.stop="onRemoveShot(segment.id, shot.id)"
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    class="sb-shot-box nodrag nopan nowheel"
                    rows="4"
                    :value="editingKey === `shot:${shot.id}:body` ? draft : shotInline(shot)"
                    :aria-label="t('canvas.storyboard.shot')"
                    @focus="beginShotEdit(shot)"
                    @input="onShotInput"
                    @keydown.stop="onEditKeydown($event, true)"
                    @blur="commitShotText(segment.id, shot)"
                  />
                </article>

                <button type="button" class="sb-add sb-add-shot" @click.stop="onAddShot(segment.id)">
                  <NavIcon name="plus" />
                  <span>{{ t('canvas.storyboard.addShot') }}</span>
                </button>
              </div>
            </article>

            <button type="button" class="sb-add" @click.stop="onAddScene(episode.episodeNo)">
              <NavIcon name="plus" />
              <span>{{ t('canvas.storyboard.addScene') }}</span>
            </button>
          </section>
        </div>
      </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-storyboard {
  --sb-card: #f9f9f9;
  --sb-card-ink: #18181b;
  --sb-card-muted: #71717a;
  --sb-card-line: #e4e4e7;
  --sb-card-btn: #18181b;
  --sb-card-btn-ink: #fafafa;
  --sb-bg: #f7f7f8;
  --sb-scene: #ffffff;
  --sb-shot: #f3f1ea;
  --sb-ink: #27272a;
  --sb-muted: #71717a;
  --sb-line: color-mix(in srgb, var(--text) 10%, transparent);
  min-width: 260px;
  min-height: 300px;
  display: flex;
  flex-direction: column;
  background: transparent;
  border: none;
  box-shadow: none;
  color: var(--sb-card-ink);
  font-size: var(--ff-node-font-size);
  overflow: visible;
}
:root[data-theme='dark'] .ff-storyboard {
  --sb-card: #2c2c30;
  --sb-card-ink: #f5f5f5;
  --sb-card-muted: #9b9ba3;
  --sb-card-line: rgba(255, 255, 255, 0.1);
  --sb-card-btn: #161618;
  --sb-card-btn-ink: #fafafa;
  --sb-bg: #171b26;
  --sb-scene: #222838;
  --sb-shot: #1c2433;
  --sb-ink: #f4f4f5;
  --sb-muted: #a1a1aa;
  --sb-line: #3f4b63;
}
.ff-storyboard :deep(.ff-node-note) {
  display: none;
}

.sb-card {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 16px 16px 14px;
  border-radius: 18px;
  border: 1px solid var(--sb-card-line);
  background: var(--sb-card);
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  cursor: grab;
}
.sb-card:active {
  cursor: grabbing;
}
:root[data-theme='dark'] .sb-card {
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
}
.ff-storyboard.selected .sb-card {
  border-color: color-mix(in srgb, var(--nav-active-solid) 55%, #e5e5e5);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid) 35%, transparent),
    0 8px 24px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-storyboard.selected .sb-card {
  border-color: rgba(255, 255, 255, 0.22);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 12px 32px rgba(0, 0, 0, 0.35);
}
.ff-storyboard.is-running .sb-card {
  animation: sb-glow 1.05s ease-in-out infinite;
}
@keyframes sb-glow {
  0%,
  100% {
    box-shadow:
      0 0 0 2px rgba(129, 140, 248, 0.85),
      0 0 18px 2px rgba(129, 140, 248, 0.45);
  }
  50% {
    box-shadow:
      0 0 0 2px rgba(224, 231, 255, 1),
      0 0 36px 8px rgba(129, 140, 248, 0.85);
  }
}

.sb-ring,
.sb-sweep {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
.sb-ring {
  z-index: 0;
  overflow: hidden;
}
.sb-ring i {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 180%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%) rotate(0deg);
  background: conic-gradient(
    transparent 0 55%,
    rgba(129, 140, 248, 0.35) 68%,
    #eef2ff 82%,
    #818cf8 90%,
    transparent 100%
  );
  animation: sb-spin 1.15s linear infinite;
}
.sb-ring::after {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: inherit;
  background: var(--sb-card);
}
.sb-sweep {
  z-index: 2;
  background: linear-gradient(
    105deg,
    transparent 32%,
    rgba(255, 255, 255, 0.28) 50%,
    transparent 68%
  );
  background-size: 220% 100%;
  animation: sb-sweep 1.5s ease-in-out infinite;
}
.sb-card > :not(.sb-ring):not(.sb-sweep) {
  position: relative;
  z-index: 1;
}
@keyframes sb-spin {
  to {
    transform: translate(-50%, -50%) rotate(1turn);
  }
}
@keyframes sb-sweep {
  from {
    background-position: 130% 0;
  }
  to {
    background-position: -130% 0;
  }
}

.sb-card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.sb-card-title :deep(svg) {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--sb-card-muted);
}
.sb-card-title span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-delete {
  margin-left: auto;
  border: none;
  background: transparent;
  color: var(--sb-card-muted);
  font-size: 1.15em;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
  opacity: 0;
}
.sb-card:hover .sb-delete,
.ff-storyboard.selected .sb-delete {
  opacity: 1;
}

.sb-card-mark {
  flex: 1;
  display: grid;
  place-items: center;
  min-height: 72px;
}
.sb-card.is-running .sb-bars {
  animation: sb-pulse 1.1s ease-in-out infinite;
}
.sb-bars {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 26px;
}
.sb-bars i {
  display: block;
  height: 2px;
  border-radius: 2px;
  background: var(--sb-card-muted);
}
@keyframes sb-pulse {
  50% {
    opacity: 0.35;
    transform: scale(0.92);
  }
}

.sb-steps {
  display: flex;
  align-items: flex-start;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
}
.sb-step {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--sb-card-muted);
  font-size: 12px;
  line-height: 1.25;
  text-align: center;
}
.sb-step.done {
  color: var(--sb-card-ink);
}
.sb-step-top {
  display: flex;
  align-items: center;
  width: 100%;
}
.sb-line {
  flex: 1;
  height: 1px;
  background: var(--sb-card-line);
}
.sb-line.on {
  background: color-mix(in srgb, var(--sb-card-ink) 45%, transparent);
}
.sb-line.hide {
  visibility: hidden;
}
.sb-dot {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 1.5px solid var(--sb-card-muted);
  color: #18181b;
  background: transparent;
}
.sb-step.done .sb-dot {
  background: var(--sb-card-ink);
  border-color: var(--sb-card-ink);
  color: var(--sb-card);
}
.sb-step.current .sb-dot {
  border-color: #818cf8;
  box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.35);
}
.sb-dot svg {
  width: 12px;
  height: 12px;
}
.sb-step-label {
  max-width: 100%;
}

.sb-card-error {
  margin: 0 0 8px;
  color: #fb7185;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
}
.sb-open {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  border: none;
  border-radius: 10px;
  background: var(--sb-card-btn);
  color: var(--sb-card-btn-ink);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.sb-open:disabled {
  cursor: default;
  opacity: 0.72;
}
.sb-open:not(:disabled):hover {
  filter: brightness(1.12);
}

.sb-modal {
  --sb-bg: #ececee;
  --sb-scene: #f7f7f8;
  --sb-shot: #e4e4e6;
  --sb-ink: #27272a;
  --sb-muted: #71717a;
  --sb-line: transparent;
  position: relative;
  width: min(920px, 100%);
  height: min(820px, 92vh);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 18px 8px 14px;
  border-radius: 16px;
  border: 1px solid var(--sb-line);
  background: var(--sb-bg);
  color: var(--sb-ink);
  font-size: var(--ff-node-font-size);
}
:root[data-theme='dark'] .sb-modal {
  --sb-bg: #202020;
  --sb-scene: #282828;
  --sb-shot: #202020;
  --sb-ink: #f4f4f5;
  --sb-muted: #a1a1aa;
  --sb-line: transparent;
  border-color: rgba(255, 255, 255, 0.08);
}
.sb-modal-close {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 3;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid #d8dbe3;
  border-radius: 50%;
  background: #fff;
  color: #4b5563;
  display: grid;
  place-items: center;
  cursor: pointer;
}
:root[data-theme='dark'] .sb-modal-close {
  border-color: rgba(255, 255, 255, 0.14);
  background: #1c2030;
  color: #e5e7eb;
}
.sb-modal-close :deep(svg) {
  width: 16px;
  height: 16px;
}

.sb-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 48px 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sb-intro {
  position: sticky;
  top: 0;
  z-index: 2;
  padding-bottom: 8px;
  background: linear-gradient(var(--sb-bg), var(--sb-bg) 78%, transparent);
}
.sb-film {
  margin: 0;
  font-size: 1.2em;
  font-weight: 650;
  letter-spacing: 0.01em;
  line-height: 1.35;
}
.sb-summary,
.sb-video-hint,
.sb-error,
.sb-empty p,
.sb-loading {
  margin: 4px 0 0;
  color: var(--sb-muted);
  font-size: 0.92em;
  line-height: 1.45;
}
.sb-video-hint {
  color: var(--primary);
}
.sb-error {
  color: #e11d48;
}
.sb-loading,
.sb-empty {
  padding: 28px 8px;
  text-align: center;
}

.sb-episodes {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sb-episode {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sb-episode-name {
  margin: 0 0 8px;
  font-size: 0.95em;
  color: var(--sb-muted);
}
.sb-scene {
  border-radius: 14px;
  border: none;
  background: var(--sb-scene);
  padding: 10px 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sb-scene.armed,
.sb-shot.armed {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
}
.sb-scene-head,
.sb-shot-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.sb-badge {
  flex-shrink: 0;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 0.78em;
  font-weight: 650;
  letter-spacing: 0.04em;
}
.sb-badge-scene,
.sb-badge-shot {
  color: var(--sb-ink);
  background: color-mix(in srgb, var(--sb-ink) 8%, transparent);
}
.sb-code {
  flex-shrink: 0;
  font-size: 0.78em;
  color: var(--sb-muted);
  font-variant-numeric: tabular-nums;
}
.sb-title {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  font: inherit;
  font-weight: 620;
  padding: 2px 4px;
  border-radius: 6px;
  cursor: text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-title-shot {
  font-weight: 560;
}
.sb-title:hover,
.sb-v:hover {
  background: color-mix(in srgb, var(--text) 6%, transparent);
}
.sb-title-input,
.sb-line,
.sb-area {
  flex: 1;
  min-width: 0;
  border: 1px solid color-mix(in srgb, var(--primary) 45%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--sb-bg) 70%, white);
  color: inherit;
  font: inherit;
  padding: 4px 6px;
}
:root[data-theme='dark'] .sb-title-input,
:root[data-theme='dark'] .sb-line,
:root[data-theme='dark'] .sb-area {
  background: #121722;
}
.sb-area {
  width: 100%;
  resize: vertical;
  line-height: 1.45;
}
.sb-dur {
  flex-shrink: 0;
  color: var(--sb-muted);
  font-size: 0.8em;
  font-variant-numeric: tabular-nums;
}
.sb-icon,
.sb-video,
.sb-add {
  border: none;
  background: transparent;
  color: var(--sb-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.sb-icon,
.sb-video {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  flex-shrink: 0;
}
.sb-icon:hover,
.sb-video:hover,
.sb-add:hover {
  background: color-mix(in srgb, var(--text) 8%, transparent);
  color: var(--sb-ink);
}
.sb-icon.danger:hover {
  color: #e11d48;
}
.sb-video.on,
.sb-video.ready {
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 14%, transparent);
}
.sb-icon :deep(.icon),
.sb-video :deep(.icon),
.sb-add :deep(.icon) {
  width: 14px;
  height: 14px;
  display: inline-flex;
}
.sb-icon :deep(svg),
.sb-video :deep(svg),
.sb-add :deep(svg) {
  width: 14px;
  height: 14px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
}

.sb-field {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  gap: 6px;
  align-items: start;
}
.sb-k {
  color: var(--sb-muted);
  font-size: 0.78em;
  line-height: 1.6;
  padding-top: 3px;
}
.sb-v {
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  font: inherit;
  line-height: 1.55;
  padding: 2px 4px;
  border-radius: 6px;
  cursor: text;
  white-space: pre-wrap;
}
.sb-v.placeholder {
  color: var(--sb-muted);
}
.sb-picture {
  display: block;
}
.sb-mention,
.sb-dialogue,
.sb-narration {
  display: inline;
  border-radius: 999px;
  padding: 0 6px;
  margin: 0 1px;
  font-size: 0.92em;
}
.sb-mention {
  background: color-mix(in srgb, var(--primary) 16%, transparent);
  color: var(--primary);
}
.sb-dialogue {
  background: color-mix(in srgb, #d97706 18%, transparent);
}
.sb-narration {
  background: color-mix(in srgb, var(--text) 8%, transparent);
  color: var(--sb-muted);
}
.sb-assets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
.sb-asset {
  border-radius: 999px;
  padding: 2px 8px;
  background: color-mix(in srgb, var(--text) 6%, transparent);
  font-size: 0.8em;
}

.sb-shots {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sb-shot {
  position: relative;
  border-radius: 12px;
  background: var(--sb-shot);
  border: none;
  padding: 8px 8px 8px 10px;
}
.sb-shot-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  display: flex;
  gap: 2px;
  z-index: 1;
}
.sb-shot-box {
  display: block;
  width: 100%;
  min-height: 88px;
  margin: 0;
  padding: 2px 52px 2px 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 1.55;
  resize: vertical;
  field-sizing: content;
}
.sb-shot-box:focus {
  outline: none;
  background: color-mix(in srgb, var(--text) 5%, transparent);
}
.sb-add {
  align-self: flex-start;
  border-radius: 999px;
  padding: 5px 10px;
  font: inherit;
  font-size: 0.86em;
}
.sb-add-shot {
  margin-top: 2px;
}
</style>

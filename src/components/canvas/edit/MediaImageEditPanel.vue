<script setup lang="ts">
/**
 * 图片类节点通用底部编辑栏
 * character / scene / image / prop 共用
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import CanvasRefMentionPicker from '@/components/canvas/edit/CanvasRefMentionPicker.vue'
import MediaGenOptionMenus from '@/components/canvas/edit/MediaGenOptionMenus.vue'
import { getNodeDefinition, kindIcon } from '@/canvas/registry'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import {
  createMentionChip,
  deletePlainCharsBeforeCaret,
  getPlainBeforeCaret,
  hydratePromptRoot,
  insertNodeAtCaret,
  isPromptEditorEmpty,
  matchIncompleteMention,
  serializePromptRoot,
} from '@/canvas/promptMention'
import type { CanvasMentionAsset } from '@/data/mock/canvas-ref-mention'
import type { CanvasFlowNode, CanvasIncomingRef, CanvasNodeKind } from '@/types/canvas'

const MEDIA_IMAGE_EDIT_KINDS = ['character', 'scene', 'image', 'prop'] as const
type MediaImageEditKind = (typeof MEDIA_IMAGE_EDIT_KINDS)[number]

const MEDIA_REF_KINDS: readonly CanvasNodeKind[] = [
  'image',
  'prop',
  'character',
  'scene',
  'video',
]

const KIND_DEFAULTS: Record<
  MediaImageEditKind,
  { styleLabel: string; ratio: string; resolution: string }
> = {
  character: { styleLabel: 'tezuka', ratio: '9:16', resolution: '2K' },
  scene: { styleLabel: 'cinematicLive', ratio: '16:9', resolution: '2K' },
  image: { styleLabel: 'cinematicLive', ratio: '16:9', resolution: '2K' },
  prop: { styleLabel: 'cinematicLive', ratio: '16:9', resolution: '2K' },
}

const HIDE_MASKS = [
  '.ff-character-fs-mask',
  '.ff-scene-fs-mask',
  '.ff-image-fs-mask',
  '.ff-crop-mask',
  '.ff-inpaint-mask',
] as const

const props = defineProps<{ node: CanvasFlowNode }>()
const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const nodeKind = computed<MediaImageEditKind>(() => {
  const k = props.node.type
  return (MEDIA_IMAGE_EDIT_KINDS as readonly string[]).includes(k)
    ? (k as MediaImageEditKind)
    : 'image'
})

const defaults = computed(() => KIND_DEFAULTS[nodeKind.value])
const models = computed(() => getNodeDefinition(nodeKind.value)?.models ?? [])
const styleValue = computed(
  () => props.node.data.styleLabel || defaults.value.styleLabel,
)
const ratioValue = computed(() => props.node.data.ratio || defaults.value.ratio)
const resolutionValue = computed(
  () => props.node.data.resolution || defaults.value.resolution,
)
const generating = computed(() => props.node.data.status === 'running')
const creditCost = ref(1)
const refs = computed(() => bridge?.getIncomingRefs(props.node.id) ?? [])

const promptPlaceholder = computed(() => {
  if (nodeKind.value === 'character') return t('canvas.characterConsole.promptPlaceholder')
  if (nodeKind.value === 'scene') return t('canvas.sceneConsole.promptPlaceholder')
  return t('canvas.imageConsole.promptPlaceholder')
})

const mentionOpen = ref(false)
const mentionBtn = ref<HTMLElement | null>(null)
const mentionAnchor = ref<DOMRect | null>(null)
const mentionSeed = ref('')
const mentionAutoFocusSearch = ref(true)
const mentionFromInput = ref(false)
const promptEl = ref<HTMLElement | null>(null)
const promptEmpty = ref(true)
/** 避免外部 patch 触发水合时打断输入 */
const promptFocused = ref(false)
let suppressHydrate = false

type RefView = {
  edgeId: string
  kind: CanvasNodeKind
  mediaUrl?: string
  title: string
  isMedia: boolean
  isText: boolean
  isScript: boolean
  canMention: boolean
}

function refTitle(item: CanvasIncomingRef) {
  const name = item.title?.trim()
  if (name) return name
  return t(`canvas.kind.${item.kind}`)
}

const refViews = computed<RefView[]>(() =>
  refs.value.map((item) => {
    const title = refTitle(item)
    const isText = item.kind === 'text'
    const isScript = item.kind === 'script'
    return {
      edgeId: item.edgeId,
      kind: item.kind,
      mediaUrl: item.mediaUrl,
      title,
      isMedia: MEDIA_REF_KINDS.includes(item.kind),
      isText,
      isScript,
      canMention: !isText && !isScript,
    }
  }),
)

function patch(
  key: 'prompt' | 'styleLabel' | 'model' | 'ratio' | 'resolution',
  value: string,
  persist = false,
) {
  bridge?.onUpdateData(props.node.id, { [key]: value }, persist)
}

function removeRef(edgeId: string) {
  bridge?.removeIncomingRef(edgeId)
}

function syncPromptFromEditor() {
  const el = promptEl.value
  if (!el) return
  suppressHydrate = true
  const serialized = serializePromptRoot(el)
  promptEmpty.value = isPromptEditorEmpty(el)
  patch('prompt', serialized)
  void nextTick(() => {
    suppressHydrate = false
  })
}

function hydrateIfNeeded(raw: string) {
  const el = promptEl.value
  if (!el || suppressHydrate || promptFocused.value) return
  if (serializePromptRoot(el) === raw) return
  hydratePromptRoot(el, raw)
  promptEmpty.value = isPromptEditorEmpty(el)
}

function refreshMentionAnchor(fromPrompt = false) {
  const el = fromPrompt ? promptEl.value : mentionBtn.value
  mentionAnchor.value = el?.getBoundingClientRect() ?? null
}

function openMentionPicker(opts: {
  fromInput?: boolean
  seed?: string
  fromPrompt?: boolean
  autoFocusSearch?: boolean
}) {
  mentionFromInput.value = !!opts.fromInput
  mentionSeed.value = opts.seed ?? ''
  mentionAutoFocusSearch.value = opts.autoFocusSearch !== false
  refreshMentionAnchor(!!opts.fromPrompt)
  mentionOpen.value = true
}

function toggleMention() {
  if (mentionOpen.value && !mentionFromInput.value) {
    mentionOpen.value = false
    return
  }
  openMentionPicker({ fromInput: false, autoFocusSearch: true })
}

function checkMentionFromInput() {
  const el = promptEl.value
  if (!el) return
  const plainBefore = getPlainBeforeCaret(el)
  const hit = matchIncompleteMention(plainBefore)
  if (hit) {
    mentionFromInput.value = true
    mentionSeed.value = hit.partial
    mentionAutoFocusSearch.value = false
    refreshMentionAnchor(true)
    if (!mentionOpen.value) mentionOpen.value = true
    return
  }
  if (mentionOpen.value && mentionFromInput.value) {
    mentionOpen.value = false
    mentionFromInput.value = false
    mentionSeed.value = ''
  }
}

function onPromptInput() {
  const el = promptEl.value
  if (!el) return
  syncPromptFromEditor()
  // 等浏览器收尾选区/结构后再检测 @
  void nextTick(() => checkMentionFromInput())
}

function onPromptKeydown(ev: KeyboardEvent) {
  if (ev.isComposing) return
  if (ev.key === 'Escape' && mentionOpen.value) {
    ev.preventDefault()
    mentionOpen.value = false
    mentionFromInput.value = false
    return
  }
  // 打出 @ 时主动检测（Shift+2 / 全角 ＠）
  if (ev.key === '@' || ev.key === '＠') {
    void nextTick(() => checkMentionFromInput())
  }
}

function onPromptKeyup(ev: KeyboardEvent) {
  if (ev.isComposing) return
  if (ev.key === '@' || ev.key === '＠' || ev.key.length === 1 || ev.key === 'Process') {
    checkMentionFromInput()
  }
}

function insertMentionChip(asset: CanvasMentionAsset) {
  const el = promptEl.value
  if (!el) return
  const chip = createMentionChip(asset.name, asset.thumb)

  if (mentionFromInput.value) {
    const plainBefore = getPlainBeforeCaret(el)
    const hit = matchIncompleteMention(plainBefore)
    if (hit) {
      deletePlainCharsBeforeCaret(hit.length)
    }
  } else {
    el.focus()
    const sel = window.getSelection()
    if (sel) {
      const range = document.createRange()
      range.selectNodeContents(el)
      range.collapse(false)
      sel.removeAllRanges()
      sel.addRange(range)
    }
    const cur = serializePromptRoot(el)
    if (cur && !/\s$/.test(cur)) {
      insertNodeAtCaret(el, document.createTextNode(' '), false)
    }
  }

  insertNodeAtCaret(el, chip)
  syncPromptFromEditor()
}

function onMentionSelect(asset: CanvasMentionAsset) {
  insertMentionChip(asset)
  mentionFromInput.value = false
  mentionSeed.value = ''
}

function onMentionClose() {
  mentionOpen.value = false
  mentionFromInput.value = false
  mentionSeed.value = ''
}

function onWindowChange() {
  if (!mentionOpen.value) return
  refreshMentionAnchor(mentionFromInput.value)
}

function onChipAtClick(item: RefView) {
  // 上游 ref 条上的 @：直接插入芯片
  const el = promptEl.value
  if (!el) return
  el.focus()
  const sel = window.getSelection()
  if (sel) {
    const range = document.createRange()
    range.selectNodeContents(el)
    range.collapse(false)
    sel.removeAllRanges()
    sel.addRange(range)
  }
  const cur = serializePromptRoot(el)
  if (cur && !/\s$/.test(cur)) {
    insertNodeAtCaret(el, document.createTextNode(' '), false)
  }
  insertNodeAtCaret(el, createMentionChip(item.title, item.mediaUrl))
  syncPromptFromEditor()
}

function soon() {
  window.alert(t('canvas.characterConsole.comingSoon'))
}

function generate() {
  void bridge?.onGenerate()
}

watch(
  () => props.node.data.prompt,
  (raw) => {
    hydrateIfNeeded(raw || '')
  },
)

watch(
  () => props.node.id,
  () => {
    void nextTick(() => {
      const el = promptEl.value
      if (!el) return
      hydratePromptRoot(el, props.node.data.prompt || '')
      promptEmpty.value = isPromptEditorEmpty(el)
    })
  },
)

onMounted(() => {
  window.addEventListener('resize', onWindowChange)
  window.addEventListener('scroll', onWindowChange, true)
  void nextTick(() => {
    const el = promptEl.value
    if (!el) return
    hydratePromptRoot(el, props.node.data.prompt || '')
    promptEmpty.value = isPromptEditorEmpty(el)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowChange)
  window.removeEventListener('scroll', onWindowChange, true)
})
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    :kind="nodeKind"
    :enabled="true"
    frame-class="is-media-image"
    :hide-when-masks="[...HIDE_MASKS]"
  >
    <template #default="{ promptHeight }">
      <div
        v-if="refViews.length"
        class="ff-media-refs"
        :aria-label="t('canvas.characterConsole.refs')"
      >
        <div
          v-for="item in refViews"
          :key="item.edgeId"
          class="ff-media-ref"
          :class="{
            'is-media': item.isMedia,
            'is-text': item.isText,
            'is-script': item.isScript,
            'is-empty': item.isMedia && !item.mediaUrl,
          }"
          :title="item.title"
        >
          <div class="ff-media-ref-card">
            <img
              v-if="item.mediaUrl"
              class="ff-media-ref-img"
              :src="item.mediaUrl"
              alt=""
            />
            <span v-else class="ff-media-ref-placeholder" aria-hidden="true">
              <NavIcon :name="kindIcon(item.kind)" />
            </span>

            <button
              type="button"
              class="ff-media-ref-x"
              :title="t('canvas.characterConsole.removeRef')"
              @click.stop="removeRef(item.edgeId)"
            >
              ×
            </button>
            <button
              v-if="item.canMention"
              type="button"
              class="ff-media-ref-at"
              :title="t('canvas.characterConsole.mention')"
              @click.stop="onChipAtClick(item)"
            >
              <NavIcon name="at" />
            </button>
          </div>
        </div>
      </div>

      <div class="ff-media-editor">
        <div
          ref="promptEl"
          class="ff-media-prompt"
          data-ff-mention-prompt
          contenteditable="true"
          role="textbox"
          aria-multiline="true"
          :data-placeholder="promptPlaceholder"
          :data-empty="promptEmpty ? '1' : '0'"
          :style="{ minHeight: `${Math.max(promptHeight, 72)}px` }"
          spellcheck="false"
          @mousedown.stop
          @focus="promptFocused = true"
          @blur="promptFocused = false"
          @input="onPromptInput"
          @keydown="onPromptKeydown"
          @keyup="onPromptKeyup"
        />
        <button
          type="button"
          class="ff-media-expand"
          :title="t('canvas.characterConsole.utils.expand')"
          @click="soon"
        >
          <NavIcon name="expand" />
        </button>
      </div>

      <div class="ff-media-foot">
        <button type="button" class="ff-media-ico" :title="t('canvas.characterConsole.add')" @click="soon">
          <NavIcon name="plus" />
        </button>
        <button
          ref="mentionBtn"
          type="button"
          class="ff-media-ico"
          data-ff-mention-trigger
          :title="t('canvas.characterConsole.mention')"
          :aria-expanded="mentionOpen"
          @click="toggleMention"
        >
          <NavIcon name="at" />
        </button>

        <MediaGenOptionMenus
          :style-label="styleValue"
          :model="node.data.model"
          :ratio="ratioValue"
          :resolution="resolutionValue"
          :models="models"
          @update:style-label="patch('styleLabel', $event, true)"
          @update:model="patch('model', $event, true)"
          @update:ratio="patch('ratio', $event, true)"
          @update:resolution="patch('resolution', $event, true)"
        />

        <button type="button" class="ff-media-ico" :title="t('canvas.characterConsole.presets')" @click="soon">
          <NavIcon name="book" />
        </button>

        <div class="ff-media-actions">
          <button type="button" class="ff-media-ico" :title="t('canvas.characterConsole.enhance')" @click="soon">
            <NavIcon name="sparkle" />
          </button>
          <span class="ff-action-credit" :title="t('canvas.characterConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" /> + {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-action-send"
            :disabled="generating"
            :title="t('canvas.generate')"
            @click="generate"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </div>
    </template>
  </EditBarShell>

  <CanvasRefMentionPicker
    :open="mentionOpen"
    :anchor-rect="mentionAnchor"
    :seed-query="mentionSeed"
    :auto-focus-search="mentionAutoFocusSearch"
    @close="onMentionClose"
    @select="onMentionSelect"
  />
</template>

<style scoped>
:deep(.ff-edit-bar.is-media-image) {
  padding: 14px 16px 12px;
  border-radius: 28px;
  border-color: #e8e8ec;
  box-shadow: 0 16px 42px rgba(15, 23, 42, 0.1);
}

/* —— 上游 ref 参数条 —— */
.ff-media-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 12px;
  margin-bottom: 10px;
  max-width: 100%;
}
.ff-media-ref {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 52px;
  flex: 0 0 auto;
}
.ff-media-ref-card {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
}
.ff-media-ref-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-media-ref-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  background: #f4f4f5;
}
.ff-media-ref-placeholder :deep(.icon) {
  width: 22px;
  height: 22px;
  display: inline-flex;
}
.ff-media-ref-placeholder :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}
.ff-media-ref-x {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.72);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  z-index: 1;
}
.ff-media-ref-x:hover {
  background: rgba(24, 24, 27, 0.92);
}
.ff-media-ref-at {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.78);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  z-index: 1;
}
.ff-media-ref-at:hover {
  background: var(--primary);
}
.ff-media-ref-at :deep(.icon) {
  width: 11px;
  height: 11px;
  display: inline-flex;
}
.ff-media-ref-at :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}

.ff-media-editor {
  position: relative;
}
.ff-media-prompt {
  display: block;
  width: 100%;
  min-height: 72px;
  max-height: 360px;
  box-sizing: border-box;
  padding: 0 30px 0 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  line-height: 1.7;
  overflow-y: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.ff-media-prompt[data-empty='1']:before {
  content: attr(data-placeholder);
  color: #a1a1aa;
  pointer-events: none;
}
/* 引用芯片：小图 + 加粗名称 + 背景，不显示 @ */
.ff-media-prompt :deep(.ff-mention-chip) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  margin: 0 2px;
  padding: 1px 8px 1px 3px;
  border-radius: 8px;
  border: 1px solid #e4e4e7;
  background: #f4f4f5;
  color: #18181b;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
  vertical-align: middle;
  user-select: none;
  cursor: default;
}
.ff-media-prompt :deep(.ff-mention-chip-img) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  overflow: hidden;
  flex-shrink: 0;
  background: #e4e4e7;
}
.ff-media-prompt :deep(.ff-mention-chip-img img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-media-prompt :deep(.ff-mention-chip-ph) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  background: #e4e4e7;
  color: #a1a1aa;
  font-size: 10px;
  flex-shrink: 0;
}
.ff-media-prompt :deep(.ff-mention-chip-name) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 160px;
}
:root[data-theme='dark'] .ff-media-prompt :deep(.ff-mention-chip) {
  border-color: #3f4654;
  background: #2a3140;
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-media-prompt :deep(.ff-mention-chip-img),
:root[data-theme='dark'] .ff-media-prompt :deep(.ff-mention-chip-ph) {
  background: #3f4654;
}

.ff-media-expand {
  position: absolute;
  top: 0;
  right: 0;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #a1a1aa;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-media-foot {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 42px;
  margin-top: 8px;
  overflow: visible;
  position: relative;
  z-index: 2;
}
.ff-media-ico {
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #3f3f46;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-media-ico:hover,
.ff-media-expand:hover {
  background: #f4f4f5;
}
.ff-media-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
}
.ff-media-ico :deep(.icon),
.ff-media-expand :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-media-ico :deep(svg),
.ff-media-expand :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
:root[data-theme='dark'] .ff-media-ico {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-media-ico:hover,
:root[data-theme='dark'] .ff-media-expand:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-media-ref-card,
:root[data-theme='dark'] .ff-media-ref-placeholder {
  background: #2a3140;
  border-color: #3f4654;
}
</style>

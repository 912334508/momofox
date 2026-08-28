<script setup lang="ts">
/**
 * 文本 / 剧本节点 · 底部编辑栏（共用同一组件 TextEditPanel）
 * registry：text 与 script 的 editPanel 均指向本组件
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import CanvasRefMentionPicker from '@/components/canvas/edit/CanvasRefMentionPicker.vue'
import CanvasModelPicker from '@/components/canvas/edit/CanvasModelPicker.vue'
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
import type { CanvasFlowNode, CanvasIncomingRef, CanvasNodeData, CanvasNodeKind } from '@/types/canvas'

const MEDIA_REF_KINDS: readonly CanvasNodeKind[] = [
  'image',
  'prop',
  'character',
  'scene',
  'video',
]

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()

const models = computed(() => getNodeDefinition(props.node.type)?.models ?? [])
const generating = computed(() => props.node.data.status === 'running')
const creditCost = ref(1)
const deepThinking = computed(() => !!props.node.data.deepThinking)
const refs = computed(() => bridge?.getIncomingRefs(props.node.id) ?? [])

const mentionOpen = ref(false)
const mentionBtn = ref<HTMLElement | null>(null)
const mentionAnchor = ref<DOMRect | null>(null)
const mentionSeed = ref('')
const mentionAutoFocusSearch = ref(true)
const mentionFromInput = ref(false)
const promptEl = ref<HTMLElement | null>(null)
const promptEmpty = ref(true)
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

function patch(data: Partial<CanvasNodeData>, persist = false) {
  bridge?.onUpdateData(props.node.id, data, persist)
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
  patch({ prompt: serialized })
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

function onPromptInput() {
  syncPromptFromEditor()
  void nextTick(() => checkMentionFromInput())
}

function onPromptKeyup(ev: KeyboardEvent) {
  if (ev.isComposing) return
  if (ev.key === '@' || ev.key === '＠' || ev.key.length === 1 || ev.key === 'Process') {
    checkMentionFromInput()
  }
}

function onPromptKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && mentionOpen.value) {
    ev.preventDefault()
    mentionOpen.value = false
  }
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
  } else if (mentionOpen.value && mentionFromInput.value) {
    mentionOpen.value = false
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

function updateModel(id: string) {
  patch({ model: id }, true)
}

function updateThinking(on: boolean) {
  patch({ deepThinking: on }, true)
}

function soon() {
  window.alert(t('canvas.characterConsole.comingSoon'))
}

function onGenerate() {
  void bridge?.onGenerate()
}

watch(
  () => props.node.data.prompt,
  (raw) => {
    hydrateIfNeeded(raw || '')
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
    :kind="node.type"
    :enabled="true"
    frame-class="is-text-edit"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask']"
  >
    <template #default="{ promptHeight }">
      <div
        v-if="refViews.length"
        class="ff-text-refs"
        :aria-label="t('canvas.characterConsole.refs')"
      >
        <div
          v-for="item in refViews"
          :key="item.edgeId"
          class="ff-text-ref"
          :class="{
            'is-media': item.isMedia,
            'is-text': item.isText,
            'is-script': item.isScript,
            'is-empty': item.isMedia && !item.mediaUrl,
          }"
          :title="item.title"
        >
          <div class="ff-text-ref-card">
            <img
              v-if="item.mediaUrl"
              class="ff-text-ref-img"
              :src="item.mediaUrl"
              alt=""
            />
            <span v-else class="ff-text-ref-placeholder" aria-hidden="true">
              <NavIcon :name="kindIcon(item.kind)" />
            </span>

            <button
              type="button"
              class="ff-text-ref-x"
              :title="t('canvas.params.remove')"
              @click.stop="removeRef(item.edgeId)"
            >
              ×
            </button>
            <button
              v-if="item.canMention"
              type="button"
              class="ff-text-ref-at"
              :title="t('canvas.characterConsole.mention')"
              @click.stop="onChipAtClick(item)"
            >
              <NavIcon name="at" />
            </button>
          </div>
        </div>
      </div>

      <div class="ff-text-editor">
        <div
          ref="promptEl"
          class="ff-text-prompt"
          data-ff-mention-prompt
          contenteditable="true"
          role="textbox"
          aria-multiline="true"
          :data-placeholder="t('canvas.promptPlaceholder')"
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
          class="ff-text-expand"
          :title="t('canvas.characterConsole.utils.expand')"
          @click="soon"
        >
          <NavIcon name="expand" />
        </button>
      </div>

      <div class="ff-text-foot">
        <button type="button" class="ff-text-ico" :title="t('canvas.characterConsole.add')" @click="soon">
          <NavIcon name="plus" />
        </button>
        <button
          ref="mentionBtn"
          type="button"
          class="ff-text-ico"
          data-ff-mention-trigger
          :title="t('canvas.characterConsole.mention')"
          :aria-expanded="mentionOpen"
          @click="toggleMention"
        >
          <NavIcon name="at" />
        </button>

        <CanvasModelPicker
          :model="node.data.model"
          :models="models"
          :deep-thinking="deepThinking"
          @update:model="updateModel"
          @update:deep-thinking="updateThinking"
        />

        <div class="ff-text-actions">
          <button type="button" class="ff-text-ico" :title="t('canvas.characterConsole.enhance')" @click="soon">
            <NavIcon name="sparkle" />
          </button>
          <span class="ff-action-credit" :title="t('canvas.characterConsole.creditHint')">
            <i class="ff-action-credit-gem" aria-hidden="true" /> + {{ creditCost }}
          </span>
          <button
            type="button"
            class="ff-action-send"
            :disabled="generating"
            :title="generating ? t('canvas.generating') : t('canvas.generate')"
            @click="onGenerate"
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
:deep(.ff-edit-bar.is-text-edit) {
  padding: 14px 16px 12px;
  border-radius: 28px;
  border-color: #e8e8ec;
  box-shadow: 0 16px 42px rgba(15, 23, 42, 0.1);
}

.ff-text-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 12px;
  margin-bottom: 10px;
  max-width: 100%;
}
.ff-text-ref {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 52px;
  flex: 0 0 auto;
}
.ff-text-ref-card {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  overflow: hidden;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
}
:root[data-theme='dark'] .ff-text-ref-card {
  background: #2a3140;
  border-color: #3f4654;
}
.ff-text-ref-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-text-ref-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: #a1a1aa;
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-text-ref-placeholder {
  background: #2a3140;
}
.ff-text-ref-placeholder :deep(.icon) {
  width: 22px;
  height: 22px;
  display: inline-flex;
}
.ff-text-ref-placeholder :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}
.ff-text-ref-x {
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
.ff-text-ref-x:hover {
  background: rgba(24, 24, 27, 0.92);
}
.ff-text-ref-at {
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
.ff-text-ref-at :deep(.icon) {
  width: 12px;
  height: 12px;
  display: inline-flex;
}
.ff-text-ref-at :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}

.ff-text-editor {
  position: relative;
}
.ff-text-prompt {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 72px;
  max-height: 360px;
  overflow-y: auto;
  outline: none;
  color: var(--text);
  font: inherit;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}
.ff-text-prompt[data-empty='1']:before {
  content: attr(data-placeholder);
  color: var(--text3);
  pointer-events: none;
}
.ff-text-expand {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #71717a;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.ff-text-expand:hover {
  background: #f4f4f5;
}
.ff-text-foot {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 42px;
  margin-top: 8px;
  overflow: visible;
  position: relative;
  z-index: 2;
}
.ff-text-ico {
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
.ff-text-ico:hover,
.ff-text-expand:hover {
  background: #f4f4f5;
}
.ff-text-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
}
.ff-text-ico :deep(.icon),
.ff-text-expand :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-text-ico :deep(svg),
.ff-text-expand :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
:root[data-theme='dark'] .ff-text-ico {
  color: #e4e4e7;
}
:root[data-theme='dark'] .ff-text-ico:hover,
:root[data-theme='dark'] .ff-text-expand:hover {
  background: #2a3140;
}

.ff-text-prompt :deep(.ff-mention-chip) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  vertical-align: baseline;
  margin: 0 2px;
  padding: 1px 8px 1px 3px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--primary) 14%, #f4f4f5);
  color: #18181b;
  font-weight: 700;
  line-height: 1.4;
  user-select: none;
}
.ff-text-prompt :deep(.ff-mention-chip-img) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  overflow: hidden;
  flex-shrink: 0;
}
.ff-text-prompt :deep(.ff-mention-chip-img img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-text-prompt :deep(.ff-mention-chip-ph) {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  font-size: 10px;
  background: #e4e4e7;
  flex-shrink: 0;
}
.ff-text-prompt :deep(.ff-mention-chip-name) {
  font-size: 13px;
  font-weight: 700;
}
:root[data-theme='dark'] .ff-text-prompt :deep(.ff-mention-chip) {
  background: color-mix(in srgb, var(--primary) 22%, #2a3140);
  color: #f4f4f5;
}
:root[data-theme='dark'] .ff-text-prompt :deep(.ff-mention-chip-img),
:root[data-theme='dark'] .ff-text-prompt :deep(.ff-mention-chip-ph) {
  background: #3f4654;
}
</style>

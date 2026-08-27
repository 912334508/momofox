<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TextFormatToolbar from '@/components/canvas/TextFormatToolbar.vue'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import { cardForeground, type TextToolbarActionId } from '@/canvas/textToolbar'
import { registerTextNodeToolbar } from '@/canvas/useTextNodeToolbar'
import { requestOpenScriptOutline } from '@/canvas/useScriptOutline'
import {
  defaultSizeFor,
  type CanvasNodeData,
  type CanvasNodeKind,
  type CanvasTextStyle,
} from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onSelect: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

/** 文本 / 剧本共用本组件；kind 由 Vue Flow type 传入 */
const nodeKind = computed<CanvasNodeKind>(() =>
  props.type === 'script' ? 'script' : 'text',
)
const scriptAssetRunning = computed(() => props.data.scriptAssetStatus === 'running')
const isScriptNode = computed(() => nodeKind.value === 'script')
/** 已导入/解析后显示「进入编辑」，关闭大纲弹窗后可再次进入 */
const canEnterScriptOutline = computed(
  () =>
    isScriptNode.value &&
    (props.data.status === 'ready' ||
      !!props.data.scriptSourceFileName?.trim() ||
      !!props.data.bodyText?.trim()),
)

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)

function onEnterScriptOutline(ev: MouseEvent) {
  ev.stopPropagation()
  bridge?.onSelect(props.id)
  requestOpenScriptOutline(props.id)
}

/** 驱动工具栏 isActive 随选区刷新 */
const editorTick = ref(0)
const fullscreen = ref(false)
/** 双击（或点进编辑区）后才可输入，避免悬停/点选模块就抢焦点 */
const editing = ref(false)

/** 未选中时只渲染静态预览，减轻视口内多文本的 TipTap DOM 开销 */
const showLiveEditor = computed(
  () => isActive.value || editing.value || fullscreen.value,
)

let persistTimer: ReturnType<typeof setTimeout> | null = null
let blurExitTimer: ReturnType<typeof setTimeout> | null = null
/** 点顶部操作栏期间抑制 blur 退出编辑 */
let toolbarGuardUntil = 0

function looksLikeHtml(text: string) {
  return /<\/?[a-z][\s\S]*>/i.test(text)
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function toEditorHtml(raw: string) {
  const text = raw ?? ''
  if (!text.trim()) return ''
  if (looksLikeHtml(text)) return text
  return text
    .split(/\n/)
    .map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`)
    .join('')
}

const previewHtml = computed(() => toEditorHtml(props.data.bodyText ?? ''))

function bumpTick() {
  editorTick.value += 1
}

function schedulePersist(html: string) {
  bridge?.onUpdateData(props.id, { bodyText: html }, false)
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    bridge?.onUpdateData(props.id, { bodyText: html }, true)
  }, 400)
}

function flushPersist() {
  const html = editor.value?.getHTML() ?? ''
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  bridge?.onUpdateData(props.id, { bodyText: html }, true)
}

const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: false,
    }),
    Placeholder.configure({
      placeholder: t('canvas.doubleClickEdit'),
    }),
  ],
  content: toEditorHtml(props.data.bodyText ?? ''),
  autofocus: false,
  editable: false,
  editorProps: {
    attributes: {
      class: 'ff-text-tiptap nodrag nopan',
    },
    handleDOMEvents: {
      mousedown: (_view, event) => {
        // 未进入编辑：不抢焦点，交给节点选中逻辑
        if (!editing.value && !fullscreen.value) {
          event.preventDefault()
          bridge?.onSelect(props.id)
          return true
        }
        bridge?.onSelect(props.id)
        return false
      },
      focus: () => {
        bridge?.onSelect(props.id)
        return false
      },
    },
  },
  onUpdate: ({ editor: ed }) => {
    bumpTick()
    schedulePersist(ed.getHTML())
  },
  onSelectionUpdate: () => bumpTick(),
  onTransaction: () => bumpTick(),
  onBlur: () => {
    flushPersist()
    if (blurExitTimer) clearTimeout(blurExitTimer)
    // 延迟退出，避免点顶部操作栏时误关编辑
    blurExitTimer = setTimeout(() => {
      blurExitTimer = null
      if (fullscreen.value) return
      if (editor.value?.isFocused) return
      if (Date.now() < toolbarGuardUntil) return
      if (document.querySelector('.ff-text-console:hover, .ff-text-toolbar:hover')) return
      stopEditing()
    }, 200)
  },
})

watch(editing, (on) => {
  editor.value?.setEditable(on || fullscreen.value)
})

watch(fullscreen, (on) => {
  editor.value?.setEditable(on || editing.value)
})

watch(
  () => props.data.bodyText,
  (next) => {
    const ed = editor.value
    if (!ed) return
    const html = toEditorHtml(next ?? '')
    if (html === ed.getHTML()) return
    ed.commands.setContent(html, { emitUpdate: false })
    bumpTick()
  },
)

const textStyle = computed<CanvasTextStyle>(() => {
  void editorTick.value
  const ed = editor.value
  if (!ed) return props.data.textStyle ?? 'paragraph'
  if (ed.isActive('heading', { level: 1 })) return 'h1'
  if (ed.isActive('heading', { level: 2 })) return 'h2'
  if (ed.isActive('heading', { level: 3 })) return 'h3'
  return 'paragraph'
})

const bulletActive = computed(() => {
  void editorTick.value
  return !!editor.value?.isActive('bulletList')
})

const numberActive = computed(() => {
  void editorTick.value
  return !!editor.value?.isActive('orderedList')
})

const boldActive = computed(() => {
  void editorTick.value
  return !!editor.value?.isActive('bold')
})

const italicActive = computed(() => {
  void editorTick.value
  return !!editor.value?.isActive('italic')
})

function startEditing() {
  if (blurExitTimer) {
    clearTimeout(blurExitTimer)
    blurExitTimer = null
  }
  editing.value = true
  bridge?.onSelect(props.id)
  requestAnimationFrame(() => {
    editor.value?.setEditable(true)
    editor.value?.commands.focus('end')
  })
}

function stopEditing() {
  editing.value = false
  if (!fullscreen.value) editor.value?.setEditable(false)
  if (editor.value?.isFocused) editor.value.commands.blur()
}

function onSelectNode(ev?: MouseEvent | PointerEvent) {
  bridge?.onSelect(props.id)
  const target = ev?.target
  if (
    target instanceof Element &&
    !target.closest('.ff-text-tiptap, .ProseMirror, [contenteditable="true"]')
  ) {
    if (editing.value && !fullscreen.value) stopEditing()
  }
}

function onTextPointerDown(ev: PointerEvent) {
  if (ev.button !== 0) return
  const target = ev.target
  if (
    target instanceof Element &&
    target.closest('.ff-delete, .ff-script-enter, .ff-handle-plus-anchor, .ff-node-resize')
  ) {
    return
  }
  bridge?.onSelect(props.id)
}

function onToolbarInteract() {
  toolbarGuardUntil = Date.now() + 500
  if (blurExitTimer) {
    clearTimeout(blurExitTimer)
    blurExitTimer = null
  }
  // 点操作栏时保持编辑态（操作栏已 Teleport 出节点）
  if (!editing.value && !fullscreen.value) {
    editing.value = true
    editor.value?.setEditable(true)
  }
}

function onToolbarAction(id: TextToolbarActionId) {
  onToolbarInteract()
  const ed = editor.value
  if (!ed) return
  // 未点击编辑区时不抢焦点；已在编辑则保持焦点
  const chain = ed.isFocused ? ed.chain().focus() : ed.chain()

  if (id === 'h1') {
    chain.toggleHeading({ level: 1 }).run()
    bridge?.onUpdateData(props.id, { textStyle: 'h1' }, true)
    return
  }
  if (id === 'h2') {
    chain.toggleHeading({ level: 2 }).run()
    bridge?.onUpdateData(props.id, { textStyle: 'h2' }, true)
    return
  }
  if (id === 'h3') {
    chain.toggleHeading({ level: 3 }).run()
    bridge?.onUpdateData(props.id, { textStyle: 'h3' }, true)
    return
  }
  if (id === 'paragraph') {
    chain.setParagraph().run()
    bridge?.onUpdateData(props.id, { textStyle: 'paragraph' }, true)
    return
  }
  if (id === 'bold') {
    chain.toggleBold().run()
    return
  }
  if (id === 'italic') {
    chain.toggleItalic().run()
    return
  }
  if (id === 'bullet') {
    chain.toggleBulletList().run()
    return
  }
  if (id === 'number') {
    chain.toggleOrderedList().run()
    return
  }
  if (id === 'divider') {
    chain.setHorizontalRule().run()
    return
  }
  if (id === 'expand') {
    openFullscreen()
  }
}

function closeFullscreen() {
  if (!fullscreen.value) return
  flushPersist()
  fullscreen.value = false
  document.body.style.removeProperty('overflow')
  if (!editing.value) editor.value?.setEditable(false)
}

function openFullscreen() {
  bridge?.onSelect(props.id)
  fullscreen.value = true
  document.body.style.overflow = 'hidden'
  editor.value?.setEditable(true)
  // 全屏也不自动焦点，需用户再点编辑区
}

function onPickColor(color: string | null) {
  onToolbarInteract()
  bridge?.onUpdateData(props.id, { cardColor: color ?? undefined }, true)
}

const cardColorRef = computed(() => props.data.cardColor ?? null)

const cardStyle = computed(() => {
  const bg = props.data.cardColor
  if (!bg) return undefined
  const fg = cardForeground(bg)
  return {
    '--ff-card-bg': bg,
    '--ff-card-fg': fg,
    '--ff-card-muted': fg === '#1c1917' ? 'rgba(28,25,23,0.55)' : 'rgba(244,244,245,0.55)',
    '--ff-card-line': fg === '#1c1917' ? 'rgba(28,25,23,0.16)' : 'rgba(244,244,245,0.16)',
  } as Record<string, string>
})

const nodeWidth = computed(() => props.data.width ?? defaultSizeFor(nodeKind.value).width)
const nodeHeight = computed(() => props.data.height ?? defaultSizeFor(nodeKind.value).height)

const nodeBoxStyle = computed(() => cardStyle.value)

const data = computed(() => props.data)

function onKeyDown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && fullscreen.value) {
    ev.preventDefault()
    closeFullscreen()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

const unregisterToolbar = registerTextNodeToolbar(props.id, {
  textStyle,
  cardColor: cardColorRef,
  bulletActive,
  numberActive,
  boldActive,
  italicActive,
  fullscreen,
  onAction: onToolbarAction,
  onPickColor,
  onToolbarInteract,
})

onBeforeUnmount(() => {
  unregisterToolbar()
  window.removeEventListener('keydown', onKeyDown)
  document.body.style.removeProperty('overflow')
  if (blurExitTimer) clearTimeout(blurExitTimer)
  if (persistTimer) flushPersist()
  editor.value?.destroy()
})
</script>

<template>
  <CanvasNodeShell
    :id="id"
    :kind="nodeKind"
    :node-data="data"
    :selected="isActive"
    :width="nodeWidth"
    :height="nodeHeight"
    :min-width="280"
    :min-height="200"
    :resizable="!fullscreen"
    :auto-select="false"
    root-class="ff-text-node"
    :class="{
      tinted: !!data.cardColor,
      'is-fullscreen': fullscreen,
      editing,
    }"
    :root-style="nodeBoxStyle"
    @pointerdown="onTextPointerDown"
    @click.stop="onSelectNode($event)"
    @dblclick.stop="startEditing"
  >
    <div class="ff-text-card">
      <div class="ff-text-drag" :title="t('canvas.dragHint')">
        <span class="ff-text-label-mark" aria-hidden="true">≡</span>
        <span>{{ t(`canvas.kind.${nodeKind}`) }}</span>
        <span v-if="scriptAssetRunning" class="ff-script-status">
          {{ t('canvas.scriptAssets.decomposing') }}
        </span>
        <button
          v-if="canEnterScriptOutline"
          type="button"
          class="ff-script-enter nodrag nopan"
          :title="t('canvas.scriptConsole.enterEdit')"
          @click="onEnterScriptOutline"
        >
          <NavIcon name="pencil" />
          <span>{{ t('canvas.scriptConsole.enterEdit') }}</span>
        </button>
        <button
          type="button"
          class="ff-delete nodrag nopan"
          :title="t('canvas.deleteNode')"
          @click.stop="bridge?.onDelete(props.id)"
        >
          ×
        </button>
      </div>

      <EditorContent
        v-if="editor && showLiveEditor && !fullscreen"
        :editor="editor"
        class="ff-text-editor-shell nodrag nopan"
        :class="{ 'is-editing': editing }"
      />
      <div
        v-else-if="!fullscreen"
        class="ff-text-editor-shell ff-text-preview nodrag nopan"
        :class="{ empty: !previewHtml }"
        @dblclick.stop="startEditing"
        v-html="previewHtml || undefined"
      />
      <div v-else class="ff-text-editor-shell is-placeholder" aria-hidden="true" />

    </div>

    <Teleport to="body">
      <div
        v-if="fullscreen"
        class="ff-text-fs-mask"
        role="presentation"
        @click.self="closeFullscreen"
      >
        <div
          class="ff-text-fs-panel"
          :class="{ tinted: !!data.cardColor }"
          :style="cardStyle"
          role="dialog"
          aria-modal="true"
          :aria-label="t('canvas.textToolbar.expand')"
          @click.stop
        >
          <header class="ff-text-fs-head">
            <button
              type="button"
              class="ff-text-fs-iconbtn"
              :title="t('canvas.textToolbar.exitFullscreen')"
              @click="closeFullscreen"
            >
              <NavIcon name="windowRestore" />
            </button>
            <div class="ff-text-fs-tools">
              <TextFormatToolbar
                variant="fullscreen"
                :text-style="textStyle"
                :bullet-active="bulletActive"
                :number-active="numberActive"
                :bold-active="boldActive"
                :italic-active="italicActive"
                @action="onToolbarAction"
              />
            </div>
            <button
              type="button"
              class="ff-text-fs-iconbtn"
              :title="t('common.close')"
              @click="closeFullscreen"
            >
              <NavIcon name="close" />
            </button>
          </header>
          <EditorContent
            v-if="editor"
            :editor="editor"
            class="ff-text-fs-editor"
            @dblclick.stop="startEditing"
          />
        </div>
      </div>
    </Teleport>
  </CanvasNodeShell>
</template>

<style scoped>
.ff-text-node {
  position: relative;
  min-width: 280px;
  min-height: 200px;
  display: flex;
  flex-direction: column;
  color: var(--text);
  font-size: var(--ff-node-font-size);
}
.ff-text-node:hover :deep(.ff-node-resize),
.ff-text-node.selected :deep(.ff-node-resize) {
  opacity: 1;
}
.ff-text-card {
  position: relative;
  flex: 1;
  min-height: 0;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
  background: #f9f9f9;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}
:root[data-theme='dark'] .ff-text-card {
  background: #1e2330;
  border: 1.5px solid #4b5568;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
}
.ff-text-node.tinted .ff-text-card {
  background: var(--ff-card-bg);
  border-color: var(--ff-card-line);
  color: var(--ff-card-fg);
}
.ff-text-node.selected .ff-text-card {
  border-color: color-mix(in srgb, var(--text) 32%, transparent);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--text) 12%, transparent),
    0 14px 36px var(--shadow);
}
:root[data-theme='dark'] .ff-text-node.selected .ff-text-card {
  border-color: #818cf8;
  box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.35), 0 12px 32px rgba(0, 0, 0, 0.5);
}
.ff-text-node.tinted.selected .ff-text-card {
  border-color: color-mix(in srgb, var(--ff-card-fg) 28%, transparent);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--ff-card-fg) 10%, transparent),
    0 14px 36px var(--shadow);
}
.ff-text-drag {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  font-size: 0.9em;
  font-weight: 500;
  color: #71717a;
  cursor: grab;
  user-select: none;
  flex-shrink: 0;
  border-bottom: 1px solid #ececef;
  background: #ffffff;
}
:root[data-theme='dark'] .ff-text-drag {
  color: #a1a1aa;
  border-bottom-color: #3f4654;
  background: #252b38;
}
.ff-text-node.tinted .ff-text-drag {
  color: var(--ff-card-muted);
  border-bottom-color: var(--ff-card-line);
  background: color-mix(in srgb, var(--ff-card-bg) 82%, #000);
}
.ff-text-drag:active {
  cursor: grabbing;
}
.ff-text-label-mark {
  opacity: 0.85;
  font-size: 1em;
}
.ff-text-node :deep(.ff-node-note) {
  position: absolute;
  left: 14px;
  bottom: 10px;
  z-index: 4;
  margin: 0;
  max-width: calc(100% - 48px);
}
.ff-text-editor-shell {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-bottom: 22px;
}
.ff-text-editor-shell:not(.is-editing) {
  cursor: default;
}
.ff-text-editor-shell:not(.is-editing) :deep(.ff-text-tiptap) {
  cursor: default;
  caret-color: transparent;
  user-select: none;
}
.ff-text-editor-shell.is-editing :deep(.ff-text-tiptap) {
  cursor: text;
  user-select: text;
}
.ff-text-editor-shell :deep(.ff-text-tiptap) {
  outline: none;
  padding: 14px 16px 16px;
  line-height: 1.7;
  font-size: 0.95em;
  min-height: 100%;
  color: var(--text);
}
.ff-text-node.tinted .ff-text-editor-shell :deep(.ff-text-tiptap) {
  color: var(--ff-card-fg);
}
.ff-text-editor-shell :deep(.ff-text-tiptap p.is-editor-empty:first-child::before),
.ff-text-editor-shell :deep(.ff-text-tiptap .is-empty::before) {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  color: var(--text3);
}
.ff-text-node.tinted .ff-text-editor-shell :deep(.ff-text-tiptap p.is-editor-empty:first-child::before),
.ff-text-node.tinted .ff-text-editor-shell :deep(.ff-text-tiptap .is-empty::before) {
  color: var(--ff-card-muted);
}
.ff-text-editor-shell :deep(.ff-text-tiptap h1) {
  font-size: 1.6em;
  font-weight: 700;
  line-height: 1.35;
  margin: 0 0 0.4em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap h2) {
  font-size: 1.25em;
  font-weight: 650;
  line-height: 1.4;
  margin: 0 0 0.35em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap h3) {
  font-size: 1.1em;
  font-weight: 600;
  line-height: 1.45;
  margin: 0 0 0.3em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap p) {
  margin: 0 0 0.45em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap ul),
.ff-text-editor-shell :deep(.ff-text-tiptap ol) {
  margin: 0.25em 0 0.55em;
  padding-left: 1.35em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap ul) {
  list-style: disc;
}
.ff-text-editor-shell :deep(.ff-text-tiptap ol) {
  list-style: decimal;
}
.ff-text-editor-shell :deep(.ff-text-tiptap li) {
  margin: 0.15em 0;
}
.ff-text-editor-shell :deep(.ff-text-tiptap li p) {
  margin: 0;
}
.ff-text-editor-shell :deep(.ff-text-tiptap hr) {
  border: none;
  border-top: 1px solid color-mix(in srgb, var(--text) 22%, transparent);
  margin: 0.85em 0;
}
.ff-text-node.tinted .ff-text-editor-shell :deep(.ff-text-tiptap hr) {
  border-top-color: var(--ff-card-line);
}
.ff-text-node.tinted .ff-delete {
  color: var(--ff-card-muted);
}
.ff-text-editor-shell :deep(.ff-text-tiptap strong) {
  font-weight: 700;
}
.ff-text-editor-shell :deep(.ff-text-tiptap em) {
  font-style: italic;
}
.ff-script-enter {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid color-mix(in srgb, var(--text) 14%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--text) 5%, transparent);
  color: var(--text2);
  font-size: 0.78em;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.ff-script-enter:hover {
  color: #fff;
  border-color: transparent;
  background: var(--nav-item-active, linear-gradient(90deg, #ec4899, #8b5cf6));
  box-shadow: 0 4px 12px var(--nav-item-shadow, rgba(139, 92, 246, 0.35));
}
.ff-script-enter :deep(.icon) {
  width: 13px;
  height: 13px;
  display: inline-flex;
}
.ff-script-enter :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-delete {
  width: 22px;
  height: 22px;
  margin-left: 4px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  line-height: 1;
  font-size: 1.1em;
  opacity: 0;
  transition: opacity 0.15s, background 0.15s, color 0.15s;
}
.ff-text-drag:not(:has(.ff-script-enter)) .ff-delete {
  margin-left: auto;
}
.ff-text-node:hover .ff-delete,
.ff-text-node.selected .ff-delete {
  opacity: 1;
}
.ff-delete:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #f87171;
}
.ff-text-node:hover :deep(.ff-node-resize),
.ff-text-node.selected :deep(.ff-node-resize) {
  opacity: 1;
}
.ff-text-editor-shell.is-placeholder {
  min-height: 120px;
  pointer-events: none;
  opacity: 0.35;
}
.ff-text-preview {
  padding: 10px 14px 14px;
  overflow: auto;
  line-height: 1.7;
  color: var(--text);
  cursor: text;
}
.ff-text-preview :deep(p) {
  margin: 0 0 0.35em;
}
.ff-text-preview :deep(p:last-child) {
  margin-bottom: 0;
}
.ff-script-status {
  color: var(--nav-active-solid, #6366f1);
  font-size: 0.85em;
}
</style>

<style>
/* Teleport 全屏层：挂到 body，用全局选择器保证样式生效 */
.ff-text-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: min(4vh, 28px) min(3vw, 24px);
  background: var(--bg, #f1f5f9);
  animation: ff-text-fs-in 0.18s ease;
}
@keyframes ff-text-fs-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.ff-text-fs-panel {
  width: min(920px, 100%);
  height: min(820px, 92vh);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid var(--border, #e2e8f0);
  background: var(--bg, #f1f5f9);
  box-shadow: 0 24px 64px var(--shadow, rgba(15, 23, 42, 0.18));
  overflow: hidden;
  color: var(--text, #0f172a);
  animation: ff-text-fs-panel-in 0.2s ease;
}
@keyframes ff-text-fs-panel-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.ff-text-fs-panel.tinted {
  background: var(--ff-card-bg);
  border-color: var(--ff-card-line);
  color: var(--ff-card-fg);
}
.ff-text-fs-head {
  display: grid;
  grid-template-columns: 40px 1fr 40px;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--border, #e2e8f0);
  background: inherit;
}
.ff-text-fs-panel.tinted .ff-text-fs-head {
  border-bottom-color: var(--ff-card-line);
}
.ff-text-fs-tools {
  display: flex;
  justify-content: center;
  min-width: 0;
  overflow-x: auto;
}
.ff-text-fs-iconbtn {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 0;
}
.ff-text-fs-iconbtn:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.ff-text-fs-iconbtn .icon {
  width: 18px;
  height: 18px;
  display: inline-flex;
}
.ff-text-fs-iconbtn .icon svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ff-text-fs-editor {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: inherit;
}
.ff-text-fs-editor .ff-text-tiptap {
  outline: none;
  min-height: 100%;
  padding: 28px 40px 48px;
  line-height: 1.75;
  font-size: 1.1em;
  cursor: text;
  color: inherit;
}
.ff-text-fs-editor .ff-text-tiptap p.is-editor-empty:first-child::before,
.ff-text-fs-editor .ff-text-tiptap .is-empty::before {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
  opacity: 0.45;
}
.ff-text-fs-editor .ff-text-tiptap h1 {
  font-size: 2.1em;
  font-weight: 700;
  line-height: 1.3;
  margin: 0 0 0.45em;
}
.ff-text-fs-editor .ff-text-tiptap h2 {
  font-size: 1.6em;
  font-weight: 650;
  line-height: 1.35;
  margin: 0 0 0.4em;
}
.ff-text-fs-editor .ff-text-tiptap h3 {
  font-size: 1.25em;
  font-weight: 600;
  line-height: 1.4;
  margin: 0 0 0.35em;
}
.ff-text-fs-editor .ff-text-tiptap p {
  margin: 0 0 0.55em;
}
.ff-text-fs-editor .ff-text-tiptap ul,
.ff-text-fs-editor .ff-text-tiptap ol {
  margin: 0.3em 0 0.7em;
  padding-left: 1.4em;
}
.ff-text-fs-editor .ff-text-tiptap ul {
  list-style: disc;
}
.ff-text-fs-editor .ff-text-tiptap ol {
  list-style: decimal;
}
.ff-text-fs-editor .ff-text-tiptap li {
  margin: 0.18em 0;
}
.ff-text-fs-editor .ff-text-tiptap li p {
  margin: 0;
}
.ff-text-fs-editor .ff-text-tiptap hr {
  border: none;
  border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent);
  margin: 1em 0;
}
.ff-text-fs-editor .ff-text-tiptap strong {
  font-weight: 700;
}
.ff-text-fs-editor .ff-text-tiptap em {
  font-style: italic;
}
</style>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Handle, Position } from '@vue-flow/core'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import TextFormatToolbar from '@/components/canvas/TextFormatToolbar.vue'
import AddContextMenu from '@/components/canvas/AddContextMenu.vue'
import NodeResizeHandle from '@/components/canvas/NodeResizeHandle.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import { cardForeground, type TextToolbarActionId } from '@/canvas/textToolbar'
import type {
  CanvasNodeData,
  CanvasTextStyle,
} from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onExpand: (nodeId: string, side: 'left' | 'right') => void
  onSelect: (nodeId: string) => void
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
  addParamUpstream?: (nodeId: string, kind: 'text' | 'image', at?: { x: number; y: number }) => void
}


const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)

/** 驱动工具栏 isActive 随选区刷新 */
const editorTick = ref(0)
const fullscreen = ref(false)
const contextMenuOpen = ref(false)
/** 双击（或点进编辑区）后才可输入，避免悬停/点选模块就抢焦点 */
const editing = ref(false)
const expandLeftHandleRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
let plusPointerMoved = false
let plusDownPos: { x: number; y: number } | null = null

const plusAnchorEl = computed(() => {
  const r = expandLeftHandleRef.value
  if (!r) return null
  if (r instanceof HTMLElement) return r
  return r.$el ?? null
})

let persistTimer: ReturnType<typeof setTimeout> | null = null
let blurExitTimer: ReturnType<typeof setTimeout> | null = null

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
    // 延迟退出，避免点工具栏时误关编辑
    blurExitTimer = setTimeout(() => {
      blurExitTimer = null
      if (fullscreen.value) return
      if (editor.value?.isFocused) return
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

function toggleContextMenu() {
  // 仅开关菜单，不选中模块、不唤起上下编辑栏
  contextMenuOpen.value = !contextMenuOpen.value
}

function onPlusPointerDown(ev: PointerEvent) {
  plusPointerMoved = false
  plusDownPos = { x: ev.clientX, y: ev.clientY }
}

function onPlusPointerMove(ev: PointerEvent) {
  // 仅在按住拖拽时判定；松手后移动光标去点菜单不得关菜单
  if (!plusDownPos || (ev.buttons & 1) === 0) return
  if (Math.hypot(ev.clientX - plusDownPos.x, ev.clientY - plusDownPos.y) > 6) {
    plusPointerMoved = true
    if (contextMenuOpen.value) contextMenuOpen.value = false
  }
}

function onPlusPointerUp() {
  plusDownPos = null
}

function onPlusClick(ev: MouseEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  // 拖过则视为拉线，不弹菜单（空白松手由 Board connectEnd 处理）
  if (plusPointerMoved) return
  toggleContextMenu()
}

function onPickContext(kind: 'text' | 'image') {
  bridge?.addParamUpstream?.(props.id, kind)
  contextMenuOpen.value = false
}

function onExpandRight(ev: MouseEvent) {
  ev.preventDefault()
  ev.stopPropagation()
  contextMenuOpen.value = false
  bridge?.onExpand(props.id, 'right')
}

function onSelectNode(ev?: MouseEvent) {
  bridge?.onSelect(props.id)
  if (contextMenuOpen.value) contextMenuOpen.value = false
  const target = ev?.target
  if (
    target instanceof Element &&
    !target.closest('.ff-text-tiptap, .ProseMirror, [contenteditable="true"]')
  ) {
    if (editing.value && !fullscreen.value) stopEditing()
  }
}

function onToolbarAction(id: TextToolbarActionId) {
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
  contextMenuOpen.value = false
  fullscreen.value = true
  document.body.style.overflow = 'hidden'
  editor.value?.setEditable(true)
  // 全屏也不自动焦点，需用户再点编辑区
}

function onPickColor(color: string | null) {
  bridge?.onUpdateData(props.id, { cardColor: color ?? undefined }, true)
}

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

const DEFAULT_TEXT_W = 360
const DEFAULT_TEXT_H = 220

const nodeWidth = computed(() => props.data.width ?? DEFAULT_TEXT_W)
const nodeHeight = computed(() => props.data.height ?? DEFAULT_TEXT_H)

const nodeBoxStyle = computed(() => ({
  ...(cardStyle.value ?? {}),
  width: `${nodeWidth.value}px`,
  height: `${nodeHeight.value}px`,
}))

function onResize(size: { width: number; height: number }) {
  bridge?.onUpdateData(props.id, size, false)
}

function onResizeEnd(size: { width: number; height: number }) {
  bridge?.onUpdateData(props.id, size, true)
}

function onKeyDown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && contextMenuOpen.value) {
    ev.preventDefault()
    contextMenuOpen.value = false
    return
  }
  if (ev.key === 'Escape' && fullscreen.value) {
    ev.preventDefault()
    closeFullscreen()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  document.body.style.removeProperty('overflow')
  if (blurExitTimer) clearTimeout(blurExitTimer)
  if (persistTimer) flushPersist()
  editor.value?.destroy()
})
</script>

<template>
  <div
    class="ff-text-node"
    :class="{
      selected: isActive,
      tinted: !!data.cardColor,
      'is-fullscreen': fullscreen,
      editing,
    }"
    :style="nodeBoxStyle"
    @click.stop="onSelectNode($event)"
    @dblclick.stop="startEditing"
  >
    <div v-if="isActive && !fullscreen" class="ff-text-toolbar-wrap nodrag nopan">
      <TextFormatToolbar
        :text-style="textStyle"
        :card-color="data.cardColor"
        :bullet-active="bulletActive"
        :number-active="numberActive"
        :bold-active="boldActive"
        :italic-active="italicActive"
        @action="onToolbarAction"
        @pick-color="onPickColor"
      />
    </div>

    <Handle
      id="ref"
      class="ff-handle ff-handle-anchor"
      type="target"
      :position="Position.Left"
      :title="t('canvas.params.handleHint')"
    />
    <!-- 锚点贴左边居中；可视加号外移，避免连线接到加号上 -->
    <Handle
      id="context"
      ref="expandLeftHandleRef"
      class="ff-handle ff-handle-plus-anchor nodrag nopan"
      type="source"
      :position="Position.Left"
      :title="t('canvas.params.addContext')"
      @pointerdown.stop="onPlusPointerDown"
      @pointermove="onPlusPointerMove"
      @pointerup="onPlusPointerUp"
      @pointercancel="onPlusPointerUp"
      @mousedown.stop
      @click.stop="onPlusClick"
    >
      <span class="ff-handle-plus-face" aria-hidden="true">+</span>
    </Handle>
    <Handle
      id="out"
      class="ff-handle ff-handle-anchor"
      type="source"
      :position="Position.Right"
    />

    <AddContextMenu
      :open="contextMenuOpen"
      :anchor-el="plusAnchorEl"
      @pick="onPickContext"
      @close="contextMenuOpen = false"
    />

    <div class="ff-text-card">
      <div class="ff-text-drag" :title="t('canvas.dragHint')">
        <span class="ff-text-label-mark" aria-hidden="true">≡</span>
        <span>{{ t('canvas.kind.text') }}</span>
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
        v-if="editor && !fullscreen"
        :editor="editor"
        class="ff-text-editor-shell nodrag nopan"
        :class="{ 'is-editing': editing }"
      />
      <div v-else-if="fullscreen" class="ff-text-editor-shell is-placeholder" aria-hidden="true" />
    </div>

    <button
      type="button"
      class="ff-expand right nodrag nopan"
      :title="t('canvas.expandRight')"
      @pointerdown.stop
      @mousedown.stop
      @click.stop="onExpandRight"
    >
      +
    </button>

    <NodeResizeHandle
      v-if="!fullscreen"
      :width="nodeWidth"
      :height="nodeHeight"
      :min-width="240"
      :min-height="160"
      @resize="onResize"
      @resize-end="onResizeEnd"
    />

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
  </div>
</template>

<style scoped>
.ff-text-node {
  position: relative;
  width: 360px;
  height: 220px;
  display: flex;
  flex-direction: column;
  color: var(--text);
  font-size: 14px;
}
.ff-text-node:hover :deep(.ff-node-resize),
.ff-text-node.selected :deep(.ff-node-resize) {
  opacity: 1;
}
.ff-text-toolbar-wrap {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 14px);
  transform: translateX(-50%);
  z-index: 8;
  pointer-events: auto;
}
.ff-text-card {
  position: relative;
  flex: 1;
  min-height: 0;
  height: 100%;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--text) 16%, transparent);
  background: color-mix(in srgb, var(--sidebar-bg) 78%, #0c0e14);
  box-shadow: 0 10px 32px var(--shadow);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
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
  font-size: 12px;
  font-weight: 500;
  color: var(--text3);
  cursor: grab;
  user-select: none;
  flex-shrink: 0;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
  background: color-mix(in srgb, var(--card) 55%, transparent);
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
  font-size: 13px;
}
.ff-text-editor-shell {
  flex: 1;
  min-height: 0;
  overflow: auto;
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
  font-size: 14px;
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
  font-size: 24px;
  font-weight: 700;
  line-height: 1.35;
  margin: 0 0 0.4em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap h2) {
  font-size: 19px;
  font-weight: 650;
  line-height: 1.4;
  margin: 0 0 0.35em;
}
.ff-text-editor-shell :deep(.ff-text-tiptap h3) {
  font-size: 16px;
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
.ff-delete {
  margin-left: auto;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text3);
  cursor: pointer;
  line-height: 1;
  font-size: 16px;
  padding: 0;
  opacity: 0;
  transition: opacity 0.15s, background 0.15s, color 0.15s;
}
.ff-text-node:hover .ff-delete,
.ff-text-node.selected .ff-delete {
  opacity: 1;
}
.ff-delete:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #f87171;
}
.ff-expand.right {
  position: absolute;
  top: 50%;
  right: -36px;
  transform: translateY(-50%);
  z-index: 3;
  opacity: 0;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 94%, transparent);
  color: var(--text);
  cursor: pointer;
  line-height: 1;
  font-size: 16px;
  padding: 0;
  box-shadow: none;
  transition: opacity 0.15s;
}
.ff-text-node:hover .ff-expand.right,
.ff-text-node.selected .ff-expand.right {
  opacity: 1;
}
.ff-handle {
  width: 1px !important;
  height: 1px !important;
  min-width: 1px !important;
  min-height: 1px !important;
  background: transparent !important;
  border: none !important;
}
.ff-handle-plus {
  opacity: 0;
  transition: opacity 0.15s;
}
.ff-text-node:hover .ff-handle-plus-face,
.ff-text-node.selected .ff-handle-plus-face {
  opacity: 1;
}
.ff-text-editor-shell.is-placeholder {
  min-height: 120px;
  pointer-events: none;
  opacity: 0.35;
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
  background: rgba(6, 8, 12, 0.62);
  backdrop-filter: blur(8px);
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
  border: 1px solid color-mix(in srgb, var(--text, #e8eaed) 14%, transparent);
  background: color-mix(in srgb, var(--sidebar-bg, #141820) 88%, #0a0c10);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  color: var(--text, #e8eaed);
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
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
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
}
.ff-text-fs-editor .ff-text-tiptap {
  outline: none;
  min-height: 100%;
  padding: 28px 40px 48px;
  line-height: 1.75;
  font-size: 16px;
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
  font-size: 32px;
  font-weight: 700;
  line-height: 1.3;
  margin: 0 0 0.45em;
}
.ff-text-fs-editor .ff-text-tiptap h2 {
  font-size: 24px;
  font-weight: 650;
  line-height: 1.35;
  margin: 0 0 0.4em;
}
.ff-text-fs-editor .ff-text-tiptap h3 {
  font-size: 19px;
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

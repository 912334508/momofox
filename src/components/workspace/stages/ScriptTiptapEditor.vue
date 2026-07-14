<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { BubbleMenu } from '@tiptap/vue-3/menus'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Placeholder from '@tiptap/extension-placeholder'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 剧本 TipTap 编辑器 + 选区 BubbleMenu */
const props = defineProps<{
  modelValue: string
  placeholder?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  status: [msg: string]
  blur: []
}>()

const highlightColors = [
  { id: 'default', label: '清除高亮', color: null as string | null },
  { id: 'yellow', label: '高亮黄', color: '#fef08a' },
  { id: 'green', label: '高亮绿', color: '#bbf7d0' },
  { id: 'pink', label: '高亮粉', color: '#fbcfe8' },
  { id: 'blue', label: '高亮蓝', color: '#bfdbfe' },
]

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

const editor = useEditor({
  extensions: [
    StarterKit.configure({
      heading: { levels: [3, 4] },
      link: {
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      },
    }),
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Placeholder.configure({
      placeholder: props.placeholder || '剧本全文',
    }),
  ],
  content: toEditorHtml(props.modelValue),
  editorProps: {
    attributes: {
      class: 'script-tiptap-content',
    },
  },
  onUpdate: ({ editor: ed }) => {
    emit('update:modelValue', ed.getHTML())
  },
  onBlur: () => {
    emit('blur')
  },
})

watch(
  () => props.modelValue,
  (next) => {
    const ed = editor.value
    if (!ed) return
    const html = toEditorHtml(next)
    if (html === ed.getHTML()) return
    ed.commands.setContent(html, { emitUpdate: false })
  },
)

onBeforeUnmount(() => {
  editor.value?.destroy()
})

function run(fn: (ed: NonNullable<typeof editor.value>) => void) {
  const ed = editor.value
  if (!ed) return
  fn(ed)
}

function toggleBold() {
  run((ed) => ed.chain().focus().toggleBold().run())
}
function toggleStrike() {
  run((ed) => ed.chain().focus().toggleStrike().run())
}
function toggleItalic() {
  run((ed) => ed.chain().focus().toggleItalic().run())
}
function toggleUnderline() {
  run((ed) => ed.chain().focus().toggleUnderline().run())
}
function setHeading(level: 3 | 4 | 0) {
  run((ed) => {
    if (level === 0) ed.chain().focus().setParagraph().run()
    else ed.chain().focus().toggleHeading({ level }).run()
  })
}
function setAlign(align: 'left' | 'center' | 'right') {
  run((ed) => ed.chain().focus().setTextAlign(align).run())
}
function setHighlight(color: string | null) {
  run((ed) => {
    if (!color) ed.chain().focus().unsetHighlight().run()
    else ed.chain().focus().toggleHighlight({ color }).run()
  })
}
function setLink() {
  run((ed) => {
    const prev = ed.getAttributes('link').href as string | undefined
    const url = window.prompt('输入链接地址', prev || 'https://')
    if (url === null) return
    if (!url) {
      ed.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    ed.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  })
}
function toggleCode() {
  run((ed) => ed.chain().focus().toggleCode().run())
}
async function copySelection() {
  const ed = editor.value
  if (!ed) return
  const { from, to } = ed.state.selection
  const text = ed.state.doc.textBetween(from, to, '\n')
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    emit('status', '已复制所选文本')
  } catch {
    emit('status', '复制失败，请手动复制')
  }
}
function addComment() {
  emit('status', '批注功能即将开放')
}

function isActive(name: string, attrs?: Record<string, unknown>) {
  return editor.value?.isActive(name, attrs) ?? false
}
</script>

<template>
  <div v-if="editor" class="script-tiptap">
    <EditorContent :editor="editor" class="script-full-editor script-tiptap-shell" />

    <BubbleMenu
      :editor="editor"
      :options="{ placement: 'top', offset: 10 }"
    >
      <div class="script-sel-bar script-sel-bar-inline" @mousedown.prevent>
        <button
          type="button"
          class="script-sel-btn"
          :class="{ active: isActive('paragraph') }"
          title="正文"
          @click="setHeading(0)"
        >
          <span class="script-sel-t">T</span>
        </button>
        <button
          type="button"
          class="script-sel-btn"
          :class="{ active: isActive('heading', { level: 3 }) }"
          title="场景标题"
          @click="setHeading(3)"
        >
          H3
        </button>

        <button type="button" class="script-sel-icon" title="左对齐" @click="setAlign('left')">☰</button>
        <button type="button" class="script-sel-icon" title="居中" @click="setAlign('center')">≡</button>

        <span class="script-sel-sep" />

        <button
          type="button"
          class="script-sel-icon"
          :class="{ active: isActive('bold') }"
          title="加粗"
          @click="toggleBold"
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          class="script-sel-icon"
          :class="{ active: isActive('strike') }"
          title="删除线"
          @click="toggleStrike"
        >
          <span class="script-sel-strike">S</span>
        </button>
        <button
          type="button"
          class="script-sel-icon"
          :class="{ active: isActive('italic') }"
          title="斜体"
          @click="toggleItalic"
        >
          <em>I</em>
        </button>
        <button
          type="button"
          class="script-sel-icon"
          :class="{ active: isActive('underline') }"
          title="下划线"
          @click="toggleUnderline"
        >
          <span class="script-sel-u">U</span>
        </button>
        <button type="button" class="script-sel-icon" title="链接" @click="setLink">
          <NavIcon name="link" />
        </button>
        <button
          type="button"
          class="script-sel-icon"
          :class="{ active: isActive('code') }"
          title="代码"
          @click="toggleCode"
        >
          <span class="script-sel-code">&lt;/&gt;</span>
        </button>

        <button
          v-for="c in highlightColors"
          :key="c.id"
          type="button"
          class="script-sel-swatch-btn"
          :title="c.label"
          :style="c.color ? { background: c.color } : undefined"
          @click="setHighlight(c.color)"
        />

        <span class="script-sel-sep" />

        <button type="button" class="script-sel-text-btn" @click="copySelection">
          <NavIcon name="copy" />
          复制
        </button>
        <button type="button" class="script-sel-icon" title="批注" @click="addComment">
          <NavIcon name="chat" />
        </button>
      </div>
    </BubbleMenu>
  </div>
</template>

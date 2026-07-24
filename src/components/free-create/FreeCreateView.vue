<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, type CSSProperties } from 'vue'
import { onClickOutside } from '@vueuse/core'
import NavIcon from '@/components/shared/NavIcon.vue'
import ChatMessageList from '@/components/free-create/ChatMessageList.vue'
import ChatAttachmentCard from '@/components/free-create/ChatAttachmentCard.vue'
import { useTheme } from '@/composables/useTheme'
import { episodeAssetService, freeCreateService } from '@/api'
import type {
  FreeChatAttachment,
  FreeChatAttachmentKind,
  FreeChatMessage,
  FreeChatSession,
  FreeCreateMode,
} from '@/types'

/** 自由创作主视图 — 模拟多模态对话（图文视频音乐 / 文件引用） */

const { themeIconKey, toggleTheme } = useTheme()

function onThemeClick(e: MouseEvent) {
  toggleTheme(e.clientX, e.clientY)
}

interface ModeCard {
  id: FreeCreateMode
  icon: string
  title: string
  desc: string
}

interface ModelOption {
  id: string
  label: string
  badge?: string
  badgeTone?: 'new' | 'rec'
  desc?: string
}

const modes: ModeCard[] = [
  { id: 'chat', icon: 'chat', title: '智能对话', desc: '写作、问答、创意 brainstorm' },
  { id: 'video', icon: 'produce', title: '视频生成', desc: '文字描绘生成短视频' },
  { id: 'image', icon: 'landscape', title: '图像生成', desc: '文字描绘生成图片' },
  { id: 'vision', icon: 'eye', title: '图像识别', desc: '识别人物、场景与风格' },
]

const toolbarTools = [
  { id: 'video' as const, icon: 'produce', label: '视频生成' },
  { id: 'image' as const, icon: 'landscape', label: '图像生成' },
  { id: 'vision' as const, icon: 'eye', label: '图像识别' },
  { id: 'write' as const, icon: 'listCheck', label: '帮我写作' },
  { id: 'more' as const, icon: 'grid9', label: '更多' },
]

type ToolId = 'video' | 'image' | 'vision' | 'write'
type ParamMenu = 'model' | 'duration' | 'ratio' | null

const toolMeta: Record<ToolId, { icon: string; label: string }> = {
  video: { icon: 'produce', label: '视频生成' },
  image: { icon: 'landscape', label: '图像生成' },
  vision: { icon: 'eye', label: '图像识别' },
  write: { icon: 'listCheck', label: '帮我写作' },
}

const videoDurations = [5, 10, 15]
const videoRatios = ['16:9', '9:16', '1:1']
const imageRatios = episodeAssetService.getRatios()

const suggestions = [
  '帮我写一段赛博朋克风格的短剧开场白',
  '用电影感镜头语言描述一场雨夜追逐',
  '把这段对白改成更有张力的剧本台词',
]

const modelsByMode: Record<FreeCreateMode, ModelOption[]> = {
  chat: [
    {
      id: 'filmflow_agent',
      label: 'PicCut AI Agent',
      badge: '推荐',
      badgeTone: 'rec',
      desc: '写作、问答、剧本创意',
    },
    { id: 'beibao_1', label: '贝宝1', desc: '轻量对话与头脑风暴' },
    { id: 'lingbao_chat', label: '灵宝对话', desc: '长文本与结构化输出更稳' },
  ],
  video: [
    { id: 'mengbao_2', label: '梦宝2.0', badge: 'New', badgeTone: 'new' },
    { id: 'mengbao_2_fast', label: '梦宝2.0 FAST', badge: 'New', badgeTone: 'new' },
    {
      id: 'lingbao_o3',
      label: '灵宝O3',
      badge: '推荐',
      badgeTone: 'rec',
      desc: '3D、写实视频生成效果更好',
    },
  ],
  image: [
    ...episodeAssetService.getModels().map((m) => ({
      id: m.id,
      label: m.label,
      ...(m.id === 'anycook'
        ? { badge: '推荐' as const, badgeTone: 'rec' as const, desc: '资产库默认生图模型' }
        : {}),
    })),
  ],
  vision: [
    {
      id: 'vision_pro',
      label: '识图 Pro',
      badge: '推荐',
      badgeTone: 'rec',
      desc: '人物、场景与风格识别',
    },
    { id: 'anycook', label: '小云雀 AnyCook', desc: '风格迁移与细节拆解' },
  ],
}

const loading = ref(true)
const searchQuery = ref('')
const sessions = ref<FreeChatSession[]>([])
const activeSessionId = ref<string | null>(null)
const activeMode = ref<FreeCreateMode>('chat')
/** 工具栏选中能力，展示可关闭 chip；null 时展示全部工具入口 */
const activeTool = ref<ToolId | null>(null)
const draft = ref('')
const pendingAttachments = ref<FreeChatAttachment[]>([])
const suggestionIndex = ref(0)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const paramMenu = ref<ParamMenu>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const attachMenuOpen = ref(false)
const busy = ref(false)
const selectedByMode = ref<Record<FreeCreateMode, string>>({
  chat: 'filmflow_agent',
  video: 'mengbao_2',
  image: 'anycook',
  vision: 'vision_pro',
})
const videoDuration = ref(10)
const videoRatio = ref('16:9')
const imageRatioId = ref(imageRatios[0]?.id ?? '16_9_3k')
const menuPos = ref<CSSProperties>({})

onClickOutside(
  popoverRef,
  () => {
    paramMenu.value = null
    attachMenuOpen.value = false
  },
  { ignore: [toolbarRef] },
)

function placeMenu(anchor: HTMLElement, align: 'left' | 'right' = 'left') {
  const r = anchor.getBoundingClientRect()
  const style: CSSProperties = {
    position: 'fixed',
    top: 'auto',
    bottom: `${Math.max(8, window.innerHeight - r.top + 8)}px`,
    zIndex: 3000,
    maxHeight: `${Math.max(160, r.top - 24)}px`,
    overflowY: 'auto',
  }
  if (align === 'right') {
    style.right = `${Math.max(8, window.innerWidth - r.right)}px`
    style.left = 'auto'
  } else {
    style.left = `${Math.min(r.left, window.innerWidth - 260)}px`
    style.right = 'auto'
  }
  menuPos.value = style
}

function closeFloatingMenus() {
  paramMenu.value = null
  attachMenuOpen.value = false
}
const filteredSessions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return sessions.value
  return sessions.value.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      (s.preview && s.preview.toLowerCase().includes(q)),
  )
})

const activeSession = computed(
  () => sessions.value.find((s) => s.id === activeSessionId.value) ?? null,
)

const showWelcome = computed(() => !activeSession.value)

const currentSuggestion = computed(() => suggestions[suggestionIndex.value % suggestions.length])

const currentModels = computed(() => modelsByMode[activeMode.value])

const modelId = computed(() => selectedByMode.value[activeMode.value])

const modelLabel = computed(
  () => currentModels.value.find((m) => m.id === modelId.value)?.label ?? '选择模型',
)

const imageRatioLabel = computed(
  () => imageRatios.find((r) => r.id === imageRatioId.value)?.label ?? '比例',
)

const selectedToolMeta = computed(() =>
  activeTool.value ? toolMeta[activeTool.value] : null,
)

const modeHint = computed(() => {
  if (activeTool.value === 'write') return '描述你想写的内容、体裁或风格…'
  const map: Record<FreeCreateMode, string> = {
    chat: '发消息或输入创作需求…',
    video: '描述你想生成的短视频画面与节奏…',
    image: '描述画面主体、风格与光影…',
    vision: '上传或粘贴图片，说明要识别的内容…',
  }
  return map[activeMode.value]
})

const canSend = computed(
  () => !!draft.value.trim() || pendingAttachments.value.length > 0,
)

onMounted(async () => {
  sessions.value = await freeCreateService.listSessions()
  loading.value = false
  window.addEventListener('resize', closeFloatingMenus)
  window.addEventListener('scroll', onScrollClose, true)
})

onUnmounted(() => {
  window.removeEventListener('resize', closeFloatingMenus)
  window.removeEventListener('scroll', onScrollClose, true)
})

function onScrollClose(e: Event) {
  const target = e.target as Node | null
  if (popoverRef.value && target && popoverRef.value.contains(target)) return
  closeFloatingMenus()
}
function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function toolFromMode(mode: FreeCreateMode): ToolId | null {
  if (mode === 'chat') return null
  return mode
}

function applyTool(tool: ToolId) {
  activeTool.value = tool
  activeMode.value = tool === 'write' ? 'chat' : tool
  closeFloatingMenus()
  nextTick(() => textareaRef.value?.focus())
}

function clearTool() {
  activeTool.value = null
  activeMode.value = 'chat'
  closeFloatingMenus()
  nextTick(() => textareaRef.value?.focus())
}

function selectMode(id: FreeCreateMode) {
  if (id === 'chat') {
    clearTool()
    return
  }
  applyTool(id)
}

function pickModel(id: string) {
  selectedByMode.value[activeMode.value] = id
  paramMenu.value = null
  if (activeSession.value) activeSession.value.modelId = id
}

function toggleParam(menu: Exclude<ParamMenu, null>, e: MouseEvent) {
  const anchor = e.currentTarget as HTMLElement
  if (paramMenu.value === menu) {
    paramMenu.value = null
    return
  }
  attachMenuOpen.value = false
  const align = !activeTool.value && menu === 'model' ? 'right' : 'left'
  placeMenu(anchor, align)
  paramMenu.value = menu
}

function toggleAttachMenu(e: MouseEvent) {
  const anchor = e.currentTarget as HTMLElement
  if (attachMenuOpen.value) {
    attachMenuOpen.value = false
    return
  }
  paramMenu.value = null
  placeMenu(anchor, 'left')
  attachMenuOpen.value = true
}

function onToolbarClick(id: string) {
  if (id === 'more') return
  if (id === 'write') {
    applyTool('write')
    if (!draft.value.trim()) draft.value = '帮我写一段：'
    return
  }
  applyTool(id as ToolId)
}

function applySuggestion() {
  draft.value = currentSuggestion.value
  suggestionIndex.value += 1
  nextTick(() => textareaRef.value?.focus())
}

function openSession(id: string) {
  const session = sessions.value.find((s) => s.id === id)
  if (!session) return
  activeSessionId.value = id
  activeMode.value = session.mode
  activeTool.value = toolFromMode(session.mode)
  selectedByMode.value[session.mode] = session.modelId
  pendingAttachments.value = []
  draft.value = ''
  closeFloatingMenus()
}

function startNewChat() {
  activeSessionId.value = null
  clearTool()
  draft.value = ''
  pendingAttachments.value = []
}

function openFilePicker(accept?: string) {
  attachMenuOpen.value = false
  const input = fileInputRef.value
  if (!input) return
  input.accept = accept || 'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.json'
  input.click()
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function detectKind(file: File): FreeChatAttachmentKind {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  return 'file'
}

function onFilesSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  for (const file of files) {
    const kind = detectKind(file)
    const needsUrl = kind === 'image' || kind === 'video' || kind === 'audio'
    pendingAttachments.value.push({
      id: uid('att'),
      kind,
      name: file.name,
      url: needsUrl ? URL.createObjectURL(file) : undefined,
      mime: file.type || undefined,
      sizeLabel: formatSize(file.size),
    })
  }
  if (files.some((f) => f.type.startsWith('image/')) && activeMode.value === 'chat') {
    // 图片进来时不强制改模式，保持用户选择
  }
  nextTick(() => textareaRef.value?.focus())
}

function removePending(id: string) {
  const item = pendingAttachments.value.find((a) => a.id === id)
  if (item?.url?.startsWith('blob:')) URL.revokeObjectURL(item.url)
  pendingAttachments.value = pendingAttachments.value.filter((a) => a.id !== id)
}

function ensureActiveSession(seedText: string): FreeChatSession {
  if (activeSession.value) return activeSession.value

  const title = seedText.trim()
    ? seedText.trim().length > 18
      ? `${seedText.trim().slice(0, 18)}…`
      : seedText.trim()
    : pendingAttachments.value[0]?.name || '新对话'

  const session: FreeChatSession = {
    id: uid('fc'),
    title,
    mode: activeMode.value,
    modelId: modelId.value,
    updatedAt: Date.now(),
    preview: seedText.trim().slice(0, 36) || '含附件消息',
    messages: [],
  }
  sessions.value = [session, ...sessions.value]
  activeSessionId.value = session.id
  return session
}

async function sendMessage() {
  if (!canSend.value || busy.value) return

  const text = draft.value.trim()
  const attachments = pendingAttachments.value.map((a) => ({ ...a }))
  const session = ensureActiveSession(text || attachments[0]?.name || '新对话')

  const userMsg: FreeChatMessage = {
    id: uid('msg'),
    role: 'user',
    content: text,
    attachments: attachments.length ? attachments : undefined,
    createdAt: Date.now(),
    status: 'done',
  }

  session.messages.push(userMsg)
  session.updatedAt = Date.now()
  session.mode = activeMode.value
  session.modelId = modelId.value
  session.preview = text.slice(0, 36) || attachments[0]?.name || session.preview

  // 置顶当前会话
  sessions.value = [session, ...sessions.value.filter((s) => s.id !== session.id)]

  draft.value = ''
  pendingAttachments.value = []
  busy.value = true

  try {
    const reply = await freeCreateService.mockReply({
      mode: activeMode.value,
      modelId: modelId.value,
      userText: text,
      userAttachments: attachments,
    })
    session.messages.push(reply)
    session.updatedAt = Date.now()
    if (reply.content) session.preview = reply.content.slice(0, 36)
  } finally {
    busy.value = false
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
}
</script>

<template>
  <div class="app fc-app">
    <main class="main fc-main">
      <aside class="fc-history">
        <button type="button" class="fc-new-chat" @click="startNewChat">
          <NavIcon name="plus" />
          <span>新对话</span>
        </button>

        <div class="fc-search">
          <NavIcon name="search" />
          <input v-model="searchQuery" type="search" placeholder="搜索对话…" />
        </div>

        <div class="fc-history-body">
          <p v-if="loading" class="fc-history-empty">加载会话…</p>
          <p v-else-if="!filteredSessions.length" class="fc-history-empty">
            暂无对话，开始新创作吧
          </p>
          <button
            v-for="session in filteredSessions"
            :key="session.id"
            type="button"
            class="fc-session"
            :class="{ active: session.id === activeSessionId }"
            @click="openSession(session.id)"
          >
            <NavIcon name="chat" />
            <span class="fc-session-text">
              <strong>{{ session.title }}</strong>
              <small v-if="session.preview">{{ session.preview }}</small>
            </span>
          </button>
        </div>
      </aside>

      <section class="fc-workspace">
        <button
          type="button"
          class="fc-theme-btn"
          title="切换主题"
          @click="onThemeClick"
        >
          <NavIcon :name="themeIconKey" />
        </button>

        <div v-if="showWelcome" class="fc-welcome">
          <header class="fc-hero">
            <h1>今天想创作什么？</h1>
            <p>对话 · 生图 · 视频 · 识图，支持文件引用与多媒体展示</p>
          </header>

          <div class="fc-modes">
            <button
              v-for="mode in modes"
              :key="mode.id"
              type="button"
              class="fc-mode-card"
              :class="{ active: activeTool === mode.id || (!activeTool && mode.id === 'chat' && activeMode === 'chat') }"
              @click="selectMode(mode.id)"
            >
              <span class="fc-mode-icon" :data-mode="mode.id">
                <NavIcon :name="mode.icon" />
              </span>
              <strong>{{ mode.title }}</strong>
              <span>{{ mode.desc }}</span>
            </button>
          </div>

          <button type="button" class="fc-suggestion" @click="applySuggestion">
            试试：「{{ currentSuggestion }}」
          </button>
        </div>

        <ChatMessageList
          v-else-if="activeSession"
          :messages="activeSession.messages"
          :model-label="modelLabel"
          :busy="busy"
        />

        <div class="fc-composer-dock">
          <div class="fc-composer">
            <div v-if="pendingAttachments.length" class="fc-pending">
              <ChatAttachmentCard
                v-for="att in pendingAttachments"
                :key="att.id"
                :item="att"
                compact
                @remove="removePending(att.id)"
              />
            </div>

            <textarea
              ref="textareaRef"
              v-model="draft"
              class="fc-composer-textarea"
              rows="2"
              :placeholder="modeHint"
              :disabled="busy"
              @keydown="onKeydown"
            />

            <div ref="toolbarRef" class="fc-composer-toolbar">
              <div class="fc-composer-left">
                <button
                  type="button"
                  class="fc-composer-plus"
                  title="添加附件"
                  :disabled="busy"
                  @click="toggleAttachMenu"
                >
                  <NavIcon name="plus" />
                </button>
                <input
                  ref="fileInputRef"
                  class="fc-file-input"
                  type="file"
                  multiple
                  hidden
                  @change="onFilesSelected"
                />
                <span class="fc-composer-divider" />

                <template v-if="!selectedToolMeta">
                  <button
                    v-for="tool in toolbarTools"
                    :key="tool.id"
                    type="button"
                    class="fc-composer-chip"
                    :disabled="busy"
                    @click="onToolbarClick(tool.id)"
                  >
                    <NavIcon :name="tool.icon" />
                    {{ tool.label }}
                  </button>
                </template>

                <template v-else>
                  <div class="fc-tool-chip" :data-tool="activeTool">
                    <span class="fc-tool-chip-icon">
                      <NavIcon :name="selectedToolMeta.icon" />
                    </span>
                    <span>{{ selectedToolMeta.label }}</span>
                    <button
                      type="button"
                      class="fc-tool-chip-close"
                      title="取消"
                      :disabled="busy"
                      @click="clearTool"
                    >
                      <NavIcon name="close" />
                    </button>
                  </div>

                  <button
                    type="button"
                    class="fc-param-btn"
                    :class="{ open: paramMenu === 'model' }"
                    :disabled="busy"
                    @click="toggleParam('model', $event)"
                  >
                    <NavIcon name="sparkle" />
                    <span>{{ modelLabel }}</span>
                    <NavIcon name="chevronDown" />
                  </button>

                  <template v-if="activeTool === 'video'">
                    <button
                      type="button"
                      class="fc-param-btn"
                      :class="{ open: paramMenu === 'duration' }"
                      :disabled="busy"
                      @click="toggleParam('duration', $event)"
                    >
                      <NavIcon name="clock" />
                      <span>{{ videoDuration }}s</span>
                      <NavIcon name="chevronDown" />
                    </button>
                    <button
                      type="button"
                      class="fc-param-btn"
                      :class="{ open: paramMenu === 'ratio' }"
                      :disabled="busy"
                      @click="toggleParam('ratio', $event)"
                    >
                      <NavIcon name="aspect" />
                      <span>{{ videoRatio }}</span>
                      <NavIcon name="chevronDown" />
                    </button>
                  </template>

                  <button
                    v-else-if="activeTool === 'image'"
                    type="button"
                    class="fc-param-btn"
                    :class="{ open: paramMenu === 'ratio' }"
                    :disabled="busy"
                    @click="toggleParam('ratio', $event)"
                  >
                    <NavIcon name="aspect" />
                    <span>{{ imageRatioLabel }}</span>
                    <NavIcon name="chevronDown" />
                  </button>
                </template>
              </div>

              <div class="fc-composer-right">
                <button
                  v-if="!selectedToolMeta"
                  type="button"
                  class="fc-param-btn"
                  title="选择模型"
                  :class="{ open: paramMenu === 'model' }"
                  :disabled="busy"
                  @click="toggleParam('model', $event)"
                >
                  <NavIcon name="sparkle" />
                  <span>{{ modelLabel }}</span>
                  <NavIcon name="chevronDown" />
                </button>

                <button
                  type="button"
                  class="fc-composer-send"
                  :class="{ ready: canSend && !busy }"
                  :disabled="!canSend || busy"
                  :title="canSend ? '发送' : '语音输入'"
                  @click="sendMessage"
                >
                  <NavIcon :name="canSend ? 'sendUp' : 'voice'" />
                </button>
              </div>
            </div>
          </div>
          <p class="fc-composer-hint">Enter 发送 · Shift+Enter 换行 · 支持引用文件 / 图文视频音乐</p>
        </div>
      </section>
    </main>

    <Teleport to="body">
      <div
        v-if="attachMenuOpen || paramMenu"
        ref="popoverRef"
        class="fc-float-menu"
        :class="{ wide: paramMenu === 'model' }"
        :style="menuPos"
      >
        <template v-if="attachMenuOpen">
          <button type="button" @click="openFilePicker('image/*')">
            <NavIcon name="landscape" />
            图片
          </button>
          <button type="button" @click="openFilePicker('video/*')">
            <NavIcon name="produce" />
            视频
          </button>
          <button type="button" @click="openFilePicker('audio/*')">
            <NavIcon name="music" />
            音乐
          </button>
          <button type="button" @click="openFilePicker('.pdf,.doc,.docx,.txt,.md,.json')">
            <NavIcon name="file" />
            文件
          </button>
        </template>

        <template v-else-if="paramMenu === 'model'">
          <button
            v-for="m in currentModels"
            :key="m.id"
            type="button"
            class="fc-float-item"
            :class="{ active: modelId === m.id }"
            @click="pickModel(m.id)"
          >
            <span class="fc-float-item-main">
              <strong>{{ m.label }}</strong>
              <span v-if="m.badge" class="fc-model-badge" :class="m.badgeTone">{{ m.badge }}</span>
            </span>
            <small v-if="m.desc">{{ m.desc }}</small>
          </button>
        </template>

        <template v-else-if="paramMenu === 'duration'">
          <button
            v-for="d in videoDurations"
            :key="d"
            type="button"
            class="fc-float-item"
            :class="{ active: videoDuration === d }"
            @click="videoDuration = d; paramMenu = null"
          >
            {{ d }}s
          </button>
        </template>

        <template v-else-if="paramMenu === 'ratio' && activeTool === 'video'">
          <button
            v-for="r in videoRatios"
            :key="r"
            type="button"
            class="fc-float-item"
            :class="{ active: videoRatio === r }"
            @click="videoRatio = r; paramMenu = null"
          >
            {{ r }}
          </button>
        </template>

        <template v-else-if="paramMenu === 'ratio' && activeTool === 'image'">
          <button
            v-for="r in imageRatios"
            :key="r.id"
            type="button"
            class="fc-float-item"
            :class="{ active: imageRatioId === r.id }"
            @click="imageRatioId = r.id; paramMenu = null"
          >
            {{ r.label }}
          </button>
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type CSSProperties } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import { scriptPolishService } from '@/api'
import type { ScriptPolishMessage, ScriptPolishModel } from '@/types'

const WIDTH_KEY = 'filmflow-script-polish-width'
const HEIGHT_KEY = 'filmflow-script-polish-height'
const DEFAULT_WIDTH = 380
const MIN_WIDTH = 280
const MAX_WIDTH = 720
const DEFAULT_HEIGHT = 360
const MIN_HEIGHT = 220
const MAX_HEIGHT = 640
const STACK_MQ = '(max-width: 900px)'

/** 剧本 AI 润色右侧聊天侧栏 — 引用当前剧本、示例引导、选模型发送、一键写回 */
const props = defineProps<{
  scriptName: string
  scriptPlain: string
  episodeLabel: string
}>()

const emit = defineEmits<{
  close: []
  apply: [text: string]
}>()

const { t, locale } = useI18n()

const models = ref<ScriptPolishModel[]>(scriptPolishService.getModels())
const modelId = ref(models.value[0]?.id ?? 'filmflow_polish')
const messages = ref<ScriptPolishMessage[]>([])
const draft = ref('')
const busy = ref(false)
const modelMenuOpen = ref(false)
const listRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuPos = ref<CSSProperties>({})
const appliedMsgId = ref<string | null>(null)
const panelWidth = ref(loadSize(WIDTH_KEY, DEFAULT_WIDTH, MIN_WIDTH, MAX_WIDTH))
const panelHeight = ref(loadSize(HEIGHT_KEY, DEFAULT_HEIGHT, MIN_HEIGHT, MAX_HEIGHT))
const stacked = ref(false)
const resizing = ref(false)

const panelStyle = computed((): CSSProperties => {
  if (stacked.value) {
    return {
      width: '100%',
      height: `${panelHeight.value}px`,
      flexShrink: 0,
    }
  }
  return {
    width: `${panelWidth.value}px`,
    height: '100%',
    flexShrink: 0,
  }
})

function loadSize(key: string, fallback: number, min: number, max: number) {
  try {
    const raw = localStorage.getItem(key)
    const n = raw ? Number(raw) : NaN
    if (Number.isFinite(n)) return Math.min(max, Math.max(min, Math.round(n)))
  } catch {
    /* ignore */
  }
  return fallback
}

function saveSize(key: string, value: number) {
  try {
    localStorage.setItem(key, String(Math.round(value)))
  } catch {
    /* ignore */
  }
}

function syncStacked() {
  stacked.value = window.matchMedia(STACK_MQ).matches
}

function clampWidth(w: number) {
  const parentW = panelRef.value?.parentElement?.clientWidth ?? window.innerWidth
  const maxByParent = Math.max(MIN_WIDTH, Math.floor(parentW * 0.72))
  return Math.min(MAX_WIDTH, maxByParent, Math.max(MIN_WIDTH, Math.round(w)))
}

function clampHeight(h: number) {
  const parentH = panelRef.value?.parentElement?.clientHeight ?? window.innerHeight
  const maxByParent = Math.max(MIN_HEIGHT, Math.floor(parentH * 0.75))
  return Math.min(MAX_HEIGHT, maxByParent, Math.max(MIN_HEIGHT, Math.round(h)))
}

function startResize(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  const startX = e.clientX
  const startY = e.clientY
  const startW = panelWidth.value
  const startH = panelHeight.value
  const isStack = stacked.value
  resizing.value = true
  document.body.classList.add(isStack ? 'sp-resizing-row' : 'sp-resizing-col')
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)

  function onMove(ev: PointerEvent) {
    if (isStack) {
      panelHeight.value = clampHeight(startH + (startY - ev.clientY))
    } else {
      panelWidth.value = clampWidth(startW + (startX - ev.clientX))
    }
  }

  function onUp() {
    resizing.value = false
    document.body.classList.remove('sp-resizing-col', 'sp-resizing-row')
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    if (isStack) saveSize(HEIGHT_KEY, panelHeight.value)
    else saveSize(WIDTH_KEY, panelWidth.value)
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

const modelLabel = computed(
  () => models.value.find((m) => m.id === modelId.value)?.label ?? modelId.value,
)

const canSend = computed(() => !!draft.value.trim() && !busy.value)

const scriptPreview = computed(() => {
  const text = props.scriptPlain.trim().replace(/\s+/g, ' ')
  if (!text) return t('scriptPolish.emptyScript')
  return text.length > 72 ? `${text.slice(0, 72)}…` : text
})

const examples = computed(() => [
  t('scriptPolish.example1'),
  t('scriptPolish.example2'),
  t('scriptPolish.example3'),
])

onClickOutside(
  menuRef,
  () => {
    modelMenuOpen.value = false
  },
  { ignore: [toolbarRef] },
)

watch(
  () => [messages.value.length, busy.value, messages.value.at(-1)?.content],
  async () => {
    await nextTick()
    const el = listRef.value
    if (el) el.scrollTop = el.scrollHeight
  },
)

function closeModelMenu() {
  modelMenuOpen.value = false
}

function onWinResize() {
  closeModelMenu()
  syncStacked()
  if (!stacked.value) panelWidth.value = clampWidth(panelWidth.value)
  else panelHeight.value = clampHeight(panelHeight.value)
}

onMounted(() => {
  syncStacked()
  panelWidth.value = clampWidth(panelWidth.value)
  panelHeight.value = clampHeight(panelHeight.value)
  window.addEventListener('resize', onWinResize)
  window.addEventListener('scroll', closeModelMenu, true)
  nextTick(() => textareaRef.value?.focus())
})

onUnmounted(() => {
  window.removeEventListener('resize', onWinResize)
  window.removeEventListener('scroll', closeModelMenu, true)
  document.body.classList.remove('sp-resizing-col', 'sp-resizing-row')
})

function placeMenu(anchor: HTMLElement) {
  const r = anchor.getBoundingClientRect()
  menuPos.value = {
    position: 'fixed',
    top: 'auto',
    bottom: `${Math.max(8, window.innerHeight - r.top + 8)}px`,
    left: `${Math.min(r.left, window.innerWidth - 280)}px`,
    zIndex: 3200,
    maxHeight: `${Math.max(160, r.top - 24)}px`,
    overflowY: 'auto',
  }
}

function toggleModelMenu(e: MouseEvent) {
  const btn = e.currentTarget as HTMLElement
  if (modelMenuOpen.value) {
    modelMenuOpen.value = false
    return
  }
  placeMenu(btn)
  modelMenuOpen.value = true
}

function selectModel(id: string) {
  modelId.value = id
  modelMenuOpen.value = false
}

function useExample(text: string) {
  draft.value = text
  nextTick(() => textareaRef.value?.focus())
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString(locale.value, {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void sendMessage()
  }
}

async function sendMessage() {
  const text = draft.value.trim()
  if (!text || busy.value) return

  const userMsg: ScriptPolishMessage = {
    id: `u_${Date.now()}`,
    role: 'user',
    content: text,
    createdAt: Date.now(),
    status: 'done',
  }
  messages.value.push(userMsg)
  draft.value = ''
  busy.value = true

  try {
    const reply = await scriptPolishService.mockReply({
      modelId: modelId.value,
      userText: text,
      scriptPlain: props.scriptPlain,
    })
    messages.value.push(reply)
  } catch {
    messages.value.push({
      id: `err_${Date.now()}`,
      role: 'assistant',
      content: t('scriptPolish.sendFailed'),
      createdAt: Date.now(),
      status: 'error',
    })
  } finally {
    busy.value = false
    nextTick(() => textareaRef.value?.focus())
  }
}

function applyProposal(msg: ScriptPolishMessage) {
  if (!msg.proposal?.trim()) return
  emit('apply', msg.proposal)
  appliedMsgId.value = msg.id
  window.setTimeout(() => {
    if (appliedMsgId.value === msg.id) appliedMsgId.value = null
  }, 2000)
}
</script>

<template>
  <aside
    ref="panelRef"
    class="sp-panel"
    :class="{ resizing, stacked }"
    :style="panelStyle"
    :aria-label="t('scriptPolish.title')"
  >
    <div
      class="sp-resize-handle"
      role="separator"
      :aria-orientation="stacked ? 'horizontal' : 'vertical'"
      :aria-label="t('scriptPolish.resize')"
      :title="t('scriptPolish.resize')"
      @pointerdown="startResize"
    />
    <header class="sp-head">
      <div class="sp-head-titles">
        <strong>{{ t('scriptPolish.title') }}</strong>
        <span>{{ episodeLabel }}</span>
      </div>
      <button
        type="button"
        class="sp-icon-btn"
        :title="t('common.close')"
        @click="emit('close')"
      >
        <NavIcon name="close" />
      </button>
    </header>

    <div class="sp-cite">
      <div class="sp-cite-ico" aria-hidden="true">
        <NavIcon name="script" />
      </div>
      <div class="sp-cite-body">
        <strong>{{ t('scriptPolish.citedScript') }}</strong>
        <span class="sp-cite-name">{{ scriptName }}</span>
        <p>{{ scriptPreview }}</p>
      </div>
    </div>

    <div ref="listRef" class="sp-thread">
      <div class="sp-welcome">
        <div class="sp-welcome-ico" aria-hidden="true">
          <NavIcon name="wand" />
        </div>
        <h3>{{ t('scriptPolish.welcomeTitle') }}</h3>
        <p>{{ t('scriptPolish.welcomeDesc') }}</p>
        <ul class="sp-tips">
          <li>{{ t('scriptPolish.tip1') }}</li>
          <li>{{ t('scriptPolish.tip2') }}</li>
          <li>{{ t('scriptPolish.tip3') }}</li>
        </ul>
        <div class="sp-examples">
          <span class="sp-examples-label">{{ t('scriptPolish.tryExamples') }}</span>
          <button
            v-for="(ex, i) in examples"
            :key="i"
            type="button"
            class="sp-example-chip"
            @click="useExample(ex)"
          >
            {{ ex }}
          </button>
        </div>
      </div>

      <article
        v-for="msg in messages"
        :key="msg.id"
        class="sp-msg"
        :class="[`role-${msg.role}`, { error: msg.status === 'error' }]"
      >
        <div class="sp-msg-avatar" aria-hidden="true">
          <NavIcon :name="msg.role === 'user' ? 'user' : 'sparkle'" />
        </div>
        <div class="sp-msg-body">
          <header class="sp-msg-head">
            <strong>
              {{ msg.role === 'user' ? t('scriptPolish.you') : modelLabel }}
            </strong>
            <time>{{ formatTime(msg.createdAt) }}</time>
          </header>
          <div class="sp-msg-text">{{ msg.content }}</div>
          <div v-if="msg.proposal" class="sp-proposal">
            <pre class="sp-proposal-text">{{ msg.proposal }}</pre>
            <button
              type="button"
              class="sp-apply-btn"
              :class="{ done: appliedMsgId === msg.id }"
              @click="applyProposal(msg)"
            >
              <NavIcon :name="appliedMsgId === msg.id ? 'check' : 'script'" />
              {{
                appliedMsgId === msg.id
                  ? t('scriptPolish.applied')
                  : t('scriptPolish.applyToScript')
              }}
            </button>
          </div>
        </div>
      </article>

      <div v-if="busy" class="sp-msg role-assistant thinking">
        <div class="sp-msg-avatar" aria-hidden="true">
          <NavIcon name="sparkle" />
        </div>
        <div class="sp-msg-body">
          <div class="sp-typing" aria-label="…">
            <i /><i /><i />
          </div>
        </div>
      </div>
    </div>

    <div class="sp-composer-dock">
      <div class="sp-composer">
        <textarea
          ref="textareaRef"
          v-model="draft"
          class="sp-composer-textarea"
          rows="2"
          :placeholder="t('scriptPolish.placeholder')"
          :disabled="busy"
          @keydown="onKeydown"
        />
        <div ref="toolbarRef" class="sp-composer-toolbar">
          <button
            type="button"
            class="sp-param-btn"
            :class="{ open: modelMenuOpen }"
            :disabled="busy"
            @click="toggleModelMenu"
          >
            <span>{{ modelLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <button
            type="button"
            class="sp-send"
            :class="{ ready: canSend }"
            :disabled="!canSend"
            :title="t('scriptPolish.send')"
            @click="sendMessage"
          >
            <NavIcon name="sendUp" />
          </button>
        </div>
      </div>
      <p class="sp-composer-hint">{{ t('scriptPolish.composerHint') }}</p>
    </div>

    <Teleport to="body">
      <div
        v-if="modelMenuOpen"
        ref="menuRef"
        class="sp-param-menu"
        :style="menuPos"
      >
        <button
          v-for="m in models"
          :key="m.id"
          type="button"
          class="sp-param-item"
          :class="{ active: m.id === modelId }"
          @click="selectModel(m.id)"
        >
          <div class="sp-param-item-main">
            <strong>{{ m.label }}</strong>
            <span
              v-if="m.badge"
              class="sp-model-badge"
              :class="m.badgeTone"
            >
              {{ m.badge }}
            </span>
          </div>
          <small v-if="m.desc">{{ m.desc }}</small>
        </button>
      </div>
    </Teleport>
  </aside>
</template>

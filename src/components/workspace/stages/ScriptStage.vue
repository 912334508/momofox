<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { scriptService } from '@/api'
import { useEpisodeScripts } from '@/composables/useEpisodeScripts'
import type { ProjectTreeNode, ScriptSourceKind } from '@/types'
import { isSupportedScriptFile, readDocumentText, scriptAcceptAttr } from '@/utils/readDocument'
import NavIcon from '@/components/shared/NavIcon.vue'
import ScriptTiptapEditor from '@/components/workspace/stages/ScriptTiptapEditor.vue'
import ScriptPolishSidebar from '@/components/workspace/stages/ScriptPolishSidebar.vue'

/** 剧本阶段 — TipTap 文档编辑 + BubbleMenu 选区工具条 + AI 润色侧栏 */
const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
}>()

const emit = defineEmits<{
  imported: []
  nextStep: []
}>()

const { t } = useI18n()
const { getScript, setScript, clearScript } = useEpisodeScripts()

const sourceKind = ref<ScriptSourceKind>('novel')
const pendingFile = ref<File | null>(null)
const draftText = ref('')
const busy = ref(false)
const statusText = ref('')
const errorMsg = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const polishOpen = ref(false)

const script = computed(() => getScript(props.episode.id))
const canConfirm = computed(() => !!draftText.value.trim() && !busy.value)

/** 已导入全文（TipTap HTML） */
const bodyText = ref('')

const placeholder = computed(() =>
  sourceKind.value === 'novel'
    ? '粘贴小说/原文，或点 + 上传 .txt / .docx…'
    : '粘贴剧本内容，或点 + 上传 .txt / .docx…',
)

watch(
  () => props.episode.id,
  () => {
    resetPending(true)
    polishOpen.value = false
    syncBodyFromScript()
  },
)

watch(
  script,
  (doc) => {
    if (doc) syncBodyFromScript()
    else bodyText.value = ''
  },
  { immediate: true },
)

function plainFromHtml(html: string) {
  if (!html) return ''
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, '')
  }
  const d = document.createElement('div')
  d.innerHTML = html
  return (d.innerText || '').replace(/\r\n/g, '\n')
}

function syncBodyFromScript() {
  const doc = getScript(props.episode.id)
  if (!doc) {
    bodyText.value = ''
    return
  }
  bodyText.value = doc.bodyText || scriptService.formatBody(doc.scenes)
}

function persistBody() {
  const doc = getScript(props.episode.id)
  if (!doc) return
  const plain = plainFromHtml(bodyText.value)
  setScript(scriptService.applyBody(doc, plain, bodyText.value))
}

function onToolbarStatus(msg: string) {
  statusText.value = msg
  window.setTimeout(() => {
    if (statusText.value === msg) statusText.value = ''
  }, 1800)
}

function resetPending(keepKind = false) {
  if (!keepKind) sourceKind.value = 'novel'
  pendingFile.value = null
  draftText.value = ''
  busy.value = false
  statusText.value = ''
  errorMsg.value = ''
  if (fileInputRef.value) fileInputRef.value.value = ''
}

function selectKind(kind: ScriptSourceKind) {
  sourceKind.value = kind
  errorMsg.value = ''
}

function openFilePicker() {
  if (busy.value) return
  fileInputRef.value?.click()
}

function clearFileBindOnEdit() {
  pendingFile.value = null
}

async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  errorMsg.value = ''
  if (!isSupportedScriptFile(file)) {
    errorMsg.value = '仅支持 .txt / .docx'
    input.value = ''
    return
  }

  try {
    busy.value = true
    statusText.value = '正在读取文件…'
    const text = await readDocumentText(file)
    if (!text.trim()) throw new Error('文件内容为空')
    pendingFile.value = file
    draftText.value = text
    statusText.value = ''
    await nextTick()
    textareaRef.value?.focus()
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '读取失败'
    pendingFile.value = null
  } finally {
    busy.value = false
    input.value = ''
  }
}

async function confirmImport() {
  const text = draftText.value.trim()
  if (!text || busy.value) return

  errorMsg.value = ''
  busy.value = true
  statusText.value =
    sourceKind.value === 'novel' ? 'AI 正在解析小说/原文为剧本…' : '正在导入剧本…'

  try {
    const doc = await scriptService.importDocument({
      episodeId: props.episode.id,
      fileName: pendingFile.value?.name ?? '手动输入.txt',
      rawText: text,
      sourceKind: sourceKind.value,
    })
    setScript(doc)
    resetPending(true)
    emit('imported')
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '导入失败'
  } finally {
    busy.value = false
    statusText.value = ''
  }
}

function reimport() {
  clearScript(props.episode.id)
  bodyText.value = ''
  polishOpen.value = false
  resetPending(true)
}

function goNext() {
  const plain = plainFromHtml(bodyText.value)
  if (!plain.trim()) return
  persistBody()
  emit('nextStep')
}

const sourceLabel = computed(() =>
  script.value?.sourceKind === 'novel' ? '小说/原文 · AI 解析' : '剧本文件',
)

const editorEmpty = computed(() => !plainFromHtml(bodyText.value).trim())

const scriptPlain = computed(() => plainFromHtml(bodyText.value))

function plainToEditorHtml(plain: string) {
  const text = plain.replace(/\r\n/g, '\n').trim()
  if (!text) return '<p></p>'
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block
        .split('\n')
        .map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
        .join('<br>')
      return `<p>${lines || '<br>'}</p>`
    })
    .join('')
}

function openPolish() {
  polishOpen.value = true
}

function closePolish() {
  polishOpen.value = false
}

function onApplyPolish(text: string) {
  bodyText.value = plainToEditorHtml(text)
  persistBody()
  statusText.value = t('scriptPolish.appliedToast')
  window.setTimeout(() => {
    if (statusText.value === t('scriptPolish.appliedToast')) statusText.value = ''
  }, 2000)
}
</script>

<template>
  <div
    class="ws-stage script-stage"
    :class="{ 'is-empty': !script, 'polish-open': polishOpen && !!script }"
  >
    <template v-if="script">
      <div class="script-stage-main">
        <div class="script-view-bar">
          <div class="script-view-meta">
            <span>{{ script.fileName }}</span>
            <span>·</span>
            <span>{{ sourceLabel }}</span>
            <span class="script-edit-hint">选中文字可调出操作条</span>
          </div>
          <button type="button" class="asset-btn" @click="reimport">重新导入</button>
        </div>

        <p v-if="statusText" class="script-inline-status">{{ statusText }}</p>

        <ScriptTiptapEditor
          v-model="bodyText"
          placeholder="剧本全文"
          @blur="persistBody"
          @status="onToolbarStatus"
        />

        <button
          v-if="!polishOpen"
          type="button"
          class="script-polish-fab"
          :title="t('scriptPolish.fabTitle')"
          @click="openPolish"
        >
          <NavIcon name="wand" />
          <span>{{ t('scriptPolish.fabLabel') }}</span>
        </button>
      </div>

      <ScriptPolishSidebar
        v-if="polishOpen"
        :script-name="script.fileName"
        :script-plain="scriptPlain"
        :episode-label="episode.name"
        @close="closePolish"
        @apply="onApplyPolish"
      />

      <Teleport to="#ws-flow-actions">
        <button
          type="button"
          class="asset-btn primary script-next-btn"
          :disabled="editorEmpty"
          @click="goNext"
        >
          确认，进入下一步
        </button>
      </Teleport>
    </template>

    <div v-else class="script-composer-wrap">
      <p v-if="errorMsg" class="script-error">{{ errorMsg }}</p>
      <p v-if="statusText" class="script-status">{{ statusText }}</p>
      <p v-if="pendingFile" class="script-file-tag">已附加：{{ pendingFile.name }}</p>

      <div class="script-composer">
        <input
          ref="fileInputRef"
          type="file"
          class="script-file-input"
          :accept="scriptAcceptAttr()"
          @change="onFileChange"
        />

        <textarea
          ref="textareaRef"
          v-model="draftText"
          class="script-composer-textarea"
          rows="3"
          :placeholder="placeholder"
          :disabled="busy"
          @input="clearFileBindOnEdit"
        />

        <div class="script-composer-toolbar">
          <div class="script-composer-left">
            <button
              type="button"
              class="script-composer-plus"
              title="上传文件"
              :disabled="busy"
              @click="openFilePicker"
            >
              <NavIcon name="plus" />
            </button>
            <span class="script-composer-divider" />
            <button
              type="button"
              class="script-composer-chip"
              :class="{ active: sourceKind === 'novel' }"
              :disabled="busy"
              @click="selectKind('novel')"
            >
              <NavIcon name="book" />
              小说/原文
            </button>
            <button
              type="button"
              class="script-composer-chip"
              :class="{ active: sourceKind === 'screenplay' }"
              :disabled="busy"
              @click="selectKind('screenplay')"
            >
              <NavIcon name="fileText" />
              剧本
            </button>
          </div>

          <button
            type="button"
            class="script-composer-confirm"
            :disabled="!canConfirm"
            @click="confirmImport"
          >
            确认
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

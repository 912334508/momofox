<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { scriptService } from '@/api'
import { useEpisodeScripts } from '@/composables/useEpisodeScripts'
import type { ProjectTreeNode, ScriptSourceKind } from '@/types'
import { isSupportedScriptFile, readDocumentText, scriptAcceptAttr } from '@/utils/readDocument'
import {
  ensureEpisodeAssetsDecomposed,
  episodeCanvasRoute,
  readEpisodeScriptBody,
  writeEpisodeScriptBody,
  ensureEpisodeCanvas,
} from '@/canvas/projectCanvasAdapter'
import NavIcon from '@/components/shared/NavIcon.vue'
import ScriptTiptapEditor from '@/components/workspace/stages/ScriptTiptapEditor.vue'
import ScriptPolishSidebar from '@/components/workspace/stages/ScriptPolishSidebar.vue'

/** 剧本阶段 — TipTap 就地编辑；正文以剧集画布 script 节点为准；可跳转画布编辑 */
const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
  projectId: string
}>()

const emit = defineEmits<{
  imported: []
  nextStep: []
}>()

const { t } = useI18n()
const router = useRouter()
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
const canvasReady = ref(false)
const goingCanvas = ref(false)

const script = computed(() => getScript(props.episode.id))
const canConfirm = computed(() => !!draftText.value.trim() && !busy.value)
const canvasKey = computed(() => ({
  projectId: props.projectId,
  episodeId: props.episode.id,
}))

/** 已导入全文（TipTap HTML）— SoT 为画布 script.bodyText */
const bodyText = ref('')

const placeholder = computed(() =>
  sourceKind.value === 'novel'
    ? t('workspaceScript.placeholderNovel')
    : t('workspaceScript.placeholderScreenplay'),
)

watch(
  () => [props.episode.id, props.projectId] as const,
  () => {
    resetPending(true)
    polishOpen.value = false
    void hydrateFromCanvas()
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

async function hydrateFromCanvas() {
  canvasReady.value = false
  try {
    const body = await readEpisodeScriptBody(canvasKey.value)
    bodyText.value = body
    // 内存元数据：若有正文但无 EpisodeScript，补一条便于 UI 进入编辑态
    if (body.trim() && !getScript(props.episode.id)) {
      setScript({
        episodeId: props.episode.id,
        title: props.episode.name,
        sourceKind: 'screenplay',
        fileName: t('workspaceScript.canvasSyncedFile'),
        bodyText: body,
        rawText: plainFromHtml(body),
        scenes: [],
        importedAt: new Date().toISOString(),
      })
    } else if (body.trim() && getScript(props.episode.id)) {
      const doc = getScript(props.episode.id)!
      setScript({ ...doc, bodyText: body })
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('workspaceScript.canvasLoadFailed')
  } finally {
    canvasReady.value = true
  }
}

async function persistBody() {
  const plain = plainFromHtml(bodyText.value)
  await writeEpisodeScriptBody(canvasKey.value, bodyText.value, {
    title: props.projectName,
  })
  const doc = getScript(props.episode.id)
  if (doc) {
    setScript(scriptService.applyBody(doc, plain, bodyText.value))
  }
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
    errorMsg.value = t('workspaceScript.fileTypeError')
    input.value = ''
    return
  }

  try {
    busy.value = true
    statusText.value = t('workspaceScript.readingFile')
    const text = await readDocumentText(file)
    if (!text.trim()) throw new Error(t('workspaceScript.fileEmpty'))
    pendingFile.value = file
    draftText.value = text
    statusText.value = ''
    await nextTick()
    textareaRef.value?.focus()
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('workspaceScript.readFailed')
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
    sourceKind.value === 'novel'
      ? t('workspaceScript.parsingNovel')
      : t('workspaceScript.importingScreenplay')

  try {
    const doc = await scriptService.importDocument({
      episodeId: props.episode.id,
      fileName: pendingFile.value?.name ?? t('workspaceScript.manualFile'),
      rawText: text,
      sourceKind: sourceKind.value,
    })
    setScript(doc)
    bodyText.value = doc.bodyText || scriptService.formatBody(doc.scenes)
    await writeEpisodeScriptBody(canvasKey.value, bodyText.value, {
      title: props.projectName,
    })
    resetPending(true)
    emit('imported')
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('workspaceScript.importFailed')
  } finally {
    busy.value = false
    statusText.value = ''
  }
}

async function reimport() {
  clearScript(props.episode.id)
  bodyText.value = ''
  polishOpen.value = false
  await writeEpisodeScriptBody(canvasKey.value, '', { title: props.projectName })
  resetPending(true)
}

async function goNext() {
  const plain = plainFromHtml(bodyText.value)
  if (!plain.trim()) return
  busy.value = true
  statusText.value = t('workspaceScript.decomposingAssets')
  try {
    await persistBody()
    await ensureEpisodeAssetsDecomposed(canvasKey.value, { title: props.projectName })
    emit('nextStep')
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('workspaceScript.decomposeFailed')
  } finally {
    busy.value = false
    statusText.value = ''
  }
}

async function goEditOnCanvas() {
  if (goingCanvas.value) return
  goingCanvas.value = true
  try {
    await persistBody()
    const { scriptNode } = await ensureEpisodeCanvas(canvasKey.value, {
      title: props.projectName,
    })
    await router.push(
      episodeCanvasRoute(canvasKey.value, {
        nodeId: scriptNode.id,
        from: 'script',
      }),
    )
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : t('workspaceScript.canvasOpenFailed')
  } finally {
    goingCanvas.value = false
  }
}

const sourceLabel = computed(() =>
  script.value?.sourceKind === 'novel'
    ? t('workspaceScript.sourceNovel')
    : t('workspaceScript.sourceScreenplay'),
)

const editorEmpty = computed(() => !plainFromHtml(bodyText.value).trim())

const scriptPlain = computed(() => plainFromHtml(bodyText.value))

/** 有画布正文或已导入元数据即进入编辑态 */
const hasScript = computed(
  () => !!script.value || (!!bodyText.value && plainFromHtml(bodyText.value).trim().length > 0),
)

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

async function onApplyPolish(text: string) {
  bodyText.value = plainToEditorHtml(text)
  await persistBody()
  statusText.value = t('scriptPolish.appliedToast')
  window.setTimeout(() => {
    if (statusText.value === t('scriptPolish.appliedToast')) statusText.value = ''
  }, 2000)
}
</script>

<template>
  <div
    class="ws-stage script-stage"
    :class="{ 'is-empty': !hasScript, 'polish-open': polishOpen && hasScript }"
  >
    <template v-if="hasScript && canvasReady">
      <div class="script-stage-main">
        <div class="script-view-bar">
          <div class="script-view-meta">
            <span>{{ script?.fileName || t('workspaceScript.canvasSyncedFile') }}</span>
            <span>·</span>
            <span>{{ sourceLabel }}</span>
            <span class="script-edit-hint">{{ t('workspaceScript.editHint') }}</span>
          </div>
          <div class="script-view-actions">
            <button
              type="button"
              class="asset-btn"
              :disabled="goingCanvas || busy"
              @click="goEditOnCanvas"
            >
              {{ t('workspaceScript.editOnCanvas') }}
            </button>
            <button type="button" class="asset-btn" @click="reimport">
              {{ t('workspaceScript.reimport') }}
            </button>
          </div>
        </div>

        <p v-if="statusText" class="script-inline-status">{{ statusText }}</p>
        <p v-if="errorMsg" class="script-error">{{ errorMsg }}</p>

        <ScriptTiptapEditor
          v-model="bodyText"
          :placeholder="t('workspaceScript.editorPlaceholder')"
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
        :script-name="script?.fileName || t('workspaceScript.canvasSyncedFile')"
        :script-plain="scriptPlain"
        :episode-label="episode.name"
        @close="closePolish"
        @apply="onApplyPolish"
      />

      <Teleport to="#ws-flow-actions">
        <button
          type="button"
          class="asset-btn primary script-next-btn"
          :disabled="editorEmpty || busy"
          @click="goNext"
        >
          {{ t('workspaceScript.confirmNext') }}
        </button>
      </Teleport>
    </template>

    <div v-else-if="canvasReady" class="script-composer-wrap">
      <p v-if="errorMsg" class="script-error">{{ errorMsg }}</p>
      <p v-if="statusText" class="script-status">{{ statusText }}</p>
      <p v-if="pendingFile" class="script-file-tag">
        {{ t('workspaceScript.attachedFile', { name: pendingFile.name }) }}
      </p>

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
              :title="t('workspaceScript.uploadFile')"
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
              {{ t('workspaceScript.kindNovel') }}
            </button>
            <button
              type="button"
              class="script-composer-chip"
              :class="{ active: sourceKind === 'screenplay' }"
              :disabled="busy"
              @click="selectKind('screenplay')"
            >
              <NavIcon name="fileText" />
              {{ t('workspaceScript.kindScreenplay') }}
            </button>
          </div>

          <button
            type="button"
            class="script-composer-confirm"
            :disabled="!canConfirm"
            @click="confirmImport"
          >
            {{ t('common.confirm') }}
          </button>
        </div>
      </div>
    </div>

    <div v-else class="script-composer-wrap">
      <p class="script-status">{{ t('common.loading') }}</p>
    </div>
  </div>
</template>

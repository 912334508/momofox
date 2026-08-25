<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { projectsService, scriptAnalysisService, scriptService } from '@/api'
import {
  isEpisodeScriptCleared,
  markEpisodeScriptCleared,
} from '@/api/services/scriptService'
import seedScripts from '@/data/mock/seed-scripts.json'
import { useEpisodeScripts } from '@/composables/useEpisodeScripts'
import type { NovelAnalysisResult, ProjectTreeNode, ScriptSourceKind } from '@/types'
import { isSupportedScriptFile, scriptAcceptAttr } from '@/utils/readDocument'
import {
  ensureEpisodeAssetsDecomposed,
  episodeCanvasRoute,
  readEpisodeScriptBody,
  writeEpisodeScriptBody,
  ensureEpisodeCanvas,
  syncAnalysisEpisodesToCanvas,
  seedEpisodeScriptFromAnalysis,
} from '@/canvas/projectCanvasAdapter'
import NavIcon from '@/components/shared/NavIcon.vue'
import ScriptTiptapEditor from '@/components/workspace/stages/ScriptTiptapEditor.vue'
import ScriptPolishSidebar from '@/components/workspace/stages/ScriptPolishSidebar.vue'
import ScriptAnalysisView from '@/components/workspace/stages/ScriptAnalysisView.vue'
import { readNavOrigin } from '@/utils/navOrigin'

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
const route = useRoute()
const router = useRouter()
const { getScript, setScript, clearScript } = useEpisodeScripts()

const EPISODE_PRESETS = [5, 10, 30, 60, 80, 100] as const

const sourceKind = ref<ScriptSourceKind>('screenplay')
const episodeCount = ref(10)
const episodeMenuOpen = ref(false)
const episodeCustomMode = ref(false)
const episodeCustomDraft = ref('')
const episodePickerRef = ref<HTMLElement | null>(null)
const pendingFile = ref<File | null>(null)
const draftText = ref('')
const busy = ref(false)
const statusText = ref('')
const errorMsg = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const polishOpen = ref(false)
const canvasReady = ref(false)
const analysisReady = ref(false)
const goingCanvas = ref(false)
const analysis = ref<NovelAnalysisResult | null>(null)

const ready = computed(() => canvasReady.value && analysisReady.value)

onClickOutside(episodePickerRef, () => {
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
})

const script = computed(() => getScript(props.episode.id))
const canConfirm = computed(
  () => (!!draftText.value.trim() || !!pendingFile.value) && !busy.value,
)
const canvasKey = computed(() => ({
  projectId: props.projectId,
  episodeId: props.episode.id,
}))

/** 已导入全文（TipTap HTML）— SoT 为画布 script.bodyText */
const bodyText = ref('')

const pendingFileFormat = computed(() => {
  const name = pendingFile.value?.name ?? ''
  const m = name.match(/\.([^.]+)$/)
  return m ? m[1].toUpperCase() : ''
})

const placeholder = computed(() =>
  sourceKind.value === 'novel'
    ? t('workspaceScript.placeholderNovel')
    : t('workspaceScript.placeholderScreenplay'),
)

const episodeCountLabel = computed(() =>
  t('workspaceScript.episodeCountLabel', { n: episodeCount.value }),
)

watch(
  () => [props.episode.id, props.projectId] as const,
  () => {
    resetPending(true)
    polishOpen.value = false
    void hydrateAll()
  },
  { immediate: true },
)

async function hydrateAll() {
  canvasReady.value = false
  analysisReady.value = false
  await Promise.all([hydrateFromCanvas(), hydrateAnalysis()])
}

async function hydrateAnalysis() {
  try {
    analysis.value = await scriptAnalysisService.getAnalysis(props.projectId)
  } catch {
    analysis.value = null
  } finally {
    analysisReady.value = true
  }
}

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
    let body = await readEpisodeScriptBody(canvasKey.value)
    if (!body.trim()) {
      await seedEpisodeScriptFromAnalysis(canvasKey.value, { title: props.projectName })
      body = await readEpisodeScriptBody(canvasKey.value)
    }
    if (
      !body.trim() &&
      !isEpisodeScriptCleared(props.projectId, props.episode.id)
    ) {
      const seeded =
        (seedScripts as Record<string, Record<string, string>>)[props.projectId]?.[
          props.episode.id
        ] ?? ''
      if (seeded.trim()) {
        body = seeded
        await writeEpisodeScriptBody(canvasKey.value, body, { title: props.projectName })
      }
    }
    bodyText.value = body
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
  if (!keepKind) sourceKind.value = 'screenplay'
  pendingFile.value = null
  draftText.value = ''
  busy.value = false
  statusText.value = ''
  errorMsg.value = ''
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
  if (fileInputRef.value) fileInputRef.value.value = ''
}

function selectKind(kind: ScriptSourceKind) {
  sourceKind.value = kind
  errorMsg.value = ''
  if (kind !== 'novel') {
    episodeMenuOpen.value = false
    episodeCustomMode.value = false
  }
}

function toggleEpisodeMenu() {
  if (busy.value) return
  episodeMenuOpen.value = !episodeMenuOpen.value
  if (!episodeMenuOpen.value) episodeCustomMode.value = false
}

function pickEpisodeCount(n: number) {
  episodeCount.value = Math.max(1, Math.min(n, 200))
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
  episodeCustomDraft.value = ''
}

function startCustomEpisode() {
  episodeCustomMode.value = true
  episodeCustomDraft.value = String(episodeCount.value)
  void nextTick(() => {
    const el = episodePickerRef.value?.querySelector<HTMLInputElement>('.script-ep-custom-input')
    el?.focus()
    el?.select()
  })
}

function confirmCustomEpisode() {
  const n = Number.parseInt(episodeCustomDraft.value, 10)
  if (!Number.isFinite(n) || n < 1) return
  pickEpisodeCount(n)
}

async function ensureEpisodeSlots(total: number, contentSource: 'novel' | 'screenplay' = 'novel') {
  const count = Math.max(1, Math.min(total, 200))
  const ws = await projectsService.getWorkspace(props.projectId)
  const existing = ws.nodes.filter((n) => n.type === 'episode').length
  for (let i = existing; i < count; i++) {
    await projectsService.addEpisode(props.projectId, t('workspaceScript.episodeName', { n: i + 1 }))
  }
  await projectsService.updateProject(props.projectId, {
    episodeCount: count,
    contentSource,
  })
}

function openFilePicker() {
  if (busy.value) return
  fileInputRef.value?.click()
}

function clearFileBindOnEdit() {
  pendingFile.value = null
}

function clearPendingFile() {
  pendingFile.value = null
  if (fileInputRef.value) fileInputRef.value.value = ''
  errorMsg.value = ''
  void nextTick(() => textareaRef.value?.focus())
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  errorMsg.value = ''
  if (!isSupportedScriptFile(file)) {
    errorMsg.value = t('workspaceScript.fileTypeError')
    input.value = ''
    return
  }

  // 仅绑定文件元信息，正文由后台提取，前端不读内容
  pendingFile.value = file
  draftText.value = ''
  statusText.value = ''
  input.value = ''
}

async function confirmImport() {
  const file = pendingFile.value
  const text = draftText.value.trim()
  if ((!text && !file) || busy.value) return

  errorMsg.value = ''
  busy.value = true
  statusText.value =
    sourceKind.value === 'novel'
      ? t('workspaceScript.parsingNovel')
      : t('workspaceScript.importingScreenplay')

  try {
    const fileName = file?.name ?? t('workspaceScript.manualFile')
    if (sourceKind.value === 'novel') {
      await ensureEpisodeSlots(episodeCount.value, 'novel')
      analysis.value = await scriptAnalysisService.analyzeNovel({
        projectId: props.projectId,
        rawText: text,
        fileName,
        episodeCount: episodeCount.value,
        file: file ?? undefined,
      })
      await syncAnalysisEpisodesToCanvas(props.projectId, analysis.value, {
        title: props.projectName,
        overwrite: true,
      })
      await projectsService.commitDraft(props.projectId, { contentSource: 'novel' })
      resetPending(true)
      markEpisodeScriptCleared(props.projectId, props.episode.id, false)
      emit('imported')
      return
    }

    // 已有剧本：不做 AI 解析摘要，直接进入分集剧本大纲
    analysis.value = await scriptAnalysisService.analyzeScreenplay({
      projectId: props.projectId,
      rawText: text,
      fileName,
      file: file ?? undefined,
    })
    await ensureEpisodeSlots(analysis.value.episodes.length, 'screenplay')
    await syncAnalysisEpisodesToCanvas(props.projectId, analysis.value, {
      title: props.projectName,
      overwrite: true,
    })
    clearScript(props.episode.id)
    bodyText.value = analysis.value.episodes[0]?.body ?? ''
    await projectsService.commitDraft(props.projectId, { contentSource: 'screenplay' })
    resetPending(true)
    markEpisodeScriptCleared(props.projectId, props.episode.id, false)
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
  analysis.value = null
  markEpisodeScriptCleared(props.projectId, props.episode.id, true)
  await scriptAnalysisService.clearAnalysis(props.projectId)
  await writeEpisodeScriptBody(canvasKey.value, '', { title: props.projectName })
  resetPending(true)
}

async function goNext() {
  if (analysis.value) {
    emit('nextStep')
    return
  }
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
        origin: readNavOrigin(route.query),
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
    :class="{
      'is-empty': ready && !analysis && !hasScript,
      'is-analysis': !!analysis,
      'polish-open': polishOpen && hasScript && !analysis,
    }"
  >
    <div v-if="!ready" class="script-hydrate">
      <div class="ep-assets-spinner" />
      <p>{{ t('workspaceScript.hydrating') }}</p>
    </div>

    <ScriptAnalysisView
      v-else-if="analysis"
      :analysis="analysis"
      @change="analysis = $event"
      @next="goNext"
    />

    <template v-else-if="hasScript">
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

    <div v-else class="script-composer-wrap">
      <p v-if="errorMsg" class="script-error">{{ errorMsg }}</p>
      <p v-if="statusText" class="script-status">{{ statusText }}</p>

      <div class="script-composer">
        <input
          ref="fileInputRef"
          type="file"
          class="script-file-input"
          :accept="scriptAcceptAttr()"
          @change="onFileChange"
        />

        <div v-if="pendingFile" class="script-composer-file">
          <div class="script-composer-file-icon">
            <NavIcon name="fileText" />
            <button
              type="button"
              class="script-composer-file-clear"
              :title="t('workspaceScript.clearFile')"
              :aria-label="t('workspaceScript.clearFile')"
              :disabled="busy"
              @click="clearPendingFile"
            >
              <NavIcon name="close" />
            </button>
          </div>
          <div class="script-composer-file-meta">
            <span class="script-composer-file-name">{{ pendingFile.name }}</span>
            <span v-if="pendingFileFormat" class="script-composer-file-format">
              {{ pendingFileFormat }}
            </span>
          </div>
        </div>
        <textarea
          v-else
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
              :class="{ active: sourceKind === 'screenplay' }"
              :disabled="busy"
              @click="selectKind('screenplay')"
            >
              <NavIcon name="fileText" />
              {{ t('workspaceScript.kindScreenplay') }}
            </button>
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

            <div v-if="sourceKind === 'novel'" ref="episodePickerRef" class="script-ep-picker">
              <button
                type="button"
                class="script-composer-chip script-ep-trigger"
                :class="{ open: episodeMenuOpen }"
                :disabled="busy"
                @click="toggleEpisodeMenu"
              >
                {{ episodeCountLabel }}
                <NavIcon name="chevronDown" />
              </button>
              <div v-if="episodeMenuOpen" class="script-ep-menu">
                <button
                  v-for="n in EPISODE_PRESETS"
                  :key="n"
                  type="button"
                  class="script-ep-option"
                  :class="{ active: !episodeCustomMode && episodeCount === n }"
                  @click="pickEpisodeCount(n)"
                >
                  <span class="script-ep-dot" aria-hidden="true" />
                  <span>{{ t('workspaceScript.episodeCountLabel', { n }) }}</span>
                  <NavIcon v-if="!episodeCustomMode && episodeCount === n" name="check" />
                </button>
                <div class="script-ep-custom-row">
                  <button
                    v-if="!episodeCustomMode"
                    type="button"
                    class="script-ep-option script-ep-custom-btn"
                    @click="startCustomEpisode"
                  >
                    <span class="script-ep-dot" aria-hidden="true" />
                    <span class="script-ep-custom-tag">{{ t('workspaceScript.episodeCustom') }}</span>
                    <span>{{ t('workspaceScript.episodeUnit') }}</span>
                  </button>
                  <div v-else class="script-ep-custom-edit">
                    <input
                      v-model="episodeCustomDraft"
                      type="number"
                      class="script-ep-custom-input"
                      min="1"
                      max="200"
                      @keydown.enter.prevent="confirmCustomEpisode"
                    />
                    <span>{{ t('workspaceScript.episodeUnit') }}</span>
                    <button type="button" class="script-ep-custom-ok" @click="confirmCustomEpisode">
                      {{ t('common.confirm') }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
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
  </div>
</template>

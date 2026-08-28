<script setup lang="ts">
/**
 * 剧本节点 · 底部编辑栏
 * 对齐工作台：类型切换 / 集数 / 上传 → 确定 → 剧本大纲弹窗
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import NavIcon from '@/components/shared/NavIcon.vue'
import EditBarShell from '@/components/canvas/edit/EditBarShell.vue'
import ScriptOutlineModal from '@/components/canvas/edit/ScriptOutlineModal.vue'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import { registerScriptOutline } from '@/canvas/useScriptOutline'
import { scriptAnalysisService } from '@/api/services/scriptAnalysisService'
import { projectsService } from '@/api/services/projectsService'
import {
  seedEpisodeScriptFromAnalysis,
  syncAnalysisEpisodesToCanvas,
} from '@/canvas/projectCanvasAdapter'
import {
  isSupportedScriptFile,
  readDocumentText,
  scriptAcceptAttr,
} from '@/utils/readDocument'
import type { NovelAnalysisResult } from '@/types'
import type {
  CanvasFlowNode,
  CanvasNodeData,
  CanvasScriptSourceKind,
} from '@/types/canvas'

const EPISODE_PRESETS = [5, 10, 30, 60, 80, 100] as const

const props = defineProps<{
  node: CanvasFlowNode
}>()

const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
const { t } = useI18n()
const route = useRoute()

const fileInput = ref<HTMLInputElement | null>(null)
const episodePickerRef = ref<HTMLElement | null>(null)
const pendingFile = ref<File | null>(null)
const draftText = ref('')
const episodeMenuOpen = ref(false)
const episodeCustomMode = ref(false)
const episodeCustomDraft = ref('')
const busy = ref(false)
const errorMsg = ref('')
const outlineOpen = ref(false)
const analysis = ref<NovelAnalysisResult | null>(null)

onClickOutside(episodePickerRef, () => {
  episodeMenuOpen.value = false
  episodeCustomMode.value = false
})

/** 与短剧 Agent 共用 scriptAnalysisService；无项目时按节点隔离 */
const analysisProjectId = computed(() => {
  const q = route.query.projectId
  if (typeof q === 'string' && q.trim()) return q.trim()
  return `canvas-script:${props.node.id}`
})

const sourceKind = computed<CanvasScriptSourceKind>(
  () => props.node.data.scriptSourceKind ?? 'screenplay',
)

const episodeCount = computed(() => {
  const n = props.node.data.scriptEpisodeCount
  return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.min(n, 200) : 10
})

const confirmedFileName = computed(() => props.node.data.scriptSourceFileName?.trim() || '')
const displayFileName = computed(() => pendingFile.value?.name || confirmedFileName.value)
const fileFormat = computed(() => {
  const name = displayFileName.value
  const m = name.match(/\.([^.]+)$/)
  return m ? m[1].toUpperCase() : ''
})

const hasFile = computed(() => !!pendingFile.value || !!confirmedFileName.value)

const placeholder = computed(() =>
  sourceKind.value === 'novel'
    ? t('canvas.scriptConsole.placeholderNovel')
    : t('canvas.scriptConsole.placeholderScreenplay'),
)

const episodeCountLabel = computed(() =>
  t('canvas.scriptConsole.episodeCountLabel', { n: episodeCount.value }),
)

const canConfirm = computed(
  () =>
    (!!draftText.value.trim() || hasFile.value || !!analysis.value) && !busy.value,
)

const confirmLabel = computed(() =>
  analysis.value && !pendingFile.value && !draftText.value.trim()
    ? t('canvas.scriptConsole.viewOutline')
    : t('common.confirm'),
)

watch(
  () => props.node.id,
  (id, prev) => {
    pendingFile.value = null
    draftText.value = props.node.data.prompt || ''
    episodeMenuOpen.value = false
    episodeCustomMode.value = false
    errorMsg.value = ''
    outlineOpen.value = false
    analysis.value = null
    if (fileInput.value) fileInput.value.value = ''
    void hydrateAnalysis()

    if (prev && id !== prev) {
      unregisterOutline?.()
      unregisterOutline = registerScriptOutline(id, {
        open: openOutline,
        canOpen: () => !!analysis.value || !!props.node.data.bodyText?.trim(),
      })
    }
  },
  { immediate: true },
)

let unregisterOutline: (() => void) | null = null

onMounted(() => {
  unregisterOutline = registerScriptOutline(props.node.id, {
    open: openOutline,
    canOpen: () => !!analysis.value || !!props.node.data.bodyText?.trim(),
  })
})

onBeforeUnmount(() => {
  unregisterOutline?.()
  unregisterOutline = null
})

async function hydrateAnalysis() {
  try {
    analysis.value = await scriptAnalysisService.getAnalysis(analysisProjectId.value)
    const projectId =
      typeof route.query.projectId === 'string' ? route.query.projectId.trim() : ''
    const episodeId =
      typeof route.query.episodeId === 'string' ? route.query.episodeId.trim() : ''
    if (!analysis.value || !projectId || !episodeId || props.node.data.bodyText?.trim()) return

    await seedEpisodeScriptFromAnalysis({ projectId, episodeId })

    const ws = await projectsService.getWorkspace(projectId)
    const index = ws.nodes
      .filter((n) => n.type === 'episode')
      .findIndex((e) => e.id === episodeId)
    const body = (index >= 0 ? analysis.value.episodes[index]?.body?.trim() : '') || ''
    if (!body) return

    patch(
      {
        bodyText: body,
        scriptSourceKind: analysis.value.sourceKind === 'novel' ? 'novel' : 'screenplay',
        scriptSourceFileName: analysis.value.fileName || undefined,
        status: 'ready',
        errorMessage: undefined,
      },
      true,
    )
  } catch {
    analysis.value = null
  }
}

function patch(data: Partial<CanvasNodeData>, persist = false) {
  bridge?.onUpdateData(props.node.id, data, persist)
}

function selectKind(kind: CanvasScriptSourceKind) {
  if (busy.value) return
  errorMsg.value = ''
  patch({ scriptSourceKind: kind }, true)
  if (kind !== 'novel') {
    episodeMenuOpen.value = false
    episodeCustomMode.value = false
  }
}

function openFilePicker() {
  if (busy.value) return
  fileInput.value?.click()
}

function clearFile() {
  pendingFile.value = null
  errorMsg.value = ''
  if (fileInput.value) fileInput.value.value = ''
  if (confirmedFileName.value) {
    patch(
      {
        scriptSourceFileName: undefined,
        bodyText: '',
        status: 'idle',
      },
      true,
    )
  }
}

function onDraftInput(event: Event) {
  const value = (event.target as HTMLTextAreaElement).value
  draftText.value = value
  pendingFile.value = null
  patch({ prompt: value })
}

function persistDraft(event: Event) {
  patch({ prompt: (event.target as HTMLTextAreaElement).value }, true)
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  errorMsg.value = ''
  if (!isSupportedScriptFile(file)) {
    errorMsg.value = t('canvas.scriptConsole.fileTypeError')
    input.value = ''
    return
  }

  pendingFile.value = file
  draftText.value = ''
  patch({ prompt: '' }, true)
  input.value = ''
}

function toggleEpisodeMenu() {
  if (busy.value) return
  episodeMenuOpen.value = !episodeMenuOpen.value
  if (!episodeMenuOpen.value) episodeCustomMode.value = false
}

function pickEpisodeCount(n: number) {
  const next = Math.max(1, Math.min(n, 200))
  patch({ scriptEpisodeCount: next }, true)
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

async function openOutline() {
  if (!analysis.value) await hydrateAnalysis()
  if (!analysis.value && props.node.data.bodyText?.trim()) {
    const projectId = analysisProjectId.value
    if (projectId) {
      const rawText = props.node.data.bodyText
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .trim()
      const fileName =
        props.node.data.scriptSourceFileName?.trim() || t('canvas.scriptConsole.manualFile')
      const kind = props.node.data.scriptSourceKind ?? sourceKind.value
      try {
        analysis.value =
          kind === 'novel'
            ? await scriptAnalysisService.analyzeNovel({
                projectId,
                rawText,
                fileName,
                episodeCount: props.node.data.scriptEpisodeCount ?? episodeCount.value,
              })
            : await scriptAnalysisService.analyzeScreenplay({
                projectId,
                rawText,
                fileName,
              })
      } catch {
        analysis.value = null
      }
    }
  }
  if (!analysis.value) {
    errorMsg.value = t('canvas.scriptConsole.noOutlineYet')
    return
  }
  outlineOpen.value = true
}

function closeOutline() {
  outlineOpen.value = false
}

function onAnalysisChange(next: NovelAnalysisResult) {
  analysis.value = next
  const projectId =
    typeof route.query.projectId === 'string' ? route.query.projectId.trim() : ''
  if (projectId && next.projectId === projectId) {
    void syncAnalysisEpisodesToCanvas(projectId, next, { overwrite: false })
  }
}

async function onConfirm() {
  if (!canConfirm.value) return

  /** 已有大纲且无新输入：直接打开 */
  if (analysis.value && !pendingFile.value && !draftText.value.trim() && confirmedFileName.value) {
    openOutline()
    return
  }

  busy.value = true
  errorMsg.value = ''
  try {
    const file = pendingFile.value
    let rawText = draftText.value.trim()
    let fileName =
      file?.name ??
      confirmedFileName.value ??
      t('canvas.scriptConsole.manualFile')

    if (file) {
      rawText = await readDocumentText(file)
    } else if (!rawText && props.node.data.bodyText?.trim()) {
      rawText = props.node.data.bodyText.replace(/<[^>]+>/g, '').trim()
    }

    if (!rawText && !file) {
      errorMsg.value = t('canvas.scriptConsole.importFailed')
      return
    }

    const projectId = analysisProjectId.value
    const result =
      sourceKind.value === 'novel'
        ? await scriptAnalysisService.analyzeNovel({
            projectId,
            rawText,
            fileName,
            episodeCount: episodeCount.value,
            file: file ?? undefined,
          })
        : await scriptAnalysisService.analyzeScreenplay({
            projectId,
            rawText,
            fileName,
            file: file ?? undefined,
          })

    analysis.value = result
    pendingFile.value = null
    draftText.value = ''

    const routeProjectId =
      typeof route.query.projectId === 'string' ? route.query.projectId.trim() : ''
    if (routeProjectId && result.projectId === routeProjectId) {
      await syncAnalysisEpisodesToCanvas(routeProjectId, result, { overwrite: true })
    }

    const episodeId =
      typeof route.query.episodeId === 'string' ? route.query.episodeId.trim() : ''
    let episodeBody = rawText || result.originalText || ''
    if (routeProjectId && episodeId && result.episodes.length) {
      try {
        const ws = await projectsService.getWorkspace(routeProjectId)
        const index = ws.nodes
          .filter((n) => n.type === 'episode')
          .findIndex((e) => e.id === episodeId)
        if (index >= 0 && result.episodes[index]?.body?.trim()) {
          episodeBody = result.episodes[index]!.body
        }
      } catch {
        /* keep fallback body */
      }
    }

    patch(
      {
        prompt: '',
        bodyText: episodeBody,
        scriptSourceKind: sourceKind.value,
        scriptSourceFileName: fileName,
        scriptEpisodeCount: sourceKind.value === 'novel' ? episodeCount.value : undefined,
        status: 'ready',
        errorMessage: undefined,
      },
      true,
    )

    outlineOpen.value = true
  } catch (err) {
    errorMsg.value =
      err instanceof Error ? err.message : t('canvas.scriptConsole.importFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <EditBarShell
    :node-id="node.id"
    :kind="node.type"
    :enabled="!outlineOpen"
    frame-class="is-script-edit"
    :hide-when-masks="['.ff-text-fs-mask', '.ff-image-fs-mask', '.ff-script-outline-mask']"
  >
    <template #default="{ promptHeight }">
      <div v-if="hasFile" class="script-composer-file">
        <div class="script-composer-file-icon">
          <NavIcon name="fileText" />
          <button
            type="button"
            class="script-composer-file-clear"
            :title="t('canvas.scriptConsole.clearFile')"
            :aria-label="t('canvas.scriptConsole.clearFile')"
            :disabled="busy"
            @click="clearFile"
          >
            <NavIcon name="close" />
          </button>
        </div>
        <div class="script-composer-file-meta">
          <span class="script-composer-file-name">{{ displayFileName }}</span>
          <span v-if="fileFormat" class="script-composer-file-format">{{ fileFormat }}</span>
        </div>
      </div>

      <textarea
        v-else
        class="script-composer-textarea ff-script-prompt"
        :value="draftText"
        :placeholder="placeholder"
        :disabled="busy"
        :style="{ minHeight: `${Math.max(promptHeight, 72)}px` }"
        spellcheck="false"
        @input="onDraftInput"
        @blur="persistDraft"
      />

      <p v-if="errorMsg" class="ff-script-error" role="alert">{{ errorMsg }}</p>
      <p v-if="busy" class="ff-script-busy">{{ t('canvas.scriptConsole.parsing') }}</p>

      <div class="script-composer-toolbar">
        <div class="script-composer-left">
          <button
            type="button"
            class="script-composer-plus"
            :title="t('canvas.scriptConsole.uploadFile')"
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
            {{ t('canvas.scriptConsole.screenplay') }}
          </button>
          <button
            type="button"
            class="script-composer-chip"
            :class="{ active: sourceKind === 'novel' }"
            :disabled="busy"
            @click="selectKind('novel')"
          >
            <NavIcon name="book" />
            {{ t('canvas.scriptConsole.novelOriginal') }}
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
            <div v-if="episodeMenuOpen" class="script-ep-menu" role="menu">
              <button
                v-for="n in EPISODE_PRESETS"
                :key="n"
                type="button"
                class="script-ep-option"
                :class="{ active: !episodeCustomMode && episodeCount === n }"
                role="menuitem"
                @click="pickEpisodeCount(n)"
              >
                <span class="script-ep-dot" aria-hidden="true" />
                <span>{{ t('canvas.scriptConsole.episodeCountLabel', { n }) }}</span>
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
                  <span class="script-ep-custom-tag">{{ t('canvas.scriptConsole.episodeCustom') }}</span>
                  <span>{{ t('canvas.scriptConsole.episodeUnit') }}</span>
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
                  <span>{{ t('canvas.scriptConsole.episodeUnit') }}</span>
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
          @click="onConfirm"
        >
          {{ confirmLabel }}
        </button>
      </div>

      <input
        ref="fileInput"
        class="ff-script-file-input"
        type="file"
        :accept="scriptAcceptAttr()"
        @change="onFileChange"
      />
    </template>
  </EditBarShell>

  <ScriptOutlineModal
    :open="outlineOpen"
    :analysis="analysis"
    @close="closeOutline"
    @change="onAnalysisChange"
  />
</template>

<style scoped>
:deep(.ff-edit-bar.is-script-edit) {
  padding: 12px 14px 10px;
  border-radius: 20px;
  border-color: color-mix(in srgb, var(--border) 88%, transparent);
  background: color-mix(in srgb, var(--card) 94%, transparent);
  box-shadow: 0 16px 42px rgba(15, 23, 42, 0.14);
}

:root[data-theme='dark'] :deep(.ff-edit-bar.is-script-edit) {
  border-color: rgba(255, 255, 255, 0.1);
  background: rgba(20, 24, 36, 0.96);
  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.45);
}

.ff-script-prompt {
  max-height: 360px;
  resize: none;
  overflow-y: auto;
}

.ff-script-error {
  margin: 0;
  color: #f43f5e;
  font-size: 12px;
}

.ff-script-busy {
  margin: 0;
  color: var(--primary);
  font-size: 12px;
}

.ff-script-file-input {
  display: none;
}

.script-composer-toolbar {
  margin-top: 2px;
}
</style>

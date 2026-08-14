<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import type { NovelAnalysisResult, NovelEpisodeDraft } from '@/types'
import { scriptAnalysisService } from '@/api/services/scriptAnalysisService'
import { isSupportedScriptFile, readDocumentText, scriptAcceptAttr } from '@/utils/readDocument'
import NavIcon from '@/components/shared/NavIcon.vue'
import ScriptEpisodeBody from '@/components/workspace/stages/ScriptEpisodeBody.vue'

type SectionId = 'idea' | 'summary' | 'episodes'

/** 剧本大纲 — novel 含 AI 解析摘要；screenplay 仅分集剧本 */
const props = defineProps<{
  analysis: NovelAnalysisResult
}>()

const emit = defineEmits<{
  next: []
  change: [value: NovelAnalysisResult]
}>()

const { t } = useI18n()

const isScreenplay = computed(() => props.analysis.sourceKind === 'screenplay')

const openSections = ref<Set<SectionId>>(
  new Set(props.analysis.sourceKind === 'screenplay' ? ['episodes'] : ['idea']),
)
const openEpisodeIds = ref<Set<string>>(
  new Set(
    props.analysis.sourceKind === 'screenplay' && props.analysis.episodes[0]
      ? [props.analysis.episodes[0].id]
      : [],
  ),
)
const moreOpen = ref(false)
const moreRef = ref<HTMLElement | null>(null)
const moreMenuRef = ref<HTMLElement | null>(null)
const extraFileRef = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const menuStyle = ref({ top: '0px', right: '0px' })
const showAddModal = ref(false)
const titleDraft = ref('')
const titleInputRef = ref<HTMLInputElement | null>(null)

onClickOutside(
  moreRef,
  () => {
    moreOpen.value = false
  },
  { ignore: [moreMenuRef] },
)

async function placeMoreMenu() {
  await nextTick()
  const btn = moreRef.value?.querySelector('.sa-more-btn') as HTMLElement | null
  if (!btn) return
  const r = btn.getBoundingClientRect()
  menuStyle.value = {
    top: `${Math.round(r.bottom + 8)}px`,
    right: `${Math.round(window.innerWidth - r.right)}px`,
  }
}

function toggleMore() {
  moreOpen.value = !moreOpen.value
  if (moreOpen.value) void placeMoreMenu()
}

const doc = computed(() => props.analysis)
const episodeTotal = computed(() => doc.value.episodes.length)

const allEpisodesCollapsed = computed(() =>
  doc.value.episodes.every((ep) => !openEpisodeIds.value.has(ep.id)),
)

function isSectionOpen(id: SectionId) {
  return openSections.value.has(id)
}

function toggleSection(id: SectionId) {
  const next = new Set(openSections.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  openSections.value = next
  if (id === 'episodes' && next.has(id) && openEpisodeIds.value.size === 0) {
    const first = doc.value.episodes[0]
    if (first) openEpisodeIds.value = new Set([first.id])
  }
}

function isEpisodeOpen(id: string) {
  return openEpisodeIds.value.has(id)
}

function toggleEpisode(id: string) {
  const next = new Set(openEpisodeIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  openEpisodeIds.value = next
}

function collapseAllEpisodes() {
  openEpisodeIds.value = new Set()
}

function expandAllEpisodes() {
  openEpisodeIds.value = new Set(doc.value.episodes.map((ep) => ep.id))
}

function episodeTitle(ep: NovelEpisodeDraft) {
  const name = ep.title.trim() || t('scriptAnalysis.untitledEpisode')
  return `${ep.index}. ${name}`
}

function persist(next: NovelAnalysisResult) {
  return scriptAnalysisService.saveAnalysis(next).then((saved) => {
    emit('change', saved)
    return saved
  })
}

function pickExtraFile() {
  moreOpen.value = false
  extraFileRef.value?.click()
}

async function onExtraFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || busy.value) return
  if (!isSupportedScriptFile(file)) return
  busy.value = true
  try {
    const text = await readDocumentText(file)
    const ep: NovelEpisodeDraft = {
      id: `ep_na_${Date.now().toString(36)}`,
      index: doc.value.episodes.length + 1,
      title: file.name.replace(/\.(txt|docx)$/i, ''),
      status: 'undecomposed',
      body: text.trim(),
    }
    const episodes = [...doc.value.episodes, ep]
    await persist({
      ...doc.value,
      episodes,
      summary: { ...doc.value.summary, episodeCount: episodes.length },
    })
    openSections.value = new Set([...openSections.value, 'episodes'])
    openEpisodeIds.value = new Set([...openEpisodeIds.value, ep.id])
  } finally {
    busy.value = false
  }
}

async function openAddModal() {
  moreOpen.value = false
  titleDraft.value = ''
  showAddModal.value = true
  await nextTick()
  titleInputRef.value?.focus()
}

function closeAddModal() {
  if (busy.value) return
  showAddModal.value = false
  titleDraft.value = ''
}

async function confirmAddEpisode() {
  if (busy.value) return
  busy.value = true
  try {
    const ep: NovelEpisodeDraft = {
      id: `ep_na_${Date.now().toString(36)}`,
      index: doc.value.episodes.length + 1,
      title: titleDraft.value.trim(),
      status: 'undecomposed',
      body: '',
    }
    const episodes = [...doc.value.episodes, ep]
    await persist({
      ...doc.value,
      episodes,
      summary: { ...doc.value.summary, episodeCount: episodes.length },
    })
    openSections.value = new Set([...openSections.value, 'episodes'])
    openEpisodeIds.value = new Set([ep.id])
    showAddModal.value = false
    titleDraft.value = ''
    await nextTick()
  } finally {
    busy.value = false
  }
}

function onAddModalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeAddModal()
}

function downloadScript() {
  moreOpen.value = false
  const payload = JSON.stringify(doc.value, null, 2)
  const blob = new Blob([payload], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${doc.value.fileName.replace(/\.(txt|docx)$/i, '') || 'script'}-analysis.json`
  a.click()
  URL.revokeObjectURL(url)
}

const originalParagraphs = computed(() =>
  doc.value.originalText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean),
)
</script>

<template>
  <div class="sa-page">
    <header class="sa-head">
      <h2>{{ t('scriptAnalysis.totalEpisodes', { n: episodeTotal }) }}</h2>
      <div ref="moreRef" class="sa-more">
        <button
          type="button"
          class="sa-more-btn"
          :class="{ open: moreOpen }"
          :title="t('common.more')"
          @click="toggleMore"
        >
          <NavIcon name="moreHoriz" />
        </button>
        <Teleport to="body">
          <div v-if="moreOpen" ref="moreMenuRef" class="sa-more-menu" :style="menuStyle">
            <button type="button" class="sa-more-item" @click="pickExtraFile">
              <NavIcon name="upload" />
              <span>{{ t('scriptAnalysis.uploadParse') }}</span>
            </button>
            <button type="button" class="sa-more-item" @click="openAddModal">
              <NavIcon name="plus" />
              <span>{{ t('storyboard.addEpisode') }}</span>
            </button>
            <button type="button" class="sa-more-item" @click="downloadScript">
              <NavIcon name="download" />
              <span>{{ t('scriptAnalysis.download') }}</span>
            </button>
          </div>
        </Teleport>
      </div>
      <input
        ref="extraFileRef"
        type="file"
        class="script-file-input"
        :accept="scriptAcceptAttr()"
        @change="onExtraFile"
      />
    </header>

    <div class="sa-card">
      <template v-if="!isScreenplay">
        <section class="sa-block">
          <button type="button" class="sa-block-head" @click="toggleSection('idea')">
            <NavIcon :name="isSectionOpen('idea') ? 'chevronDown' : 'chevronRight'" />
            <span>{{ t('scriptAnalysis.originalIdea') }}</span>
          </button>
          <div v-if="isSectionOpen('idea')" class="sa-block-body">
            <p v-for="(p, i) in originalParagraphs" :key="i" class="sa-prose">{{ p }}</p>
          </div>
        </section>

        <section class="sa-block">
          <button type="button" class="sa-block-head" @click="toggleSection('summary')">
            <NavIcon :name="isSectionOpen('summary') ? 'chevronDown' : 'chevronRight'" />
            <span>{{ t('scriptAnalysis.summary') }}</span>
          </button>
          <div v-if="isSectionOpen('summary')" class="sa-block-body">
            <dl class="sa-meta">
              <div>
                <dt>{{ t('scriptAnalysis.customCount') }}</dt>
                <dd>{{ doc.summary.episodeCount }}</dd>
              </div>
              <div>
                <dt>{{ t('scriptAnalysis.storyType') }}</dt>
                <dd>{{ doc.summary.storyType }}</dd>
              </div>
              <div>
                <dt>{{ t('scriptAnalysis.audience') }}</dt>
                <dd>{{ doc.summary.audience }}</dd>
              </div>
            </dl>
            <div class="sa-field">
              <h4>{{ t('scriptAnalysis.coreHook') }}</h4>
              <p>{{ doc.summary.coreHook }}</p>
            </div>
            <div class="sa-field">
              <h4>{{ t('scriptAnalysis.logline') }}</h4>
              <p>{{ doc.summary.logline }}</p>
            </div>
            <div v-for="ch in doc.summary.characters" :key="ch.id" class="sa-char">
              <h4>{{ t('scriptAnalysis.bio') }} · {{ ch.name }}</h4>
              <p>
                <span class="sa-k">{{ t('scriptAnalysis.roleType') }}：</span>{{ ch.roleType }}
              </p>
              <p v-for="f in ch.fields" :key="f.key">
                <span class="sa-k">{{ f.label }}：</span>{{ f.value }}
              </p>
            </div>
            <div class="sa-field">
              <h4>{{ t('scriptAnalysis.outline') }}</h4>
              <p>{{ doc.summary.outline }}</p>
            </div>
          </div>
        </section>
      </template>

      <section class="sa-block">
        <div class="sa-block-head-row">
          <button type="button" class="sa-block-head" @click="toggleSection('episodes')">
            <NavIcon :name="isSectionOpen('episodes') ? 'chevronDown' : 'chevronRight'" />
            <span>{{ t('scriptAnalysis.episodeScripts') }}</span>
          </button>
          <button
            v-if="isSectionOpen('episodes')"
            type="button"
            class="sa-collapse-all"
            @click="allEpisodesCollapsed ? expandAllEpisodes() : collapseAllEpisodes()"
          >
            {{
              allEpisodesCollapsed
                ? t('scriptAnalysis.expandAll')
                : t('scriptAnalysis.collapseAll')
            }}
          </button>
        </div>

        <div v-if="isSectionOpen('episodes')" class="sa-ep-list">
          <article v-for="ep in doc.episodes" :key="ep.id" class="sa-ep">
            <button type="button" class="sa-ep-head" @click="toggleEpisode(ep.id)">
              <NavIcon :name="isEpisodeOpen(ep.id) ? 'chevronDown' : 'chevronRight'" />
              <span class="sa-ep-title">{{ episodeTitle(ep) }}</span>
              <span v-if="ep.status === 'undecomposed'" class="sa-ep-badge">
                {{ t('scriptAnalysis.undecomposed') }}
              </span>
              <NavIcon v-else-if="ep.status === 'locked'" name="lock" />
            </button>
            <ScriptEpisodeBody v-if="isEpisodeOpen(ep.id)" :body="ep.body" />
          </article>
        </div>
      </section>
    </div>

    <div class="sa-dock">
      <div class="sa-dock-status">
        <span class="sa-dock-logo" aria-hidden="true">
          <NavIcon name="sparkle" />
        </span>
        <span>{{ t('scriptAnalysis.readyStatus') }}</span>
      </div>
      <button type="button" class="sa-dock-next" @click="emit('next')">
        {{ t('scriptAnalysis.next') }}
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="showAddModal"
        class="project-modal-mask"
        tabindex="-1"
        @keydown="onAddModalKeydown"
        @click.self="closeAddModal"
      >
        <div
          class="project-modal ws-add-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="t('storyboard.addEpisode')"
        >
          <header class="project-modal-head">
            <h3>{{ t('storyboard.addEpisode') }}</h3>
            <button
              type="button"
              class="project-modal-close"
              :title="t('common.close')"
              @click="closeAddModal"
            >
              ×
            </button>
          </header>
          <div class="project-modal-body">
            <label class="project-form-field">
              <span class="project-form-label">{{ t('storyboard.episodeTitleLabel') }}</span>
              <input
                ref="titleInputRef"
                v-model="titleDraft"
                type="text"
                class="project-form-input"
                :placeholder="t('storyboard.episodeTitlePlaceholder')"
                maxlength="40"
                :disabled="busy"
                @keydown.enter.prevent="confirmAddEpisode"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" :disabled="busy" @click="closeAddModal">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="asset-btn ws-add-confirm"
              :disabled="busy"
              @click="confirmAddEpisode"
            >
              {{ t('storyboard.addEpisodeConfirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>
  </div>
</template>

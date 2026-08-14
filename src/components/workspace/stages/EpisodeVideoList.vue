<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { projectsService } from '@/api'
import { scriptAnalysisService } from '@/api/services/scriptAnalysisService'
import { useEpisodeAssets } from '@/composables/useEpisodeAssets'
import type { NovelAnalysisResult, ProjectTreeNode } from '@/types'
import mockAssets from '@/data/mock/episode-assets.json'
import storyboardMock from '@/data/mock/storyboard-segments.json'
import NavIcon from '@/components/shared/NavIcon.vue'
import { mergeOrigin, readNavOrigin } from '@/utils/navOrigin'

type StoryboardMode = 'agent' | 'free'

const DURATION_CAP = 15

const props = defineProps<{
  episodes: ProjectTreeNode[]
  projectId: string
}>()

const emit = defineEmits<{
  episodesChanged: []
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { getPack } = useEpisodeAssets()

const analysis = ref<NovelAnalysisResult | null>(null)
const adding = ref(false)
const batchMode = ref(false)
const selected = ref<Set<string>>(new Set())
const showAddModal = ref(false)
const titleDraft = ref('')
const titleInputRef = ref<HTMLInputElement | null>(null)

const mockShotCount = Array.isArray(
  (storyboardMock as { segments?: unknown[] }).segments,
)
  ? (storyboardMock as { segments: unknown[] }).segments.length
  : 0

const demoPack = mockAssets as {
  characters: { cover?: string | null }[]
  scenes: { cover?: string | null }[]
}

onMounted(async () => {
  if (!props.projectId) return
  analysis.value = await scriptAnalysisService.getAnalysis(props.projectId)
})

const cards = computed(() =>
  props.episodes.map((ep, index) => {
    const pack = getPack(ep.id)
    const analysisEp = analysis.value?.episodes[index]
    const analysisTitle = analysisEp?.title?.trim() ?? ''
    const stripped = stripEpisodePrefix(ep.name)
    const rawTitle = analysisTitle || stripped
    const untitled = !rawTitle || rawTitle === t('storyboard.untitledEpisode')
    const title = untitled
      ? t('storyboard.untitledEpisode')
      : t('storyboard.episodeHeading', { n: index + 1, title: rawTitle })

    const hasDemo =
      !pack &&
      index === 0 &&
      !!(analysisEp?.body || analysisEp?.status === 'locked' || analysisEp?.status === 'ready')

    const characters = pack?.characters.length ?? (hasDemo ? demoPack.characters.length : 0)
    const scenes = pack?.scenes.length ?? (hasDemo ? demoPack.scenes.length : 0)
    const shots = pack ? 0 : hasDemo ? mockShotCount : 0
    const cover =
      pack?.scenes.find((s) => s.cover)?.cover ||
      pack?.characters.find((c) => c.cover)?.cover ||
      (hasDemo ? demoPack.scenes[0]?.cover ?? null : null)

    return {
      id: ep.id,
      title,
      cover,
      characters,
      scenes,
      shots,
      showStats: characters + scenes + shots > 0,
    }
  }),
)

function stripEpisodePrefix(name: string) {
  return name.replace(/^第\s*\d+\s*集\s*[·:：\-—]?\s*/u, '').trim()
}

function toggleBatch() {
  batchMode.value = !batchMode.value
  if (!batchMode.value) selected.value = new Set()
}

function toggleSelect(id: string) {
  if (!batchMode.value) return
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function open(id: string, mode: StoryboardMode) {
  if (batchMode.value) {
    toggleSelect(id)
    return
  }
  if (!props.projectId) return
  void router.push({
    name: 'storyboard-editor',
    params: { id: props.projectId },
    query: mergeOrigin({ episodeId: id, mode }, readNavOrigin(route.query)),
  })
}

async function openAddModal() {
  if (adding.value) return
  titleDraft.value = ''
  showAddModal.value = true
  await nextTick()
  titleInputRef.value?.focus()
}

function closeAddModal() {
  if (adding.value) return
  showAddModal.value = false
  titleDraft.value = ''
}

async function confirmAddEpisode() {
  if (adding.value || !props.projectId) return
  adding.value = true
  try {
    await projectsService.addEpisode(props.projectId, titleDraft.value.trim())
    showAddModal.value = false
    titleDraft.value = ''
    emit('episodesChanged')
  } finally {
    adding.value = false
  }
}

function onAddModalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeAddModal()
}
</script>

<template>
  <div class="ev-list">
    <header class="ev-head">
      <div class="ev-head-text">
        <h2>{{ t('workflow.storyboard') }}</h2>
        <p>{{ t('storyboard.listMeta', { n: episodes.length }) }}</p>
      </div>
      <div class="ev-head-actions">
        <button type="button" class="ev-btn" :disabled="adding" @click="openAddModal">
          <NavIcon name="plus" />
          {{ t('storyboard.addEpisode') }}
        </button>
        <button
          type="button"
          class="ev-btn"
          :class="{ active: batchMode }"
          @click="toggleBatch"
        >
          <NavIcon name="listCheck" />
          {{ t('storyboard.batch') }}
        </button>
      </div>
    </header>

    <div class="ev-grid" role="list">
      <article
        v-for="card in cards"
        :key="card.id"
        class="ev-card"
        :class="{ selected: selected.has(card.id), 'is-batch': batchMode }"
        role="listitem"
        @click="batchMode ? toggleSelect(card.id) : undefined"
      >
        <div class="ev-thumb">
          <img v-if="card.cover" :src="card.cover" :alt="card.title" />
          <span v-else class="ev-thumb-ph">
            <NavIcon name="produce" />
          </span>
        </div>
        <div class="ev-body">
          <div class="ev-tags">
            <span>{{ t('storyboard.pending') }}</span>
            <span>{{ t('storyboard.durationCap', { n: DURATION_CAP }) }}</span>
          </div>
          <h3>{{ card.title }}</h3>
          <p v-if="card.showStats" class="ev-stats">
            {{
              t('storyboard.stats', {
                characters: card.characters,
                scenes: card.scenes,
                shots: card.shots,
              })
            }}
          </p>
          <div class="ev-actions">
            <button type="button" class="ev-mode ev-mode-agent" @click.stop="open(card.id, 'agent')">
              <NavIcon name="sparkle" />
              {{ t('storyboard.modeAgent') }}
            </button>
            <button type="button" class="ev-mode ev-mode-free" @click.stop="open(card.id, 'free')">
              <NavIcon name="pencil" />
              {{ t('storyboard.modeFree') }}
            </button>
          </div>
        </div>
      </article>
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
                :disabled="adding"
                @keydown.enter.prevent="confirmAddEpisode"
              />
            </label>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" :disabled="adding" @click="closeAddModal">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="asset-btn ws-add-confirm"
              :disabled="adding"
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

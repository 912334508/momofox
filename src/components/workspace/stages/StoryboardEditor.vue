<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { episodeAssetService } from '@/api'
import { useEpisodeAssets } from '@/composables/useEpisodeAssets'
import type { ProjectTreeNode, StoryboardAssetRef, StoryboardSegment } from '@/types'
import { otherAssetToStoryboardRef } from '@/utils/episodeReferences'
import mentionDefaults from '@/data/mock/mention-defaults.json'
import storyboardMock from '@/data/mock/storyboard-segments.json'
import NavIcon from '@/components/shared/NavIcon.vue'
import StoryboardDocEditor from '@/components/workspace/stages/StoryboardDocEditor.vue'
import StoryboardGenPanel from '@/components/workspace/stages/StoryboardGenPanel.vue'
import StoryboardPreviewPanel from '@/components/workspace/stages/StoryboardPreviewPanel.vue'

export type StoryboardMode = 'agent' | 'free'

/** 分镜编辑页内容 — 独立路由加载，不嵌在分集列表里 */
const props = defineProps<{
  episode: ProjectTreeNode
  projectId: string
  mode: StoryboardMode
}>()

const emit = defineEmits<{
  back: []
}>()

const { t } = useI18n()

const DEMO_VIDEO =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'

const { getPack, setPack, mergeReferencesFromSegments } = useEpisodeAssets()

const errorMsg = ref('')
const segments = ref<StoryboardSegment[]>([])
const activeId = ref<string | null>(null)
const generating = ref(false)
const statusMsg = ref('')
const previewCollapsed = ref(false)
const previewAsset = ref<StoryboardAssetRef | null>(null)

const active = computed(() => segments.value.find((s) => s.id === activeId.value) ?? null)

const referenceItems = computed(() => {
  const pack = getPack(props.episode.id)
  if (!pack) return []
  return [...pack.images, ...pack.audios, ...pack.videos].map(otherAssetToStoryboardRef)
})

const barItems = computed(() => {
  const seen = new Set<string>()
  const out: StoryboardAssetRef[] = []
  for (const a of active.value?.assets ?? []) {
    if (seen.has(a.id)) continue
    seen.add(a.id)
    out.push(a)
  }
  return out
})

function mediaLabel(asset: StoryboardAssetRef) {
  if (asset.mediaType === 'video') return t('storyboard.mediaVideo')
  if (asset.mediaType === 'audio') return t('storyboard.mediaAudio')
  return t('storyboard.mediaImage')
}

function mediaIcon(asset: StoryboardAssetRef) {
  if (asset.mediaType === 'video') return 'produce'
  if (asset.mediaType === 'audio') return 'voice'
  return asset.kind === 'scene' ? 'landscape' : 'user'
}

function hasImageThumb(asset: StoryboardAssetRef) {
  if (!asset.thumb) return false
  if (asset.mediaType === 'video' || asset.mediaType === 'audio') {
    return !asset.thumb.startsWith('blob:')
  }
  return true
}

function openAssetPreview(asset: StoryboardAssetRef) {
  previewAsset.value = asset
}

function closeAssetPreview() {
  previewAsset.value = null
}

function onPreviewKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && previewAsset.value) closeAssetPreview()
}

onMounted(() => window.addEventListener('keydown', onPreviewKeydown))
onUnmounted(() => window.removeEventListener('keydown', onPreviewKeydown))

const mentionAssets = computed(() => {
  const pack = getPack(props.episode.id)
  const items: {
    id: string
    name: string
    label: string
    thumb: string | null
    kind: string
    group: string
  }[] = []

  const push = (
    id: string,
    name: string,
    label: string,
    thumb: string | null,
    kind: string,
    group: string,
  ) => {
    if (items.some((x) => x.id === id && x.label === label)) return
    items.push({ id, name, label, thumb, kind, group })
  }

  if (pack) {
    for (const c of pack.characters) {
      push(c.id, c.name, c.badge ? `${c.name}·${c.badge}` : c.name, c.cover, 'character', '角色')
    }
    for (const s of pack.scenes) {
      push(s.id, s.name, s.name, s.cover, 'scene', '场景')
    }
    for (const p of pack.props) {
      push(p.id, p.name, p.name, p.cover, 'prop', '道具')
    }
  }

  for (const a of active.value?.assets ?? []) {
    if (a.role === 'reference') continue
    push(a.id, a.name, a.name, a.thumb, a.kind, a.kind === 'scene' ? '场景' : '角色')
  }

  if (!items.length) {
    for (const d of mentionDefaults) {
      push(d.id, d.name, d.label, d.thumb, d.kind, d.group)
    }
  }

  return items
})

function toMentionReference(asset: StoryboardAssetRef) {
  return {
    id: asset.id,
    name: asset.name,
    label: mediaLabel(asset),
    thumb: hasImageThumb(asset) ? asset.thumb : null,
    kind: asset.kind,
    group: t('storyboard.referenceGroup'),
    mediaType: asset.mediaType ?? 'image',
  }
}

const localMentionReferences = computed(() => referenceItems.value.map(toMentionReference))
const allMentionReferences = computed(() => localMentionReferences.value)

const padIndex = (n: number) => String(n).padStart(2, '0')

function buildAgentSegments(episodeId: string): StoryboardSegment[] {
  const raw = storyboardMock as { segments?: StoryboardSegment[] }
  const source = Array.isArray(raw.segments) ? raw.segments : []
  return source.map((s) => ({
    ...s,
    id: `${episodeId}_${s.id}`,
    thumb: s.thumb ?? null,
    videoUrl: s.videoUrl ?? null,
    assets: (s.assets ?? []).map((a) => ({
      ...a,
      thumb: a.thumb ?? null,
      role: a.role ?? ('asset' as const),
      mediaType: a.mediaType ?? ('image' as const),
    })),
    shots: (s.shots ?? []).map((sh) => ({
      ...sh,
      content: (sh.content ?? []).map((c) => ({ ...c })),
    })),
  }))
}

function ensureAssetsBackground() {
  if (getPack(props.episode.id)) return
  void episodeAssetService
    .parseFromScript(props.episode.id)
    .then((pack) => setPack(pack))
    .catch(() => {
      /* 使用默认 mention 列表 */
    })
}

function applySegments(list: StoryboardSegment[]) {
  segments.value = list
  activeId.value = list[0]?.id ?? null
  const leftover = list.flatMap((s) => s.assets.filter((a) => a.role === 'reference'))
  if (leftover.length) mergeReferencesFromSegments(props.episode.id, leftover)
}

function loadMode(mode: StoryboardMode) {
  errorMsg.value = ''
  statusMsg.value = ''
  if (mode === 'agent') {
    const list = buildAgentSegments(props.episode.id)
    if (!list.length) {
      errorMsg.value = t('storyboard.loadFailed')
      segments.value = []
      activeId.value = null
      return
    }
    applySegments(list)
  } else {
    segments.value = []
    activeId.value = null
    insertSegment(0)
  }
  ensureAssetsBackground()
}

watch(
  () => [props.episode.id, props.mode] as const,
  () => loadMode(props.mode),
  { immediate: true },
)

function selectSegment(id: string) {
  activeId.value = id
  statusMsg.value = ''
}

function reindexSegments(list: StoryboardSegment[]) {
  list.forEach((s, i) => {
    s.index = i + 1
    s.title = t('storyboard.segmentTitle', { index: padIndex(i + 1) })
    s.shots = s.shots.map((sh, j) => ({
      ...sh,
      label: `${i + 1}-${j + 1}`,
    }))
  })
}

function insertSegment(atIndex: number) {
  const stamp = Date.now()
  const id = `${props.episode.id}_seg_${stamp}`
  const newSeg: StoryboardSegment = {
    id,
    index: 0,
    duration: 10,
    thumb: null,
    title: '',
    sceneLabel: '',
    sceneThumb: null,
    assets: [],
    shots: [
      {
        id: `sh_${stamp}_1`,
        label: '1-1',
        duration: 10,
        content: [{ type: 'text', text: '' }],
      },
    ],
    videoUrl: null,
  }
  const next = [...segments.value]
  next.splice(atIndex, 0, newSeg)
  reindexSegments(next)
  segments.value = next
  activeId.value = id
  statusMsg.value = ''
}

function updateSegment(next: StoryboardSegment) {
  const idx = segments.value.findIndex((s) => s.id === next.id)
  if (idx < 0) return
  segments.value[idx] = next
}

function onGenerate() {
  if (!active.value || generating.value) return
  generating.value = true
  statusMsg.value = t('storyboard.generating')
  previewCollapsed.value = false
  const id = active.value.id
  window.setTimeout(() => {
    const idx = segments.value.findIndex((s) => s.id === id)
    if (idx >= 0) {
      segments.value[idx] = {
        ...segments.value[idx],
        videoUrl: DEMO_VIDEO,
      }
    }
    generating.value = false
    statusMsg.value = t('storyboard.generated')
  }, 900)
}
</script>

<template>
  <div class="ws-stage sb-stage">
    <div v-if="errorMsg" class="sb-boot">
      <p class="script-error">{{ errorMsg }}</p>
      <button type="button" class="asset-btn primary" @click="loadMode('agent')">
        {{ t('storyboard.retry') }}
      </button>
      <button type="button" class="asset-btn" @click="emit('back')">
        {{ t('storyboard.backToList') }}
      </button>
    </div>

    <template v-else>
      <aside class="sb-list" :aria-label="t('storyboard.listAria')">
        <template v-if="segments.length">
          <template v-for="(seg, i) in segments" :key="seg.id">
            <div v-if="i > 0" class="sb-list-insert">
              <button
                type="button"
                class="sb-list-insert-btn"
                :aria-label="t('storyboard.addSegment')"
                :data-tip="t('storyboard.addSegment')"
                @click.stop="insertSegment(i)"
              >
                <NavIcon name="plus" />
              </button>
            </div>
            <button
              type="button"
              class="sb-list-item"
              :class="{ active: activeId === seg.id }"
              @click="selectSegment(seg.id)"
            >
              <div class="sb-list-thumb">
                <img v-if="seg.thumb" :src="seg.thumb" :alt="seg.title" />
                <div v-else class="sb-list-ph">
                  <NavIcon name="produce" />
                </div>
              </div>
              <span class="sb-list-label">
                {{ t('storyboard.segmentLabel', { index: padIndex(seg.index) }) }}
              </span>
            </button>
          </template>
          <div class="sb-list-insert sb-list-insert-end">
            <button
              type="button"
              class="sb-list-insert-btn"
              :aria-label="t('storyboard.addSegment')"
              :data-tip="t('storyboard.addSegment')"
              @click.stop="insertSegment(segments.length)"
            >
              <NavIcon name="plus" />
            </button>
          </div>
        </template>
        <div v-else class="sb-list-empty-wrap">
          <button
            type="button"
            class="sb-list-insert-btn sb-list-insert-btn--empty"
            :aria-label="t('storyboard.addSegment')"
            :data-tip="t('storyboard.addSegment')"
            @click="insertSegment(0)"
          >
            <NavIcon name="plus" />
          </button>
          <p class="sb-list-empty">{{ t('storyboard.noSegments') }}</p>
        </div>
      </aside>

      <div v-if="active" class="sb-main-col">
        <div class="sb-work-row">
          <section class="sb-detail">
            <header class="sb-detail-head">
              <div class="sb-detail-title-row">
                <h2>{{ active.title }}</h2>
                <p class="sb-detail-hint">{{ t('storyboard.editorHint') }}</p>
              </div>
            </header>

            <div class="sb-card">
              <StoryboardDocEditor
                :key="active.id"
                :segment="active"
                :segments="segments"
                :mention-assets="mentionAssets"
                :local-references="localMentionReferences"
                :all-references="allMentionReferences"
                @update="updateSegment"
              />
            </div>

            <div v-if="barItems.length" class="sb-asset-bar" :aria-label="t('storyboard.citedBar')">
              <button
                v-for="asset in barItems"
                :key="asset.id"
                type="button"
                class="sb-asset-item"
                :title="asset.name"
                @click="openAssetPreview(asset)"
              >
                <span class="sb-asset-item-label">{{ mediaLabel(asset) }}</span>
                <span
                  class="sb-asset-chip"
                  :class="{
                    video: asset.mediaType === 'video',
                    'has-name':
                      asset.mediaType === 'video' ||
                      asset.mediaType === 'audio' ||
                      !hasImageThumb(asset),
                  }"
                >
                  <img v-if="hasImageThumb(asset)" :src="asset.thumb!" :alt="asset.name" />
                  <span v-else class="sb-asset-ph">
                    <NavIcon :name="mediaIcon(asset)" />
                  </span>
                  <span
                    v-if="
                      asset.mediaType === 'video' ||
                      asset.mediaType === 'audio' ||
                      !hasImageThumb(asset)
                    "
                    class="sb-asset-chip-name"
                  >{{ asset.name }}</span>
                </span>
              </button>
            </div>

            <p v-if="statusMsg" class="sb-status">{{ statusMsg }}</p>
          </section>

          <StoryboardPreviewPanel
            v-model:collapsed="previewCollapsed"
            :title="active.title"
            :video-url="active.videoUrl ?? null"
            :poster="active.thumb"
            :generating="generating"
          />
        </div>

        <footer class="sb-gen-dock">
          <StoryboardGenPanel
            :segment-id="active.id"
            :segment-duration="active.duration"
            :generating="generating"
            @generate="onGenerate"
          />
        </footer>
      </div>

      <div v-else class="sb-main-col sb-detail-empty">
        <p>{{ t('storyboard.selectSegment') }}</p>
      </div>
    </template>

    <Teleport to="body">
      <div
        v-if="previewAsset"
        class="sb-media-lightbox"
        role="dialog"
        :aria-label="t('storyboard.previewTitle')"
        @click.self="closeAssetPreview"
      >
        <button
          type="button"
          class="sb-media-lightbox-close"
          :aria-label="t('storyboard.previewClose')"
          @click="closeAssetPreview"
        >
          ×
        </button>
        <div class="sb-media-lightbox-body">
          <video
            v-if="previewAsset.mediaType === 'video' && (previewAsset.src || previewAsset.thumb)"
            :src="previewAsset.src || previewAsset.thumb || undefined"
            :poster="previewAsset.thumb || undefined"
            controls
            autoplay
            playsinline
          />
          <audio
            v-else-if="previewAsset.mediaType === 'audio' && (previewAsset.src || previewAsset.thumb)"
            :src="previewAsset.src || previewAsset.thumb || undefined"
            controls
            autoplay
          />
          <img v-else-if="previewAsset.thumb" :src="previewAsset.thumb" :alt="previewAsset.name" />
          <p v-else class="sb-media-lightbox-empty">{{ previewAsset.name }}</p>
        </div>
        <p class="sb-media-lightbox-caption">
          {{ previewAsset.name }} · {{ mediaLabel(previewAsset) }}
        </p>
      </div>
    </Teleport>
  </div>
</template>

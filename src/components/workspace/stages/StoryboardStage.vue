<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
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

/** 分镜制作 — 进入先选 Agent / 自由，再编辑片段 */
type StoryboardMode = 'agent' | 'free'

const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
  projectId?: string
}>()

const { t } = useI18n()
const route = useRoute()

const DEMO_VIDEO =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'

const {
  getPack,
  setPack,
  mergeReferencesFromSegments,
} = useEpisodeAssets()

/** null = 尚未选择入口模式，居中展示选项 */
const storyboardMode = ref<StoryboardMode | null>(null)
const errorMsg = ref('')
const segments = ref<StoryboardSegment[]>([])
const activeId = ref<string | null>(null)
const generating = ref(false)
const statusMsg = ref('')
const previewCollapsed = ref(false)
const previewAsset = ref<StoryboardAssetRef | null>(null)

const modeOptions = [
  {
    id: 'agent' as const,
    icon: 'sparkle',
    titleKey: 'storyboard.modeAgent',
    descKey: 'storyboard.modeAgentDesc',
  },
  {
    id: 'free' as const,
    icon: 'pencil',
    titleKey: 'storyboard.modeFree',
    descKey: 'storyboard.modeFreeDesc',
  },
]

const active = computed(
  () => segments.value.find((s) => s.id === activeId.value) ?? null,
)

/** 其他资产：本集 images/audios/videos（对齐画布，与资产阶段双向同步） */
const referenceItems = computed(() => {
  const pack = getPack(props.episode.id)
  if (!pack) return []
  return [
    ...pack.images,
    ...pack.audios,
    ...pack.videos,
  ].map(otherAssetToStoryboardRef)
})

/** 底部引用条：仅展示本段已引用的资产 / 参考图 */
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

/** 是否有可展示的封面图（视频 blob 不能当 img） */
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

/** @ 面板「其他资产 · 本集 / 全部」均读本集 image/audio/video（全剧库尚未独立） */
const localMentionReferences = computed(() =>
  referenceItems.value.map(toMentionReference),
)

const allMentionReferences = computed(() => localMentionReferences.value)

const padIndex = (n: number) => String(n).padStart(2, '0')

/** 同步克隆 mock 分镜（不走异步、不挡 UI） */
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

function resetToModePick() {
  storyboardMode.value = null
  errorMsg.value = ''
  statusMsg.value = ''
  segments.value = []
  activeId.value = null
  generating.value = false
  previewCollapsed.value = false
  previewAsset.value = null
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

/** 选择入口：Agent 同步灌入 JSON；自由分镜清空 */
function chooseMode(mode: StoryboardMode) {
  errorMsg.value = ''
  statusMsg.value = ''
  storyboardMode.value = mode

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
  }

  ensureAssetsBackground()
}

watch(
  () => props.episode.id,
  (id, prev) => {
    if (prev !== undefined && id !== prev) resetToModePick()
  },
)

onMounted(() => {
  const q = route.query.sb
  if (q === 'agent' || q === 'free') chooseMode(q)
})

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

/** 在 atIndex 位置插入空白片段（0 = 最前，length = 末尾追加） */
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
    <div v-if="!storyboardMode" class="sb-mode-pick">
      <header class="sb-mode-pick-head">
        <h2>{{ t('storyboard.modePickTitle') }}</h2>
        <p>{{ t('storyboard.modePickDesc') }}</p>
      </header>
      <div class="sb-mode-cards" role="group" :aria-label="t('storyboard.modePickTitle')">
        <button
          v-for="opt in modeOptions"
          :key="opt.id"
          type="button"
          class="sb-mode-card"
          @click="chooseMode(opt.id)"
        >
          <span class="sb-mode-icon" :data-mode="opt.id">
            <NavIcon :name="opt.icon" />
          </span>
          <strong>{{ t(opt.titleKey) }}</strong>
          <span>{{ t(opt.descKey) }}</span>
        </button>
      </div>
    </div>

    <div v-else-if="errorMsg" class="sb-boot">
      <p class="script-error">{{ errorMsg }}</p>
      <button type="button" class="asset-btn primary" @click="chooseMode('agent')">
        {{ t('storyboard.retry') }}
      </button>
      <button type="button" class="asset-btn" @click="resetToModePick">
        {{ t('storyboard.backToModePick') }}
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
                <p class="sb-detail-hint">
                  {{ t('storyboard.editorHint') }}
                </p>
              </div>
            </header>

            <div class="sb-card">
              <StoryboardDocEditor
                :key="active.id"
                :segment="active"
                :mention-assets="mentionAssets"
                :local-references="localMentionReferences"
                :all-references="allMentionReferences"
                @update="updateSegment"
              />
            </div>

            <div
              v-if="barItems.length"
              class="sb-asset-bar"
              :aria-label="t('storyboard.citedBar')"
            >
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
                    'has-name': asset.mediaType === 'video' || asset.mediaType === 'audio' || !hasImageThumb(asset),
                  }"
                >
                  <img
                    v-if="hasImageThumb(asset)"
                    :src="asset.thumb!"
                    :alt="asset.name"
                  />
                  <span v-else class="sb-asset-ph">
                    <NavIcon :name="mediaIcon(asset)" />
                  </span>
                  <span
                    v-if="asset.mediaType === 'video' || asset.mediaType === 'audio' || !hasImageThumb(asset)"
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
          <img
            v-else-if="previewAsset.thumb"
            :src="previewAsset.thumb"
            :alt="previewAsset.name"
          />
          <p v-else class="sb-media-lightbox-empty">{{ previewAsset.name }}</p>
        </div>
        <p class="sb-media-lightbox-caption">
          {{ previewAsset.name }} · {{ mediaLabel(previewAsset) }}
        </p>
      </div>
    </Teleport>
  </div>
</template>

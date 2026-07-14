<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { episodeAssetService, storyboardService } from '@/api'
import { useEpisodeAssets } from '@/composables/useEpisodeAssets'
import type { ProjectTreeNode, StoryboardSegment } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'
import StoryboardDocEditor from '@/components/workspace/stages/StoryboardDocEditor.vue'
import StoryboardGenPanel from '@/components/workspace/stages/StoryboardGenPanel.vue'
import StoryboardPreviewPanel from '@/components/workspace/stages/StoryboardPreviewPanel.vue'

/** 分镜制作 — 左侧片段列表 + 中间编辑 + 右侧视频预览 */
const props = defineProps<{
  episode: ProjectTreeNode
  projectName: string
}>()

const DEMO_VIDEO =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'

const { getPack, setPack } = useEpisodeAssets()

const loading = ref(false)
const errorMsg = ref('')
const segments = ref<StoryboardSegment[]>([])
const activeId = ref<string | null>(null)
const generating = ref(false)
const statusMsg = ref('')
const previewCollapsed = ref(false)

const active = computed(
  () => segments.value.find((s) => s.id === activeId.value) ?? null,
)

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

  // 片段已挂资产作为补充
  for (const a of active.value?.assets ?? []) {
    push(a.id, a.name, a.name, a.thumb, a.kind, a.kind === 'scene' ? '场景' : '角色')
  }

  // 无缓存时给一组默认可选资产
  if (!items.length) {
    const defaults = [
      { id: 'd1', name: '萧寒', label: '萧寒·寻仇剑客期·基础形象', kind: 'character', group: '角色', thumb: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80' },
      { id: 'd2', name: '沈清歌', label: '沈清歌·初涉江湖·行医期·基础形象', kind: 'character', group: '角色', thumb: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80' },
      { id: 'd3', name: '师父', label: '师父·临终托孤期', kind: 'character', group: '角色', thumb: null },
      { id: 'd4', name: '刺客甲', label: '刺客甲·血月杀手', kind: 'character', group: '角色', thumb: null },
      { id: 'd5', name: '濒死刺客', label: '濒死刺客-濒死传讯期-基础形象', kind: 'character', group: '角色', thumb: null },
      { id: 'd6', name: '青石古道', label: '青石古道_雨夜_全景', kind: 'scene', group: '场景', thumb: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=200&q=80' },
    ]
    for (const d of defaults) {
      push(d.id, d.name, d.label, d.thumb, d.kind, d.group)
    }
  }

  return items
})

const padIndex = (n: number) => String(n).padStart(2, '0')

watch(
  () => props.episode.id,
  () => {
    void ensureAssets()
    void loadSegments()
  },
  { immediate: true },
)

async function ensureAssets() {
  if (getPack(props.episode.id)) return
  try {
    const pack = await episodeAssetService.parseFromScript(props.episode.id)
    setPack(pack)
  } catch {
    /* 使用默认 mention 列表 */
  }
}

async function loadSegments() {
  loading.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    const list = await storyboardService.listSegments(props.episode.id)
    segments.value = list
    activeId.value = list[0]?.id ?? null
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载分镜失败'
    segments.value = []
    activeId.value = null
  } finally {
    loading.value = false
  }
}

function selectSegment(id: string) {
  activeId.value = id
  statusMsg.value = ''
}

function updateSegment(next: StoryboardSegment) {
  const idx = segments.value.findIndex((s) => s.id === next.id)
  if (idx < 0) return
  segments.value[idx] = next
}

function focusFirstEditor() {
  const el = document.querySelector('.sb-doc') as HTMLElement | null
  el?.focus()
}

function onGenerate() {
  if (!active.value || generating.value) return
  generating.value = true
  statusMsg.value = '正在提交生成…'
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
    statusMsg.value = '已生成，可在右侧预览播放'
  }, 900)
}
</script>

<template>
  <div class="ws-stage sb-stage">
    <div v-if="loading" class="sb-boot">
      <div class="ep-assets-spinner" />
      <p>正在加载分镜列表…</p>
    </div>

    <div v-else-if="errorMsg" class="sb-boot">
      <p class="script-error">{{ errorMsg }}</p>
      <button type="button" class="asset-btn primary" @click="loadSegments">重试</button>
    </div>

    <template v-else>
      <aside class="sb-list" aria-label="分镜片段列表">
        <button
          v-for="seg in segments"
          :key="seg.id"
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
          <span class="sb-list-label">片段 {{ padIndex(seg.index) }} · {{ seg.duration }}s</span>
        </button>
        <p v-if="!segments.length" class="sb-list-empty">暂无分镜片段</p>
      </aside>

      <div v-if="active" class="sb-main-col">
        <div class="sb-work-row">
          <section class="sb-detail">
            <header class="sb-detail-head">
              <div class="sb-detail-title-row">
                <h2>{{ active.title }}</h2>
                <p class="sb-detail-hint">
                  键入 @ 可快速调整镜头时长、引用资产
                </p>
              </div>
              <div class="sb-asset-bar">
                <button type="button" class="sb-asset-add" title="添加引用" @click="focusFirstEditor">
                  <NavIcon name="plus" />
                </button>
                <div
                  v-for="asset in active.assets"
                  :key="asset.id"
                  class="sb-asset-chip"
                  :title="asset.name"
                >
                  <img v-if="asset.thumb" :src="asset.thumb" :alt="asset.name" />
                  <span v-else class="sb-asset-ph">
                    <NavIcon :name="asset.kind === 'scene' ? 'landscape' : 'user'" />
                  </span>
                </div>
              </div>
            </header>

            <div class="sb-card">
              <StoryboardDocEditor
                :key="active.id"
                :segment="active"
                :mention-assets="mentionAssets"
                @update="updateSegment"
              />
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
        <p>请选择左侧片段</p>
      </div>
    </template>
  </div>
</template>

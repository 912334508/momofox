<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 分镜视频生成参数区 — 参考资产（弹出）+ 模型参数 + 生成 */
const props = defineProps<{
  segmentId: string
  segmentDuration: number
  generating?: boolean
}>()

const emit = defineEmits<{
  generate: [
    payload: {
      modelId: string
      ratio: string
      resolution: string
      duration: number
      audioVideo: boolean
      refMode: RefMode
    },
  ]
}>()

type RefMode = 'subject' | 'single' | 'frames'
type MenuKey = 'model' | 'ratio' | 'resolution' | 'duration' | null
type MediaItem = { id: string; name: string; url: string; kind: 'image' | 'video' | 'audio' }

const videoModels: {
  id: string
  label: string
  badge?: string
  badgeTone?: 'new' | 'rec'
  desc?: string
}[] = [
  { id: 'mengbao_2', label: '梦宝2.0', badge: 'New', badgeTone: 'new' },
  { id: 'mengbao_2_fast', label: '梦宝2.0FAST', badge: 'New', badgeTone: 'new' },
  {
    id: 'lingbao_o3',
    label: '灵宝O3',
    badge: '推荐',
    badgeTone: 'rec',
    desc: '3D、写实视频生成效果更好',
  },
]

const ratios = ['16:9', '9:16', '1:1', '4:3', '3:4']
const resolutions = ['1080p', '720p', '2K']
const durationPresets = [2, 5, 10]

const refMode = ref<RefMode>('subject')
const modelId = ref('mengbao_2')
const ratio = ref('16:9')
const resolution = ref('1080p')
const duration = ref(5)
const audioVideo = ref(true)
const openMenu = ref<MenuKey>(null)
const refOpen = ref(false)

const subjectItems = ref<MediaItem[]>([])
const singleItems = ref<MediaItem[]>([])
const startFrame = ref<MediaItem | null>(null)
const endFrame = ref<MediaItem | null>(null)

const fileInput = ref<HTMLInputElement | null>(null)
const frameTarget = ref<'start' | 'end' | 'pool'>('pool')

const aiOpen = ref(false)
const aiPrompt = ref('')
const aiModel = ref('贝宝1')
const aiRatio = ref('1:1')
const aiRes = ref('1K')
const aiCount = ref(1)
const aiGenerating = ref(false)
const aiStatus = ref('')

const modelLabel = computed(
  () => videoModels.find((m) => m.id === modelId.value)?.label ?? '模型',
)

const creditCost = computed(() => Math.max(1, Math.round(duration.value * 38)))

const refModeLabel = computed(() => {
  if (refMode.value === 'frames') return '首尾帧'
  if (refMode.value === 'single') return '单图'
  return '参考主体'
})

const counters = computed(() => {
  if (refMode.value === 'frames') {
    const n = (startFrame.value ? 1 : 0) + (endFrame.value ? 1 : 0)
    return { images: n, imageMax: 2, videos: 0, videoMax: 0, audios: 0, audioMax: 0 }
  }
  if (refMode.value === 'single') {
    return {
      images: singleItems.value.filter((x) => x.kind === 'image').length,
      imageMax: 1,
      videos: 0,
      videoMax: 0,
      audios: 0,
      audioMax: 0,
    }
  }
  return {
    images: subjectItems.value.filter((x) => x.kind === 'image').length,
    imageMax: 9,
    videos: subjectItems.value.filter((x) => x.kind === 'video').length,
    videoMax: 3,
    audios: subjectItems.value.filter((x) => x.kind === 'audio').length,
    audioMax: 3,
  }
})

const poolItems = computed(() =>
  refMode.value === 'single' ? singleItems.value : subjectItems.value,
)

const refTotal = computed(() => {
  if (refMode.value === 'frames') {
    return (startFrame.value ? 1 : 0) + (endFrame.value ? 1 : 0)
  }
  return poolItems.value.length
})

const previewThumbs = computed(() => {
  if (refMode.value === 'frames') {
    return [startFrame.value, endFrame.value].filter(Boolean) as MediaItem[]
  }
  return poolItems.value.slice(0, 4)
})

watch(
  () => props.segmentId,
  () => {
    duration.value = props.segmentDuration || 5
    openMenu.value = null
    refOpen.value = false
    subjectItems.value = []
    singleItems.value = []
    startFrame.value = null
    endFrame.value = null
  },
  { immediate: true },
)

watch(
  () => props.segmentDuration,
  (v) => {
    if (durationPresets.includes(v) || v > 0) duration.value = v
  },
)

onMounted(() => {
  window.addEventListener('click', closeMenus)
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  window.removeEventListener('click', closeMenus)
  window.removeEventListener('keydown', onKey)
  revokeAll()
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    openMenu.value = null
    refOpen.value = false
    aiOpen.value = false
  }
}

function closeMenus() {
  openMenu.value = null
  refOpen.value = false
}

function toggleRefPanel(e: MouseEvent) {
  e.stopPropagation()
  openMenu.value = null
  refOpen.value = !refOpen.value
}

function toggleMenu(key: Exclude<MenuKey, null>, e: MouseEvent) {
  e.stopPropagation()
  refOpen.value = false
  openMenu.value = openMenu.value === key ? null : key
}

function pickModel(id: string) {
  modelId.value = id
  openMenu.value = null
}

function pickRatio(v: string) {
  ratio.value = v
  openMenu.value = null
}

function pickResolution(v: string) {
  resolution.value = v
  openMenu.value = null
}

function pickDuration(v: number) {
  duration.value = v
  openMenu.value = null
}

function setRefMode(mode: RefMode) {
  refMode.value = mode
  openMenu.value = null
}

function triggerUpload(target: 'start' | 'end' | 'pool' = 'pool') {
  frameTarget.value = target
  fileInput.value?.click()
}

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files?.length) return

  for (const file of Array.from(files)) {
    const kind: MediaItem['kind'] = file.type.startsWith('video')
      ? 'video'
      : file.type.startsWith('audio')
        ? 'audio'
        : 'image'
    const item: MediaItem = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      url: URL.createObjectURL(file),
      kind,
    }

    if (frameTarget.value === 'start') {
      if (startFrame.value) URL.revokeObjectURL(startFrame.value.url)
      startFrame.value = item
    } else if (frameTarget.value === 'end') {
      if (endFrame.value) URL.revokeObjectURL(endFrame.value.url)
      endFrame.value = item
    } else if (refMode.value === 'single') {
      for (const old of singleItems.value) URL.revokeObjectURL(old.url)
      singleItems.value = kind === 'image' ? [item] : []
      if (kind !== 'image') URL.revokeObjectURL(item.url)
    } else {
      const c = counters.value
      if (kind === 'image' && c.images >= c.imageMax) {
        URL.revokeObjectURL(item.url)
        continue
      }
      if (kind === 'video' && c.videos >= c.videoMax) {
        URL.revokeObjectURL(item.url)
        continue
      }
      if (kind === 'audio' && c.audios >= c.audioMax) {
        URL.revokeObjectURL(item.url)
        continue
      }
      subjectItems.value.push(item)
    }
  }

  input.value = ''
}

function removePoolItem(id: string) {
  const list = refMode.value === 'single' ? singleItems : subjectItems
  const idx = list.value.findIndex((x) => x.id === id)
  if (idx < 0) return
  URL.revokeObjectURL(list.value[idx].url)
  list.value.splice(idx, 1)
}

function clearFrame(which: 'start' | 'end') {
  if (which === 'start' && startFrame.value) {
    URL.revokeObjectURL(startFrame.value.url)
    startFrame.value = null
  }
  if (which === 'end' && endFrame.value) {
    URL.revokeObjectURL(endFrame.value.url)
    endFrame.value = null
  }
}

function swapFrames() {
  const a = startFrame.value
  startFrame.value = endFrame.value
  endFrame.value = a
}

function revokeAll() {
  for (const x of subjectItems.value) URL.revokeObjectURL(x.url)
  for (const x of singleItems.value) URL.revokeObjectURL(x.url)
  if (startFrame.value) URL.revokeObjectURL(startFrame.value.url)
  if (endFrame.value) URL.revokeObjectURL(endFrame.value.url)
}

function onGenerate() {
  if (props.generating) return
  emit('generate', {
    modelId: modelId.value,
    ratio: ratio.value,
    resolution: resolution.value,
    duration: duration.value,
    audioVideo: audioVideo.value,
    refMode: refMode.value,
  })
}

function openAiModal() {
  aiOpen.value = true
  refOpen.value = false
  aiStatus.value = ''
}

function submitAi() {
  if (!aiPrompt.value.trim() || aiGenerating.value) return
  aiGenerating.value = true
  aiStatus.value = '正在生成…'
  window.setTimeout(() => {
    aiGenerating.value = false
    aiStatus.value = '已提交生成（模拟）'
  }, 900)
}
</script>

<template>
  <div class="sb-gen" @click="closeMenus">
    <input
      ref="fileInput"
      class="sb-gen-file"
      type="file"
      accept="image/*,video/*,audio/*"
      multiple
      @change="onFileChange"
    />

    <div class="sb-gen-bar">
      <div class="sb-gen-params">
        <!-- 参考资产入口：默认收起，点击弹出（可灵/即梦式紧凑交互） -->
        <div class="sb-ref-entry" @click.stop>
          <button
            type="button"
            class="sb-ref-trigger"
            :class="{ open: refOpen, active: refTotal > 0 }"
            :aria-expanded="refOpen"
            @click="toggleRefPanel"
          >
            <NavIcon name="assets" />
            <span>{{ refModeLabel }}</span>
            <em v-if="refTotal > 0" class="sb-ref-count-badge">{{ refTotal }}</em>
            <NavIcon name="chevronDown" />
          </button>

          <div v-if="previewThumbs.length && !refOpen" class="sb-ref-preview">
            <button
              v-for="item in previewThumbs"
              :key="item.id"
              type="button"
              class="sb-ref-preview-thumb"
              :title="item.name"
              @click="toggleRefPanel"
            >
              <img v-if="item.kind === 'image'" :src="item.url" :alt="item.name" />
              <NavIcon v-else :name="item.kind === 'video' ? 'produce' : 'voice'" />
            </button>
          </div>

          <div v-if="refOpen" class="sb-ref-pop" role="dialog" aria-label="参考资产">
            <div class="sb-ref">
              <div class="sb-ref-tabs" role="tablist" aria-label="参考模式">
                <button
                  type="button"
                  role="tab"
                  class="sb-ref-tab"
                  :class="{ active: refMode === 'subject' }"
                  :aria-selected="refMode === 'subject'"
                  @click="setRefMode('subject')"
                >
                  参考主体
                </button>
                <button
                  type="button"
                  role="tab"
                  class="sb-ref-tab"
                  :class="{ active: refMode === 'single' }"
                  :aria-selected="refMode === 'single'"
                  @click="setRefMode('single')"
                >
                  单图
                </button>
                <button
                  type="button"
                  role="tab"
                  class="sb-ref-tab"
                  :class="{ active: refMode === 'frames' }"
                  :aria-selected="refMode === 'frames'"
                  @click="setRefMode('frames')"
                >
                  首尾帧
                </button>
              </div>

              <div class="sb-ref-toolbar">
                <p class="sb-ref-counts">
                  <template v-if="refMode === 'frames' || refMode === 'single'">
                    图片 {{ counters.images }}/{{ counters.imageMax }}
                  </template>
                  <template v-else>
                    图片 {{ counters.images }}/{{ counters.imageMax }}
                    <span>视频 {{ counters.videos }}/{{ counters.videoMax }}</span>
                    <span>音频 {{ counters.audios }}/{{ counters.audioMax }}</span>
                  </template>
                </p>
                <div v-if="refMode !== 'frames'" class="sb-ref-actions">
                  <button type="button" class="sb-ref-btn" @click.stop="triggerUpload('pool')">
                    <NavIcon name="upload" />
                    上传
                  </button>
                  <button type="button" class="sb-ref-btn" @click.stop="openAiModal">
                    <NavIcon name="sparkle" />
                    AI 生图
                  </button>
                </div>
              </div>

              <div v-if="refMode === 'frames'" class="sb-frames">
                <button
                  type="button"
                  class="sb-frame-slot"
                  :class="{ filled: !!startFrame }"
                  @click="triggerUpload('start')"
                >
                  <template v-if="startFrame">
                    <img :src="startFrame.url" :alt="startFrame.name" />
                    <span class="sb-frame-clear" title="移除" @click.stop="clearFrame('start')">×</span>
                  </template>
                  <template v-else>
                    <NavIcon name="upload" />
                    <span>首帧</span>
                  </template>
                </button>

                <button type="button" class="sb-frame-swap" title="交换首尾帧" @click="swapFrames">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M7 8h11l-2.5-2.5M17 16H6l2.5 2.5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  class="sb-frame-slot"
                  :class="{ filled: !!endFrame }"
                  @click="triggerUpload('end')"
                >
                  <template v-if="endFrame">
                    <img :src="endFrame.url" :alt="endFrame.name" />
                    <span class="sb-frame-clear" title="移除" @click.stop="clearFrame('end')">×</span>
                  </template>
                  <template v-else>
                    <NavIcon name="upload" />
                    <span>尾帧</span>
                  </template>
                </button>
              </div>

              <div v-else class="sb-ref-body">
                <div v-if="poolItems.length" class="sb-ref-grid">
                  <div v-for="item in poolItems" :key="item.id" class="sb-ref-thumb">
                    <img v-if="item.kind === 'image'" :src="item.url" :alt="item.name" />
                    <div v-else class="sb-ref-thumb-ph">
                      <NavIcon :name="item.kind === 'video' ? 'produce' : 'voice'" />
                      <small>{{ item.kind === 'video' ? '视频' : '音频' }}</small>
                    </div>
                    <button
                      type="button"
                      class="sb-ref-thumb-x"
                      title="移除"
                      @click="removePoolItem(item.id)"
                    >
                      ×
                    </button>
                  </div>
                  <button
                    v-if="refMode === 'subject'"
                    type="button"
                    class="sb-ref-thumb add"
                    @click="triggerUpload('pool')"
                  >
                    <NavIcon name="plus" />
                  </button>
                </div>
                <p v-else class="sb-ref-empty">暂无对应资产，点击上方上传</p>
              </div>
            </div>
          </div>
        </div>

        <div class="sb-gen-select" @click.stop>
          <button type="button" class="sb-gen-select-btn" @click="toggleMenu('model', $event)">
            <span>{{ modelLabel }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'model'" class="sb-gen-menu sb-gen-menu-wide">
            <button
              v-for="m in videoModels"
              :key="m.id"
              type="button"
              class="sb-gen-menu-item"
              :class="{ active: modelId === m.id }"
              @click="pickModel(m.id)"
            >
              <span class="sb-gen-menu-main">
                <strong>{{ m.label }}</strong>
                <span v-if="m.badge" class="sb-gen-badge" :class="m.badgeTone">{{ m.badge }}</span>
              </span>
              <small v-if="m.desc">{{ m.desc }}</small>
            </button>
          </div>
        </div>

        <div class="sb-gen-select" @click.stop>
          <button type="button" class="sb-gen-select-btn" @click="toggleMenu('ratio', $event)">
            <span>{{ ratio }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'ratio'" class="sb-gen-menu">
            <button
              v-for="r in ratios"
              :key="r"
              type="button"
              class="sb-gen-menu-item"
              :class="{ active: ratio === r }"
              @click="pickRatio(r)"
            >
              {{ r }}
            </button>
          </div>
        </div>

        <div class="sb-gen-select" @click.stop>
          <button
            type="button"
            class="sb-gen-select-btn"
            @click="toggleMenu('resolution', $event)"
          >
            <span>{{ resolution }}</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'resolution'" class="sb-gen-menu">
            <button
              v-for="r in resolutions"
              :key="r"
              type="button"
              class="sb-gen-menu-item"
              :class="{ active: resolution === r }"
              @click="pickResolution(r)"
            >
              {{ r }}
            </button>
          </div>
        </div>

        <div class="sb-gen-select" @click.stop>
          <button type="button" class="sb-gen-select-btn" @click="toggleMenu('duration', $event)">
            <span>{{ duration }}s</span>
            <NavIcon name="chevronDown" />
          </button>
          <div v-if="openMenu === 'duration'" class="sb-gen-menu">
            <button
              v-for="d in durationPresets"
              :key="d"
              type="button"
              class="sb-gen-menu-item"
              :class="{ active: duration === d }"
              @click="pickDuration(d)"
            >
              {{ d }}s
            </button>
          </div>
        </div>

        <label class="sb-gen-toggle" title="音画直出">
          <span>音画直出</span>
          <input v-model="audioVideo" type="checkbox" />
          <i class="sb-gen-switch" aria-hidden="true" />
        </label>
      </div>

      <button
        type="button"
        class="sb-gen-cta"
        :disabled="generating"
        @click="onGenerate"
      >
        <span>{{ generating ? '生成中…' : '生成视频' }}</span>
        <span class="sb-gen-credit">
          <NavIcon name="sparkle" />
          {{ creditCost }}
        </span>
      </button>
    </div>

    <Teleport to="body">
      <div v-if="aiOpen" class="sb-ai-mask" @click.self="aiOpen = false">
        <div class="sb-ai-panel" role="dialog" aria-modal="true" aria-labelledby="sb-ai-title">
          <header class="sb-ai-head">
            <h3 id="sb-ai-title">AI 生图</h3>
            <button type="button" class="project-modal-close" title="关闭" @click="aiOpen = false">
              ×
            </button>
          </header>

          <div class="sb-ai-body">
            <section class="sb-ai-main">
              <div class="sb-ai-toolbar">
                <div class="sb-ai-title-row">
                  <strong>图片提示词</strong>
                  <span class="sb-ai-running">执行中: 0</span>
                </div>
                <div class="sb-ai-controls">
                  <button type="button" class="sb-ai-icon-btn" title="重置" @click="aiPrompt = ''">
                    <NavIcon name="rotate" />
                  </button>
                  <span class="sb-ai-chip">{{ aiModel }}</span>
                  <span class="sb-ai-chip">{{ aiRatio }}</span>
                  <span class="sb-ai-chip">{{ aiRes }}</span>
                  <span class="sb-ai-chip">x{{ aiCount }}</span>
                  <button
                    type="button"
                    class="sb-ai-gen"
                    :disabled="aiGenerating || !aiPrompt.trim()"
                    @click="submitAi"
                  >
                    生成图片
                    <span class="sb-gen-credit">
                      <NavIcon name="sparkle" />
                      5
                    </span>
                  </button>
                </div>
              </div>

              <div class="sb-ai-prompt-box">
                <textarea
                  v-model="aiPrompt"
                  rows="5"
                  placeholder="请输入图片提示词"
                />
                <span class="sb-ai-expand" title="展开">
                  <NavIcon name="expand" />
                </span>
              </div>

              <div class="sb-ai-results">
                <h4>图片结果</h4>
                <p class="sb-ref-empty">{{ aiStatus || '暂无图片结果' }}</p>
              </div>
            </section>

            <aside class="sb-ai-side">
              <div class="sb-ai-side-block">
                <div class="sb-ai-side-head">
                  <span>参考图 图片 0/8</span>
                  <button type="button" class="sb-ref-btn" @click="triggerUpload('pool')">
                    <NavIcon name="upload" />
                    上传
                  </button>
                </div>
                <p class="sb-ref-empty">暂无对应资产</p>
              </div>
              <div class="sb-ai-side-block">
                <div class="sb-ai-side-head">
                  <span>本集资产</span>
                  <button type="button" class="sb-ref-btn">
                    <NavIcon name="plus" />
                    添加
                  </button>
                </div>
                <p class="sb-ref-empty">暂无本集资产</p>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

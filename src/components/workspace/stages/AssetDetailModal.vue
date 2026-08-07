<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { episodeAssetService } from '@/api'
import type { AssetGenTaskId, EpisodeAssetItem } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

/** 资产编辑弹窗 — PicCut AI 分栏布局（编辑已有 / 新建） */
const props = defineProps<{
  asset: EpisodeAssetItem
  episodeName: string
  /** edit：已有资产；create：新建，名称与描述可填 */
  mode?: 'edit' | 'create'
}>()

const emit = defineEmits<{
  close: []
  created: [item: EpisodeAssetItem]
}>()

const isCreate = computed(() => props.mode === 'create')

const styles = episodeAssetService.getStyles()
const models = episodeAssetService.getModels()
const ratios = episodeAssetService.getRatios()

const loading = ref(true)
const generating = ref(false)
const statusMsg = ref('')
const activeTask = ref<AssetGenTaskId | null>(null)

const assetName = ref('')
const assetDesc = ref('')
const lookTitle = ref('')
const episodeLabel = ref('')
const prompt = ref('')
const styleId = ref('wuxia_photo')
const customStyle = ref('')
const modelId = ref('anycook')
const ratioId = ref('9_16_3k')
const genCount = ref(1)

const openMenu = ref<'model' | 'ratio' | null>(null)
const stylePickerOpen = ref(false)

const isCustomStyle = computed(() => styles.find((s) => s.id === styleId.value)?.custom === true)

const styleLabel = computed(() => {
  if (isCustomStyle.value && customStyle.value.trim()) return customStyle.value.trim()
  return styles.find((s) => s.id === styleId.value)?.label ?? '选择风格'
})

const selectedStyle = computed(() => styles.find((s) => s.id === styleId.value) ?? null)

const modelLabel = computed(() => models.find((m) => m.id === modelId.value)?.label ?? '模型')
const ratioLabel = computed(() => ratios.find((r) => r.id === ratioId.value)?.label ?? '比例')

const categoryLabel = computed(() => {
  if (props.asset.category === 'scene') return '场景'
  if (props.asset.category === 'prop') return '道具'
  if (props.asset.category === 'image') return '图片'
  if (props.asset.category === 'audio') return '音频'
  if (props.asset.category === 'video') return '视频'
  return '角色'
})

const characterTasks: { id: AssetGenTaskId; label: string; icon: string }[] = [
  { id: 'three_view', label: '三视图', icon: 'threeView' },
  { id: 'closeup', label: '特写图', icon: 'closeup' },
  { id: 'expr_grid', label: '表情九宫格', icon: 'grid9' },
]

const sceneTasks: { id: AssetGenTaskId; label: string; icon: string }[] = [
  { id: 'panorama', label: '全景图', icon: 'panorama' },
]

const propTasks: { id: AssetGenTaskId; label: string; icon: string }[] = [
  { id: 'three_view', label: '三视图', icon: 'threeView' },
  { id: 'closeup', label: '特写图', icon: 'closeup' },
]

const genTasks = computed(() => {
  if (props.asset.category === 'scene') return sceneTasks
  if (props.asset.category === 'prop') return propTasks
  if (
    props.asset.category === 'image' ||
    props.asset.category === 'audio' ||
    props.asset.category === 'video'
  ) {
    return []
  }
  return characterTasks
})

const refFileInput = ref<HTMLInputElement | null>(null)
const refImages = ref<{ id: string; name: string; url: string }[]>([])

const thumbRatio = computed(() => {
  if (props.asset.category === 'character') return '3 / 4'
  if (props.asset.category === 'prop') return '1 / 1'
  return '16 / 9'
})

const phIcon = computed(() => {
  if (props.asset.category === 'scene') return 'landscape'
  if (props.asset.category === 'prop') return 'star'
  if (props.asset.category === 'image') return 'imageFrame'
  if (props.asset.category === 'audio') return 'waveform'
  if (props.asset.category === 'video') return 'videoPlay'
  return 'user'
})

watch(
  () => props.asset.id,
  () => {
    void loadDetail()
  },
)

onMounted(() => {
  document.body.style.overflow = 'hidden'
  void loadDetail()
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
  clearRefImages()
})

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (stylePickerOpen.value) {
    stylePickerOpen.value = false
    return
  }
  emit('close')
}

async function loadDetail() {
  statusMsg.value = ''
  openMenu.value = null
  stylePickerOpen.value = false
  activeTask.value = null
  clearRefImages()

  if (isCreate.value) {
    loading.value = false
    assetName.value = ''
    assetDesc.value = ''
    lookTitle.value = ''
    episodeLabel.value = `出现集数：${props.episodeName}`
    prompt.value = ''
    styleId.value = 'wuxia_photo'
    modelId.value = 'anycook'
    ratioId.value =
      props.asset.category === 'character'
        ? '9_16_3k'
        : props.asset.category === 'prop'
          ? '1_1_2k'
          : '16_9_3k'
    customStyle.value = ''
    return
  }

  loading.value = true
  try {
    const detail = await episodeAssetService.getEditorDetail(props.asset, props.episodeName)
    assetName.value = props.asset.name
    assetDesc.value = detail.lookTitle
    lookTitle.value = detail.lookTitle
    episodeLabel.value = detail.episodeLabel
    prompt.value = detail.prompt
    styleId.value = detail.styleId
    modelId.value = detail.modelId
    ratioId.value = detail.ratioId
    customStyle.value = ''
  } finally {
    loading.value = false
  }
}

function toggleMenu(menu: 'model' | 'ratio') {
  openMenu.value = openMenu.value === menu ? null : menu
}

function openStylePicker() {
  openMenu.value = null
  stylePickerOpen.value = true
}

function pickStyle(id: string) {
  styleId.value = id
  stylePickerOpen.value = false
  if (!styles.find((s) => s.id === id)?.custom) customStyle.value = ''
}

function pickModel(id: string) {
  modelId.value = id
  openMenu.value = null
}

function pickRatio(id: string) {
  ratioId.value = id
  openMenu.value = null
}

function bumpCount() {
  genCount.value = genCount.value >= 4 ? 1 : genCount.value + 1
}

function selectTask(task: AssetGenTaskId) {
  activeTask.value = activeTask.value === task ? null : task
}

function openRefPicker() {
  refFileInput.value?.click()
}

function onRefFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue
    const url = URL.createObjectURL(file)
    refImages.value.push({
      id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      url,
    })
  }
  input.value = ''
}

function removeRef(id: string) {
  const idx = refImages.value.findIndex((r) => r.id === id)
  if (idx < 0) return
  URL.revokeObjectURL(refImages.value[idx].url)
  refImages.value.splice(idx, 1)
}

function clearRefImages() {
  for (const img of refImages.value) URL.revokeObjectURL(img.url)
  refImages.value = []
}

async function submit(task?: AssetGenTaskId) {
  if (isCreate.value && !assetName.value.trim()) {
    statusMsg.value = `请填写${categoryLabel.value}名称`
    return
  }
  if (!prompt.value.trim() || generating.value) return
  if (isCustomStyle.value && !customStyle.value.trim()) {
    statusMsg.value = '请填写自定义风格描述'
    return
  }
  const useTask = task ?? activeTask.value ?? undefined
  generating.value = true
  statusMsg.value = useTask ? `正在生成「${labelOfTask(useTask)}」…` : '正在生成…'
  try {
    await episodeAssetService.generate({
      assetId: props.asset.id,
      task: useTask,
      prompt: prompt.value.trim(),
      styleId: styleId.value,
      customStyle: isCustomStyle.value ? customStyle.value.trim() : undefined,
      modelId: modelId.value,
      ratioId: ratioId.value,
      count: genCount.value,
    })
    if (isCreate.value) {
      const item: EpisodeAssetItem = {
        id: props.asset.id,
        name: assetName.value.trim(),
        category: props.asset.category,
        cover: null,
        lookCount: 0,
        pendingCount: 1,
      }
      emit('created', item)
      statusMsg.value = '已创建并提交生成（模拟）'
    } else {
      statusMsg.value = refImages.value.length
        ? `已提交生成（模拟，含 ${refImages.value.length} 张参考图）`
        : '已提交生成（模拟）'
    }
  } catch (err) {
    statusMsg.value = err instanceof Error ? err.message : '生成失败'
  } finally {
    generating.value = false
  }
}

function labelOfTask(task: AssetGenTaskId) {
  return genTasks.value.find((t) => t.id === task)?.label ?? task
}

function onMaskClick(e: MouseEvent) {
  if (e.target === e.currentTarget) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div class="aam-mask" role="dialog" aria-modal="true" @click="onMaskClick">
      <div class="aam-panel" @click="openMenu = null">
        <header class="aam-head">
          <div class="aam-head-main">
            <p class="aam-eyebrow">
              {{ isCreate ? `新建${categoryLabel}` : categoryLabel }} · {{ episodeName }}
            </p>
            <template v-if="isCreate">
              <input
                v-model="assetName"
                type="text"
                class="aam-name-input"
                :placeholder="`${categoryLabel}名称`"
                maxlength="40"
              />
              <textarea
                v-model="assetDesc"
                class="aam-desc-input"
                rows="2"
                :placeholder="`${categoryLabel}描述（可选）`"
                maxlength="200"
              />
            </template>
            <template v-else>
              <h2>{{ asset.name }}</h2>
              <p class="aam-sub">{{ loading ? '正在加载 AI 描述…' : lookTitle }}</p>
            </template>
          </div>
          <div class="aam-head-actions">
            <span v-if="asset.badge" class="aam-badge">{{ asset.badge }}</span>
            <button type="button" class="project-modal-close" title="关闭" @click="emit('close')">
              ×
            </button>
          </div>
        </header>

        <div class="aam-body">
          <!-- 左：预览 -->
          <aside class="aam-preview">
            <div class="aam-preview-frame" :style="{ aspectRatio: thumbRatio }">
              <img v-if="asset.cover" :src="asset.cover" :alt="asset.name" />
              <div v-else class="aam-preview-ph">
                <NavIcon :name="phIcon" />
                <span>待生成设定图</span>
              </div>
            </div>
            <p class="aam-preview-meta">{{ episodeLabel }}</p>
          </aside>

          <!-- 右：参数 -->
          <section class="aam-editor" @click.stop>
            <div v-if="genTasks.length" class="aam-field">
              <label>生成类型</label>
              <div class="aam-chips">
                <button
                  v-for="task in genTasks"
                  :key="task.id"
                  type="button"
                  class="aam-chip"
                  :class="{ active: activeTask === task.id }"
                  :disabled="generating || loading"
                  @click="selectTask(task.id)"
                >
                  <NavIcon :name="task.icon" />
                  {{ task.label }}
                </button>
              </div>
            </div>

            <div class="aam-field aam-field-grow">
              <label>提示词描述</label>
              <div class="aam-prompt-box">
                <textarea
                  v-model="prompt"
                  class="aam-prompt"
                  placeholder="AI 生成的提示词会显示在这里，可直接编辑…"
                  :disabled="loading"
                />
                <div class="aam-prompt-tools">
                  <input
                    ref="refFileInput"
                    type="file"
                    accept="image/*"
                    multiple
                    class="aam-file-input"
                    @change="onRefFiles"
                  />
                  <div v-if="refImages.length" class="aam-refs">
                    <div v-for="img in refImages" :key="img.id" class="aam-ref">
                      <img :src="img.url" :alt="img.name" />
                      <button
                        type="button"
                        class="aam-ref-remove"
                        title="移除参考图"
                        @click="removeRef(img.id)"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="aam-ref-add"
                    title="上传参考图"
                    :disabled="loading"
                    @click="openRefPicker"
                  >
                    <NavIcon name="plus" />
                  </button>
                </div>
              </div>
            </div>

            <div class="aam-field" v-if="isCustomStyle">
              <label>自定义风格</label>
              <input
                v-model="customStyle"
                type="text"
                class="aam-input"
                placeholder="用文字描述风格，例如：水墨飘逸、赛博霓虹…"
              />
            </div>

            <div class="aam-params">
              <div class="aam-field">
                <label>风格</label>
                <button type="button" class="aam-style-trigger" @click.stop="openStylePicker">
                  <span
                    v-if="selectedStyle?.cover"
                    class="aam-style-trigger-thumb"
                    :style="{ backgroundImage: `url(${selectedStyle.cover})` }"
                  />
                  <span v-else class="aam-style-trigger-ph">
                    <NavIcon name="wand" />
                  </span>
                  <span class="aam-style-trigger-text">
                    <strong>{{ styleLabel }}</strong>
                    <small>{{ selectedStyle?.desc || '点击选择风格' }}</small>
                  </span>
                  <NavIcon name="chevronDown" />
                </button>
              </div>

              <div class="aam-field">
                <label>模型</label>
                <div class="aam-select">
                  <button type="button" class="aam-select-btn" @click.stop="toggleMenu('model')">
                    <span>{{ modelLabel }}</span>
                    <NavIcon name="chevronDown" />
                  </button>
                  <div v-if="openMenu === 'model'" class="aam-menu">
                    <button
                      v-for="m in models"
                      :key="m.id"
                      type="button"
                      class="aam-menu-item"
                      :class="{ active: modelId === m.id }"
                      @click="pickModel(m.id)"
                    >
                      {{ m.label }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="aam-field">
                <label>比例</label>
                <div class="aam-select">
                  <button type="button" class="aam-select-btn" @click.stop="toggleMenu('ratio')">
                    <span>{{ ratioLabel }}</span>
                    <NavIcon name="chevronDown" />
                  </button>
                  <div v-if="openMenu === 'ratio'" class="aam-menu">
                    <button
                      v-for="r in ratios"
                      :key="r.id"
                      type="button"
                      class="aam-menu-item"
                      :class="{ active: ratioId === r.id }"
                      @click="pickRatio(r.id)"
                    >
                      {{ r.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <p v-if="statusMsg" class="aam-status">{{ statusMsg }}</p>
          </section>
        </div>

        <footer class="aam-foot">
          <button type="button" class="asset-btn" @click="emit('close')">取消</button>
          <div class="aam-foot-right">
            <button type="button" class="aam-count" title="生成数量" @click="bumpCount">
              ×{{ genCount }}
            </button>
            <button
              type="button"
              class="asset-btn primary"
              :disabled="generating || loading || !prompt.trim() || (isCreate && !assetName.trim())"
              @click="submit()"
            >
              {{
                generating
                  ? '生成中…'
                  : activeTask
                    ? `生成${labelOfTask(activeTask)}`
                    : isCreate
                      ? '创建并生成'
                      : '开始生成'
              }}
            </button>
          </div>
        </footer>
      </div>

      <!-- 风格图文选择弹窗 -->
      <div
        v-if="stylePickerOpen"
        class="aam-style-mask"
        @click.self="stylePickerOpen = false"
      >
        <div class="aam-style-panel" role="dialog" aria-modal="true" aria-labelledby="aam-style-title">
          <header class="aam-style-head">
            <h3 id="aam-style-title">选择风格</h3>
            <button
              type="button"
              class="project-modal-close"
              title="关闭"
              @click="stylePickerOpen = false"
            >
              ×
            </button>
          </header>
          <div class="aam-style-grid">
            <button
              v-for="s in styles"
              :key="s.id"
              type="button"
              class="aam-style-card"
              :class="{ active: styleId === s.id, custom: s.custom }"
              @click="pickStyle(s.id)"
            >
              <div class="aam-style-cover">
                <img v-if="s.cover" :src="s.cover" :alt="s.label" />
                <div v-else class="aam-style-cover-ph">
                  <NavIcon name="pencil" />
                </div>
                <span v-if="styleId === s.id" class="aam-style-check">
                  <NavIcon name="check" />
                </span>
              </div>
              <div class="aam-style-info">
                <strong>{{ s.label }}</strong>
                <small>{{ s.desc }}</small>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

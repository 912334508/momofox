<script setup lang="ts">
/**
 * 画布编辑栏 · 引用素材弹窗
 * 顶栏：当前画布 / 当前项目 / 资产库
 * 分类：角色 / 场景 / 道具 / 其他素材（图·视频·音频）
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'
import {
  listCanvasMentionAssets,
  mentionAssetIcon,
  searchCanvasMentionAssets,
  type CanvasMentionAsset,
  type CanvasMentionCategory,
  type CanvasMentionMediaKind,
  type CanvasMentionScope,
} from '@/data/mock/canvas-ref-mention'

const props = defineProps<{
  open: boolean
  /** 锚定按钮的屏幕矩形，用于定位 */
  anchorRect?: DOMRect | null
  /** 打开时 / 输入中同步的搜索关键词（@ 后文字） */
  seedQuery?: string
  /** 是否自动聚焦搜索框，从输入框 @ 唤起时关避免抢焦点 */
  autoFocusSearch?: boolean
}>()

const emit = defineEmits<{
  close: []
  select: [asset: CanvasMentionAsset]
}>()

const { t } = useI18n()

const SCOPES: readonly CanvasMentionScope[] = ['canvas', 'project', 'library']
const CATEGORIES: readonly CanvasMentionCategory[] = [
  'character',
  'scene',
  'prop',
  'other',
]
const MEDIA_KINDS: readonly CanvasMentionMediaKind[] = ['image', 'video', 'audio']

const scope = ref<CanvasMentionScope>('canvas')
const category = ref<CanvasMentionCategory>('character')
const mediaKind = ref<CanvasMentionMediaKind>('image')
const query = ref('')
const previewId = ref<string | null>(null)
const rootEl = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)

const isSearching = computed(() => !!query.value.trim())

const scopedItems = computed(() =>
  listCanvasMentionAssets(
    scope.value,
    category.value,
    category.value === 'other' ? mediaKind.value : undefined,
  ),
)

/** 有关键词时搜全部来源与分类；否则只展示当前 Tab */
const items = computed(() => {
  if (isSearching.value) return searchCanvasMentionAssets(query.value)
  return scopedItems.value
})

const previewAsset = computed(() => {
  const id = previewId.value
  if (id) {
    const hit = items.value.find((a) => a.id === id)
    if (hit) return hit
  }
  return items.value[0] ?? null
})

function assetMetaLine(asset: CanvasMentionAsset) {
  const parts = [
    t(`canvas.refMention.scopes.${asset.scope}`),
    t(`canvas.refMention.categories.${asset.category}`),
  ]
  if (asset.category === 'other' && asset.mediaKind) {
    parts.push(t(`canvas.refMention.media.${asset.mediaKind}`))
  }
  if (asset.subtitle) parts.push(asset.subtitle)
  return parts.join(' · ')
}

const emptyText = computed(() =>
  isSearching.value
    ? t('canvas.refMention.noMatch')
    : t('canvas.refMention.empty'),
)

const POP_HEIGHT = 360
const POP_WIDTH = 460

const popStyle = computed(() => {
  const r = props.anchorRect
  const height = POP_HEIGHT
  if (!r) {
    return {
      bottom: '80px',
      left: '24px',
      height: `${height}px`,
    } as Record<string, string>
  }
  const gap = 8
  const spaceBelow = window.innerHeight - r.bottom - gap
  const placeAbove = spaceBelow < height && r.top > spaceBelow
  const left = Math.max(8, Math.min(r.left, window.innerWidth - POP_WIDTH - 8))
  if (placeAbove) {
    return {
      left: `${left}px`,
      bottom: `${window.innerHeight - r.top + gap}px`,
      top: 'auto',
      height: `${height}px`,
    }
  }
  return {
    left: `${left}px`,
    top: `${r.bottom + gap}px`,
    bottom: 'auto',
    height: `${height}px`,
  }
})

function syncPreview() {
  previewId.value = items.value[0]?.id ?? null
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    scope.value = 'canvas'
    category.value = 'character'
    mediaKind.value = 'image'
    query.value = props.seedQuery || ''
    previewId.value = null
    void nextTick(() => {
      syncPreview()
      if (props.autoFocusSearch !== false) searchInput.value?.focus()
    })
  },
)

watch(
  () => props.seedQuery,
  (seed) => {
    if (!props.open) return
    query.value = seed || ''
  },
)

watch([scope, category, mediaKind, query], () => {
  syncPreview()
})

function onSelect(asset: CanvasMentionAsset) {
  emit('select', asset)
  emit('close')
}

function onDocPointerDown(ev: PointerEvent) {
  if (!props.open) return
  const target = ev.target as Node
  if (rootEl.value?.contains(target)) return
  // 点在打开按钮 / 提示词输入上时不立刻关掉（@ 输入中）
  if ((target as HTMLElement).closest?.('[data-ff-mention-trigger], [data-ff-mention-prompt]')) {
    return
  }
  emit('close')
}

function onKeydown(ev: KeyboardEvent) {
  if (!props.open) return
  if (ev.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      document.addEventListener('pointerdown', onDocPointerDown, true)
      document.addEventListener('keydown', onKeydown)
    } else {
      document.removeEventListener('pointerdown', onDocPointerDown, true)
      document.removeEventListener('keydown', onKeydown)
    }
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="rootEl"
      class="ff-mention-pop nodrag nopan nowheel"
      role="dialog"
      :aria-label="t('canvas.refMention.title')"
      :style="popStyle"
      @mousedown.stop
      @wheel.stop
    >
      <div class="ff-mention-main">
        <!-- 来源 Tab：搜索中禁用，避免误以为还在筛选当前 Tab -->
        <div class="ff-mention-scopes" role="tablist" :class="{ disabled: isSearching }">
          <button
            v-for="s in SCOPES"
            :key="s"
            type="button"
            role="tab"
            class="ff-mention-scope"
            :class="{ active: !isSearching && scope === s }"
            :aria-selected="!isSearching && scope === s"
            :disabled="isSearching"
            @click="scope = s"
          >
            {{ t(`canvas.refMention.scopes.${s}`) }}
          </button>
        </div>

        <!-- 分类 -->
        <div class="ff-mention-cats" role="tablist" :class="{ disabled: isSearching }">
          <button
            v-for="c in CATEGORIES"
            :key="c"
            type="button"
            role="tab"
            class="ff-mention-cat"
            :class="{ active: !isSearching && category === c }"
            :aria-selected="!isSearching && category === c"
            :disabled="isSearching"
            @click="category = c"
          >
            {{ t(`canvas.refMention.categories.${c}`) }}
          </button>
        </div>

        <!-- 其他素材子类 -->
        <div
          v-if="!isSearching && category === 'other'"
          class="ff-mention-media"
          role="tablist"
        >
          <button
            v-for="m in MEDIA_KINDS"
            :key="m"
            type="button"
            role="tab"
            class="ff-mention-media-tab"
            :class="{ active: mediaKind === m }"
            :aria-selected="mediaKind === m"
            @click="mediaKind = m"
          >
            {{ t(`canvas.refMention.media.${m}`) }}
          </button>
        </div>

        <p v-if="isSearching" class="ff-mention-search-hint">
          {{ t('canvas.refMention.searchAllHint', { n: items.length }) }}
        </p>

        <div class="ff-mention-search">
          <NavIcon name="search" />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            class="ff-mention-search-input"
            autocomplete="off"
            :placeholder="t('canvas.refMention.searchPlaceholder')"
            :aria-label="t('canvas.refMention.searchPlaceholder')"
            @keydown.esc.stop.prevent="query ? (query = '') : emit('close')"
          />
          <button
            v-if="query"
            type="button"
            class="ff-mention-search-clear"
            :title="t('common.close')"
            @click="query = ''"
          >
            ×
          </button>
        </div>

        <div class="ff-mention-scroll">
          <button
            v-for="asset in items"
            :key="asset.id"
            type="button"
            class="ff-mention-item"
            :class="{ active: previewAsset?.id === asset.id }"
            @mouseenter="previewId = asset.id"
            @click="onSelect(asset)"
          >
            <span class="ff-mention-avatar">
              <img v-if="asset.thumb" :src="asset.thumb" :alt="asset.name" />
              <NavIcon v-else :name="mentionAssetIcon(asset)" />
            </span>
            <span class="ff-mention-text">
              <strong>{{ asset.name }}</strong>
              <small v-if="isSearching">{{ assetMetaLine(asset) }}</small>
              <small v-else-if="asset.subtitle">{{ asset.subtitle }}</small>
            </span>
          </button>
          <p v-if="!items.length" class="ff-mention-empty">
            {{ emptyText }}
          </p>
        </div>
      </div>

      <div v-if="previewAsset" class="ff-mention-preview">
        <img
          v-if="previewAsset.thumb"
          :src="previewAsset.thumb"
          :alt="previewAsset.name"
        />
        <div v-else class="ff-mention-preview-ph">
          <NavIcon :name="mentionAssetIcon(previewAsset)" />
        </div>
        <span>{{ previewAsset.name }}</span>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ff-mention-pop {
  position: fixed;
  z-index: 1400;
  display: flex;
  width: min(460px, calc(100vw - 16px));
  height: 360px;
  border-radius: 16px;
  border: 1px solid #e4e4e7;
  background: #fff;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.16);
  overflow: hidden;
  box-sizing: border-box;
}
:root[data-theme='dark'] .ff-mention-pop {
  border-color: #4b5568;
  background: #1e2330;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
}
.ff-mention-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-right: 1px solid #e4e4e7;
}
:root[data-theme='dark'] .ff-mention-main {
  border-right-color: #3f4654;
}
.ff-mention-scopes {
  display: flex;
  gap: 4px;
  padding: 10px 10px 6px;
  flex-shrink: 0;
}
.ff-mention-scope {
  flex: 1;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.ff-mention-scope:hover {
  background: #f4f4f5;
  color: #3f3f46;
}
.ff-mention-scope.active {
  background: #f4f4f5;
  color: #18181b;
}
.ff-mention-scopes.disabled .ff-mention-scope,
.ff-mention-cats.disabled .ff-mention-cat {
  opacity: 0.4;
  cursor: not-allowed;
}
.ff-mention-search-hint {
  margin: 0 10px 6px;
  flex-shrink: 0;
  font-size: 11px;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-scope {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-scope:hover,
:root[data-theme='dark'] .ff-mention-scope.active {
  background: #2a3140;
  color: #f4f4f5;
}
.ff-mention-cats {
  display: flex;
  gap: 2px;
  padding: 0 10px 8px;
  flex-shrink: 0;
  overflow-x: auto;
}
.ff-mention-cat {
  height: 28px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.ff-mention-cat:hover {
  background: #f4f4f5;
}
.ff-mention-cat.active {
  background: #18181b;
  color: #fff;
}
:root[data-theme='dark'] .ff-mention-cat:hover {
  background: #2a3140;
}
:root[data-theme='dark'] .ff-mention-cat.active {
  background: var(--primary);
  color: var(--primary-fg);
}
.ff-mention-media {
  display: flex;
  gap: 6px;
  padding: 0 10px 8px;
  flex-shrink: 0;
}
.ff-mention-media-tab {
  height: 26px;
  padding: 0 10px;
  border: 1px solid #e4e4e7;
  border-radius: 8px;
  background: transparent;
  color: #52525b;
  font-size: 11px;
  cursor: pointer;
}
.ff-mention-media-tab.active {
  border-color: #a5b4fc;
  background: #eef2ff;
  color: #4338ca;
}
:root[data-theme='dark'] .ff-mention-media-tab {
  border-color: #3f4654;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-media-tab.active {
  border-color: var(--primary);
  background: rgba(99, 102, 241, 0.18);
  color: #c7d2fe;
}
.ff-mention-search {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 10px 8px;
  padding: 0 10px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 10px;
  border: 1px solid #e4e4e7;
  background: #fafafa;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-search {
  border-color: #3f4654;
  background: #171b24;
  color: #71717a;
}
.ff-mention-search :deep(.icon) {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  display: inline-flex;
}
.ff-mention-search :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.ff-mention-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: #18181b;
  font: inherit;
  font-size: 12px;
}
.ff-mention-search-input::placeholder {
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-search-input {
  color: #f4f4f5;
}
.ff-mention-search-input::-webkit-search-cancel-button {
  display: none;
}
.ff-mention-search-clear {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #a1a1aa;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}
.ff-mention-search-clear:hover {
  background: #e4e4e7;
  color: #3f3f46;
}
:root[data-theme='dark'] .ff-mention-search-clear:hover {
  background: #2a3140;
  color: #e4e4e7;
}
.ff-mention-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0 8px 10px;
}
.ff-mention-empty {
  margin: 0;
  height: 100%;
  min-height: 120px;
  display: grid;
  place-items: center;
  text-align: center;
  font-size: 12px;
  color: #a1a1aa;
}
.ff-mention-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ff-mention-item:hover,
.ff-mention-item.active {
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-mention-item:hover,
:root[data-theme='dark'] .ff-mention-item.active {
  background: #2a3140;
}
.ff-mention-avatar {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  overflow: hidden;
  flex-shrink: 0;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
  display: grid;
  place-items: center;
  color: #a1a1aa;
}
:root[data-theme='dark'] .ff-mention-avatar {
  background: #2a3140;
  border-color: #3f4654;
}
.ff-mention-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ff-mention-avatar :deep(.icon) {
  width: 16px;
  height: 16px;
  display: inline-flex;
}
.ff-mention-avatar :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
}
.ff-mention-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ff-mention-text strong {
  font-size: 13px;
  font-weight: 600;
  color: #18181b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ff-mention-text small {
  font-size: 11px;
  color: #a1a1aa;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:root[data-theme='dark'] .ff-mention-text strong {
  color: #f4f4f5;
}
.ff-mention-preview {
  width: 148px;
  flex-shrink: 0;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  background: #fafafa;
}
:root[data-theme='dark'] .ff-mention-preview {
  background: #171b24;
}
.ff-mention-preview img,
.ff-mention-preview-ph {
  width: 120px;
  height: 120px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid #e4e4e7;
  background: #f4f4f5;
}
:root[data-theme='dark'] .ff-mention-preview img,
:root[data-theme='dark'] .ff-mention-preview-ph {
  border-color: #3f4654;
  background: #2a3140;
}
.ff-mention-preview-ph {
  display: grid;
  place-items: center;
  color: #a1a1aa;
}
.ff-mention-preview-ph :deep(.icon) {
  width: 32px;
  height: 32px;
  display: inline-flex;
}
.ff-mention-preview-ph :deep(svg) {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
}
.ff-mention-preview > span {
  max-width: 120px;
  font-size: 12px;
  font-weight: 600;
  color: #3f3f46;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:root[data-theme='dark'] .ff-mention-preview > span {
  color: #e4e4e7;
}
</style>

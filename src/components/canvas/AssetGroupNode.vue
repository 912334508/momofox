<script setup lang="ts">
/**
 * 资产组节点 — 组内分类（角色/场景/道具/自定义）→ 实体 → 向下多 look 图。
 * v1：look 嵌在组内卡片中，不另起画布图片节点。
 */
import { computed, inject, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CanvasNodeShell from '@/components/canvas/CanvasNodeShell.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import type {
  CanvasAssetCategoryDef,
  CanvasAssetEntityDef,
  CanvasAssetLookDef,
  CanvasNodeData,
  CanvasNodeKind,
} from '@/types/canvas'
import { createDefaultAssetCategories, defaultSizeFor } from '@/types/canvas'

const props = defineProps<{
  id: string
  type?: string
  data: CanvasNodeData
  selected?: boolean
}>()

type CanvasBridge = {
  selectedNodeId: Ref<string | null>
  onDelete: (nodeId: string) => void
  onUpdateData: (nodeId: string, patch: Partial<CanvasNodeData>, persist?: boolean) => void
}

const bridge = inject<CanvasBridge | null>('ffCanvas', null)
const { t } = useI18n()

const isActive = computed(
  () => props.selected === true || bridge?.selectedNodeId.value === props.id,
)

const kind = computed(() => (props.type || 'assetGroup') as CanvasNodeKind)
const defaultSize = computed(() => defaultSizeFor('assetGroup'))
const nodeWidth = computed(() => props.data.width ?? defaultSize.value.width)
const nodeHeight = computed(() => props.data.height ?? defaultSize.value.height)

const categories = computed<CanvasAssetCategoryDef[]>(
  () => props.data.assetCategories?.length
    ? props.data.assetCategories
    : createDefaultAssetCategories(),
)

const entities = computed<CanvasAssetEntityDef[]>(() => props.data.assetEntities ?? [])

const activeCategoryId = computed(
  () => props.data.activeAssetCategoryId || categories.value[0]?.id || 'character',
)

const expandedEntityId = ref<string | null>(null)
const addingCategory = ref(false)
const newCategoryLabel = ref('')

const currentEntities = computed(() =>
  entities.value.filter((e) => e.categoryId === activeCategoryId.value),
)

function categoryLabel(cat: CanvasAssetCategoryDef): string {
  if (cat.label?.trim()) return cat.label.trim()
  if (cat.system) {
    const key = `canvas.assetGroup.cat.${cat.id}`
    const translated = t(key)
    return translated === key ? cat.id : translated
  }
  return cat.id
}

function categoryIcon(catId: string): string {
  if (catId === 'character') return 'user'
  if (catId === 'scene') return 'landscape'
  if (catId === 'prop') return 'star'
  return 'layers'
}

function entityCover(entity: CanvasAssetEntityDef): string | undefined {
  const canon = entity.canonicalLookId
    ? entity.looks.find((l) => l.id === entity.canonicalLookId)
    : entity.looks.find((l) => l.isCanonical)
  return canon?.url || entity.looks[0]?.url
}

function persist(patch: Partial<CanvasNodeData>) {
  bridge?.onUpdateData(props.id, patch, true)
}

function setActiveCategory(id: string) {
  persist({ activeAssetCategoryId: id })
}

function addEntity() {
  const catId = activeCategoryId.value
  const n = entities.value.filter((e) => e.categoryId === catId).length + 1
  const name =
    catId === 'character'
      ? t('canvas.assetGroup.newCharacter', { n })
      : catId === 'scene'
        ? t('canvas.assetGroup.newScene', { n })
        : catId === 'prop'
          ? t('canvas.assetGroup.newProp', { n })
          : t('canvas.assetGroup.newEntity', { n })
  const entity: CanvasAssetEntityDef = {
    id: `ae_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    categoryId: catId,
    status: 'draft',
    looks: [],
  }
  persist({ assetEntities: [...entities.value, entity] })
  expandedEntityId.value = entity.id
}

function renameEntity(entityId: string, name: string) {
  persist({
    assetEntities: entities.value.map((e) =>
      e.id === entityId ? { ...e, name: name.trim() || e.name } : e,
    ),
  })
}

function addLook(entityId: string) {
  const seed = Math.floor(Math.random() * 1000)
  const look: CanvasAssetLookDef = {
    id: `look_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url: `https://picsum.photos/seed/ag${seed}/240/320`,
    isCanonical: false,
  }
  persist({
    assetEntities: entities.value.map((e) => {
      if (e.id !== entityId) return e
      const looks = [...e.looks, look]
      const isFirst = e.looks.length === 0
      return {
        ...e,
        looks: isFirst
          ? looks.map((l, i) => (i === looks.length - 1 ? { ...l, isCanonical: true } : l))
          : looks,
        canonicalLookId: isFirst ? look.id : e.canonicalLookId,
        status: isFirst ? 'ready' : e.status,
      }
    }),
  })
  expandedEntityId.value = entityId
}

function setCanonical(entityId: string, lookId: string) {
  persist({
    assetEntities: entities.value.map((e) => {
      if (e.id !== entityId) return e
      return {
        ...e,
        status: 'ready',
        canonicalLookId: lookId,
        looks: e.looks.map((l) => ({ ...l, isCanonical: l.id === lookId })),
      }
    }),
  })
}

function removeEntity(entityId: string) {
  persist({ assetEntities: entities.value.filter((e) => e.id !== entityId) })
  if (expandedEntityId.value === entityId) expandedEntityId.value = null
}

function confirmAddCategory() {
  const label = newCategoryLabel.value.trim()
  if (!label) {
    addingCategory.value = false
    return
  }
  const id = `custom_${Date.now()}`
  const next = [...categories.value, { id, label, system: false }]
  persist({
    assetCategories: next,
    activeAssetCategoryId: id,
  })
  newCategoryLabel.value = ''
  addingCategory.value = false
}

function seedDemo() {
  const demo: CanvasAssetEntityDef[] = [
    {
      id: 'demo_char_1',
      name: t('canvas.assetGroup.demo.char1'),
      categoryId: 'character',
      status: 'ready',
      canonicalLookId: 'demo_look_c1a',
      looks: [
        {
          id: 'demo_look_c1a',
          url: 'https://picsum.photos/seed/agchar1a/240/320',
          isCanonical: true,
        },
        {
          id: 'demo_look_c1b',
          url: 'https://picsum.photos/seed/agchar1b/240/320',
        },
      ],
    },
    {
      id: 'demo_char_2',
      name: t('canvas.assetGroup.demo.char2'),
      categoryId: 'character',
      status: 'draft',
      looks: [],
    },
    {
      id: 'demo_scene_1',
      name: t('canvas.assetGroup.demo.scene1'),
      categoryId: 'scene',
      status: 'ready',
      canonicalLookId: 'demo_look_s1',
      looks: [
        {
          id: 'demo_look_s1',
          url: 'https://picsum.photos/seed/agscene1/320/180',
          isCanonical: true,
        },
      ],
    },
    {
      id: 'demo_prop_1',
      name: t('canvas.assetGroup.demo.prop1'),
      categoryId: 'prop',
      status: 'draft',
      looks: [],
    },
  ]
  persist({
    assetCategories: createDefaultAssetCategories(),
    assetEntities: demo,
    activeAssetCategoryId: 'character',
  })
}
</script>

<template>
  <CanvasNodeShell
    :id="id"
    :kind="kind"
    :node-data="data"
    :selected="isActive"
    :width="nodeWidth"
    :height="nodeHeight"
    :min-width="420"
    :min-height="360"
    root-class="ff-asset-group"
  >
    <template #header>
      <div class="ag-head">
        <span class="ag-kind">{{ t('canvas.kind.assetGroup') }}</span>
        <button
          type="button"
          class="ag-seed nodrag nopan"
          :title="t('canvas.assetGroup.seedDemo')"
          @click.stop="seedDemo"
        >
          {{ t('canvas.assetGroup.seedDemo') }}
        </button>
        <button
          type="button"
          class="ag-delete nodrag nopan"
          :title="t('canvas.deleteNode')"
          @click.stop="bridge?.onDelete(props.id)"
        >
          ×
        </button>
      </div>
    </template>

    <template #body>
      <div class="ag-body nodrag nopan">
        <nav class="ag-tabs" :aria-label="t('canvas.assetGroup.tabsAria')">
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            class="ag-tab"
            :class="{ active: cat.id === activeCategoryId }"
            @click.stop="setActiveCategory(cat.id)"
          >
            <NavIcon :name="categoryIcon(cat.id)" />
            <span>{{ categoryLabel(cat) }}</span>
            <span class="ag-count">
              {{ entities.filter((e) => e.categoryId === cat.id).length }}
            </span>
          </button>
          <button
            v-if="!addingCategory"
            type="button"
            class="ag-tab ag-tab-add"
            :title="t('canvas.assetGroup.addCategory')"
            @click.stop="addingCategory = true"
          >
            <NavIcon name="plus" />
          </button>
          <div v-else class="ag-cat-form" @mousedown.stop>
            <input
              v-model="newCategoryLabel"
              class="ag-cat-input"
              :placeholder="t('canvas.assetGroup.categoryPlaceholder')"
              @keydown.enter.prevent="confirmAddCategory"
              @keydown.esc.prevent="addingCategory = false"
            />
            <button type="button" class="ag-cat-ok" @click.stop="confirmAddCategory">
              {{ t('canvas.assetGroup.confirm') }}
            </button>
          </div>
        </nav>

        <div class="ag-grid">
          <div
            v-for="entity in currentEntities"
            :key="entity.id"
            class="ag-card"
            :class="{ expanded: expandedEntityId === entity.id }"
          >
            <button type="button" class="ag-card-main" @click.stop="expandedEntityId = expandedEntityId === entity.id ? null : entity.id">
              <div class="ag-thumb">
                <img v-if="entityCover(entity)" :src="entityCover(entity)" :alt="entity.name" />
                <div v-else class="ag-thumb-ph">
                  <NavIcon :name="categoryIcon(activeCategoryId)" />
                </div>
                <span
                  class="ag-badge"
                  :class="entity.status === 'ready' ? 'ready' : 'draft'"
                >
                  {{
                    entity.status === 'ready'
                      ? t('canvas.assetGroup.statusReady')
                      : t('canvas.assetGroup.statusDraft')
                  }}
                </span>
              </div>
              <div class="ag-info">
                <input
                  class="ag-name"
                  :value="entity.name"
                  @click.stop
                  @change="renameEntity(entity.id, ($event.target as HTMLInputElement).value)"
                />
                <p class="ag-meta">
                  {{
                    t('canvas.assetGroup.lookCount', { n: entity.looks.length })
                  }}
                </p>
              </div>
            </button>

            <div v-if="expandedEntityId === entity.id" class="ag-looks">
              <div
                v-for="look in entity.looks"
                :key="look.id"
                class="ag-look"
                :class="{ canonical: look.isCanonical || look.id === entity.canonicalLookId }"
              >
                <img v-if="look.url" :src="look.url" alt="" />
                <div v-else class="ag-look-ph" />
                <button
                  type="button"
                  class="ag-look-pin"
                  :title="t('canvas.assetGroup.setCanonical')"
                  @click.stop="setCanonical(entity.id, look.id)"
                >
                  ★
                </button>
              </div>
              <button
                type="button"
                class="ag-look ag-look-add"
                :title="t('canvas.assetGroup.addLook')"
                @click.stop="addLook(entity.id)"
              >
                <NavIcon name="plus" />
                <span>{{ t('canvas.assetGroup.addLook') }}</span>
              </button>
              <button
                type="button"
                class="ag-remove"
                @click.stop="removeEntity(entity.id)"
              >
                {{ t('canvas.assetGroup.removeEntity') }}
              </button>
            </div>
          </div>

          <button type="button" class="ag-card ag-create" @click.stop="addEntity">
            <div class="ag-thumb ag-thumb-create">
              <NavIcon name="plus" />
            </div>
            <div class="ag-info">
              <h3>{{ t('canvas.assetGroup.createEntity') }}</h3>
            </div>
          </button>
        </div>
      </div>
    </template>
  </CanvasNodeShell>
</template>

<style scoped>
.ff-asset-group {
  min-width: 420px;
  min-height: 360px;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
  background: #f9f9f9;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
  color: #3f3f46;
  font-size: var(--ff-node-font-size);
}
:root[data-theme='dark'] .ff-asset-group {
  background: #1e2330;
  border: 1.5px solid #4b5568;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  color: #f4f4f5;
}
.ff-asset-group.selected {
  border-color: color-mix(in srgb, var(--nav-active-solid) 55%, #e5e5e5);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--nav-active-solid) 35%, transparent),
    0 8px 24px rgba(15, 23, 42, 0.08);
}
:root[data-theme='dark'] .ff-asset-group.selected {
  border-color: #818cf8;
  box-shadow: 0 0 0 1px rgba(129, 140, 248, 0.35), 0 10px 28px rgba(0, 0, 0, 0.5);
}

.ag-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px 6px;
  cursor: grab;
  flex-shrink: 0;
}
.ag-head:active {
  cursor: grabbing;
}
.ag-kind {
  color: #71717a;
  font-size: 0.9em;
  margin-right: auto;
}
:root[data-theme='dark'] .ag-kind {
  color: #a1a1aa;
}
.ag-seed {
  border: none;
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 12%, transparent);
  color: var(--nav-active-solid, #6366f1);
  font-size: 0.85em;
  padding: 4px 8px;
  border-radius: 8px;
  cursor: pointer;
}
.ag-delete {
  border: none;
  background: transparent;
  color: #a1a1aa;
  font-size: 1.2em;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.ag-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 10px 12px;
  gap: 10px;
  overflow: hidden;
}

.ag-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
.ag-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid transparent;
  background: color-mix(in srgb, var(--text) 4%, transparent);
  color: inherit;
  font-size: 0.85em;
  padding: 5px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.ag-tab :deep(.icon) {
  width: 12px;
  height: 12px;
  display: inline-flex;
}
.ag-tab :deep(.icon svg) {
  width: 12px;
  height: 12px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
}
.ag-tab.active {
  border-color: color-mix(in srgb, var(--nav-active-solid, #6366f1) 40%, transparent);
  background: color-mix(in srgb, var(--nav-active-solid, #6366f1) 12%, transparent);
  color: var(--nav-active-solid, #6366f1);
}
.ag-count {
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
}
.ag-tab-add {
  padding: 5px 7px;
}
.ag-cat-form {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.ag-cat-input {
  width: 88px;
  border: 1px solid color-mix(in srgb, var(--text) 15%, transparent);
  border-radius: 8px;
  padding: 4px 6px;
  font-size: 0.85em;
  background: transparent;
  color: inherit;
}
.ag-cat-ok {
  border: none;
  background: var(--nav-active-solid, #6366f1);
  color: #fff;
  font-size: 0.85em;
  padding: 4px 8px;
  border-radius: 8px;
  cursor: pointer;
}

.ag-grid {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
  gap: 8px;
  align-content: start;
}

.ag-card {
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
  background: color-mix(in srgb, var(--text) 3%, transparent);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.ag-card.expanded {
  grid-column: 1 / -1;
}
.ag-card-main {
  display: flex;
  flex-direction: column;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 0;
  cursor: pointer;
}
.ag-card.expanded .ag-card-main {
  flex-direction: row;
  gap: 10px;
  padding: 8px;
}
.ag-thumb {
  position: relative;
  aspect-ratio: 3 / 4;
  background: color-mix(in srgb, var(--text) 6%, transparent);
  overflow: hidden;
}
.ag-card.expanded .ag-thumb {
  width: 72px;
  flex-shrink: 0;
  aspect-ratio: 3 / 4;
  border-radius: 8px;
}
.ag-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ag-thumb-ph,
.ag-thumb-create {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #a1a1aa;
}
.ag-thumb-ph :deep(.icon),
.ag-thumb-create :deep(.icon),
.ag-look-add :deep(.icon) {
  width: 22px;
  height: 22px;
  display: inline-flex;
}
.ag-thumb-ph :deep(.icon svg),
.ag-thumb-create :deep(.icon svg),
.ag-look-add :deep(.icon svg) {
  width: 22px;
  height: 22px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.6;
}
.ag-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  font-size: 0.8em;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
}
.ag-badge.ready {
  background: rgba(22, 163, 74, 0.85);
}
.ag-info {
  padding: 6px 8px 8px;
}
.ag-card.expanded .ag-info {
  flex: 1;
  padding: 0;
}
.ag-name {
  width: 100%;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 0.9em;
  font-weight: 600;
  padding: 0;
  outline: none;
}
.ag-meta,
.ag-info h3 {
  margin: 2px 0 0;
  font-size: 0.85em;
  font-weight: 500;
  color: #71717a;
}
:root[data-theme='dark'] .ag-meta,
:root[data-theme='dark'] .ag-info h3 {
  color: #a1a1aa;
}

.ag-create {
  border-style: dashed;
  cursor: pointer;
  background: transparent;
  color: inherit;
  padding: 0;
}
.ag-create .ag-thumb-create {
  aspect-ratio: 3 / 4;
}

.ag-looks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 8px 10px;
  align-items: flex-start;
}
.ag-look {
  position: relative;
  width: 72px;
  aspect-ratio: 3 / 4;
  border-radius: 8px;
  overflow: hidden;
  border: 1.5px solid transparent;
  background: color-mix(in srgb, var(--text) 6%, transparent);
}
.ag-look.canonical {
  border-color: #22c55e;
}
.ag-look img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ag-look-pin {
  position: absolute;
  right: 4px;
  bottom: 4px;
  border: none;
  border-radius: 999px;
  width: 22px;
  height: 22px;
  background: rgba(0, 0, 0, 0.55);
  color: #fbbf24;
  cursor: pointer;
  font-size: 0.85em;
  line-height: 1;
}
.ag-look-add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1.5px dashed color-mix(in srgb, var(--text) 20%, transparent);
  background: transparent;
  color: #71717a;
  cursor: pointer;
  font-size: 0.8em;
  padding: 4px;
}
.ag-remove {
  margin-left: auto;
  align-self: center;
  border: none;
  background: transparent;
  color: #ef4444;
  font-size: 0.85em;
  cursor: pointer;
  padding: 4px 6px;
}
</style>

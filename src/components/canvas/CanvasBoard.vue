<script setup lang="ts">
import { computed, markRaw, provide, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  VueFlow,
  useVueFlow,
  type Connection,
  type NodeMouseEvent,
  type NodeDragEvent,
} from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'
import '@vue-flow/minimap/dist/style.css'

import MediaNode from '@/components/canvas/MediaNode.vue'
import AddNodePanel from '@/components/canvas/AddNodePanel.vue'
import NodeGenBar from '@/components/canvas/NodeGenBar.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import { useCanvasDocument } from '@/composables/useCanvasDocument'
import type { CanvasFlowNode, CanvasNodeKind } from '@/types/canvas'

const { t } = useI18n()
const canvas = useCanvasDocument()

const { fitView, onNodeDragStop } = useVueFlow({ id: 'filmflow-canvas' })

const nodeTypes = {
  text: markRaw(MediaNode),
  image: markRaw(MediaNode),
  video: markRaw(MediaNode),
  audio: markRaw(MediaNode),
}

provide('ffCanvas', {
  onExpand(nodeId: string, side: 'left' | 'right') {
    canvas.addNodeBeside(nodeId, side)
    void canvas.persist()
  },
  onSelect(nodeId: string) {
    canvas.selectNode(nodeId)
  },
})

/** 仅映射业务字段，不写入 selected，避免与 Vue Flow 选中态互刷死循环 */
const flowNodes = computed(() =>
  canvas.nodes.value.map((n) => ({
    id: n.id,
    type: n.type,
    position: { ...n.position },
    data: n.data,
  })),
)

const flowEdges = computed(() =>
  canvas.edges.value.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? 'out',
    targetHandle: e.targetHandle ?? 'ref',
    style: { stroke: 'rgba(148,163,184,0.65)' },
  })),
)

watch(
  () => canvas.nodes.value.length,
  (len, prev) => {
    if (len > 0 && len !== prev) {
      requestAnimationFrame(() => {
        try {
          fitView({ padding: 0.25, duration: 200 })
        } catch {
          /* store may not be ready */
        }
      })
    }
  },
)

function onNodeClick(ev: NodeMouseEvent) {
  canvas.selectNode(String(ev.node.id))
}

function onPaneClick() {
  canvas.selectNode(null)
}

function onConnect(connection: Connection) {
  if (!connection.source || !connection.target) return
  canvas.onConnect({
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle,
    targetHandle: connection.targetHandle,
  })
  void canvas.persist()
}

onNodeDragStop((payload: NodeDragEvent) => {
  const { node } = payload
  canvas.nodes.value = canvas.nodes.value.map((n) =>
    n.id === node.id
      ? { ...n, position: { x: node.position.x, y: node.position.y } }
      : n,
  ) as CanvasFlowNode[]
  void canvas.persist()
})

function onAdd(kind: CanvasNodeKind) {
  canvas.addNode(kind)
  void canvas.persist()
}

function onFit() {
  fitView({ padding: 0.25, duration: 200 })
}

async function onGenerate() {
  await canvas.generateSelected()
  await canvas.persist()
}

function onUpdatePrompt(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { prompt: value })
}

function onUpdateModel(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { model: value })
}

function onUpdateBody(value: string) {
  const id = canvas.selectedNodeId.value
  if (!id) return
  canvas.updateNodeData(id, { bodyText: value })
}
</script>

<template>
  <div class="ff-canvas-board">
    <aside class="ff-rail">
      <button
        type="button"
        class="ff-rail-btn"
        :title="t('canvas.addNode')"
        @click="canvas.addPanelOpen.value = !canvas.addPanelOpen.value"
      >
        <NavIcon name="plus" />
      </button>
      <button type="button" class="ff-rail-btn" :title="t('canvas.fitView')" @click="onFit">
        <NavIcon name="search" />
      </button>
    </aside>

    <AddNodePanel
      :open="canvas.addPanelOpen.value"
      @close="canvas.addPanelOpen.value = false"
      @add="onAdd"
    />

    <VueFlow
      id="filmflow-canvas"
      :nodes="flowNodes"
      :edges="flowEdges"
      :node-types="nodeTypes"
      :min-zoom="0.2"
      :max-zoom="2"
      :default-viewport="{ x: 40, y: 40, zoom: 0.75 }"
      fit-view-on-init
      elevate-nodes-on-select
      class="ff-flow"
      @node-click="onNodeClick"
      @pane-click="onPaneClick"
      @connect="onConnect"
    >
      <Background :gap="22" :size="1" color="rgba(148,163,184,0.35)" />
      <Controls position="bottom-left" />
      <MiniMap pannable zoomable position="bottom-right" />
    </VueFlow>

    <div v-if="canvas.nodes.value.length === 0" class="ff-empty-hint">
      <span>{{ t('canvas.emptyHint') }}</span>
      <button type="button" @click="canvas.addPanelOpen.value = true">
        {{ t('canvas.addNode') }}
      </button>
    </div>

    <NodeGenBar
      :node="canvas.selectedNode.value"
      @update-prompt="onUpdatePrompt"
      @update-model="onUpdateModel"
      @update-body="onUpdateBody"
      @generate="onGenerate"
    />
  </div>
</template>

<style scoped>
.ff-canvas-board {
  position: absolute;
  inset: 0;
  background: var(--bg, #090a0f);
}
.ff-flow {
  width: 100%;
  height: 100%;
}
.ff-rail {
  position: absolute;
  left: 16px;
  top: 16px;
  z-index: 15;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  border-radius: 999px;
  border: 1px solid var(--border, rgba(255, 255, 255, 0.1));
  background: color-mix(in srgb, var(--sidebar-bg, #141824) 90%, black);
  backdrop-filter: blur(12px);
}
.ff-rail-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text, #fff);
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-rail-btn:hover {
  background: var(--card, rgba(255, 255, 255, 0.06));
}
.ff-empty-hint {
  position: absolute;
  left: 50%;
  bottom: 120px;
  transform: translateX(-50%);
  z-index: 12;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 999px;
  border: 1px solid var(--border, rgba(255, 255, 255, 0.1));
  background: color-mix(in srgb, var(--sidebar-bg, #141824) 92%, black);
  color: var(--text2, #94a3b8);
  font-size: 13px;
}
.ff-empty-hint button {
  border: none;
  border-radius: 999px;
  padding: 6px 12px;
  cursor: pointer;
  color: #fff;
  background: var(--nav-item-active, linear-gradient(145deg, #ff5eab, #8b5cf6));
}
:deep(.vue-flow__minimap) {
  background: rgba(9, 10, 15, 0.85) !important;
}
:deep(.vue-flow__controls) {
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: none;
}
:deep(.vue-flow__node) {
  font-size: 13px;
}
</style>

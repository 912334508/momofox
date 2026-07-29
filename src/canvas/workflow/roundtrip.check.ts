/**
 * Workflow JSON ⇄ 画布 往返自检。
 * 运行：npm run test:workflow
 */
import {
  deserializeWorkflow,
  migrateToWorkflow,
  serializeWorkflow,
  workflowSnapshot,
  WORKFLOW_SCHEMA_VERSION,
} from '@/canvas/workflow'
import type { CanvasDocument } from '@/types/canvas'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** 旧版 flat localStorage 形态 */
const legacyDoc = {
  id: 'canvas-legacy',
  title: 'legacy',
  updatedAt: '2026-01-01T00:00:00.000Z',
  viewport: { x: 10, y: 20, zoom: 1 },
  aspectRatio: '9:16',
  nodes: [
    {
      id: 'text-1',
      type: 'text',
      position: { x: 100, y: 120 },
      data: {
        title: 'text',
        prompt: 'hello',
        model: 'filmflow_agent',
        status: 'idle',
        bodyText: '<p>hi</p>',
        textStyle: 'paragraph',
        width: 420,
        height: 300,
      },
    },
    {
      id: 'image-1',
      type: 'image',
      position: { x: 600, y: 120 },
      data: {
        title: 'image',
        prompt: 'a cat',
        model: 'anycook',
        status: 'ready',
        ratio: '1:1',
        styleLabel: 'anime',
        mediaUrl: 'https://example.com/a.png',
        thumbUrl: 'https://example.com/a.png',
        width: 360,
        height: 360,
      },
    },
  ],
  edges: [
    {
      id: 'e-text-1-ref-image-1',
      source: 'text-1',
      target: 'image-1',
      sourceHandle: 'out',
      targetHandle: 'ref',
    },
  ],
}

function main() {
  // 1) legacy → runtime → workflow → runtime → workflow 稳定
  const runtime1 = deserializeWorkflow(legacyDoc)
  assert(runtime1.nodes.length === 2, 'legacy nodes')
  assert(runtime1.edges.length === 1, 'legacy edges')
  assert(runtime1.nodes.find((n) => n.id === 'image-1')?.data.prompt === 'a cat', 'image prompt')
  assert(
    runtime1.edges[0]?.sourceHandle === 'out' && runtime1.edges[0]?.targetHandle === 'ref',
    'edge ports',
  )

  const wf1 = serializeWorkflow(runtime1)
  assert(wf1.schemaVersion === WORKFLOW_SCHEMA_VERSION, 'schemaVersion')
  assert(wf1.nodes.find((n) => n.id === 'image-1')?.config.kind === 'image', 'image config kind')
  assert(
    (wf1.nodes.find((n) => n.id === 'image-1')?.config as { prompt: string }).prompt === 'a cat',
    'image config prompt',
  )

  const runtime2 = deserializeWorkflow(wf1)
  const wf2 = serializeWorkflow(runtime2)
  assert(deepEqual(workflowSnapshot(wf1), workflowSnapshot(wf2)), 'roundtrip snapshot equal')

  // 2) 运行时改字段后再导出仍在 config
  const patched: CanvasDocument = {
    ...runtime2,
    nodes: runtime2.nodes.map((n) =>
      n.id === 'image-1'
        ? { ...n, data: { ...n.data, prompt: 'a dog', styleLabel: 'cyberpunk' }, position: { x: 700, y: 140 } }
        : n,
    ),
  }
  const wf3 = serializeWorkflow(patched)
  const imgCfg = wf3.nodes.find((n) => n.id === 'image-1')?.config
  assert(imgCfg?.kind === 'image', 'patched kind')
  if (imgCfg?.kind === 'image') {
    assert(imgCfg.prompt === 'a dog', 'patched prompt in config')
    assert(imgCfg.styleLabel === 'cyberpunk', 'patched style in config')
  }
  assert(wf3.nodes.find((n) => n.id === 'image-1')?.position.x === 700, 'patched position')

  // 3) migrate 直接产出 v1
  const migrated = migrateToWorkflow(legacyDoc)
  assert(migrated.schemaVersion === WORKFLOW_SCHEMA_VERSION, 'migrate bumps version')
  assert(migrated.edges[0]?.sourcePort === 'out', 'migrate sourcePort')
  assert(migrated.edges[0]?.targetPort === 'ref', 'migrate targetPort')

  // 4) 脏 image config 被 normalize 清洗
  const dirty = migrateToWorkflow({
    id: 'dirty',
    title: '',
    nodes: [
      {
        id: 'img-dirty',
        type: 'image',
        position: { x: 0, y: 0 },
        config: {
          kind: 'image',
          title: 'x',
          model: 'anycook',
          status: 'not-a-status',
          prompt: 'p',
          ratio: '1:1',
          unknownField: true,
          mediaUrl: 'https://example.com/x.png',
        },
      },
    ],
    edges: [],
  })
  const dirtyCfg = dirty.nodes[0]?.config
  assert(dirtyCfg?.kind === 'image', 'dirty kind')
  if (dirtyCfg?.kind === 'image') {
    assert(dirtyCfg.status === 'idle', 'invalid status → idle')
    assert(dirtyCfg.prompt === 'p', 'prompt kept')
    assert(dirtyCfg.mediaUrl === 'https://example.com/x.png', 'media kept')
    assert(!('unknownField' in dirtyCfg), 'unknown field stripped')
  }

  console.log('workflow roundtrip check: OK')
}

main()

# FilmFlow 画布 Workflow JSON 字段与关系文档

> Schema 版本：`WORKFLOW_SCHEMA_VERSION = 1`  
> 类型定义：`src/canvas/workflow/types.ts`  
> 序列化：`src/canvas/workflow/serialize.ts`  
> 存储：`src/api/services/canvasService.ts`（本地 key：`filmflow-canvas-doc-v3`）

---

## 1. 核心结论

当前持久化格式是**有向图（nodes + edges）**，不是父子树。

| 概念 | 存放位置 | 说明 |
|------|----------|------|
| 节点本体 | `nodes[]` | 扁平列表，每个节点一个对象 |
| 上下游关系 | `edges[]` | `source → target`，可多入多出 |
| 视口 | `viewport` | 平移与缩放 |
| 业务配置 | `nodes[].config` | 按 `kind` 判别字段 |

读取规则：

1. 用 `nodes[].id` 建索引  
2. 遍历 `edges`：`source` = 上游，`target` = 下游  
3. `sourcePort` / `targetPort` 说明连线语义（参考图、首帧等）

---

## 2. 关系示意

```text
[原始图片 image-source] ----edge(ref)----+
                                        v
[提示文本 text-prompt] ----edge(ref)---> [全景图 panorama-result]
                                              |              |
                                   edge(out)  |              | edge(out)
                                              v              v
                                   [视频 video-output]  [图片 image-output]
```

全景图可同时引用图片与文本，再继续生成视频/图片。这种**多入多出**不能用单一 `parentId` 表达。

对应边示例：

```json
{
  "id": "e-image-source-panorama-result",
  "source": "image-source",
  "sourcePort": "out",
  "target": "panorama-result",
  "targetPort": "ref"
}
```

含义：`image-source` 的输出，接到 `panorama-result` 的参考输入。

---

## 3. 顶层 WorkflowDocument

```ts
interface WorkflowDocument {
  schemaVersion: number
  id: string
  title: string
  updatedAt: string
  viewport: { x: number; y: number; zoom: number }
  aspectRatio?: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}
```

| 字段 | 类型 | 约束 | 含义 |
|------|------|------|------|
| `schemaVersion` | number | 必填 | 结构版本；当前为 `1`，用于迁移 |
| `id` | string | 必填 | 画布文档唯一 ID |
| `title` | string | 必填 | 画布标题 |
| `updatedAt` | string | 必填 | 最后更新时间（ISO 8601） |
| `viewport` | object | 必填 | 视口：`x` / `y` / `zoom` |
| `aspectRatio` | string | 可选 | 全局画幅，如 `9:16` |
| `nodes` | WorkflowNode[] | 必填 | 所有节点（扁平） |
| `edges` | WorkflowEdge[] | 必填 | 所有连线关系 |

---

## 4. 节点 WorkflowNode

```ts
interface WorkflowNode {
  id: string
  type: CanvasNodeKind
  position: { x: number; y: number }
  size?: { width: number; height: number }
  config: WorkflowNodeConfig
}
```

| 字段 | 类型 | 含义 |
|------|------|------|
| `id` | string | 节点唯一 ID；连线的外键 |
| `type` | CanvasNodeKind | 节点类型，决定组件 / 端口 / config 形状 |
| `position.x` | number | 画布横坐标 |
| `position.y` | number | 画布纵坐标 |
| `size.width` | number | 宽度 |
| `size.height` | number | 高度 |
| `config` | WorkflowNodeConfig | 业务配置；用 `config.kind` 判别 |

常见 `type`：`text` / `script` / `image` / `prop` / `video` / `audio` / `character` / `scene` / `director3d` / `assetGroup` / `assetCategory`

---

## 5. 连线 WorkflowEdge（关系真相源）

```ts
interface WorkflowEdge {
  id: string
  source: string
  sourcePort: 'out' | 'context'
  target: string
  targetPort: 'ref' | 'firstFrame' | 'lastFrame' | 'audio'
}
```

| 字段 | 类型 | 含义 |
|------|------|------|
| `id` | string | 连线唯一 ID |
| `source` | string | 上游节点 ID（= `nodes[].id`） |
| `sourcePort` | `out` \| `context` | 上游输出端口 |
| `target` | string | 下游节点 ID |
| `targetPort` | 见下表 | 下游输入端口及语义 |

### 端口语义

| 端口 | 方向 | 说明 |
|------|------|------|
| `out` | 输出 | 标准生成结果 |
| `context` | 输出 | 文本 / 上下文输出 |
| `ref` | 输入 | 通用参考（图片、文本等） |
| `firstFrame` | 输入 | 视频首帧 |
| `lastFrame` | 输入 | 视频尾帧 |
| `audio` | 输入 | 音频输入 |

删除节点时，必须同步删除相关 `edges`。

---

## 6. config 公共字段

所有节点 `config` 都有：

| 字段 | 类型 | 含义 |
|------|------|------|
| `kind` | CanvasNodeKind | 判别字段，须与 `node.type` 一致 |
| `title` | string | 显示标题 |
| `model` | string | 模型 ID |
| `status` | `idle` \| `running` \| `ready` \| `error` | 生成状态 |
| `errorMessage` | string? | 失败信息 |

---

## 7. 按 kind 的扩展字段

| `config.kind` | 扩展字段 | 用途 |
|---------------|----------|------|
| `text` | `prompt`, `bodyText`, `textStyle`, `cardColor?` | 普通文本 |
| `script` | 同上 + `assetStatus` | 剧本 + 资产拆解状态 |
| `image` | `prompt`, `ratio`, `styleLabel?`, `mediaUrl?`, `thumbUrl?` | 图片 |
| `prop` | 同 image | 道具图 |
| `video` | `prompt`, `ratio`, `duration`, `resolution?`, `refMode?`, `seed?`, `styleLabel?`, `mediaUrl?`, `thumbUrl?` | 视频 |
| `audio` | `prompt`, `mediaUrl?` | 音频 |
| `character` / `scene` / `director3d` | `prompt`, `ratio?`, `styleLabel?`, `mediaUrl?`, `thumbUrl?` | 角色 / 场景 / 3D 导演 |
| `assetGroup` | `categories`, `entities`, `activeCategoryId?` | 剧本资产组 |
| `assetCategory` | `category` | 单个资产分类 |

---

## 8. 最小完整示例

```json
{
  "schemaVersion": 1,
  "id": "canvas-xxx",
  "title": "项目画布",
  "updatedAt": "2026-08-03T07:00:00.000Z",
  "viewport": { "x": 0, "y": 0, "zoom": 1 },
  "aspectRatio": "9:16",
  "nodes": [
    {
      "id": "image-source",
      "type": "image",
      "position": { "x": 100, "y": 120 },
      "size": { "width": 320, "height": 320 },
      "config": {
        "kind": "image",
        "title": "原始图片",
        "model": "seedream",
        "status": "ready",
        "prompt": "",
        "ratio": "16:9",
        "mediaUrl": "https://images.unsplash.com/..."
      }
    },
    {
      "id": "panorama-result",
      "type": "image",
      "position": { "x": 520, "y": 120 },
      "size": { "width": 320, "height": 320 },
      "config": {
        "kind": "image",
        "title": "生成720°全景图",
        "model": "seedream",
        "status": "ready",
        "prompt": "",
        "ratio": "16:9",
        "mediaUrl": "https://images.unsplash.com/..."
      }
    }
  ],
  "edges": [
    {
      "id": "e-image-source-ref-panorama-result",
      "source": "image-source",
      "sourcePort": "out",
      "target": "panorama-result",
      "targetPort": "ref"
    }
  ]
}
```

从这段 JSON 可还原：

- 有 2 个图片节点  
- `image-source` → `panorama-result`（参考图关系）  
- 不是「全景是图片的子节点」，而是「全景引用了图片」

---

## 9. 和 Vue Flow / 业界的关系

| 项目 | 结构 |
|------|------|
| Vue Flow / React Flow | `nodes` + `edges` + `viewport` |
| ComfyUI | `nodes` + `links` |
| n8n | `nodes` + `connections` |
| FilmFlow | `nodes` + `edges`（扩展 `schemaVersion`、`config`、端口） |

注意：Vue Flow 的 `parentNode` 是**视觉分组**（节点装进框里），不是生成依赖。业务上下游一律看 `edges`。

---

## 10. 相关代码

| 文件 | 职责 |
|------|------|
| `src/canvas/workflow/types.ts` | 持久化类型契约 |
| `src/canvas/workflow/serialize.ts` | 运行时 ↔ JSON |
| `src/canvas/workflow/normalizeConfig.ts` | 校验、默认值、兼容 |
| `src/api/services/canvasService.ts` | 本地 / 后端存取、导入导出 |
| `src/types/canvas.ts` | 运行时节点 / 边类型 |

---

## 11. 调试建议

正式数据以 **`nodes + edges` 为唯一真相源**。

调试时可临时推导：

```ts
upstreamIds   = edges.filter(e => e.target === id).map(e => e.source)
downstreamIds = edges.filter(e => e.source === id).map(e => e.target)
```

不建议把 `upstreamIds` / `downstreamIds` 再写进正式 JSON，避免两份关系不一致。

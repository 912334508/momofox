export {
  WORKFLOW_SCHEMA_VERSION,
  type WorkflowDocument,
  type WorkflowNode,
  type WorkflowEdge,
  type WorkflowNodeConfig,
  type ImageNodeConfig,
  type TextNodeConfig,
  type VideoNodeConfig,
  type PropNodeConfig,
  type AssetGroupNodeConfig,
} from '@/canvas/workflow/types'

export {
  serializeWorkflow,
  serializeWorkflowJson,
  deserializeWorkflow,
  deserializeWorkflowJson,
  migrateToWorkflow,
  workflowToCanvasDocument,
  workflowSnapshot,
  dataToConfig,
} from '@/canvas/workflow/serialize'

export {
  normalizeNodeConfig,
  normalizeImageConfig,
  normalizeVideoConfig,
  imageConfigFromData,
  propConfigFromData,
  imageConfigToDataPatch,
  videoConfigFromData,
  videoConfigToDataPatch,
} from '@/canvas/workflow/normalizeConfig'

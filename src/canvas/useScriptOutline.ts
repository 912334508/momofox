/**
 * 剧本节点大纲弹窗桥接：节点卡片「进入编辑」→ ScriptEditPanel 打开弹窗。
 * EditPanel 仅在选中时挂载，故支持 pending 请求。
 */
import { ref } from 'vue'

export interface ScriptOutlineController {
  open: () => void | Promise<void>
  /** 是否已有可编辑大纲 */
  canOpen: () => boolean
}

const store = new Map<string, ScriptOutlineController>()
const pendingOpen = new Set<string>()
const registryTick = ref(0)

export function registerScriptOutline(id: string, api: ScriptOutlineController) {
  store.set(id, api)
  registryTick.value += 1
  if (pendingOpen.has(id)) {
    pendingOpen.delete(id)
    void Promise.resolve().then(() => api.open())
  }
  return () => {
    if (store.get(id) === api) {
      store.delete(id)
      registryTick.value += 1
    }
  }
}

export function getScriptOutline(id: string): ScriptOutlineController | undefined {
  void registryTick.value
  return store.get(id)
}

/** 选中节点后打开大纲；若 EditPanel 尚未挂载则排队 */
export function requestOpenScriptOutline(id: string) {
  const api = store.get(id)
  if (api) {
    void api.open()
    return
  }
  pendingOpen.add(id)
}

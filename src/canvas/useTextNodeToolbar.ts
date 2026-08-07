/**
 * 文本 / 剧本节点编辑器与顶部操作栏桥接。
 * TipTap 在 TextNode 内，操作栏 Teleport 到 body（与图片等节点一致）。
 *
 * 注意：不可把 Ref/ComputedRef 放进 reactive()——会被解包并可能递归更新卡死整页。
 */
import { ref, type Ref } from 'vue'
import type { TextToolbarActionId } from '@/canvas/textToolbar'
import type { CanvasTextStyle } from '@/types/canvas'

export interface TextNodeToolbarApi {
  textStyle: Ref<CanvasTextStyle>
  cardColor: Ref<string | null | undefined>
  bulletActive: Ref<boolean>
  numberActive: Ref<boolean>
  boldActive: Ref<boolean>
  italicActive: Ref<boolean>
  fullscreen: Ref<boolean>
  onAction: (id: TextToolbarActionId) => void
  onPickColor: (color: string | null) => void
  /** 点操作栏时保持编辑态，避免 TipTap blur 误关 */
  onToolbarInteract: () => void
}

const store = new Map<string, TextNodeToolbarApi>()
/** 仅登记/注销时递增，供 TextTopConsole 订阅；状态变化走各 Ref 自身 */
const registryTick = ref(0)

export function registerTextNodeToolbar(id: string, api: TextNodeToolbarApi) {
  store.set(id, api)
  registryTick.value += 1
  return () => {
    if (store.get(id) === api) {
      store.delete(id)
      registryTick.value += 1
    }
  }
}

export function getTextNodeToolbar(id: string): TextNodeToolbarApi | undefined {
  void registryTick.value
  return store.get(id)
}

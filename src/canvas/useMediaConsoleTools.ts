/**
 * 图片 / 道具共用操作栏逻辑
 * = 共用媒体工具 + 打光 / 镜头 / 局部重绘
 */
import { computed, inject, ref, unref, type ComputedRef, type MaybeRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasBranchTitle } from '@/canvas/branchTitle'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import { useSharedImageTools } from '@/canvas/useSharedImageTools'
import type { ImageInpaintPayload } from '@/canvas/inpaint'
import type { ImageLightingPayload } from '@/canvas/lighting'
import type { ImageLensPayload } from '@/canvas/lens'
import { randomCanvasTestImage } from '@/data/mock/canvas-test-images'
import type { CanvasNodeKind } from '@/types/canvas'

type MediaResultKind = Extract<CanvasNodeKind, 'image' | 'prop' | 'character'>

export function useMediaConsoleTools(options: {
  nodeId: ComputedRef<string> | Ref<string>
  imageUrl: ComputedRef<string> | Ref<string>
  hasImage: ComputedRef<boolean> | Ref<boolean>
  /** image 或 prop：结果节点与源节点同 kind */
  resultKind: MaybeRef<MediaResultKind>
  fallbackRatio?: ComputedRef<string | undefined> | Ref<string | undefined>
  prompt?: ComputedRef<string | undefined> | Ref<string | undefined>
  /** 源节点 title，用于结果命名：张三-打光 */
  sourceTitle?: ComputedRef<string | undefined> | Ref<string | undefined>
}) {
  const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
  const { t } = useI18n()
  const resultKind = computed(() => unref(options.resultKind))

  function branchTitle(toolLabel: string) {
    return canvasBranchTitle(options.sourceTitle?.value, toolLabel)
  }

  const shared = useSharedImageTools({
    nodeId: options.nodeId,
    imageUrl: options.imageUrl,
    hasImage: options.hasImage,
    resultKind,
    fallbackRatio: options.fallbackRatio,
    sourceTitle: options.sourceTitle,
  })

  const inpaintOpen = ref(false)
  const lightingOpen = ref(false)
  const lensOpen = ref(false)

  function tryOpenMediaTool(id: string) {
    if (id === 'inpaint') {
      if (!options.hasImage.value) return false
      inpaintOpen.value = true
      return true
    }
    if (id === 'lighting') {
      if (!options.hasImage.value) return false
      lightingOpen.value = true
      return true
    }
    if (id === 'lens') {
      if (!options.hasImage.value) return false
      lensOpen.value = true
      return true
    }
    return shared.tryOpenSharedTool(id)
  }

  function onInpaintGenerate(payload: ImageInpaintPayload) {
    console.log('[canvas inpaint]', payload)
    const { url } = randomCanvasTestImage(undefined, options.imageUrl.value)
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.inpaint.title')),
      mediaUrl: url,
      thumbUrl: url,
      ratio: options.fallbackRatio?.value || '16:9',
      status: 'ready',
      prompt: payload.prompt || options.prompt?.value,
    })
    inpaintOpen.value = false
  }

  function onLightingGenerate(payload: ImageLightingPayload) {
    console.log('[canvas lighting]', payload)
    const { url } = randomCanvasTestImage(undefined, options.imageUrl.value)
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.lighting.title')),
      mediaUrl: url,
      thumbUrl: url,
      ratio: options.fallbackRatio?.value || '16:9',
      status: 'ready',
      prompt: payload.lighting.prompt || options.prompt?.value,
    })
    lightingOpen.value = false
  }

  function onLensGenerate(payload: ImageLensPayload) {
    console.log('[canvas lens]', payload)
    const { url } = randomCanvasTestImage(undefined, options.imageUrl.value)
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.lens.title')),
      mediaUrl: url,
      thumbUrl: url,
      ratio: options.fallbackRatio?.value || '16:9',
      status: 'ready',
      prompt: payload.lens.prompt || options.prompt?.value,
    })
    lensOpen.value = false
  }

  return {
    ...shared,
    inpaintOpen,
    lightingOpen,
    lensOpen,
    tryOpenMediaTool,
    onInpaintGenerate,
    onLightingGenerate,
    onLensGenerate,
  }
}

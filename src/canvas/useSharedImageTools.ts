/**
 * 图片 / 角色 / 场景共用的媒体编辑工具
 * （全景、超分、裁剪、旋转、解析、抠图、扩图）
 */
import { computed, inject, ref, unref, type ComputedRef, type MaybeRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasBranchTitle } from '@/canvas/branchTitle'
import { FF_CANVAS_KEY, type FfCanvasBridge } from '@/canvas/canvasBridge'
import { createMockCutoutImage } from '@/canvas/cutout'
import { normalizeSharedImageToolId, type SharedImageToolId } from '@/canvas/sharedImageTools'
import type { ImageCropPayload } from '@/canvas/crop'
import type { ImageRotatePayload } from '@/canvas/rotate'
import type { ImageOutpaintPayload } from '@/canvas/outpaint'
import { MOCK_IMAGE_ANALYZE_PROMPT } from '@/data/mock/image-analyze-prompt'
import { randomCanvasTestImage } from '@/data/mock/canvas-test-images'
import { MOCK_PANORAMA_720_URL, MOCK_PANORAMA_RATIO } from '@/data/mock/panorama-sample'
import type { CanvasNodeKind } from '@/types/canvas'

export function useSharedImageTools(options: {
  nodeId: ComputedRef<string> | Ref<string>
  imageUrl: ComputedRef<string> | Ref<string>
  hasImage: ComputedRef<boolean> | Ref<boolean>
  /** 媒体类结果节点 kind；解析固定产出 text */
  resultKind: MaybeRef<CanvasNodeKind>
  /** 当前节点画幅，裁剪自由比例 / 旋转 / 扩图回退用 */
  fallbackRatio?: ComputedRef<string | undefined> | Ref<string | undefined>
  /** 源节点 title，用于结果命名：张三-超分 */
  sourceTitle?: ComputedRef<string | undefined> | Ref<string | undefined>
}) {
  const bridge = inject<FfCanvasBridge | null>(FF_CANVAS_KEY, null)
  const { t } = useI18n()

  const panoramaOpen = ref(false)
  const upscaleOpen = ref(false)
  const cropOpen = ref(false)
  const rotateOpen = ref(false)
  const analyzeOpen = ref(false)
  const cutoutOpen = ref(false)
  const outpaintOpen = ref(false)

  const ratio = computed(() => options.fallbackRatio?.value || '16:9')
  const resultKind = computed(() => unref(options.resultKind))

  function branchTitle(toolLabel: string) {
    return canvasBranchTitle(options.sourceTitle?.value, toolLabel)
  }

  function openSharedTool(id: SharedImageToolId) {
    if (!options.hasImage.value) return false
    if (id === 'panorama') panoramaOpen.value = true
    else if (id === 'upscale') upscaleOpen.value = true
    else if (id === 'crop') cropOpen.value = true
    else if (id === 'rotate') rotateOpen.value = true
    else if (id === 'analyze') analyzeOpen.value = true
    else if (id === 'cutout') cutoutOpen.value = true
    else if (id === 'outpaint') outpaintOpen.value = true
    return true
  }

  /** 若是共用工具则打开并返回 true */
  function tryOpenSharedTool(id: string) {
    const toolId = normalizeSharedImageToolId(id)
    if (!toolId) return false
    return openSharedTool(toolId)
  }

  function onPanoramaGenerate() {
    if (!options.hasImage.value) return
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.imageConsole.panoramaDialog.title')),
      mediaUrl: MOCK_PANORAMA_720_URL,
      thumbUrl: MOCK_PANORAMA_720_URL,
      ratio: MOCK_PANORAMA_RATIO,
      styleLabel: 'panorama720',
      isPanorama: true,
      status: 'ready',
    })
    panoramaOpen.value = false
  }

  function onUpscaleGenerate() {
    if (!options.hasImage.value) return
    const { url } = randomCanvasTestImage(undefined, options.imageUrl.value)
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.upscale.title')),
      mediaUrl: url,
      thumbUrl: url,
      ratio: ratio.value,
      status: 'ready',
    })
    upscaleOpen.value = false
  }

  function onCropApply(payload: ImageCropPayload) {
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.crop.title')),
      mediaUrl: payload.croppedImageUrl,
      thumbUrl: payload.croppedImageUrl,
      ratio: payload.ratio === 'free' ? ratio.value : payload.ratio,
      status: 'ready',
    })
    cropOpen.value = false
  }

  function onRotateApply(payload: ImageRotatePayload) {
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.rotate.title')),
      mediaUrl: payload.rotatedImageUrl,
      thumbUrl: payload.rotatedImageUrl,
      ratio: ratio.value,
      status: 'ready',
    })
    rotateOpen.value = false
  }

  function onAnalyzeGenerate() {
    if (!options.hasImage.value) return
    bridge?.addPortNode?.(options.nodeId.value, 'out', 'text', undefined, {
      title: branchTitle(t('canvas.analyze.title')),
      bodyText: MOCK_IMAGE_ANALYZE_PROMPT,
      prompt: MOCK_IMAGE_ANALYZE_PROMPT,
      status: 'ready',
    })
    analyzeOpen.value = false
  }

  async function onCutoutGenerate() {
    if (!options.hasImage.value) return
    try {
      const cutoutUrl = await createMockCutoutImage(options.imageUrl.value)
      bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
        title: branchTitle(t('canvas.cutout.title')),
        mediaUrl: cutoutUrl,
        thumbUrl: cutoutUrl,
        ratio: ratio.value,
        status: 'ready',
      })
    } catch {
      const { url } = randomCanvasTestImage('character', options.imageUrl.value)
      bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
        title: branchTitle(t('canvas.cutout.title')),
        mediaUrl: url,
        thumbUrl: url,
        ratio: ratio.value,
        status: 'ready',
      })
    }
    cutoutOpen.value = false
  }

  function onOutpaintGenerate(payload: ImageOutpaintPayload) {
    if (!options.hasImage.value) return
    console.log('[canvas outpaint]', payload)
    const { url } = randomCanvasTestImage(undefined, options.imageUrl.value)
    const ratioLabel = payload.ratio === 'original' ? ratio.value : payload.ratio
    bridge?.addPortNode?.(options.nodeId.value, 'out', resultKind.value, undefined, {
      title: branchTitle(t('canvas.outpaint.title')),
      mediaUrl: url,
      thumbUrl: url,
      ratio: ratioLabel,
      status: 'ready',
    })
    outpaintOpen.value = false
  }

  return {
    panoramaOpen,
    upscaleOpen,
    cropOpen,
    rotateOpen,
    analyzeOpen,
    cutoutOpen,
    outpaintOpen,
    tryOpenSharedTool,
    onPanoramaGenerate,
    onUpscaleGenerate,
    onCropApply,
    onRotateApply,
    onAnalyzeGenerate,
    onCutoutGenerate,
    onOutpaintGenerate,
  }
}

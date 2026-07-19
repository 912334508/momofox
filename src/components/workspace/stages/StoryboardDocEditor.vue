<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type CSSProperties } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StoryboardAssetRef, StoryboardContentPart, StoryboardSegment, StoryboardShot } from '@/types'
import NavIcon from '@/components/shared/NavIcon.vue'

export type MentionAsset = {
  id: string
  name: string
  label: string
  thumb: string | null
  kind: string
  group: string
  mediaType?: 'image' | 'video' | 'audio'
}

type MentionTab = 'assets' | 'tools' | 'refs'
type RefScope = 'local' | 'all'

/** 整段分镜文案统一编辑（场景设定 + 各分镜正文）支持 @ 资产 */
const props = defineProps<{
  segment: StoryboardSegment
  mentionAssets: MentionAsset[]
  /** 当前片段（本集范围）已上传的参考主体 */
  localReferences?: MentionAsset[]
  /** 全部（本集各片段汇总）参考主体 */
  allReferences?: MentionAsset[]
}>()

const emit = defineEmits<{
  update: [segment: StoryboardSegment]
}>()

const { t } = useI18n()

const DURATION_PRESETS = [2, 5, 10]

const docRef = ref<HTMLElement | null>(null)
const durationOpenId = ref<string | null>(null)
const customDuration = ref('6')
const mentionOpen = ref(false)
const mentionQuery = ref('')
const mentionIndex = ref(0)
const previewId = ref<string | null>(null)
const durationAnchor = ref<HTMLElement | null>(null)
const syncing = ref(false)
const popPos = ref({ top: 0, left: 0 })
const mentionPos = ref({ top: 0, left: 0 })
const mentionTab = ref<MentionTab>('assets')
const refScope = ref<RefScope>('local')

function filterByQuery(list: MentionAsset[]) {
  const q = mentionQuery.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(
    (a) => a.name.toLowerCase().includes(q) || a.label.toLowerCase().includes(q),
  )
}

const filteredMentions = computed(() => filterByQuery(props.mentionAssets))

const localRefList = computed(() => filterByQuery(props.localReferences ?? []))
const allRefList = computed(() => filterByQuery(props.allReferences ?? []))
const activeRefList = computed(() =>
  refScope.value === 'local' ? localRefList.value : allRefList.value,
)

const activeMentionList = computed(() => {
  if (mentionTab.value === 'refs') return activeRefList.value
  if (mentionTab.value === 'assets') return filteredMentions.value
  return [] as MentionAsset[]
})

const groupedMentions = computed(() => {
  const map = new Map<string, MentionAsset[]>()
  for (const a of filteredMentions.value) {
    const list = map.get(a.group) ?? []
    list.push(a)
    map.set(a.group, list)
  }
  return [...map.entries()]
})

const previewAsset = computed(() => {
  const list = activeMentionList.value
  const id = previewId.value ?? list[mentionIndex.value]?.id
  if (!id) return list[0] ?? null
  return (
    list.find((a) => a.id === id) ??
    props.mentionAssets.find((a) => a.id === id) ??
    (props.localReferences ?? []).find((a) => a.id === id) ??
    (props.allReferences ?? []).find((a) => a.id === id) ??
    list[0] ??
    null
  )
})

function mentionIcon(asset: MentionAsset) {
  if (asset.mediaType === 'video') return 'produce'
  if (asset.mediaType === 'audio') return 'voice'
  if (asset.kind === 'scene') return 'landscape'
  return 'user'
}

function switchMentionTab(tab: MentionTab) {
  mentionTab.value = tab
  mentionIndex.value = 0
  const list = tab === 'refs' ? activeRefList.value : tab === 'assets' ? filteredMentions.value : []
  previewId.value = list[0]?.id ?? null
}

function switchRefScope(scope: RefScope) {
  refScope.value = scope
  mentionIndex.value = 0
  previewId.value = (scope === 'local' ? localRefList.value : allRefList.value)[0]?.id ?? null
}

watch(
  () => props.localReferences?.length,
  (len, prev) => {
    if (mentionOpen.value && mentionTab.value === 'refs' && refScope.value === 'local' && (len ?? 0) > (prev ?? 0)) {
      const last = props.localReferences?.[props.localReferences.length - 1]
      if (last) {
        previewId.value = last.id
        mentionIndex.value = Math.max(0, localRefList.value.findIndex((x) => x.id === last.id))
      }
    }
  },
)

const durationPopStyle = computed(
  (): CSSProperties => ({
    top: `${popPos.value.top}px`,
    left: `${popPos.value.left}px`,
  }),
)

const mentionPopStyle = computed(
  (): CSSProperties => ({
    top: `${mentionPos.value.top}px`,
    left: `${mentionPos.value.left}px`,
  }),
)

watch(
  () => props.segment.id,
  async () => {
    durationOpenId.value = null
    mentionOpen.value = false
    await nextTick()
    renderDoc()
  },
)

onMounted(() => {
  renderDoc()
  document.addEventListener('click', onDocClick)
})

onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
})

function onDocClick(e: MouseEvent) {
  const t = e.target as Node
  if (durationOpenId.value) {
    const pop = document.querySelector('.sb-duration-pop-fixed')
    if (durationAnchor.value?.contains(t) || pop?.contains(t)) return
    durationOpenId.value = null
  }
  if (mentionOpen.value) {
    const pop = document.querySelector('.sb-mention-pop-fixed')
    const el = e.target as HTMLElement | null
    if (docRef.value?.contains(t) || pop?.contains(t)) return
    // 本机上传走隐藏 file input，选文件时不要关掉 @ 面板
    if (el?.closest?.('.sb-ref-file, input[type="file"]')) return
    mentionOpen.value = false
  }
}

function createChip(label: string, thumb: string | null) {
  const chip = document.createElement('span')
  chip.className = 'sb-inline-tag sb-chip'
  chip.contentEditable = 'false'
  chip.dataset.label = label
  if (thumb) chip.dataset.thumb = thumb

  if (thumb) {
    const imgWrap = document.createElement('span')
    imgWrap.className = 'sb-inline-tag-img'
    const img = document.createElement('img')
    img.src = thumb
    img.alt = ''
    imgWrap.appendChild(img)
    chip.appendChild(imgWrap)
  } else {
    const icon = document.createElement('span')
    icon.className = 'sb-chip-icon'
    icon.textContent = '◉'
    chip.appendChild(icon)
  }

  const text = document.createElement('span')
  text.textContent = label
  chip.appendChild(text)
  return chip
}

function appendParts(parent: HTMLElement, parts: StoryboardContentPart[]) {
  for (const part of parts) {
    if (part.type === 'text') parent.appendChild(document.createTextNode(part.text))
    else parent.appendChild(createChip(part.label, part.thumb ?? null))
  }
}

function serializeNode(root: HTMLElement): StoryboardContentPart[] {
  const parts: StoryboardContentPart[] = []
  const pushText = (t: string) => {
    if (!t) return
    const last = parts[parts.length - 1]
    if (last?.type === 'text') last.text += t
    else parts.push({ type: 'text', text: t })
  }

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? '')
      return
    }
    if (!(node instanceof HTMLElement)) return
    // 仅跳过 @ 资产芯片与时长按钮
    if (node.classList.contains('sb-chip') || node.dataset.label) {
      parts.push({
        type: 'asset',
        label: node.dataset.label || node.innerText.trim(),
        thumb: node.dataset.thumb || null,
      })
      return
    }
    if (
      node.classList.contains('sb-duration-wrap') ||
      node.classList.contains('sb-duration') ||
      node.classList.contains('sb-doc-shot-head')
    ) {
      return
    }
    if (node.classList.contains('sb-doc-shot-label')) {
      return
    }
    node.childNodes.forEach(walk)
  }

  root.childNodes.forEach(walk)
  return parts.length ? parts : [{ type: 'text', text: '' }]
}

function shotBodyParts(shot: StoryboardShot): StoryboardContentPart[] {
  const parts = shot.content.map((c) => ({ ...c })) as StoryboardContentPart[]
  if (shot.camera?.trim()) {
    const cam = shot.camera.trim()
    const first = parts[0]
    if (first?.type === 'text') {
      if (!first.text.startsWith(cam)) {
        first.text = `${cam}${/^[，。：:\s]/.test(first.text) ? '' : ' '}${first.text}`
      }
    } else {
      parts.unshift({ type: 'text', text: `${cam} ` })
    }
  }
  return parts
}

function createDurationWidget(shot: StoryboardShot) {
  const durWrap = document.createElement('span')
  durWrap.className = 'sb-duration-wrap'
  durWrap.contentEditable = 'false'
  durWrap.dataset.shotId = shot.id

  const durBtn = document.createElement('button')
  durBtn.type = 'button'
  durBtn.className = 'sb-duration'
  durBtn.dataset.shotId = shot.id
  durBtn.innerHTML = `<span class="sb-duration-ico">▣</span><span class="sb-duration-val">${shot.duration}s</span><span class="sb-duration-caret">▾</span>`
  durBtn.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    openDuration(shot.id, durWrap)
  })
  durWrap.appendChild(durBtn)
  return durWrap
}

/** 新建空白片段：无场景设定、仅单镜时用自由输入模式 */
function isFreeformSegment(seg: StoryboardSegment) {
  return !seg.sceneLabel.trim() && seg.shots.length === 1
}

function shotHasVisibleContent(shot: StoryboardShot) {
  return shot.content.some((c) =>
    c.type === 'asset' ? true : Boolean(c.text.trim()),
  )
}

function renderDoc() {
  const el = docRef.value
  if (!el) return
  syncing.value = true
  el.innerHTML = ''

  if (isFreeformSegment(props.segment)) {
    const shot = props.segment.shots[0]
    const block = document.createElement('div')
    block.className = 'sb-doc-shot sb-doc-shot--freeform'
    block.dataset.shotId = shot.id

    const body = document.createElement('span')
    body.className = 'sb-doc-shot-body'
    body.dataset.role = 'shot-body'
    body.dataset.placeholder = t('storyboard.editorPlaceholder')
    if (shotHasVisibleContent(shot)) {
      appendParts(body, shotBodyParts(shot))
    }
    block.appendChild(body)
    el.appendChild(block)

    requestAnimationFrame(() => {
      syncing.value = false
    })
    return
  }

  const preamble = document.createElement('div')
  preamble.className = 'sb-doc-block'
  preamble.dataset.role = 'preamble'
  preamble.appendChild(document.createTextNode('本片段场景设定在：'))
  preamble.appendChild(createChip(props.segment.sceneLabel, props.segment.sceneThumb ?? null))
  preamble.appendChild(
    document.createTextNode(`。生成一个由以下 ${props.segment.shots.length} 个分镜组成的视频。`),
  )
  el.appendChild(preamble)

  for (const shot of props.segment.shots) {
    const block = document.createElement('div')
    block.className = 'sb-doc-shot'
    block.dataset.shotId = shot.id

    // 标签可编辑；仅时长按钮不可编辑
    const label = document.createElement('span')
    label.className = 'sb-doc-shot-label'
    label.textContent = shot.label
    block.appendChild(label)
    block.appendChild(document.createTextNode(' '))
    block.appendChild(createDurationWidget(shot))
    block.appendChild(document.createTextNode('：'))

    const body = document.createElement('span')
    body.className = 'sb-doc-shot-body'
    body.dataset.role = 'shot-body'
    appendParts(body, shotBodyParts(shot))
    block.appendChild(body)
    el.appendChild(block)
  }

  requestAnimationFrame(() => {
    syncing.value = false
  })
}

function openDuration(shotId: string, anchor: HTMLElement) {
  mentionOpen.value = false
  durationAnchor.value = anchor
  const rect = anchor.getBoundingClientRect()
  popPos.value = { top: rect.bottom + 6, left: rect.left }
  customDuration.value = String(
    props.segment.shots.find((s) => s.id === shotId)?.duration ?? 6,
  )
  durationOpenId.value = durationOpenId.value === shotId ? null : shotId
}

function applyDuration(sec: number) {
  const id = durationOpenId.value
  if (!id) return
  durationOpenId.value = null
  const shots = props.segment.shots.map((s) =>
    s.id === id ? { ...s, duration: sec, camera: undefined } : { ...s, camera: undefined },
  )
  // re-serialize from DOM so we don't lose edits
  const el = docRef.value
  if (el) {
    el.querySelectorAll<HTMLElement>('.sb-doc-shot').forEach((block) => {
      const sid = block.dataset.shotId
      if (!sid) return
      const idx = shots.findIndex((s) => s.id === sid)
      if (idx < 0) return
      const labelEl = block.querySelector('.sb-doc-shot-label')
      const body = block.querySelector<HTMLElement>('.sb-doc-shot-body')
      const label = labelEl?.textContent?.trim()
      shots[idx] = {
        ...shots[idx],
        label: label || shots[idx].label,
        content: body ? serializeNode(body) : shots[idx].content,
      }
    })
  }
  emitSegment(shots)
  nextTick(() => {
    const btn = docRef.value?.querySelector(
      `.sb-duration[data-shot-id="${id}"] .sb-duration-val`,
    )
    if (btn) btn.textContent = `${sec}s`
  })
}

function pickPreset(sec: number) {
  applyDuration(sec)
}

function confirmCustom() {
  const n = Math.max(1, Math.min(60, Number.parseInt(customDuration.value, 10) || 1))
  applyDuration(n)
}

function mapMentionKind(kind: string): StoryboardAssetRef['kind'] {
  if (kind === 'scene' || kind === 'character' || kind === 'prop') return kind
  return 'other'
}

/** 从分镜正文芯片解析本段引用，供底部引用条展示 */
function collectCitedAssets(shots: StoryboardShot[]): StoryboardAssetRef[] {
  const pools: { asset: MentionAsset; role: 'asset' | 'reference' }[] = [
    ...props.mentionAssets.map((a) => ({ asset: a, role: 'asset' as const })),
    ...(props.localReferences ?? []).map((a) => ({ asset: a, role: 'reference' as const })),
    ...(props.allReferences ?? []).map((a) => ({ asset: a, role: 'reference' as const })),
  ]

  const seen = new Set<string>()
  const out: StoryboardAssetRef[] = []

  const pushLabel = (label: string, thumb: string | null) => {
    const hit = pools.find((p) => p.asset.label === label || p.asset.name === label)
    if (hit) {
      if (seen.has(hit.asset.id)) return
      seen.add(hit.asset.id)
      out.push({
        id: hit.asset.id,
        name: hit.asset.name,
        thumb: hit.asset.thumb,
        kind: mapMentionKind(hit.asset.kind),
        role: hit.role,
        mediaType: hit.asset.mediaType ?? 'image',
      })
      return
    }
    const id = `cited_${label}`
    if (seen.has(id)) return
    seen.add(id)
    out.push({
      id,
      name: label,
      thumb,
      kind: 'other',
      role: 'asset',
      mediaType: 'image',
    })
  }

  for (const shot of shots) {
    for (const part of shot.content) {
      if (part.type === 'asset') pushLabel(part.label, part.thumb ?? null)
    }
  }
  return out
}

function emitSegment(shots: StoryboardShot[], sceneLabel?: string, sceneThumb?: string | null) {
  const nextShots = shots.map((s) => ({
    ...s,
    content: s.content.map((c) => ({ ...c })),
    camera: undefined,
  }))
  const nextScene = sceneLabel ?? props.segment.sceneLabel
  const cited = collectCitedAssets(nextShots)
  // 空白自由输入片段：引用条与正文芯片一致；已有模板片段保留原 assets 并合并新引用
  let assets: StoryboardAssetRef[]
  if (!nextScene.trim() && nextShots.length === 1) {
    assets = cited
  } else {
    const seen = new Set(props.segment.assets.map((a) => a.id))
    assets = [...props.segment.assets]
    for (const a of cited) {
      if (seen.has(a.id)) continue
      seen.add(a.id)
      assets.push(a)
    }
  }
  emit('update', {
    ...props.segment,
    sceneLabel: nextScene,
    sceneThumb: sceneThumb !== undefined ? sceneThumb : props.segment.sceneThumb,
    shots: nextShots,
    assets,
    duration: nextShots.reduce((sum, s) => sum + s.duration, 0),
  })
}

function serializeDoc() {
  const el = docRef.value
  if (!el) return

  let sceneLabel = props.segment.sceneLabel
  let sceneThumb: string | null = props.segment.sceneThumb ?? null
  const shotMap = new Map(props.segment.shots.map((s) => [s.id, { ...s, content: [...s.content] }]))

  el.querySelectorAll<HTMLElement>('.sb-doc-block[data-role="preamble"]').forEach((block) => {
    const chip = block.querySelector<HTMLElement>('.sb-chip')
    if (chip?.dataset.label) {
      sceneLabel = chip.dataset.label
      sceneThumb = chip.dataset.thumb || null
    } else {
      const raw = block.innerText
        .replace(/^本片段场景设定在：/, '')
        .replace(/。生成一个由以下[\s\S]*$/, '')
        .trim()
      if (raw) sceneLabel = raw
    }
  })

  el.querySelectorAll<HTMLElement>('.sb-doc-shot').forEach((block) => {
    const id = block.dataset.shotId
    if (!id || !shotMap.has(id)) return
    const labelEl = block.querySelector('.sb-doc-shot-label')
    const body = block.querySelector<HTMLElement>('.sb-doc-shot-body')
    const shot = shotMap.get(id)!
    const label = labelEl?.textContent?.trim()
    if (label) shot.label = label
    shot.content = body ? serializeNode(body) : [{ type: 'text', text: '' }]
    shot.camera = undefined
    shotMap.set(id, shot)
  })

  emitSegment([...shotMap.values()], sceneLabel, sceneThumb)
}

function onEditorInput() {
  if (syncing.value) return
  detectMention()
  serializeDoc()
}

function getCaretClientRect(): DOMRect | null {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return null
  const range = sel.getRangeAt(0).cloneRange()
  range.collapse(false)
  const rects = range.getClientRects()
  if (rects.length > 0) return rects[0]
  const rect = range.getBoundingClientRect()
  if (rect.width || rect.height || rect.top || rect.left) return rect

  const marker = document.createElement('span')
  marker.textContent = '\u200b'
  range.insertNode(marker)
  const measured = marker.getBoundingClientRect()
  const parent = marker.parentNode
  parent?.removeChild(marker)
  parent?.normalize()
  return measured
}

function placeMentionNearCaret() {
  const rect = getCaretClientRect()
  const popW = 420
  const popH = 300
  const pad = 8
  let top = (rect?.bottom ?? 80) + 6
  let left = rect?.left ?? 80

  if (top + popH > window.innerHeight - pad) {
    top = Math.max(pad, (rect?.top ?? top) - popH - 6)
  }
  if (left + popW > window.innerWidth - pad) {
    left = Math.max(pad, window.innerWidth - popW - pad)
  }
  if (left < pad) left = pad
  if (top < pad) top = pad

  mentionPos.value = { top, left }
}

function detectMention() {
  const el = docRef.value
  const sel = window.getSelection()
  if (!el || !sel || !sel.rangeCount) {
    mentionOpen.value = false
    return
  }
  const range = sel.getRangeAt(0)
  if (!el.contains(range.startContainer)) {
    mentionOpen.value = false
    return
  }
  const preRange = range.cloneRange()
  preRange.selectNodeContents(el)
  preRange.setEnd(range.startContainer, range.startOffset)
  const preText = preRange.toString()
  const atMatch = preText.match(/@([^\s@]*)$/)
  if (atMatch) {
    mentionQuery.value = atMatch[1] ?? ''
    mentionTab.value = 'assets'
    refScope.value = 'local'
    mentionOpen.value = true
    mentionIndex.value = 0
    previewId.value = filteredMentions.value[0]?.id ?? null
    placeMentionNearCaret()
  } else {
    mentionOpen.value = false
    mentionQuery.value = ''
  }
}

function onEditorKeydown(e: KeyboardEvent) {
  if (!mentionOpen.value) return
  if (mentionTab.value === 'tools') {
    if (e.key === 'Escape') {
      e.preventDefault()
      mentionOpen.value = false
    }
    return
  }
  const list = activeMentionList.value
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!list.length) return
    mentionIndex.value = Math.min(mentionIndex.value + 1, list.length - 1)
    previewId.value = list[mentionIndex.value]?.id ?? null
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (!list.length) return
    mentionIndex.value = Math.max(mentionIndex.value - 1, 0)
    previewId.value = list[mentionIndex.value]?.id ?? null
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    const item = list[mentionIndex.value]
    if (item) {
      e.preventDefault()
      insertMention(item)
    }
  } else if (e.key === 'Escape') {
    e.preventDefault()
    mentionOpen.value = false
  }
}

function removeAtQueryBeforeCaret() {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return
  const range = sel.getRangeAt(0)
  if (range.startContainer.nodeType !== Node.TEXT_NODE) return
  const textNode = range.startContainer as Text
  const text = textNode.textContent ?? ''
  const end = range.startOffset
  const before = text.slice(0, end)
  const match = before.match(/@([^\s@]*)$/)
  if (!match) return
  const start = end - match[0].length
  textNode.textContent = text.slice(0, start) + text.slice(end)
  const newRange = document.createRange()
  newRange.setStart(textNode, start)
  newRange.collapse(true)
  sel.removeAllRanges()
  sel.addRange(newRange)
}

function insertMention(asset: MentionAsset) {
  const el = docRef.value
  const sel = window.getSelection()
  if (!el || !sel) return
  removeAtQueryBeforeCaret()
  const range = sel.rangeCount ? sel.getRangeAt(0) : null
  const chip = createChip(asset.label, asset.thumb)
  if (range && el.contains(range.startContainer)) {
    range.deleteContents()
    range.insertNode(chip)
    const space = document.createTextNode(' ')
    chip.after(space)
    const after = document.createRange()
    after.setStartAfter(space)
    after.collapse(true)
    sel.removeAllRanges()
    sel.addRange(after)
  } else {
    el.appendChild(chip)
    el.appendChild(document.createTextNode(' '))
  }
  mentionOpen.value = false
  mentionQuery.value = ''
  serializeDoc()
}

function hoverMention(id: string, idx: number) {
  previewId.value = id
  mentionIndex.value = Math.max(0, idx)
}

function focusDoc() {
  docRef.value?.focus()
}

defineExpose({ focusDoc })
</script>

<template>
  <div class="sb-doc-wrap">
    <div
      ref="docRef"
      class="sb-doc"
      contenteditable="true"
      spellcheck="false"
      @input="onEditorInput"
      @keydown="onEditorKeydown"
      @blur="serializeDoc"
    />

    <Teleport to="body">
      <div
        v-if="durationOpenId"
        class="sb-duration-pop sb-duration-pop-fixed"
        :style="durationPopStyle"
        @mousedown.prevent
        @click.stop
      >
        <button
          v-for="sec in DURATION_PRESETS"
          :key="sec"
          type="button"
          class="sb-duration-opt"
          @click="pickPreset(sec)"
        >
          <span class="sb-duration-dot" />
          {{ sec }}s
        </button>
        <div class="sb-duration-custom">
          <input
            v-model="customDuration"
            type="number"
            min="1"
            max="60"
            @keydown.enter.prevent="confirmCustom"
          />
          <span>s</span>
          <button type="button" class="sb-duration-ok" title="确认" @click="confirmCustom">
            <NavIcon name="check" />
          </button>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="mentionOpen"
        class="sb-mention-pop sb-mention-pop-fixed"
        :style="mentionPopStyle"
        @mousedown.prevent
      >
        <div class="sb-mention-left">
          <div class="sb-mention-tabs">
            <button
              type="button"
              class="sb-mention-tab"
              :class="{ active: mentionTab === 'assets' }"
              @click="switchMentionTab('assets')"
            >
              <NavIcon name="assets" />
              {{ t('storyboard.mentionTabAssets') }}
            </button>
            <button
              type="button"
              class="sb-mention-tab"
              :class="{ active: mentionTab === 'tools' }"
              @click="switchMentionTab('tools')"
            >
              <NavIcon name="storyboard" />
              {{ t('storyboard.mentionTabTools') }}
            </button>
            <button
              type="button"
              class="sb-mention-tab"
              :class="{ active: mentionTab === 'refs' }"
              @click="switchMentionTab('refs')"
            >
              <NavIcon name="upload" />
              {{ t('storyboard.mentionTabRefs') }}
            </button>
          </div>

          <template v-if="mentionTab === 'assets'">
            <div class="sb-mention-scroll">
              <template v-for="group in groupedMentions" :key="group[0]">
                <p class="sb-mention-group">{{ group[0] }}</p>
                <button
                  v-for="(asset, ai) in group[1]"
                  :key="asset.id + ai"
                  type="button"
                  class="sb-mention-item"
                  :class="{
                    active: (previewId ?? filteredMentions[mentionIndex]?.id) === asset.id,
                  }"
                  @mouseenter="hoverMention(asset.id, filteredMentions.findIndex((x) => x.id === asset.id))"
                  @click="insertMention(asset)"
                >
                  <span class="sb-mention-avatar">
                    <img v-if="asset.thumb" :src="asset.thumb" :alt="asset.name" />
                    <NavIcon v-else :name="mentionIcon(asset)" />
                  </span>
                  <span class="sb-mention-text">
                    <strong>{{ asset.name }}</strong>
                    <small v-if="asset.label !== asset.name">{{ asset.label }}</small>
                  </span>
                </button>
              </template>
              <p v-if="!filteredMentions.length" class="sb-mention-empty">
                {{ t('storyboard.mentionNoMatch') }}
              </p>
            </div>
            <button type="button" class="sb-mention-footer" disabled>
              {{ t('storyboard.mentionSeriesAssets') }}
              <NavIcon name="chevronRight" />
            </button>
          </template>

          <div v-else-if="mentionTab === 'tools'" class="sb-mention-tools">
            <button type="button" class="sb-mention-tool" disabled>
              <span class="sb-mention-tool-ico">⏱</span>
              <span>
                <strong>{{ t('storyboard.toolAddTime') }}</strong>
                <small>{{ t('storyboard.toolAddTimeDesc') }}</small>
              </span>
            </button>
            <button type="button" class="sb-mention-tool" disabled>
              <span class="sb-mention-tool-ico">◎</span>
              <span>
                <strong>{{ t('storyboard.toolCameraMove') }}</strong>
                <small>{{ t('storyboard.toolCameraMoveDesc') }}</small>
              </span>
            </button>
          </div>

          <template v-else-if="mentionTab === 'refs'">
            <div class="sb-mention-subtabs">
              <button
                type="button"
                class="sb-mention-subtab"
                :class="{ active: refScope === 'local' }"
                @click="switchRefScope('local')"
              >
                {{ t('storyboard.refScopeLocal') }}
              </button>
              <button
                type="button"
                class="sb-mention-subtab"
                :class="{ active: refScope === 'all' }"
                @click="switchRefScope('all')"
              >
                {{ t('storyboard.refScopeAll') }}
              </button>
            </div>
            <div class="sb-mention-scroll">
              <button
                v-for="(asset, ai) in activeRefList"
                :key="asset.id + ai"
                type="button"
                class="sb-mention-item"
                :class="{
                  active: (previewId ?? activeRefList[mentionIndex]?.id) === asset.id,
                }"
                @mouseenter="hoverMention(asset.id, ai)"
                @click="insertMention(asset)"
              >
                <span class="sb-mention-avatar">
                  <img v-if="asset.thumb" :src="asset.thumb" :alt="asset.name" />
                  <NavIcon v-else :name="mentionIcon(asset)" />
                </span>
                <span class="sb-mention-text">
                  <strong>{{ asset.name }}</strong>
                  <small v-if="asset.label !== asset.name">{{ asset.label }}</small>
                </span>
              </button>
              <p v-if="!activeRefList.length" class="sb-mention-empty">
                {{
                  refScope === 'local'
                    ? t('storyboard.mentionNoLocalRefs')
                    : t('storyboard.mentionNoAllRefs')
                }}
              </p>
            </div>
          </template>
        </div>
        <div
          v-if="(mentionTab === 'assets' || mentionTab === 'refs') && previewAsset"
          class="sb-mention-preview"
        >
          <img v-if="previewAsset.thumb" :src="previewAsset.thumb" :alt="previewAsset.name" />
          <div v-else class="sb-mention-preview-ph">
            <NavIcon :name="mentionIcon(previewAsset)" />
          </div>
          <span>{{ previewAsset.name }}</span>
        </div>
      </div>
    </Teleport>
  </div>
</template>

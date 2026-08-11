/**
 * 角色提示词 · 引用芯片序列化
 * 存储：`@[[名称]]` 或 `@[[名称||缩略图url]]`
 * 展示：无 @，加粗 + 背景 + 小图
 */

export type PromptPiece =
  | { type: 'text'; text: string }
  | { type: 'chip'; name: string; thumb?: string }

const CHIP_TOKEN_RE = /@\[\[((?:(?!\]\]).)+)\]\]/g

/** 将存储串拆为文本 / 芯片段 */
export function parsePromptToPieces(raw: string): PromptPiece[] {
  if (!raw) return [{ type: 'text', text: '' }]
  const pieces: PromptPiece[] = []
  let last = 0
  const re = new RegExp(CHIP_TOKEN_RE.source, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    if (m.index > last) {
      pieces.push({ type: 'text', text: raw.slice(last, m.index) })
    }
    const body = m[1] ?? ''
    const sep = body.indexOf('||')
    if (sep >= 0) {
      pieces.push({
        type: 'chip',
        name: body.slice(0, sep),
        thumb: body.slice(sep + 2) || undefined,
      })
    } else {
      pieces.push({ type: 'chip', name: body })
    }
    last = m.index + m[0].length
  }
  if (last < raw.length) pieces.push({ type: 'text', text: raw.slice(last) })
  if (!pieces.length) pieces.push({ type: 'text', text: '' })
  return pieces
}

export function encodeChipToken(name: string, thumb?: string): string {
  if (thumb) return `@[[${name}||${thumb}]]`
  return `@[[${name}]]`
}

export function createMentionChip(name: string, thumb?: string): HTMLSpanElement {
  const chip = document.createElement('span')
  chip.className = 'ff-mention-chip'
  chip.contentEditable = 'false'
  chip.dataset.name = name
  if (thumb) chip.dataset.thumb = thumb

  if (thumb) {
    const imgWrap = document.createElement('span')
    imgWrap.className = 'ff-mention-chip-img'
    const img = document.createElement('img')
    img.src = thumb
    img.alt = ''
    img.draggable = false
    imgWrap.appendChild(img)
    chip.appendChild(imgWrap)
  } else {
    const ph = document.createElement('span')
    ph.className = 'ff-mention-chip-ph'
    ph.setAttribute('aria-hidden', 'true')
    ph.textContent = '◎'
    chip.appendChild(ph)
  }

  const label = document.createElement('span')
  label.className = 'ff-mention-chip-name'
  label.textContent = name
  chip.appendChild(label)
  return chip
}

export function isMentionChip(el: Element): el is HTMLElement {
  return el instanceof HTMLElement && el.classList.contains('ff-mention-chip')
}

function walkSerialize(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push(node.textContent ?? '')
    return
  }
  if (!(node instanceof HTMLElement)) return
  if (isMentionChip(node)) {
    out.push(encodeChipToken(node.dataset.name || node.innerText.trim(), node.dataset.thumb))
    return
  }
  if (node.tagName === 'BR') {
    out.push('\n')
    return
  }
  node.childNodes.forEach((c) => walkSerialize(c, out))
}

export function serializePromptRoot(root: HTMLElement): string {
  const out: string[] = []
  root.childNodes.forEach((c) => walkSerialize(c, out))
  return out.join('').replace(/\u00a0/g, ' ')
}

/**
 * 芯片计为 \uFFFC（1 个占位），用于检测未完成的 @ 关键词
 * 从 root 起点到 selection 的 focus 位置截取
 */
export function getPlainBeforeCaret(root: HTMLElement): string {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return ''

  const node = sel.focusNode ?? sel.anchorNode
  const offset = sel.focusNode != null ? sel.focusOffset : sel.anchorOffset
  if (!node || !root.contains(node)) return ''

  try {
    const endRange = document.createRange()
    endRange.setStart(root, 0)
    // selectNodeContents + setEnd 在部分浏览器对 text 边界更稳
    endRange.selectNodeContents(root)
    endRange.setEnd(node, offset)

    return plainFromRangeContents(endRange.cloneContents())
  } catch {
    // 回退：尝试 focus 在 chip 边界时
    try {
      const r = document.createRange()
      r.selectNodeContents(root)
      if (node.nodeType === Node.ELEMENT_NODE) {
        r.setEnd(node, Math.min(offset, node.childNodes.length))
      } else {
        r.setEnd(node, offset)
      }
      return plainFromRangeContents(r.cloneContents())
    } catch {
      return ''
    }
  }
}

function plainFromRangeContents(frag: DocumentFragment): string {
  const plainParts: string[] = []
  let blockStarted = false
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      plainParts.push((n.textContent ?? '').replace(/\u00a0/g, ' '))
      return
    }
    if (n instanceof HTMLElement) {
      if (isMentionChip(n)) {
        plainParts.push('\uFFFC')
        return
      }
      if (n.tagName === 'BR') {
        plainParts.push('\n')
        return
      }
      // contenteditable 换行 DIV/P：第二块起补换行
      if (n.tagName === 'DIV' || n.tagName === 'P') {
        if (blockStarted) plainParts.push('\n')
        blockStarted = true
      }
      n.childNodes.forEach(walk)
    }
  }
  frag.childNodes.forEach(walk)
  return plainParts.join('')
}

/**
 * 光标前未完成的 @ 词条（任意前文之后均可触发，不要求行首/空格）
 * 例如："你好@" / "  @张" / 芯片后的 "@"
 */
export function matchIncompleteMention(plainBefore: string): { partial: string; length: number } | null {
  // 只认「最后一个 @ … 到光标」之间没有空白/芯片的
  const m = plainBefore.match(/@([^\s@\uFFFC]*)$/)
  if (!m) return null
  // 排除已编码芯片残留（@[[…）中的中间态：用户真打 @ 不会立刻有 [[
  if (m[0].startsWith('@[[')) return null
  return {
    partial: m[1] ?? '',
    length: m[0].length,
  }
}

/** 向前删除 length 个字符（芯片整体算 1） */
export function deletePlainCharsBeforeCaret(length: number): void {
  const sel = window.getSelection()
  if (!sel || length <= 0) return
  for (let i = 0; i < length; i++) {
    // Chromium / WebKit / Firefox 均支持 modify 扩展选区
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(sel as any).modify?.('extend', 'backward', 'character')
    if (sel.isCollapsed) break
    sel.deleteFromDocument()
  }
}

export function insertNodeAtCaret(root: HTMLElement, node: Node, trailingSpace = true): void {
  root.focus()
  const sel = window.getSelection()
  if (!sel) return
  let range: Range
  if (sel.rangeCount && root.contains(sel.anchorNode)) {
    range = sel.getRangeAt(0)
  } else {
    range = document.createRange()
    range.selectNodeContents(root)
    range.collapse(false)
  }
  range.deleteContents()
  range.insertNode(node)
  range.setStartAfter(node)
  range.collapse(true)
  if (trailingSpace && !(node.nodeType === Node.TEXT_NODE)) {
    const space = document.createTextNode('\u00a0')
    range.insertNode(space)
    range.setStartAfter(space)
    range.collapse(true)
  }
  sel.removeAllRanges()
  sel.addRange(range)
}

export function hydratePromptRoot(root: HTMLElement, raw: string): void {
  root.innerHTML = ''
  const pieces = parsePromptToPieces(raw)
  for (const p of pieces) {
    if (p.type === 'text') {
      const parts = p.text.split('\n')
      parts.forEach((line, i) => {
        if (i > 0) root.appendChild(document.createElement('br'))
        if (line) root.appendChild(document.createTextNode(line))
      })
    } else {
      root.appendChild(createMentionChip(p.name, p.thumb))
    }
  }
}

export function placeCaretAtEnd(root: HTMLElement): void {
  root.focus()
  const sel = window.getSelection()
  if (!sel) return
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)
}

export function isPromptEditorEmpty(root: HTMLElement): boolean {
  return serializePromptRoot(root).trim().length === 0
}

/**
 * 文档读取工具 — txt / docx
 * 后续可扩展 PDF 等格式，保持单一入口
 */

const ACCEPT_EXT = ['.txt', '.docx'] as const

export function isSupportedScriptFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return ACCEPT_EXT.some((ext) => name.endsWith(ext))
}

export function scriptAcceptAttr(): string {
  return '.txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
}

/** 读取本地文件为纯文本 */
export async function readDocumentText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.txt')) {
    return readAsText(file)
  }
  if (name.endsWith('.docx')) {
    return readDocx(file)
  }
  throw new Error('仅支持 .txt / .docx 文件')
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsText(file, 'UTF-8')
  })
}

async function readDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth')
  const buffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  const text = result.value?.trim() ?? ''
  if (!text) throw new Error('未能从 Word 文档中提取到文本')
  return text
}

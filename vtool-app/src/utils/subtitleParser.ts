import type { SubtitleEntry } from '../types/subtitle'

/**
 * 解析 SRT 格式字幕文件内容，返回 SubtitleEntry 数组（zh 初始为空）
 */
export function parseSRT(content: string): SubtitleEntry[] {
  const entries: SubtitleEntry[] = []
  // 按空行分割字幕块
  const blocks = content.trim().split(/\r?\n\r?\n/)

  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/)
    if (lines.length < 3) continue

    // 第一行：序号
    const id = parseInt(lines[0].trim(), 10)
    if (isNaN(id)) continue

    // 第二行：时间码 00:00:00,000 --> 00:00:00,000
    const timeLine = lines[1].trim()
    const timeMatch = timeLine.match(
      /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/
    )
    if (!timeMatch) continue

    const startMs = parseSRTTime(timeMatch[1], timeMatch[2], timeMatch[3], timeMatch[4])
    const endMs = parseSRTTime(timeMatch[5], timeMatch[6], timeMatch[7], timeMatch[8])

    // 剩余行：字幕文本
    const en = lines
      .slice(2)
      .join(' ')
      .replace(/<[^>]+>/g, '') // 去除 HTML 标签
      .trim()

    if (en) {
      entries.push({ id, startMs, endMs, en, zh: '' })
    }
  }

  return entries
}

function parseSRTTime(h: string, m: string, s: string, ms: string): number {
  return (
    parseInt(h, 10) * 3600000 +
    parseInt(m, 10) * 60000 +
    parseInt(s, 10) * 1000 +
    parseInt(ms, 10)
  )
}

/**
 * 解析 WebVTT 格式
 */
export function parseVTT(content: string): SubtitleEntry[] {
  // 去掉 WEBVTT 头
  const body = content.replace(/^WEBVTT.*\n/, '').trim()
  // VTT 时间格式: 00:00:00.000 --> 00:00:00.000
  const srtLike = body.replace(/(\d{2}):(\d{2}):(\d{2})\.(\d{3})/g, '$1:$2:$3,$4')
  return parseSRT(srtLike)
}

/**
 * 自动检测格式并解析
 */
export function parseSubtitleFile(filename: string, content: string): SubtitleEntry[] {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'vtt') return parseVTT(content)
  return parseSRT(content) // 默认按 SRT 解析
}

/**
 * 格式化毫秒为 SRT 时间字符串
 */
export function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

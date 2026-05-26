import type { SubtitleEntry } from '../types/subtitle'

/**
 * 二分查找：找到 timeMs 落在 [startMs, endMs] 区间内的字幕条目索引
 * 若当前时间不在任何条目内，返回 -1
 */
export function findSubtitleIndex(entries: SubtitleEntry[], timeMs: number): number {
  if (!entries.length) return -1

  let lo = 0
  let hi = entries.length - 1

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const entry = entries[mid]

    if (timeMs < entry.startMs) {
      hi = mid - 1
    } else if (timeMs > entry.endMs) {
      lo = mid + 1
    } else {
      return mid
    }
  }

  return -1
}

/**
 * 找最近的字幕条目（即便当前时间在两条字幕之间的空白区域）
 * 返回下一条还未开始的字幕索引（用于预读），或 -1
 */
export function findNearestSubtitleIndex(entries: SubtitleEntry[], timeMs: number): number {
  if (!entries.length) return -1

  // 先精确匹配
  const exact = findSubtitleIndex(entries, timeMs)
  if (exact !== -1) return exact

  // 找下一条即将出现的字幕
  let lo = 0
  let hi = entries.length - 1
  let result = -1

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (entries[mid].startMs > timeMs) {
      result = mid
      hi = mid - 1
    } else {
      lo = mid + 1
    }
  }

  return result
}

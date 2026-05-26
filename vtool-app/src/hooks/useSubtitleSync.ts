import { useState, useEffect, useRef } from 'react'
import { findSubtitleIndex } from '../utils/binarySearch'
import type { SubtitleEntry } from '../types/subtitle'

export interface SubtitleSyncState {
  currentIndex: number
  activeEntry: SubtitleEntry | null
}

/**
 * 用 rAF 轮询当前时间，驱动字幕高亮。
 * 比 timeupdate 事件更稳定：避免 ref 在挂载时为 null 导致事件注册失败。
 */
export function useSubtitleSync(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  subtitles: SubtitleEntry[]
) {
  const [currentIndex, setCurrentIndex] = useState(-1)
  const lastIndexRef = useRef(-1)
  const rafRef = useRef<number | null>(null)
  const subtitlesRef = useRef(subtitles)

  // 保持 subtitlesRef 最新，避免 rAF 闭包过期
  useEffect(() => {
    subtitlesRef.current = subtitles
    lastIndexRef.current = -1
    setCurrentIndex(-1)
  }, [subtitles])

  useEffect(() => {
    let running = true

    const tick = () => {
      if (!running) return
      const video = videoRef.current
      const subs = subtitlesRef.current
      if (video && subs.length > 0 && !video.paused && !video.ended) {
        const timeMs = video.currentTime * 1000
        const idx = findSubtitleIndex(subs, timeMs)
        if (idx !== lastIndexRef.current) {
          lastIndexRef.current = idx
          setCurrentIndex(idx)
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)

    return () => {
      running = false
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [videoRef]) // videoRef 是稳定的，只挂载一次

  const activeEntry = currentIndex >= 0 ? subtitles[currentIndex] : null

  return { currentIndex, activeEntry }
}

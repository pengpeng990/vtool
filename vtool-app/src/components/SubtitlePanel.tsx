import React, { useEffect, useRef } from 'react'
import { MessageSquareText } from 'lucide-react'
import { SubtitleEntryItem } from './SubtitleEntry'
import type { SubtitleEntry } from '../types/subtitle'

interface SubtitlePanelProps {
  subtitles: SubtitleEntry[]
  currentIndex: number
  fontSize: number
  activeFontSize: number
  onSeek: (timeMs: number) => void
}

export function SubtitlePanel({ subtitles, currentIndex, fontSize, activeFontSize, onSeek }: SubtitlePanelProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const prevIndexRef = useRef(-1)

  // 自动滚动到高亮条目
  useEffect(() => {
    if (currentIndex < 0 || currentIndex === prevIndexRef.current) return
    prevIndexRef.current = currentIndex

    const container = listRef.current
    if (!container) return

    const target = container.querySelector(`[data-id="${subtitles[currentIndex]?.id}"]`)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [currentIndex, subtitles])

  return (
    <div className="flex flex-col h-full bg-bg-panel/60 border-l border-white/[0.06]">
      {/* 面板标题 */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-white/[0.06]">
        <MessageSquareText size={14} className="text-accent-light" />
        <span className="text-xs font-semibold text-text-secondary">字幕</span>
        {subtitles.length > 0 && (
          <span className="ml-auto text-[10px] text-text-muted bg-bg-elevated px-2 py-0.5 rounded-full">
            {subtitles.length} 条
          </span>
        )}
      </div>

      {/* 字幕列表 */}
      {subtitles.length > 0 ? (
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto divide-y divide-white/[0.03]"
        >
          {subtitles.map((entry, idx) => (
            <SubtitleEntryItem
              key={entry.id}
              entry={entry}
              isActive={idx === currentIndex}
              fontSize={idx === currentIndex ? activeFontSize : fontSize}
              onDoubleClick={(e) => onSeek(e.startMs)}
            />
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-text-muted p-8">
          <div className="w-14 h-14 rounded-xl border border-dashed border-white/10 flex items-center justify-center">
            <MessageSquareText size={22} className="text-white/15" />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-text-muted">暂无字幕</p>
            <p className="text-xs text-text-muted/60 mt-1">加载 .srt 文件或点击「提取字幕」</p>
          </div>
        </div>
      )}
    </div>
  )
}

import React from 'react'
import { formatTime } from '../utils/subtitleParser'
import type { SubtitleEntry } from '../types/subtitle'

interface SubtitleEntryProps {
  entry: SubtitleEntry
  isActive: boolean
  fontSize: number
  onDoubleClick: (entry: SubtitleEntry) => void
}

export function SubtitleEntryItem({
  entry,
  isActive,
  fontSize,
  onDoubleClick,
}: SubtitleEntryProps) {
  return (
    <div
      data-id={entry.id}
      onDoubleClick={() => onDoubleClick(entry)}
      className={`
        px-4 py-3 border-l-2 transition-all duration-200 cursor-pointer select-none
        ${isActive
          ? 'bg-accent/15 border-accent'
          : 'border-transparent hover:bg-white/[0.03] hover:border-white/10'
        }
      `}
    >
      {/* 时间戳 */}
      <span className={`text-[10px] font-mono mb-1.5 block transition-colors duration-200
        ${isActive ? 'text-accent-light' : 'text-text-muted'}`}>
        {formatTime(entry.startMs)}
      </span>

      {/* 英文 */}
      <p
        className={`leading-relaxed transition-all duration-200 font-medium
          ${isActive ? 'text-text-primary' : 'text-text-secondary'}`}
        style={{ fontSize: `${fontSize}px` }}
      >
        {entry.en}
      </p>

      {/* 中文译文 */}
      {entry.zh && (
        <p
          className={`mt-1 leading-relaxed transition-all duration-200
            ${isActive ? 'text-accent-light' : 'text-text-muted'}`}
          style={{ fontSize: `${fontSize - 1}px` }}
        >
          {entry.zh}
        </p>
      )}
    </div>
  )
}

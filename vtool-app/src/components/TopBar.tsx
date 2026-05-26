import React from 'react'
import { FolderOpen, Subtitles, Settings, Film, RefreshCw } from 'lucide-react'

interface TopBarProps {
  videoName: string | null
  hasVideo: boolean
  hasSubtitles: boolean
  isProcessing: boolean
  onOpenVideo: () => void
  onOpenSubtitle: () => void
  onExtractSubtitles: () => void
  onReextract: () => void   // 强制重新提取（跳过缓存）
  onOpenSettings: () => void
}

export function TopBar({
  videoName,
  hasVideo,
  hasSubtitles,
  isProcessing,
  onOpenVideo,
  onOpenSubtitle,
  onExtractSubtitles,
  onReextract,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="glass fixed top-0 left-0 right-0 z-50 h-12 flex items-center px-4 gap-3">
      {/* Logo */}
      <div className="flex items-center gap-2 mr-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-accent to-blue-700 flex items-center justify-center shadow-lg glow-accent">
          <Film size={14} className="text-white" />
        </div>
        <span className="text-sm font-semibold text-text-primary tracking-wide">vTool</span>
      </div>

      <div className="w-px h-5 bg-white/10 mx-1" />

      {/* 打开视频 */}
      <button
        onClick={onOpenVideo}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium 
                   text-text-secondary hover:text-text-primary hover:bg-bg-elevated 
                   transition-all duration-150 cursor-pointer"
      >
        <FolderOpen size={13} />
        打开视频
      </button>

      {/* 加载字幕 */}
      <button
        onClick={onOpenSubtitle}
        disabled={!hasVideo}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium
                   text-text-secondary hover:text-text-primary hover:bg-bg-elevated
                   transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <Subtitles size={13} />
        加载字幕
      </button>

      {/* 提取字幕 + 重新提取 */}
      <div className="flex items-center">
        <button
          onClick={onExtractSubtitles}
          disabled={!hasVideo || isProcessing}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-l-md text-xs font-medium
                     bg-accent/20 text-accent-light hover:bg-accent/30
                     border border-accent/30 hover:border-accent/50
                     transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {isProcessing ? (
            <>
              <span className="w-3 h-3 border-2 border-accent/40 border-t-accent rounded-full animate-spin" />
              处理中...
            </>
          ) : (
            <>
              <span className="text-base leading-none">✦</span>
              提取字幕
            </>
          )}
        </button>
        {/* 重新提取按钮（强制跳过缓存）*/}
        <button
          onClick={onReextract}
          disabled={!hasVideo || isProcessing}
          title="重新提取（强制跳过缓存）"
          className="h-[30px] px-2 rounded-r-md text-xs font-medium
                     bg-accent/20 text-accent-light hover:bg-accent/30
                     border border-l-0 border-accent/30 hover:border-accent/50
                     transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw size={11} />
        </button>
      </div>

      {/* 文件名 */}
      <div className="flex-1 min-w-0 mx-2">
        {videoName ? (
          <span className="text-xs text-text-muted truncate block">
            {videoName}
          </span>
        ) : (
          <span className="text-xs text-text-muted/50">未打开文件</span>
        )}
      </div>

      {/* 状态指示 */}
      {hasSubtitles && (
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-green-500/10 border border-green-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse-slow" />
          <span className="text-xs text-green-400 font-medium">字幕已加载</span>
        </div>
      )}

      {/* 设置 */}
      <button
        onClick={onOpenSettings}
        className="w-8 h-8 flex items-center justify-center rounded-md
                   text-text-muted hover:text-text-primary hover:bg-bg-elevated
                   transition-all duration-150 cursor-pointer"
      >
        <Settings size={15} />
      </button>
    </header>
  )
}

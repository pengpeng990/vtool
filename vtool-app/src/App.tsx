import React, { useRef, useState, useEffect } from 'react'
import { TopBar } from './components/TopBar'
import { VideoPlayer, VideoPlayerHandle } from './components/VideoPlayer'
import { SubtitlePanel } from './components/SubtitlePanel'
import { ProcessingModal } from './components/ProcessingModal'
import { SettingsPanel } from './components/SettingsPanel'
import { useVideoFile } from './hooks/useVideoFile'
import { useSubtitleSync } from './hooks/useSubtitleSync'
import { useSubtitleProcessor } from './hooks/useSubtitleProcessor'
import { useSettings } from './hooks/useSettings'
import { runSidecar, IS_TAURI as isTauri } from './utils/tauriBridge'
import type { SubtitleEntry } from './types/subtitle'

export default function App() {
  const videoPlayerRef = useRef<VideoPlayerHandle>(null)
  const videoElementRef = useRef<HTMLVideoElement | null>(null)
  const stableVideoRef = useRef({
    get current() { return videoPlayerRef.current?.videoElement ?? null }
  })
  const [showSettings, setShowSettings] = useState(false)
  const { settings, setSettings } = useSettings()
  const [processingError, setProcessingError] = useState<string | null>(null)

  const {
    videoUrl,
    videoPath,
    videoName,
    subtitles,
    fileInputRef,
    subtitleInputRef,
    openVideoFile,
    openSubtitleFile,
    handleVideoFileChange,
    handleSubtitleFileChange,
    setSubtitles,
  } = useVideoFile()

  const { currentIndex } = useSubtitleSync(stableVideoRef.current, subtitles)

  const { progress, isProcessing, processSubtitles, reset } = useSubtitleProcessor()

  // 打开新视频后，静默检查是否有缓存字幕，有则自动加载（不弹进度框）
  useEffect(() => {
    if (!videoPath || !isTauri()) return
    // 只在当前没有字幕时才检查缓存
    if (subtitles.length > 0) return

    let cancelled = false
    runSidecar(
      { action: 'check_cache', video_path: videoPath },
      (data) => {
        if (cancelled) return
        if (data.type === 'result') {
          const subs = data.subtitles as SubtitleEntry[]
          if (subs && subs.length > 0) setSubtitles(subs)
        }
      }
    ).catch(() => {/* 静默失败，缓存不存在或读取出错 */})

    return () => { cancelled = true }
  }, [videoPath])

  const handleExtractSubtitles = (forceReextract = false) => {
    if (!videoPath) return
    setProcessingError(null)

    processSubtitles(
      videoPath,
      forceReextract ? [] : subtitles,   // force 时清空已有字幕，强制走 full_pipeline
      settings.translator,
      (result) => {
        setSubtitles(result)
        setTimeout(reset, 1500)
      },
      (msg) => {
        setProcessingError(msg)
        reset()
      },
      forceReextract
    )
  }

  const handleSeek = (timeMs: number) => {
    videoPlayerRef.current?.seekTo(timeMs)
  }

  const showModal = isProcessing || progress.stage === 'done' || progress.stage === 'error'

  return (
    <div className="h-screen flex flex-col bg-bg-base overflow-hidden">
      {/* 顶部工具栏 */}
      <TopBar
        videoName={videoName}
        hasVideo={!!videoUrl}
        hasSubtitles={subtitles.length > 0}
        isProcessing={isProcessing}
        onOpenVideo={openVideoFile}
        onOpenSubtitle={openSubtitleFile}
        onExtractSubtitles={() => handleExtractSubtitles(false)}
        onReextract={() => handleExtractSubtitles(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      {/* 隐藏的文件输入 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mkv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleVideoFileChange(f)
          e.target.value = ''
        }}
      />
      <input
        ref={subtitleInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleSubtitleFileChange(f)
          e.target.value = ''
        }}
      />

      {/* 主内容区 */}
      <main className="flex-1 flex mt-12 overflow-hidden">
        {/* 视频区（60%）*/}
        <div className="flex-[6] min-w-0 overflow-hidden">
          <VideoPlayer
            ref={videoPlayerRef}
            videoUrl={videoUrl}
          />
        </div>

        {/* 字幕面板（40%）*/}
        <div className="flex-[4] min-w-0 overflow-hidden">
          <SubtitlePanel
            subtitles={subtitles}
            currentIndex={currentIndex}
            fontSize={settings.subtitleFontSize}
            activeFontSize={settings.activeFontSize ?? 16}
            onSeek={handleSeek}
          />
        </div>
      </main>

      {/* 处理进度弹窗 */}
      <ProcessingModal
        isVisible={showModal}
        progress={processingError
          ? { stage: 'error', percent: 0, message: processingError }
          : progress
        }
        onCancel={() => { reset(); setProcessingError(null) }}
      />

      {/* 设置面板 */}
      <SettingsPanel
        isOpen={showSettings}
        settings={settings}
        onClose={() => setShowSettings(false)}
        onSettingsChange={setSettings}
      />
    </div>
  )
}

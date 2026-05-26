import React, { useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import {
  Play, Pause, Volume2, VolumeX, Maximize2,
  SkipBack, SkipForward
} from 'lucide-react'
import { useState, useCallback } from 'react'
import { formatTime } from '../utils/subtitleParser'

interface VideoPlayerProps {
  videoUrl: string | null
  onTimeUpdateMs?: (timeMs: number) => void
}

export interface VideoPlayerHandle {
  seekTo: (timeMs: number) => void
  videoElement: HTMLVideoElement | null
}

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  ({ videoUrl, onTimeUpdateMs }, ref) => {
    const videoRef = useRef<HTMLVideoElement>(null)
    const progressRef = useRef<HTMLDivElement>(null)
    const [isPlaying, setIsPlaying] = useState(false)
    const [isMuted, setIsMuted] = useState(false)
    const [volume, setVolume] = useState(1)
    const [currentTime, setCurrentTime] = useState(0)
    const [duration, setDuration] = useState(0)
    const [isDragging, setIsDragging] = useState(false)

    useImperativeHandle(ref, () => ({
      seekTo: (timeMs: number) => {
        if (videoRef.current) {
          videoRef.current.currentTime = timeMs / 1000
        }
      },
      videoElement: videoRef.current,
    }))

    const togglePlay = useCallback(() => {
      const v = videoRef.current
      if (!v) return
      if (v.paused) {
        v.play()
      } else {
        v.pause()
      }
    }, [])

    const toggleMute = useCallback(() => {
      const v = videoRef.current
      if (!v) return
      v.muted = !v.muted
      setIsMuted(v.muted)
    }, [])

    const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
      const v = videoRef.current
      if (!v) return
      const val = parseFloat(e.target.value)
      v.volume = val
      setVolume(val)
      setIsMuted(val === 0)
    }, [])

    const handleProgressClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
      const v = videoRef.current
      if (!v || !duration) return
      const rect = e.currentTarget.getBoundingClientRect()
      const ratio = (e.clientX - rect.left) / rect.width
      v.currentTime = ratio * duration
    }, [duration])

    const skip = useCallback((secs: number) => {
      const v = videoRef.current
      if (v) v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + secs))
    }, [])

    useEffect(() => {
      const v = videoRef.current
      if (!v) return

      const onPlay = () => setIsPlaying(true)
      const onPause = () => setIsPlaying(false)
      const onTimeUpdate = () => {
        setCurrentTime(v.currentTime)
        onTimeUpdateMs && onTimeUpdateMs(v.currentTime * 1000)
      }
      const onDurationChange = () => setDuration(v.duration || 0)
      const onEnded = () => setIsPlaying(false)

      v.addEventListener('play', onPlay)
      v.addEventListener('pause', onPause)
      v.addEventListener('timeupdate', onTimeUpdate)
      v.addEventListener('durationchange', onDurationChange)
      v.addEventListener('ended', onEnded)

      return () => {
        v.removeEventListener('play', onPlay)
        v.removeEventListener('pause', onPause)
        v.removeEventListener('timeupdate', onTimeUpdate)
        v.removeEventListener('durationchange', onDurationChange)
        v.removeEventListener('ended', onEnded)
      }
    }, [])

    // 键盘快捷键
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement) return
        if (e.code === 'Space') { e.preventDefault(); togglePlay() }
        if (e.code === 'ArrowLeft') { e.preventDefault(); skip(-5) }
        if (e.code === 'ArrowRight') { e.preventDefault(); skip(5) }
      }
      window.addEventListener('keydown', handler)
      return () => window.removeEventListener('keydown', handler)
    }, [togglePlay, skip])

    const progress = duration ? (currentTime / duration) * 100 : 0

    return (
      <div className="relative w-full h-full bg-black flex flex-col group">
        {/* Video Element */}
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            className="w-full flex-1 object-contain cursor-pointer"
            onClick={togglePlay}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-muted">
            <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-white/10 flex items-center justify-center">
              <Play size={32} className="text-white/20 ml-1" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-text-secondary">尚未打开视频</p>
              <p className="text-xs text-text-muted mt-1">点击顶部「打开视频」选择文件</p>
              <p className="text-xs text-text-muted/60 mt-0.5">支持 MP4 · MOV · MKV · WebM</p>
            </div>
          </div>
        )}

        {/* 播放暂停遮罩动画 */}
        {videoUrl && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
            style={{ bottom: '56px' }}
          >
            <div
              className={`w-16 h-16 rounded-full bg-black/40 flex items-center justify-center
                          transition-all duration-300 ${isPlaying ? 'opacity-0 scale-75' : 'opacity-0 scale-75'}`}
            >
              {isPlaying ? <Pause size={28} className="text-white" /> : <Play size={28} className="text-white ml-1" />}
            </div>
          </div>
        )}

        {/* 控制条 */}
        {videoUrl && (
          <div className="h-14 bg-gradient-to-t from-black/90 to-transparent px-4 flex flex-col justify-center gap-1.5">
            {/* 进度条 */}
            <div
              ref={progressRef}
              className="w-full h-1 bg-white/10 rounded-full cursor-pointer relative group/progress"
              onClick={handleProgressClick}
            >
              <div
                className="h-full bg-gradient-to-r from-accent to-accent-light rounded-full transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-lg
                           opacity-0 group-hover/progress:opacity-100 transition-opacity duration-150"
                style={{ left: `calc(${progress}% - 6px)` }}
              />
            </div>

            {/* 控制按钮行 */}
            <div className="flex items-center gap-2">
              <button onClick={() => skip(-10)} className="text-white/60 hover:text-white transition-colors cursor-pointer p-1">
                <SkipBack size={14} />
              </button>
              <button
                onClick={togglePlay}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center
                           text-white transition-all duration-150 cursor-pointer"
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
              </button>
              <button onClick={() => skip(10)} className="text-white/60 hover:text-white transition-colors cursor-pointer p-1">
                <SkipForward size={14} />
              </button>

              <span className="text-xs text-white/50 ml-1 font-mono">
                {formatTime(currentTime * 1000)} / {formatTime(duration * 1000)}
              </span>

              <div className="flex-1" />

              {/* 音量 */}
              <div className="flex items-center gap-2">
                <button onClick={toggleMute} className="text-white/60 hover:text-white transition-colors cursor-pointer">
                  {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-16 h-1 accent-accent cursor-pointer"
                />
              </div>

              <button
                onClick={() => videoRef.current?.requestFullscreen()}
                className="text-white/60 hover:text-white transition-colors cursor-pointer p-1 ml-1"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }
)

VideoPlayer.displayName = 'VideoPlayer'

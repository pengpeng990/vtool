import { useState, useCallback, useRef } from 'react'
import { parseSubtitleFile } from '../utils/subtitleParser'
import { IS_TAURI as isTauri, openVideoDialog, openSubtitleDialog, readTextFile } from '../utils/tauriBridge'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { SubtitleEntry } from '../types/subtitle'

export interface VideoFileState {
  videoPath: string | null   // 完整绝对路径（Tauri 用）或 objectURL（浏览器用）
  videoUrl: string | null    // <video src> 用的 URL
  videoName: string | null   // 显示名称
  subtitles: SubtitleEntry[]
  isLoading: boolean
  error: string | null
}

export function useVideoFile() {
  const [state, setState] = useState<VideoFileState>({
    videoPath: null,
    videoUrl: null,
    videoName: null,
    subtitles: [],
    isLoading: false,
    error: null,
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const subtitleInputRef = useRef<HTMLInputElement>(null)
  const prevObjectUrlRef = useRef<string | null>(null)

  // ── 打开视频 ──────────────────────────────────────────────────────────────
  const openVideoFile = useCallback(async () => {
    if (isTauri()) {
      // Tauri：使用原生文件对话框拿到绝对路径
      const absPath = await openVideoDialog()
      if (!absPath) return

      // 释放旧 objectURL
      if (prevObjectUrlRef.current) {
        URL.revokeObjectURL(prevObjectUrlRef.current)
        prevObjectUrlRef.current = null
      }

      const name = absPath.split('/').pop() ?? absPath
      // 使用官方 convertFileSrc，正确处理路径编码和协议转换
      const assetUrl = convertFileSrc(absPath)

      setState(prev => ({
        ...prev,
        videoPath: absPath,
        videoUrl: assetUrl,
        videoName: name,
        error: null,
      }))
    } else {
      // 浏览器：触发 hidden input
      fileInputRef.current?.click()
    }
  }, [])

  // ── 打开字幕 ──────────────────────────────────────────────────────────────
  const openSubtitleFile = useCallback(async () => {
    if (isTauri()) {
      const absPath = await openSubtitleDialog()
      if (!absPath) return

      const content = await readTextFile(absPath)
      const name = absPath.split('/').pop() ?? absPath
      const entries = parseSubtitleFile(name, content)
      setState(prev => ({ ...prev, subtitles: entries }))
    } else {
      subtitleInputRef.current?.click()
    }
  }, [])

  // ── 浏览器 fallback：<input type=file> 回调 ───────────────────────────────
  const handleVideoFileChange = useCallback((file: File) => {
    if (prevObjectUrlRef.current) {
      URL.revokeObjectURL(prevObjectUrlRef.current)
    }
    const url = URL.createObjectURL(file)
    prevObjectUrlRef.current = url
    setState(prev => ({
      ...prev,
      videoPath: file.name, // 浏览器拿不到绝对路径，只有文件名
      videoUrl: url,
      videoName: file.name,
      error: null,
    }))
  }, [])

  const handleSubtitleFileChange = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const content = e.target?.result as string
      const entries = parseSubtitleFile(file.name, content)
      setState(prev => ({ ...prev, subtitles: entries }))
    }
    reader.readAsText(file, 'utf-8')
  }, [])

  const setSubtitles = useCallback((subtitles: SubtitleEntry[]) => {
    setState(prev => ({ ...prev, subtitles }))
  }, [])

  const clearVideo = useCallback(() => {
    if (prevObjectUrlRef.current) {
      URL.revokeObjectURL(prevObjectUrlRef.current)
      prevObjectUrlRef.current = null
    }
    setState({
      videoPath: null,
      videoUrl: null,
      videoName: null,
      subtitles: [],
      isLoading: false,
      error: null,
    })
  }, [])

  return {
    ...state,
    fileInputRef,
    subtitleInputRef,
    openVideoFile,
    openSubtitleFile,
    handleVideoFileChange,
    handleSubtitleFileChange,
    setSubtitles,
    clearVideo,
  }
}

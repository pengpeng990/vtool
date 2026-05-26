import { useState, useCallback } from 'react'
import { runSidecar, IS_TAURI as isTauri } from '../utils/tauriBridge'
import type { ProcessingProgress, ProcessingStage, SubtitleEntry, TranslatorConfig } from '../types/subtitle'

export function useSubtitleProcessor() {
  const [progress, setProgress] = useState<ProcessingProgress>({
    stage: 'idle',
    percent: 0,
    message: '',
  })
  const [isProcessing, setIsProcessing] = useState(false)

  const updateProgress = (stage: ProcessingStage, percent: number, message: string) => {
    setProgress({ stage, percent, message })
  }

  const processSubtitles = useCallback(
    async (
      videoPath: string,
      existingSubtitles: SubtitleEntry[],
      translatorConfig: TranslatorConfig,
      onComplete: (subtitles: SubtitleEntry[]) => void,
      onError: (msg: string) => void,
      forceReextract = false   // true: 强制跳过缓存，重新提取+翻译
    ) => {
      setIsProcessing(true)

      try {
        if (isTauri()) {
          await runSidecarPipeline(videoPath, existingSubtitles, translatorConfig, updateProgress, onComplete, onError, forceReextract)
        } else {
          await mockPipeline(videoPath, existingSubtitles, translatorConfig, updateProgress, onComplete, onError)
        }
      } catch (e) {
        onError(String(e))
      } finally {
        setIsProcessing(false)
      }
    },
    []
  )

  const reset = useCallback(() => {
    setProgress({ stage: 'idle', percent: 0, message: '' })
    setIsProcessing(false)
  }, [])

  return { progress, isProcessing, processSubtitles, reset }
}

// ── Tauri Sidecar 真实实现 ────────────────────────────────────────────────────

async function runSidecarPipeline(
  videoPath: string,
  existingSubtitles: SubtitleEntry[],
  translatorConfig: TranslatorConfig,
  updateProgress: (stage: ProcessingStage, percent: number, msg: string) => void,
  onComplete: (subtitles: SubtitleEntry[]) => void,
  onError: (msg: string) => void,
  forceReextract = false
) {
  let resultSubtitles: SubtitleEntry[] | null = null

  // forceReextract=true 时强制跳过缓存，走完整提取+翻译流程
  const command = existingSubtitles.length > 0 && !forceReextract
    ? {
        action: 'translate',
        video_path: videoPath,
        subtitles: existingSubtitles,
        engine: translatorConfig.engine,
        config: translatorConfig,
      }
    : {
        action: 'full_pipeline',
        video_path: videoPath,
        translator_config: translatorConfig,
        force: forceReextract,
      }

  await runSidecar(command, (data) => {
    if (data.type === 'progress') {
      updateProgress(
        data.stage as ProcessingStage,
        data.percent as number,
        data.message as string
      )
    } else if (data.type === 'result') {
      resultSubtitles = data.subtitles as SubtitleEntry[]
    } else if (data.type === 'error') {
      onError(data.message as string)
    }
  })

  if (resultSubtitles) {
    onComplete(resultSubtitles)
  }
}

// ── 浏览器 Mock 实现 ────────────────────────────────────────────────────────

async function mockPipeline(
  _videoPath: string,
  existingSubtitles: SubtitleEntry[],
  translatorConfig: TranslatorConfig,
  updateProgress: (stage: ProcessingStage, percent: number, msg: string) => void,
  onComplete: (subtitles: SubtitleEntry[]) => void,
  onError: (msg: string) => void
) {
  if (existingSubtitles.length > 0 && translatorConfig.engine !== 'none') {
    updateProgress('translating', 0, '正在翻译字幕...')
    const translated = await mockTranslate(existingSubtitles, (pct) => {
      updateProgress('translating', pct, `翻译中... ${pct}%`)
    })
    updateProgress('done', 100, '翻译完成')
    onComplete(translated)
  } else if (existingSubtitles.length > 0) {
    updateProgress('done', 100, '字幕加载完成（未翻译）')
    onComplete(existingSubtitles)
  } else {
    updateProgress('detecting', 10, '检测中...')
    await sleep(400)
    updateProgress('extracting', 40, '提取中...')
    await sleep(400)
    updateProgress('done', 100, '完成')
    onComplete([])
    onError('浏览器模式：请先手动加载 .srt 文件，Sidecar 提取需 Tauri 环境')
  }
}

async function mockTranslate(
  entries: SubtitleEntry[],
  onProgress: (pct: number) => void
): Promise<SubtitleEntry[]> {
  const result: SubtitleEntry[] = []
  const batchSize = 20
  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize)
    await sleep(150)
    for (const entry of batch) {
      result.push({ ...entry, zh: entry.zh || `[示例译文] ${entry.en}` })
    }
    onProgress(Math.min(100, Math.round(((i + batchSize) / entries.length) * 100)))
  }
  return result
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

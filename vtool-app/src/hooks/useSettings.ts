import { useState, useEffect, useCallback } from 'react'
import type { AppSettings } from '../types/subtitle'

const STORAGE_KEY = 'vtool-settings-v1'

const DEFAULT_SETTINGS: AppSettings = {
  translator: {
    engine: 'deepseek',
    deeplApiKey: '',
    deepseekApiKey: '',
    deepseekModel: 'deepseek-chat',
    ollamaModel: 'qwen2.5:7b',
    ollamaBaseUrl: 'http://localhost:11434',
    asrEngine: 'whisperx',
    openaiApiKey: '',
    openaiWhisperModel: 'whisper-1',
  },
  whisperModel: 'base',
  subtitleFontSize: 13,
  activeFontSize: 16,
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const saved = JSON.parse(raw) as Partial<AppSettings>
    // 深合并：用保存的值覆盖默认值，新增字段用默认值兜底
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      translator: {
        ...DEFAULT_SETTINGS.translator,
        ...(saved.translator ?? {}),
      },
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // 忽略存储失败（私有浏览等情况）
  }
}

export function useSettings() {
  const [settings, setSettingsState] = useState<AppSettings>(loadSettings)

  const setSettings = useCallback((next: AppSettings) => {
    setSettingsState(next)
    saveSettings(next)
  }, [])

  // 初次加载时打印一下，确认读取成功
  useEffect(() => {
    console.log('[useSettings] loaded:', settings.translator.engine, 'asr:', settings.translator.asrEngine)
  }, [])

  return { settings, setSettings }
}

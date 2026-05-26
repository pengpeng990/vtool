// 字幕条目
export interface SubtitleEntry {
  id: number
  startMs: number
  endMs: number
  en: string
  zh: string
}

// 字幕缓存文件格式
export interface SubtitleCache {
  version: string
  videoHash: string
  subtitles: SubtitleEntry[]
  createdAt: string
}

// 处理阶段
export type ProcessingStage =
  | 'idle'
  | 'detecting'
  | 'extracting'
  | 'transcribing'
  | 'translating'
  | 'done'
  | 'error'

// 处理进度
export interface ProcessingProgress {
  stage: ProcessingStage
  percent: number
  message: string
}

// 翻译引擎
export type TranslatorEngine = 'deepl' | 'deepseek' | 'ollama' | 'none'

// ASR 引擎
export type AsrEngine = 'openai_whisper' | 'whisperx'

// 翻译器配置（同时携带 ASR 配置，一起传给 Sidecar）
export interface TranslatorConfig {
  engine: TranslatorEngine
  deeplApiKey?: string
  deepseekApiKey?: string
  deepseekModel?: string
  ollamaModel?: string
  ollamaBaseUrl?: string
  // ASR 配置
  asrEngine?: AsrEngine
  openaiApiKey?: string
  openaiWhisperModel?: string
}

// Whisper 本地模型（WhisperX 用）
export type WhisperModel = 'tiny' | 'base' | 'small' | 'medium' | 'large'

// 应用设置
export interface AppSettings {
  translator: TranslatorConfig
  whisperModel: WhisperModel
  subtitleFontSize: number       // 普通字幕字号
  activeFontSize: number         // 高亮字幕字号
}

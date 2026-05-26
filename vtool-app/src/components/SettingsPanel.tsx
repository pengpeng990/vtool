import React, { useState, useEffect, useCallback } from 'react'
import { X, Key, Cpu, Type, Mic, RefreshCw, CheckCircle2, XCircle, Loader2 } from 'lucide-react'
import type { AppSettings, TranslatorEngine, WhisperModel, AsrEngine } from '../types/subtitle'
import { checkWhisperx, IS_TAURI as isTauri } from '../utils/tauriBridge'
import type { WhisperxStatus } from '../utils/tauriBridge'

interface SettingsPanelProps {
  isOpen: boolean
  settings: AppSettings
  onClose: () => void
  onSettingsChange: (settings: AppSettings) => void
}

const engineOptions: { value: TranslatorEngine; label: string; desc: string }[] = [
  { value: 'deepl', label: 'DeepL API', desc: '质量优秀，需 API Key' },
  { value: 'deepseek', label: 'DeepSeek API', desc: '高性价比，需 API Key' },
  { value: 'ollama', label: 'Ollama (离线)', desc: '完全本机，无需联网' },
  { value: 'none', label: '不翻译', desc: '仅显示英文字幕' },
]

export function SettingsPanel({ isOpen, settings, onClose, onSettingsChange }: SettingsPanelProps) {
  const update = (partial: Partial<AppSettings>) => {
    onSettingsChange({ ...settings, ...partial })
  }

  // WhisperX 安装状态
  const [wxStatus, setWxStatus] = useState<WhisperxStatus | null>(null)
  const [wxChecking, setWxChecking] = useState(false)

  const runCheck = useCallback(async () => {
    setWxChecking(true)
    try {
      const status = await checkWhisperx()
      setWxStatus(status)
    } finally {
      setWxChecking(false)
    }
  }, [])

  // 切换到 whisperx 引擎时自动检测一次
  useEffect(() => {
    if (isOpen && settings.translator.asrEngine === 'whisperx' && !wxStatus && isTauri()) {
      runCheck()
    }
  }, [isOpen, settings.translator.asrEngine])

  if (!isOpen) return null

  return (
    <>
      {/* 背景遮罩 */}
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      {/* 侧边抽屉 */}
      <div className="fixed top-0 right-0 bottom-0 z-50 w-80 glass border-l border-white/[0.08] animate-slide-in-right overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <h2 className="text-sm font-semibold text-text-primary">设置</h2>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md
                       text-text-muted hover:text-text-primary hover:bg-bg-elevated transition-all duration-150 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-6">

          {/* 翻译引擎 */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-md bg-accent/20 flex items-center justify-center">
                <span className="text-[10px]">🌐</span>
              </div>
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">翻译引擎</span>
            </div>
            <div className="flex flex-col gap-2">
              {engineOptions.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-150
                    ${settings.translator.engine === opt.value
                      ? 'bg-accent/10 border-accent/30'
                      : 'bg-bg-elevated/50 border-white/[0.06] hover:border-white/10'
                    }`}
                >
                  <input
                    type="radio"
                    className="mt-0.5 accent-accent"
                    checked={settings.translator.engine === opt.value}
                    onChange={() => update({ translator: { ...settings.translator, engine: opt.value } })}
                  />
                  <div>
                    <p className="text-xs font-medium text-text-primary">{opt.label}</p>
                    <p className="text-[10px] text-text-muted mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* DeepL API Key */}
          {settings.translator.engine === 'deepl' && (
            <section className="animate-fade-in">
              <div className="flex items-center gap-2 mb-3">
                <Key size={12} className="text-text-muted" />
                <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">DeepL API Key</span>
              </div>
              <input
                type="password"
                placeholder="输入 DeepL Free/Pro API Key"
                value={settings.translator.deeplApiKey || ''}
                onChange={(e) => update({ translator: { ...settings.translator, deeplApiKey: e.target.value } })}
                className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                           text-xs text-text-primary placeholder:text-text-muted
                           focus:outline-none focus:border-accent/50 transition-colors duration-150"
              />
              <p className="text-[10px] text-text-muted mt-1.5">
                前往 <span className="text-accent-light">deepl.com/pro-api</span> 获取免费 Key（50万字/月）
              </p>
            </section>
          )}

          {/* DeepSeek API Key */}
          {settings.translator.engine === 'deepseek' && (
            <section className="animate-fade-in">
              <div className="flex items-center gap-2 mb-3">
                <Key size={12} className="text-text-muted" />
                <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">DeepSeek 配置</span>
              </div>
              <div className="flex flex-col gap-2">
                <input
                  type="password"
                  placeholder="输入 DeepSeek API Key"
                  value={settings.translator.deepseekApiKey || ''}
                  onChange={(e) => update({ translator: { ...settings.translator, deepseekApiKey: e.target.value } })}
                  className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                             text-xs text-text-primary placeholder:text-text-muted
                             focus:outline-none focus:border-accent/50 transition-colors duration-150"
                />
                <input
                  type="text"
                  placeholder="模型 (默认: deepseek-chat)"
                  value={settings.translator.deepseekModel || ''}
                  onChange={(e) => update({ translator: { ...settings.translator, deepseekModel: e.target.value } })}
                  className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                             text-xs text-text-primary placeholder:text-text-muted
                             focus:outline-none focus:border-accent/50 transition-colors duration-150"
                />
              </div>
              <p className="text-[10px] text-text-muted mt-1.5">
                前往 <span className="text-accent-light">platform.deepseek.com</span> 获取 API Key
              </p>
            </section>
          )}

          {/* Ollama 配置 */}
          {settings.translator.engine === 'ollama' && (
            <section className="animate-fade-in">
              <div className="flex items-center gap-2 mb-3">
                <Cpu size={12} className="text-text-muted" />
                <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Ollama 配置</span>
              </div>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  placeholder="Base URL (默认: http://localhost:11434)"
                  value={settings.translator.ollamaBaseUrl || ''}
                  onChange={(e) => update({ translator: { ...settings.translator, ollamaBaseUrl: e.target.value } })}
                  className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                             text-xs text-text-primary placeholder:text-text-muted
                             focus:outline-none focus:border-accent/50 transition-colors duration-150"
                />
                <input
                  type="text"
                  placeholder="模型名称 (默认: qwen2.5:7b)"
                  value={settings.translator.ollamaModel || ''}
                  onChange={(e) => update({ translator: { ...settings.translator, ollamaModel: e.target.value } })}
                  className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                             text-xs text-text-primary placeholder:text-text-muted
                             focus:outline-none focus:border-accent/50 transition-colors duration-150"
                />
              </div>
            </section>
          )}

          {/* ASR 语音识别引擎 */}
          <section>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-md bg-blue-500/20 flex items-center justify-center">
                <Mic size={11} className="text-blue-400" />
              </div>
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">语音识别（无字幕视频）</span>
            </div>
            <div className="flex flex-col gap-2">
              {([
                { value: 'openai_whisper', label: 'OpenAI Whisper API', desc: '云端识别，效果最佳，需 API Key' },
                { value: 'whisperx', label: 'WhisperX 本地', desc: '完全离线，需 pip install whisperx' },
              ] as { value: AsrEngine; label: string; desc: string }[]).map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-150
                    ${(settings.translator.asrEngine ?? 'openai_whisper') === opt.value
                      ? 'bg-blue-500/10 border-blue-500/30'
                      : 'bg-bg-elevated/50 border-white/[0.06] hover:border-white/10'
                    }`}
                >
                  <input
                    type="radio"
                    className="mt-0.5 accent-blue-500"
                    checked={(settings.translator.asrEngine ?? 'openai_whisper') === opt.value}
                    onChange={() => {
                      update({ translator: { ...settings.translator, asrEngine: opt.value } })
                      if (opt.value === 'whisperx' && !wxStatus) runCheck()
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-medium text-text-primary">{opt.label}</p>
                      {/* WhisperX 安装状态徽章 */}
                      {opt.value === 'whisperx' && (
                        <span className="flex items-center gap-1">
                          {wxChecking ? (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-text-muted">
                              <Loader2 size={9} className="animate-spin" />
                              检测中
                            </span>
                          ) : wxStatus ? (
                            wxStatus.installed ? (
                              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-green-500/15 text-green-400 border border-green-500/20">
                                <CheckCircle2 size={9} />
                                已安装
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-red-500/15 text-red-400 border border-red-500/20">
                                <XCircle size={9} />
                                未安装
                              </span>
                            )
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-text-muted border border-white/[0.06]">
                              未检测
                            </span>
                          )}
                          <button
                            onClick={(e) => { e.preventDefault(); runCheck() }}
                            className="text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                            title="重新检测"
                          >
                            <RefreshCw size={9} className={wxChecking ? 'animate-spin' : ''} />
                          </button>
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-text-muted mt-0.5">{opt.desc}</p>
                    {/* WhisperX 选中时显示详细状态 */}
                    {opt.value === 'whisperx' && (settings.translator.asrEngine ?? 'openai_whisper') === 'whisperx' && wxStatus && (
                      <p className={`text-[10px] mt-1.5 font-mono leading-relaxed
                        ${wxStatus.installed ? 'text-green-400/80' : 'text-red-400/80'}`}>
                        {wxStatus.detail}
                      </p>
                    )}
                  </div>
                </label>
              ))}
            </div>

            {/* OpenAI API Key */}
            {(settings.translator.asrEngine ?? 'openai_whisper') === 'openai_whisper' && (
              <div className="mt-3 flex flex-col gap-2 animate-fade-in">
                <input
                  type="password"
                  placeholder="OpenAI API Key (sk-...)"
                  value={settings.translator.openaiApiKey || ''}
                  onChange={(e) => update({ translator: { ...settings.translator, openaiApiKey: e.target.value } })}
                  className="w-full bg-bg-elevated border border-white/[0.08] rounded-lg px-3 py-2.5
                             text-xs text-text-primary placeholder:text-text-muted
                             focus:outline-none focus:border-blue-500/50 transition-colors duration-150"
                />
                <p className="text-[10px] text-text-muted">
                  前往 <span className="text-blue-400">platform.openai.com</span> 获取 Key · 约 $0.006/分钟
                </p>
              </div>
            )}

            {/* WhisperX 本地模型选择 */}
            {settings.translator.asrEngine === 'whisperx' && (
              <div className="mt-3 animate-fade-in">
                <p className="text-[10px] text-text-muted mb-2">选择本地模型大小：</p>
                <div className="grid grid-cols-2 gap-2">
                  {([ 
                    { value: 'tiny', label: 'Tiny', size: '~75MB · 最快' },
                    { value: 'base', label: 'Base', size: '~145MB · 快' },
                    { value: 'small', label: 'Small', size: '~460MB · 均衡' },
                    { value: 'medium', label: 'Medium', size: '~1.5GB · 精准' },
                  ] as { value: WhisperModel; label: string; size: string }[]).map((m) => (
                    <button
                      key={m.value}
                      onClick={() => update({ whisperModel: m.value })}
                      className={`flex flex-col items-start p-2.5 rounded-lg border text-left transition-all duration-150 cursor-pointer
                        ${settings.whisperModel === m.value
                          ? 'bg-blue-500/10 border-blue-500/30 text-blue-300'
                          : 'bg-bg-elevated/50 border-white/[0.06] hover:border-white/10 text-text-secondary'
                        }`}
                    >
                      <span className="text-xs font-medium">{m.label}</span>
                      <span className="text-[10px] opacity-60 mt-0.5">{m.size}</span>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-text-muted mt-2">
                  安装命令：<span className="text-text-secondary font-mono">pip install whisperx</span>
                </p>
              </div>
            )}
          </section>

          {/* Whisper 模型（旧区块已合并到 ASR 区，保留字幕字号在下方）*/}

          {/* 字体大小 */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Type size={12} className="text-text-muted" />
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">字幕字号</span>
            </div>

            {/* 普通字幕字号 */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] text-text-muted">普通字幕</span>
                <span className="text-xs text-text-secondary font-mono">{settings.subtitleFontSize}px</span>
              </div>
              <input
                type="range"
                min="11"
                max="20"
                step="1"
                value={settings.subtitleFontSize}
                onChange={(e) => update({ subtitleFontSize: parseInt(e.target.value) })}
                className="w-full accent-accent cursor-pointer"
              />
              {/* 预览 */}
              <p className="mt-2 text-text-secondary leading-relaxed"
                style={{ fontSize: `${settings.subtitleFontSize}px` }}>
                Hello, this is a subtitle.
              </p>
              {settings.activeFontSize > 0 && (
                <p className="mt-0.5 text-text-muted leading-relaxed"
                  style={{ fontSize: `${settings.subtitleFontSize - 1}px` }}>
                  这是一段示例中文译文。
                </p>
              )}
            </div>

            {/* 高亮字幕字号 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] text-text-muted">高亮字幕</span>
                <span className="text-xs text-accent-light font-mono">{settings.activeFontSize ?? 16}px</span>
              </div>
              <input
                type="range"
                min="11"
                max="28"
                step="1"
                value={settings.activeFontSize ?? 16}
                onChange={(e) => update({ activeFontSize: parseInt(e.target.value) })}
                className="w-full accent-accent cursor-pointer"
              />
              {/* 预览（模拟高亮样式）*/}
              <div className="mt-2 px-3 py-2 rounded-lg bg-accent/15 border-l-2 border-accent">
                <p className="text-text-primary font-medium leading-relaxed"
                  style={{ fontSize: `${settings.activeFontSize ?? 16}px` }}>
                  Hello, this is a subtitle.
                </p>
                <p className="mt-0.5 text-accent-light leading-relaxed"
                  style={{ fontSize: `${(settings.activeFontSize ?? 16) - 1}px` }}>
                  这是一段示例中文译文。
                </p>
              </div>
            </div>
          </section>

        </div>
      </div>
    </>
  )
}

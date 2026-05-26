import React from 'react'
import type { ProcessingProgress } from '../types/subtitle'

interface ProcessingModalProps {
  isVisible: boolean
  progress: ProcessingProgress
  onCancel?: () => void
}

const stageLabels: Record<string, string> = {
  idle: '空闲',
  detecting: '检测字幕流',
  extracting: '提取字幕',
  transcribing: 'ASR 语音识别',
  translating: '翻译中',
  done: '完成',
  error: '出错',
}

const stageIcons: Record<string, string> = {
  detecting: '🔍',
  extracting: '📄',
  transcribing: '🎙️',
  translating: '🌐',
  done: '✅',
  error: '❌',
}

export function ProcessingModal({ isVisible, progress, onCancel }: ProcessingModalProps) {
  if (!isVisible) return null

  const label = stageLabels[progress.stage] || progress.stage
  const icon = stageIcons[progress.stage] || '⏳'
  const isDone = progress.stage === 'done'
  const isError = progress.stage === 'error'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* 背景遮罩 */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* 弹窗卡片 */}
      <div className="relative glass rounded-2xl p-8 w-80 shadow-2xl animate-fade-in">
        {/* 图标 */}
        <div className="text-4xl text-center mb-4">{icon}</div>

        {/* 阶段标题 */}
        <h3 className="text-base font-semibold text-text-primary text-center mb-1">
          {label}
        </h3>

        {/* 消息 */}
        <p className="text-xs text-text-muted text-center mb-6 min-h-[16px]">
          {progress.message}
        </p>

        {/* 进度条 */}
        {!isDone && !isError && (
          <div className="mb-4">
            <div className="flex justify-between text-[10px] text-text-muted mb-1.5">
              <span>进度</span>
              <span>{progress.percent}%</span>
            </div>
            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-accent to-accent-light rounded-full transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* 完成状态 */}
        {isDone && (
          <div className="w-full h-1.5 bg-green-500/30 rounded-full overflow-hidden mb-4">
            <div className="h-full bg-green-500 rounded-full w-full" />
          </div>
        )}

        {/* 错误状态 */}
        {isError && (
          <div className="text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2 mb-4 text-center">
            {progress.message}
          </div>
        )}

        {/* 取消按钮 */}
        {!isDone && onCancel && (
          <button
            onClick={onCancel}
            className="w-full text-xs text-text-muted hover:text-text-secondary
                       py-2 rounded-lg hover:bg-white/5 transition-all duration-150 cursor-pointer"
          >
            取消
          </button>
        )}
      </div>
    </div>
  )
}

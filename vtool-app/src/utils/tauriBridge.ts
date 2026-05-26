/**
 * Tauri IPC 桥接层
 * - Tauri 环境：通过 Rust invoke + event 调用 Python Sidecar
 * - 浏览器环境：Mock 实现，方便前端独立调试
 *
 * Tauri 2.x 官方检测方式：isTauri() 来自 @tauri-apps/api/core
 * 检测 globalThis.isTauri，而非 window.__TAURI__
 */

// 直接使用官方 isTauri()，永远准确
import { isTauri } from '@tauri-apps/api/core'

// 兼容旧代码导出
export { isTauri as IS_TAURI }

// ── 文件系统操作 ────────────────────────────────────────────────────────────

export async function readTextFile(path: string): Promise<string> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<string>('read_text_file', { path })
  }
  throw new Error('readTextFile 仅在 Tauri 环境可用')
}

export async function writeTextFile(path: string, content: string): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke('write_text_file', { path, content })
  }
  throw new Error('writeTextFile 仅在 Tauri 环境可用')
}

export async function fileExists(path: string): Promise<boolean> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<boolean>('file_exists', { path })
  }
  return false
}

// ── 文件对话框 ──────────────────────────────────────────────────────────────

export async function openVideoDialog(): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const result = await open({
      filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi'] }],
    })
    return typeof result === 'string' ? result : null
  }
  return null
}

export async function openSubtitleDialog(): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const result = await open({
      filters: [{ name: 'Subtitle', extensions: ['srt', 'vtt', 'ass', 'ssa'] }],
    })
    return typeof result === 'string' ? result : null
  }
  return null
}

// ── WhisperX 安装检测 ────────────────────────────────────────────────────────

export interface WhisperxStatus {
  installed: boolean
  detail: string
}

export async function checkWhisperx(): Promise<WhisperxStatus> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<WhisperxStatus>('check_whisperx')
  }
  return { installed: false, detail: '仅在 Tauri 环境可检测' }
}

// ── Python Sidecar 调用（通过 Rust IPC + Tauri Event）────────────────────────

export type SidecarProgressCallback = (data: Record<string, unknown>) => void

/**
 * 调用 Rust 端 run_sidecar 命令，监听 sidecar://line event 接收流式输出。
 */
export async function runSidecar(
  command: Record<string, unknown>,
  onData: SidecarProgressCallback
): Promise<void> {
  if (!isTauri()) {
    console.error('[runSidecar] NOT in Tauri env, isTauri()=false')
    throw new Error('Sidecar 仅在 Tauri 环境可用')
  }
  console.log('[runSidecar] start, command=', command.action)

  const { invoke } = await import('@tauri-apps/api/core')
  const { listen } = await import('@tauri-apps/api/event')

  let resolve!: () => void
  let reject!: (e: Error) => void
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej })

  const unlisten = await listen<{ event_type: string; payload: string }>(
    'sidecar://line',
    (event) => {
      const { event_type, payload } = event.payload
      console.log('[sidecar event]', event_type, payload.slice(0, 120))
      if (event_type === 'data') {
        const line = payload.trim()
        if (!line) return
        try { onData(JSON.parse(line)) } catch (e) {
          console.warn('[sidecar] JSON parse failed:', line, e)
        }
      } else if (event_type === 'done') {
        console.log('[runSidecar] done')
        unlisten()
        resolve()
      } else if (event_type === 'error') {
        console.error('[runSidecar] error:', payload)
        unlisten()
        reject(new Error(payload))
      }
    }
  )
  console.log('[runSidecar] listener registered, invoking run_sidecar...')

  invoke('run_sidecar', { commandJson: JSON.stringify(command) })
    .then(() => console.log('[runSidecar] invoke ok'))
    .catch((err: unknown) => {
      console.error('[runSidecar] invoke failed:', err)
      unlisten()
      reject(err as Error)
    })

  return promise
}

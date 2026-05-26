// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use tauri::AppHandle;
use tauri::Emitter;
use serde::{Deserialize, Serialize};

// ── 类型定义 ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SidecarEvent {
    pub event_type: String, // "data" | "done" | "error"
    pub payload: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WhisperxStatus {
    pub installed: bool,
    pub detail: String, // 成功时显示版本信息，失败时显示缺失的包
}

// ── IPC 命令 ──────────────────────────────────────────────────────────────────

/// 读取文本文件（用于缓存读取）
#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

/// 写入文本文件（用于缓存写入）
#[tauri::command]
async fn write_text_file(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

/// 检查文件是否存在
#[tauri::command]
async fn file_exists(path: String) -> bool {
    PathBuf::from(&path).exists()
}

/// 获取文件的 asset:// URL（用于视频播放）
#[tauri::command]
async fn get_asset_url(_app: AppHandle, path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    let canonical = p.canonicalize().map_err(|e| e.to_string())?;
    let encoded: String = canonical
        .to_string_lossy()
        .split('/')
        .map(|seg| {
            seg.chars()
                .flat_map(|c| {
                    if c.is_alphanumeric() || "._-~".contains(c) {
                        vec![c]
                    } else {
                        format!("%{:02X}", c as u32).chars().collect::<Vec<_>>()
                    }
                })
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("/");
    Ok(format!("asset://localhost/{}", encoded.trim_start_matches('/')))
}

/// 检测 WhisperX 是否已正确安装
/// 按优先级尝试多个 python3 路径，解决 Tauri 启动时 PATH 不含 Homebrew 的问题
#[tauri::command]
async fn check_whisperx() -> WhisperxStatus {
    let check_script = r#"
import sys
missing = []
versions = []
for pkg, attr in [('whisperx', None), ('ctranslate2', '__version__'), ('soundfile', '__version__'), ('torch', '__version__')]:
    try:
        m = __import__(pkg)
        ver = getattr(m, attr, '') if attr else ''
        versions.append(f'{pkg}{(" " + ver) if ver else ""}')
    except ImportError:
        missing.append(pkg)
if missing:
    print('MISSING:' + ','.join(missing))
else:
    print('OK:' + ' | '.join(versions))
"#;

    // Tauri 启动时 PATH 不含 Homebrew，按优先级逐个尝试
    let python_candidates = [
        "/opt/homebrew/bin/python3",           // Apple Silicon Homebrew
        "/opt/homebrew/opt/python@3.13/libexec/bin/python3",
        "/opt/homebrew/opt/python@3.12/libexec/bin/python3",
        "/opt/homebrew/opt/python@3.11/libexec/bin/python3",
        "/usr/local/bin/python3",              // Intel Homebrew
        "/usr/bin/python3",                    // 系统自带（兜底）
        "python3",                             // PATH 中查找
    ];

    for python in &python_candidates {
        let result = std::process::Command::new(python)
            .args(["-c", check_script])
            .output();

        if let Ok(out) = result {
            if out.status.success() || !out.stdout.is_empty() {
                let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if stdout.starts_with("OK:") {
                    return WhisperxStatus {
                        installed: true,
                        detail: stdout.trim_start_matches("OK:").trim().to_string(),
                    };
                } else if stdout.starts_with("MISSING:") {
                    let missing = stdout.trim_start_matches("MISSING:").trim();
                    return WhisperxStatus {
                        installed: false,
                        detail: format!("缺少依赖: {}（使用 {}）", missing, python),
                    };
                }
                // 该解释器无输出，继续尝试下一个
            }
        }
        // 该路径不存在，继续
    }

    WhisperxStatus {
        installed: false,
        detail: "未找到可用的 python3（尝试了 Homebrew 和系统路径）".to_string(),
    }
}


/// event name: "sidecar://line"
/// event payload: SidecarEvent { event_type: "data"|"done"|"error", payload: String }
#[tauri::command]
async fn run_sidecar(app: AppHandle, command_json: String) -> Result<(), String> {
    eprintln!("[run_sidecar] called");

    // PyInstaller 二进制冷启动慢（20-30s），改为直接用 python3 运行脚本
    // 按优先级找 python3
    let python_paths = [
        "/opt/homebrew/opt/python@3.13/libexec/bin/python3",
        "/opt/homebrew/bin/python3",
        "/usr/local/bin/python3",
        "python3",
    ];
    let sidecar_script = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent().unwrap()
        .join("sidecar/main.py");

    let python = python_paths.iter()
        .find(|p| std::path::Path::new(p).exists() || p == &&"python3")
        .copied()
        .unwrap_or("python3");

    eprintln!("[run_sidecar] using python={python}, script={}", sidecar_script.display());

    let mut cmd = std::process::Command::new(python);
    cmd.arg(&sidecar_script)
       .arg(&command_json)
       .stdout(std::process::Stdio::piped())
       .stderr(std::process::Stdio::piped());

    let mut child = cmd.spawn()
        .map_err(|e| format!("启动 python sidecar 失败: {e}"))?;

    let stdout = child.stdout.take().unwrap();
    let stderr_pipe = child.stderr.take().unwrap();

    // 读 stdout 行
    tauri::async_runtime::spawn(async move {
        use std::io::{BufRead, BufReader};
        let reader = BufReader::new(stdout);
        for line in reader.lines() {
            match line {
                Ok(l) if !l.trim().is_empty() => {
                    // 安全截断：按字符边界，避免切断 UTF-8 多字节字符导致 panic
                    let preview: String = l.chars().take(120).collect();
                    eprintln!("[sidecar stdout] {preview}");
                    let _ = app.emit("sidecar://line", SidecarEvent {
                        event_type: "data".into(),
                        payload: l,
                    });
                }
                Err(e) => { eprintln!("[sidecar stdout err] {e}"); break; }
                _ => {}
            }
        }
        // stdout 结束 = 进程退出
        eprintln!("[sidecar] stdout closed, emitting done");
        let _ = app.emit("sidecar://line", SidecarEvent {
            event_type: "done".into(),
            payload: String::new(),
        });
    });

    // 读 stderr（仅日志，不 emit）
    tauri::async_runtime::spawn(async move {
        use std::io::{BufRead, BufReader};
        let reader = BufReader::new(stderr_pipe);
        for line in reader.lines().flatten() {
            if !line.trim().is_empty() {
                let preview: String = line.chars().take(200).collect();
                eprintln!("[sidecar stderr] {preview}");
            }
        }
    });

    Ok(())
}

// ── 主程序 ──────────────────────────────────────────────────────────────────

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file,
            file_exists,
            get_asset_url,
            check_whisperx,
            run_sidecar,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

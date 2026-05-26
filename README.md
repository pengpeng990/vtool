# vTool — Mac 英文视频字幕工具

基于 **Tauri 2.0 + React + Python Sidecar** 构建的 macOS 本地视频字幕学习工具。

## 功能

- 📹 播放本地视频（MP4/MOV/MKV/WebM）
- 📄 手动加载 `.srt` / `.vtt` 外挂字幕
- 🔍 自动提取视频内嵌字幕（需 ffmpeg）
- 🎙️ WhisperX ASR 识别无字幕视频（P2）
- 🌐 DeepL / Ollama 翻译英文字幕为中文
- ✨ 字幕面板随播放时间轴自动高亮 + 滚动
- 💾 字幕 JSON 缓存，再次打开秒加载

## 快速开始（浏览器预览模式）

```bash
cd vtool-app
npm install
npm run dev
# 浏览器打开 http://localhost:5173
# 可使用「打开视频」+ 「加载字幕」完整体验 P0 功能
```

## 完整 Tauri 应用开发

### 前置条件

```bash
# 1. 安装 Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 2. 安装 Tauri CLI
cargo install tauri-cli --version "^2.0"

# 3. 安装 Python 依赖
cd sidecar
pip install -r requirements.txt

# 4. 安装 ffmpeg（用于字幕提取）
brew install ffmpeg
```

### 启动开发环境

```bash
# 根目录
cd src-tauri
cargo tauri dev
```

### 打包发布

```bash
# 1. 打包 Python Sidecar
cd sidecar
pip install pyinstaller
pyinstaller --onefile --name vtool-sidecar main.py
cp dist/vtool-sidecar ../src-tauri/sidecar/

# 2. 构建 macOS .app / .dmg
cd src-tauri
cargo tauri build
```

## 目录结构

```
vTool/
├── vtool-app/          # React 前端（Vite + TypeScript + Tailwind）
│   ├── src/
│   │   ├── components/ # UI 组件
│   │   ├── hooks/      # 状态 Hooks
│   │   ├── types/      # TypeScript 类型
│   │   └── utils/      # 工具函数
│   └── package.json
├── sidecar/            # Python 音视频处理器
│   ├── main.py         # CLI 入口
│   ├── extractor.py    # ffmpeg 字幕提取
│   ├── transcriber.py  # WhisperX ASR
│   ├── translator.py   # DeepL / Ollama 翻译
│   ├── cache.py        # 字幕缓存
│   └── requirements.txt
├── src-tauri/          # Tauri/Rust 核心（集成 Rust 环境后启用）
│   ├── src/main.rs
│   ├── tauri.conf.json
│   └── capabilities/default.json
└── README.md
```

## 翻译引擎配置

### DeepL（推荐）
1. 前往 https://www.deepl.com/pro-api 注册免费账号
2. 获取 API Key（免费额度 50万字/月）
3. 在应用设置面板输入 API Key

### Ollama（完全离线）
```bash
# 安装 Ollama
brew install ollama

# 拉取中文翻译模型
ollama pull qwen2.5:7b

# 启动服务
ollama serve
```
在设置面板选择「Ollama」引擎，Base URL 填 `http://localhost:11434`。

## 快捷键

| 快捷键 | 功能 |
|--------|------|
| `空格` | 播放 / 暂停 |
| `←` | 后退 5 秒 |
| `→` | 前进 5 秒 |
| 双击字幕条目 | 跳转到该时间点 |

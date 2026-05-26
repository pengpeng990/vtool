---
name: vTool-mac-subtitle-app
overview: 基于 Tauri 2.0 + React + Python Sidecar 方案，分 P0~P3 四阶段构建 Mac 英文视频字幕应用：视频播放、字幕提取、中文翻译、时间轴高亮面板。
design:
  architecture:
    framework: react
    component: shadcn
  styleKeywords:
    - 深色极简
    - 专注学习氛围
    - Glassmorphism 轻量质感
    - 双栏分屏布局
    - 高亮聚焦对比
    - 流畅微动画
  fontSystem:
    fontFamily: Inter
    heading:
      size: 16px
      weight: 600
    subheading:
      size: 14px
      weight: 500
    body:
      size: 13px
      weight: 400
  colorSystem:
    primary:
      - "#3B82F6"
      - "#60A5FA"
    background:
      - "#0F1117"
      - "#1A1D27"
      - "#242836"
    text:
      - "#F1F5F9"
      - "#94A3B8"
      - "#64748B"
    functional:
      - "#22C55E"
      - "#EF4444"
      - "#F59E0B"
      - "#3B82F6"
todos:
  - id: p0-scaffold
    content: 初始化 Tauri 2.0 + React + TypeScript 项目骨架，配置 Tailwind CSS 和 shadcn/ui 深色主题，完成双栏布局 App.tsx 和 TopBar
    status: completed
  - id: p0-player
    content: 实现 VideoPlayer 组件（本地文件选择、asset:// 协议播放、自定义控制条）和 useVideoFile hook
    status: completed
    dependencies:
      - p0-scaffold
  - id: p0-subtitle-panel
    content: 实现 SubtitlePanel、SubtitleEntry 组件，完成 useSubtitleSync hook（二分查找 + 自动滚动）和 subtitleParser.ts（SRT 解析），支持手动加载外挂 SRT 文件并高亮联动
    status: completed
    dependencies:
      - p0-scaffold
  - id: p1-sidecar
    content: 搭建 Python Sidecar（main.py + extractor.py），配置 Tauri sidecar 权限，用 [skill:FFmpeg Video Editor] 生成 ffmpeg 字幕检测和提取命令，实现 ProcessingModal 进度展示
    status: completed
    dependencies:
      - p0-player
      - p0-subtitle-panel
  - id: p1-translation
    content: 实现 translator.py（DeepL 批量翻译）和 cache.py（MD5 缓存读写），完成 useSubtitleProcessor hook，打通「打开视频→提取字幕→翻译→字幕面板展示」完整链路
    status: completed
    dependencies:
      - p1-sidecar
  - id: p2-asr
    content: 集成 WhisperX ASR（transcriber.py），支持无字幕视频识别，实现实时进度流推送到前端进度条，添加 Ollama 离线翻译后备方案
    status: completed
    dependencies:
      - p1-translation
  - id: p3-polish
    content: 完成 SettingsPanel（翻译引擎切换、模型选择、API Key 配置、字体调节），双击字幕跳转时间点，PyInstaller 打包 Python Sidecar，生成 macOS .dmg 分发包
    status: completed
    dependencies:
      - p2-asr
---

## 用户需求

基于已确认的架构设计方案，构建一个运行在 macOS 上的英文视频字幕工具（vTool），分 P0~P3 四个阶段完整实现以下功能：

## 产品概述

vTool 是一款面向 macOS 的本地化英文视频学习辅助工具，支持视频播放、英文字幕提取（内嵌字幕 + ASR 两条路径）、中英双语字幕翻译，以及播放时字幕独立面板随时间线自动高亮。所有处理均在本机完成，优先保障隐私。

## 核心功能

- **P0 基础骨架**：Tauri 2.0 + React 项目初始化；本地视频文件选择与 HTML5 播放；手动加载 `.srt` 外挂字幕文件；独立字幕面板展示英/中双列，随 `timeupdate` 自动高亮当前行并滚动至视图中心
- **P1 字幕提取 + 翻译**：Python Sidecar 集成；ffmpeg 自动检测并提取视频内嵌字幕（SRT/ASS）；DeepL API 批量翻译英文字幕为中文；字幕 JSON 缓存写入 `{videoname}.vtool.json`，再次打开秒加载
- **P2 ASR 无字幕支持**：WhisperX 离线 ASR 识别无字幕视频；前端展示识别进度条；支持 tiny/base/medium 模型切换；Ollama + qwen 可选离线翻译模式
- **P3 体验打磨 + 打包**：UI 精细化（深色主题、字体大小调节、双击字幕跳转时间点）；翻译引擎切换设置页；PyInstaller 将 Python Sidecar 打包为单文件可执行；生成 macOS `.dmg` 分发包

## 技术栈

- **应用框架**：Tauri 2.0（Rust 后端 + WebView 前端）
- **前端**：React 18 + TypeScript + Vite + Tailwind CSS
- **UI 组件**：shadcn/ui（适配深色主题）
- **视频播放**：HTML5 `<video>` 原生 API（Tauri WebView 支持本地文件协议）
- **Python Sidecar**：Python 3.11，通过 Tauri Sidecar 机制调用
- **字幕提取**：ffmpeg-python（内嵌字幕）+ WhisperX（ASR）
- **翻译**：DeepL Python SDK（默认）/ Ollama HTTP API（离线备选）
- **打包**：PyInstaller（Python → 单文件）+ Tauri bundler（`.dmg`）

---

## 实现思路

### 整体架构

Tauri 作为宿主，承载 React WebView 前端（视频播放 + 字幕面板双栏布局）和 Python Sidecar 子进程（字幕提取 + 翻译）。前后端通过 Tauri IPC（`invoke` + `emit` 事件）通信，字幕处理结果以 JSON 写入本地缓存文件，避免重复计算。

```mermaid
graph TD
    A[React UI] -->|invoke| B[Tauri Rust Core]
    B -->|spawn sidecar| C[Python Sidecar]
    C -->|ffmpeg| D[内嵌字幕提取]
    C -->|WhisperX| E[ASR 识别]
    C -->|DeepL/Ollama| F[翻译]
    C -->|JSON| G[缓存文件 .vtool.json]
    B -->|emit event| A
    A -->|timeupdate| H[字幕高亮引擎]
```

### 关键技术决策

1. **视频播放**：Tauri 2.0 配置 `asset` 协议访问本地文件系统，HTML5 `<video>` 可直接加载 `asset://localhost/path/to/video.mp4`，无需转码，支持 MP4/MOV；MKV 通过 ffmpeg remux 为 MP4（快速，不重编码）
2. **字幕同步**：`timeupdate` 事件 + 二分查找（O(log n)）定位当前字幕条目，比线性扫描显著降低 CPU 占用；高亮后用 `scrollIntoView({ behavior: 'smooth' })` 实现平滑滚动
3. **Sidecar 通信**：使用 Tauri `shell` 插件的 `Command.sidecar` + stdout/stderr 流式读取，支持实时进度推送（WhisperX 进度条）
4. **缓存策略**：以视频文件 MD5（取前 4KB 计算，毫秒级）为 key，写入同目录 `.vtool.json`，格式为 `{ version, subtitles: [{id, startMs, endMs, en, zh}] }`

### 性能考量

- 字幕条目数一般 500~3000 条，二分查找每次 `timeupdate`（约 4Hz）耗时 < 0.1ms，无性能问题
- WhisperX 使用 `base` 模型作为默认（~75MB，1小时视频约 3~5 分钟），提供模型切换选项
- DeepL 翻译批量请求，每批 50 条，避免单次请求过大

---

## 目录结构

```
vTool/
├── src-tauri/                          # [NEW] Tauri/Rust 核心
│   ├── src/
│   │   ├── main.rs                     # [NEW] Tauri 应用入口，注册 IPC 命令（open_file_dialog, run_sidecar, read_cache, write_cache）
│   │   └── lib.rs                      # [NEW] Tauri commands 实现：文件选择对话框、缓存 R/W、sidecar 管理
│   ├── capabilities/
│   │   └── default.json                # [NEW] Tauri 2.0 权限配置：fs、shell、dialog 插件权限
│   └── tauri.conf.json                 # [NEW] 应用配置：sidecar 路径、窗口尺寸、bundle 标识符
│
├── src/                                # [NEW] React 前端
│   ├── components/
│   │   ├── VideoPlayer.tsx             # [NEW] 视频播放器组件。封装 HTML5 video，暴露 currentTimeMs ref，处理文件加载、播放控制（play/pause/seek），支持 asset:// 协议本地文件
│   │   ├── SubtitlePanel.tsx           # [NEW] 字幕面板主容器。接收 subtitles 数组 + currentTimeMs，使用二分查找定位高亮条目，virtualized 列表渲染（react-window），自动滚动至高亮行
│   │   ├── SubtitleEntry.tsx           # [NEW] 单条字幕组件。展示英文 + 中文两行，高亮态有背景色 + 字体加粗，双击触发 onSeek 跳转播放时间
│   │   ├── ProcessingModal.tsx         # [NEW] 字幕提取/翻译进度弹窗。展示 stage（检测/提取/翻译）+ 百分比进度条，P2 阶段接入 WhisperX 实时进度
│   │   ├── SettingsPanel.tsx           # [NEW] 设置面板（P3）。翻译引擎切换（DeepL/Ollama）、Whisper 模型选择、API Key 输入、字体大小调节
│   │   └── TopBar.tsx                  # [NEW] 顶部工具栏。打开视频按钮、文件名展示、提取字幕触发按钮、设置入口
│   ├── hooks/
│   │   ├── useSubtitleSync.ts          # [NEW] 字幕同步 hook。订阅 video timeupdate 事件，维护 currentIndex state，二分查找实现，返回 { currentIndex, activeEntry }
│   │   ├── useVideoFile.ts             # [NEW] 视频文件管理 hook。调用 Tauri dialog 插件选择文件，管理 videoPath/videoUrl state，触发缓存检查
│   │   └── useSubtitleProcessor.ts    # [NEW] 字幕处理 hook。调用 Tauri IPC → Python Sidecar，管理 processing/progress/error state，返回处理后字幕数组
│   ├── types/
│   │   └── subtitle.ts                 # [NEW] 核心类型定义：SubtitleEntry、SubtitleCache、ProcessingStage、TranslatorConfig
│   ├── utils/
│   │   ├── subtitleParser.ts           # [NEW] SRT/VTT 文件解析工具，将文本格式转为 SubtitleEntry[]，处理时间码解析
│   │   └── binarySearch.ts             # [NEW] 字幕二分查找工具函数，按 startMs/endMs 定位当前条目 index
│   ├── App.tsx                         # [NEW] 应用根组件。左右分栏布局（视频播放器 60% + 字幕面板 40%），状态协调
│   ├── main.tsx                        # [NEW] React 入口
│   └── index.css                       # [NEW] Tailwind 基础样式 + 自定义 CSS 变量（深色主题色板）
│
├── sidecar/                            # [NEW] Python 音视频处理器
│   ├── main.py                         # [NEW] CLI 入口，解析 JSON 命令参数（action: detect/extract/transcribe/translate），输出 JSON 进度流
│   ├── extractor.py                    # [NEW] 字幕提取模块：① probe_subtitles() 检测内嵌字幕流；② extract_embedded() 用 ffmpeg 提取 SRT；③ remux_to_mp4() MKV→MP4 快速封装
│   ├── transcriber.py                  # [NEW] WhisperX ASR 模块（P2）：load_model()、transcribe()，实时 stdout 输出进度 JSON
│   ├── translator.py                   # [NEW] 翻译模块：DeepLTranslator（批量 50 条/次）、OllamaTranslator（本地 HTTP）、统一 Translator 抽象接口
│   ├── cache.py                        # [NEW] 缓存读写：compute_file_hash()（前4KB MD5）、read_cache()、write_cache()，格式为 .vtool.json
│   └── requirements.txt                # [NEW] Python 依赖：ffmpeg-python, whisperx, deepl, requests
│
├── package.json                        # [NEW] 项目配置，依赖：react, @tauri-apps/api, tailwindcss, shadcn/ui, react-window
└── README.md                           # [NEW] 项目说明，包含本地开发启动步骤和 API Key 配置说明
```

---

## 关键接口定义

```typescript
// src/types/subtitle.ts
interface SubtitleEntry {
  id: number;
  startMs: number;
  endMs: number;
  en: string;
  zh: string;
}

interface SubtitleCache {
  version: string;
  videoHash: string;
  subtitles: SubtitleEntry[];
  createdAt: string;
}

type ProcessingStage = 'detecting' | 'extracting' | 'transcribing' | 'translating' | 'done' | 'error';

interface ProcessingProgress {
  stage: ProcessingStage;
  percent: number;
  message: string;
}
```

## 设计风格

采用现代深色极简风格，以深灰蓝为主色调营造专注的视频学习氛围。左侧视频播放区（60%宽）与右侧字幕面板（40%宽）左右分栏，面板之间有半透明分割线。字幕面板背景略深于视频区，当前高亮字幕使用主题色背景 + 字体加粗，非高亮字幕低透明度显示，形成强烈视觉焦点对比。整体采用 glassmorphism 轻量质感，顶部工具栏有毛玻璃背景效果。

## 页面规划

### 主界面（唯一页面）

**Block 1 - 顶部工具栏（高度 48px）**
毛玻璃背景，左侧「打开视频」按钮（图标+文字），中部显示当前文件名（截断处理），右侧「提取字幕」按钮（主题色强调）+ 齿轮设置图标。

**Block 2 - 视频播放区（左侧 60%）**
黑色背景，HTML5 video 填满容器，底部原生控制条替换为自定义控制条（播放/暂停、进度条、时间显示、音量）。未选择视频时显示拖拽上传占位区（虚线边框 + 图标提示）。

**Block 3 - 字幕面板（右侧 40%）**
深色背景（略深于视频区），顶部固定显示「字幕」标题 + 条目总数。列表区域可滚动，每条字幕显示时间戳（小字灰色）+ 英文原文（白色）+ 中文译文（主题蓝色辅助色）。当前高亮行背景色为主题蓝色半透明，左侧有 2px 高亮竖线指示器。双击字幕跳转播放时间点。

**Block 4 - 处理进度弹窗（Modal，处理时显示）**
居中弹出，显示当前阶段名称、进度条（动画）、预计剩余时间。背景遮罩半透明深色。

**Block 5 - 设置抽屉（右侧滑入，P3）**
从右侧滑入的 Drawer 组件，包含翻译引擎选择（Radio）、Whisper 模型选择（Select）、DeepL API Key 输入（密码框）、字幕字体大小滑块。

## Agent Extensions

### SubAgent

- **code-explorer**
- 用途：在 P1/P2 阶段探索 Tauri 2.0 Sidecar 配置模式和权限配置写法，确保生成的 `tauri.conf.json` 和 `capabilities/default.json` 符合 Tauri 2.0 规范（与 Tauri 1.x 差异较大）
- 预期结果：避免配置错误导致 sidecar 调用失败，生成可直接运行的配置文件

### Skill

- **FFmpeg Video Editor**
- 用途：在 P1 阶段生成 ffmpeg 字幕提取命令（检测内嵌字幕流、提取 SRT、MKV remux），确保命令参数准确
- 预期结果：`extractor.py` 中的 ffmpeg 命令经过验证，覆盖主流视频格式（MP4/MKV/MOV）的字幕提取场景
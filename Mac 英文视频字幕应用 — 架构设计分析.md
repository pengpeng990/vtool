## Mac 英文视频字幕应用 — 架构设计分析

---

### 一、需求梳理

**功能需求：**
1. 读取 & 播放本地视频文件（MP4/MKV/MOV 等主流格式）
2. 从视频中提取英文字幕及时间线（ASR 识别 或 内嵌字幕提取）
3. 将英文字幕翻译为中文（AI 翻译）
4. 播放时字幕面板独立展示，随时间线自动高亮

**非功能需求：**
- 单机离线优先（数据不离开本机）
- 原生 Mac 体验流畅
- 字幕提取支持无字幕视频（需 ASR）

---

### 二、技术栈选型对比

#### 应用框架选择

| 方案 | 优点 | 缺点 | 适合场景 |
|------|------|------|---------|
| **Swift + SwiftUI** | 原生 Mac，性能最佳，AVFoundation | 开发成本高，生态调用 Python 麻烦 | 追求极致原生体验 |
| **Electron + React** | 跨平台，前端生态丰富，集成 Python 方便 | 内存占用大 | 快速开发，功能优先 |
| **Tauri + React** | 轻量（Rust 后端），比 Electron 省内存 50%+，调用系统命令方便 | 生态稍弱 | **推荐：平衡性最好** |
| **PyQt6 / PySide6** | Python 全栈，ASR/翻译库直接调用 | UI 非原生风格 | 纯 Python 团队 |

**推荐方案：Tauri 2.0 + React（前端）+ Python Sidecar（音视频处理）**

---

### 三、核心架构设计

```
┌─────────────────────────────────────────────────────────────┐
│                    Tauri 应用（macOS）                        │
│                                                             │
│  ┌─────────────────────┐   ┌─────────────────────────────┐  │
│  │   React UI 层        │   │    Rust Core (Tauri)        │  │
│  │                     │   │                             │  │
│  │  ┌───────────────┐  │   │  • 文件系统访问              │  │
│  │  │  视频播放器    │  │◄──►│  • IPC 消息总线            │  │
│  │  │  (video.js /  │  │   │  • 进程管理 (Sidecar)      │  │
│  │  │   HTML5)      │  │   │  • 窗口管理（双窗口）        │  │
│  │  └───────────────┘  │   └────────────┬────────────────┘  │
│  │                     │                │ IPC / stdout      │
│  │  ┌───────────────┐  │   ┌────────────▼────────────────┐  │
│  │  │  字幕面板      │  │   │   Python Sidecar            │  │
│  │  │  - 英文字幕    │  │   │                             │  │
│  │  │  - 中文翻译    │  │   │  • 字幕提取：               │  │
│  │  │  - 时间高亮    │  │   │    - ffmpeg (内嵌字幕)      │  │
│  │  └───────────────┘  │   │    - WhisperX (ASR)         │  │
│  └─────────────────────┘   │  • 翻译：                    │  │
│                             │    - OpenAI API / Ollama    │  │
│                             │    - DeepL API              │  │
│                             │    - Helsinki-NLP (离线)    │  │
│                             └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

### 四、各模块技术方案

#### 1. 视频播放

```
HTML5 <video> + video.js
  └── 支持 MP4/WebM
  
需要 MKV/MOV → 内部用 ffmpeg 转封装（remux，不转码，秒级完成）
```

关键 API：
- `video.currentTime` → 实时时间轴（每 100ms 轮询或 `timeupdate` 事件）
- `video.addEventListener('timeupdate', handler)` → 驱动字幕高亮

#### 2. 字幕提取

**两条路径，优先级如下：**

```
视频输入
  │
  ├─ 有内嵌字幕（SRT/ASS）? ─── YES ──→ ffmpeg -map 0:s:0 提取 .srt（毫秒级）
  │
  └─ 无字幕 ────────────────────────→ WhisperX 离线 ASR
                                         ├── 小模型 tiny/base（快速，精度一般）
                                         └── medium/large（慢，精度高）
```

**WhisperX** 优于原版 Whisper：支持词级时间戳，字幕对齐更精准。

```bash
# 依赖
pip install whisperx ffmpeg-python
```

#### 3. 翻译方案

| 方案 | 速度 | 质量 | 成本 | 隐私 |
|------|------|------|------|------|
| **OpenAI GPT-4o mini** | 快 | 最好 | 低 | 数据出境 |
| **DeepL API** | 极快 | 好（英译中稍弱） | 免费额度 50万字/月 | 数据出境 |
| **Ollama + qwen2.5** | 中 | 好 | 免费 | 完全离线 |
| Helsinki-NLP（en-zh） | 最快 | 一般 | 免费 | 完全离线 |

**推荐：默认 DeepL（质量/速度平衡），可选切换 Ollama 离线模式**

#### 4. 字幕面板 & 时间高亮

```typescript
// 核心逻辑：找当前时间对应字幕条目
interface SubtitleEntry {
  id: number;
  startMs: number;
  endMs: number;
  english: string;
  chinese: string;
}

function getCurrentEntry(timeMs: number, entries: SubtitleEntry[]) {
  return entries.find(e => timeMs >= e.startMs && timeMs <= e.endMs);
}

// video timeupdate 事件 → 更新高亮 index → 自动滚动到视图中
```

---

### 五、数据流

```
1. 用户选择视频文件
        ↓
2. Python Sidecar 分析：有无内嵌字幕
        ↓
3a. 有字幕 → ffmpeg 提取 SRT        3b. 无字幕 → WhisperX ASR（进度条）
        ↓                                    ↓
4. 返回 JSON 字幕列表（英文 + 时间戳）
        ↓
5. 批量翻译（DeepL/OpenAI/Ollama）→ 写入 .vtool.json 缓存
        ↓
6. 前端加载字幕数据，启动播放
        ↓
7. timeupdate 每 100ms → 匹配当前条目 → 高亮 + 自动滚动
```

---

### 六、目录结构建议

```
vTool/
├── src-tauri/          # Rust/Tauri 核心
│   ├── src/main.rs
│   └── tauri.conf.json
├── src/                # React 前端
│   ├── components/
│   │   ├── VideoPlayer.tsx
│   │   ├── SubtitlePanel.tsx
│   │   └── SubtitleEntry.tsx
│   ├── hooks/
│   │   └── useSubtitleSync.ts
│   └── App.tsx
├── sidecar/            # Python 处理器
│   ├── main.py         # CLI 入口（Tauri Sidecar 调用）
│   ├── extractor.py    # ffmpeg + whisperx 字幕提取
│   └── translator.py   # 翻译引擎
└── package.json
```

---

### 七、关键 ADR 决策

**ADR-1：为何选 Tauri 而非 Electron**
- Tauri 内存占用约 30-60MB vs Electron 200-300MB
- macOS 下 Rust 可直接调 WebView2 原生渲染
- Sidecar 机制天然支持打包 Python 可执行文件

**ADR-2：为何用 Python Sidecar 而非 Rust 处理音视频**
- whisperx/ffmpeg-python 生态成熟，Rust FFI 绑定维护成本高
- 打包时用 PyInstaller 编译为单文件可执行，用户无需装 Python

**ADR-3：字幕缓存策略**
- 首次处理后写入同目录 `{videoname}.vtool.json`
- 再次打开直接读缓存，秒开

---

### 八、实现路线图

| 阶段 | 内容 | 预估工时 |
|------|------|---------|
| **P0** | 基础播放器 + SRT 文件加载 + 字幕高亮面板 | 2天 |
| **P1** | ffmpeg 内嵌字幕提取 + DeepL 翻译 | 1天 |
| **P2** | WhisperX ASR（处理无字幕视频）+ 进度提示 | 2天 |
| **P3** | UI 打磨 + 缓存机制 + PyInstaller 打包 | 1-2天 |

---

### 九、快速验证方案（技术可行性）

在正式开发前，建议先跑通以下两个脚本验证核心链路：

```bash
# 验证 1：ffmpeg 提取字幕
ffmpeg -i input.mp4 -map 0:s:0 output.srt

# 验证 2：WhisperX ASR
pip install whisperx
whisperx input.mp4 --language en --output_format srt

# 验证 3：DeepL 翻译
pip install deepl
python -c "import deepl; t=deepl.Translator('YOUR_KEY'); print(t.translate_text('Hello world', target_lang='ZH'))"
```

---

**总结：推荐用 Tauri 2.0 + React + Python Sidecar 方案**，开发效率和最终用户体验均衡最优。要开始实现吗？我可以先搭建 P0 骨架（Tauri 项目 + 播放器 + 字幕面板）。
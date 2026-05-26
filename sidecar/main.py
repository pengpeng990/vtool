#!/usr/bin/env python3
"""
vTool Python Sidecar — CLI 入口
用法: python main.py <json_command>

命令格式:
  {"action": "detect", "video_path": "/path/to/video.mp4"}
  {"action": "extract", "video_path": "/path/to/video.mp4"}
  {"action": "transcribe", "video_path": "/path/to/video.mp4", "model": "base"}
  {"action": "translate", "subtitles": [...], "engine": "deepl", "api_key": "xxx"}
  {"action": "full_pipeline", "video_path": "...", "translator_config": {...}}

输出格式（每行一个 JSON）:
  {"type": "progress", "stage": "detecting", "percent": 10, "message": "..."}
  {"type": "result", "subtitles": [...]}
  {"type": "error", "message": "..."}
"""

import sys
import json

from extractor import SubtitleExtractor
from translator import get_translator
from cache import read_cache, write_cache


def emit(data: dict):
    """向 stdout 输出 JSON 行（Tauri Sidecar 通信协议）"""
    print(json.dumps(data, ensure_ascii=False), flush=True)


def progress(stage: str, percent: int, message: str):
    emit({"type": "progress", "stage": stage, "percent": percent, "message": message})


def result(subtitles: list):
    emit({"type": "result", "subtitles": subtitles})


def error(message: str):
    emit({"type": "error", "message": message})


def handle_check_cache(cmd: dict):
    """快速检查缓存，有则返回字幕，无则返回空结果（不报错）"""
    video_path = cmd.get("video_path", "")
    cached = read_cache(video_path)
    if cached:
        result(cached)
    else:
        result([])


def handle_detect(cmd: dict):
    video_path = cmd.get("video_path", "")
    extractor = SubtitleExtractor(video_path)
    progress("detecting", 10, "正在检测视频字幕流...")
    streams = extractor.probe_subtitle_streams()
    emit({"type": "detect_result", "has_subtitle": len(streams) > 0, "streams": streams})
    progress("detecting", 100, f"检测完成，找到 {len(streams)} 条字幕流")


def handle_extract(cmd: dict):
    video_path = cmd.get("video_path", "")
    stream_index = cmd.get("stream_index", 0)
    extractor = SubtitleExtractor(video_path)
    progress("extracting", 10, "正在提取字幕...")
    subtitles = extractor.extract_embedded(stream_index)
    progress("extracting", 100, f"提取完成，共 {len(subtitles)} 条")
    result(subtitles)


def handle_transcribe(cmd: dict):
    """ASR 转录：优先 OpenAI Whisper API，备选 WhisperX 本地"""
    video_path = cmd.get("video_path", "")
    asr_config = cmd.get("asr_config", cmd)  # 兼容直接传 config

    from transcriber import get_transcriber
    transcriber, engine = get_transcriber(asr_config)

    if transcriber is None:
        if engine == "openai_whisper":
            error("未配置 OpenAI API Key，请在设置中填入后重试")
        else:
            error(f"ASR 引擎 {engine} 未就绪，请检查配置")
        return

    subtitles = transcriber.transcribe(video_path, on_progress=progress)
    result(subtitles)


def handle_translate(cmd: dict):
    subtitles = cmd.get("subtitles", [])
    engine = cmd.get("engine", "deepl")
    config = cmd.get("config", {})
    video_path = cmd.get("video_path", "")  # 可选，有则翻译完写缓存

    if not subtitles:
        error("字幕列表为空")
        return

    translator = get_translator(engine, config)
    if translator is None:
        error(f"不支持的翻译引擎: {engine}")
        return

    total = len(subtitles)
    batch_size = 50
    translated = []

    for i in range(0, total, batch_size):
        batch = subtitles[i:i + batch_size]
        pct = int((i / total) * 100)
        progress("translating", pct, f"翻译中... {i}/{total}")

        batch_en = [s["en"] for s in batch]
        batch_zh = translator.translate_batch(batch_en)

        for j, s in enumerate(batch):
            translated.append({**s, "zh": batch_zh[j] if j < len(batch_zh) else ""})

    progress("translating", 100, "翻译完成")

    # 写入缓存（如果提供了视频路径）
    if video_path:
        try:
            write_cache(video_path, translated)
        except Exception:
            pass  # 缓存写入失败不影响结果

    result(translated)


def handle_full_pipeline(cmd: dict):
    """完整链路: 检测 → 提取/ASR → 翻译 → 缓存"""
    video_path = cmd.get("video_path", "")
    translator_config = cmd.get("translator_config", {})
    model = cmd.get("model", "base")

    # 1. 检查缓存（force=True 时跳过）
    force = cmd.get("force", False)
    if not force:
        cached = read_cache(video_path)
        if cached:
            progress("done", 100, "命中缓存，直接加载")
            result(cached)
            return

    extractor = SubtitleExtractor(video_path)

    # 2. 检测内嵌字幕
    progress("detecting", 10, "检测内嵌字幕...")
    streams = extractor.probe_subtitle_streams()

    subtitles = []
    if streams:
        progress("extracting", 30, f"提取内嵌字幕（流 {streams[0]['index']}）...")
        subtitles = extractor.extract_embedded(streams[0]["index"])
        progress("extracting", 60, f"提取完成，共 {len(subtitles)} 条")
    else:
        # 3. 无内嵌字幕 → ASR
        progress("transcribing", 30, "未检测到内嵌字幕，启动语音识别...")
        from transcriber import get_transcriber
        asr_config = translator_config  # translator_config 中含 asrEngine / openaiApiKey 等
        transcriber, engine = get_transcriber(asr_config)
        if transcriber is None:
            if engine == "openai_whisper":
                error("未检测到内嵌字幕，且未配置 OpenAI API Key。\n"
                      "请在设置中填入 OpenAI API Key 以使用语音识别，或手动加载 .srt 字幕文件。")
            else:
                error(f"未检测到内嵌字幕，ASR 引擎 {engine} 未就绪。\n"
                      "本地 WhisperX 需要: pip install whisperx")
            return
        try:
            subtitles = transcriber.transcribe(video_path, on_progress=progress)
        except Exception as e:
            error(f"语音识别失败: {e}")
            return

    if not subtitles:
        error("字幕提取失败，未获取到任何字幕条目")
        return

    # 4. 翻译
    engine = translator_config.get("engine", "none")
    if engine != "none":
        translator = get_translator(engine, translator_config)
        if translator:
            total = len(subtitles)
            batch_size = 50
            translated = []
            for i in range(0, total, batch_size):
                batch = subtitles[i:i + batch_size]
                pct = 60 + int((i / total) * 35)
                progress("translating", pct, f"翻译 {i}/{total}...")
                batch_en = [s["en"] for s in batch]
                batch_zh = translator.translate_batch(batch_en)
                for j, s in enumerate(batch):
                    translated.append({**s, "zh": batch_zh[j] if j < len(batch_zh) else ""})
            subtitles = translated
        else:
            progress("translating", 95, f"翻译引擎 {engine} 初始化失败，跳过翻译")

    # 5. 写入缓存
    write_cache(video_path, subtitles)
    progress("done", 100, f"完成！共 {len(subtitles)} 条字幕")
    result(subtitles)


def main():
    if len(sys.argv) < 2:
        error("缺少命令参数")
        sys.exit(1)

    raw = sys.argv[1]
    cmd = json.loads(raw)
    action = cmd.get("action", "")

    dispatch = {
        "check_cache": handle_check_cache,
        "detect": handle_detect,
        "extract": handle_extract,
        "transcribe": handle_transcribe,
        "translate": handle_translate,
        "full_pipeline": handle_full_pipeline,
    }

    handler = dispatch.get(action)
    if handler:
        handler(cmd)
    else:
        error(f"未知操作: {action}")


if __name__ == "__main__":
    main()

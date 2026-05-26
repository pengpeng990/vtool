"""
ASR 转录模块
支持两种后端：
  1. OpenAI Whisper API（云端，无需本地安装，推荐）
  2. WhisperX 本地模型（需 pip install whisperx torch）
"""

import json
import os
import subprocess
import tempfile
from typing import List, Dict, Callable, Optional


# ── OpenAI Whisper API ────────────────────────────────────────────────────────

class OpenAIWhisperTranscriber:
    """
    使用 OpenAI Whisper API 转录视频。
    步骤：ffmpeg 提取音频 → 发送给 /v1/audio/transcriptions → 解析 verbose_json
    """
    API_URL = "https://api.openai.com/v1/audio/transcriptions"
    # 文件大小限制 25 MB，超出则分段（此处先不处理分段）
    MAX_BYTES = 24 * 1024 * 1024

    def __init__(self, api_key: str, model: str = "whisper-1"):
        self.api_key = api_key
        self.model = model

    def transcribe(
        self,
        video_path: str,
        on_progress: Optional[Callable] = None,
    ) -> List[Dict]:
        if on_progress:
            on_progress("transcribing", 10, "提取音频...")

        audio_path = self._extract_audio(video_path)
        try:
            file_size = os.path.getsize(audio_path)
            if on_progress:
                on_progress("transcribing", 25, f"上传音频（{file_size // 1024} KB）...")

            segments = self._call_api(audio_path)

            if on_progress:
                on_progress("transcribing", 90, f"识别完成，共 {len(segments)} 条")

            return segments
        finally:
            if os.path.exists(audio_path):
                os.unlink(audio_path)

    def _extract_audio(self, video_path: str) -> str:
        """ffmpeg 提取单声道 16kHz mp3，兼顾质量和文件大小"""
        tmp = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)
        tmp.close()
        cmd = [
            "ffmpeg", "-y",
            "-i", video_path,
            "-vn",                    # 去除视频流
            "-ar", "16000",           # 采样率 16 kHz
            "-ac", "1",               # 单声道
            "-b:a", "32k",            # 低码率，减小文件
            tmp.name,
        ]
        proc = subprocess.run(cmd, capture_output=True)
        if proc.returncode != 0:
            stderr = proc.stderr.decode("utf-8", errors="replace")
            # 无音频流时给出明确提示
            if "does not contain any stream" in stderr or "Invalid argument" in stderr:
                raise RuntimeError("该视频文件不包含音频流，无法进行语音识别。\n请确认视频有音轨，或手动加载 .srt 字幕文件。")
            raise RuntimeError(f"ffmpeg 提取音频失败: {stderr[:300]}")
        # 检查输出文件是否有内容
        if os.path.getsize(tmp.name) < 1024:
            os.unlink(tmp.name)
            raise RuntimeError("提取的音频文件为空，该视频可能没有音轨。")
        return tmp.name

    def _call_api(self, audio_path: str) -> List[Dict]:
        """multipart/form-data 上传，请求 verbose_json 含时间戳"""
        import urllib.request
        import urllib.error

        with open(audio_path, "rb") as f:
            audio_data = f.read()

        filename = os.path.basename(audio_path)
        boundary = "----VToolBoundary7c3e9f2a"
        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="model"\r\n\r\n'
            f"{self.model}\r\n"
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="response_format"\r\n\r\n'
            f"verbose_json\r\n"
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="language"\r\n\r\n'
            f"en\r\n"
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="timestamp_granularities[]"\r\n\r\n'
            f"segment\r\n"
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            f"Content-Type: audio/mpeg\r\n\r\n"
        ).encode() + audio_data + f"\r\n--{boundary}--\r\n".encode()

        req = urllib.request.Request(
            self.API_URL,
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read())
        except urllib.error.HTTPError as e:
            body_err = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"OpenAI API 错误 {e.code}: {body_err}")

        segments = data.get("segments", [])
        entries = []
        for i, seg in enumerate(segments):
            text = seg.get("text", "").strip()
            if not text:
                continue
            entries.append({
                "id": i + 1,
                "startMs": int(float(seg.get("start", 0)) * 1000),
                "endMs": int(float(seg.get("end", 0)) * 1000),
                "en": text,
                "zh": "",
            })
        return entries


# ── WhisperX 本地模型 ─────────────────────────────────────────────────────────

class WhisperTranscriber:
    """
    本地 WhisperX，需要 pip install whisperx torch torchaudio soundfile
    注意：ctranslate2 在 macOS 上不支持 MPS，强制使用 CPU
    """

    def __init__(self, model_name: str = "base", language: str = "en"):
        self.model_name = model_name
        self.language = language
        self.device = "cpu"   # ctranslate2 只支持 cpu / cuda，不支持 mps
        self._model = None

    def _load_model(self, on_progress: Optional[Callable] = None):
        if self._model is not None:
            return
        if on_progress:
            on_progress("transcribing", 5, f"加载 Whisper {self.model_name} 模型（首次需下载）...")
        import whisperx
        self._model = whisperx.load_model(
            self.model_name, self.device, compute_type="int8"
        )

    def _load_audio_via_ffmpeg(self, video_path: str) -> "np.ndarray":
        """
        用 ffmpeg 转为 16kHz mono wav，再用 soundfile 读取为 numpy array。
        绕开 torchcodec 与 ffmpeg 8.x 的兼容问题。
        """
        import numpy as np
        import soundfile as sf

        tmp_wav = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        tmp_wav.close()
        cmd = [
            "ffmpeg", "-y", "-i", video_path,
            "-ar", "16000", "-ac", "1",
            "-sample_fmt", "s16",
            tmp_wav.name,
        ]
        proc = subprocess.run(cmd, capture_output=True)
        if proc.returncode != 0:
            stderr = proc.stderr.decode("utf-8", errors="replace")
            if "does not contain any stream" in stderr or "Invalid argument" in stderr:
                raise RuntimeError("该视频文件不包含音频流，无法进行语音识别。")
            raise RuntimeError(f"ffmpeg 提取音频失败: {stderr[:200]}")
        try:
            audio, _ = sf.read(tmp_wav.name)
            return audio.astype(np.float32)
        finally:
            os.unlink(tmp_wav.name)

    def transcribe(self, video_path: str, on_progress: Optional[Callable] = None) -> List[Dict]:
        import whisperx

        self._load_model(on_progress)

        if on_progress:
            on_progress("transcribing", 20, "提取音频...")
        audio = self._load_audio_via_ffmpeg(video_path)

        if on_progress:
            on_progress("transcribing", 35, "识别中，请稍候...")
        result = self._model.transcribe(audio, batch_size=8)

        # 词级对齐（更精准时间戳，失败时跳过）
        if on_progress:
            on_progress("transcribing", 75, "时间戳对齐...")
        try:
            model_a, metadata = whisperx.load_align_model(
                language_code=result.get("language", "en"), device=self.device
            )
            result = whisperx.align(
                result["segments"], model_a, metadata,
                audio, self.device, return_char_alignments=False,
            )
        except Exception:
            pass

        if on_progress:
            on_progress("transcribing", 95, "整理字幕...")

        entries = []
        for i, seg in enumerate(result.get("segments", [])):
            text = seg.get("text", "").strip()
            if text:
                entries.append({
                    "id": i + 1,
                    "startMs": int(float(seg.get("start", 0)) * 1000),
                    "endMs": int(float(seg.get("end", 0)) * 1000),
                    "en": text,
                    "zh": "",
                })
        return entries


# ── 工厂函数 ──────────────────────────────────────────────────────────────────

def get_transcriber(config: dict):
    """
    根据配置返回合适的 transcriber。
    config 中 asrEngine 优先级：openai_whisper > whisperx（本地）
    """
    engine = config.get("asrEngine", "openai_whisper")
    if engine == "openai_whisper":
        api_key = config.get("openaiApiKey") or os.environ.get("OPENAI_API_KEY", "")
        if not api_key:
            return None, "openai_whisper"
        model = config.get("openaiWhisperModel", "whisper-1")
        return OpenAIWhisperTranscriber(api_key, model), "openai_whisper"

    elif engine == "whisperx":
        model = config.get("whisperModel", "base")
        return WhisperTranscriber(model), "whisperx"

    return None, engine

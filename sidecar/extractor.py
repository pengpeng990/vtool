"""
字幕提取模块
- probe_subtitle_streams(): 检测视频内嵌字幕流
- extract_embedded(): 提取内嵌字幕为 SubtitleEntry 列表
- remux_to_mp4(): MKV/其他格式快速 remux 为 MP4（不重编码）
"""

import re
import subprocess
import json
import os
import tempfile
from typing import List, Dict, Optional


class SubtitleExtractor:
    def __init__(self, video_path: str):
        self.video_path = video_path

    def probe_subtitle_streams(self) -> List[Dict]:
        """
        使用 ffprobe 检测视频中的字幕流
        返回: [{"index": 0, "codec": "subrip", "language": "eng"}, ...]
        """
        cmd = [
            "ffprobe",
            "-v", "quiet",
            "-print_format", "json",
            "-show_streams",
            "-select_streams", "s",
            self.video_path,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            return []

        data = json.loads(proc.stdout or "{}")
        streams = data.get("streams", [])
        result = []
        for i, s in enumerate(streams):
            result.append({
                "index": i,
                "codec": s.get("codec_name", "unknown"),
                "language": s.get("tags", {}).get("language", "und"),
                "title": s.get("tags", {}).get("title", ""),
            })
        return result

    def extract_embedded(self, stream_index: int = 0) -> List[Dict]:
        """
        用 ffmpeg 提取内嵌字幕为 SRT 格式，解析为 SubtitleEntry 列表
        """
        with tempfile.NamedTemporaryFile(suffix=".srt", delete=False) as f:
            tmp_path = f.name

        try:
            cmd = [
                "ffmpeg",
                "-y",
                "-i", self.video_path,
                "-map", f"0:s:{stream_index}",
                "-c:s", "srt",
                tmp_path,
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                # 尝试 ass → srt
                return self._extract_ass_fallback(stream_index)

            with open(tmp_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            return parse_srt(content)
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    def _extract_ass_fallback(self, stream_index: int) -> List[Dict]:
        """提取 ASS/SSA 格式字幕，转换为 SubtitleEntry"""
        with tempfile.NamedTemporaryFile(suffix=".ass", delete=False) as f:
            tmp_path = f.name

        try:
            cmd = [
                "ffmpeg", "-y",
                "-i", self.video_path,
                "-map", f"0:s:{stream_index}",
                tmp_path,
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                return []

            with open(tmp_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            return parse_ass(content)
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    def remux_to_mp4(self, output_path: Optional[str] = None) -> str:
        """
        将 MKV/MOV 等格式快速 remux 为 MP4（不重编码，秒级完成）
        返回输出文件路径
        """
        if output_path is None:
            base = os.path.splitext(self.video_path)[0]
            output_path = base + "_remux.mp4"

        cmd = [
            "ffmpeg", "-y",
            "-i", self.video_path,
            "-c", "copy",         # 不转码
            "-movflags", "+faststart",
            output_path,
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return output_path


# ── SRT 解析 ─────────────────────────────────────────────────────────────────

def parse_srt(content: str) -> List[Dict]:
    entries = []
    blocks = re.split(r"\r?\n\r?\n", content.strip())

    for block in blocks:
        lines = block.strip().splitlines()
        if len(lines) < 3:
            continue

        # 序号
        try:
            entry_id = int(lines[0].strip())
        except ValueError:
            continue

        # 时间码
        time_match = re.match(
            r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})",
            lines[1].strip()
        )
        if not time_match:
            continue

        g = time_match.groups()
        start_ms = _time_to_ms(g[0], g[1], g[2], g[3])
        end_ms = _time_to_ms(g[4], g[5], g[6], g[7])

        # 文本（去除 HTML 标签）
        text = " ".join(lines[2:])
        text = re.sub(r"<[^>]+>", "", text).strip()

        if text:
            entries.append({
                "id": entry_id,
                "startMs": start_ms,
                "endMs": end_ms,
                "en": text,
                "zh": "",
            })

    return entries


def parse_ass(content: str) -> List[Dict]:
    """解析 ASS/SSA 字幕"""
    entries = []
    entry_id = 1
    in_events = False

    for line in content.splitlines():
        if line.strip() == "[Events]":
            in_events = True
            continue
        if in_events and line.startswith("Dialogue:"):
            parts = line.split(",", 9)
            if len(parts) < 10:
                continue
            # parts[1]=Start, parts[2]=End, parts[9]=Text
            start_ms = _ass_time_to_ms(parts[1].strip())
            end_ms = _ass_time_to_ms(parts[2].strip())
            text = parts[9].strip()
            # 去除 ASS 样式标记
            text = re.sub(r"\{[^}]*\}", "", text)
            text = text.replace("\\N", " ").replace("\\n", " ").strip()
            if text:
                entries.append({
                    "id": entry_id,
                    "startMs": start_ms,
                    "endMs": end_ms,
                    "en": text,
                    "zh": "",
                })
                entry_id += 1

    return entries


def _time_to_ms(h: str, m: str, s: str, ms: str) -> int:
    return int(h) * 3_600_000 + int(m) * 60_000 + int(s) * 1_000 + int(ms)


def _ass_time_to_ms(t: str) -> int:
    """ASS 时间格式: H:MM:SS.cc"""
    m = re.match(r"(\d+):(\d{2}):(\d{2})\.(\d{2})", t)
    if not m:
        return 0
    h, mi, s, cs = m.groups()
    return int(h) * 3_600_000 + int(mi) * 60_000 + int(s) * 1_000 + int(cs) * 10

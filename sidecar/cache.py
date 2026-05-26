"""
缓存模块
以视频文件前 4KB 的 MD5 为 key，写入 {videoname}.vtool.json
"""

import hashlib
import json
import os
from typing import List, Optional


CACHE_VERSION = "1.0"


def compute_file_hash(file_path: str) -> str:
    """取文件前 4KB 计算 MD5（毫秒级）"""
    h = hashlib.md5()
    with open(file_path, "rb") as f:
        h.update(f.read(4096))
    return h.hexdigest()


def get_cache_path(video_path: str) -> str:
    base = os.path.splitext(video_path)[0]
    return base + ".vtool.json"


def read_cache(video_path: str) -> Optional[List[dict]]:
    """读取缓存字幕，返回 SubtitleEntry 列表；缓存不存在或无效返回 None"""
    cache_path = get_cache_path(video_path)
    if not os.path.exists(cache_path):
        return None

    try:
        with open(cache_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        # 版本校验
        if data.get("version") != CACHE_VERSION:
            return None

        # Hash 校验（确认是同一个视频文件）
        current_hash = compute_file_hash(video_path)
        if data.get("videoHash") != current_hash:
            return None

        return data.get("subtitles", [])
    except Exception:
        return None


def write_cache(video_path: str, subtitles: List[dict]) -> None:
    """将字幕写入缓存文件"""
    from datetime import datetime

    cache_path = get_cache_path(video_path)
    video_hash = compute_file_hash(video_path)

    data = {
        "version": CACHE_VERSION,
        "videoHash": video_hash,
        "subtitles": subtitles,
        "createdAt": datetime.now().isoformat(),
    }

    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

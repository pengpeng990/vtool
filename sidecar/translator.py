"""
翻译模块
支持: DeepL API、DeepSeek API、Ollama（本地大模型）
"""

import os
import json
import time
from typing import List, Optional
from abc import ABC, abstractmethod


class BaseTranslator(ABC):
    @abstractmethod
    def translate_batch(self, texts: List[str]) -> List[str]:
        pass


class DeepLTranslator(BaseTranslator):
    def __init__(self, api_key: str):
        self.api_key = api_key
        self._client = None

    def _get_client(self):
        if self._client is None:
            import deepl
            self._client = deepl.Translator(self.api_key)
        return self._client

    def translate_batch(self, texts: List[str]) -> List[str]:
        client = self._get_client()
        results = client.translate_text(texts, target_lang="ZH")
        if isinstance(results, list):
            return [r.text for r in results]
        return [results.text]


class DeepSeekTranslator(BaseTranslator):
    """
    DeepSeek API 翻译器
    使用 OpenAI 兼容接口，按批次发送字幕，一次请求翻译多条，降低延迟和成本。
    """
    API_URL = "https://api.deepseek.com/chat/completions"

    def __init__(self, api_key: str, model: str = "deepseek-chat"):
        self.api_key = api_key
        self.model = model

    def translate_batch(self, texts: List[str]) -> List[str]:
        import urllib.request
        import urllib.error

        # 将多条字幕拼成编号列表，一次请求搞定，速度快
        numbered = "\n".join(f"{i+1}. {t}" for i, t in enumerate(texts))
        system_prompt = (
            "你是专业的英文字幕翻译助手。请将用户提供的英文字幕翻译为简体中文。"
            "输入是编号列表，每行一条，格式为「序号. 文本」。"
            "输出必须保持相同的编号列表格式，只输出译文，不要解释或添加其他内容。"
        )
        user_prompt = f"请翻译以下字幕：\n\n{numbered}"

        payload = json.dumps({
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.3,
            "max_tokens": 4096,
        }).encode("utf-8")

        req = urllib.request.Request(
            self.API_URL,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
        )

        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read())
                content = data["choices"][0]["message"]["content"].strip()
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"DeepSeek API 错误 {e.code}: {body}")

        # 解析编号列表响应
        results = self._parse_numbered(content, len(texts))
        return results

    @staticmethod
    def _parse_numbered(content: str, expected: int) -> List[str]:
        """解析「1. 译文」格式的响应，容错处理行数不匹配的情况"""
        lines = [l.strip() for l in content.splitlines() if l.strip()]
        results = []
        for line in lines:
            # 匹配 "1. " 或 "1、" 前缀
            if len(line) > 2 and (line[0].isdigit()):
                dot_pos = -1
                for i, c in enumerate(line):
                    if c in '.、':
                        dot_pos = i
                        break
                if dot_pos > 0:
                    results.append(line[dot_pos + 1:].strip())
                    continue
            results.append(line)

        # 补齐或裁剪到期望数量
        if len(results) < expected:
            results.extend([""] * (expected - len(results)))
        return results[:expected]


class OllamaTranslator(BaseTranslator):
    def __init__(self, base_url: str = "http://localhost:11434", model: str = "qwen2.5:7b"):
        self.base_url = base_url.rstrip("/")
        self.model = model

    def translate_batch(self, texts: List[str]) -> List[str]:
        import urllib.request

        results = []
        for text in texts:
            prompt = (
                f"请将以下英文字幕翻译为中文，只输出译文，不要解释，不要加引号：\n{text}"
            )
            payload = json.dumps({
                "model": self.model,
                "prompt": prompt,
                "stream": False,
            }).encode()

            req = urllib.request.Request(
                f"{self.base_url}/api/generate",
                data=payload,
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read())
                results.append(data.get("response", "").strip())

        return results


class NoTranslator(BaseTranslator):
    """不翻译，原样返回空字符串"""
    def translate_batch(self, texts: List[str]) -> List[str]:
        return [""] * len(texts)


def get_translator(engine: str, config: dict) -> Optional[BaseTranslator]:
    if engine == "deepl":
        api_key = config.get("deeplApiKey") or config.get("api_key") or os.environ.get("DEEPL_API_KEY", "")
        if not api_key:
            return None
        return DeepLTranslator(api_key)

    elif engine == "deepseek":
        api_key = config.get("deepseekApiKey") or config.get("api_key") or os.environ.get("DEEPSEEK_API_KEY", "")
        if not api_key:
            return None
        model = config.get("deepseekModel") or "deepseek-chat"
        return DeepSeekTranslator(api_key, model)

    elif engine == "ollama":
        base_url = config.get("ollamaBaseUrl") or config.get("base_url", "http://localhost:11434")
        model = config.get("ollamaModel") or config.get("model", "qwen2.5:7b")
        return OllamaTranslator(base_url, model)

    elif engine == "none":
        return NoTranslator()

    return None

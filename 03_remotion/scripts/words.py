#!/usr/bin/env python3
"""
Пословная транскрибация: Groq Whisper API (whisper-large-v3-turbo) или локальный
faster-whisper на CPU, если сети/лимита нет.

  python scripts/words.py 02_work/jumpcut.mp4
  python scripts/words.py 02_work/jumpcut.mp4 --engine local --prompt "ChatGPT, Gemini"
  python scripts/words.py 02_work/jumpcut.mp4 --language ru --prompt "монтаж, субтитры"

-> 02_work/words.json   { text, words[{text,start,end}], lines[{words:[...]}], ... }

Ключи берутся из .env в корне фабрики:
  OPENAI_API_KEY=gsk_...
  OPENAI_BASE_URL=https://api.groq.com/openai/v1
  WHISPER_MODEL=whisper-large-v3-turbo
  WHISPER_LOCAL_MODEL=small          # для --engine local (tiny/base/small/medium)

--engine auto (по умолчанию): Groq, при любой ошибке — локальный faster-whisper
(он стоит в .venv фабрики, модель качается один раз в ~/.cache/huggingface).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "02_work"


def load_env() -> None:
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for raw in env_file.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def prepare_audio(src: Path, max_bytes: int = 24 * 1024 * 1024) -> Path:
    """Groq принимает до 25 МБ. Сжимаем в mono 32k mp3 через ffmpeg."""
    if src.stat().st_size <= max_bytes and src.suffix.lower() in {".mp3", ".m4a", ".wav"}:
        return src
    tmp = Path(tempfile.gettempdir()) / f"{src.stem}_whisper.mp3"
    cmd = [
        "ffmpeg", "-y", "-v", "error", "-i", str(src),
        "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", str(tmp),
    ]
    subprocess.run(cmd, check=True)
    return tmp


def group_lines(words: list[dict], max_words: int = 3) -> list[dict]:
    lines: list[dict] = []
    cur: list[dict] = []
    for i, w in enumerate(words):
        prev = words[i - 1] if i else None
        gap = w["start"] - prev["end"] if prev else 0.0
        ends = bool(prev) and prev["text"].strip().endswith((".", "!", "?", "…"))
        if cur and (len(cur) >= max_words or gap > 0.4 or ends):
            lines.append({"words": cur})
            cur = []
        cur.append(w)
    if cur:
        lines.append({"words": cur})
    return lines


def _normalize(raw_words: list[dict]) -> list[dict]:
    out = []
    for w in raw_words:
        text = str(w.get("word") or w.get("text") or "").strip()
        if not text:
            continue
        out.append(
            {
                "text": text,
                "start": round(float(w["start"]), 3),
                "end": round(float(w["end"]), 3),
            }
        )
    return out


def transcribe_groq(src: Path, language: str, prompt: str) -> tuple[list[dict], dict]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("нет OPENAI_API_KEY в .env")
    from openai import OpenAI

    client = OpenAI(
        api_key=api_key,
        base_url=os.getenv("OPENAI_BASE_URL", "https://api.groq.com/openai/v1"),
        timeout=600,
    )
    model = os.getenv("WHISPER_MODEL", "whisper-large-v3-turbo")
    audio = prepare_audio(src)
    print(f"Groq: {audio.name} ({audio.stat().st_size / 1e6:.1f} МБ), модель {model}")
    with audio.open("rb") as fh:
        resp = client.audio.transcriptions.create(
            file=(audio.name, fh.read()),
            model=model,
            response_format="verbose_json",
            language=language or None,
            prompt=prompt or None,
            timestamp_granularities=["word", "segment"],
        )
    data = resp.model_dump() if hasattr(resp, "model_dump") else dict(resp)
    words = _normalize(data.get("words") or [])
    if not words:
        raise RuntimeError("Groq вернул текст без пословных таймкодов")
    meta = {
        "model": model,
        "language": data.get("language", language),
        "duration": data.get("duration"),
        "text": (data.get("text") or "").strip(),
    }
    return words, meta


def transcribe_local(src: Path, language: str, prompt: str) -> tuple[list[dict], dict]:
    """faster-whisper на CPU. Медленнее Groq, зато без сети и без лимитов."""
    try:
        from faster_whisper import WhisperModel
    except ImportError as error:
        raise RuntimeError(
            "faster-whisper не установлен: активируйте .venv фабрики "
            "(pip install -r requirements.txt) или запустите .venv/Scripts/python scripts/words.py"
        ) from error

    model_name = os.getenv("WHISPER_LOCAL_MODEL", "small")
    threads = int(os.getenv("WHISPER_THREADS", "4"))
    print(f"Локально: faster-whisper {model_name} (cpu/int8, {threads} потоков)")
    model = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=threads)
    segments, info = model.transcribe(
        str(src),
        language=None if language in ("", "auto") else language,
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400},
        condition_on_previous_text=False,
        initial_prompt=prompt or None,
    )
    raw: list[dict] = []
    texts: list[str] = []
    for segment in segments:
        texts.append(segment.text.strip())
        for word in segment.words or []:
            raw.append({"word": word.word, "start": float(word.start), "end": float(word.end)})
    words = _normalize(raw)
    if not words:
        raise RuntimeError("локальная модель не нашла слов — проверьте, что в файле есть речь")
    meta = {
        "model": f"faster-whisper:{model_name}",
        "language": info.language or language,
        "duration": None,
        "text": " ".join(texts).strip(),
    }
    return words, meta


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("input", help="видео или аудио (лучше 02_work/jumpcut.mp4)")
    ap.add_argument("--out", default=str(WORK / "words.json"))
    ap.add_argument("--language", default=os.getenv("WHISPER_LANGUAGE", "ru"))
    ap.add_argument("--prompt", default=os.getenv("WHISPER_PROMPT", ""))
    ap.add_argument("--offset", type=float, default=0.0, help="сдвиг таймкодов, сек")
    ap.add_argument(
        "--engine",
        choices=["auto", "groq", "local"],
        default=os.getenv("WHISPER_ENGINE", "auto"),
        help="auto: Groq, при сбое — локальный faster-whisper",
    )
    args = ap.parse_args()

    load_env()
    src = Path(args.input).resolve()
    if not src.exists():
        print(f"Файл не найден: {src}", file=sys.stderr)
        return 1

    engine = args.engine
    if engine == "auto" and not os.getenv("OPENAI_API_KEY", "").strip():
        print("Нет OPENAI_API_KEY — расшифровка локально (faster-whisper).", file=sys.stderr)
        engine = "local"

    words: list[dict] = []
    meta: dict = {}
    if engine == "groq":
        try:
            words, meta = transcribe_groq(src, args.language, args.prompt)
        except Exception as error:  # noqa: BLE001 — фолбэк важнее типа исключения
            if args.engine != "auto":
                print(f"Groq не отработал: {error}", file=sys.stderr)
                return 2
            print(f"! Groq не отработал ({error}) — переключаюсь на локальный faster-whisper", file=sys.stderr)
            engine = "local"
    if engine == "local":
        try:
            words, meta = transcribe_local(src, args.language, args.prompt)
        except Exception as error:  # noqa: BLE001
            print(f"Локальная расшифровка не удалась: {error}", file=sys.stderr)
            return 2

    if args.offset:
        for word in words:
            word["start"] = round(word["start"] + args.offset, 3)
            word["end"] = round(word["end"] + args.offset, 3)

    payload = {
        "source": str(src),
        "model": meta.get("model"),
        "language": meta.get("language") or args.language,
        "duration": meta.get("duration"),
        "text": meta.get("text") or "",
        "words": words,
        "lines": group_lines(words),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    last = words[-1]["end"]
    print(f"words.json: {len(words)} слов, {len(payload['lines'])} строк, конец {last:.2f} c")
    print(f"  {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

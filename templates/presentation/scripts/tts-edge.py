#!/usr/bin/env python3
"""tts-edge.py — 用 edge-tts（微软晓晓）合成每一步的口播，并导出词级时间戳。

    python3 scripts/tts-edge.py                # 只合成还没生成的段（可反复跑）
    python3 scripts/tts-edge.py --force        # 全部重做
    python3 scripts/tts-edge.py --only kernel/3,loop/7

读 audio-segments.json（npm run extract-narrations 产出），写：
    public/audio/<chapter>/<step>.mp3
    public/audio/index.json   { "<chapter>/<step>": { "dur": 秒, "words": [[起, 长, "词"], …] } }

words 来自 edge-tts 的 WordBoundary 事件，是分镜里 on: "关键词" 能对上口播的依据。
每段合成后都会校验：把边界文本归一化（小写，只留汉字与 ASCII 字母数字，和
src/engine/cues.ts 的 normalize 同一口径）拼起来，必须和归一化后的口播逐字相等；
对不上的段 index 里不带 words，页面会退回按字数比例估，并在这里报警。
"""
import argparse
import asyncio
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

try:
    import edge_tts
except ImportError:
    sys.exit("✗ 这个解释器里没有 edge_tts。scripts/tts.sh 会自动用 edge-tts 启动器自带的解释器。")

ROOT = Path(__file__).resolve().parent.parent
SEGMENTS = ROOT / "audio-segments.json"
OUT_DIR = ROOT / "public" / "audio"
INDEX = OUT_DIR / "index.json"
VOICE = os.environ.get("PRESENTATION_TTS_VOICE", "zh-CN-XiaoxiaoNeural")
# 每次请求之间歇一下，edge-tts 连发容易被拒
GAP = float(os.environ.get("PRESENTATION_TTS_GAP", "0.6"))


def norm(s: str) -> str:
    """与 src/engine/cues.ts 的 normalize 保持同一口径"""
    return re.sub(r"[^0-9a-z\u4e00-\u9fff]", "", s.lower())


def mp3_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return float(out)


async def synth(text: str, dest: Path):
    """合成一段：返回 words [[t, d, text], …]（秒）。失败抛异常，由调用方重试。"""
    audio, words = bytearray(), []
    comm = edge_tts.Communicate(text, voice=VOICE, boundary="WordBoundary")
    async for c in comm.stream():
        if c["type"] == "audio":
            audio += c["data"]
        elif c["type"] == "WordBoundary":
            words.append([round(c["offset"] / 1e7, 4), round(c["duration"] / 1e7, 4), c["text"]])
    if len(audio) < 1000:
        raise RuntimeError(f"音频太短（{len(audio)} 字节），多半是被拒了")
    tmp = dest.with_suffix(".tmp.mp3")
    tmp.write_bytes(audio)
    tmp.replace(dest)
    return words


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--only", default="", help="只做这些段：kernel/3,loop/7")
    a = ap.parse_args()
    if not SEGMENTS.exists():
        sys.exit(f"✗ 找不到 {SEGMENTS}，先跑 npm run extract-narrations")
    segments = json.loads(SEGMENTS.read_text(encoding="utf8"))
    only = {s.strip() for s in a.only.split(",") if s.strip()}

    # --force 只重做选中的段，所以索引要读回来接着用；只有「--force 且不带 --only」才整体重建
    index = {}
    if INDEX.exists() and not (a.force and not only):
        try:
            index = {k: v for k, v in json.loads(INDEX.read_text(encoding="utf8")).items() if isinstance(v, dict)}
        except json.JSONDecodeError:
            index = {}

    done = skipped = failed = 0
    bad = []
    for i, seg in enumerate(segments, 1):
        key = f"{seg['chapter']}/{seg['step']}"
        dest = OUT_DIR / seg["audio"]
        text = seg["text"]
        if only and key not in only:
            continue
        if dest.exists() and not a.force and key in index:
            skipped += 1
            print(f"[{i:3d}/{len(segments)}] {key:14s} skip")
        else:
            dest.parent.mkdir(parents=True, exist_ok=True)
            words, err = None, None
            for attempt in range(1, 6):
                try:
                    words = await synth(text, dest)
                    break
                except Exception as e:  # edge-tts 偶发 403 / 超时 / 空包
                    err = e
                    await asyncio.sleep(2 * attempt)
            if words is None:
                failed += 1
                print(f"[{i:3d}/{len(segments)}] {key:14s} ✗ FAILED: {err}", file=sys.stderr)
                continue
            dur = mp3_duration(dest)
            entry = {"dur": round(dur, 3)}
            n_text, n_words = norm(text), norm("".join(w[2] for w in words))
            if n_text == n_words:
                entry["words"] = words
            else:
                bad.append(key)
                entry["words_mismatch"] = True
                print(f"      ⚠ {key} 词级边界与口播对不上，index 不带 words（按字数估）")
                print(f"        口播: {n_text[:60]}\n        边界: {n_words[:60]}")
            index[key] = entry
            done += 1
            print(f"[{i:3d}/{len(segments)}] {key:14s} ✓ {dur:5.1f}s  {len(words):3d} 词")
            await asyncio.sleep(GAP)

    # 没被 --only 选中的段也要在 index 里有时长（force 之后文件在、索引在）
    INDEX.write_text(json.dumps({"_voice": VOICE, **index}, ensure_ascii=False), encoding="utf8")
    total = sum(v["dur"] for v in index.values() if isinstance(v, dict) and "dur" in v)
    print(f"\n✓ 合成 {done}，跳过 {skipped}，失败 {failed}；index 共 {sum(1 for v in index.values() if isinstance(v, dict))} 段，"
          f"总长 {total / 60:.1f} 分钟 → {INDEX.relative_to(ROOT)}")
    if bad:
        print(f"⚠ {len(bad)} 段没有词级时间：{', '.join(bad)}")
    sys.exit(2 if failed else 0)


asyncio.run(main())

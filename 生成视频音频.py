# -*- coding: utf-8 -*-
"""给某个 unit 的短视频的每一句台词生成配音 mp3。

准备（只做一次）：
    pip install edge-tts truststore

用法：
    python 生成视频音频.py 7            # Unit 7：生成缺的音频 + 写清单
    python 生成视频音频.py 7 --clean    # 顺便删掉脚本里已经不说的旧句子

台词在 U{n}视频脚本.js 里，这里只管：
    1. 用 node 把脚本读出来（跟浏览器用同一份，不另抄一遍）
    2. 每句按角色的声音 / 语速 / 音调生成 mp3，放进 音频/u{n}/
    3. 把「音频键 → 文件名」写进 U{n}视频音频.js，播放器照着找文件

文件名是「角色 + 原文」的哈希，所以同一句只生成一次；改了台词会生成新文件，
旧的用 --clean 清掉。
"""

import asyncio
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
UNIT = next((a for a in sys.argv[1:] if a.isdigit()), None)
if not UNIT:
    print("用法：python 生成视频音频.py <unit号> [--clean]")
    raise SystemExit(2)
AUDIO_DIR = HERE / "音频" / f"u{UNIT}"
SCRIPT = HERE / f"U{UNIT}视频脚本.js"
MANIFEST = HERE / f"U{UNIT}视频音频.js"
CONCURRENCY = 4

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

# 公司网络会做 SSL 拦截，Python 自带的证书包不认；有 truststore 就走系统证书
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

import edge_tts  # noqa: E402


def load_script():
    """让 node 把 BEATS / VOICES 吐成 JSON，免得在 Python 里再解析一遍 JS。"""
    js = (
        'const S=require(%s);'
        'process.stdout.write(JSON.stringify({beats:S.BEATS,voices:S.VOICES,'
        'keys:S.BEATS.filter(b=>b.t).map(b=>S.audioKey(b))}))'
    ) % json.dumps(str(SCRIPT))
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(out.stdout)


def filename(key: str) -> str:
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12] + ".mp3"


async def synth(sem, beat, voice, path: Path):
    async with sem:
        tmp = path.with_suffix(".part")
        for attempt in range(3):
            try:
                await edge_tts.Communicate(
                    beat["t"], voice["voice"], rate=voice["rate"], pitch=voice["pitch"]
                ).save(str(tmp))
                tmp.replace(path)
                print(f"[OK] {beat['v']:4s} {beat['t'][:50]}")
                return
            except Exception as e:  # 限流或断网，歇一下再来
                tmp.unlink(missing_ok=True)
                if attempt == 2:
                    print(f"[!!] 失败 {beat['t'][:50]} → {e}")
                    return
                await asyncio.sleep(2 * (attempt + 1))


async def main_async(clean: bool) -> int:
    data = load_script()
    beats = [b for b in data["beats"] if b.get("t")]
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    manifest = {}
    todo = []
    seen = set()
    for b, key in zip(beats, data["keys"]):
        name = filename(key)
        manifest[key] = name
        if key in seen:
            continue
        seen.add(key)
        if not (AUDIO_DIR / name).exists():
            todo.append((b, data["voices"][b["v"]], AUDIO_DIR / name))

    print(f"共 {len(seen)} 句，缺 {len(todo)} 句")
    sem = asyncio.Semaphore(CONCURRENCY)
    await asyncio.gather(*(synth(sem, b, v, p) for b, v, p in todo))

    missing = [k for k, n in manifest.items() if not (AUDIO_DIR / n).exists()]
    if missing:
        print(f"[!!] 还有 {len(missing)} 句没生成出来，重跑一次试试")

    body = json.dumps(manifest, ensure_ascii=False, indent=2)
    MANIFEST.write_text(
        f"/* 由 生成视频音频.py {UNIT} 自动写出，别手改。音频键 → 音频/u{UNIT}/ 下的文件名 */\n"
        "(function (root) {\n  \"use strict\";\n"
        "  var M = " + body.replace("\n", "\n  ") + ";\n"
        "  if (typeof module !== \"undefined\" && module.exports) module.exports = M;\n"
        f"  else root.U{UNIT}音频 = M;\n"
        "})(typeof window !== \"undefined\" ? window : this);\n",
        encoding="utf-8",
    )
    print(f"[OK] {MANIFEST.name}")

    used = set(manifest.values())
    stale = [p for p in AUDIO_DIR.glob("*.mp3") if p.name not in used]
    if stale:
        if clean:
            for p in stale:
                p.unlink()
            print(f"[OK] 删掉 {len(stale)} 个旧音频")
        else:
            print(f"[i] 有 {len(stale)} 个旧音频没人用了，想删就加 --clean 重跑")
    return 1 if missing else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main_async("--clean" in sys.argv)))

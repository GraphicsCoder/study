# -*- coding: utf-8 -*-
"""给 AI 短视频合成背景音乐和音效，不用任何外部素材。

用法：
    python 生成音效.py            # 写到 音频/sfx/ 下：bgm-*.mp3 + sfx-*.mp3

所有单元共用这一套。背景音乐每个单元挑一首：
    bgm-mission   轻快 4 和弦拨弦（C-G-Am-F），110 BPM，Unit 7 用
    bgm-autumn    三拍子的秋天小调（Am-F-C-G），柔一点，Unit 6 用

全部用 numpy 现算：正弦、三角波、噪声，加上包络。目标不是好听到可以发专辑，
而是「有音乐感、不吵、配音一响就退到后面」。机器上有 ffmpeg 就压成 mp3，
没有就留 wav（浏览器也能放，只是大一点）。

音效名和页面里 sfx:xxx 的参数一一对应：
    ding     单词卡弹出
    rustle   树叶沙沙
    bird     鸟叫
    squeak   松鼠吱吱
    bonk     苹果落地
    sparkle  金叶子闪光
    pop      食物 / 菜单项跳出来
    whoosh   翻页
    sad      Lisa 跑不动（下行三音）
    whistle  运动会哨声
    tada     赢了 / 回顾完成（小号式三连音）
    eat      咔嚓咔嚓吃东西
    ring     视频电话铃
    scan     扫描扫频
    rise     能量槽涨
    cheer    运动会人群欢呼
"""

import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "音频" / "sfx"
SR = 44100

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


# ====================== 基础件 ======================

def t_(dur):
    return np.arange(int(SR * dur)) / SR


def env(n, a=0.01, d=0.1, s=0.6, r=0.1, total=None):
    """ADSR 包络，长度 n 采样"""
    total = total or n
    a_n, d_n, r_n = int(SR * a), int(SR * d), int(SR * r)
    s_n = max(0, total - a_n - d_n - r_n)
    e = np.concatenate([
        np.linspace(0, 1, a_n, endpoint=False),
        np.linspace(1, s, d_n, endpoint=False),
        np.full(s_n, s),
        np.linspace(s, 0, r_n),
    ])
    if len(e) < n:
        e = np.concatenate([e, np.zeros(n - len(e))])
    return e[:n]


def tone(freq, dur, kind="sine", a=0.005, d=0.08, s=0.5, r=0.08, vib=0.0):
    t = t_(dur)
    ph = 2 * np.pi * freq * t
    if vib:
        ph = ph + vib * np.sin(2 * np.pi * 5.5 * t)
    if kind == "sine":
        w = np.sin(ph)
    elif kind == "tri":
        w = 2 / np.pi * np.arcsin(np.sin(ph))
    elif kind == "square":
        w = np.sign(np.sin(ph)) * 0.5
    elif kind == "pluck":     # 正弦 + 两个泛音，快速衰减，像拨弦
        w = np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)
        return w * np.exp(-t * 6) * env(len(t), 0.002, 0.02, 1, 0.05)
    elif kind == "bell":      # 带不和谐泛音，像小铃铛
        w = np.sin(ph) + 0.5 * np.sin(2.76 * ph) + 0.25 * np.sin(5.4 * ph)
        return w * np.exp(-t * 4)
    else:
        w = np.sin(ph)
    return w * env(len(t), a, d, s, r)


def noise(dur):
    return np.random.default_rng(7).uniform(-1, 1, int(SR * dur))


def lowpass(x, cutoff):
    """一阶低通，够用"""
    rc = 1 / (2 * np.pi * cutoff)
    alpha = (1 / SR) / (rc + 1 / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += alpha * (v - acc)
        y[i] = acc
    return y


def place(buf, snd, at, gain=1.0):
    """把 snd 叠到 buf 的 at 秒处"""
    i = int(at * SR)
    n = min(len(snd), len(buf) - i)
    if n > 0:
        buf[i:i + n] += snd[:n] * gain


def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}


def f(name, octave=4):
    return NOTE[name] * 2 ** (octave - 4)


# ====================== 背景音乐 ======================

def bgm():
    """轻快的 4 和弦循环，C - G - Am - F，每和弦 2 拍，110 BPM，共 8 小节约 17 秒。
    三层：拨弦分解和弦 + 低音 + 轻拍子。整体做得很柔，配音一响还会被压低。"""
    bpm = 110
    beat = 60 / bpm
    bars = 8
    total = bars * 4 * beat
    buf = np.zeros(int(SR * total) + SR)

    chords = [
        ("C", ["C", "E", "G"], "C"), ("G", ["G", "B", "D"], "G"),
        ("Am", ["A", "C", "E"], "A"), ("F", ["F", "A", "C"], "F"),
    ]
    # 分解和弦模式：每拍两下，八分音
    for bar in range(bars):
        ch = chords[bar % 4]
        root_oct = 3 if ch[2] in ("G", "A", "F") else 4
        bar_at = bar * 4 * beat
        # 低音：每小节第 1、3 拍
        for k in (0, 2):
            place(buf, tone(f(ch[2], root_oct - 1), beat * 1.6, "tri", 0.01, 0.1, 0.5, 0.2), bar_at + k * beat, 0.35)
        # 拨弦：上行再下行
        pattern = [0, 1, 2, 1, 0, 1, 2, 1]
        if bar % 2 == 1:
            pattern = [2, 1, 0, 1, 2, 1, 0, 1]
        for k, idx in enumerate(pattern):
            note = ch[1][idx]
            octv = 5 if (idx == 0 and ch[2] in ("A",)) else 5
            place(buf, tone(f(note, octv), beat * 0.9, "pluck"), bar_at + k * beat / 2, 0.22)
        # 轻拍子：每拍一下很短的噪声，第 2、4 拍稍重
        for k in range(4):
            hat = lowpass(noise(0.03), 6000) * env(int(SR * 0.03), 0.001, 0.01, 0.2, 0.015)
            place(buf, hat, bar_at + k * beat, 0.10 if k % 2 == 0 else 0.16)
        # 每两小节加一个高音点缀
        if bar % 2 == 0:
            place(buf, tone(f(ch[1][2], 6), beat, "bell"), bar_at + 3 * beat, 0.08)

    buf = buf[: int(SR * total)]
    # 首尾各淡 40ms，循环接缝不会咔哒
    fade = int(SR * 0.04)
    buf[:fade] *= np.linspace(0, 1, fade)
    buf[-fade:] *= np.linspace(1, 0, fade)
    return norm(buf, 0.7)


def bgm_autumn():
    """三拍子的秋天小调：Am - F - C - G，每和弦一小节三拍，96 BPM，共 8 小节约 15 秒。
    拨弦走琶音，低音每小节一下，第二三拍轻轻点两下三角波和弦，像风吹树叶。"""
    bpm = 96
    beat = 60 / bpm
    bars = 8
    total = bars * 3 * beat
    buf = np.zeros(int(SR * total) + SR)
    chords = [("A", ["A", "C", "E"]), ("F", ["F", "A", "C"]), ("C", ["C", "E", "G"]), ("G", ["G", "B", "D"])]
    for bar in range(bars):
        root, notes = chords[bar % 4]
        bar_at = bar * 3 * beat
        place(buf, tone(f(root, 2), beat * 2.8, "tri", 0.02, 0.2, 0.5, 0.4), bar_at, 0.32)
        seq = [0, 1, 2, 0, 1, 2] if bar % 2 == 0 else [2, 1, 0, 2, 1, 0]
        for k, idx in enumerate(seq):
            place(buf, tone(f(notes[idx], 5), beat * 0.95, "pluck"), bar_at + k * beat / 2, 0.2)
        for k in (1, 2):
            for nm in notes:
                place(buf, tone(f(nm, 4), beat * 0.6, "tri", 0.03, 0.1, 0.4, 0.2), bar_at + k * beat, 0.05)
        if bar % 2 == 1:
            place(buf, tone(f(notes[2], 6), beat * 1.5, "bell"), bar_at + 2 * beat, 0.07)
    buf = buf[: int(SR * total)]
    fade = int(SR * 0.04)
    buf[:fade] *= np.linspace(0, 1, fade)
    buf[-fade:] *= np.linspace(1, 0, fade)
    return norm(buf, 0.65)


# ====================== 音效 ======================

def sfx_ding():
    buf = np.zeros(int(SR * 0.9))
    place(buf, tone(f("E", 6), 0.9, "bell"), 0, 0.8)
    place(buf, tone(f("B", 6), 0.7, "bell"), 0.04, 0.4)
    return norm(buf)


def sfx_pop():
    t = t_(0.14)
    freq = 500 + 900 * np.exp(-t * 30)
    w = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(len(t), 0.002, 0.03, 0.3, 0.08)
    return norm(w)


def sfx_whoosh():
    n = noise(0.45)
    sweep = np.linspace(400, 3000, len(n))
    out = np.zeros_like(n)
    acc = 0.0
    for i in range(len(n)):
        rc = 1 / (2 * np.pi * sweep[i]); alpha = (1 / SR) / (rc + 1 / SR)
        acc += alpha * (n[i] - acc); out[i] = acc
    return norm(out * env(len(n), 0.08, 0.1, 0.7, 0.25), 0.6)


def sfx_sad():
    buf = np.zeros(int(SR * 1.3))
    for k, (nm, o) in enumerate([("E", 4), ("D", 4), ("B", 3)]):
        place(buf, tone(f(nm, o), 0.5, "tri", 0.02, 0.1, 0.6, 0.2, vib=0.6), k * 0.33, 0.7)
    return norm(buf)


def sfx_whistle():
    buf = np.zeros(int(SR * 0.7))
    t = t_(0.6)
    w = (np.sin(2 * np.pi * 2800 * t) + 0.3 * np.sin(2 * np.pi * 2800 * 2 * t))
    trill = 1 + 0.25 * np.sign(np.sin(2 * np.pi * 28 * t))
    place(buf, w * trill * env(len(t), 0.01, 0.05, 0.9, 0.1), 0, 0.6)
    return norm(buf, 0.7)


def sfx_tada():
    buf = np.zeros(int(SR * 1.8))
    seq = [(("C", 5), 0.0, 0.18), (("E", 5), 0.16, 0.18), (("G", 5), 0.32, 0.18), (("C", 6), 0.48, 1.1)]
    for (nm, o), at, dur in seq:
        place(buf, tone(f(nm, o), dur, "square", 0.005, 0.05, 0.7, 0.15), at, 0.35)
        place(buf, tone(f(nm, o), dur, "tri", 0.005, 0.05, 0.7, 0.15), at, 0.35)
    # 最后一个音叠个和弦
    for nm, o in [("E", 5), ("G", 5)]:
        place(buf, tone(f(nm, o), 1.1, "tri", 0.01, 0.1, 0.6, 0.3), 0.48, 0.25)
    return norm(buf)


def sfx_eat():
    buf = np.zeros(int(SR * 0.9))
    for k in range(3):
        crunch = lowpass(noise(0.09), 1800) * env(int(SR * 0.09), 0.002, 0.02, 0.4, 0.05)
        place(buf, crunch, k * 0.28, 0.9)
        place(buf, tone(180 + k * 20, 0.08, "sine", 0.002, 0.03, 0.2, 0.04), k * 0.28, 0.5)
    return norm(buf, 0.8)


def sfx_ring():
    buf = np.zeros(int(SR * 1.4))
    for rep in (0.0, 0.7):
        t = t_(0.45)
        w = np.sin(2 * np.pi * 1200 * t) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 20 * t)))
        place(buf, w * env(len(t), 0.005, 0.05, 0.8, 0.1), rep, 0.5)
    return norm(buf, 0.7)


def sfx_scan():
    t = t_(1.1)
    freq = 300 + 1500 * (t / 1.1)
    w = np.sin(2 * np.pi * np.cumsum(freq) / SR)
    w = w * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 14 * t)))
    return norm(w * env(len(t), 0.02, 0.1, 0.7, 0.2), 0.6)


def sfx_rise():
    buf = np.zeros(int(SR * 0.8))
    for k, (nm, o) in enumerate([("C", 5), ("E", 5), ("G", 5), ("C", 6)]):
        place(buf, tone(f(nm, o), 0.3, "pluck"), k * 0.11, 0.7)
    return norm(buf)


def sfx_cheer():
    n = noise(2.2)
    # 人声感：带通一段 + 慢慢起伏
    lp = lowpass(n, 1200)
    hp = lp - lowpass(lp, 300)
    t = t_(2.2)
    mod = 0.6 + 0.4 * np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * 0.7 * t)
    return norm(hp * mod * env(len(t), 0.2, 0.3, 0.8, 0.8), 0.6)


def sfx_rustle():
    """树叶沙沙：低通噪声慢慢起伏"""
    n = noise(1.6)
    lp = lowpass(n, 2500)
    t = t_(1.6)
    mod = 0.5 + 0.5 * np.sin(2 * np.pi * 2.3 * t) * np.sin(2 * np.pi * 0.9 * t + 1)
    return norm(lp * mod * env(len(t), 0.2, 0.3, 0.7, 0.6), 0.5)


def sfx_bird():
    """鸟叫：三声快速上滑的正弦"""
    buf = np.zeros(int(SR * 0.9))
    for at in (0.0, 0.32, 0.6):
        t = t_(0.18)
        freq = 1800 + 1400 * (t / 0.18) ** 0.6
        w = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(len(t), 0.01, 0.04, 0.7, 0.08)
        place(buf, w, at, 0.5)
    return norm(buf, 0.6)


def sfx_squeak():
    """松鼠吱吱：高频颤音两下"""
    buf = np.zeros(int(SR * 0.6))
    for at in (0.0, 0.25):
        t = t_(0.16)
        w = np.sin(2 * np.pi * 2600 * t + 6 * np.sin(2 * np.pi * 40 * t)) * env(len(t), 0.005, 0.03, 0.6, 0.06)
        place(buf, w, at, 0.5)
    return norm(buf, 0.55)


def sfx_bonk():
    """苹果落地：低频咚 + 一点噪声"""
    t = t_(0.35)
    freq = 160 * np.exp(-t * 8) + 60
    w = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(len(t), 0.002, 0.05, 0.3, 0.2)
    thud = lowpass(noise(0.35), 600) * env(len(t), 0.001, 0.02, 0.1, 0.1)
    return norm(w + 0.5 * thud, 0.8)


def sfx_sparkle():
    """金叶子闪光：一串快速上行的铃音"""
    buf = np.zeros(int(SR * 1.6))
    for k, (nm, o) in enumerate([("C", 6), ("E", 6), ("G", 6), ("C", 7), ("E", 7)]):
        place(buf, tone(f(nm, o), 0.9, "bell"), k * 0.09, 0.45)
    return norm(buf, 0.7)


# ====================== 写文件 ======================

def write_wav(path: Path, data):
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def find_ffmpeg():
    import os
    cands = []
    wg = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/WinGet/Packages"
    if wg.exists():
        for d in wg.glob("Gyan.FFmpeg*/ffmpeg-*/bin/ffmpeg.exe"):
            cands.append(str(d))
    if shutil.which("ffmpeg"):
        cands.append("ffmpeg")
    return cands[0] if cands else None


def save(name, data, ff):
    wav = OUT / (name + ".wav")
    write_wav(wav, data)
    if ff:
        mp3 = OUT / (name + ".mp3")
        r = subprocess.run([ff, "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "4", str(mp3)])
        if r.returncode == 0:
            wav.unlink()
            print(f"[OK] {mp3.name}  {len(data) / SR:.1f}s")
            return
    print(f"[OK] {wav.name}  {len(data) / SR:.1f}s  （没有 ffmpeg，留 wav）")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ff = find_ffmpeg()
    save("bgm-mission", bgm(), ff)
    save("bgm-autumn", bgm_autumn(), ff)
    for name, fn in [
        ("ding", sfx_ding), ("pop", sfx_pop), ("whoosh", sfx_whoosh), ("sad", sfx_sad),
        ("whistle", sfx_whistle), ("tada", sfx_tada), ("eat", sfx_eat), ("ring", sfx_ring),
        ("scan", sfx_scan), ("rise", sfx_rise), ("cheer", sfx_cheer),
        ("rustle", sfx_rustle), ("bird", sfx_bird), ("squeak", sfx_squeak), ("bonk", sfx_bonk), ("sparkle", sfx_sparkle),
    ]:
        save("sfx-" + name, fn(), ff)


if __name__ == "__main__":
    main()

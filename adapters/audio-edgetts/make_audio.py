from pathlib import Path
import sys
import subprocess

gate = Path(__file__).resolve().parents[2] / "core" / "authorize-script.mjs"
subprocess.run(["node", str(gate), "speech", *sys.argv[1:]], check=True)

import os, json, math, struct, wave, subprocess, random

OUT = r"C:\Users\rubicon\Documents\Codex\2027-01-01\ben-sana-en-ba-ta-b\work\anahtar_build"
os.makedirs(OUT, exist_ok=True)
EDGE = r"C:\Users\rubicon\AppData\Local\hermes\hermes-agent\venv\Scripts\edge-tts.exe"
SR = 48000
FPS = 24

LINES = [
    {"id": "L1", "speaker": "Nene", "voice": "tr-TR-EmelNeural", "rate": "-8%", "pitch": "-2Hz",
     "text": "Bu anahtarı iyi sakla, Ali. Deden onu en karanlık gecelerde kullanırdı.", "start": 2.0},
    {"id": "L2", "speaker": "Ali", "voice": "tr-TR-AhmetNeural", "rate": "+0%", "pitch": "+22Hz",
     "text": "Peki kapının ardında ne var, nene?", "start": 9.9},
    {"id": "L3", "speaker": "Nene", "voice": "tr-TR-EmelNeural", "rate": "-10%", "pitch": "-2Hz",
     "text": "Büyüyünce kendi ışığını orada bulacaksın.", "start": 14.1},
]

def mp3_to_wav(mp3, wav):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", mp3, "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", wav], check=True)

def read_wav(wav):
    with wave.open(wav, "rb") as w:
        n = w.getnframes()
        raw = w.readframes(n)
    return list(struct.unpack(f"<{n}h", raw))

for ln in LINES:
    mp3 = os.path.join(OUT, ln["id"] + ".mp3")
    wav = os.path.join(OUT, ln["id"] + ".wav")
    if not os.path.exists(mp3):
        subprocess.run([EDGE, "--voice", ln["voice"], f"--rate={ln['rate']}", f"--pitch={ln['pitch']}", "--text", ln["text"], "--write-media", mp3], check=True)
    if not os.path.exists(wav):
        mp3_to_wav(mp3, wav)
    samples = read_wav(wav)
    ln["samples"] = samples
    ln["dur"] = len(samples) / SR
    ln["end"] = ln["start"] + ln["dur"]
    print(f"{ln['id']} ({ln['speaker']}): start={ln['start']:.2f}s dur={ln['dur']:.2f}s end={ln['end']:.2f}s")

TOTAL_DUR = 20.5
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))
TOTAL_S = int(round(TOTAL_DUR * SR))
print(f"TOTAL_DUR={TOTAL_DUR:.2f}s ({TOTAL_FRAMES} frames)")

# Mix dialogue tracks + gentle procedural oven fire crackle
mix = [0.0] * TOTAL_S
env_nene = [0.0] * TOTAL_FRAMES
env_ali = [0.0] * TOTAL_FRAMES

for ln in LINES:
    s0 = int(round(ln["start"] * SR))
    samps = ln["samples"]
    for i, v in enumerate(samps):
        idx = s0 + i
        if 0 <= idx < TOTAL_S:
            mix[idx] += v / 32768.0
    # Compute 24 fps RMS lip-sync envelope normalized per line
    spf = SR // FPS
    peak = 1e-6
    raw_env = []
    for f in range(TOTAL_FRAMES):
        fs = f * spf - s0
        if fs >= len(samps) or fs + spf <= 0:
            raw_env.append(0.0)
            continue
        a = max(0, fs)
        b = min(len(samps), fs + spf)
        if b <= a:
            raw_env.append(0.0)
            continue
        rms = math.sqrt(sum((samps[k] / 32768.0) ** 2 for k in range(a, b)) / (b - a))
        peak = max(peak, rms)
        raw_env.append(rms)
    target = env_nene if ln["speaker"] == "Nene" else env_ali
    for f in range(TOTAL_FRAMES):
        val = min(1.0, (raw_env[f] / (peak * 0.78))) if raw_env[f] > 0.012 else 0.0
        target[f] = max(target[f], round(val, 3))

# Smooth envelopes slightly so mouth transitions feel organic
def smooth(arr):
    out = [0.0] * len(arr)
    for i in range(len(arr)):
        p = arr[i - 1] if i > 0 else 0.0
        c = arr[i]
        n = arr[i + 1] if i + 1 < len(arr) else 0.0
        out[i] = round(0.2 * p + 0.6 * c + 0.2 * n, 3)
    return out

env_nene = smooth(env_nene)
env_ali = smooth(env_ali)

# Subtle procedural warm fire rumble + rare gentle crackle pops
rng = random.Random(2027)
lp = 0.0
crackle_env = 0.0
for i in range(TOTAL_S):
    w = rng.uniform(-1.0, 1.0)
    lp = 0.992 * lp + 0.008 * w
    if rng.random() < 0.00018:
        crackle_env = rng.uniform(0.35, 0.85)
    crackle_env *= 0.994
    pop = crackle_env * rng.uniform(-1.0, 1.0) * 0.032
    amb = lp * 0.065 + pop
    # Gentle fade in/out
    t = i / SR
    fade = min(1.0, t / 0.6, (TOTAL_DUR - t) / 0.9)
    mix[i] += amb * max(0.0, fade)

raw_wav = os.path.join(OUT, "mix_raw.wav")
final_wav = os.path.join(OUT, "mix.wav")
with wave.open(raw_wav, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    data = [max(-32767, min(32767, int(v * 29000))) for v in mix]
    w.writeframes(struct.pack(f"<{len(data)}h", *data))

# Two-pass loudnorm to -14 LUFS broadcast target
subprocess.run([
    "ffmpeg", "-y", "-v", "error", "-i", raw_wav,
    "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", final_wav
], check=True)

meta = {
    "duration": TOTAL_DUR,
    "fps": FPS,
    "frames": TOTAL_FRAMES,
    "dialogue": [
        {
            "id": ln["id"],
            "speaker": ln["speaker"],
            "text": ln["text"],
            "start": int(round(ln["start"] * FPS)),
            "end": int(round(ln["end"] * FPS)),
            "startSec": round(ln["start"], 3),
            "endSec": round(ln["end"], 3)
        }
        for ln in LINES
    ],
    "env": {"nene": env_nene, "ali": env_ali}
}
with open(os.path.join(OUT, "audio_data.json"), "w", encoding="utf-8") as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)

print("AUDIO_OK:", final_wav)

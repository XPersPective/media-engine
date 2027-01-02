from pathlib import Path
import sys
import subprocess

gate = Path(__file__).resolve().parents[2] / "core" / "authorize-script.mjs"
subprocess.run(["node", str(gate), "speech", *sys.argv[1:]], check=True)

import os, json, math, struct, wave, shutil, subprocess, random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "build")
os.makedirs(OUT, exist_ok=True)

EDGE = shutil.which("edge-tts") or r"C:\Users\rubicon\AppData\Local\hermes\hermes-agent\venv\Scripts\edge-tts.exe"
SR = 48000
FPS = 24
TOTAL_DUR = 20.5
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))
TOTAL_S = int(round(TOTAL_DUR * SR))

# Literary, restrained dialogue — show, don't tell (no redundant narrator!)
LINES = [
    {
        "id": "L1",
        "speaker": "Kurt",
        "env_key": "kurt",
        "voice": "tr-TR-AhmetNeural",
        "rate": "+16%",
        "pitch": "-16Hz",
        "text": "Patikadan sapıp şu gelinciklere baksana, küçük kız...",
        "start": 7.5,
    },
    {
        "id": "L2",
        "speaker": "Kırmızı Başlıklı Kız",
        "env_key": "kiz",
        "voice": "tr-TR-EmelNeural",
        "rate": "+8%",
        "pitch": "+10Hz",
        "text": "Yolum belli. Anneannem beni bekliyor.",
        "start": 11.75,
    },
    {
        "id": "L3",
        "speaker": "Anneanne",
        "env_key": "nene",
        "voice": "tr-TR-EmelNeural",
        "rate": "-8%",
        "pitch": "-6Hz",
        "text": "Hoş geldin yavrum.",
        "start": 17.85,
    },
]


def mp3_to_wav(mp3, wav):
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", mp3, "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", wav],
        check=True,
    )


def read_wav(wav):
    with wave.open(wav, "rb") as w:
        n = w.getnframes()
        raw = w.readframes(n)
    return list(struct.unpack(f"<{n}h", raw))


for ln in LINES:
    mp3 = os.path.join(OUT, ln["id"] + ".mp3")
    wav = os.path.join(OUT, ln["id"] + ".wav")
    subprocess.run(
        [
            EDGE,
            "--voice", ln["voice"],
            f"--rate={ln['rate']}",
            f"--pitch={ln['pitch']}",
            "--text", ln["text"],
            "--write-media", mp3,
        ],
        check=True,
    )
    mp3_to_wav(mp3, wav)
    samples = read_wav(wav)
    ln["samples"] = samples
    ln["dur"] = len(samples) / SR
    ln["end"] = min(TOTAL_DUR - 0.15, ln["start"] + ln["dur"])
    print(f"{ln['id']} ({ln['speaker']}): start={ln['start']:.2f}s dur={ln['dur']:.2f}s end={ln['end']:.2f}s")

mix = [0.0] * TOTAL_S
envs = {"kiz": [0.0] * TOTAL_FRAMES, "kurt": [0.0] * TOTAL_FRAMES, "nene": [0.0] * TOTAL_FRAMES}

for ln in LINES:
    s0 = int(round(ln["start"] * SR))
    samps = ln["samples"]
    for i, v in enumerate(samps):
        idx = s0 + i
        if 0 <= idx < TOTAL_S:
            mix[idx] += v / 32768.0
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
    target = envs[ln["env_key"]]
    for f in range(TOTAL_FRAMES):
        val = min(1.0, (raw_env[f] / (peak * 0.74))) if raw_env[f] > 0.012 else 0.0
        target[f] = max(target[f], round(val, 3))


def smooth(arr):
    out = [0.0] * len(arr)
    for i in range(len(arr)):
        p = arr[i - 1] if i > 0 else 0.0
        c = arr[i]
        n = arr[i + 1] if i + 1 < len(arr) else 0.0
        out[i] = round(0.2 * p + 0.6 * c + 0.2 * n, 3)
    return out


for k in envs:
    envs[k] = smooth(envs[k])

# Atmospheric soundscape:
# - Morning breeze + birdsong (P01), dropping to tense low wind when Wolf appears (P02-P03)
# - Soft footsteps synced to boot landings (earth in P01/P05, stone taps in P06)
# - Warm storybook acoustic harmonic swell at cottage arrival (P06)
rng = random.Random(202709)
lp1 = 0.0
lp2 = 0.0
chirps = [
    (0.55, 0.14, 2850.0, 3550.0),
    (0.76, 0.11, 3300.0, 2700.0),
    (2.35, 0.15, 2700.0, 3450.0),
    (3.85, 0.13, 3100.0, 2600.0),
    (16.1, 0.15, 2900.0, 3600.0),
]
# Exact footstep moments (seconds) matching walk cycle landings
earth_steps = [0.45, 1.05, 1.65, 2.25, 2.85, 3.45, 4.05, 15.25, 15.75, 16.25, 16.75]
stone_steps = [17.75, 18.25, 18.75]

for i in range(TOTAL_S):
    t = i / SR
    w = rng.uniform(-1.0, 1.0)
    lp1 = 0.9965 * lp1 + 0.0035 * w
    lp2 = 0.972 * lp2 + 0.028 * w
    tension = 1.0 if 4.8 <= t <= 11.6 else 0.0
    breeze = (lp1 * (0.065 if tension else 0.042) + lp2 * 0.015) * (0.72 + 0.28 * math.sin(t * 0.85))
    # Subtle warm cello/harp drone (D minor tension during wolf, warm F major at cottage)
    if t < 4.8:
        f_root, f_fifth, gain = 174.61, 261.63, 0.016
    elif t < 11.6:
        f_root, f_fifth, gain = 146.83, 220.00, 0.020
    elif t < 17.5:
        f_root, f_fifth, gain = 196.00, 293.66, 0.016
    else:
        f_root, f_fifth, gain = 174.61, 261.63, 0.024
    pad = gain * (
        0.65 * math.sin(2 * math.pi * f_root * t)
        + 0.35 * math.sin(2 * math.pi * f_fifth * t)
    )
    bird = 0.0
    for cs, cd, f0, f1 in chirps:
        if cs <= t <= cs + cd:
            u = (t - cs) / cd
            env = math.sin(math.pi * u) ** 2
            freq = f0 + (f1 - f0) * u
            bird += env * 0.028 * math.sin(2 * math.pi * freq * (t - cs))
    step_snd = 0.0
    for st in earth_steps:
        dt = t - st
        if 0.0 <= dt <= 0.08:
            step_snd += math.exp(-dt * 42.0) * lp2 * 0.24
    for st in stone_steps:
        dt = t - st
        if 0.0 <= dt <= 0.06:
            step_snd += math.exp(-dt * 58.0) * (0.04 * math.sin(2 * math.pi * 420.0 * dt) + lp2 * 0.14)
    fade = min(1.0, t / 0.45, (TOTAL_DUR - t) / 0.85)
    mix[i] += (breeze + pad + bird + step_snd) * max(0.0, fade)

raw_wav = os.path.join(OUT, "mix_raw.wav")
final_wav = os.path.join(OUT, "mix.wav")
with wave.open(raw_wav, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    data = [max(-32767, min(32767, int(v * 28500))) for v in mix]
    w.writeframes(struct.pack(f"<{len(data)}h", *data))

subprocess.run(
    [
        "ffmpeg", "-y", "-v", "error", "-i", raw_wav,
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", final_wav,
    ],
    check=True,
)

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
            "end": min(TOTAL_FRAMES, int(round(ln["end"] * FPS))),
            "startSec": round(ln["start"], 3),
            "endSec": round(ln["end"], 3),
        }
        for ln in LINES
    ],
    "env": envs,
}
with open(os.path.join(OUT, "audio_data.json"), "w", encoding="utf-8") as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)

print("AUDIO_OK:", final_wav)

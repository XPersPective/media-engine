import os, sys, json, math, struct, wave, shutil, subprocess, random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "build")
os.makedirs(OUT, exist_ok=True)

EDGE = shutil.which("edge-tts") or r"C:\Users\rubicon\AppData\Local\hermes\hermes-agent\venv\Scripts\edge-tts.exe"
SR = 48000
FPS = 24
TOTAL_DUR = 20.5
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))
TOTAL_S = int(round(TOTAL_DUR * SR))

LINES = [
    {
        "id": "L1",
        "speaker": "Anlatıcı",
        "env_key": "anlatici",
        "voice": "tr-TR-EmelNeural",
        "rate": "+6%",
        "pitch": "-2Hz",
        "text": "Kırmızı Başlıklı Kız, güneşli orman yolundan anneannesine gidiyordu.",
        "start": 0.4,
    },
    {
        "id": "L2",
        "speaker": "Kurt",
        "env_key": "kurt",
        "voice": "tr-TR-AhmetNeural",
        "rate": "+14%",
        "pitch": "-14Hz",
        "text": "Nereye küçük kız? Şu çiçeklere baksana.",
        "start": 7.5,
    },
    {
        "id": "L3",
        "speaker": "Kırmızı Başlıklı Kız",
        "env_key": "kiz",
        "voice": "tr-TR-EmelNeural",
        "rate": "+8%",
        "pitch": "+12Hz",
        "text": "Anneanneme gidiyorum, yoldan hiç ayrılmayacağım!",
        "start": 11.65,
    },
    {
        "id": "L4",
        "speaker": "Anlatıcı",
        "env_key": "anlatici",
        "voice": "tr-TR-EmelNeural",
        "rate": "+5%",
        "pitch": "-2Hz",
        "text": "Kurt gölgede kaldı; kız ise güvenle sıcak kulübeye ulaştı.",
        "start": 15.45,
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
envs = {"kiz": [0.0] * TOTAL_FRAMES, "kurt": [0.0] * TOTAL_FRAMES, "anlatici": [0.0] * TOTAL_FRAMES}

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
        val = min(1.0, (raw_env[f] / (peak * 0.76))) if raw_env[f] > 0.012 else 0.0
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

# Gentle procedural forest breeze + soft distant birdsong + subtle storybook warmth
rng = random.Random(202705)
lp1 = 0.0
lp2 = 0.0
chirps = [
    (0.4, 0.14, 2900.0, 3600.0),
    (0.62, 0.12, 3300.0, 2750.0),
    (5.1, 0.15, 2600.0, 3400.0),
    (14.5, 0.14, 3000.0, 3700.0),
    (18.6, 0.18, 2800.0, 3550.0),
]
for i in range(TOTAL_S):
    t = i / SR
    w = rng.uniform(-1.0, 1.0)
    lp1 = 0.996 * lp1 + 0.004 * w
    lp2 = 0.975 * lp2 + 0.025 * w
    breeze = (lp1 * 0.045 + lp2 * 0.018) * (0.75 + 0.25 * math.sin(t * 0.9))
    # Subtle warm musical pad (C major / A minor storybook drone, very soft)
    chord_freq = 220.0 if 6.5 <= t <= 12.0 else 261.63
    pad = (
        0.012 * math.sin(2 * math.pi * chord_freq * t)
        + 0.008 * math.sin(2 * math.pi * (chord_freq * 1.5) * t)
    )
    bird = 0.0
    for cs, cd, f0, f1 in chirps:
        if cs <= t <= cs + cd:
            u = (t - cs) / cd
            env = math.sin(math.pi * u) ** 2
            freq = f0 + (f1 - f0) * u
            bird += env * 0.026 * math.sin(2 * math.pi * freq * (t - cs))
    fade = min(1.0, t / 0.5, (TOTAL_DUR - t) / 0.8)
    mix[i] += (breeze + pad + bird) * max(0.0, fade)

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

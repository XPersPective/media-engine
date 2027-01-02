import fs from 'node:fs'
import path from 'node:path'
import { ff, run } from './system.mjs'

const SR = 48000

const TURKISH_VOWEL_VISEME = new Map([
  ['a', 'ah'], ['â', 'ah'], ['ı', 'ah'],
  ['e', 'ee'], ['i', 'ee'], ['î', 'ee'],
  ['o', 'oh'], ['ö', 'oh'],
  ['u', 'oo'], ['ü', 'oo'], ['û', 'oo'],
])

const CONSONANT_VISEME = new Map([
  ['p', 'mbp'], ['b', 'mbp'], ['m', 'mbp'],
  ['f', 'fv'], ['v', 'fv'],
  ['l', 'l'], ['n', 'l'], ['r', 'l'], ['t', 'l'], ['d', 'l'],
  ['w', 'oo'], ['y', 'ee'],
])

function textToPhonemeSequence(text) {
  const clean = String(text || '').toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşüâîû\s]/g, ' ')
  const seq = []
  for (const ch of clean) {
    if (ch === ' ') {
      if (seq.length && seq[seq.length - 1] !== 'rest') seq.push('rest')
      continue
    }
    const v = TURKISH_VOWEL_VISEME.get(ch) || CONSONANT_VISEME.get(ch)
    if (v && seq[seq.length - 1] !== v) seq.push(v)
  }
  return seq.filter(Boolean)
}

function readMonoPcm16(wavPath) {
  const buf = fs.readFileSync(wavPath)
  let offset = 12
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4)
    const size = buf.readUInt32LE(offset + 4)
    offset += 8
    if (id === 'data') {
      const count = Math.floor(Math.min(size, buf.length - offset) / 2)
      const out = new Float32Array(count)
      for (let i = 0; i < count; i++) out[i] = buf.readInt16LE(offset + i * 2) / 32768
      return out
    }
    offset += size + (size % 2)
  }
  return new Float32Array(0)
}

function writeMonoPcm16(wavPath, samples) {
  const dataBytes = samples.length * 2
  const buf = Buffer.alloc(44 + dataBytes)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataBytes, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(SR, 24)
  buf.writeUInt32LE(SR * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(dataBytes, 40)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-0.98, Math.min(0.98, samples[i]))
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2)
  }
  fs.writeFileSync(wavPath, buf)
}

/**
 * High-resolution 50Hz (20ms) adaptive energy-gated viseme analyzer.
 * Uses 80th-percentile voiced RMS so soft syllables ("Hoş geldin", "Yolum")
 * animate crisply while true silence ALWAYS returns immediately to 'rest'.
 */
export function analyzeSpeechSignal(samples, text, fps = 24) {
  const dur = samples.length / SR
  const stepSec = 0.02 // 50 Hz fine-grained speech tracking
  const stepSamples = Math.round(SR * stepSec)
  const windows = []
  const nonZero = []
  for (let s = 0; s < samples.length; s += stepSamples) {
    const end = Math.min(samples.length, s + stepSamples)
    let sum = 0
    for (let i = s; i < end; i++) sum += samples[i] * samples[i]
    const rms = Math.sqrt(sum / Math.max(1, end - s))
    windows.push({ t: s / SR, rms })
    if (rms > 0.004) nonZero.push(rms)
  }
  nonZero.sort((a, b) => a - b)
  const p80 = nonZero.length ? nonZero[Math.floor(nonZero.length * 0.80)] : 0.05
  const threshold = Math.max(0.007, p80 * 0.095)

  const activeIndices = []
  for (let i = 0; i < windows.length; i++) {
    if (windows[i].rms >= threshold) activeIndices.push(i)
  }

  const phonemes = textToPhonemeSequence(text).filter((v) => v !== 'rest')
  const cues = []
  let activeCursor = 0
  let prevViseme = ''

  for (let i = 0; i < windows.length; i++) {
    const w = windows[i]
    let v = 'rest'
    if (w.rms >= threshold) {
      const ratio = activeIndices.length > 1 ? activeCursor / (activeIndices.length - 1) : 0
      const pIdx = phonemes.length ? Math.min(phonemes.length - 1, Math.floor(ratio * phonemes.length)) : 0
      const ph = phonemes[pIdx] || 'ah'
      const norm = Math.min(1, w.rms / Math.max(0.02, p80 * 0.85))
      // Keep bilabials ('mbp') distinct for natural lip closure; open strong vowel peaks
      if (ph === 'mbp' && norm < 0.88) v = 'mbp'
      else if (norm > 0.78 && (ph === 'l' || ph === 'fv')) v = 'ah'
      else if (norm < 0.22 && ph === 'ah') v = 'ee'
      else v = ph
      activeCursor++
    }
    if (v !== prevViseme) {
      cues.push({ t: Number(w.t.toFixed(3)), v })
      prevViseme = v
    }
  }
  if (!cues.length || cues[cues.length - 1].v !== 'rest') {
    cues.push({ t: Number(dur.toFixed(3)), v: 'rest' })
  }

  // Frame-level RMS (0..1)
  const totalFrames = Math.max(1, Math.ceil(dur * fps))
  const spf = SR / fps
  const rmsFrames = []
  for (let f = 0; f < totalFrames; f++) {
    const a = Math.floor(f * spf)
    const b = Math.min(samples.length, Math.floor((f + 1) * spf))
    if (b <= a) { rmsFrames.push(0); continue }
    let sum = 0
    for (let i = a; i < b; i++) sum += samples[i] * samples[i]
    const r = Math.sqrt(sum / (b - a))
    rmsFrames.push(r < threshold ? 0 : Number(Math.min(1, r / Math.max(0.02, p80 * 0.9)).toFixed(3)))
  }

  return { duration: dur, cues, rmsFrames }
}

/**
 * Subtle, warm, low-level cinematic ambience (-28 to -32 dBFS).
 * NEVER run loudnorm on this track — keep it delicate and musical!
 */
function addGentleAmbience(mix, duration, preset = 'forest') {
  if (!preset || preset === 'quiet' || preset === 'none') return
  let s = 20270101
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  let lp1 = 0, lp2 = 0
  const n = mix.length

  for (let i = 0; i < n; i++) {
    const t = i / SR
    const fade = Math.min(1, t / 1.1) * Math.min(1, (duration - t) / 1.1)
    const white = rand() * 2 - 1
    // Soft two-pole low-pass breeze (~350Hz warmth, NO vacuum-cleaner hiss!)
    lp1 += 0.032 * (white - lp1)
    lp2 += 0.025 * (lp1 - lp2)

    if (preset === 'rain' || preset === 'street_rain') {
      const gust = 0.72 + 0.28 * Math.sin(t * 0.65)
      mix[i] += (lp1 * 0.045 + lp2 * 0.065) * gust * fade
    } else if (preset === 'forest' || preset === 'forest_path' || preset === 'twilight_cottage') {
      const breeze = 0.024 * (0.65 + 0.35 * Math.sin(t * 0.48 + 0.5))
      // Warm gentle acoustic cello-fifth drone (D3 + A3)
      const pad = (0.011 * Math.sin(2 * Math.PI * 146.83 * t) + 0.007 * Math.sin(2 * Math.PI * 220 * t)) * (0.8 + 0.2 * Math.sin(t * 0.3))
      mix[i] += (lp2 * breeze + pad) * fade
    } else if (preset === 'hearth' || preset === 'interior_hearth') {
      const crackle = rand() > 0.9996 ? (rand() * 0.055) : 0
      const hum = 0.012 * Math.sin(2 * Math.PI * 110 * t)
      mix[i] += (lp2 * 0.02 + hum + crackle) * fade
    } else {
      mix[i] += lp2 * 0.018 * fade
    }
  }

  // Distant leaf-rustle / far call texture. Never a pitched sine beep:
  // the old 2.5–3.5 kHz chirps read as a synthetic metronome in P01–P02.
  if (preset === 'forest' || preset === 'forest_path') {
    const rustles = [
      { t: 0.58, dur: 0.34 },
      { t: 1.87, dur: 0.28 },
      { t: 3.21, dur: 0.31 },
    ]
    let n1 = 0
    let n2 = 0
    for (const rustle of rustles) {
      if (rustle.t >= duration - 1.0) continue
      const len = Math.floor(rustle.dur * SR)
      const base = Math.floor(rustle.t * SR)
      for (let j = 0; j < len && base + j < n; j++) {
        const u = j / len
        const env = Math.sin(Math.PI * u) ** 2 * Math.exp(-u * 1.6)
        const white = rand() * 2 - 1
        n1 += 0.11 * (white - n1)
        n2 += 0.07 * (n1 - n2)
        mix[base + j] += n2 * env * 0.034
      }
    }
  }
}

/**
 * Synthesize dialogue lines with Edge TTS, trim leading/trailing silence,
 * loudnorm EACH voice clip individually (NEVER boosting ambience!), auto-fit
 * durations so lines NEVER overlap or spill past shot bounds, and produce
 * frame-accurate audio-gated viseme tracks + SRT + mixed WAV.
 */
export async function buildDialogueAudio({
  dialogue = [],
  duration = 12,
  fps = 24,
  ambience = 'quiet',
  cwd,
  signal,
  allowNetwork = false,
  worker,
}) {
  const {requireStage} = await import('./engine.mjs')
  requireStage(worker)
  const totalSamples = Math.max(1, Math.round(duration * SR))
  const totalFrames = Math.max(1, Math.round(duration * fps))
  const mix = new Float32Array(totalSamples)
  const tracks = {}
  const envelopes = {}
  const lines = []

  // Sort dialogue chronologically so overlap prevention is deterministic
  const sorted = dialogue
    .map((ln, idx) => ({ ...ln, _idx: idx, _start: Math.max(0, Number(ln.start ?? ln.t0 ?? 0)) }))
    .sort((a, b) => a._start - b._start)

  addGentleAmbience(mix, duration, ambience)

  for (let i = 0; i < sorted.length; i++) {
    const ln = sorted[i]
    const id = ln.id || `L${ln._idx + 1}`
    const voice = ln.voice || 'tr-TR-EmelNeural'
    const rate = ln.rate || '+4%'
    const pitch = ln.pitch || '+0Hz'
    let start = ln._start

    // Prevent overlap with previous line
    if (lines.length) {
      const prevEnd = lines[lines.length - 1].end
      if (start < prevEnd + 0.22) start = Number((prevEnd + 0.22).toFixed(3))
    }

    // Compute maximum safe budget before next line or end of film
    const nextPlanned = sorted[i + 1]?._start
    const explicitMaxEnd = ln.maxEnd !== undefined ? Number(ln.maxEnd) : null
    // Hard end: the line must never run past its own deadline (shot cut).
    const hardEnd = explicitMaxEnd !== null ? explicitMaxEnd : duration - 0.05
    const maxBudget = Math.min(
      duration - 0.20 - start,
      nextPlanned !== undefined ? Math.max(1.2, nextPlanned - start - 0.24) : 99,
      explicitMaxEnd !== null ? Math.max(1.0, explicitMaxEnd - start - 0.08) : 99,
    )

    let samples
    if (ln.wavPath && fs.existsSync(ln.wavPath)) {
      const normWav = path.join(cwd, `${id}_norm.wav`)
      await ff([
        '-i', ln.wavPath,
        '-af', 'silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.12:stop_threshold=-42dB,loudnorm=I=-16:TP=-1.5:LRA=11',
        '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', normWav,
      ], { cwd, signal })
      samples = readMonoPcm16(normWav)
    } else if (allowNetwork && process.env.MEDIA_OFFLINE !== '1') {
      const mp3 = path.join(cwd, `${id}.mp3`)
      const normWav = path.join(cwd, `${id}_norm.wav`)
      await run('edge', [
        '--voice', voice,
        `--rate=${rate}`,
        `--pitch=${pitch}`,
        '--text', ln.text,
        '--write-media', mp3,
      ], { cwd, signal })
      // Trim leading & trailing TTS silence + normalize voice clip individually!
      await ff([
        '-i', mp3,
        '-af', 'silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.12:stop_threshold=-42dB,loudnorm=I=-16:TP=-1.5:LRA=11',
        '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', normWav,
      ], { cwd, signal })
      samples = readMonoPcm16(normWav)

      // Auto-fit if TTS clip exceeds safe budget before next line/cut.
      // The old 1.28x cap let long lines spill past maxEnd and desync the
      // mouth from the voice, so allow a stronger fit and hard-truncate.
      const rawDur = samples.length / SR
      if (maxBudget > 0.8 && rawDur > maxBudget) {
        const factor = Math.min(2.0, Math.max(1.02, rawDur / maxBudget))
        const fitWav = path.join(cwd, `${id}_fit.wav`)
        await ff([
          '-i', normWav,
          '-af', `atempo=${factor.toFixed(3)}`,
          '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', fitWav,
        ], { cwd, signal })
        samples = readMonoPcm16(fitWav)
      }
    } else {
      const estDur = Math.min(Math.max(0.8, ln.text.length * 0.06), Math.max(0.8, maxBudget))
      samples = new Float32Array(Math.round(estDur * SR))
    }

    // Guarantee the clip fits its budget (covers pre-recorded wavs too):
    // audio must never outlive its line, or the mouth desyncs from the voice.
    if (maxBudget > 0 && samples.length > maxBudget * SR) {
      samples = samples.slice(0, Math.max(1, Math.floor(maxBudget * SR)))
    }

    const analysis = analyzeSpeechSignal(samples, ln.text, fps)
    const s0 = Math.round(start * SR)
    // Gentle voice ducking on ambience + clean 15ms micro-fade at edges
    const fadeLen = Math.min(Math.round(0.015 * SR), Math.floor(samples.length / 4))
    for (let k = 0; k < samples.length && s0 + k < totalSamples; k++) {
      let gain = 0.84
      if (k < fadeLen) gain *= k / fadeLen
      else if (k > samples.length - fadeLen) gain *= (samples.length - k) / fadeLen
      mix[s0 + k] = mix[s0 + k] * 0.55 + samples[k] * gain
    }

    const trackKey = `line_${id}`
    tracks[trackKey] = analysis.cues

    const envKey = ln.envKey || ln.actor || ln.speaker || id
    if (!envelopes[envKey]) envelopes[envKey] = new Array(totalFrames).fill(0)
    const f0 = Math.round(start * fps)
    for (let f = 0; f < analysis.rmsFrames.length && f0 + f < totalFrames; f++) {
      envelopes[envKey][f0 + f] = Math.max(envelopes[envKey][f0 + f], analysis.rmsFrames[f])
    }

    lines.push({
      id,
      actor: ln.actor || ln.speaker || '',
      speaker: ln.speaker || ln.actor || '',
      text: ln.text,
      start: Number(start.toFixed(3)),
      end: Number(Math.min(hardEnd, start + analysis.duration).toFixed(3)),
      duration: Number(Math.min(hardEnd - start, analysis.duration).toFixed(3)),
      trackKey,
      cues: analysis.cues,
      style: ln.style || 'calm',
    })
  }

  // Write final mixed WAV directly (each voice already normalized — NO loudnorm boosting ambience!)
  const finalWav = path.join(cwd, 'mix.wav')
  writeMonoPcm16(finalWav, mix)

  const fmtSrt = (sec) => {
    const ms = Math.max(0, Math.round(sec * 1000))
    const h = String(Math.floor(ms / 3600000)).padStart(2, '0')
    const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')
    const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')
    const r = String(ms % 1000).padStart(3, '0')
    return `${h}:${m}:${s},${r}`
  }
  const srt = lines.map((l, i) => `${i + 1}\n${fmtSrt(l.start)} --> ${fmtSrt(l.end)}\n${l.speaker ? l.speaker + ': ' : ''}${l.text}\n`).join('\n')

  return { wavPath: finalWav, srt, lines, tracks, envelopes }
}

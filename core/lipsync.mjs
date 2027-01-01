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
 * Compute energy-gated viseme cues [{ t, v }] and 24fps RMS envelope from actual PCM samples + text.
 * Guarantees mouth returns to 'rest' whenever the audio signal is silent!
 */
export function analyzeSpeechSignal(samples, text, fps = 24) {
  const dur = samples.length / SR
  const stepSec = 0.04 // 25 Hz viseme analysis grid
  const stepSamples = Math.round(SR * stepSec)
  const windows = []
  let peak = 1e-6
  for (let s = 0; s < samples.length; s += stepSamples) {
    const end = Math.min(samples.length, s + stepSamples)
    let sum = 0
    for (let i = s; i < end; i++) sum += samples[i] * samples[i]
    const rms = Math.sqrt(sum / Math.max(1, end - s))
    peak = Math.max(peak, rms)
    windows.push({ t: s / SR, rms })
  }

  const threshold = Math.max(0.018, peak * 0.14)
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
      const norm = Math.min(1, w.rms / (peak * 0.65))
      // Strong amplitude peaks open into vowel shapes; softer transitions keep consonants (mbp/fv/l)
      if (norm > 0.72 && (ph === 'l' || ph === 'fv')) v = 'ah'
      else if (norm < 0.28 && ph === 'ah') v = 'ee'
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

  // Also compute frame-level RMS (0..1) for Canvas 2D / custom jaw rigs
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
    rmsFrames.push(r < threshold ? 0 : Number(Math.min(1, r / (peak * 0.72)).toFixed(3)))
  }

  return { duration: dur, cues, rmsFrames }
}

function addProceduralAmbience(mix, duration, preset = 'forest') {
  if (!preset || preset === 'quiet' || preset === 'none') return
  let s = 20270101
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  let b0 = 0, b1 = 0, b2 = 0
  const n = mix.length

  for (let i = 0; i < n; i++) {
    const t = i / SR
    const white = rand() * 2 - 1
    b0 = 0.996 * b0 + white * 0.045
    b1 = 0.985 * b1 + white * 0.065
    b2 = 0.94 * b2 + white * 0.08
    const pink = b0 + b1 * 0.65

    if (preset === 'rain' || preset === 'street_rain') {
      const gust = 0.65 + 0.35 * Math.sin(t * 0.75)
      mix[i] += (pink * 0.14 + b2 * 0.12) * gust
    } else if (preset === 'forest' || preset === 'forest_path' || preset === 'twilight_cottage') {
      const breeze = 0.055 * (0.6 + 0.4 * Math.sin(t * 0.52 + 0.8))
      const drone = 0.018 * Math.sin(2 * Math.PI * 146.83 * t) + 0.011 * Math.sin(2 * Math.PI * 220 * t)
      mix[i] += pink * breeze + drone * Math.min(1, t / 1.5) * Math.min(1, (duration - t) / 1.5)
    } else if (preset === 'hearth' || preset === 'interior_hearth') {
      const crackle = rand() > 0.9994 ? (rand() * 0.16) : 0
      const hum = 0.022 * Math.sin(2 * Math.PI * 110 * t)
      mix[i] += pink * 0.045 + hum + crackle
    } else {
      mix[i] += pink * 0.04
    }
  }

  if (preset === 'forest' || preset === 'forest_path') {
    const chirps = [0.7, 2.2, 4.1, 6.3, 14.5]
    for (const ct of chirps) {
      if (ct >= duration - 0.5) continue
      const len = Math.floor(0.16 * SR)
      const base = Math.floor(ct * SR)
      for (let j = 0; j < len && base + j < n; j++) {
        const u = j / len
        const env = Math.sin(Math.PI * u) * Math.exp(-u * 1.4)
        const freq = 2650 + 820 * Math.sin(u * Math.PI * 2.2)
        mix[base + j] += Math.sin(2 * Math.PI * freq * (j / SR)) * env * 0.042
      }
    }
  }
}

/**
 * Synthesize dialogue lines with Edge TTS, build a loudnormed WAV mix,
 * and return frame-accurate audio-gated viseme tracks + SRT + timeline metadata.
 */
export async function buildDialogueAudio({
  dialogue = [],
  duration = 12,
  fps = 24,
  ambience = 'quiet',
  cwd,
  signal,
  allowNetwork = true,
}) {
  const totalSamples = Math.max(1, Math.round(duration * SR))
  const totalFrames = Math.max(1, Math.round(duration * fps))
  const mix = new Float32Array(totalSamples)
  const tracks = {}
  const envelopes = {}
  const lines = []

  addProceduralAmbience(mix, duration, ambience)

  for (let idx = 0; idx < dialogue.length; idx++) {
    const ln = dialogue[idx]
    const id = ln.id || `L${idx + 1}`
    const voice = ln.voice || 'tr-TR-EmelNeural'
    const rate = ln.rate || '+0%'
    const pitch = ln.pitch || '+0Hz'
    const start = Math.max(0, Number(ln.start ?? ln.t0 ?? 0))

    let samples
    if (ln.wavPath && fs.existsSync(ln.wavPath)) {
      const normWav = path.join(cwd, `${id}_in.wav`)
      await ff(['-i', ln.wavPath, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', normWav], { cwd, signal })
      samples = readMonoPcm16(normWav)
    } else if (allowNetwork && process.env.MEDIA_OFFLINE !== '1') {
      const mp3 = path.join(cwd, `${id}.mp3`)
      const wav = path.join(cwd, `${id}.wav`)
      await run('edge', [
        '--voice', voice,
        `--rate=${rate}`,
        `--pitch=${pitch}`,
        '--text', ln.text,
        '--write-media', mp3,
      ], { cwd, signal })
      await ff(['-i', mp3, '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le', wav], { cwd, signal })
      samples = readMonoPcm16(wav)
    } else {
      const estDur = Math.max(0.8, ln.text.length * 0.065)
      samples = new Float32Array(Math.round(estDur * SR))
    }

    const analysis = analyzeSpeechSignal(samples, ln.text, fps)
    const s0 = Math.round(start * SR)
    for (let i = 0; i < samples.length && s0 + i < totalSamples; i++) {
      // Gently duck ambience under voice
      mix[s0 + i] = mix[s0 + i] * 0.45 + samples[i] * 0.92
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
      end: Number(Math.min(duration - 0.05, start + analysis.duration).toFixed(3)),
      duration: Number(analysis.duration.toFixed(3)),
      trackKey,
      cues: analysis.cues,
      style: ln.style || 'calm',
    })
  }

  const rawWav = path.join(cwd, 'mix_raw.wav')
  const finalWav = path.join(cwd, 'mix.wav')
  writeMonoPcm16(rawWav, mix)
  await ff([
    '-i', rawWav,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-ar', String(SR), '-ac', '1',
    finalWav,
  ], { cwd, signal })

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

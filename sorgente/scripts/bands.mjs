// Esegui con node scripts/bands.mjs. Richiede ffmpeg nel PATH o nella variabile FFMPEG.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const rate = 24000
const step = rate / 30

// Un filtro passa-banda del secondo ordine per ogni ottava, fattore Q pari a sqrt(2).
function octave(samples, frequency) {
  const w = 2 * Math.PI * frequency / rate
  const alpha = Math.sin(w) / (2 * Math.SQRT2)
  const b = alpha / (1 + alpha)
  const a1 = 2 * Math.cos(w) / (1 + alpha)
  const a2 = (1 - alpha) / (1 + alpha)
  const levels = []
  let y1 = 0, y2 = 0, power = 0
  for (let i = 0; i < samples.length; i++) {
    const y = b * (samples[i] - (samples[i - 2] ?? 0)) + a1 * y1 - a2 * y2
    y2 = y1
    y1 = y
    power += y * y
    if ((i + 1) % step === 0 || i === samples.length - 1) {
      levels.push(Math.sqrt(power / step))
      power = 0
    }
  }
  return levels
}

function percentile(values, q) {
  return [...values].sort((a, b) => a - b)[Math.floor(q * (values.length - 1))]
}

const byte = n => Math.round(255 * Math.max(0, Math.min(1, n)))

// La scala relativa per traccia evita che il master più forte domini le altre demo.
function envelope(bands) {
  const levels = bands[0].map((_, i) => Math.hypot(...bands.map(b => b[i])))
  const floor = percentile(levels, 0.06) * 0.94
  const peak = percentile(levels, 0.99)
  let previous = 0
  return levels.map(value => {
    const level = Math.max(0, (value - floor) / Math.max(1e-8, peak - floor))
    previous = Math.max(level ** 0.8, previous * 0.58)
    return byte(previous)
  })
}

function analyse(index) {
  const file = fileURLToPath(new URL('../public/audio/supercastle-' + index + '.mp3', import.meta.url))
  const raw = execFileSync(process.env.FFMPEG || 'ffmpeg', [
    '-v', 'error', '-nostdin', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-',
  ], { maxBuffer: 16 * 1024 * 1024 })
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const octaves = [40, 80, 160, 320, 640, 1280, 2560, 5120, 9000].map(hz => octave(pcm, hz))
  const bass = envelope(octaves.slice(0, 3))
  const mid = envelope(octaves.slice(3, 6))
  const high = envelope(octaves.slice(6))

  // Solo i fronti di salita rispetto ai 100 ms precedenti danno un impulso.
  const scales = octaves.map(o => Math.max(1e-8, percentile(o, 0.98)))
  const flux = bass.map((_, i) => Math.hypot(...octaves.map((o, j) => {
    const past = Math.max(o[i - 1] ?? 0, o[i - 2] ?? 0, o[i - 3] ?? 0)
    return Math.max(0, o[i] - past) / scales[j]
  })))
  const gate = percentile(flux, 0.55)
  const peak = percentile(flux, 0.99)
  let pulse = 0
  return bass.map((value, i) => {
    pulse = Math.max((flux[i] - gate) / Math.max(1e-8, peak - gate), pulse * 0.45)
    return [value, mid[i], high[i], byte(pulse)]
  })
}

const tracks = [1, 2, 3, 4].map(analyse)
writeFileSync(new URL('../src/home/bands.json', import.meta.url), JSON.stringify(tracks) + '\n')

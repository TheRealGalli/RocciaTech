import bands from './bands.json'
import profiles from './vision.json'
import type { Pulse } from './material'

// A shared wake-up for visible surfaces. Scroll and the player are the only
// continuous inputs. No polling of the models while the page is at rest.
const surfaces = new Set<() => void>()
export function invalidate() {
  surfaces.forEach((schedule) => schedule())
}
export function observeSurface(paint: (time: number) => void, interval: () => number) {
  let id = 0,
    last = -Infinity
  function frame(time: number) {
    id = 0
    if (time - last < interval()) return schedule()
    last = time
    paint(time)
  }
  function schedule() {
    if (!id && !document.hidden) id = requestAnimationFrame(frame)
  }
  surfaces.add(schedule)
  document.addEventListener('visibilitychange', schedule)
  return {
    schedule,
    dispose() {
      surfaces.delete(schedule)
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', schedule)
    },
  }
}

// Values from particle_catalog / particles. Same delayed displacement and
// 96 ms return as Roccia Vision's model world. The website has the four final
// mixes, so attacks and bands are estimates from each clip, not isolated stems.
export { address, resolution } from './prepare'
import { resolution } from './prepare'

// RMS windows are 1/30 s wide. Filter each whole take once with symmetric
// kernels so scrubbing, layer delays and changes of frame rate stay in sync.
// The onset channel keeps 82% of its centre sample for a crisp attack.
const fps = 30
const kernels = [
  [0.17, 0.03],
  [0.21, 0.05],
  [0.22, 0.065],
  [0.08, 0.01],
]
const envelopes = bands.map((take) => {
  const size = take.length
  // Pads at the head and tail ease the first wave in from silence.
  const table = new Float32Array((size + 1) * 16)
  const values = new Float32Array(size + 2)
  const slopes = new Float32Array(size + 2)
  kernels.forEach(([near, far], band) => {
    const read = (i: number) => take[Math.min(size - 1, Math.max(i, 0))][band] / 255
    for (let i = 0; i < size; i++) {
      values[i + 1] =
        (1 - 2 * (near + far)) * read(i) +
        near * (read(i - 1) + read(i + 1)) +
        far * (read(i - 2) + read(i + 2))
    }
    values[size + 1] = values[size]
    // Monotone cubic Hermite keeps peaks in range and joins velocities at the knots.
    for (let i = 1; i <= size; i++) {
      const left = values[i] - values[i - 1],
        right = values[i + 1] - values[i]
      slopes[i] = left * right > 0 ? (2 * left * right) / (left + right) : 0
    }
    for (let i = 0; i <= size; i++) {
      const k = i * 16 + band * 4
      const delta = values[i + 1] - values[i]
      table[k] = values[i]
      table[k + 1] = slopes[i]
      table[k + 2] = 3 * delta - 2 * slopes[i] - slopes[i + 1]
      table[k + 3] = slopes[i] + slopes[i + 1] - 2 * delta
    }
  })
  return table
})

function sample(table: Float32Array, at: number, band: number) {
  // A window represents its midpoint. The initial half window rises from zero.
  if (at <= 0) return 0
  const x = at < 0.5 ? at * 2 : at + 0.5
  const i = Math.floor(x),
    k = i * 16 + band * 4,
    u = x - i
  if (k >= table.length) return 0
  return ((table[k + 3] * u + table[k + 2]) * u + table[k + 1]) * u + table[k]
}

export function pulseAt(mode: number, clock: number): Pulse {
  const table = envelopes[mode],
    t = clock * fps
  return {
    bass: sample(table, t, 0),
    mid: sample(table, t, 1),
    high: sample(table, t, 2),
    attack: sample(table, t, 3),
    clock,
  }
}

// The four arrangements excite the same surface differently. Travel
// speed, rebound and echoes are sampled per delay bin, not per vertex.
const response = [
  { speed: 0.95, rebound: 0.11, decay: 0.53, attack: 0.72 }, // dub
  { speed: 1.48, rebound: 0.065, decay: 0.69, attack: 0.94 }, // hard techno
  { speed: 1.1, rebound: 0.078, decay: 0.64, attack: 0.81 }, // metal
  { speed: 0.73, rebound: 0.155, decay: 0.43, attack: 0.46 }, // cinematic
]
export function lensRelease(mode: number, s: Pulse, scatter: number) {
  const excitation =
    mode === 0
      ? 0.31 * s.bass + 0.17 * s.mid
      : mode === 1
        ? 0.48 * s.attack + 0.18 * s.bass
        : mode === 2
          ? 0.4 * s.high + 0.22 * s.mid
          : 0.37 * s.mid + 0.19 * s.bass
  return scatter + (1 - scatter) * Math.min(0.62, excitation)
}

// A short strip of travelling energy, sampled once per frame then shared by
// every point. Absolute timestamps make seeking and switching mixes reversible.
export function makeResonance() {
  const values = new Float32Array(resolution * 4)
  return (shape: keyof typeof profiles, mode: number, s: Pulse, layered = false) => {
    if (!s.clock && !s.bass && !s.attack && !s.mid && !s.high) return values.fill(0)
    const { wave, waveSpeed, waveTrack, voice, groove } = profiles[shape]
    const cfg = profiles[shape]
    const frames = envelopes[mode]
    const { speed, rebound, decay, attack } = response[mode]
    const delay = (fps * 450) / (waveSpeed * speed * (resolution - 1))
    const attackWeight = waveTrack === 1 ? attack * 0.52 : attack
    const recoil = rebound * fps
    const sampleTrack = (track: number, at: number) => {
      if (track === 0) return attack * sample(frames, at, 3) + (1 - attack) * sample(frames, at, 0)
      if (track === 1) return sample(frames, at, 0)
      if (track === 2) return sample(frames, at, 1)
      if (track === 3) return 0.66 * sample(frames, at, 2) + 0.34 * sample(frames, at, 3)
      return sample(frames, at, 3)
    }
    const push = (track: number, t: number) =>
      wave * (sampleTrack(track, t) - decay * sampleTrack(track, t - recoil))
    const impulse = (t: number) =>
      wave * (attackWeight * sample(frames, t, 3) + (1 - attackWeight) * sample(frames, t, 0))
    for (let i = 0; i < resolution; i++) {
      const t = fps * s.clock - delay * i * (layered ? 2 : 1)
      const j = i * 4
      if (layered) {
        values[j] = push(cfg.waveTrack, t)
        values[j + 1] = push(cfg.innerTrack, t)
        values[j + 2] = push(cfg.trailTrack, t)
        values[j + 3] = sample(frames, t, 1) + groove * sample(frames, t, 2)
      } else {
        const head = impulse(t)
        const mid = sample(frames, t, 1)
        const high = sample(frames, t, 2)
        values[j] = head - decay * impulse(t - recoil)
        values[j + 1] = head + voice * mid
        values[j + 2] = high * (0.32 + head) + 0.65 * impulse(t - 1.5)
        values[j + 3] = mid + groove * high
      }
      // A dotted eighth echo at 136 BPM, a reflected treble front,
      // or a slower swell. Hard techno keeps the direct attack.
      if (mode === 0) {
        const echo = impulse(t - (fps * 45) / 136)
        values[j] = 0.87 * values[j] + 0.23 * echo
        values[j + 1] = 0.9 * values[j + 1] + 0.17 * echo
      } else if (mode === 2) {
        const reflected = sample(frames, fps * s.clock - delay * (resolution - 1 - i), 2)
        values[j] += 0.21 * (reflected - sample(frames, t, 2))
        values[j + 2] = 0.79 * values[j + 2] + 0.32 * reflected
      } else if (mode === 3) {
        const swell = sample(frames, t - 0.16 * fps, 1)
        values[j] = 0.72 * values[j] + 0.22 * swell
        values[j + 1] = 0.8 * values[j + 1] + 0.21 * swell
      }
    }
    return values
  }
}

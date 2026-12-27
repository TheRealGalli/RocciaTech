import type { Form } from './flight'
import profiles from './vision.json'
const { cos, max, abs, sqrt } = Math
export const resolution = 128
export const address = (distance: number) =>
  4 * Math.min(resolution - 1, Math.max(0, Math.round(distance * (resolution - 1))))

// Pair neighbouring points in two models before flying them. Each model
// unwraps to a strip. In one column the second coordinate runs bottom to
// top. Alternating it avoids discontinuities at the edges of the columns.
function order(name: Form, rows: Float32Array) {
  const n = rows.length / 8
  const columns = 256
  const bins = new Uint32Array(columns + 1)
  const ids = new Uint32Array(n)
  const keys = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    const j = i * 8,
      x = rows[j],
      y = rows[j + 1],
      z = rows[j + 2]
    const disc = name === 'vinile'
    const u = name === 'occhiali' ? x * 0.5 + 0.5 : 0.5 + Math.atan2(x, disc ? y : z) / (2 * Math.PI)
    const v = disc ? Math.hypot(x, y) : 0.5 + y * 0.5
    const c = Math.min(columns - 1, Math.floor(u * columns))
    const row = Math.min(255, Math.max(0, Math.floor(v * 255)))
    keys[i] = c * 256 + (c % 2 ? 255 - row : row)
    bins[c + 1]++
  }
  for (let c = 1; c <= columns; c++) bins[c] += bins[c - 1]
  const cursor = bins.slice()
  for (let i = 0; i < n; i++) ids[cursor[keys[i] >>> 8]++] = i
  // Small independent buckets avoid a full comparison sort on the main thread.
  const hist = new Uint32Array(256)
  const ordered = new Float32Array(rows.length)
  for (let c = 0; c < columns; c++) {
    hist.fill(0)
    for (let p = bins[c]; p < bins[c + 1]; p++) hist[keys[ids[p]] & 255]++
    let at = bins[c]
    for (let j = 0; j < 256; j++) {
      const freq = hist[j]
      hist[j] = at
      at += freq
    }
    for (let p = bins[c]; p < bins[c + 1]; p++) {
      const i = ids[p],
        dest = hist[keys[i] & 255]++ * 8
      for (let k = 0; k < 8; k++) ordered[dest + k] = rows[i * 8 + k]
    }
  }
  return ordered
}
// All shots share one pool of addresses. Source rows never get reshuffled
// during playback. Distance, layer membership and delay are material properties.
export function unpack(name: Form, data: Uint16Array) {
  const n = data.length / 4
  const rows = new Float32Array(n * 8)
  const cfg = profiles[name]
  let seed = 846763
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < n; i++) {
    const k = i * 4,
      j = i * 8,
      x = data[k] / 32767.5 - 1,
      y = data[k + 1] / 32767.5 - 1,
      z = data[k + 2] / 32767.5 - 1
    const part = data[k + 3] >> 8
    let light = (data[k + 3] & 255) / 255
    const r = next(),
      v = next()
    const layer = r < cfg.innerShare ? -1 : r >= 1 - cfg.trailShare ? 1 : 0
    let path = 0.5 + 0.4 * y + 0.1 * x
    if (name === 'vinile') {
      path = sqrt(x * x + y * y)
      if (part === 2) {
        const band = max(0, cos(148 * path))
        light *= 0.19 + 1.4 * abs((x * x - y * y) / (path * path + 0.001)) ** 10 + 1.7 * band ** 5
      } else if (part === 1) light *= path < 0.047 ? 0 : path < 0.052 || path > 0.239 ? 1.7 : 0.4
    }
    if (name === 'citta') path = sqrt(x * x + z * z)
    if (name === 'rete') path = 0.5 + 0.52 * y + 0.13 * x
    if (name === 'occhiali') path = 0.465 * abs(x) + 0.31 * (0.91 - z) + 0.052 * abs(y)
    const delay =
      cfg.lag *
      ((layer < 0 ? 0.24 + 0.19 * v : layer > 0 ? 0.51 + 0.38 * v : 0.1) + 0.08 * ((part * 0.61) % 1))
    rows[j] = x
    rows[j + 1] = y
    rows[j + 2] = z
    rows[j + 3] = part
    rows[j + 4] = light
    // The azimuth is fixed in object space. Compute it once in the worker.
    rows[j + 5] = name === 'corona' ? Math.atan2(x, z) : path
    rows[j + 6] = layer
    rows[j + 7] = address((path + (delay * cfg.waveSpeed) / 450) * 0.5)
  }
  return { name, rows: order(name, rows), n }
}

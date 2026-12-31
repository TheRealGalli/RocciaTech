import type { unpack } from './prepare'
import { createSoftware } from './software'
import { guide, passage } from './transport'
import { dolce, tratto } from '../roccia'
import { lensRelease, makeResonance } from './resonance'
import { neutral } from './movement'
import { weaves, tones, type Pulse } from './material'
import profiles from './vision.json'

// Extra room for the released grains outside the original projection.
export const overscan = 1.12
export const forms = ['corona', 'vinile', 'citta', 'rete', 'occhiali'] as const
export type Form = (typeof forms)[number]
export type Pose = {
  blur?: number
  arrival?: number
  p: number
  bridge: number
  optics?: { yaw: number; pitch: number; scatter: number }
}
const { PI, cos, sin, min, max, abs, sqrt } = Math
const span = (t: number, a: number, b: number) => dolce(tratto(t, a, b))
const mix = (x: number, y: number, t: number) => x + (y - x) * t

type Source = ReturnType<typeof unpack>
export type Sources = Partial<Record<Form, Source>>

export function camera(name: Form, p: number, motion = neutral) {
  const crown = name === 'corona',
    disc = name === 'vinile',
    city = name === 'citta',
    net = name === 'rete'
  const h = p + 2.25
  let yaw = crown
    ? 0.15 + 3.83 * h
    : disc
      ? 0.71 + 0.85 * (p - 0.12)
      : city
        ? 0.2 + 3.12 * (p - 1.28)
        : net
          ? 0.17 + 3.9 * (p - 2.36)
          : 0.745 - 0.52 * (1 - span(p, 3.19, 3.55))
  let tilt = crown
    ? 0.11 + 0.27 * sin(h * 2.96)
    : disc
      ? 0.34 + 0.69 * (p - 0.12)
      : city
        ? 0.25 + 0.15 * (p - 1.28)
        : net
          ? 0.29 + 0.1 * sin(p * 6)
          : 0.393
  let roll = crown ? -0.085 - 0.12 * sin(h * 4) : disc ? -0.35 + 0.48 * p : net ? 0.21 : city ? 0 : 0.07
  yaw += motion.yaw * (net ? 1.65 : city ? 0.74 : disc ? 0.34 : 1.18)
  tilt += motion.nod * (net ? 1.3 : city ? 0.46 : 0.8)
  roll += motion.bank * (city ? 0.14 : crown ? 0.66 : 1)
  const cx = cos(yaw),
    sx = sin(yaw),
    cy = cos(tilt),
    sy = sin(tilt),
    cr = cos(roll),
    sr = sin(roll)
  const release = crown
    ? span(h, 0.03, 0.62) * (1 - span(h, 0.66, 1.22))
    : disc
      ? span(p, 0.13, 0.49)
      : city
        ? span(p, 0.99, 1.58)
        : net
          ? span(p, 2.34, 2.73)
          : 0
  const f = crown
    ? 0.435 - 0.058 * release
    : disc
      ? 0.405
      : city
        ? 0.375
        : net
          ? 0.451 - 0.047 * release
          : 0.37
  return { yaw, cx, sx, cy, sy, cr, sr, release, f }
}
export function shotAt(sources: Sources, pose: Pose) {
  const { p, bridge } = pose
  const stage = p < -0.035 ? 0 : p < 1.12 ? 1 : p < 2.22 ? 2 : 3
  const start = [-0.95, 0.52, 1.61, 2.69][stage],
    end = [-0.035, 1.12, 2.22, 3.27][stage]
  const target = sources[forms[stage + 1]],
    current = sources[forms[stage]]
  if (stage === 3 && p >= 3.27 && target) return { stage, t: 1, p, current: target, target }
  const t = target ? (stage === 0 ? bridge : span(p, start, end)) : 0
  return { stage, t, p, current, target }
}
// Positions and incident light are evaluated before perspective. Layer
// release works on a silent frame as well, using a moving front in object space.
function project(
  source: Source,
  p: number,
  out: Float32Array,
  s: Pulse,
  mode: number,
  field: Float32Array,
  count: number,
) {
  const { rows, n, name } = source
  const crown = name === 'corona',
    disc = name === 'vinile',
    city = name === 'citta',
    net = name === 'rete'
  const cfg = profiles[name],
    tone = tones[mode].core
  const { cx, sx, cy, sy, cr, sr, release, f } = camera(name, p, s.motion)
  const spin = s.motion?.spin ?? 0, c = cos(spin), sn = sin(spin)
  for (let i = 0; i < count; i++) {
    const j = Math.floor((i * n) / count) * 8,
      k = i * 7
    let x = rows[j],
      y = rows[j + 1],
      z = rows[j + 2]
    const part = rows[j + 3],
      path = rows[j + 5],
      layer = rows[j + 6],
      index = rows[j + 7]
    // Pressure and travel follow the surface. The per-row stratum only
    // modulates reflected light so neighbouring points always stay joined.
    const d =
      layer < 0
        ? cfg.inner * field[index + 1]
        : layer > 0
          ? cfg.trail * field[index + 2]
          : cfg.surface * field[index]
    const az = path
    const distance = crown ? 0.46 + 0.19 * sin(az) + 0.28 * y + 0.04 * cos(3 * az) : path
    const at = min(0.999, max(0, distance * 0.5)) * (field.length / 4 - 1)
    const ix = Math.floor(at) * 4,
      frac = at - ix * 0.25
    const bass = cfg.inner * mix(field[ix + 1], field[ix + 5], frac)
    const hit = cfg.surface * mix(field[ix], field[ix + 4], frac)
    const air = cfg.trail * mix(field[ix + 2], field[ix + 6], frac)
    const pulse = 0.57 * bass + hit + 0.22 * air
    const strength = abs(pulse)
    let intensity = rows[j + 4] * (0.88 + 0.34 * abs(d) + 0.21 * field[index + 3] + 0.91 * strength)
    let red = tone[0] + 0.08,
      green = tone[1] + 0.065,
      blue = tone[2] + 0.045
    let tint = 0,
      twist = 0
    if (crown) {
      const jewel = part === 2 || part === 4
      const crest = span(y, -0.43, 0.5)
      const wave = sin(3 * az + p * 5 + y * 2)
      const pressure = 0.095 * pulse + 0.035 * bass
      const scale = 1 + pressure + release * (0.038 * wave + 0.034 * crest)
      x *= scale
      z *= scale
      y += 0.083 * pulse + 0.037 * crest * air + 0.048 * release * wave
      twist = cfg.curl * (0.14 * release * (crest - 0.36) + 0.12 * pulse)
      twist += 0.065 * air * sin(weaves[mode][0] * az - s.clock * weaves[mode][1])
      let drift = 0
      if (layer > 0 && !jewel) {
        const seed = ((j / 8) * 0.618034) % 1,
          lane = seed < 0.5 ? -1 : 1,
          phase = (seed * 2) % 1
        const lift = release + (1 - release) * min(0.32, 0.33 * abs(d) + 0.28 * strength)
        drift = lift * (0.18 + 0.82 * span(phase, 0.03, 0.46))
        twist += drift * lane * (0.52 + 0.22 * phase)
        const theta = 2 * (az - twist) + lane * 1.52 + p * 4.2 + 0.14 * weaves[mode][1] * s.clock
        const radius = 1.032 + 0.046 * cos(theta) + 0.031 * (phase - 0.5)
        const stretch = mix(1, radius / max(0.001, sqrt(x * x + z * z)), drift)
        x *= stretch
        z *= stretch
        y = mix(y, 0.32 * sin(theta) + 0.112 * lane + 0.047 * y + 0.045 * (phase - 0.5), drift)
      }
      const rim = max(0, cos(5 * az + 2 * y + p * 8))
      intensity *= 0.78 + 0.68 * rim ** 8
      if (jewel) {
        red = 1
        green = part === 4 ? 0.51 : 0.001
        blue = part === 4 ? 0.64 : 0.018
        intensity *= 1.53 + 0.67 * abs(air)
      } else if (part === 1 || part === 5) {
        red = 0.64
        green = 0.13
        blue = 0.012
        tint = 0.13 + 0.09 * release
        intensity *= 0.57
      } else {
        red = 1
        green = part === 3 ? 0.56 : 0.31
        blue = part === 3 ? 0.145 : 0.036
        tint = (part === 3 ? 0.055 : 0.115) * (0.54 + release + strength)
      }
      if (drift) {
        red = mix(red, 1, drift * 0.76)
        green = mix(green, 0.51, drift * 0.76)
        blue = mix(blue, 0.115, drift * 0.76)
        tint *= 1 - drift * 0.76
        intensity += drift * 0.16
      }
    } else if (disc) {
      if (part === 2) {
        const edge = span(path, 0.259, 0.35) * (1 - span(path, 0.825, 0.915))
        const ring = sin(31 * path - 7 * p)
        const spectrum = mix(field[ix + 3], field[ix + 7], frac)
        const flex =
          edge *
          (0.21 * pulse +
            0.07 * bass +
            0.021 * spectrum * sin(148 * path) +
            release * (0.092 * ring + 0.028 * cfg.curl))
        z += flex
        x *= 1 + 0.11 * flex
        y *= 1 + 0.11 * flex
        intensity *= 1.04 + 1.5 * abs(flex)
      } else {
        red = 1
        green = 0.69
        blue = 0.34
        tint = 0.29
      }
      intensity *= 1.33
    } else if (city) {
      const top = max(0, y + 0.22)
      const lift = 0.062 * pulse + 0.054 * release * sin(path * 10 - p * 6)
      const level = 0.19 * bass + 0.18 * hit + 0.12 * air
      y += lift + top * (level + 0.16 * release * (1 - path))
      const split = release * span(path, 0.1, 0.67)
      x *= 1 + 0.18 * split
      z *= 1 + 0.18 * split
      const shear = cfg.curl * (0.08 * split + 0.086 * pulse * top)
      const old = x
      x += shear * z
      z -= shear * old
      if (part === 0) {
        red = 0.27
        green = 0.44
        blue = 0.74
        tint = 0.22
      }
      if (part >= 5) {
        red = 1
        green = 0.65
        blue = 0.24
        tint = 0.31
      }
      intensity *= 1.18 + 0.8 * max(0, cos((y + 0.22) * 13 - s.clock * 6)) * strength
    } else if (net) {
      const route = part === 3 ? span(sqrt(x * x + y * y + z * z), 0.72, 0.96) : 0
      const lat = y
      const surge = 0.146 * pulse + 0.051 * bass + 0.035 * air
      const spacing = release * (0.071 + 0.05 * cos(lat * 10 + p * 4))
      const scale = 1 + surge + spacing + route * (0.111 * release + 0.062 * air)
      x *= scale
      z *= scale
      y = y * scale + 0.063 * release * lat
      twist = cfg.curl * (0.43 * release * lat + 0.13 * pulse)
      if (part >= 2) {
        red = 1
        green = 0.47
        blue = 0.085
        tint = 0.42
      } else {
        red = 0.035
        green = 0.53
        blue = 1
        tint = (part === 0 ? 0.09 : 0.26) * (0.82 + strength)
        intensity *= (part === 0 ? 2.45 : 1.55) * (1 + 0.4 * abs(air))
      }
    } else {
      red = 0.34
      green = 0.66
      blue = 1
      intensity *= part === 0 ? 0.45 : 1.42
    }
    if (twist) {
      const old = x,
        c = cos(twist),
        t = sin(twist)
      x = x * c - z * t
      z = z * c + old * t
    }
    if (net && part >= 2)
      intensity *= 1.03 + 2 * max(0, sin(path * 17 + x * 4 + z * 2 - p * 15 - s.clock * 4)) ** 12
    red = mix(red, tone[0], tint)
    green = mix(green, tone[1], tint)
    blue = mix(blue, tone[2], tint)
    if (disc) {
      const px = x
      x = c * px - sn * y
      y = sn * px + c * y
    }
    const X = x * cx - z * sx,
      Z = z * cx + x * sx,
      Y = y * cy - Z * sy,
      depth = Z * cy + y * sy
    const size = f / (1 - depth * 0.164)
    out[k] = size * (X * cr - Y * sr) - (name === 'occhiali' ? 0.03 : 0)
    out[k + 1] = -size * (Y * cr + X * sr) - (name === 'occhiali' ? 0.048 : 0)
    out[k + 2] = depth
    out[k + 3] = red
    out[k + 4] = green
    out[k + 5] = blue
    out[k + 6] = intensity * (1 + 0.46 * depth) * (layer === 1 ? 1 + abs(d) * 1.2 : 1)
  }
}

export function flight(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const mobile = innerWidth < 761
  const w = (canvas.width = canvas.height = mobile ? 490 : 780)
  const frame = ctx.createImageData(w, w),
    rgba = frame.data,
    clear = new Uint32Array(rgba.buffer)
  const depth = new Float32Array(w * w)
  let optics: ReturnType<typeof createSoftware> | undefined
  const capacity = mobile ? 38000 : 66000
  const src = new Float32Array(capacity * 7),
    dest = new Float32Array(capacity * 7)
  const resonance = makeResonance()
  const small = document.createElement('canvas')
  small.width = small.height = Math.round(w / 8)
  const glow = small.getContext('2d')!
  function stamp(q: number, z: number, r: number, g: number, b: number, a: number) {
    const j = q * 4
    if (z < depth[q] - 0.045) return
    if (z > depth[q] + 0.045) {
      rgba[j] = rgba[j + 1] = rgba[j + 2] = 0
      depth[q] = z
    }
    rgba[j + 3] = 255
    rgba[j] += r * a * (255 - rgba[j])
    rgba[j + 1] += g * a * (255 - rgba[j + 1])
    rgba[j + 2] += b * a * (255 - rgba[j + 2])
  }
  return (sources: Sources, pose: Pose, s: Pulse, mode: number) => {
    const { stage, t, p, current, target } = shotAt(sources, pose)
    if (!current) return false
    const n = min(capacity, Math.max(current.n, t > 0 && target ? target.n : 0))
    // When every column sits on the connecting strip the bounds are
    // both 1, so neither of the expensive endpoint projections contributes.
    const onStrip = passage(t, 1) >= 0.31 && passage(t, 0) <= 0.69
    if (!onStrip && t < 1) project(current, p, src, s, mode, resonance(current.name, mode, s, true), n)
    if (!onStrip && t > 0 && target) {
      if (target.name === 'occhiali') {
        optics ??= createSoftware(canvas, 'occhiali', new ArrayBuffer(0), { rows: target.rows, count: n })
        optics.draw(
          pose.optics?.yaw ?? 0,
          pose.optics?.pitch ?? 0,
          mode,
          s,
          lensRelease(mode, s, pose.optics?.scatter ?? 0),
          t === 1 ? src : dest,
        )
      } else project(target, p, dest, s, mode, resonance(target.name, mode, s, true), n)
    }
    clear.fill(0)
    depth.fill(-4)
    const pixels = mix(current.n > 145000 ? 1.38 : 2.1, target && target.n > 145000 ? 1.38 : 2.1, t)
    const path = new Float32Array(3)

    for (let i = 0; i < n; i++) {
      const j = i * 7
      let x = src[j],
        y = src[j + 1],
        z = src[j + 2],
        r = src[j + 3],
        g = src[j + 4],
        b = src[j + 5],
        L = src[j + 6]
      if (t > 0 && t < 1 && target) {
        const progress = (i + 0.5) / n
        const u = passage(t, progress)
        const v = 1 - abs(((progress * 256 + 1.06 * ((i * 0.618034) % 1)) % 2) - 1)
        const bound = span(u, 0.0, 0.31) * (1 - span(u, 0.69, 1))
        guide(path, stage, progress, v, t, s.bass, s.clock)
        x = mix(mix(x, dest[j], u), path[0], bound)
        y = mix(mix(y, dest[j + 1], u), path[1], bound)
        z = mix(mix(z, dest[j + 2], u), path[2], bound)
        const gold = 0.5 + 0.5 * cos(PI * v)
        const tint = tones[mode].core
        r = mix(
          mix(r, dest[j + 3], u),
          mix(
            stage === 0 ? 1 : stage === 1 ? tint[0] : 0.042,
            stage === 0 ? tint[0] : stage === 3 ? 0.51 : 1,
            gold,
          ),
          bound,
        )
        g = mix(
          mix(g, dest[j + 4], u),
          mix(
            stage === 0 ? 0.35 : stage === 1 ? tint[1] : 0.52,
            stage === 0 ? tint[1] : stage === 3 ? 0.81 : 0.35,
            gold,
          ),
          bound,
        )
        b = mix(
          mix(b, dest[j + 5], u),
          mix(
            stage === 0 ? 0.043 : stage === 1 ? tint[2] : 1,
            stage === 0 ? tint[2] : stage === 3 ? 1 : 0.043,
            gold,
          ),
          bound,
        )
        L = mix(
          mix(L, dest[j + 6], u),
          (stage === 0 || stage === 3 ? 0.32 : 0.57) * (0.76 + 0.26 * gold + 0.18 * s.high),
          bound,
        )
      }
      if (pose.arrival) {
        const u = dolce(pose.arrival)
        const a = 2 * PI * ((i + 0.5) / n - 0.5) + 0.15 + u * 2
        const radius = 0.31 - 0.16 * y
        x = mix(x, radius * sin(a), u)
        y = mix(y, -0.08 - 0.085 * sin(2 * a) + 0.54 * y - 0.14 * cos(a), u)
        z = mix(z, 2 * radius * cos(a), u)
        const tint = tones[mode].core
        r = mix(r, 0.26 + 0.73 * tint[0], u)
        g = mix(g, 0.11 + 0.73 * tint[1], u)
        b = mix(b, 0.02 + 0.73 * tint[2], u)
        L = mix(L, 0.44, u) * (1 - span(u, 0.42, 0.995))
      }
      const px = w * (0.5 + x / overscan),
        py = w * (0.5 + y / overscan)
      if (px < 2 || px >= w - 2 || py < 2 || py >= w - 2 || L < 0.008) continue
      const a = px | 0,
        c = py | 0,
        idx = c * w + a,
        dx = px - a,
        dy = py - c
      const edge = min(1, (0.5 - max(abs(x), abs(y)) / overscan) * 15)
      const power = min(1.75, pixels * L * edge)
      stamp(idx, z, r, g, b, power * (1 - dx) * (1 - dy))
      stamp(idx + 1, z, r, g, b, power * dx * (1 - dy))
      stamp(idx + w, z, r, g, b, power * (1 - dx) * dy)
      stamp(idx + w + 1, z, r, g, b, power * dx * dy)
    }
    ctx.putImageData(frame, 0, 0)
    glow.clearRect(0, 0, small.width, small.height)
    glow.drawImage(canvas, 0, 0, small.width, small.height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.48 + 0.15 * s.high
    ctx.drawImage(small, 0, 0, w, w)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    return true
  }
}

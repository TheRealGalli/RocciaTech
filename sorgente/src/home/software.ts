import { address, makeResonance } from './resonance'
import { tones, weaves, type Model, type Pulse } from './material'

const { sin, cos, min, max, abs, exp, floor } = Math
function smooth(x: number) {
  x = min(1, max(0, x))
  return x * x * (3 - 2 * x)
}
const padDelay = address(0.08)

// Same coordinates and pivots as material.ts. A separate small raster keeps
// the number of pixel operations independent of the display's pixel ratio.
export function createSoftware(
  canvas: HTMLCanvasElement,
  model: Model,
  bytes: ArrayBuffer,
  ordered?: { rows: Float32Array; count: number },
) {
  const phones = model === 'cuffie'
  const output = canvas.getContext('2d', { alpha: true })
  if (!output || (!ordered && (!bytes.byteLength || bytes.byteLength % 8)))
    throw Error('Modello 3D non disponibile')
  const ctx = output
  const w = 640,
    h = phones ? w : Math.round(w / 1.52)
  function raster(width: number, height: number) {
    const node = document.createElement('canvas')
    node.width = width
    node.height = height
    return node.getContext('2d', { alpha: true })!
  }
  const screen = raster(w, h),
    glow = raster((w / 6) | 0, (h / 6) | 0),
    haze = raster((w / 24) | 0, (h / 24) | 0)
  const frame = screen.createImageData(w, h),
    pixels = frame.data,
    clear = new Uint32Array(pixels.buffer)
  const depth = new Float32Array(w * h)
  const total = ordered ? ordered.rows.length / 8 : bytes.byteLength / 8,
    n = ordered?.count ?? min(total, phones ? 108000 : 79000)
  const data = new DataView(bytes),
    points = new Float32Array(n * 13),
    rgb = new Float32Array(n * 3)
  const cp = cos(0.22),
    sp = sin(0.22)
  const path = new Uint16Array(n)
  const resonance = makeResonance()
  const coords = new Float32Array(n * 4)
  const gold = new Float32Array(phones ? 0 : n)
  // Deterministic stratified sampling avoids a regular stride on grilles.
  for (let i = 0; i < n; i++) {
    const rnd = (i * 0.618034) % 1,
      k = floor(((i + (ordered ? 0 : rnd)) * total) / n) * 8,
      j = i * 13
    const read = (offset: number) =>
      ordered
        ? ordered.rows[k + offset / 2]
        : phones
          ? (data.getUint16(k + offset, true) - 32768) / 200
          : data.getUint16(k + offset, true) / 32767.5 - 1
    const x = read(0),
      y = read(2),
      z = read(4),
      code = ordered ? ordered.rows[k + 3] : data.getUint8(k + 7)
    const lum = ordered ? ordered.rows[k + 4] : data.getUint8(k + 6) / 255,
      part = phones ? code & 15 : code
    const side = phones ? (part < 8 ? 1 : -1) : Math.sign(x)
    const sub = phones && part >= 8 ? part - 6 : part
    points[j] = x
    points[j + 1] = y
    points[j + 2] = z
    points[j + 3] = sub
    points[j + 4] = side
    points[j + 5] = rnd
    points[j + 6] = phones ? -Math.log(max(1 - lum, 0.007)) : lum
    points[j + 7] = ((code >> 4) / 15) * 0.61
    // Only the two ear cushions receive the audio displacement.
    if (phones && sub === 2) {
      const px = side * x - 77,
        py = y + 52,
        local = px * cp - py * sp,
        nx = (px * sp + py * cp) / 1.1,
        ny = z,
        radius = max(0.01, Math.hypot(nx, ny))
      points[j + 8] = Math.atan2(ny, nx)
      points[j + 9] = (local + 9) / 13
      points[j + 10] = (1 - smooth((local + 10) / 13)) * smooth((radius - 20) / 11)
      points[j + 11] = nx / radius
      points[j + 12] = ny / radius
      path[i] = address(0.055 + 0.26 * (1 - nx / radius) + 0.035 * points[j + 9])
    } else if (!phones) {
      // Choose individual particles from immutable rest coordinates, as in GLSL.
      const arc = 0.465 * abs(x) + 0.31 * (0.91 - z),
        cell = (v: number) => Math.round((v + 1) * 32767.5)
      let hash = Math.imul(cell(x), 73856093) ^ Math.imul(cell(y), 19349663) ^ Math.imul(cell(z), 83492791)
      hash ^= hash >>> 16
      path[i] = address(arc)
      points[j + 7] = arc
      points[j + 8] = (sub === 0 || sub === 4 || sub === 5) && (hash & 255) < (sub === 0 ? 72 : 54) ? 1 : 0
      points[j + 9] = (hash >>> 24) & 3
      points[j + 10] = ((hash >>> 8) & 255) / 255
      points[j + 11] = smooth(abs(x) / 0.97)
      points[j + 12] = ((hash >>> 16) & 255) / 255
    }
  }
  let palette = -1
  function tint(mode: number) {
    const pigment = tones[mode]?.core ?? tones[0].core
    for (let i = 0; i < n; i++) {
      const j = i * 13,
        lum = points[j + 6],
        warm = points[j + 7],
        part = points[j + 3]
      const power = lum ** 1.3 * (part === 0 ? 0.56 : 1),
        orange = part === 2
      for (let channel = 0; channel < 3; channel++) {
        const white = channel === 0 ? 1 : channel === 1 ? 0.88 : 0.75
        const base = channel === 0 ? 0.4 + 0.56 * lum : channel === 1 ? 0.55 + 0.42 * lum : 0.72 + 0.28 * lum
        const amber = channel === 0 ? 1 : channel === 1 ? 0.32 : 0.052
        rgb[i * 3 + channel] = phones
          ? 1 - exp(-lum * (pigment[channel] * (1 - warm) + white * warm))
          : power * (orange ? amber : base)
      }
    }
    palette = mode
  }
  const stamp = (index: number, r: number, g: number, b: number, f: number) => {
    pixels[index + 3] = 255
    pixels[index] += r * f * (255 - pixels[index])
    pixels[index + 1] += g * f * (255 - pixels[index + 1])
    pixels[index + 2] += b * f * (255 - pixels[index + 2])
  }
  function draw(
    yaw: number,
    pitch: number,
    mode: number,
    signal: Pulse,
    scatter = 0,
    projected?: Float32Array,
  ) {
    if (mode !== palette) tint(mode)
    clear.fill(0)
    depth.fill(-Infinity)
    const field = resonance(model, mode, signal)
    const a = (phones ? 0.767945 : 0.745) + yaw
    const b = (phones ? -0.20944 : 0.393) + pitch
    const c = phones ? -0.401426 : 0.07
    const ca = cos(a),
      sa = sin(a),
      cb = cos(b),
      sb = sin(b),
      cc = cos(c),
      sc = sin(c)
    const flare = signal.clock > 0 ? tones[mode].core : [1, 0.29, 0.033]
    const active = signal.clock > 0,
      [frequency, speed, slope, bend] = weaves[mode],
      phase = signal.clock * speed
    const optic = phones ? 490 : 6,
      turn = smooth((1 - cos(yaw)) / 1.3),
      tilt = smooth(abs(pitch))
    const zoom = phones
      ? 0.00632 * (1 - 0.15 * turn - 0.12 * tilt)
      : 0.79 * (1 - 0.12 * turn - 0.27 * tilt) * (1 - 0.105 * scatter)
    for (let i = 0; i < n; i++) {
      const j = i * 13,
        o = i * 4,
        index = path[i],
        sub = points[j + 3],
        side = points[j + 4]
      let x = points[j],
        y = points[j + 1],
        z = points[j + 2],
        bright = phones ? 1 : 0
      if (phones) {
        if (active && sub === 2 && points[j + 10] > 0) {
          const u = points[j + 8],
            v = points[j + 9] * slope,
            flex = points[j + 10],
            nx = points[j + 11],
            ny = points[j + 12],
            ph = phase + side * 0.26,
            a = frequency * u + v - ph + bend * sin(2 * u - v + 0.36 * ph)
          let fold = sin(a)
          if (mode === 1) fold *= 1.33 - 0.33 * fold * fold
          const detail = sin(2 * a - v + (mode === 2 ? 2.6 : 0.36) * ph),
            next = index + padDelay,
            last = next + padDelay,
            push = 0.4 * (field[index] + field[next]) + 0.2 * field[last],
            head = 0.4 * (field[index + 1] + field[next + 1]) + 0.2 * field[last + 1],
            high = 0.4 * (field[index + 2] + field[next + 2]) + 0.2 * field[last + 2],
            mid = 0.4 * (field[index + 3] + field[next + 3]) + 0.2 * field[last + 3],
            pressure = 0.42 * signal.bass + 0.74 * head + 0.19 * mid,
            base = fold * pressure + 0.24 * detail * (mid + 0.22 * high),
            wave =
              mode === 0
                ? base + 0.19 * head * sin(a - 0.68 * ph)
                : mode === 1
                  ? base + 0.23 * push * cos(2 * a)
                  : mode === 2
                    ? base + 0.24 * high * sin(3 * u + ph)
                    : 0.84 * base + 0.33 * mid * sin(u - 0.58 * ph),
            offset = flex * (7.8 * wave + 4.8 * push),
            twist = flex * (4.4 * cos(a) * pressure + 1.6 * wave + 2.1 * push)
          x += side * (-cp * twist + 1.1 * sp * nx * offset)
          y += sp * twist + 1.1 * cp * nx * offset
          z += ny * offset
          bright += flex * (0.64 * max(0, wave) + 0.57 * head + 0.18 * high)
        }
        y -= 12
      } else if (active || scatter > 0) {
        const arc = points[j + 7],
          left = address(arc - 0.042),
          right = address(arc + 0.042),
          ex = 0.5 * field[index] + 0.25 * (field[left] + field[right]),
          ey = 0.5 * field[index + 1] + 0.25 * (field[left + 1] + field[right + 1]),
          ew = 0.5 * field[index + 3] + 0.25 * (field[left + 3] + field[right + 3]),
          across = points[j + 11],
          wave = (7 + 1.8 * frequency) * arc - 1.3 * phase,
          drive = 0.68 * ex + 0.21 * ey
        let bend = 0.077 * drive + 0.073 * ey * sin(wave),
          swell = 0.081 * drive + 0.032 * ew * cos(wave)
        bright = (0.18 * ey + 0.085 * ew) * (sub === 0 ? 1 : 0.47) + 0.035 * scatter
        gold[i] = 0.052 * ey
        if (active && sub === 0) {
          const field =
            mode === 0
              ? cos(17 * Math.sqrt(x * x + 1.35 ** 2 * y * y) - phase)
              : mode === 1
                ? cos(21 * (abs(x) + 0.62 * y) - 1.42 * phase)
                : mode === 2
                  ? cos(30 * y + 2.35 * sin(12 * x - phase) + 0.6 * sin(27 * x + phase))
                  : cos(16 * y + 2.65 * sin(4.5 * x - 0.68 * phase) + 1.2 * cos(3 * x + 0.41 * phase))
          const edge = (1 - smooth((abs(y) - 0.19) / 0.13)) * (1 - smooth((abs(x) - 0.8) / 0.16))
          const crest = edge * smooth((field - 0.42) / 0.58) * (0.18 + 0.34 * ey + 0.19 * ew)
          swell += edge * field * (0.022 + 0.05 * ey)
          bend += 0.065 * crest * field
          gold[i] += crest
        }
        if (scatter > 0 && points[j + 8] > 0) {
          const lens = sub === 0,
            lane = points[j + 9],
            seed = points[j + 10],
            phase = points[j + 12],
            u = lens ? min(1, abs(x) / 0.927) : min(1, max(0, 0.142 - z)),
            span = sin(Math.PI * (lens ? 0.11 + 0.89 * u : u)),
            root = lens ? 1 - smooth((u - 0.85) / 0.15) : smooth(u / 0.16) * (1 - smooth((u - 0.79) / 0.21)),
            delay = 0.21 * u + 0.14 * seed,
            flow = root * smooth((scatter - delay) / (0.9 + 0.1 * phase - delay)),
            swirl = 2 * Math.PI * phase + 4.8 * scatter + 5 * u,
            radius = (0.006 + 0.021 * seed * seed) * span,
            rotor =
              5.8 * u +
              1.4 * lane -
              2.6 * scatter +
              (0.3 + 0.23 * slope) * sin(signal.clock * speed + lane) * ey,
            height = span * (0.073 + 0.065 * (lane % 2) + 0.047 * ey + 0.058 * sin(rotor)),
            radial = span * (0.096 + 0.064 * cos(rotor) + 0.032 * ex) + radius * cos(swirl),
            tip = max(0, (u - 0.605) / 0.395),
            axis = lens ? 0.016 : 0.095 - 0.05 * u - 0.19 * tip * tip,
            edge = lens ? 0.292 - 0.12 * u ** 3 : 0.063 - 0.025 * u,
            ty = axis + (lane < 2 ? -1 : 1) * (edge + height) + radius * sin(swirl),
            tx = lens ? abs(x) : 0.919 + 0.018 * sin(Math.PI * u) - 0.134 * tip * tip,
            tz = lens ? Math.sqrt(max(0.01, 1.18 - tx * tx)) - 0.227 : z,
            thread = flow * (0.12 + 0.22 * seed + 0.06 * ey)
          x += flow * (side * (tx + across * radial) - x)
          y += flow * (ty - y)
          z += flow * (tz + (1 - across) * radial - z)
          if (lane % 2) gold[i] += thread
          else bright += thread
        }
        const stiffness = 1 - 0.61 * smooth((arc - 0.43) / 0.32)
        y += bend * stiffness
        x += side * across * swell * stiffness
        z += (1 - across) * swell
      }
      const X = x * ca - z * sa,
        Z = x * sa + z * ca,
        Y = y * cb - Z * sb
      const d = y * sb + Z * cb,
        rx = X * cc - Y * sc,
        ry = X * sc + Y * cc
      const scale = optic / (optic - d)
      const u = w * 0.5 * (1 + (rx * scale + (phones ? 5.768 : -0.08)) * zoom)
      const v = h * 0.5 * (1 - (ry * scale + (phones ? 14.503 : 0.13)) * zoom * (phones ? 1 : 1.52))
      if (projected) {
        const q = i * 7
        const amber = active || scatter ? gold[i] : 0
        projected[q] = u / w - 0.5
        projected[q + 1] = (v / h - 0.5) / 1.52
        projected[q + 2] = d
        projected[q + 3] = rgb[i * 3] + 0.045 * bright + flare[0] * amber
        projected[q + 4] = rgb[i * 3 + 1] + 0.65 * bright + flare[1] * amber
        projected[q + 5] = rgb[i * 3 + 2] + bright + flare[2] * amber
        projected[q + 6] = 1
        continue
      }
      if (u < 1 || u >= w - 2 || v < 1 || v >= h - 2) {
        coords[o] = -1
        continue
      }
      coords[o] = u
      coords[o + 1] = v
      coords[o + 2] = d
      coords[o + 3] = bright
      const idx = (v | 0) * w + (u | 0)
      depth[idx] = max(depth[idx], d)
      depth[idx + 1] = max(depth[idx + 1], d)
      depth[idx + w] = max(depth[idx + w], d)
      depth[idx + w + 1] = max(depth[idx + w + 1], d)
    }
    if (projected) return
    const epsilon = phones ? 2.6 : 0.027
    for (let i = 0; i < n; i++) {
      const o = i * 4,
        u = coords[o]
      if (u < 0) continue
      const v = coords[o + 1],
        idx = (v | 0) * w + (u | 0),
        fx = u - (u | 0),
        fy = v - (v | 0)
      if (coords[o + 2] + epsilon < depth[idx + (fx > 0.5 ? 1 : 0) + (fy > 0.5 ? w : 0)]) continue
      const glow = phones ? 0 : coords[o + 3],
        amber = !phones && (active || scatter > 0) ? gold[i] : 0,
        power = phones ? coords[o + 3] : 1
      const r = rgb[i * 3] * power + 0.045 * glow + flare[0] * amber,
        g = rgb[i * 3 + 1] * power + 0.65 * glow + flare[1] * amber,
        b = rgb[i * 3 + 2] * power + glow + flare[2] * amber
      const rnd = points[i * 13 + 5],
        strength = 1.45 + 1.25 * rnd * rnd
      stamp(4 * idx, r, g, b, min(1, strength * (1 - fx) * (1 - fy)))
      stamp(4 * (idx + 1), r, g, b, min(1, strength * fx * (1 - fy)))
      stamp(4 * (idx + w), r, g, b, min(1, strength * (1 - fx) * fy))
      stamp(4 * (idx + w + 1), r, g, b, min(1, strength * fx * fy))
    }
    screen.putImageData(frame, 0, 0)
    glow.globalCompositeOperation = haze.globalCompositeOperation = 'copy'
    glow.drawImage(screen.canvas, 0, 0, glow.canvas.width, glow.canvas.height)
    haze.drawImage(glow.canvas, 0, 0, haze.canvas.width, haze.canvas.height)
    ctx.save()
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(screen.canvas, 0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.4
    ctx.drawImage(glow.canvas, 0, 0, canvas.width, canvas.height)
    ctx.globalAlpha = 0.47
    ctx.drawImage(haze.canvas, 0, 0, canvas.width, canvas.height)
    ctx.restore()
  }
  return {
    draw,
    dispose() {
      for (const layer of [screen, glow, haze]) layer.canvas.width = layer.canvas.height = 0
    },
  }
}

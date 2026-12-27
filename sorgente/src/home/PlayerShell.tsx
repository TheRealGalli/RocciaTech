import { useEffect, useRef } from 'react'
import { tones, weaves, type Pulse } from './material'
import { makeResonance, observeSurface, resolution } from './resonance'
import type { Score } from './Letters'

const { min, max, abs, sin, cos, exp, PI } = Math
const inset = 15

// The controls stay in normal flow. Only this backing surface flexes.
// It shares the cushions' wave parameters and the player's audio clock.
export default function PlayerShell({ mode, energy }: Score) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      host = canvas.parentElement!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const { accent, tint } = tones[mode]
    const [frequency, speed, slope, bend] = weaves[mode]
    const signal = makeResonance()
    let w = 0,
      h = 0,
      steps = 0,
      visible = false,
      dirty = true,
      last = 0
    let x = 0,
      y = 0,
      near = 0,
      tx = 0,
      ty = 0,
      hover = 0
    let previous: Pulse | undefined
    let fill: CanvasGradient, stroke: CanvasGradient
    let edges = new Float32Array(0)
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight - inset * 2
      if (!w || h <= 0) return
      const dpr = min(devicePixelRatio, 2, 2400 / w)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round((h + inset * 2) * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, inset * dpr)
      steps = min(360, Math.ceil(w / 3))
      edges = new Float32Array((steps + 1) * 2)
      fill = ctx.createLinearGradient(0, 0, w, h * 1.5)
      fill.addColorStop(0, '#1e1d1c')
      fill.addColorStop(0.3, '#101011')
      fill.addColorStop(0.67, '#0c0c0d')
      fill.addColorStop(1, '#19191a')
      stroke = ctx.createLinearGradient(0, 0, w, 0)
      stroke.addColorStop(0, accent + 'c0')
      stroke.addColorStop(0.18, accent + '55')
      stroke.addColorStop(0.43, '#ffffff2c')
      stroke.addColorStop(0.78, '#ffffff47')
      stroke.addColorStop(1, accent + '83')
      dirty = true
      surface.schedule()
    }
    const surface = observeSurface(
      (now) => {
        if (!visible || !w || h <= 0) return
        const pulse = energy.current
        const dt = min(0.05, (now - last) / 1000)
        last = now
        const rate = 1 - exp(-dt * 17)
        near += (hover - near) * rate
        x += (tx - x) * rate
        y += (ty - y) * rate
        const settling = abs(hover - near) > 0.005 || (hover && abs(tx - x) + abs(ty - y) > 0.4)
        if (settling) surface.schedule()
        else {
          near = hover
          x = tx
          y = ty
        }
        if (!dirty && !settling && (previous === pulse || media.matches)) return
        dirty = !!settling
        previous = pulse
        const active = !media.matches && pulse.clock > 0
        const field = active ? signal('cuffie', mode, pulse) : null
        const phase = active ? pulse.clock * speed : 0
        const strength = active ? min(1, pulse.bass * 0.65 + pulse.attack * 0.55) : 0
        const mobile = w < 680
        const radius = min(h * 0.49, mobile ? 22 : 34) + strength * 4
        const right = mobile ? 18 : 23
        const span = w - radius - right
        const step = span / steps
        const reach = mobile ? 65 : 125
        // Top and bottom respond at different delays. Both slopes return to
        // zero at the rounded ends, even at the strongest transient.
        for (let j = 0; j <= steps; j++) {
          const f = j / steps
          const local = (radius + j * step - x) / reach
          const touch = near * exp(-local * local)
          const envelope = min(1, f * 12, (1 - f) * 12)
          const taper = envelope * envelope * (3 - 2 * envelope)
          const q = Math.floor(f * (resolution - 1)) * 4
          const a = 2 * PI * f * frequency - phase
          const amp = field ? 2.4 * strength + 5.2 * field[q + 1] + 1.6 * field[q + 2] : 0
          const surge = field ? field[q] * 3.1 : 0
          const top = amp * sin(a + bend * sin(a * 0.5)) + surge
          const bottom = amp * cos(a * 0.81 + slope + phase * 0.21) + surge
          const scale = mobile ? 0.7 : 1
          edges[2 * j] = -taper * min(11, scale * (top + touch * (8 - 6 * y)))
          edges[2 * j + 1] = h + taper * min(11, scale * (bottom + touch * (2 + 6 * y)))
        }
        ctx.clearRect(0, -inset, w, h + 2 * inset)
        const shape = new Path2D()
        shape.moveTo(1, radius)
        shape.quadraticCurveTo(1, 0, radius, 0)
        for (let j = 1; j <= steps; j++) shape.lineTo(radius + j * step, edges[2 * j])
        shape.quadraticCurveTo(w - 1, 0, w - 1, right)
        shape.lineTo(w - 1, h - right)
        shape.quadraticCurveTo(w - 1, h, w - right, h)
        for (let j = steps - 1; j >= 0; j--) shape.lineTo(radius + j * step, edges[2 * j + 1])
        shape.quadraticCurveTo(1, h, 1, h - radius)
        shape.closePath()
        ctx.fillStyle = fill
        ctx.fill(shape)
        ctx.save()
        ctx.clip(shape)
        const glow = (cx: number, cy: number, r: number, power: number) => {
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
          grad.addColorStop(0, accent)
          grad.addColorStop(1, accent + '00')
          ctx.globalAlpha = power
          ctx.fillStyle = grad
          ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
        }
        glow(44, h * 0.28, mobile ? 130 : 240, 0.1 + 0.13 * strength)
        if (near > 0.005) glow(x, y * h, reach * 1.45, 0.19 * near)
        if (field) glow(w * (0.5 + 0.45 * sin(phase * 0.42)), h * 0.9, w * 0.28, 0.04 + 0.09 * strength)
        ctx.restore()
        ctx.strokeStyle = stroke
        ctx.lineWidth = 1.1
        ctx.stroke(shape)
        // Slim rows of individually displaced grains just inside the rim.
        for (let j = 0; j <= steps; j++) {
          const px = radius + j * step
          const f = j / steps
          const hit = field?.[4 * Math.floor(f * (resolution - 1)) + 2] ?? 0
          const shine = near * max(0, 1 - abs(px - x) / reach)
          const light = active ? max(0, cos(f * PI * 4 - phase)) ** 6 : 0
          ctx.fillStyle = shine > 0.6 || light > 0.76 ? tint : accent
          ctx.globalAlpha = min(1, 0.17 + 0.5 * hit + 0.4 * light + 0.65 * shine)
          const side = j % 2
          const py = edges[2 * j + side]
          const sign = side ? -1 : 1
          ctx.fillRect(px, py + sign * 3.4, 1.3, 1.3)
          if (field || shine) {
            ctx.globalAlpha *= 0.67
            ctx.fillRect(px, py - sign * (2 + hit * 5 + shine * 3), 1.2, 1.2)
            if (j % 3 === 0) ctx.fillRect(px, py + sign * (6 + hit * 6), 1, 1)
          }
        }
        ctx.globalAlpha = 1
        if (!host.dataset.shell) host.dataset.shell = 'ready'
      },
      () => (w < 680 ? 31 : 15),
    )
    const enter = (event: PointerEvent) => {
      if (media.matches) return
      const rect = host.getBoundingClientRect()
      tx = event.clientX - rect.left
      ty = max(0, min(1, (event.clientY - rect.top) / rect.height))
      if (!near) {
        x = tx
        y = ty
      }
      hover = 1
      dirty = true
      surface.schedule()
    }
    const leave = () => {
      hover = 0
      dirty = true
      surface.schedule()
    }
    const release = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') leave()
    }
    const reset = () => {
      near = 0
      leave()
    }
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) {
        dirty = true
        surface.schedule()
      } else {
        near = hover = 0
      }
    })
    watch.observe(host)
    const sizes = new ResizeObserver(resize)
    sizes.observe(canvas)
    const events = new AbortController()
    const options = { passive: true, signal: events.signal }
    host.addEventListener('pointermove', enter, options)
    host.addEventListener('pointerdown', enter, options)
    host.addEventListener('pointerup', release, options)
    host.addEventListener('pointerleave', leave, options)
    host.addEventListener('pointercancel', leave, options)
    media.addEventListener('change', reset, options)
    return () => {
      events.abort()
      watch.disconnect()
      sizes.disconnect()
      surface.dispose()
    }
  }, [mode, energy])
  return (
    <canvas
      ref={ref}
      className="rv-player-shell"
      style={{ insetBlock: -inset, height: `calc(100% + ${2 * inset}px)` }}
      aria-hidden="true"
    />
  )
}

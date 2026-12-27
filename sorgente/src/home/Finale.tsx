import { useEffect, useRef } from 'react'
import { dolce, tratto, useAvanza } from '../roccia'
import type { Score } from './Letters'
import { observeSurface } from './resonance'
import './finale.css'

const { min, max, sin, PI } = Math
const packetRates = [0.68, 1.12, 0.87, 0.42]
type Strand = {
  color: string
  path: Path2D
  points: Float32Array
  length: number
  link: HTMLElement
  lane: number
}

// Store positions by distance along the curve. The moving tip and its
// dashed trace use the same distance, including the last pixel of the gem.
function trace(link: HTMLElement, lane: number, x: number, y: number, tx: number, ty: number): Strand {
  const path = new Path2D()
  path.moveTo(x, y)
  const n = 96,
    points = new Float32Array((n + 1) * 3)
  points[0] = x
  points[1] = y
  const drop = ty - y
  const bend = min(drop * 0.19, 68)
  let length = 0
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      u = 1 - t,
      k = i * 3
    const px = x + (tx - x) * dolce(t) + 3 * t * u * u * bend
    const py = y + drop * (t + 0.14 * sin(t * 2 * PI) * (0.6 + 0.4 * lane))
    length += Math.hypot(px - points[k - 3], py - points[k - 2])
    points[k] = px
    points[k + 1] = py
    points[k + 2] = length
    path.lineTo(px, py)
  }
  return { color: link.style.getPropertyValue('--gem'), path, points, length, link, lane }
}

export default function Finale({ energy, mode }: Score) {
  const stage = useRef<HTMLDivElement>(null)
  const mix = useRef(mode)
  useEffect(() => {
    mix.current = mode
  }, [mode])
  const update = useRef(() => {})
  useAvanza(stage, 'passa', () => update.current())
  useEffect(() => {
    const box = stage.current!
    const canvas = box.querySelector('canvas')!
    const g = canvas.getContext('2d')
    const home = box.closest<HTMLElement>('.rt')!
    const footer = home.querySelector<HTMLElement>('.tech-foot')!
    const glasses = home.querySelector<HTMLElement>('.rv-eyewear')
    const gems = Array.from(footer.querySelectorAll<HTMLElement>('.tech-foot-gems a'))
    if (!g || !glasses || !gems.length) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let strands: Strand[] = []
    let progress = 0,
      target = 0,
      last = 0,
      previous = -1,
      layout = true,
      dirty = true
    const reset = () => {
      progress = target = last = 0
      canvas.hidden = true
      for (const gem of gems) gem.removeAttribute('data-lit')
    }
    const measure = () => {
      const foot = footer.getBoundingClientRect()
      const seen = max(0, innerHeight - foot.top)
      home.style.setProperty('--dock', (innerHeight >= 520 ? seen : 0) + 'px')
      if (reduced.matches || !seen || glasses.getAttribute('aria-hidden') === 'true') return reset()
      target = tratto(seen, 0, foot.height - 2)
      if (!layout && strands.length) {
        canvas.hidden = false
        return
      }
      // After unpinning, the visor and footer scroll together. Cache all
      // six curves until a resize, font change or a new shot moves them.
      const lens = glasses.getBoundingClientRect()
      const bounds = box.getBoundingClientRect()
      const top = Math.floor(lens.top + lens.height * 0.5)
      const width = bounds.width,
        height = Math.ceil(bounds.bottom - top)
      if (height < 16 || !width || !lens.width) return reset()
      layout = false
      const ratio = min(1.65, devicePixelRatio, 2200 / width)
      canvas.style.height = height + 'px'
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      canvas.hidden = false
      g.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
      g.lineCap = 'round'
      // On phones, split neighbouring fibres into two rows per column.
      // Keep the arrival order independent of the order at the visor.
      const dots = gems.map((link) => link.querySelector('i')!.getBoundingClientRect())
      const stacked = dots.at(-1)!.top - dots[0].top > 20
      strands = gems.map((link, i) => {
        const lane = i / (gems.length - 1)
        const dot = dots[i]
        const origin = stacked ? (2 * (i % 3) + Math.floor(i / 3)) / (gems.length - 1) : lane
        return trace(
          link,
          lane,
          lens.left - bounds.left + lens.width * (0.32 + 0.36 * origin),
          lens.top - top + lens.height * (0.61 + 0.083 * sin(PI * origin)),
          dot.left + dot.width / 2 - bounds.left,
          dot.top + dot.height / 2 - top,
        )
      })
    }
    const surface = observeSurface(
      (now) => {
        const refresh = dirty
        if (dirty) {
          dirty = false
          measure()
        }
        if (!target) return
        const dt = last ? min(0.042, (now - last) / 1000) : 1 / 60
        const moving = progress !== target
        if (moving) {
          const delta = target - progress
          progress += Math.sign(delta) * min(Math.abs(delta), dt * (delta > 0 ? 1.12 : 2.5))
        }
        last = progress === target ? 0 : now
        if (last) surface.schedule()
        const { attack, high, bass, clock } = energy.current
        const pulse = Math.round((attack * 0.26 + high * 0.08 + bass * 0.14) * 40) / 40
        if (!refresh && !moving && pulse === previous && clock === 0) return
        previous = pulse
        g.clearRect(0, 0, canvas.width, canvas.height)
        for (const { color, path, points, length, link, lane } of strands) {
          const t = tratto(progress, 0.06 * lane, 0.74 + 0.26 * lane)
          const arrived = t >= 1
          link.toggleAttribute('data-lit', arrived)
          if (t === 0) continue
          const reach = length * t
          const shine = tratto(t, 0, 0.18) * (1 - 0.59 * tratto(t, 0.86, 1))
          g.setLineDash([reach, length + 2])
          g.strokeStyle = color
          g.lineWidth = 7
          g.globalAlpha = 0.075 * shine
          g.stroke(path)
          g.lineWidth = 2.6
          g.globalAlpha = 0.22 * shine
          g.stroke(path)
          g.lineWidth = 1
          g.globalAlpha = min(1, shine * (0.84 + pulse))
          g.stroke(path)
          // Each strand carries an impulse into its own coloured facet.
          const head =
            arrived && clock ? ((clock * packetRates[mix.current] + lane * 0.22) % 1) * length : reach
          g.fillStyle = color
          let k = points.length - 3
          for (let j = 0; j < 13; j++) {
            const dist = head - j * (2.2 + j * 0.25)
            if (dist <= 0) break
            while (k > 3 && points[k - 1] > dist) k -= 3
            const v = tratto(dist, points[k - 1], points[k + 2])
            const x = points[k - 3] + v * (points[k] - points[k - 3])
            const y = points[k - 2] + v * (points[k + 1] - points[k - 2])
            g.globalAlpha = (1 - j / 13) * (arrived ? 0.48 + pulse : 1)
            if (!j) {
              g.beginPath()
              g.arc(x, y, arrived ? 1.35 : 2.3, 0, 2 * PI)
              g.fill()
              g.fillStyle = '#fffa'
              g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6)
              g.fillStyle = color
            } else g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4)
          }
        }
      },
      () => (dirty || last ? 15 : 40),
    )
    update.current = () => {
      dirty = true
      surface.schedule()
    }
    const reflow = () => {
      layout = true
      update.current()
    }
    const edge = new IntersectionObserver(update.current)
    edge.observe(footer)
    const arrival = new MutationObserver(reflow)
    arrival.observe(glasses, { attributes: true, attributeFilter: ['aria-hidden'] })
    const resize = new ResizeObserver(reflow)
    for (const element of [box, footer, glasses, ...gems]) resize.observe(element)
    reduced.addEventListener('change', reflow)
    update.current()
    return () => {
      surface.dispose()
      edge.disconnect()
      arrival.disconnect()
      resize.disconnect()
      reduced.removeEventListener('change', reflow)
      update.current = () => {}
      home.style.removeProperty('--dock')
      reset()
    }
  }, [energy])
  return (
    <div className="rv-finale" aria-hidden="true">
      <div ref={stage}>
        <canvas hidden />
      </div>
    </div>
  )
}

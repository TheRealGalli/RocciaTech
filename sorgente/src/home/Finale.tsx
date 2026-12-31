import { useEffect, useRef } from 'react'
import { dolce, tratto, useAvanza } from '../roccia'
import type { Score } from './Letters'
import { observeSurface } from './resonance'
import './finale.css'

const { min, max, sin, PI } = Math
type Strand = {
  sprite: HTMLCanvasElement
  head: number
  moved: number
  speed: number
  points: Float32Array
  length: number
  link: HTMLElement
  index: number
}

const lifetime = 150
const samples = 160
// A single clock for the six Infinity gems. The footer starts the shot,
// then travel is independent of wheel ticks, inertial scrolling and refresh rate.
const launches = [0, 0.077, 0.154, 0.231, 0.308, 0.385]
const travel = 1 - launches[5]
function distance(strand: Strand, progress: number) {
  const start = launches[strand.index]
  const phase = tratto(progress, start, start + travel)
  // The trace stores accumulated arc length. Sample a smooth speed profile
  // in that metric so bends don't cause the comet to jump or stall.
  return strand.length * dolce(phase)
}

// A different refraction for each colour. It dies away before the
// straight laser strike, so every path still ends at its own gem.
function signature(index: number, t: number) {
  const a = PI * t
  switch (index) {
    case 0:
      return sin(4 * a)
    case 1:
      return Math.asin(sin(7 * a))
    case 2:
      return -sin(a)
    case 3:
      return sin(3 * a) + 0.4 * sin(6 * a)
    case 4:
      return Math.abs(sin(4 * a))
    default:
      return sin(2 * a)
  }
}

// Rasterise one small soft point per colour. The curve is only a lookup
// table for motion and never gets painted onto the page.
function spark(color: string) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 40
  const ctx = sprite.getContext('2d')!
  const halo = ctx.createRadialGradient(20, 20, 0, 20, 20, 20)
  halo.addColorStop(0, '#fff')
  halo.addColorStop(0.14, '#fff')
  halo.addColorStop(0.24, color)
  halo.addColorStop(0.45, color + '75')
  halo.addColorStop(1, color + '00')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 40, 40)
  return sprite
}

function trace(
  link: HTMLElement,
  index: number,
  x: number,
  y: number,
  tx: number,
  ty: number,
  lowerRow: boolean,
): Strand {
  const n = samples,
    points = new Float32Array((n + 1) * 3)
  points[0] = x
  points[1] = y
  const drop = ty - y
  const amplitude = min(drop * 0.046, 17)
  let length = 0
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      u = min(1, t / 0.66),
      k = i * 3
    const wave = amplitude * sin(PI * u) ** 2 * signature(index, u)
    const py = y + drop * (0.38 * (1 - (1 - t) ** 3) + 0.62 * t ** 5) + wave
    // Leave the upper gem clear on a two-row footer. Turn into the
    // target column in the gap between rows.
    const inset = lowerRow ? 13 * dolce(tratto(ty - py, 8, 39)) : 0
    const px = x + (tx - inset - x) * dolce(u) + wave
    length += Math.hypot(px - points[k - 3], py - points[k - 2])
    points[k] = px
    points[k + 1] = py
    points[k + 2] = length
  }
  return {
    sprite: spark(link.style.getPropertyValue('--gem')),
    head: 0,
    moved: -Infinity,
    speed: 0,
    points,
    length,
    link,
    index,
  }
}

// A short train of individual grains follows the head. Distance is
// bounded in CSS pixels and the tail expires even on a partial scroll.
function packet(g: CanvasRenderingContext2D, strand: Strand, now: number, power: number) {
  const { head, speed, length, points, sprite, moved } = strand
  const age = (now - moved) / lifetime
  const ignition = dolce(tratto(head, 0, min(24, length * 0.08)))
  if (age >= 1) return false
  const tail = min(136, length * 0.36, speed * lifetime)
  const count = Math.ceil(tail / 4)
  let tipX = 0,
    tipY = 0,
    endX = 0,
    endY = 0
  g.beginPath()
  let k = points.length - 3
  for (let i = 0; i <= count; i++) {
    const f = i / max(1, count)
    const dist = head - tail * f
    if (dist < 0 || dist > length) break
    const light = 1 - age - f
    if (light <= 0) break
    while (k > 3 && points[k - 1] > dist) k -= 3
    const v = tratto(dist, points[k - 1], points[k + 2])
    const x = points[k - 3] + v * (points[k] - points[k - 3])
    const y = points[k - 2] + v * (points[k + 1] - points[k - 2])
    const r = (i === 0 ? 14 : 4 + 3.6 * light) * power
    g.globalAlpha = ignition * light * light
    if (i === 0) {
      tipX = x
      tipY = y
      g.moveTo(x, y)
      g.drawImage(sprite, x - 1.75 * r, y - 2, 3.5 * r, 4)
      g.drawImage(sprite, x - 2, y - r, 4, r * 2)
    } else g.lineTo(x, y)
    endX = x
    endY = y
    g.drawImage(sprite, x - r, y - r, 2 * r, 2 * r)
  }
  // The white core only covers the moving packet, never the full route.
  const core = g.createLinearGradient(tipX, tipY, endX, endY)
  core.addColorStop(0, '#fff')
  core.addColorStop(0.85, '#fff0')
  g.strokeStyle = core
  g.lineWidth = 1.45 * power
  g.globalAlpha = ignition * (1 - age) ** 2
  g.stroke()
  g.beginPath()
  g.arc(tipX, tipY, 1.85 * power, 0, PI * 2)
  g.fillStyle = '#fff'
  g.fill()
  return true
}

export default function Finale({ energy }: Score) {
  const stage = useRef<HTMLDivElement>(null)
  const update = useRef(() => {})
  useAvanza(stage, 'passa', () => update.current())
  useEffect(() => {
    const box = stage.current!
    const canvas = box.querySelector('canvas')!
    const g = canvas.getContext('2d')
    const home = box.closest<HTMLElement>('.rt')!
    const footer = home.querySelector<HTMLElement>('.tech-foot')!
    const glasses = home.querySelector<HTMLElement>('.rv-eyewear')
    const stage3D = home.querySelector('.rv-stage')!
    const gems = Array.from(footer.querySelectorAll<HTMLElement>('.tech-foot-gems a'))
    if (!g || !glasses || !gems.length) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let strands: Strand[] = []
    let canvasWidth = 0,
      canvasHeight = 0
    let progress = 0,
      running = false,
      last = 0,
      fading = false,
      layout = true,
      dirty = true
    const hide = () => {
      running = false
      last = 0
      fading = false
      layout = true
      canvas.hidden = true
    }
    const measure = () => {
      const foot = footer.getBoundingClientRect()
      const seen = max(0, innerHeight - foot.top)
      home.style.setProperty('--dock', (innerHeight >= 520 ? seen : 0) + 'px')
      if (reduced.matches || !seen || glasses.getAttribute('aria-hidden') === 'true') {
        // Arm a new pass only after leaving the shot, not on elastic overscroll.
        if (glasses.getAttribute('aria-hidden') === 'true' || reduced.matches) {
          progress = 0
          for (const gem of gems) gem.removeAttribute('data-lit')
        }
        return hide()
      }
      if (progress === 1 && !fading) return hide()
      if (!running && (!stage3D.querySelector('.rv-flight[data-landed]') || seen < min(foot.height, innerHeight) * 0.78))
        return hide()
      running = true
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
      if (height < 16 || !width || !lens.width) return hide()
      layout = false
      const ratio = min(1.65, devicePixelRatio, 2200 / width)
      canvas.style.height = height + 'px'
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      canvas.hidden = false
      canvasWidth = width
      canvasHeight = height
      g.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
      // On phones, split neighbouring fibres into two rows per column.
      // Keep the arrival order independent of the order at the visor.
      const dots = gems.map((link) => link.querySelector('i')!.getBoundingClientRect())
      const stacked = dots.at(-1)!.top - dots[0].top > 20
      strands = gems.map((link, i) => {
        const lane = i / (gems.length - 1)
        const dot = dots[i]
        const origin = stacked ? (2 * (i % 3) + Math.floor(i / 3)) / (gems.length - 1) : lane
        const strand = trace(
          link,
          i,
          lens.left - bounds.left + lens.width * (0.32 + 0.36 * origin),
          lens.top - top + lens.height * (0.61 + 0.083 * sin(PI * origin)),
          dot.left + dot.width / 2 - bounds.left,
          dot.top + dot.height / 2 - top,
          stacked && dot.top - dots[0].top > 20,
        )
        strand.head = distance(strand, progress)
        return strand
      })
    }
    const surface = observeSurface(
      (now) => {
        if (dirty) {
          dirty = false
          measure()
        }
        if (!running) return
        const dt = last ? min(0.05, (now - last) / 1000) : 0
        progress = min(1, progress + dt / 1.48)
        last = now
        const { attack, high, bass } = energy.current
        const power = 1 + 0.26 * attack + 0.08 * high + 0.14 * bass
        g.clearRect(0, 0, canvasWidth, canvasHeight)
        fading = false
        for (const strand of strands) {
          const { link, length } = strand
          const head = distance(strand, progress)
          const arrived = head === length
          const lit = link.hasAttribute('data-lit')
          if (arrived !== lit) link.toggleAttribute('data-lit', arrived)
          // One pass per arrival. Music changes the brightness in flight
          // without restarting the comet after the gem has lit up.
          if (head !== strand.head) {
            const step = head - strand.head
            strand.speed = Math.abs(step) / max(1, dt * 1000)
            strand.head = head
            strand.moved = now
          }
          if (packet(g, strand, now, power)) fading = true
        }
        if (progress < 1 || fading) surface.schedule()
        else if (progress === 1) hide()
      },
      () => 0,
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
    arrival.observe(stage3D, { subtree: true, attributes: true, attributeFilter: ['data-landed'] })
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
      hide()
      for (const gem of gems) gem.removeAttribute('data-lit')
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

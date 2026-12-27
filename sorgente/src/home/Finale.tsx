import { useEffect, useRef } from 'react'
import { dolce, tratto, useAvanza } from '../roccia'
import type { Score } from './Letters'
import { observeSurface } from './resonance'
import './finale.css'

const { min, max, sin, PI } = Math
const packetRates = [0.68, 1.12, 0.87, 0.42]
type Strand = {
  sprite: HTMLCanvasElement
  head: number
  moved: number
  direction: number
  speed: number
  points: Float32Array
  length: number
  link: HTMLElement
  lane: number
}

const lifetime = 155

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

function trace(link: HTMLElement, lane: number, x: number, y: number, tx: number, ty: number): Strand {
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
  }
  return {
    sprite: spark(link.style.getPropertyValue('--gem')),
    head: 0,
    moved: -Infinity,
    direction: 1,
    speed: 0,
    points,
    length,
    link,
    lane,
  }
}

// A short train of individual grains follows the head. Distance is
// bounded in CSS pixels and the tail expires even on a partial scroll.
function packet(g: CanvasRenderingContext2D, strand: Strand, now: number, power: number) {
  const { head, speed, direction, length, points, sprite, moved } = strand
  const age = (now - moved) / lifetime
  if (age >= 1) return false
  const tail = min(76, length * 0.17, speed * lifetime)
  const count = min(18, Math.ceil(tail / 3))
  let k = direction > 0 ? points.length - 3 : 3
  for (let i = 0; i <= count; i++) {
    const f = i / max(1, count)
    const dist = head - direction * tail * f
    if (dist < 0 || dist > length) break
    const light = 1 - age - f
    if (light <= 0) break
    while (k > 3 && points[k - 1] > dist) k -= 3
    while (k < points.length - 3 && points[k + 2] < dist) k += 3
    const v = tratto(dist, points[k - 1], points[k + 2])
    const x = points[k - 3] + v * (points[k] - points[k - 3])
    const y = points[k - 2] + v * (points[k + 1] - points[k - 2])
    const r = (i === 0 ? 10 : 2.4 + 3.6 * light) * power
    g.globalAlpha = light * light
    g.drawImage(sprite, x - r, y - r, 2 * r, 2 * r)
  }
  return true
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
      fading = false,
      layout = true,
      dirty = true
    const reset = () => {
      progress = target = last = 0
      fading = false
      layout = true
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
        if (dirty) {
          dirty = false
          measure()
        }
        if (!target) return
        const dt = last ? min(0.042, (now - last) / 1000) : 1 / 60
        const delta = target - progress
        progress += Math.sign(delta) * min(Math.abs(delta), dt * (delta > 0 ? 1.12 : 2.5))
        last = progress === target ? 0 : now
        const { attack, high, bass, clock } = energy.current
        const power = 1 + 0.26 * attack + 0.08 * high + 0.14 * bass
        if (fading) g.clearRect(0, 0, canvas.width, canvas.height)
        fading = false
        for (const strand of strands) {
          const { link, lane, length } = strand
          const t = tratto(progress, 0.06 * lane, 0.74 + 0.26 * lane)
          const arrived = t === 1
          const lit = link.hasAttribute('data-lit')
          if (arrived !== lit) link.toggleAttribute('data-lit', arrived)
          // Once seated, leave the gem lit. Music sends occasional new
          // packets with a silent gap between trips. Never join two laps.
          let position = t
          const replay = arrived && lit && clock > 0
          if (replay) position = ((clock * packetRates[mix.current] + 0.22 * lane) % 1) * 1.65
          const head = length * min(1, position)
          if (head !== strand.head) {
            const step = head - strand.head
            const wrap = replay && step < 0
            strand.direction = wrap ? 1 : Math.sign(step)
            strand.speed = wrap ? 0 : Math.abs(step) / max(1, now - strand.moved)
            strand.head = head
            if (!(arrived && lit && !clock)) strand.moved = now
          }
          if (packet(g, strand, now, power)) fading = true
        }
        if (last || fading) surface.schedule()
      },
      () => (dirty || last || fading ? 15 : 40),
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

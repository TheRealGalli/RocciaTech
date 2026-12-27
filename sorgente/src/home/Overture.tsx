import { useEffect, useRef } from 'react'
import { dolce, tratto, useAvanza } from '../roccia'
import { tones } from './material'
import { observeSurface } from './resonance'
import type { Score } from './Letters'

// A continuous density field, sampled once. The warp bends broad sheets
// of light through each other. The density vanishes before the texture edge.
function mist() {
  const size = 192
  const texture = document.createElement('canvas')
  texture.width = texture.height = size
  const ctx = texture.getContext('2d')!
  const pixels = ctx.createImageData(size, size)
  let seed = 1219
  const grid = Float32Array.from({ length: 64 * 64 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  })
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const fx = dolce(x - i),
      fy = dolce(y - j)
    const row = (n: number) => grid[n + (i & 63)] * (1 - fx) + grid[n + ((i + 1) & 63)] * fx
    return row((j & 63) * 64) * (1 - fy) + row(((j + 1) & 63) * 64) * fy
  }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (2 * i) / size - 1,
        y = (2 * j) / size - 1
      const falloff = Math.max(0, 1 - x * x - y * y)
      if (!falloff) continue
      const u = x * 2.8 + 0.8 * noise(5 * y, x * 3)
      const v = y * 4.7 + 1.8 * noise(2 * x, 3 * y) + 0.45 * noise(4 * x, 6 * y)
      const light = 0.59 + noise(u, v) * 0.72 + noise(u * 2, v * 2) * 0.32 + noise(u * 4, v * 4) * 0.11
      const at = (j * size + i) * 4
      pixels.data[at + 3] = 255 * light * falloff ** 2
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return texture
}

export default function Overture({ energy, mode }: Score) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const studio = useRef<HTMLElement | null>(null)
  const wake = useRef<() => void>(() => {})
  const palette = useRef(mode)
  useEffect(() => {
    studio.current = document.getElementById('tecnologia')
  }, [])
  useAvanza(studio, 'passa', () => wake.current())
  useEffect(() => {
    palette.current = mode
    wake.current()
  }, [mode])

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d', { alpha: false })
    const film = document.getElementById('vision')
    if (!ctx || !film) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const veil = mist()
    const tint = veil.getContext('2d')!
    tint.globalCompositeOperation = 'source-in'
    let color = ''
    let x = 0,
      y = 0,
      aimX = 0,
      aimY = 0,
      last = 0,
      level = 0
    let dirty = true
    const surface = observeSurface(
      (now) => {
        const h = Math.max(1, innerHeight)
        const top = film.getBoundingClientRect().top
        const fade = dolce(tratto(top / h, -0.85, 0.1))
        if (!fade) {
          if (!el.hidden) el.hidden = true
          return
        }
        if (el.hidden) {
          el.hidden = false
          dirty = true
        }
        const opacity = String(Math.round(fade * 1000) / 1000)
        if (el.style.opacity !== opacity) el.style.opacity = opacity
        const dt = Math.min(120, now - last)
        last = now
        const fixed = motion.matches
        if (fixed && !dirty && color === tones[palette.current].accent) return
        dirty = false
        const inertia = 1 - Math.exp(-dt / 320)
        x = fixed ? 0 : x + (aimX - x) * inertia
        y = fixed ? 0 : y + (aimY - y) * inertia
        level = fixed ? 0 : level + (energy.current.bass - level) * inertia
        const travel = fixed ? 0 : dolce(tratto(top / h, 1.65, 0))
        const shift = fixed ? 0 : Math.min(3, window.scrollY / h)
        const w = el.width,
          height = el.height
        const narrow = el.clientWidth < 761
        const accent = tones[palette.current].accent
        if (color !== accent) {
          tint.fillStyle = color = accent
          tint.fillRect(0, 0, veil.width, veil.height)
        }
        ctx.fillStyle = '#050505'
        ctx.fillRect(0, 0, w, height)
        const light = (cx: number, cy: number, rx: number, ry: number, turn: number, strength: number) => {
          ctx.save()
          ctx.globalAlpha = strength * (1 + 0.06 * level)
          ctx.translate(cx * w, cy * height)
          ctx.rotate(turn)
          ctx.drawImage(veil, -rx * w, -ry * height, 2 * rx * w, 2 * ry * height)
          ctx.restore()
        }
        const focus = (narrow ? 0.62 : 0.76) - travel * (narrow ? 0.16 : 0.5)
        light(focus + x * 0.046, (narrow ? 0.26 : 0.42) + y * 0.055, 0.58, 0.7, -0.62 + shift * 0.16, 0.16)
        light(0.65 - shift * 0.12 + x * 0.022, 0.8 - shift * 0.16 + y * 0.034, 0.92, 0.37, -0.37, 0.095)
        light(0.07 + x * 0.016, 0.24 + shift * 0.25, 0.55, 0.35, 0.48 - shift * 0.27, 0.064)
        if (!fixed && Math.abs(aimX - x) + Math.abs(aimY - y) > 0.003) surface.schedule()
      },
      () => 32,
    )
    function follow(event: PointerEvent) {
      if (motion.matches || event.pointerType !== 'mouse' || el.hidden) return
      aimX = (2 * event.clientX) / innerWidth - 1
      aimY = (2 * event.clientY) / innerHeight - 1
      surface.schedule()
    }
    function reset() {
      aimX = aimY = 0
      dirty = true
      surface.schedule()
    }
    wake.current = surface.schedule
    window.addEventListener('pointermove', follow, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    motion.addEventListener('change', reset)
    reset()
    return () => {
      surface.dispose()
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('pointerleave', reset)
      motion.removeEventListener('change', reset)
    }
  }, [energy])

  return (
    <>
      <style>{`
        .rt:has(.rv-overture) { isolation: isolate; }
        .rt:has(.rv-overture) main > :is(#mcp, #tecnologia, #vision) { background: transparent; }
        .rt:has(.rv-overture) #tecnologia { border-top-color: transparent; }
        .rv-overture {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100%;
          z-index: -1;
          pointer-events: none;
          transform: scale(1.09);
        }
        @media (prefers-reduced-motion: no-preference) {
          .rv-overture { animation: rv-mist 17s ease-in-out infinite alternate; }
          @keyframes rv-mist {
            from { transform: translate(-1.6%, 1%) scale(1.09); }
            to { transform: translate(1.7%, -1.6%) scale(1.15); }
          }
        }
      `}</style>
      <canvas className="rv-overture" ref={canvas} width="368" height="288" aria-hidden="true" />
    </>
  )
}

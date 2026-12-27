import { observeSurface } from './resonance'
import { useEffect, useRef } from 'react'
import { tones, rest } from './material'
import type { Score } from './Letters'
import bands from './bands.json'

// Tre sezioni dello stesso estratto. La finestra scorre sul tempo dell'audio.
export default function Bands({ energy, mode }: Score) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext('2d')!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)'),
      none = rest()
    let w = 0,
      h = 0,
      visible = false,
      previous = -1
    const frames = bands[mode],
      color = tones[mode]
    const surface = observeSurface(
      () => {
        if (!visible || document.hidden) return
        const time = (reduce.matches ? none : energy.current).clock
        const offset = Math.floor(time * 30)
        if (previous === offset || !w || !h) return
        previous = offset
        ctx.clearRect(0, 0, w, h)
        ctx.font = '10px "JetBrains Mono", monospace'
        ctx.textBaseline = 'middle'
        for (let i = 0; i < 3; i++) {
          const y = ((i + 0.5) * h) / 3,
            step = 3.6,
            n = Math.floor((w - 48) / step)
          ctx.fillStyle = '#cec7bf'
          ctx.fillText(['BASSI', 'MEDI', 'ALTI'][i], 0, y)
          for (let j = 0; j < n; j++) {
            const frame = frames[(offset + j) % frames.length],
              power = frame[i] / 255
            const scale = 1 + Math.round(power * 4)
            ctx.globalAlpha = (0.28 + 0.72 * power) * (1 - (j / n) * 0.61)
            ctx.fillStyle = frame[3] > 160 ? color.tint : color.accent
            for (let q = 1 - scale; q < scale; q++) ctx.fillRect(48 + j * step, y + q * 2.7, 2, 1.9)
          }
          ctx.globalAlpha = 1
        }
      },
      () => 31,
    )
    function refresh() {
      previous = -1
      surface.schedule()
    }
    const size = new ResizeObserver(() => {
      w = el.clientWidth
      h = el.clientHeight
      const d = Math.min(2, devicePixelRatio)
      el.width = w * d
      el.height = h * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
      refresh()
    })
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      refresh()
    })
    size.observe(el)
    observer.observe(el)
    reduce.addEventListener('change', refresh)
    return () => {
      reduce.removeEventListener('change', refresh)
      surface.dispose()
      size.disconnect()
      observer.disconnect()
    }
  }, [energy, mode])
  return <canvas ref={ref} role="img" aria-label="Bassi, medi e alti della demo selezionata" />
}

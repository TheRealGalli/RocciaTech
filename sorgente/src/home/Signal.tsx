import { makeResonance, observeSurface, resolution } from './resonance'
import { useEffect, useRef } from 'react'

import { type Pulse, rest, tones } from './material'
// Particelle sulla superficie di un'onda, con inviluppo estratto dal brano.
export default function Signal({ energy, mode }: { energy: React.RefObject<Pulse>; mode: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext('2d')
    if (!g) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let lastPulse: Pulse | null = null
    let w = 0,
      h = 0,
      visible = true,
      force = true
    const size = () => {
      const k = Math.min(devicePixelRatio, 1.6)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * k
      canvas.height = h * k
      g.setTransform(k, 0, 0, k, 0, 0)
      force = true
    }
    const silent = rest()
    const resonance = makeResonance()
    const surface = observeSurface(
      () => {
        if (!visible || document.hidden) return
        const pulse = reduced.matches ? silent : energy.current
        if (!force && pulse === lastPulse) return
        lastPulse = pulse
        force = false
        const field = resonance('cuffie', mode, pulse, true)
        const mobile = w < 761
        const left = mobile ? 0 : w * 0.32
        const span = w - left
        const columns = Math.ceil(span / (mobile ? 3.2 : 3.6))
        const rows = mobile ? 14 : 22
        const height = Math.min(h * 0.11, mobile ? 35 : 100)
        const baseline = h * (mobile ? 0.71 : 0.62)
        const t = pulse.clock * (0.82 + mode * 0.085)
        const { accent, tint } = tones[mode]
        const glyphs = '01:+R·<>'
        g.clearRect(0, 0, w, h)
        g.font = '9px "JetBrains Mono",monospace'
        g.textAlign = 'center'
        g.textBaseline = 'middle'

        // Una sola superficie continua. Le creste partono dai cuscinetti
        // e seguono il tempo assoluto del mix, anche dopo un salto nel brano.
        for (let i = 0; i < columns; i++) {
          const r = i / columns
          const x = left + span * r
          const distance = Math.min(1, Math.abs(r - (mobile ? 0.5 : 0.6)) * 1.65)
          const position = distance * (resolution - 1)
          const k = Math.min(resolution - 2, Math.floor(position))
          const at = k * 4
          const sample = (band: number) =>
            field[at + band] + (field[at + 4 + band] - field[at + band]) * (position - k)
          const bass = sample(1)
          const head = sample(0)
          const treble = sample(2)
          const fade = mobile ? 0.74 : Math.min(1, r * 3.5) ** 2
          const phase = r * 10.2 - t
          const center =
            baseline + height * (0.59 * Math.sin(phase) + 0.31 * Math.sin(phase * 1.62 + 1.2) + 0.26 * bass)
          const fold = 0.37 * Math.cos(phase + 0.4) + 0.23 * Math.sin(phase * 1.8 - 1.6) + 0.12 * head
          const power = fade * (0.41 + 0.28 * head + 0.14 * bass)
          g.fillStyle = accent
          for (let j = 0; j < rows; j++) {
            const s = (j / (rows - 1)) * 2 - 1
            const y = center + height * s * (fold + 0.16 * s)
            g.globalAlpha = power * (0.97 - 0.54 * Math.abs(s))
            g.fillRect(x, y, 1.12, 1.06)
          }
          // I glifi restano cuciti al bordo esterno del nastro.
          if (i % 9 === 0) {
            const edge = Math.abs(fold) + 0.16
            g.globalAlpha = fade * (0.32 + 0.24 * treble)
            g.fillStyle = tint
            g.fillText(glyphs[(i / 9 + mode) % glyphs.length], x, center + height * edge + 9)
          }
        }
        g.globalAlpha = 1
      },
      () => 31,
    )
    const refresh = () => {
      force = true
      surface.schedule()
    }
    const resize = new ResizeObserver(() => {
      size()
      refresh()
    })
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      refresh()
    })
    size()
    resize.observe(canvas)
    io.observe(canvas)
    reduced.addEventListener('change', refresh)
    return () => {
      io.disconnect()
      resize.disconnect()
      surface.dispose()
      reduced.removeEventListener('change', refresh)
    }
  }, [energy, mode])
  return <canvas aria-hidden="true" ref={ref} className="rt-signal" />
}

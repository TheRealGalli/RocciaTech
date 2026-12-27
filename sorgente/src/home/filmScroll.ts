import { useEffect, useRef, type RefObject } from 'react'
import { useAvanza, dolce, tratto } from '../roccia'

// Native scroll stays in charge of the page. Only the shot inside the
// sticky viewport has inertia, measured in screen heights per second.
export function useFilmScroll(
  ref: RefObject<HTMLElement | null>,
  distance: (progress: number) => number,
  paint: (position: number, blur: number, reduced: boolean, el: HTMLElement) => void,
) {
  const follow = useRef<(target: number) => void>(() => {})
  useEffect(() => {
    const el = ref.current!
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0,
      last = 0,
      blur = 0,
      shortcutUntil = 0
    let current = el.getBoundingClientRect().top > innerHeight ? distance(0) : NaN
    let target = current
    function snap() {
      cancelAnimationFrame(frame)
      frame = last = blur = 0
      current = target
      if (Number.isFinite(current)) paint(current, 0, media.matches, el)
    }
    function advance(now: number) {
      const dt = last ? Math.min(0.04, (now - last) / 1000) : 1 / 60
      last = now
      const gap = target - current
      const limit = now < shortcutUntil ? 8 : 3.25
      const step = Math.sign(gap) * Math.min(Math.abs(gap) * (1 - Math.exp(-dt / 0.066)), limit * dt)
      current += step
      const speed = Math.abs(step) / Math.max(0.001, dt)
      const amount = dolce(tratto(speed, 0.28, 3.15))
      blur += (amount - blur) * (1 - Math.exp(-dt / (amount > blur ? 0.046 : 0.072)))
      if (Math.abs(target - current) < 0.001 && blur < 0.02) return snap()
      paint(current, blur, false, el)
      frame = requestAnimationFrame(advance)
    }
    follow.current = (next) => {
      if (target === next && !frame) return
      target = next
      if (media.matches || !Number.isFinite(current)) return snap()
      if (!frame && target !== current) frame = requestAnimationFrame(advance)
    }
    // A named destination is intentional. Follow the browser's own anchor
    // animation more closely, and return to normal as soon as input resumes.
    const anchor = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href^="#"]'))
        shortcutUntil = performance.now() + 1400
    }
    const resume = () => {
      shortcutUntil = 0
    }
    const events = new AbortController()
    const options = { signal: events.signal, passive: true }
    document.addEventListener('click', anchor, options)
    document.addEventListener('wheel', resume, options)
    document.addEventListener('touchstart', resume, options)
    media.addEventListener('change', snap, options)
    return () => {
      events.abort()
      cancelAnimationFrame(frame)
    }
  }, [ref])
  useAvanza(ref, 'passa', (t) => follow.current(distance(t)))
}

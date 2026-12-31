import Formation from './formation.worker?worker&inline'
import { unpack } from './prepare'
import { createFlightGL } from './flightGL'
import { invalidate, observeSurface } from './resonance'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { modelUrl, rest, type Pulse } from './material'
import { flight, forms, overscan, type Form, type Pose, type Sources } from './flight'

export type Score = { energy: RefObject<Pulse>; mode: number }
export type Shot = RefObject<Pose>

export default function Letters({ shot, mode, energy }: { shot: Shot } & Score) {
  const node = useRef<HTMLCanvasElement>(null)
  const color = useRef(mode)
  const [software, setSoftware] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    color.current = mode
    invalidate()
  }, [mode])
  useEffect(() => {
    const el = node.current!,
      stage = el.parentElement!,
      abort = new AbortController()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const sources: Sources = {}
    const silent = rest()
    const from = stage.querySelector<HTMLElement>('.rv-hero-object .rv-letters')!
    const to = stage.querySelector<HTMLElement>('.rv-geometry .rv-letters')!
    const last = stage.querySelector<HTMLElement>('.rv-eyewear')!
    let draw: ReturnType<typeof flight> | undefined, prev: Pose | undefined, lastPulse: Pulse | undefined
    // Anchors are static inside the sticky frame. A transform on the
    // flight canvas never changes their layout.
    const measure = () => ({
      a: from.getBoundingClientRect(),
      b: to.getBoundingClientRect(),
      c: last.getBoundingClientRect(),
      base: stage.getBoundingClientRect(),
    })
    let anchors: ReturnType<typeof measure> | undefined
    let active = false,
      painted = -1
    const surface = observeSurface(
      () => {
        if (!active || !draw || abort.signal.aborted) return
        const pulse = reduced.matches ? silent : energy.current,
          pose = shot.current
        if (pulse === lastPulse && prev === pose && painted === color.current) return
        if (prev !== pose) {
          const { a, b, c, base } = (anchors ??= measure())
          const mix = (x: number, y: number) => x + (y - x) * pose.bridge
          const rise = Math.min(1, Math.max(0, (pose.p - 2.76) / 0.51))
          const grow = rise * rise * (3 - 2 * rise)
          const middle = Math.sin(Math.PI * pose.bridge) ** 4
          const size =
            mix(a.width, b.width) +
            middle * Math.max(0, Math.min(base.width * 0.82, base.height * 1.36) - a.width) +
            (c.width - b.width) * grow
          const x =
            mix(a.x + a.width / 2, b.x + b.width / 2) -
            base.x +
            (c.x + c.width / 2 - b.x - b.width / 2) * grow
          const y =
            mix(a.y + a.height / 2, b.y + b.height / 2) -
            base.y +
            (c.y + c.height / 2 - b.y - b.height / 2) * grow
          const extent = size * overscan
          el.style.transform = `translate3d(${x - extent / 2}px,${y - extent / 2}px,0) scale(${extent / el.width})`
          if (!hardware) el.style.filter = pose.blur ? `blur(${1.7 * pose.blur}px)` : ''
        }
        prev = pose
        painted = color.current
        lastPulse = pulse
        const move = pulse.motion
        const optics = pose.optics
        const shotPose = move && optics ? { ...pose, optics: {
          ...optics, yaw: optics.yaw + 0.56 * move.yaw, pitch: optics.pitch + 0.68 * move.nod,
        } } : pose
        const rendered = draw(sources, shotPose, pulse, painted)
        // The footer may be visible before a fast swipe has settled or
        // before the visor has downloaded. Wait for its actual projection.
        el.toggleAttribute('data-landed', rendered && !!sources.occhiali && pose.p >= 3.55 &&
          (reduced.matches || (pose.p > 5.13 && (pose.blur ?? 0) < 0.16)))
      },
      () => (innerWidth < 761 ? 31 : 16),
    )
    const refresh = () => {
      prev = undefined
      surface.schedule()
    }
    let hardware: ReturnType<typeof createFlightGL> | undefined
    const init = () => {
      const gl =
        !software && el.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
      if (gl) {
        try {
          hardware = createFlightGL(gl)
          draw = hardware.draw
        } catch {
          // A WebGL canvas cannot switch context type. Remount it for 2D.
          setSoftware(true)
          return
        }
      } else draw = flight(el)
      el.style.width = el.width + 'px'
      el.dataset.renderer = gl ? 'webgl2' : 'canvas'
    }
    const lost = (e: Event) => {
      e.preventDefault()
      hardware = undefined
      draw = undefined
    }
    const restore = () => {
      init()
      refresh()
    }
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', restore)
    // Load in shot order, giving a deep link priority over the opening.
    // Yield between unpack operations so scrolling and sound keep running.
    let worker: Worker | undefined
    const prepare = (name: Form, bytes: ArrayBuffer) => {
      if (!worker) return Promise.resolve(unpack(name, new Uint16Array(bytes)))
      return new Promise<ReturnType<typeof unpack>>((resolve) => {
        // Keep the original buffer until the worker replies so a blocked
        // worker (e.g. standalone preview) can fall back without refetching.
        worker!.onmessage = ({ data }) => resolve(data)
        worker!.onerror = (event) => {
          event.preventDefault()
          worker?.terminate()
          worker = undefined
          resolve(unpack(name, new Uint16Array(bytes)))
        }
        worker!.postMessage({ name, bytes })
      })
    }
    const pending = new Set(forms)
    let loading = false, started = false
    const preload = async () => {
      if (!started || loading || !pending.size) return
      loading = true
      try {
        worker = new Formation()
      } catch {
        worker = undefined
      }
      while (pending.size && !abort.signal.aborted) {
        // Warm the next visible object, not the entire film on entry.
        if (!active && pending.size < forms.length) break
        const pinned = stage.parentElement!.getBoundingClientRect()
        const p = -pinned.top / Math.max(1, stage.clientHeight) - 2.25
        const current = p < -0.035 ? 0 : p < 1.12 ? 1 : p < 2.22 ? 2 : p < 3.27 ? 3 : 4
        const name = Array.from(pending).sort(
          (a, b) => Math.abs(forms.indexOf(a) - current) - Math.abs(forms.indexOf(b) - current),
        )[0]
        pending.delete(name)
        try {
          const response = await fetch(modelUrl(name), { signal: abort.signal })
          if (!response.ok) throw Error('Modello non disponibile')
          const bytes = await response.arrayBuffer()
          if (abort.signal.aborted) return
          if (!bytes.byteLength || bytes.byteLength % 8) throw Error('Dati incompleti')
          sources[name] = await prepare(name, bytes)
          if (abort.signal.aborted) return
          refresh()
          await new Promise((resolve) => setTimeout(resolve, 16))
        } catch {
          if (!abort.signal.aborted) setError(true)
        }
      }
      worker?.terminate()
      worker = undefined
      loading = false
    }
    const ahead = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        ahead.disconnect()
        init()
        started = true
        void preload()
      },
      { rootMargin: '0px 0px 550px 0px' },
    )
    ahead.observe(stage)
    const watch = new IntersectionObserver(
      ([entry]) => {
        active = entry.isIntersecting
        if (active) void preload()
        refresh()
      },
      { rootMargin: '90px 0px' },
    )
    watch.observe(stage)
    const layout = () => {
      anchors = undefined
      refresh()
    }
    const resize = new ResizeObserver(layout)
    for (const box of [
      stage,
      from,
      to,
      last,
      stage.querySelector('.rv-page')!,
      stage.querySelector('.rv-vision-frame')!,
    ])
      resize.observe(box)
    const changes = new MutationObserver(layout)
    changes.observe(stage.closest('.rt')!, { attributes: true, attributeFilter: ['data-started'] })
    changes.observe(stage.parentElement!, { attributes: true, attributeFilter: ['data-focus'] })
    reduced.addEventListener('change', refresh)
    return () => {
      abort.abort()
      worker?.terminate()
      hardware?.dispose()
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restore)
      surface.dispose()
      ahead.disconnect()
      watch.disconnect()
      resize.disconnect()
      changes.disconnect()
      reduced.removeEventListener('change', refresh)
    }
  }, [energy, shot, software])
  return (
    <>
      <canvas
        key={software ? 1 : 0}
        ref={node}
        className="rv-flight"
        role="img"
        aria-label="La corona con rubini si trasforma in un vinile, una città, una rete e un visore."
      />
      {error && <span className="rt-label">Modello non disponibile</span>}
    </>
  )
}

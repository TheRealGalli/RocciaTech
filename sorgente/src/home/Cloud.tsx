import { invalidate, observeSurface } from './resonance'
import { createSoftware } from './software'
import { useEffect, useRef, useState } from 'react'
import { createScene, modelUrl, rest, type Model, type Pulse } from './material'

export type Camera = { yaw: number; pitch: number; scatter: number; blur?: number }
type Props = {
  visible?: boolean
  model: Model
  mode: number
  energy: React.RefObject<Pulse>
  camera: React.RefObject<Camera>
}
export default function Cloud({ model, mode, energy, camera, visible = true }: Props) {
  const node = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('loading')
  const current = useRef(mode)
  const shown = useRef(visible)
  useEffect(() => {
    current.current = mode
    shown.current = visible
    invalidate()
  }, [mode, visible])
  const audio = model === 'cuffie'
  useEffect(() => {
    const el = node.current!,
      abort = new AbortController()
    let scene: ReturnType<typeof createScene> | undefined
    let first = true, available = 0, shownPoints = 0, lastDraw = 0
    let data: ArrayBuffer | undefined,
      active = false,
      lastMode = -1,
      software = false
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const silent = rest()
    let lastSignal: Pulse | undefined, lastCamera: Camera | undefined
    const surface = observeSurface(
      (now) => {
        if (!scene || !active || !shown.current || abort.signal.aborted) return
        const signal = motion.matches ? silent : energy.current
        const path = camera.current
        const mode = current.current
        const count = available / 8
        if (shownPoints === count && lastCamera === path && lastSignal === signal && mode === lastMode) return
        // New samples fill the same geometry smoothly. Never advance on a
        // hidden tab or change the trajectory just because a packet arrived.
        const dt = Math.min(42, now - lastDraw)
        shownPoints = !shownPoints || motion.matches || software ? count :
          Math.min(count, shownPoints + Math.ceil(dt * 530))
        lastDraw = now
        if (shownPoints < count) surface.schedule()
        lastCamera = path
        lastSignal = signal
        lastMode = mode
        const move = signal.motion
        scene.draw(path.yaw + (move?.yaw ?? 0), path.pitch + (move?.nod ?? 0),
          mode, signal, path.scatter, path.blur, shownPoints)
        if (first) {
          first = false
          setStatus('ready')
        }
      },
      () => (software ? 44 : 15),
    )
    function redraw() {
      lastCamera = undefined
      surface.schedule()
    }
    function resize() {
      const w = Math.min(
        software ? 720 : 1350,
        Math.round(el.clientWidth * Math.min(2, Math.max(1.48, devicePixelRatio))),
      )
      if (w && el.width !== w) {
        el.width = w
        el.height = audio ? w : Math.round(w / 1.52)
        redraw()
      }
    }
    function initialize() {
      if (abort.signal.aborted || !data) return
      const gl = el.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
      software = !gl
      el.dataset.renderer = gl ? 'webgl2' : 'canvas'
      if (gl) scene = createScene(gl, model, data, available)
      else {
        if (available < data.byteLength) return
        const cpu = createSoftware(el, model, data)
        scene = {
          draw(yaw, pitch, mode, signal, scatter, blur) {
            el.style.filter = blur ? `blur(${1.7 * blur}px)` : ''
            cpu.draw(yaw, pitch, mode, signal, scatter)
          },
          upload() {},
          dispose: cpu.dispose,
        }
      }
      resize()
      redraw()
    }
    function lost(e: Event) {
      e.preventDefault()
      scene = undefined
      first = true
      setStatus('loading')
    }
    async function load() {
      const response = await fetch(modelUrl(model), { signal: abort.signal })
      if (!response.ok) throw Error('Modello non trovato')
      const total = Number(response.headers.get('content-length'))
      // The headphone file interleaves all components. Its first third
      // already describes both cups and the band. Stream the remainder
      // into the same GPU buffer without a second request.
      if (audio && response.body && total === 288000 * 8 && !response.headers.get('content-encoding')) {
        const bytes = new Uint8Array(total)
        data = bytes.buffer
        const reader = response.body.getReader()
        let offset = 0
        for (;;) {
          const { value, done } = await reader.read()
          if (done || abort.signal.aborted) break
          bytes.set(value, offset)
          offset += value.length
          const end = offset - offset % 8
          if (end < total / 3 || (end < total && end - available < total / 12)) continue
          available = end
          if (scene) {
            scene.upload(end)
            redraw()
          } else if (!software || end === total) initialize()
        }
        if (offset !== total) throw Error('Modello incompleto')
      } else {
        data = await response.arrayBuffer()
        available = data.byteLength
        if (!available || available % 8) throw Error('Dati incompleti')
        initialize()
      }
    }
    let started = false
    const visibility = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting
      if (!started && active) {
        started = true
        load().catch((reason) => {
          if (!abort.signal.aborted) {
            console.error(reason)
            if (!scene) setStatus('unavailable')
          }
        })
      }
      redraw()
    })
    const size = new ResizeObserver(resize)
    size.observe(el)
    visibility.observe(el)
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', initialize)
    motion.addEventListener('change', redraw)
    return () => {
      abort.abort()
      surface.dispose()
      visibility.disconnect()
      size.disconnect()
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', initialize)
      motion.removeEventListener('change', redraw)
      scene?.dispose()
    }
  }, [audio, model, energy, camera])
  const label = audio ? 'Cuffie da studio' : 'Occhiali programmabili'
  return (
    <div className="rv-object" data-status={status}>
      {status !== 'ready' &&
        (audio ? (
          <img src={import.meta.env.BASE_URL + 'img/mcp-cuffie.webp'} fetchPriority="high" alt={label} />
        ) : (
          <span>{status === 'loading' ? 'Caricamento…' : 'Vista 3D non disponibile'}</span>
        ))}
      <canvas ref={node} role="img" aria-label={label + ' in particelle 3D'} />
    </div>
  )
}

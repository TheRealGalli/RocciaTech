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
    let first = true
    let data: ArrayBuffer | undefined,
      active = false,
      lastMode = -1,
      software = false
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const silent = rest()
    let lastSignal: Pulse | undefined, lastCamera: Camera | undefined
    const surface = observeSurface(
      () => {
        if (!scene || !active || !shown.current || abort.signal.aborted) return
        const signal = motion.matches ? silent : energy.current
        const path = camera.current
        const mode = current.current
        if (lastCamera === path && lastSignal === signal && mode === lastMode) return
        lastCamera = path
        lastSignal = signal
        lastMode = mode
        scene.draw(path.yaw, path.pitch, mode, signal, path.scatter, path.blur)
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
      if (gl) scene = createScene(gl, model, data)
      else {
        const cpu = createSoftware(el, model, data)
        scene = {
          draw(yaw, pitch, mode, signal, scatter, blur) {
            el.style.filter = blur ? `blur(${1.7 * blur}px)` : ''
            cpu.draw(yaw, pitch, mode, signal, scatter)
          },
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
    let started = false
    const visibility = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting
      if (!started && active) {
        started = true
        fetch(modelUrl(model), { signal: abort.signal })
          .then((response) => {
            if (!response.ok) throw Error('Modello non trovato')
            return response.arrayBuffer()
          })
          .then((buf) => {
            data = buf
            initialize()
          })
          .catch((reason) => {
            if (!abort.signal.aborted) {
              console.error(reason)
              setStatus('unavailable')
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

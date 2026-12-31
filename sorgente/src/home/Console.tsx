import { invalidate, makeResonance, address, pulseAt } from './resonance'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { movement, neutral } from './movement'
import waves from '../onde.json'
import { tones, type Pulse } from './material'
import PlayerShell from './PlayerShell'
import './player.css'

const tracks = [
  ['Supercastle', 'Dub techno'],
  ['Assedio', 'Hard techno'],
  ['Ferro', 'Rock / metal'],
  ['Eclisse', 'Cinematic'],
]
const trackUrl = (index: number) => import.meta.env.BASE_URL + 'audio/supercastle-' + (index + 1) + '.mp3'
const length = 28.23528125
const stamp = (time: number) => '0:' + String(Math.floor(time)).padStart(2, '0')
function Wave({
  i,
  progress,
  repaint,
  active,
  compact,
  onSeek,
}: {
  i: number
  progress: React.RefObject<number>
  repaint: React.RefObject<() => void>
  active: boolean
  compact: boolean
  onSeek: (t: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const g = canvas.getContext('2d')
    if (!g) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const resonance = makeResonance()
    const paint = () => {
      if (input.current) {
        input.current.value = String(progress.current)
        input.current.setAttribute('aria-valuetext', stamp(progress.current))
      }
      if (compact) return
      const k = Math.min(devicePixelRatio, 2),
        w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
        canvas.width = Math.round(w * k)
        canvas.height = Math.round(h * k)
      }
      g.setTransform(k, 0, 0, k, 0, 0)
      g.clearRect(0, 0, w, h)
      const n = Math.max(1, Math.min(240, Math.round(w / 3.9))),
        stride = w / n
      const end = (progress.current / length) * w
      const motion = active && !reduced.matches
      const pulse = motion ? pulseAt(i, progress.current) : null
      const power = pulse ? (pulse.bass + pulse.attack) * 0.5 : 0
      const field = pulse ? resonance('vinile', i, pulse) : null
      const { accent, tint } = tones[i]
      if (motion) {
        const glow = g.createRadialGradient(end, h / 2, 0, end, h / 2, 30 + power * 30)
        glow.addColorStop(0, accent + '4a')
        glow.addColorStop(1, accent + '00')
        g.fillStyle = glow
        g.fillRect(0, 0, w, h)
      }
      g.font = '8px "JetBrains Mono", monospace'
      for (let j = 0; j < n; j++) {
        const amp = waves[i][Math.floor((j * 240) / n)]
        const x = (j + 0.5) * stride
        const distance = Math.abs(x - end)
        const at = address(distance / w)
        const ripple = field?.[at] ?? 0
        const gain = 0.8 + power * 0.14 + ripple * 0.42
        const y = Math.max(2, Math.min(h - 2, Math.pow(amp, 1.12) * h * gain))
        const top = (h - y) / 2
        const bar = Math.max(1.4, Math.min(3, stride * 0.53))
        g.fillStyle = motion && distance < 8 ? tint : x < end ? accent : amp > 0.69 ? '#cdcbc8' : '#85827f'
        g.fillRect(x - bar / 2, top, bar, y)
        if (top > 3 && j % 3 !== 2) {
          const sign = j % 2 ? -1 : 1
          const lift = field ? field[at + 2] * 8 : 0
          if (field && j % 3 === 0) {
            g.globalAlpha = Math.min(1, field[at + 1] + field[at + 2] * 0.55)
            g.fillStyle = tint
            g.fillRect(x - 0.8 + 3 * ripple, h / 2 - sign * (y / 2 + 2 + lift), 1.5, 1.5)
          }
          const dot = h / 2 + sign * (y / 2 + 3 + lift)
          g.fillStyle = accent
          g.globalAlpha = 0.38 + power * 0.55
          if (motion && j % 7 === 0 && top > 8) g.fillText(j % 2 ? '+' : ':', x - 2, dot + 3)
          else g.fillRect(x - 0.7, dot - 0.7, 1.4, 1.4)
          g.globalAlpha = 1
        }
      }
      g.fillStyle = accent
      g.fillRect(Math.min(end, w - 2), 0, 2, h)
    }
    repaint.current = paint
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    paint()
    return () => {
      observer.disconnect()
      repaint.current = () => {}
    }
  }, [i, active, compact, progress, repaint])
  return (
    <div className="rt-wave">
      <canvas aria-hidden="true" ref={ref} />
      <input
        type="range"
        min="0"
        max={length}
        step=".05"
        ref={input}
        defaultValue={0}
        onChange={(e) => onSeek(+e.target.value)}
        aria-label="Posizione nell’estratto"
      />
    </div>
  )
}

export default function RocciaPlayer({
  energy,
  index,
  setIndex,
  onPlayingChange,
}: {
  energy: React.RefObject<Pulse>
  index: number
  setIndex: (n: number) => void
  onPlayingChange?: (playing: boolean) => void
}) {
  const audio = useRef<HTMLAudioElement>(null),
    [position, setTime] = useState(0)
  const [playing, setPlaying] = useState(false),
    [failed, setFailed] = useState(false)
  const ring = useRef<HTMLButtonElement>(null)
  const mini = useRef<HTMLElement>(null)
  const repaint = useRef(() => {})
  const player = useRef<HTMLDivElement>(null)
  const [started, setStarted] = useState(false)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    onPlayingChange?.(playing)
  }, [playing, onPlayingChange])
  useEffect(() => {
    if (!started) return
    const observer = new IntersectionObserver(([entry]) => setCompact(entry.intersectionRatio < 0.2), {
      threshold: [0, 0.2],
      rootMargin: '-52px 0px 0px',
    })
    observer.observe(player.current!)
    return () => observer.disconnect()
  }, [started])
  const intended = useRef(false),
    cursor = useRef(0),
    serial = useRef(0)
  const play = () => {
    const el = audio.current!,
      id = ++serial.current
    intended.current = true
    setFailed(false)
    el.play().catch(() => {
      if (id === serial.current && intended.current) {
        intended.current = false
        setPlaying(false)
        setFailed(true)
      }
    })
  }
  const toggle = () => {
    const el = audio.current!
    if (!el.paused) {
      intended.current = false
      el.pause()
      cursor.current = el.currentTime
      setTime(el.currentTime)
      repaint.current()
    } else {
      if (failed) el.load()
      if (el.ended || cursor.current >= length - 0.02) seek(0)
      play()
    }
  }
  const seek = (t: number) => {
    const el = audio.current!
    cursor.current = t
    setTime(t)
    repaint.current()
    if (el.readyState >= 1) el.currentTime = t
    if (el.paused) {
      const sample = pulseAt(index, t)
      sample.motion = movement(index, sample, energy.current.motion ?? neutral, 1)
      energy.current = sample
      invalidate()
    }
  }
  const change = (delta: number, restart = false) => {
    const el = audio.current!,
      next = (index + delta + tracks.length) % tracks.length
    const time = restart || el.ended ? 0 : el.readyState ? el.currentTime : cursor.current
    const resume = intended.current
    serial.current++
    el.pause()
    setTime(time)
    cursor.current = time
    setIndex(next)
    setFailed(false)
    // Cambia la sorgente una sola volta, nel gesto che autorizza la riproduzione.
    el.preload = 'metadata'
    el.src = trackUrl(next)
    if (resume) play()
    else {
      const sample = pulseAt(next, time)
      if (time) sample.motion = movement(next, sample, energy.current.motion ?? neutral, 1)
      energy.current = sample
      invalidate()
    }
  }
  useEffect(() => {
    if (!playing) return
    const period = 1000 / 60
    let frame = 0, last = 0,
      next = 0
    const tick = (t: number) => {
      const el = audio.current!
      if (t + 0.5 >= next && el.readyState >= 2 && !el.paused) {
        next = (next && t - next < period ? next : t) + period
        const at = Math.min(length, el.currentTime)
        // The text clock is the only React state that advances during playback.
        // Paint directly from the audio clock between whole seconds.
        if (Math.floor(at) !== Math.floor(cursor.current)) setTime(at)
        cursor.current = at
        const pulse = pulseAt(index, at)
        pulse.motion = movement(index, pulse, energy.current.motion ?? neutral,
          last ? Math.min(0.06, (t - last) / 1000) : 1 / 60)
        last = t
        energy.current = pulse
        if (mini.current) mini.current.style.setProperty('--progress', String(at / length))
        else repaint.current()
        invalidate()
        const level = energy.current
        ring.current?.style.setProperty('--level', String(0.68 * level.bass + 0.55 * level.attack))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      // Freeze at the current pose while paused or buffering the next mix.
      ring.current?.style.removeProperty('--level')
    }
  }, [playing, index, energy])
  const [name, style] = tracks[index]
  const root = compact && player.current?.closest('.rt')
  const playLabel = failed ? 'Riprova' : playing ? 'Pausa' : 'Ascolta ' + name
  const next = (
    <button onClick={() => change(1)} aria-label="Arrangiamento successivo">
      <Icon name="next" size={17} />
    </button>
  )
  const prev = (
    <button onClick={() => change(-1)} aria-label="Arrangiamento precedente">
      <Icon name="prev" size={17} />
    </button>
  )
  return (
    <div
      ref={player}
      className="rt-console rv-player"
      data-running={playing}
      role="region"
      aria-label="Ascolta quattro arrangiamenti di Supercastle"
    >
      <PlayerShell energy={energy} mode={index} />
      <audio
        ref={audio}
        preload="none"
        src={trackUrl(0)}
        onLoadedMetadata={() => {
          const el = audio.current!
          if (Math.abs(el.currentTime - cursor.current) > 0.05) el.currentTime = cursor.current
        }}
        onPlaying={() => {
          setStarted(true)
          setPlaying(true)
        }}
        onPause={(event) => {
          if (event.currentTarget.paused && !event.currentTarget.ended) {
            intended.current = false
            setPlaying(false)
          }
        }}
        onEnded={() => {
          if (intended.current) change(1, true)
        }}
        onError={() => {
          setFailed(true)
          setPlaying(false)
          intended.current = false
        }}
      />
      <button ref={ring} className="rt-play" data-playing={playing} onClick={toggle} aria-label={playLabel}>
        <span className="rv-halo" aria-hidden="true" />
        <Icon name={playing ? 'pause' : 'play'} size={21} />
      </button>
      <div className="rt-track" aria-live="polite">
        <strong>{failed ? 'Riprova l’ascolto' : name}</strong>
        <span>
          {style} <i>· 136 BPM</i>
        </span>
      </div>
      <div className="rt-seek">
        <Wave
          i={index}
          progress={cursor}
          repaint={repaint}
          compact={compact}
          active={playing && !compact}
          onSeek={seek}
        />
        <div className="rt-time">
          {stamp(position)} <span>/ {stamp(length)}</span>
        </div>
      </div>
      <div className="rt-versions">
        {prev}
        <span>
          <span className="rt-counter-label">MIX </span>0{index + 1}
          <i> / 04</i>
        </span>
        {next}
      </div>
      {root &&
        createPortal(
          <aside
            ref={mini}
            className="rv-mini"
            aria-label="Lettore compatto"
            style={
              {
                '--orange': tones[index].accent,
                '--progress': cursor.current / length,
              } as React.CSSProperties
            }
          >
            <button className="rv-mini-play" onClick={toggle} aria-label={playLabel}>
              <Icon name={playing ? 'pause' : 'play'} size={16} />
            </button>
            <button
              className="rv-mini-name"
              onClick={() => player.current?.scrollIntoView({ block: 'center' })}
              aria-label={'Torna al lettore di ' + name}
            >
              <strong>{failed ? 'Riprova' : name}</strong>
              <span>{style}</span>
            </button>
            {prev}
            {next}
          </aside>,
          root,
        )}
    </div>
  )
}

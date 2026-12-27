import { useFilmScroll } from './filmScroll'
import { invalidate } from './resonance'
import { useRef, useState } from 'react'
import { tratto, dolce, lim } from '../roccia'
import { Icon } from './Icon'
import Letters, { type Score, type Shot } from './Letters'
import './journey.css'

const stages = [
  {
    name: 'Musica',
    time: 'Oggi',
    brand: 'Roccia',
    title: 'MCP',
    words: 'Il tuo studio, aperto all’AI.',
    copy: 'Roccia MCP è già disponibile. Ora lavoriamo sull’ascolto del mix, sulle forme d’onda e su nuovi strumenti per la tua libreria.',
  },
  {
    name: 'Giochi',
    time: 'Medio termine',
    brand: 'Roccia',
    title: 'Vision',
    words: 'Dalla scena al gioco.',
    copy: 'Il prossimo passo è un motore di gioco open source. Con l’AI potrai combinare modelli e texture, costruire livelli e muovere le telecamere.',
  },
  {
    name: 'Cloud',
    time: 'Lungo termine',
    brand: 'Roccia',
    title: 'Cloud',
    words: 'Lo stesso mondo. Più giocatori.',
    copy: 'Vogliamo offrire server per pubblicare i giochi e giocare insieme, anche in streaming da computer e telefono.',
  },
  {
    name: 'Hardware',
    time: 'Lungo termine',
    brand: 'Roc',
    title: 'Hardware',
    words: 'La realtà virtuale di Roccia Vision.',
    copy: 'Vogliamo progettare i nostri circuiti e dispositivi. Il primo concept è un paio di occhiali programmabili per il palco del King.',
  },
]
const ids = ['musica', 'giochi', 'cloud', 'hardware']

// One pinned shot. Landmarks are expressed in screen heights, so reverse
// scrolling follows the very same path, including every material transfer.
const pre = 2.25
const total = 5.2
const marks = [0.12, 1.28, 2.36, 3.55]
const span = (t: number, a: number, b: number) => dolce(tratto(t, a, b))
// Begin the same shot below the viewport, before the stage pins. A fast
// entry can no longer bypass the fold from the studio into the metal.
const filmDistance = (t: number) => lim(t * (pre + total + 2) - 1, -1, pre + total)
const marker = (p: number) => ({ top: 'calc(' + (pre + p) * 100 + 'svh + 52px)' })
export default function Journey(props: Score) {
  const stage = useRef<HTMLElement>(null)
  const shot: Shot = useRef({ p: -pre, bridge: 0, arrival: 1 })
  const [focus, setFocus] = useState(-1)
  const prev = useRef(-1)
  useFilmScroll(stage, filmDistance, (position, blur, reduced, el) => {
    const at = Math.max(0, position) - pre
    el.toggleAttribute('data-entering', position < -0.06 && position > -1)
    const arrival = reduced ? 0 : tratto(-position, 0.04, 0.73)
    const index = at < -0.47 ? -1 : at < 0.82 ? 0 : at < 1.91 ? 1 : at < 3.01 ? 2 : 3
    if (index !== prev.current) {
      prev.current = index
      setFocus(index)
    }
    const p = reduced ? (index < 0 ? -pre : marks[index]) : at
    const bridge = span(p, -0.95, -0.035)
    const turn = span(p, 3.54, 5.16)
    const burst =
      span(p, 3.54, 3.93) * (1 - span(p, 3.93, 4.32)) * 0.72 + span(p, 4.31, 4.72) * (1 - span(p, 4.72, 5.17))
    const incoming = 1 - span(p, 3.19, 3.55)
    const optics = {
      yaw: -0.52 * incoming + turn * Math.PI * 2,
      pitch: -0.27 * Math.sin(Math.PI * turn),
      scatter: Math.max(0.46 * incoming, burst),
    }
    shot.current = { p, bridge, optics, blur, arrival }
    const d = Math.min(...[0.82, 1.91, 3.01].map((x) => Math.abs(p - x)))
    el.style.setProperty('--intro', String(1 - span(p, -0.98, -0.66)))
    el.style.setProperty('--tour', String(span(p, -0.35, -0.055)))
    el.style.setProperty('--fade', String(0.72 + 0.28 * span(d, 0, 0.14)))
    el.style.setProperty('--pass', String(Math.min(1, Math.max(0, p / 3.55))))
    el.style.setProperty('--ice', String(span(p, 2.43, 3.54)))
    el.style.setProperty('--cross', String(bridge))
    invalidate()
  })
  return (
    <section
      className="rv-film"
      ref={stage}
      id="vision"
      style={{ height: (pre + total + 1) * 100 + 'svh' }}
      data-focus={focus}
    >
      <i className="rv-marker" id="roadmap" style={marker(0)} aria-hidden="true" />
      {ids.map((id, i) => (
        <i className="rv-marker" aria-hidden="true" key={id} id={id} style={marker(marks[i])} />
      ))}
      <i className="rv-marker" id="sogno" style={marker(5.19)} aria-hidden="true" />
      <div className="rv-stage">
        <div className="rv-cinema" inert={focus !== -1}>
          <div className="rv-sticky">
            <div className="rt-wrap rv-vision-frame">
              <div className="rv-copy">
                <div className="rt-kicker">Ricerca e sviluppo</div>
                <h2>
                  Roccia <em>Vision</em>
                </h2>
                <p>Una nuvola, infinite forme.</p>
                <p>Scorri per cambiare forma. Con la musica, ogni superficie vibra a modo suo.</p>
                <a className="rt-link" href="#roadmap">
                  Le prossime tappe <Icon name="down" size={16} />
                </a>
              </div>
              <figure className="rv-hero-object">
                <div className="rv-letters" aria-hidden="true" />
                <figcaption className="rt-label">
                  <span>Corona</span> 196.608 particelle
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
        <div className="rv-road" data-focus={focus} inert={focus < 0}>
          <div className="rv-sticky">
            <div className="rt-wrap rv-journey">
              <div className="rv-path">
                <h2 className="rt-kicker">Roadmap</h2>
                <nav aria-label="Le tappe di Roccia Tech">
                  {stages.map(({ name }, i) => (
                    <a key={name} href={'#' + ids[i]} aria-current={i === focus ? 'step' : undefined}>
                      <b>0{i + 1}</b> {name}
                    </a>
                  ))}
                </nav>
              </div>
              <div className="rv-page">
                <div className="rv-copy" style={{ opacity: 'var(--fade,1)' }}>
                  {stages.map(({ brand, time, title, words, copy }, i) => (
                    <article key={i} hidden={i !== focus}>
                      <div className="rt-label rv-stage-time">{time}</div>
                      <h3>
                        {brand} <em>{title}</em>
                      </h3>
                      <p>{words}</p>
                      <p>{copy}</p>
                      {i === 3 && (
                        <a href="?armatura" className="rt-link">
                          Il nostro sogno <Icon name="right" size={18} />
                        </a>
                      )}
                    </article>
                  ))}
                </div>
                <div className="rv-shapes">
                  <div className="rv-geometry">
                    <div className="rv-letters" aria-hidden="true" />
                  </div>
                  <div className="rv-eyewear" aria-hidden={focus !== 3} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <Letters {...props} shot={shot} />
      </div>
    </section>
  )
}

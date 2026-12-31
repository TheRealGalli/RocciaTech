import Finale from './home/Finale'
import Overture from './home/Overture'
import { invalidate } from './home/resonance'
import { useCallback, useRef, useState } from 'react'
import RocciaPlayer from './home/Console'
import Signal from './home/Signal'
import { Icon } from './home/Icon'
import './home/home.css'
import Header from './home/Header'
import Studio from './home/Studio'
import Cloud from './home/Cloud'
import { rest, tones } from './home/material'
import './home/lab.css'

import Footer from './home/Footer'
import Journey from './home/Journey'
import { tratto } from './roccia'
import { useFilmScroll } from './home/filmScroll'

const studio = 'https://rocciamcp.com/'

export default function Home() {
  const section = useRef<HTMLElement>(null),
    camera = useRef({ yaw: 0, pitch: 0, scatter: 0, blur: 0 })
  const [started, begin] = useState(false),
    [playing, run] = useState(false)
  const playback = useCallback((active: boolean) => {
    if (active) begin(true)
    run(active)
  }, [])
  useFilmScroll(
    section,
    (t) => tratto(t, 0.51, 0.92),
    (position, blur, reduced, el) => {
      const gone = reduced ? 0 : position
      camera.current = { yaw: -gone * 1.07, pitch: gone * 0.22, scatter: 0, blur }
      invalidate()
      el.style.setProperty('--exit', String(gone))
    },
  )
  const energy = useRef(rest()),
    [mode, setMode] = useState(0)
  return (
    <div
      className="rt"
      data-playing={playing}
      data-started={started}
      style={{ '--orange': tones[mode].accent } as React.CSSProperties}
    >
      <a className="rt-skip" href="#mcp">
        Vai al contenuto
      </a>
      <Header />
      <main>
        <section
          ref={section}
          className="rt-hero"
          data-mode={mode}
          style={{ '--orange': tones[mode].accent } as React.CSSProperties}
          id="mcp"
          aria-labelledby="rt-title"
        >
          <Signal energy={energy} mode={mode} />
          <div className="rt-wrap">
            <div className="rt-scene">
              <div className="rt-figure">
                <Cloud camera={camera} model="cuffie" energy={energy} mode={mode} />
              </div>
              <div className="rt-hero-copy">
                <p className="rt-eyebrow">
                  <span className="rt-bars" aria-hidden="true">
                    {[7, 14, 22, 10, 17, 7].map((h, i) => (
                      <i key={i} style={{ height: h }} />
                    ))}
                  </span>
                  Audio + Vision · Gratis e open source
                </p>
                <h1 id="rt-title">
                  Roccia <em>MCP</em>
                </h1>
                <p className="rt-lead">Dalla prima nota all’ultima scena.</p>
                <p className="rt-copy">
                  Crea musica con Roccia Audio, modelli 3D e video con Roccia Vision. La tua AI scrive il codice, il tuo computer lo esegue.
                </p>
                <div className="rt-actions">
                  <a className="rt-primary" href={studio} target="_blank" rel="noopener noreferrer">
                    Apri Roccia MCP <Icon name="out" size={19} />
                  </a>
                  <a className="rt-secondary" href="#vision">
                    Scopri Vision <Icon name="down" size={17} />
                  </a>
                </div>
              </div>
            </div>
            <RocciaPlayer onPlayingChange={playback} energy={energy} index={mode} setIndex={setMode} />
          </div>
        </section>
        <Studio energy={energy} mode={mode} />
        <Journey energy={energy} mode={mode} />
        <Overture energy={energy} mode={mode} />
      </main>
      <Footer />
      <Finale energy={energy} mode={mode} />
    </div>
  )
}

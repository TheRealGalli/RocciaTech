import Bands from './Bands'
import type { Score } from './Letters'
import { useAvanza, tratto, dolce, fermo } from '../roccia'
import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import './studio.css'

const studio = 'https://rocciamcp.com/'
const repo = 'https://github.com/TheRealGalli/roccia-mcp'
const B = import.meta.env.BASE_URL

const steps = [
  {
    label: 'Componi',
    image: B + 'img/mcp-studio.webp',
    alt: 'Supercastle nella Tela di Roccia MCP, con le note del beat e le tracce di voce e doppie.',
    text: 'Descrivi il beat. L’AI scrive le note e il tuo computer le suona con campioni e sintetizzatori.',
    sample: 'Scrivi otto battute hip hop a 96 BPM. Fai entrare il basso alla quinta.',
  },
  {
    label: 'Rifinisci',
    image: B + 'img/mcp-libreria.webp',
    alt: 'La Libreria di Roccia MCP con i suoni per la traccia di accordi di Supercastle.',
    text: 'Apri la Libreria. Prova più suoni sulla stessa melodia e confrontali con la voce registrata.',
    sample: 'Prova tre pianoforti sugli stessi accordi. Lascia intatta la voce.',
  },
  {
    label: 'Esporta',
    image: B + 'img/mcp-master.webp',
    alt: 'Il vinile del master di Supercastle pronto per l’ascolto in Roccia MCP.',
    text: 'Ascolta il master o continua il lavoro nel tuo studio con le tracce audio separate e le note in MIDI.',
    sample: 'Prepara il master in WAV e MP3. Esporta il MIDI e le tracce separate.',
  },
]

export default function Studio(props: Score) {
  const stage = useRef<HTMLElement>(null)
  useAvanza(stage, 'passa', (t, el) => {
    if (!fermo) el.style.setProperty('--reveal', String(1 - dolce(tratto(t, 0.12, 0.43))))
  })
  const [i, choose] = useState(0),
    [copied, confirm] = useState(false),
    [manual, setManual] = useState(false)
  const text = useRef<HTMLSpanElement>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(steps[i].sample)
      confirm(true)
    } catch {
      const selection = window.getSelection()
      selection?.selectAllChildren(text.current!)
      setManual(true)
    }
  }
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => confirm(false), 2000)
      return () => clearTimeout(id)
    }
  }, [copied])
  return (
    <section ref={stage} id="tecnologia" className="rt-section rt-studio" aria-labelledby="rt-studio-title">
      <div className="rt-wrap">
        <div className="rt-kicker">Composizione e produzione</div>
        <h2 id="rt-studio-title">Roccia <em>Audio</em></h2>
        <div className="rt-workspace">
          <div className="rt-tour">
            <p>
              Parti dalla tua voce o da un’idea. Con la tua AI puoi scrivere un brano, cambiare un singolo suono e confrontare le versioni.
            </p>
            <div className="rt-choices" role="group" aria-label="Fasi di produzione">
              {steps.map(({ label }, j) => (
                <button
                  key={label}
                  aria-pressed={i === j}
                  onClick={() => {
                    choose(j)
                    confirm(false)
                    setManual(false)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <p className="rt-step rt-studio-stack">
                {steps.map(({ label, text }, j) => (
                  <span key={label} aria-hidden={i !== j}>
                    {text}
                  </span>
                ))}
              </p>
              <div className="rt-prompt">
                <div>
                  <span className="rt-label">Prova con la tua AI</span>
                  <button aria-label="Copia richiesta" title="Copia richiesta" onClick={copy}>
                    <small>{copied ? 'Copiato' : manual ? 'Copia il testo' : 'Copia'}</small>
                    <Icon name={copied ? 'check' : 'copy'} size={15} />
                  </button>
                </div>
                <p className="rt-studio-stack">
                  {steps.map(({ label, sample }, j) => (
                    <span key={label} aria-hidden={i !== j} ref={i === j ? text : null}>
                      {sample}
                    </span>
                  ))}
                </p>
              </div>
            </div>
            <a
              className="rt-link"
              href={repo + '#readme'}
              target="_blank"
              rel="noopener noreferrer"
            >
              Inizia su GitHub <Icon name="out" size={17} />
            </a>
          </div>
          <a className="rt-screen" href={studio} target="_blank" rel="noopener noreferrer">
            {steps.map(({ label, image, alt }, j) => (
              <img
                key={label}
                loading="lazy"
                src={image}
                width="1950"
                height="1053"
                alt={alt}
                aria-hidden={i !== j}
              />
            ))}
            <span>
              Apri lo studio <Icon name="out" size={16} />
            </span>
          </a>
        </div>
        <aside className="rt-studio-analysis" aria-labelledby="rt-analysis-title">
          <div>
            <span className="rt-label">Audio + Vision</span>
            <h3 id="rt-analysis-title">Il ritmo prende forma</h3>
          </div>
          <p>
            Premi play e cambia arrangiamento. Bassi, medi e alti muovono le particelle delle cuffie e della corona che trovi più avanti.
          </p>
          <Bands {...props} />
        </aside>
      </div>
    </section>
  )
}

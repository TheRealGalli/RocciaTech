import { useRef, useState, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, img, fermo } from '../roccia'
import { suona } from '../suono'
import ShinyText from '../reactbits/ShinyText'
import Voce from '../Voce'
import './gambe.css'

/* Gambe: una carrellata dall'alto verso il basso lungo una gamba alta quasi due schermi.
   La camera (--fy = punto dell'immagine, in frazione dell'altezza, tenuto all'altezza --A dello schermo)
   scende a gradini morbidi: si ferma su anca, ginocchio e caviglia, dove un anello ambra si stringe
   attorno al motore e ruota, poi arriva alla suola, che si posa su una riga di terreno.
   A lato, una linea sottile è l'asta portante: si riempie mentre scendi e finisce a terra. */

// Centri dei tre motori nell'immagine gamba.webp (864×1152), in % di larghezza e altezza; d = diametro dell'anello in % della larghezza.
const MOTORI = [
  { x: 42.0, y: 13.5, d: 16 },   // anca: disco grande sotto la staffa
  { x: 44.2, y: 50.8, d: 12 },   // ginocchio
  { x: 40.5, y: 84.6, d: 11 },   // caviglia, sopra lo stivale
]

// Scaletta della scena (t da 0 a 1). Le soste sono i tratti piatti tra un viaggio e l'altro.
const FY0 = 0.12
const VIAGGI: [number, number, number][] = [   // [inizio, fine, quanto scende]
  [0.00, 0.08, 0.02],   // arrivo sull'anca
  [0.20, 0.36, 0.36],   // anca → ginocchio
  [0.50, 0.66, 0.30],   // ginocchio → caviglia
  [0.80, 0.90, 0.06],   // caviglia → suola
]
const FY1 = VIAGGI.reduce((s, v) => s + v[2], FY0)   // 0.86: la suola si posa a terra
const ANELLI: [number, number][] = [[0.06, 0.14], [0.36, 0.43], [0.66, 0.73]]
const ETICHETTE: [number, number, number, number][] = [   // entra da..a, esce da..a
  [0.08, 0.15, 0.20, 0.25],
  [0.38, 0.45, 0.50, 0.55],
  [0.68, 0.76, 0.80, 0.84],
]
const CAVIGLIA = 'CAVIGLIA'
// voci sui motori (componente comune Voce): dalla parte opposta al nome grande della sosta, che non devono coprire
const VOCI = [
  { lato: 'dx', lungo: 15, nome: 'Motore 1 di 3', evita: '.gb-anca, .gb-intro' },
  { lato: 'sx', lungo: 12, nome: 'Motore 2 di 3', evita: '.gb-ginocchio' },
  { lato: 'dx', lungo: 11, nome: 'Motore 3 di 3', evita: '.gb-caviglia' },
] as const

export default function Gambe() {
  const ref = useRef<HTMLElement>(null)
  const chiusi = useRef<boolean[] | null>(null)   // null finché non si è letto il primo valore (niente suoni all'arrivo a metà pagina)
  const [fine, setFine] = useState(fermo)
  const fineRef = useRef(fermo)

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    const s = el.style
    let fy = FY0
    for (const [a, b, d] of VIAGGI) fy += d * dolce(tratto(t, a, b))
    s.setProperty('--fy', fy.toFixed(4))
    s.setProperty('--asta', ((fy - FY0) / (FY1 - FY0)).toFixed(4))

    const stato = ANELLI.map(([a, b], i) => {
      const r = tratto(t, a, b)
      // dopo la sua sosta l'anello resta acceso ma più tenue
      const dopo = i < 2 ? tratto(t, ANELLI[i + 1][0] - 0.1, ANELLI[i + 1][0]) : tratto(t, 0.82, 0.88)
      s.setProperty(`--r${i + 1}`, dolce(r).toFixed(4))
      s.setProperty(`--q${i + 1}`, (dolce(r) * (1 - 0.6 * dopo)).toFixed(4))
      const [ea, eb, oa, ob] = ETICHETTE[i]
      s.setProperty(`--e${i + 1}`, dolce(tratto(t, ea, eb)).toFixed(4))
      s.setProperty(`--o${i + 1}`, (1 - tratto(t, oa, ob)).toFixed(4))
      return r >= 1
    })

    s.setProperty('--intro', (1 - tratto(t, 0.02, 0.08)).toFixed(4))
    s.setProperty('--sc', tratto(t, 0.46, 0.72).toFixed(4))
    s.setProperty('--suolo', dolce(tratto(t, 0.86, 0.92)).toFixed(4))
    s.setProperty('--fin', dolce(tratto(t, 0.9, 0.98)).toFixed(4))

    // Suono: un servo ogni volta che un anello si chiude; si riarma quando torni sopra la sua sosta.
    const prima = chiusi.current
    if (!prima) chiusi.current = stato
    else stato.forEach((chiuso, i) => {
      if (chiuso && !prima[i]) { suona('servo'); prima[i] = true }
      else if (!chiuso && t < ANELLI[i][0]) prima[i] = false
    })

    // lo stato React cambia solo al passaggio di fase (finale sì/no), non a ogni fotogramma
    const f = t > 0.9
    if (f !== fineRef.current) { fineRef.current = f; setFine(f) }
  })

  return (
    <section ref={ref} className={`s-gambe${fermo ? ' gb-fermo' : ''}`} id="gambe" aria-labelledby="gambe-titolo">
      <div className="gb-scena">
        {/* la gamba e i suoi anelli: tutto si muove insieme con la camera */}
        <div className="gb-gamba">
          <img src={img('gamba')} alt="La gamba di Fanteria 01 di profilo: tre motori circolari ad anca, ginocchio e caviglia, un’asta portante esterna e lo stivale" width={864} height={1152} loading="lazy" decoding="async" />
          {MOTORI.map((m, i) => (
            <div key={i} className={`gb-anello gb-a${i + 1}`} aria-hidden="true"
              style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.d}%` } as CSSProperties}>
              <svg viewBox="0 0 100 100">
                <circle className="gb-tacche" cx="50" cy="50" r="48.5" />
                <circle className="gb-giro" cx="50" cy="50" r="44" />
                <circle className="gb-punto" cx="50" cy="6" r="2.2" />
              </svg>
            </div>
          ))}
          {MOTORI.map((m, i) => (
            <Voce key={i} scena={ref} vita={ETICHETTE[i] as [number, number, number, number]} x={m.x} y={m.y}
              lato={VOCI[i].lato} lungo={VOCI[i].lungo} nome={VOCI[i].nome} evita={VOCI[i].evita} />
          ))}
        </div>

        {/* asta portante: linea verticale che si riempie, poi il terreno */}
        <div className="gb-asta" aria-hidden="true"><i /><span>Asta portante · fino alla suola</span></div>
        <div className="gb-suolo" aria-hidden="true"><i /><span>L'asta porta il peso a terra</span></div>

        {!fermo && (
          <header className="gb-intro">
            <p className="eyebrow">Gambe</p>
            <h2 id="gambe-titolo" className="h2">Tre motori per gamba.</h2>
          </header>
        )}

        <div className="gb-et gb-anca">
          <p className="gb-nome">Anca</p>
        </div>
        <div className="gb-et gb-ginocchio">
          <i className="gb-fessura" aria-hidden="true" />
          <div className="gb-maschera">
            <p className="gb-nome">Ginocchio</p>
            </div>
        </div>
        <div className="gb-et gb-caviglia">
          <p className="gb-nome" aria-label="Caviglia">
            {[...CAVIGLIA].map((c, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{c}</span>)}
            <b aria-hidden="true">_</b>
          </p>
        </div>

        <p className="gb-scale"><span>Le scale non pesano più.</span></p>

        <p className="gb-finale">
          Ore di cammino,<br />
          {fine
            ? <ShinyText text="non minuti." color="#F28C28" shineColor="#FFE2B8" trigger="view" speed={1.6} shineWidth={30} />
            : <span className="gb-ambra">non minuti.</span>}
        </p>
      </div>

      {/* con «meno movimento» il racconto resta tutto leggibile qui sotto */}
      {fermo && (
        <div className="blocco gb-statico">
          <p className="eyebrow">Gambe</p>
          <h2 id="gambe-titolo" className="h2">Tre motori per gamba.</h2>
          <p className="lead">Tre motori per gamba e un’asta che porta il peso a terra. Le scale non pesano più.</p>
          <ul className="piccolo"><li>Anca, ginocchio, caviglia</li><li>Asta portante fino alla suola</li><li>Ore di cammino, non minuti</li></ul>
        </div>
      )}
    </section>
  )
}

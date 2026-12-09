import { useRef, type CSSProperties } from 'react'
import Ascii from '../Ascii'
import Voce, { type Vita } from '../Voce'
import { useAvanza, tratto, dolce, fermo, tocco, img } from '../roccia'
import { suona } from '../suono'
import './apertura.css'

/* Apertura: la copertina. Scena ferma.
   All'arrivo la figura compare in ASCII e si risolve nella foto, davanti al titolo gigante che le sta dietro.
   Scorrendo: la figura cresce e sale, le due righe del titolo si separano in direzioni opposte,
   la frase finisce di scriversi, poi cede il posto a tre etichette tecniche agganciate a punti della figura.
   Tutto il movimento è in CSS, guidato dalle variabili che fn scrive sul nodo della sezione. */

const FRASE = 'L’armatura del King. Placche di grafene, motori alle giunture, un elmo che vede per te. Nel petto, una sede che aspetta.'
const PAROLE = FRASE.split(' ')
const GIA = 3                                   // «L’armatura del King.» è già scritta all'arrivo

/* Punti sulla figura, in percentuale del contenitore. La foto dentro Ascii occupa il 6..94% del contenitore,
   quindi un punto della foto (px, py) cade in 6 + 0.88·px. Misurati sull'immagine 864×1152:
   elmo ≈ (50%, 11%), sede esagonale ≈ (47%, 27%), propulsore nel palmo ≈ (77%, 21%). */
const ETICHETTE = [
  { n: 1, x: 50, y: 15.8, lato: 'sx', lungo: 34, nome: 'Elmo', nota: 'Tre occhi, nessuna finestra' },
  { n: 2, x: 47.3, y: 29.8, lato: 'sx', lungo: 33, nome: 'Sede esagonale', nota: 'Aspetta il nucleo' },
  { n: 3, x: 74, y: 24.6, lato: 'dx', lungo: 28, nome: 'Propulsore nel palmo', nota: 'Il principale. Serve a colpire' },
] as const
// su schermo largo i cartellini di sinistra non stanno all'altezza del loro punto (coprirebbero «FANTERIA»):
// vanno impilati nello spazio libero sotto il titolo, a sinistra della figura, allineati sul bordo destro
const POSTO = { x: 0.29, y: 0.56 }
// vita di ogni voce (t della scena): prende forma una dopo l'altra, sparisce prima che la scena lasci il posto alla successiva
const VITA = (i: number): Vita => [0.48 + i * 0.1, 0.64 + i * 0.1, 0.9 + i * 0.015, 0.95 + i * 0.015]

export default function Apertura() {
  const ref = useRef<HTMLElement>(null)
  const viste = useRef(0)                       // quante etichette sono già comparse: per suonare solo alle soglie

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return                           // stato finale fissato dal CSS
    const s = el.style
    s.setProperty('--s', dolce(tratto(t, 0, 0.8)).toFixed(4))                                   // figura: cresce e sale
    s.setProperty('--d', dolce(tratto(t, 0, 0.65)).toFixed(4))                                  // titolo: le righe si separano
    s.setProperty('--w', (GIA + (PAROLE.length - GIA) * tratto(t, 0.02, 0.34)).toFixed(3))      // parole scritte
    s.setProperty('--v', (1 - tratto(t, 0.4, 0.5)).toFixed(4))                                  // la frase lascia il posto
    const e = tratto(t, 0.5, 0.86)
    s.setProperty('--e', e.toFixed(4))                                                         // etichette
    s.setProperty('--c', (1 - tratto(t, 0, 0.035)).toFixed(4))                                 // invito a scorrere
    const n = Math.min(3, Math.floor(e * 3 + 0.25))
    if (n > viste.current) suona('scatto', 0.6)                 // uno scatto per etichetta, solo scendendo
    viste.current = n
  })

  return (
    <section className="s-apertura" id="top" ref={ref} data-tocco={tocco ? '' : undefined}>
      <div className="ap-scena">
        <div className="ap-bagliore" aria-hidden="true" />

        <h1 className="ap-titolo" aria-label="Fanteria 01">
          <span className="ap-riga ap-riga--1" aria-hidden="true"><span>Fanteria</span></span>
          <span className="ap-riga ap-riga--2" aria-hidden="true"><span>01</span></span>
        </h1>

        <div className="ap-figura">
          <Ascii src={img('intera')} alt="Fanteria 01, figura intera con mantello rosso e mano sinistra alzata" className="ap-ascii" proporzione={864 / 1152} />
          {ETICHETTE.map((et, i) => (
            <Voce key={et.n} scena={ref} vita={VITA(i)} x={et.x} y={et.y} lato={et.lato} lungo={et.lungo}
              n={`0${et.n}`} nome={et.nome} nota={et.nota} telefono="punto" evita=".ap-riga > span"
              posto={et.lato === 'sx' ? POSTO : undefined} />
          ))}
        </div>

        <div className="ap-testo">
          <span className="eyebrow">RocciaTech · Fanteria 01</span>
          <div className="ap-zona">
            <p className="ap-frase">
              {PAROLE.map((p, k) => <span key={k} style={{ '--k': k } as CSSProperties}>{p} </span>)}
            </p>
            {/* su telefono le etichette vivono qui; sulla figura restano solo i punti numerati */}
            <ol className="ap-legenda">
              {ETICHETTE.map((et, i) => (
                <li key={et.n}><Voce scena={ref} vita={VITA(i)} forma="riga" n={`0${et.n}`} nome={et.nome} nota={et.nota} /></li>
              ))}
            </ol>
          </div>
        </div>

        <div className="ap-scorri" aria-hidden="true"><span>Scorri</span><i /></div>
      </div>
    </section>
  )
}

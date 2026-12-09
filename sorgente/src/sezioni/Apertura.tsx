import { useEffect, useRef, type CSSProperties } from 'react'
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

/* Telefono (deciso al caricamento, come in App.tsx): un'altra regia, più corta e a tre tempi. */
const TEL = matchMedia('(max-width: 820px)').matches

export default function Apertura() {
  return TEL ? <AperturaTel /> : <AperturaLarga />
}

function AperturaLarga() {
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

/* ================= telefono =================
   Una scena ferma corta in tre tempi, una idea per schermata:
   1 · il nome: FANTERIA 01 gigante, l'armatura intera (compare in ASCII e si risolve nella foto).
   2 · di che cosa è fatta: una linea ambra scende sulla figura e sotto di lei l'armatura si apre (foto «esploso»).
   3 · come si muove: la linea scende di nuovo e l'armatura si mette in cammino (foto «scia»).
   Le foto non si sovrappongono mai: la vecchia è tagliata sotto la linea, la nuova sopra (solo clip-path).
   Al dito: trascinando di lato la figura gira su se stessa (inclinazione 3D), lasciandola torna dritta.
   Lo scorrimento verticale resta libero (touch-action: pan-y): il gesto vale solo se è orizzontale. */
const TEMPI = [
  { k: 'Di che cosa è fatta', h: 'Placche e tuta\ndi grafene.', p: 'Le placche sembrano ferro: sono leggere e più dure dell’acciaio. Sotto, una maglia che si piega come un tessuto e non si taglia.' },
  { k: 'Come si muove', h: 'Cammina.\nNon vola.', p: 'Motori alle giunture. Nei palmi, spinte brevi: frenano, raddrizzano, danno peso a un colpo.' },
] as const
// linea del tempo (t della scena)
const TT = {
  titolo: [0.08, 0.2] as const,                   // il titolo se ne va
  passa: [[0.16, 0.32], [0.52, 0.68]] as const,    // le due linee che scendono
  dentro: [[0.2, 0.3], [0.57, 0.66]] as const,  // i testi entrano
  fuori: [[0.51, 0.57], [2, 2]] as const,          // e se ne vanno (l'ultimo resta)
}
const FOTO_TEL = [
  { nome: 'esploso', alt: 'Fanteria 01 aperta: le placche staccate attorno alla tuta nera' },
  { nome: 'scia', alt: 'Fanteria 01 in cammino, con una scia di fumo viola alle spalle' },
] as const

function AperturaTel() {
  const ref = useRef<HTMLElement>(null)
  const fig = useRef<HTMLDivElement>(null)
  const strati = useRef<(HTMLDivElement | null)[]>([])
  const tagli = useRef<string[]>([])

  const taglia = (k: number, cp: string) => {
    const el = strati.current[k]
    if (el && tagli.current[k] !== cp) { tagli.current[k] = cp; el.style.clipPath = cp }
  }

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    const s = el.style
    s.setProperty('--c', (1 - tratto(t, 0, 0.05)).toFixed(3))                        // invito a scorrere
    s.setProperty('--ti', dolce(tratto(t, ...TT.titolo)).toFixed(4))                  // titolo che esce
    s.setProperty('--z', dolce(tratto(t, 0.05, 1)).toFixed(4))                         // la figura si avvicina piano
    // linee: q = posizione della linea (0 in cima, 1 in fondo alla figura)
    const q = TT.passa.map(([a, b]) => tratto(t, a, b))
    // strato 0 (intera): resta sotto la prima linea; strato 1 (esploso): tra la prima e la seconda; strato 2 (scia): sopra la seconda
    // la foto occupa il 6%…94% dello strato: la linea in q cade al (6 + 88·q)% della sua altezza
    const sopra = (x: number) => (6 + 88 * x).toFixed(2) + '%', sotto = (x: number) => (94 - 88 * x).toFixed(2) + '%'
    taglia(0, q[0] <= 0 ? 'none' : q[0] >= 1 ? 'inset(0 0 100% 0)' : `inset(${sopra(q[0])} 0 0 0)`)
    taglia(1, q[0] <= 0 || q[1] >= 1 ? 'inset(0 0 100% 0)' : q[1] <= 0 ? (q[0] >= 1 ? 'none' : `inset(0 0 ${sotto(q[0])} 0)`) : `inset(${sopra(q[1])} 0 0 0)`)
    taglia(2, q[1] <= 0 ? 'inset(0 0 100% 0)' : q[1] >= 1 ? 'none' : `inset(0 0 ${sotto(q[1])} 0)`)
    const attiva = q[1] > 0 && q[1] < 1 ? q[1] : q[0] > 0 && q[0] < 1 ? q[0] : -1
    s.setProperty('--ly', attiva < 0 ? '0' : attiva.toFixed(4))
    s.setProperty('--lo', attiva < 0 ? '0' : '1')
    TEMPI.forEach((_, k) => {
      const [a, b] = TT.dentro[k], [c, d0] = TT.fuori[k]
      const d = dolce(tratto(t, a, b)), f = dolce(tratto(t, c, d0))
      s.setProperty(`--e${k}`, d.toFixed(3)); s.setProperty(`--x${k}`, f.toFixed(3))
    })
  })

  // al dito: inclinazione orizzontale della figura
  useEffect(() => {
    const f = fig.current, sez = ref.current; if (!f || !sez || fermo) return
    let x0 = 0, y0 = 0, id = -1, oriz = false, via = false
    const giu = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; oriz = false; via = false
    }
    const muovi = (e: PointerEvent) => {
      if (e.pointerId !== id || via) return
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (!oriz) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { via = true; return }   // è uno scorrimento: non è nostro
        if (Math.abs(dx) < 8) return
        oriz = true; f.classList.add('apt-presa'); sez.classList.add('apt-usata')
      }
      const r = Math.max(-1, Math.min(1, dx / (f.clientWidth * 0.55)))
      f.style.setProperty('--ry', (r * 38).toFixed(2) + 'deg'); f.style.setProperty('--rx', r.toFixed(3))
    }
    const su = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      if (oriz) { f.classList.remove('apt-presa'); f.style.setProperty('--ry', '0deg'); f.style.setProperty('--rx', '0') }
    }
    f.addEventListener('pointerdown', giu); f.addEventListener('pointermove', muovi)
    f.addEventListener('pointerup', su); f.addEventListener('pointercancel', su)
    return () => {
      f.removeEventListener('pointerdown', giu); f.removeEventListener('pointermove', muovi)
      f.removeEventListener('pointerup', su); f.removeEventListener('pointercancel', su)
    }
  }, [])

  return (
    <section className="s-apertura s-apertura--tel" id="top" ref={ref} aria-label="Fanteria 01, l’armatura del King">
      <div className="apt-scena">
        <div className="apt-bagliore" aria-hidden="true" />

        <div className="apt-figura" ref={fig}>
          <div className="apt-gira">
            <div className="apt-strato" ref={n => { strati.current[0] = n }}>
              <Ascii src={img('intera')} alt="Fanteria 01, figura intera con mantello rosso e mano sinistra alzata" proporzione={864 / 1152} />
            </div>
            {FOTO_TEL.map((f, k) => (
              <div key={f.nome} className="apt-strato apt-strato--foto" ref={n => { strati.current[k + 1] = n }}>
                <img src={img(f.nome)} width={864} height={1152} alt={f.alt} loading="lazy" decoding="async" draggable={false} />
              </div>
            ))}
            <i className="apt-linea" aria-hidden="true" />
          </div>
          <span className="apt-invito" aria-hidden="true"><b>‹</b> Trascina <b>›</b></span>
        </div>

        <header className="apt-testa">
          <span className="eyebrow">RocciaTech · Fanteria 01</span>
          <h1 className="apt-titolo" aria-label="Fanteria 01">
            <span aria-hidden="true">Fanteria</span>
            <span aria-hidden="true">01</span>
          </h1>
          <p className="apt-frase"><b>L’armatura del King.</b> Il King la mostra intera, poi la apre.</p>
        </header>

        {TEMPI.map((x, k) => (
          <div key={k} className={`apt-tempo apt-tempo--${k}`}>
            <span className="apt-kicker"><b>0{k + 1}</b> {x.k}</span>
            <h2 className="apt-h">{x.h}</h2>
            <p className="apt-p">{x.p}</p>
          </div>
        ))}

        <div className="apt-scorri" aria-hidden="true"><span>Scorri</span><i /></div>
      </div>
    </section>
  )
}

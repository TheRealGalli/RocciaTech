import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Ascii from '../Ascii'
import Voce, { type Vita } from '../Voce'
import { useAvanza, tratto, dolce, lim, fermo, tocco, img } from '../roccia'
import { suona } from '../suono'
import './apertura.css'

/* Apertura: la copertina. Scena ferma.
   All'arrivo la figura compare in ASCII e si risolve nella foto, davanti al titolo gigante che le sta dietro.
   Scorrendo: la figura cresce e sale, le due righe del titolo si separano in direzioni opposte,
   la frase finisce di scriversi, poi cede il posto a tre etichette tecniche agganciate a punti della figura.
   Tutto il movimento è in CSS, guidato dalle variabili che fn scrive sul nodo della sezione. */

const FRASE = 'L’armatura del nuovo King. Placche di grafene, motori alle giunture, un elmo che vede per te. Nel petto, una sede che aspetta.'
const PAROLE = FRASE.split(' ')
const GIA = 4                                   // «L’armatura del nuovo King.» è già scritta all'arrivo

/* Punti sulla figura, in percentuale del contenitore. La foto dentro Ascii occupa il 6..94% del contenitore,
   quindi un punto della foto (px, py) cade in 6 + 0.88·px. Misurati sull'immagine 864×1152:
   elmo ≈ (50%, 11%), sede esagonale ≈ (47%, 27%), propulsore nel palmo ≈ (77%, 21%). */
const ETICHETTE = [
  { n: 1, x: 50, y: 15.8, lato: 'sx', lungo: 34, nome: 'Elmo', nota: 'Tre occhi, nessuna finestra' },
  { n: 2, x: 47.3, y: 29.8, lato: 'sx', lungo: 33, nome: 'Sede esagonale', nota: 'Aspetta il nucleo' },
  { n: 3, x: 74, y: 24.6, lato: 'dx', lungo: 28, nome: 'Emettitore nel palmo', nota: 'Serve a colpire' },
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
          <span className="eyebrow">Fanteria antidrone</span>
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
   Una scena ferma guidata solo dallo scorrimento verticale, in tre battute, una idea per schermata:
   1 · il nome: FANTERIA 01 gigante dietro la figura intera, grande (compare in ASCII e si risolve nella foto).
   2 · di che cosa è fatta: la figura si avvicina fino al busto e una fascia di scansione le scende addosso;
       dentro la fascia si vede la trama esagonale del grafene, disegnata sulla sagoma.
   3 · come si muove: la figura si allontana, la fascia scende di nuovo e dentro di lei l'armatura è solo trama;
       sopra la fascia si ricompone già in cammino (foto «scia»), e continua ad avanzare piano finché esce.
   Le foto non si sovrappongono mai: la vecchia è tagliata sotto la fascia, la nuova sopra (solo clip-path).
   Le due trame sono tele disegnate una volta sola (mai durante lo scorrimento): poi si muove soltanto il loro taglio.
   Misure stabili: tutto dipende dalla larghezza e da svh; l'avanzamento arriva da useAvanza (già su altezza stabile). */
const TEMPI = [
  { k: 'Di che cosa è fatta', h: 'Placche e tuta\ndi grafene.', p: 'Le placche sembrano ferro: sono leggere e più dure dell’acciaio. Sotto, una maglia che si piega come un tessuto e non si taglia.' },
  { k: 'Come si muove', h: 'Cammina.\nNon vola.', p: 'Motori alle giunture. Nel gomito, una carica a gas dà peso al colpo. Armi e laser antidrone mirano insieme all’elmo.' },
] as const
// linea del tempo (t della scena)
const TT = {
  titolo: [0.03, 0.17] as const,                     // titolo e frase se ne vanno
  vicino: [0.04, 0.3] as const,                      // la figura si avvicina al busto
  passa1: [0.13, 0.4] as const,                      // prima fascia: la trama sul busto
  lontano: [0.5, 0.76] as const,                     // la figura si allontana
  passa2: [0.5, 0.76] as const,                      // seconda fascia: dall'intera alla figura in cammino
  dentro: [[0.2, 0.3], [0.64, 0.74]] as const,       // i testi entrano
  fuori: [[0.48, 0.54], [0.9, 0.97]] as const,       // e se ne vanno
  esce: [0.88, 0.98] as const,                       // la figura esce camminando: lo schermo resta libero per la scena dopo
}
const FASCIA = 0.14                                  // altezza della fascia, in frazione della foto
const FIN1 = 0.8                                     // la prima fascia si ferma dove la figura avvicinata esce dallo schermo
const FOTO_TEL = [
  { nome: 'intera', alt: 'Fanteria 01, figura intera con mantello rosso e mano sinistra alzata' },
  { nome: 'scia', alt: 'Fanteria 01 in cammino, con una scia di fumo viola alle spalle' },
] as const
// nascosta = tagliata quasi tutta: resta un filo trasparente in vista, così la foto è già dipinta quando la fascia la scopre
const VIA = 'inset(0 0 99.8% 0)'

/* La trama: nido d'ape ambra disegnato una volta su una tela grande quanto la foto e ritagliato sulla sagoma della foto. */
function trama(tela: HTMLCanvasElement, foto: HTMLImageElement) {
  const w = tela.clientWidth, h = tela.clientHeight; if (!w || !h || !foto.naturalWidth) return false
  const d = Math.min(devicePixelRatio || 1, 1.25), c = tela.getContext('2d'); if (!c) return false
  tela.width = Math.round(w * d); tela.height = Math.round(h * d)
  c.setTransform(d, 0, 0, d, 0, 0)
  c.fillStyle = 'rgba(242,140,40,.13)'; c.fillRect(0, 0, w, h)
  const r = Math.max(5.5, w / 62), dx = r * Math.sqrt(3), dy = r * 1.5
  c.beginPath()
  for (let j = -1, y = -r; y < h + r; j++, y += dy) {
    for (let x = (j & 1 ? dx / 2 : 0) - dx; x < w + dx; x += dx) {
      // tre lati per esagono (gli altri li disegnano i vicini)
      c.moveTo(x, y - r); c.lineTo(x + dx / 2, y - r / 2); c.lineTo(x + dx / 2, y + r / 2); c.lineTo(x, y + r)
    }
  }
  c.strokeStyle = '#F7A64E'; c.lineWidth = 1; c.globalAlpha = 0.9; c.stroke()
  c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'
  try { c.drawImage(foto, 0, 0, w, h) } catch { return false }
  c.globalCompositeOperation = 'source-over'
  return true
}

function AperturaTel() {
  const ref = useRef<HTMLElement>(null)
  const strati = useRef<(HTMLDivElement | null)[]>([])
  const trame = useRef<(HTMLCanvasElement | null)[]>([])
  const tagli = useRef<string[]>([])
  const vars = useRef<Record<string, string>>({})
  // l'ASCII serve solo all'arrivo: quando la prima fascia è passata la figura intera diventa una foto semplice,
  // così tornando indietro c'è già (niente nuova scansione, niente vuoto, nessun ciclo che gira sotto)
  const [ascii, setAscii] = useState(!fermo)
  const asciiVivo = useRef(ascii)

  const taglia = (k: number, cp: string, el: HTMLElement | null) => {
    if (el && tagli.current[k] !== cp) { tagli.current[k] = cp; el.style.clipPath = cp }
  }

  // le due trame si disegnano a pagina ferma, appena le foto sono pronte; si rifanno solo se cambia la misura
  useEffect(() => {
    if (fermo) return
    let vivo = true, largo = 0
    const foto = FOTO_TEL.map(f => { const im = new Image(); im.decoding = 'async'; im.src = img(f.nome); return im })
    const fai = () => {
      const t0 = trame.current[0]; if (!vivo || !t0 || t0.clientWidth === largo) return
      if (foto.every((im, k) => { const c = trame.current[k]; return c ? trama(c, im) : false })) largo = t0.clientWidth
    }
    Promise.all(foto.map(im => im.decode().catch(() => {}))).then(fai)
    const ro = new ResizeObserver(fai); if (trame.current[0]) ro.observe(trame.current[0])
    return () => { vivo = false; ro.disconnect() }
  }, [])

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    const s = el.style, v = vars.current
    const metti = (n: string, x: string) => { if (v[n] !== x) { v[n] = x; s.setProperty(n, x) } }
    metti('--c', (1 - tratto(t, 0, 0.04)).toFixed(3))                                 // invito a scorrere
    metti('--ti', dolce(tratto(t, ...TT.titolo)).toFixed(4))                          // titolo e frase che escono
    // figura: si avvicina (a), poi si allontana (b) e cammina (w), infine esce (u)
    const a = dolce(tratto(t, ...TT.vicino)), b = dolce(tratto(t, ...TT.lontano)), u = dolce(tratto(t, ...TT.esce))
    const w = tratto(t, TT.lontano[0], 1)
    metti('--fy', a.toFixed(4))
    metti('--sc', (1 + 0.38 * a - 0.46 * b).toFixed(4))
    metti('--fx', (-5 * a * (1 - b) + b * (-4 + 7 * w) + 34 * u).toFixed(3))           // in vw
    metti('--fo', (1 - u).toFixed(3))
    // fasce: q = bordo basso della fascia (0 in cima alla foto, 1 in fondo); la fascia è alta FASCIA
    const k1 = tratto(t, ...TT.passa1), k2 = tratto(t, ...TT.passa2)
    const q1 = k1 * (FIN1 + FASCIA), q2 = k2 * (1 + FASCIA)
    const in1 = k1 > 0 && k1 < 1, in2 = k2 > 0 && k2 < 1
    // strati: la foto occupa il 6%…94% dello strato; le tele della trama coincidono con la foto
    const S = (x: number) => (6 + 88 * lim(x)).toFixed(2) + '%', Sg = (x: number) => (94 - 88 * lim(x)).toFixed(2) + '%'
    const L = (x: number) => (100 * lim(x)).toFixed(2) + '%', Lg = (x: number) => (100 - 100 * lim(x)).toFixed(2) + '%'
    taglia(0, k2 <= 0 ? 'none' : k2 >= 1 ? VIA : `inset(${S(q2)} 0 0 0)`, strati.current[0])
    taglia(1, k2 >= 1 ? 'none' : q2 - FASCIA <= 0 ? VIA : `inset(0 0 ${Sg(q2 - FASCIA)} 0)`, strati.current[1])
    const q = in2 ? q2 : in1 ? q1 : -1
    const banda = q < 0 ? VIA : `inset(${L(q - FASCIA)} 0 ${Lg(q)} 0)`
    taglia(2, banda, trame.current[0])
    taglia(3, in2 ? banda : VIA, trame.current[1])
    metti('--ly', q < 0 ? '0' : lim(q).toFixed(4))
    metti('--lo', q < 0 || q > 1 ? '0' : '1')
    metti('--lv', in2 ? '1' : '0')                                                    // nella seconda fascia la trama è piena
    for (let k = 0; k < 2; k++) {
      const d = TT.dentro[k], f = TT.fuori[k]
      metti(`--e${k}`, dolce(tratto(t, d[0], d[1])).toFixed(3))
      metti(`--x${k}`, dolce(tratto(t, f[0], f[1])).toFixed(3))
    }
    if (asciiVivo.current && k1 >= 1) { asciiVivo.current = false; setAscii(false) }   // una volta sola
  })

  return (
    <section className="s-apertura s-apertura--tel" id="top" ref={ref} aria-label="Fanteria 01, l’armatura del nuovo King">
      <div className="apt-scena">
        <div className="apt-bagliore" aria-hidden="true" />

        <h1 className="apt-titolo" aria-label="Fanteria 01">
          <span aria-hidden="true">Fanteria</span>
          <span aria-hidden="true">01</span>
        </h1>

        <div className="apt-figura">
          <div className="apt-strato" ref={n => { strati.current[0] = n }}>
            {ascii
              ? <Ascii src={img('intera')} alt={FOTO_TEL[0].alt} proporzione={864 / 1152} />
              : <img className="apt-foto" src={img('intera')} width={864} height={1152} alt={FOTO_TEL[0].alt} decoding="sync" draggable={false} />}
          </div>
          <div className="apt-strato apt-strato--foto" ref={n => { strati.current[1] = n }}>
            <img className="apt-foto" src={img('scia')} width={864} height={1152} alt={FOTO_TEL[1].alt} loading="eager" decoding="async" draggable={false} />
          </div>
          <canvas className="apt-trama" ref={n => { trame.current[0] = n }} aria-hidden="true" />
          <canvas className="apt-trama" ref={n => { trame.current[1] = n }} aria-hidden="true" />
          <i className="apt-linea" aria-hidden="true" />
        </div>

        <header className="apt-testa">
          <span className="eyebrow">Fanteria antidrone</span>
        </header>
        <p className="apt-frase"><b>L’armatura del nuovo King.</b> Il nuovo King la mostra intera, poi la apre.</p>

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

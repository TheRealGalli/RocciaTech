import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { useAvanza, tratto, dolce, lim, fermo, img } from '../roccia'
import Ascii from '../Ascii'
import Voce, { type Vita } from '../Voce'
import './elmo.css'

/* Elmo: una scena ferma in tre tempi.
   1 · fuori  — elmo chiuso; tre voci partono dalle telecamere della fronte; la linea rossa della visiera respira.
   2 · dentro — la visiera si alza: la foto si disfa in caratteri dal basso verso l'alto, i caratteri salgono come una scia
                e dalla scia si ricompone l'elmo aperto; frasi grandi, una alla volta, parola per parola.
   3 · dietro — cambio di lato: la foto si disfa da destra, la scia corre in orizzontale e si ricompone la nuca;
                una quarta voce (le micro telecamere che non si vedono) e la scheda battuta a macchina.
   Le foto non si deformano mai: si tagliano (clip-path) solo dove i caratteri le hanno già sostituite o raggiunte.
   Tutto è guidato da t (useAvanza): nel nodo si scrivono variabili CSS e tagli; la tela si ridisegna solo se cambia un passaggio. */

// --- posizioni in percentuale dell'immagine 1024×1024: telecamere (fronte) e punto della micro telecamera (nuca, calotta in alto).
type Etichetta = { cam: [number, number]; fine: [number, number]; lato: 'sx' | 'dx'; nome: string; nota: string }
const ETICHETTE: Etichetta[] = [
  { cam: [34.4, 31.1], fine: [3, 20], lato: 'sx', nome: 'Telecamera 01', nota: 'fronte, in alto' },
  { cam: [28.1, 36.0], fine: [3, 46], lato: 'sx', nome: 'Telecamera 02', nota: 'fronte, a sinistra' },
  { cam: [39.4, 36.1], fine: [93, 6], lato: 'dx', nome: 'Telecamera 03', nota: 'fronte, a destra' },
]
const NUCA: Etichetta = { cam: [62.5, 19], fine: [93, 10], lato: 'dx', nome: 'Telecamera 04', nota: 'micro, sulla nuca' }

// --- tempo 2: le frasi grandi (dalla parte «Vista e voce» del riferimento)
const FRASI = [
  'Due schermi, uno per occhio.',
  'Un microfono. La voce gira dentro l’elmo.',
  'I modelli di Roccia girano qui dentro.',
  'Fuori, solo RocciaNet. Nessuno entra.',
]

// --- tempo 3: la scheda, una riga alla volta
const SCHEDA: [string, string][] = [
  ['Ventola', 'dietro una griglia'],
  ['Presa dati', 'sulla nuca'],
  ['Telecamere', 'tre, sulla fronte'],
  ['Visiera', 'scura, linea rossa'],
  ['Prese d’aria', 'sulle guance'],
  ['Schermi', 'uno per occhio'],
  ['Voce', 'gira dentro l’elmo'],
  ['Micro telecamere', 'visione a 360 gradi'],
  ['Modelli', 'di Roccia, in locale'],
  ['Rete', 'solo RocciaNet'],
]
const riga = ([k, v]: [string, string]) => `> ${k.toUpperCase().padEnd(18, '.')} ${v}`
const NOTA3 = 'Altre non si vedono. Guardano dietro e ai lati, sempre. Nessun angolo cieco.'

// --- la linea del tempo (frazioni di t)
const T = {
  lab: (k: number) => 0.03 + k * 0.065,          // ogni voce della fronte
  esce1: [0.23, 0.27] as const,                    // testi del tempo 1 escono
  apre: [0.27, 0.37] as const,                     // passaggio 1: fronte → aperto (visiera che si alza)
  frasi: 0.375, frase: 0.061,                       // quattro frasi
  gira: [0.62, 0.71] as const,                     // passaggio 2: aperto → retro (cambio di lato)
  testo3: [0.70, 0.725] as const,
  scheda: (k: number) => 0.725 + k * 0.021,       // ogni riga in 0.019
  fine: [0.94, 0.98] as const,                     // la riga che chiude
}
// vita di ogni voce: prende forma una dopo l'altra, sparisce prima che l'elmo si apra
const VITA = (k: number): Vita => [T.lab(k), T.lab(k) + 0.06, 0.205 + k * 0.01, 0.25 + k * 0.01]
// la micro telecamera nasce quando la scheda arriva alla sua riga
const VITA4: Vita = [T.scheda(7) - 0.01, T.scheda(7) + 0.05, 0.96, 0.995]

const v = (o: Record<string, string | number>) => o as CSSProperties

/* ================= tela dei passaggi =================
   Una sola tela sopra il quadro. Le tre foto sono campionate sulla stessa griglia (al massimo ~9.000 celle, densità ≤ 1.5).
   Un passaggio con avanzamento p (0..1) ha due fronti che corrono nello stesso verso, a distanza fissa:
   · fronte vecchio Fv: dietro di lui la foto vecchia è tagliata e le sue celle diventano caratteri che vengono trascinati
     (scia) e si spengono;
   · fronte nuovo Fn = Fv − BANDA: davanti a lui i caratteri della foto nuova arrivano dalla scia e si mettono a registro;
     dietro di lui la foto nuova è scoperta. Tra i due c'è sempre una fascia di caratteri: mai vuoto, mai due foto sovrapposte. */
const RAMPA = ' .·:-=+*1R#E%0@'
const MAX_CELLE = 9000, DPR_MAX = 1.5
const BANDA = 0.47, VITA_V = 0.3, VITA_N = 0.35, RITARDO = 0.07
const fronteV = (p: number) => -0.05 + 1.6 * p
type Griglia = { col: number; rig: number; cw: number; ch: number; o: number; S: number; luce: (Float32Array | null)[]; jit: Float32Array; vel: Float32Array }

function campiona(im: HTMLImageElement | null, col: number, rig: number): Float32Array | null {
  if (!im || !im.complete || !im.naturalWidth) return null
  const p = document.createElement('canvas'), px = p.getContext('2d', { willReadFrequently: true })
  if (!px) return null
  p.width = col; p.height = rig; px.imageSmoothingQuality = 'high'
  let d: Uint8ClampedArray
  try { px.drawImage(im, 0, 0, col, rig); d = px.getImageData(0, 0, col, rig).data } catch { return null }
  const l = new Float32Array(col * rig)
  for (let i = 0; i < l.length; i++) {
    const a = d[i * 4 + 3] / 255
    l[i] = a < 0.12 ? -1 : Math.pow((0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 * a, 0.6)
  }
  return l
}

// numeri fissi per cella: lo stesso p dà sempre lo stesso disegno (reversibile)
const caso = (i: number, s: number) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x) }

/** disegna il passaggio da `da` ad `a`; verticale = visiera (dal basso, scia verso l'alto), altrimenti lato (da destra, scia verso sinistra) */
function disegna(cx: CanvasRenderingContext2D, g: Griglia, da: number, a: number, p: number, verticale: boolean, colore: string) {
  const lv = g.luce[da], ln = g.luce[a], Fv = fronteV(p), Fn = Fv - BANDA
  const sciaV = 0.16 * g.S, sciaN = 0.1 * g.S
  const bianchi: number[] = []
  cx.fillStyle = colore
  for (let r = 0; r < g.rig; r++) {
    const y0 = g.o + (r + 0.5) * g.ch
    for (let c = 0; c < g.col; c++) {
      const i = r * g.col + c
      const u = verticale ? 1 - (r + 0.5) / g.rig : 1 - (c + 0.5) / g.col
      const x0 = g.o + (c + 0.5) * g.cw
      // --- vecchia: a registro sul bordo, poi trascinata e spenta
      if (lv && lv[i] >= 0 && u <= Fv) {
        const e = (Fv - u - g.jit[i]) / VITA_V
        if (e < 1) {
          const q = Math.max(e, 0), d = sciaV * g.vel[i] * q * q, val = lv[i]
          cx.globalAlpha = (0.3 + 0.7 * val) * (1 - q)
          const ch = q > 0.4 ? (verticale ? (val > 0.5 ? '|' : ':') : (val > 0.5 ? '=' : '-')) : RAMPA[1 + Math.round(val * (RAMPA.length - 2))]
          cx.fillText(ch, verticale ? x0 : x0 - d, verticale ? y0 - d : y0)
        }
      }
      // --- nuova: arriva dalla scia e si mette a registro; dietro il fronte c'è già la foto
      if (ln && ln[i] >= 0 && u > Fn) {
        const e = (u - Fn + g.jit[i]) / VITA_N
        if (e < 1) {
          const d = sciaN * g.vel[i] * e * e, val = ln[i]
          cx.globalAlpha = (0.3 + 0.7 * val) * (1 - e)
          const ch = e > 0.45 ? (verticale ? (val > 0.5 ? '|' : ':') : (val > 0.5 ? '=' : '-')) : RAMPA[1 + Math.round(val * (RAMPA.length - 2))]
          cx.fillText(ch, verticale ? x0 : x0 + d, verticale ? y0 + d : y0)
          if (e < 0.14) bianchi.push(i)
        }
      }
    }
  }
  // il fronte di ricomposizione: gli stessi caratteri, schiariti
  if (ln && bianchi.length) {
    cx.fillStyle = '#fff'
    for (const i of bianchi) {
      cx.globalAlpha = 0.25 + 0.4 * ln[i]
      cx.fillText(RAMPA[1 + Math.round(ln[i] * (RAMPA.length - 2))], g.o + (i % g.col + 0.5) * g.cw, g.o + (((i / g.col) | 0) + 0.5) * g.ch)
    }
  }
  cx.globalAlpha = 1
}

/* Telefono (deciso al caricamento, come in App.tsx): regia sua, guidata solo dallo scorrimento verticale. */
const TEL = matchMedia('(max-width: 820px)').matches

export default function Elmo() {
  if (fermo) return <ElmoFermo />
  return TEL ? <ElmoTel /> : <ElmoScena />
}

function ElmoScena() {
  const sez = useRef<HTMLElement>(null)
  const quadro = useRef<HTMLDivElement>(null)
  const fronte = useRef<HTMLDivElement>(null)
  const imA = useRef<HTMLImageElement>(null), imR = useRef<HTMLImageElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const frasi = useRef<(HTMLParagraphElement | null)[]>([])
  const righe = useRef<(HTMLSpanElement | null)[]>([])
  const mem = useRef({
    fase: 0, scritto: new Map<HTMLElement, number>(), attiva: -1,
    pA: 0, pB: 0, disegnato: '', griglia: null as Griglia | null, colore: '#F28C28', tagli: new Map<HTMLElement, string>(),
  })

  // battitura: riscrive il testo solo quando cambia il numero di caratteri
  const batti = (el: HTMLElement | null | undefined, testo: string, p: number) => {
    if (!el) return 0
    const n = Math.round(lim(p) * testo.length), m = mem.current.scritto
    if (m.get(el) !== n) { m.set(el, n); el.textContent = testo.slice(0, n) }
    return n
  }
  // taglio di una foto, scritto solo quando cambia
  const taglia = (el: HTMLElement | null, cp: string) => {
    if (!el) return
    const m = mem.current.tagli
    if (m.get(el) !== cp) { m.set(el, cp); el.style.clipPath = cp }
  }
  const pc = (x: number) => (lim(x) * 100).toFixed(2) + '%'

  // tela: si ridisegna solo se il passaggio in corso è cambiato (o la griglia è nuova)
  const ridisegna = (forza = false) => {
    const M = mem.current, c = tela.current, g = M.griglia
    if (!c || !g) return
    const attivo = M.pA > 0 && M.pA < 1 ? 'A' : M.pB > 0 && M.pB < 1 ? 'B' : ''
    const chiave = attivo === 'A' ? 'A' + M.pA.toFixed(4) : attivo === 'B' ? 'B' + M.pB.toFixed(4) : ''
    if (!forza && chiave === M.disegnato) return
    M.disegnato = chiave
    const cx = c.getContext('2d'); if (!cx) return
    cx.clearRect(0, 0, c.width, c.height)
    if (attivo === 'A') disegna(cx, g, 0, 1, M.pA, true, M.colore)
    else if (attivo === 'B') disegna(cx, g, 1, 2, M.pB, false, M.colore)
  }

  useAvanza(sez, 'scena', (t, el) => {
    const s = el.style, M = mem.current
    const pA = tratto(t, ...T.apre), pB = tratto(t, ...T.gira)
    M.pA = pA; M.pB = pB

    // --- fase (cambia di rado): serve al CSS
    const fase = pA < 0.5 ? 1 : pB < 0.5 ? 2 : 3
    if (fase !== M.fase) { M.fase = fase; el.dataset.fase = String(fase) }

    // --- tagli delle foto: la vecchia resta dove il fronte non è ancora passato, la nuova appare dove i caratteri sono a registro
    const FvA = lim(fronteV(pA)), FnA = lim(fronteV(pA) - BANDA)
    const FvB = lim(fronteV(pB)), FnB = lim(fronteV(pB) - BANDA)
    // fronte (Ascii: foto al 6%…94% della sua scatola) — sparisce dal basso
    taglia(fronte.current, FvA <= 0 ? 'none' : FvA >= 1 ? 'inset(0 0 100% 0)' : `inset(0 0 ${(6 + 88 * FvA).toFixed(2)}% 0)`)
    // aperto: compare dal basso, poi sparisce da destra
    taglia(imA.current, FnA <= 0 || FvB >= 1 ? 'inset(0 0 100% 0)' : `inset(${pc(1 - FnA)} ${pc(FvB)} 0 0)`)
    // retro: compare da destra
    taglia(imR.current, FnB <= 0 ? 'inset(0 0 0 100%)' : `inset(0 0 0 ${pc(1 - FnB)})`)
    // la linea rossa si spegne quando il fronte arriva alla visiera
    s.setProperty('--f1', (1 - tratto(FvA, 0.36, 0.5)).toFixed(3))
    ridisegna()

    // --- il quadro: un poco a sinistra nel tempo 1, al centro nel 2, a destra nel 3; sale appena nel tempo 2 (solo traslazioni)
    const sale = dolce(tratto(t, ...T.apre)), gira = dolce(pB)
    s.setProperty('--su', (sale * (1 - gira)).toFixed(3))
    s.setProperty('--dx', (sale - 1 + gira).toFixed(3))
    s.setProperty('--f2', (sale * (1 - gira)).toFixed(3))

    // --- tempo 1: testo (le voci delle telecamere vanno da sole, vedi VITA)
    s.setProperty('--t1', (dolce(tratto(t, 0, 0.05)) * (1 - tratto(t, ...T.esce1))).toFixed(3))

    // --- tempo 2: una frase alla volta; --e = parole entrate (0..1), --x = uscita
    frasi.current.forEach((p, k) => {
      if (!p) return
      const q = tratto(t, T.frasi + k * T.frase, T.frasi + (k + 1) * T.frase)
      p.style.setProperty('--e', tratto(q, 0.02, 0.5).toFixed(3))
      p.style.setProperty('--x', tratto(q, 0.84, 1).toFixed(3))
    })

    // --- tempo 3: scheda battuta a macchina, cursore sull'ultima riga toccata
    s.setProperty('--t3', tratto(t, ...T.testo3).toFixed(3))
    let attiva = -1
    SCHEDA.forEach((r, k) => {
      const a = T.scheda(k)
      if (batti(righe.current[k], riga(r), tratto(t, a, a + 0.019)) > 0) attiva = k
    })
    if (attiva !== M.attiva) {
      righe.current.forEach((r, k) => r?.classList.toggle('attiva', k === Math.max(attiva, 0)))
      M.attiva = attiva
    }
    s.setProperty('--fine', dolce(tratto(t, ...T.fine)).toFixed(3))
  })

  // griglia: si ricampiona quando arriva una foto, cambia la misura o arriva il carattere
  useEffect(() => {
    const q = quadro.current, sz = sez.current, c = tela.current; if (!q || !sz || !c) return
    const imF = q.querySelector<HTMLImageElement>('.s-elmo__foto--fronte img')
    const foto = [imF, imA.current, imR.current]
    const misura = () => {
      const lato = q.clientWidth; if (!lato) return
      const dpr = Math.min(devicePixelRatio || 1, DPR_MAX)
      c.width = Math.round(lato * dpr); c.height = Math.round(lato * dpr)
      const S = lato * 0.88 * dpr, o = lato * 0.06 * dpr
      let cwCss = lato < 480 ? 6 : 7
      const celle = (S / dpr / cwCss) * (S / dpr / (cwCss * 1.25))
      if (celle > MAX_CELLE) cwCss *= Math.sqrt(celle / MAX_CELLE)
      const col = Math.max(1, Math.floor(S / dpr / cwCss)), rig = Math.max(1, Math.floor(S / dpr / (cwCss * 1.25)))
      const n = col * rig, jit = new Float32Array(n), vel = new Float32Array(n)
      for (let i = 0; i < n; i++) { jit[i] = RITARDO * caso(i, 1); vel[i] = 0.6 + 0.8 * caso(i, 2) }
      const cw = S / col, ch = S / rig
      const M = mem.current
      M.colore = getComputedStyle(sz).getPropertyValue('--anima').trim() || '#F28C28'
      M.griglia = { col, rig, cw, ch, o, S, luce: foto.map(im => campiona(im, col, rig)), jit, vel }
      const cx = c.getContext('2d')
      if (cx) { cx.font = `500 ${ch.toFixed(1)}px "JetBrains Mono",ui-monospace,monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle' }
      ridisegna(true)
    }
    let attesa = 0
    const presto = () => { cancelAnimationFrame(attesa); attesa = requestAnimationFrame(misura) }
    const ro = new ResizeObserver(presto); ro.observe(q)
    for (const im of foto) im?.addEventListener('load', presto)
    document.fonts?.load('500 12px "JetBrains Mono"').then(presto, () => {})
    return () => { ro.disconnect(); cancelAnimationFrame(attesa); for (const im of foto) im?.removeEventListener('load', presto) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="s-elmo" id="elmo" ref={sez} data-fase="1" aria-label="L’elmo: fuori, dentro, dietro">
      <div className="s-elmo__fermo">
        <ol className="s-elmo__tempi" aria-hidden="true">
          <li data-n="1"><b>01</b> Fuori</li>
          <li data-n="2"><b>02</b> Dentro</li>
          <li data-n="3"><b>03</b> Dietro</li>
        </ol>

        <div className="s-elmo__quadro" ref={quadro}>
          <div className="s-elmo__giro">
            <div className="s-elmo__foto s-elmo__foto--fronte" ref={fronte}>
              <Ascii src={img('elmo-fronte')} alt="L’elmo chiuso: visiera scura con una linea rossa, tre telecamere sulla fronte" />
            </div>
            <div className="s-elmo__piano">
              <img ref={imA} className="s-elmo__foto s-elmo__foto--aperto" src={img('elmo-aperto')} width={1024} height={1024}
                alt="L’elmo aperto: dentro due piccoli schermi, l’imbottitura e un microfono" loading="lazy" decoding="async" draggable={false} />
              <img ref={imR} className="s-elmo__foto s-elmo__foto--retro" src={img('elmo-retro')} width={1024} height={1024}
                alt="La nuca dell’elmo: una ventola dietro la griglia e la presa dati" loading="lazy" decoding="async" draggable={false} />

              {/* il respiro della linea rossa: un alone sovrapposto, solo opacity */}
              <i className="s-elmo__respiro" aria-hidden="true" />
            </div>
            {/* la scia dei passaggi: stessa misura del quadro, le foto stanno nel 6%…94% */}
            <canvas ref={tela} className="s-elmo__tela" aria-hidden="true" />
          </div>

          {/* voci: stesso riquadro del piano (6%…94%), così i punti cadono sulle telecamere */}
          <div className="s-elmo__voci">
            {ETICHETTE.map((e, k) => (
              <Voce key={k} scena={sez} vita={VITA(k)} x={e.cam[0]} y={e.cam[1]} lato={e.lato}
                lungo={Math.abs(e.fine[0] - e.cam[0])} alza={e.fine[1] - e.cam[1]} nome={e.nome} nota={e.nota}
                telefono="nascosta" evita=".s-elmo__tempi, .s-elmo__uno" />
            ))}
            <Voce scena={sez} vita={VITA4} x={NUCA.cam[0]} y={NUCA.cam[1]} lato={NUCA.lato}
              lungo={Math.abs(NUCA.fine[0] - NUCA.cam[0])} alza={NUCA.fine[1] - NUCA.cam[1]} nome={NUCA.nome} nota={NUCA.nota}
              evita=".s-elmo__tempi, .s-elmo__tre" />
          </div>
          {/* telefono: le stesse voci in riga sotto l'elmo */}
          <div className="s-elmo__legenda">
            {ETICHETTE.map((e, k) => <Voce key={k} scena={sez} vita={VITA(k)} forma="riga" nome={e.nome} nota={e.nota} />)}
          </div>
        </div>

        {/* tempo 1: fuori */}
        <div className="s-elmo__uno">
          <span className="eyebrow">Elmo · fuori</span>
          <h2 className="h2">Chiuso,<br />non ha finestre.</h2>
          <p className="lead">Tre occhi sulla fronte guardano fuori; dentro, il King vede tutto. Visiera scura, una linea rossa, prese d’aria sulle guance.</p>
        </div>

        {/* tempo 2: dentro */}
        <div className="s-elmo__due">
          {FRASI.map((f, k) => {
            const parole = f.split(' ')
            return (
              <p key={k} className="s-elmo__frase" ref={n => { frasi.current[k] = n }} style={v({ '--n': parole.length })}>
                {parole.map((w, i) => <span key={i} style={v({ '--i': i })}>{w}{i < parole.length - 1 ? ' ' : ''}</span>)}
              </p>
            )
          })}
        </div>

        {/* tempo 3: dietro */}
        <div className="s-elmo__tre">
          <span className="eyebrow">Elmo · dietro</span>
          <p className="s-elmo__nota">{NOTA3}</p>
          <ul className="s-elmo__scheda" aria-label="Scheda dell’elmo">
            {SCHEDA.map((r, k) => (
              <li key={k} aria-label={`${r[0]}: ${r[1]}`}><span ref={n => { righe.current[k] = n }} aria-hidden="true" /></li>
            ))}
          </ul>
        </div>

        <p className="s-elmo__fine"><span>Sotto, due strati.</span></p>
      </div>
    </section>
  )
}

// --- meno movimento: i tre tempi uno sotto l'altro, tutto già scritto
function ElmoFermo() {
  return (
    <section className="s-elmo s-elmo--quieto" id="elmo" aria-label="L’elmo: fuori, dentro, dietro">
      <div className="blocco largo">
        <div className="s-elmo__passo">
          <img src={img('elmo-fronte')} width={1024} height={1024} alt="L’elmo chiuso: visiera scura con una linea rossa, tre telecamere sulla fronte" loading="lazy" decoding="async" />
          <div>
            <span className="eyebrow">Elmo · fuori</span>
            <h2 className="h2">Chiuso,<br />non ha finestre.</h2>
            <p className="lead">Tre occhi sulla fronte guardano fuori; dentro, il King vede tutto. Visiera scura, una linea rossa, prese d’aria sulle guance.</p>
            <ul className="s-elmo__elenco">{ETICHETTE.map(e => <li key={e.nome}>{e.nome} · {e.nota}</li>)}</ul>
          </div>
        </div>
        <div className="s-elmo__passo">
          <img src={img('elmo-aperto')} width={1024} height={1024} alt="L’elmo aperto: dentro due piccoli schermi, l’imbottitura e un microfono" loading="lazy" decoding="async" />
          <div>
            <span className="eyebrow">Elmo · dentro</span>
            {FRASI.map(f => <p key={f} className="s-elmo__frase-quieta">{f}</p>)}
          </div>
        </div>
        <div className="s-elmo__passo">
          <img src={img('elmo-retro')} width={1024} height={1024} alt="La nuca dell’elmo: una ventola dietro la griglia e la presa dati" loading="lazy" decoding="async" />
          <div>
            <span className="eyebrow">Elmo · dietro</span>
            <p className="s-elmo__nota">{NOTA3}</p>
            <ul className="s-elmo__elenco"><li>{NUCA.nome} · {NUCA.nota}</li></ul>
            <ul className="s-elmo__scheda s-elmo__scheda--quieta">{SCHEDA.map(r => <li key={r[0]}>{riga(r)}</li>)}</ul>
          </div>
        </div>
        <p className="s-elmo__fine"><span>Sotto, due strati.</span></p>
      </div>
    </section>
  )
}

/* ================= telefono =================
   Una scena ferma, guidata SOLO dallo scorrimento verticale (nessun gesto laterale, nessun tasto):
   0 · arrivo — mentre la sezione sale, l'elmo entra da destra come scia di caratteri: i caratteri corrono, frenano,
                si mettono a registro da sinistra verso destra e dietro di loro si scopre la foto; la linea rossa si accende.
   1 · fronte — titolo e tre segni sulle telecamere.
   2 · aperto — la visiera si alza (la foto si disfa in caratteri dal basso, la scia sale, si ricompone l'elmo aperto).
   3 · nuca   — cambio di lato (da destra).
   4 · uscita — l'elmo si disfa verso l'alto e resta la riga che porta alla sezione dopo.
   Tutto è funzione di due numeri: pre (−1…0: la sezione sta salendo, letto da una soglia alta uno schermo) e t (0…1,
   useAvanza). Stesso t, stesso disegno: avanti e indietro è identico. Testi legati allo scorrimento (variabili --e/--u),
   nessuna transizione a tempo, nessun setState. Misure solo in svh e larghezza. Tela a densità ≤ 1,25, celle da 7px. */
const VISTE_TEL = [
  { tab: 'Fronte', k: 'Elmo · visiera chiusa', h: 'Chiuso,\nnon ha finestre.', p: 'Visiera scura, una linea rossa. Tre telecamere sulla fronte guardano fuori; dentro, il King vede tutto.' },
  { tab: 'Aperto', k: 'Elmo · visiera alzata', h: 'Uno schermo\nper occhio.', p: <>Sotto la visiera, due schermi e un microfono. I modelli di <a href="https://rocciaindustries.com/">Roccia Industries</a> girano dentro l’elmo: ascoltano e rispondono.</> },
  { tab: 'Nuca', k: 'Elmo · dietro', h: 'Nessun\nangolo cieco.', p: 'Micro telecamere guardano dietro e ai lati: visione a 360 gradi. Si collega solo a RocciaNet: da fuori non entra nessuno.' },
] as const
const VT = {
  arrivo: 0.085,                                   // l'arrivo finisce qui (comincia prima, mentre la sezione sale)
  apre: [0.27, 0.41] as const, gira: [0.57, 0.71] as const, esce: [0.855, 0.955] as const, fine: [0.875, 0.945] as const,
  // testi: entra da, entra a, esce da, esce a
  testi: [[0.045, 0.105, 0.235, 0.275], [0.325, 0.39, 0.535, 0.575], [0.625, 0.69, 0.815, 0.855]] as const,
  occhi: [0.1, 0.18, 0.235, 0.265] as const,
}
const PRE0 = 0.62                                   // l'arrivo comincia quando la sezione è salita di (1 − PRE0) schermi
const DPR_TEL = 1.25
const vistaDi = (v: number) => (v < 0.5 ? 0 : v < 1.5 ? 1 : 2)
// arrivo: ogni cella parte da destra e frena; a registro prima le colonne di sinistra
const A_PASSO = 1.25, A_COL = 0.45, A_JIT = 2.2, A_VITA = 0.5, A_SPEGNE = 0.16
const A_MAX = A_VITA + A_COL + A_JIT * RITARDO      // oltre questo valore tutte le celle sono a registro
/** frazione di larghezza (da sinistra) già a registro durante l'arrivo: lì la foto è scoperta */
const registro = (p: number) => (p >= 1 ? 1 : lim((p * A_PASSO - A_VITA - A_JIT * RITARDO) / A_COL))

function arriva(cx: CanvasRenderingContext2D, g: Griglia, p: number, colore: string) {
  const l = g.luce[0]; if (!l) return
  const corsa = 0.95 * g.S, apre = 0.16 * g.S, P = p * A_PASSO
  for (let r = 0; r < g.rig; r++) {
    const y0 = g.o + (r + 0.5) * g.ch, vy = (r + 0.5) / g.rig - 0.5
    for (let c = 0; c < g.col; c++) {
      const i = r * g.col + c, val = l[i]
      if (val < 0) continue
      const x = (P - A_COL * (c + 0.5) / g.col - A_JIT * g.jit[i]) / A_VITA
      if (x <= 0) continue
      const x0 = g.o + (c + 0.5) * g.cw
      if (x >= 1) {
        // a registro: resta un attimo acceso sopra la foto (bianco), poi si spegne
        const f = 1 - (x - 1) * A_VITA / A_SPEGNE
        if (f <= 0) continue
        cx.fillStyle = f > 0.55 ? '#fff' : colore
        cx.globalAlpha = f * (0.3 + 0.6 * val)
        cx.fillText(RAMPA[1 + Math.round(val * (RAMPA.length - 2))], x0, y0)
        continue
      }
      const m = (1 - x) * (1 - x), d = corsa * g.vel[i] * m, y = y0 + vy * apre * m
      const a = Math.min(1, x * 3) * (0.3 + 0.7 * val)
      cx.fillStyle = colore
      cx.globalAlpha = a
      cx.fillText(x < 0.62 ? (val > 0.5 ? '=' : '-') : RAMPA[1 + Math.round(val * (RAMPA.length - 2))], x0 + d, y)
      if (x < 0.8) {                                   // la scia: due segni più tenui dietro ogni carattere in corsa
        cx.globalAlpha = a * 0.42; cx.fillText('-', x0 + d * 1.16 + g.cw, y)
        cx.globalAlpha = a * 0.2; cx.fillText('-', x0 + d * 1.34 + g.cw * 2, y)
      }
    }
  }
  cx.globalAlpha = 1
}

function ElmoTel() {
  const sez = useRef<HTMLElement>(null)
  const soglia = useRef<HTMLElement>(null)
  const quadro = useRef<HTMLDivElement>(null)
  const imF = useRef<HTMLImageElement>(null), imA = useRef<HTMLImageElement>(null), imR = useRef<HTMLImageElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const testi = useRef<(HTMLDivElement | null)[]>([])
  const M = useRef({
    pre: -1, t: 0, griglia: null as Griglia | null, colore: '#F28C28', disegnato: '*', vista: 0,
    tagli: new Map<HTMLElement, string>(), scritto: new Map<string, string>(),
  })

  const taglia = (el: HTMLElement | null, cp: string) => {
    if (!el) return
    const m = M.current.tagli
    if (m.get(el) !== cp) { m.set(el, cp); el.style.clipPath = cp }
  }
  // variabile CSS scritta solo quando cambia
  const metti = (el: HTMLElement, nome: string, val: number, chi = '') => {
    const s = val.toFixed(3), m = M.current.scritto, k = chi + nome
    if (m.get(k) !== s) { m.set(k, s); el.style.setProperty(nome, s) }
  }
  const pc = (x: number) => (lim(x, 0, 0.996) * 100).toFixed(2) + '%'   // mai del tutto tagliata: resta dipinta

  const aggiorna = (forza = false) => {
    const m = M.current, el = sez.current; if (!el) return
    const t = m.t
    // arrivo: 0…0,55 mentre la sezione sale, il resto nei primi passi a scena ferma
    const en = t > 0 ? 0.55 + 0.45 * tratto(t, 0, VT.arrivo) : 0.55 * lim((m.pre + PRE0) / PRE0)
    const pA = tratto(t, ...VT.apre), pB = tratto(t, ...VT.gira), pX = tratto(t, ...VT.esce)
    const FvA = lim(fronteV(pA)), FnA = lim(fronteV(pA) - BANDA)
    const FvB = lim(fronteV(pB)), FnB = lim(fronteV(pB) - BANDA)
    const FvX = lim(fronteV(pX))
    // --- tagli delle foto (nascoste restano con un filo in vista: così la foto è già dipinta quando entra)
    const reg = registro(en)
    taglia(imF.current, reg >= 1 && FvA <= 0 ? 'none' : `inset(0 ${pc(1 - reg)} ${pc(FvA)} 0)`)
    taglia(imA.current, `inset(${pc(1 - FnA)} ${pc(FvB)} 0 0)`)
    taglia(imR.current, `inset(0 0 ${pc(FvX)} ${pc(1 - FnB)})`)
    // --- tela: un solo passaggio alla volta; si ridisegna solo se è cambiato
    const c = tela.current, g = m.griglia
    if (c && g) {
      const chiave = en < 1 ? 'E' + en.toFixed(4) : pA > 0 && pA < 1 ? 'A' + pA.toFixed(4) : pB > 0 && pB < 1 ? 'B' + pB.toFixed(4)
        : pX > 0 && pX < 1 ? 'X' + pX.toFixed(4) : ''
      if (forza || chiave !== m.disegnato) {
        m.disegnato = chiave
        const cx = c.getContext('2d')
        if (cx) {
          cx.clearRect(0, 0, c.width, c.height)
          if (chiave[0] === 'E') { if (en > 0) arriva(cx, g, en, m.colore) }
          else if (chiave[0] === 'A') disegna(cx, g, 0, 1, pA, true, m.colore)
          else if (chiave[0] === 'B') disegna(cx, g, 1, 2, pB, false, m.colore)
          else if (chiave[0] === 'X') disegna(cx, g, 2, 3, pX, true, m.colore)
        }
      }
    }
    // --- linea rossa: si accende a elmo arrivato, si spegne quando il fronte arriva alla visiera
    metti(el, '--f1', tratto(en, 0.9, 1) * (1 - tratto(FvA, 0.36, 0.5)))
    metti(el, '--occhi', tratto(t, VT.occhi[0], VT.occhi[1]) * (1 - tratto(t, VT.occhi[2], VT.occhi[3])))
    metti(el, '--vv', (pA + pB) / 2)
    metti(el, '--ind', dolce(tratto(t, 0.03, 0.08)) * (1 - tratto(t, VT.esce[0] - 0.03, VT.esce[0] + 0.01)))
    metti(el, '--fine', dolce(tratto(t, ...VT.fine)))
    // --- testi: entrano ed escono con lo scorrimento
    testi.current.forEach((n, k) => {
      if (!n) return
      const [a, b, c2, d] = VT.testi[k]
      const e = dolce(tratto(t, a, b)), u = dolce(tratto(t, c2, d))
      if (k === 1) n.toggleAttribute('inert', e < 0.75 || u > 0.5)
      metti(n, '--e', e, 'e' + k); metti(n, '--u', u, 'u' + k)
    })
    const k = vistaDi(pA + pB)
    if (k !== m.vista) { m.vista = k; el.dataset.fase = String(k + 1) }
  }

  // la soglia è alta uno schermo e sta in cima alla sezione: 'passa' dà 0…0,5 mentre la sezione sale fino a fermarsi
  useAvanza(soglia, 'passa', tp => { M.current.pre = lim(tp * 2) - 1; if (M.current.t <= 0) aggiorna() })
  useAvanza(sez, 'scena', t => { M.current.t = t; if (t > 0) M.current.pre = 0; aggiorna() })

  // griglia rada: si ricampiona solo quando arriva una foto o cambia la larghezza (l'altezza non conta).
  // Le foto si decodificano prima e il campionamento aspetta un momento di quiete.
  useEffect(() => {
    const q = quadro.current, sz = sez.current, c = tela.current; if (!q || !sz || !c) return
    const foto = [imF.current, imA.current, imR.current]
    let lato0 = 0, vivo = true
    const misura = async () => {
      const lato = q.clientWidth; if (!lato || !vivo) return
      await Promise.all(foto.map(im => im && im.complete && im.naturalWidth ? im.decode().catch(() => {}) : null))
      if (!vivo) return
      lato0 = lato
      const dpr = Math.min(devicePixelRatio || 1, DPR_TEL)
      c.width = Math.round(lato * dpr); c.height = Math.round(lato * dpr)
      const S = lato * 0.88 * dpr, o = lato * 0.06 * dpr, cwCss = 7
      const col = Math.max(1, Math.floor(S / dpr / cwCss)), rig = Math.max(1, Math.floor(S / dpr / (cwCss * 1.25)))
      const n = col * rig, jit = new Float32Array(n), vel = new Float32Array(n)
      for (let i = 0; i < n; i++) { jit[i] = RITARDO * caso(i, 1); vel[i] = 0.6 + 0.8 * caso(i, 2) }
      const m = M.current
      m.colore = getComputedStyle(sz).getPropertyValue('--anima').trim() || '#F28C28'
      // la quarta «foto» è il vuoto: serve all'uscita (l'elmo si disfa e non si ricompone nulla)
      m.griglia = { col, rig, cw: S / col, ch: S / rig, o, S, luce: [...foto.map(im => campiona(im, col, rig)), null], jit, vel }
      const cx = c.getContext('2d')
      if (cx) { cx.font = `500 ${(S / rig).toFixed(1)}px "JetBrains Mono",ui-monospace,monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle' }
      aggiorna(true)
    }
    let attesa = 0
    const quiete = (fn: () => void) => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 60)
    const presto = () => { clearTimeout(attesa); attesa = window.setTimeout(() => quiete(() => { misura() }), 30) }
    const ro = new ResizeObserver(() => { if (q.clientWidth !== lato0) presto() }); ro.observe(q)
    for (const im of foto) im?.addEventListener('load', presto)
    document.fonts?.load('500 12px "JetBrains Mono"').then(presto, () => {})
    aggiorna(true)
    return () => {
      vivo = false; ro.disconnect(); clearTimeout(attesa)
      for (const im of foto) im?.removeEventListener('load', presto)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="s-elmo s-elmo--tel" id="elmo" ref={sez} data-fase="1" aria-label="L’elmo: fronte, visiera alzata, nuca">
      <i className="s-elmo__soglia" ref={soglia} aria-hidden="true" />
      <div className="s-elmo__fermo">
        <div className="s-elmo__quadro" ref={quadro}>
          <div className="s-elmo__piano">
            <img ref={imF} className="s-elmo__foto s-elmo__foto--fronte" src={img('elmo-fronte')} width={1024} height={1024}
              alt="L’elmo chiuso: visiera scura con una linea rossa, tre telecamere sulla fronte" decoding="async" draggable={false} />
            <img ref={imA} className="s-elmo__foto s-elmo__foto--aperto" src={img('elmo-aperto')} width={1024} height={1024}
              alt="L’elmo aperto: dentro due piccoli schermi, l’imbottitura e un microfono" loading="lazy" decoding="async" draggable={false} />
            <img ref={imR} className="s-elmo__foto s-elmo__foto--retro" src={img('elmo-retro')} width={1024} height={1024}
              alt="La nuca dell’elmo: una ventola dietro la griglia e la presa dati" loading="lazy" decoding="async" draggable={false} />
            <i className="s-elmo__respiro" aria-hidden="true" />
            {ETICHETTE.map((e, k) => (
              <i key={k} className="s-elmo__occhio" aria-hidden="true" style={v({ left: e.cam[0] + '%', top: e.cam[1] + '%', '--i': k })} />
            ))}
          </div>
          <canvas ref={tela} className="s-elmo__tela" aria-hidden="true" />
        </div>

        <div className="s-elmo__passi" aria-hidden="true">
          {VISTE_TEL.map((x, k) => <span key={k} data-n={k + 1}><b>0{k + 1}</b> {x.tab}</span>)}
          <i className="s-elmo__indice" />
        </div>

        <div className="s-elmo__testi">
          {VISTE_TEL.map((x, k) => (
            <div key={k} className="s-elmo__vista" ref={n => { testi.current[k] = n }}>
              <span className="eyebrow">{x.k}</span>
              <h2 className="s-elmo__h">{x.h}</h2>
              <p className="s-elmo__p">{x.p}</p>
            </div>
          ))}
        </div>

        <p className="s-elmo__fine"><span>Sotto, due strati.</span></p>
      </div>
    </section>
  )
}

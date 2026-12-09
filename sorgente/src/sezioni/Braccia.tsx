import { useEffect, useRef } from 'react'
import { useAvanza, tratto, dolce, img, fermo, tocco, B } from '../roccia'
import Voce, { type Vita } from '../Voce'
import './braccia.css'

/* Braccia e propulsore principale: scena ferma in tre tempi.
   1. il braccio entra di lato, due anelli segnano i motori (spalla, gomito), la frase si compone da lati opposti;
   2. la mano sale e si ferma a destra, lasciando aria: il propulsore principale, d'attacco. Tre righe si accendono a tre
      soglie (Scarica, Colpisce, Accende l'aria) e un campo di caratteri ASCII, disegnato SOPRA la foto e sotto i testi,
      mostra ciò che accade:
      · Scarica  = linee nette che corrono sull'avambraccio fino al palmo e ne escono, strette, verso fuori campo, a impulsi;
      · Colpisce = un fronte d'urto che parte dal disco e attraversa lo schermo davanti alla mano, denso al centro e rado
                   ai bordi; poi resta acceso con fronti più calmi, a intervalli;
      · Accende l'aria = l'impulso non si vede in volo: in più zone libere (cinque, tre sul telefono) i caratteri si
                   addensano in piccoli globi azzurro-bianchi (plasma), che lampeggiano e scoppiano in anelli d'urto,
                   uno dopo l'altro scorrendo, poi a ritmo irregolare, come fuochi. L'azzurro del campo è solo lì.
      Tra una figura e l'altra il quadrato del logo (la R con la spada, campionata in caratteri) attraversa lo schermo
      e lascia una scia che si disfa: il passaggio è guidato dallo scorrimento.
   3. buio, la mano resta scura e la frase di chiusura entra in due tempi. */

/* Soglie della scena (t da 0 a 1). Sezione più lunga: ogni colpo ha circa due terzi di schermo di scorrimento. */
const SOGLIE = [0.33, 0.47, 0.61]   // Scarica, Colpisce, Accende l'aria
const PASSAGGI = [0.47, 0.61]       // il quadrato del logo è a metà schermo qui
const BUIO = 0.78                   // dopo questa soglia niente più eventi sul disco
const CAMPO_DA = 0.26, CAMPO_A = 0.85   // fuori da qui il campo ASCII non gira

/* ---------- Telefono (≤ 820px, deciso al caricamento come in App.tsx) ----------
   Scena di 360vh, senza il braccio: la mano è già in salita, poi una frase per schermata e un uso alla volta.
   Il tempo del telefono (tp) si traduce nel tempo della scena larga (t) con una mappa a tratti: così campo ASCII,
   soglie e buio restano quelli di sempre, solo più vicini. Al dito: toccando il palmo parte un colpo. */
const TEL = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 820px)').matches && !fermo
const MAPPA: [number, number][] = [[0, 0.27], [0.10, 0.32], [0.30, 0.328], [0.47, 0.466], [0.64, 0.606], [0.83, 0.776], [0.93, 0.94], [1, 0.95]]
const mappa = (tp: number) => {
  for (let k = 1; k < MAPPA.length; k++) {
    const [a, x] = MAPPA[k - 1], [b, y] = MAPPA[k]
    if (tp <= b) return x + (y - x) * tratto(tp, a, b)
  }
  return MAPPA[MAPPA.length - 1][1]
}
// schermate del telefono: [entra da, entra a, esce da, esce a] in tempo del telefono
const SCHERMATE: [number, number, number, number][] = [
  [-1, 0, 0.10, 0.135],        // Nel palmo, l'emettitore
  [0.135, 0.19, 0.265, 0.30],  // Non serve a volare. Serve a colpire.
  [0.30, 0.34, 0.435, 0.47],   // Scarica
  [0.47, 0.51, 0.605, 0.64],   // Colpisce
  [0.64, 0.68, 0.795, 0.83],   // Accende l'aria
]
const INVITO: [number, number] = [0.06, 0.81]   // quando si vede l'anello che invita al tocco (tempo del telefono)
const INVITO_SCRITTA = 0.28                     // la scritta «Tocca il palmo» resta solo nelle prime due schermate
/* colpi al tocco: un globo azzurro in caratteri parte dal palmo, con una scia breve */
const DUR_COLPO = 720, MAX_COLPI = 4

/* Posizioni misurate sulle immagini, in percentuale della loro larghezza/altezza. */
// braccio 864×1152: motore di spalla (451,188), motore di gomito (289,518), griglie (375,745)
// propulsore 1024×1024: disco al centro (511,595), raggio esterno circa 95 px; mano tra x 15% e 88%, polso in basso a sinistra

// voci sui giunti (componente comune Voce): punto in % della figura del braccio
const VOCI = [
  { x: 52.2, y: 16.3, lato: 'dx', lungo: 12, nome: 'Spalla', nota: 'motore' },
  { x: 33.4, y: 45, lato: 'sx', lungo: 13, nome: 'Gomito', nota: 'motore e carica a gas' },
  { x: 43.4, y: 64.7, lato: 'dx', lungo: 16, nome: 'Griglie', nota: 'di raffreddamento' },
] as const
// nascono una dopo l'altra mentre gli anelli si accendono, spariscono prima che il braccio esca
const VITA = (k: number): Vita => [0.07 + k * 0.0175, 0.12 + k * 0.0175, 0.17 + k * 0.0056, 0.2 + k * 0.0056]

// quando: ciò che funziona oggi con le batterie, e ciò che aspetta il nucleo
const VERBI = [
  { v: 'Scarica.', nota: 'energia e mira alle armi e ai laser antidrone che monti sulle spalle', quando: 'Oggi', nucleo: false },
  { v: 'Colpisce.', nota: 'una carica di idrogeno nel gomito spinge il colpo', quando: 'Oggi', nucleo: false },
  { v: 'Accende l’aria.', nota: 'idrogeno dal palmo: un lampo azzurro, un’onda d’urto', quando: 'Oggi, a idrogeno', nucleo: true },
]

/* ---------- Campo ASCII ---------- */
const RAMPA = ' .·:-=+*#%@'
const CODICI = Array.from(RAMPA, c => c.charCodeAt(0))   // 11 gradini, 0 = spazio
// 0 ambra tenue, 1 ambra, 2 bianco caldo, 3 rosso (accenti); 4 azzurro e 5 bianco freddo solo per il globo di plasma
const COLORI = ['rgba(242,140,40,0.5)', 'rgba(242,140,40,0.85)', 'rgba(255,228,196,0.95)', 'rgba(255,42,42,0.85)',
  'rgba(111,211,255,0.95)', 'rgba(228,246,255,1)']
const MAX_CELLE = 9000, MAX_CELLE_TEL = 2400
const DUR = [560, 1300, 180]        // durata degli eventi sul disco: scarica, colpo, impulso (ms)

// numeri pseudo-casuali fissi per cella: lo stesso stato dà sempre gli stessi caratteri
const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const unita = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); return [x / l, y / l] }

// un filo della scarica: netto, con pacchetti che corrono verso +s; s oltre `sig` non è ancora arrivato
const filo = (s: number, off: number, th: number, sig: number, testa: number, ora: number, passo: number, base: number) => {
  if (off >= th || s > sig) return 0
  let f = (s - ora * 0.55) / passo
  f -= Math.floor(f)
  let v = f > 0.82 ? 0.55 + 2.5 * (f - 0.82) : base
  if (sig - s < testa) v = 1
  return v * (1 - 0.5 * off / th)
}

// accento dell'ultima cella calcolata dagli aiuti qui sotto (0 nessuno): evita di creare oggetti per cella
let ACC = 0

// fronte d'urto dal disco: p da 0 (sul disco) a 1 (fuori schermo); denso al centro, rado ai bordi, scia tremante dietro
const urto = (rho: number, sd: number, p: number, r0: number, Rmax: number, cw: number, ora: number) => {
  ACC = 0
  const ampR = rho < Rmax ? 1 - rho / Rmax : 0
  if (ampR <= 0 || sd >= 0.6 + 0.4 * ampR) return 0
  const a = 0.55 + 0.45 * ampR
  const r = r0 + (Rmax - r0) * p, wf = cw * (2.2 + 3 * p)
  const dl = rho - r
  let I = 0
  if (dl > -3 * wf && dl < 3 * wf) {
    const f = Math.exp(-(dl * dl) / (wf * wf))
    I = f * (0.35 + 0.65 * a)
    if (f > 0.85) ACC = rho < 0.22 * Rmax ? 3 : sd > 0.7 ? 2 : 0     // pochi accenti: rosso vicino al disco, bianco qua e là
  }
  if (dl < 0) {
    const wk = 0.32 * Math.exp(dl / (0.18 * Rmax)) * a * (0.5 + 0.5 * Math.sin(sd * 40 + ora * 0.006))
    if (wk > I) { I = wk; ACC = 0 }
  }
  return I
}

/* Accende l'aria: più globi di plasma, come fuochi. Punto in frazioni dello schermo (zone libere, mai sul testo),
   grandezza, inizio dentro la finestra di p3 (uno dopo l'altro scorrendo), periodo del ritorno a intervalli (ms). */
const FUOCHI = [
  { x: 0.45, y: 0.24, k: 1, da: 0, per: 2300 },
  { x: 0.93, y: 0.3, k: 0.7, da: 0.14, per: 3100 },
  { x: 0.21, y: 0.13, k: 0.8, da: 0.28, per: 2700 },
  { x: 0.47, y: 0.75, k: 0.9, da: 0.42, per: 3500 },
  { x: 0.91, y: 0.82, k: 0.75, da: 0.56, per: 2900 },
]
const FUOCHI_TEL = [
  { x: 0.2, y: 0.62, k: 0.85, da: 0, per: 2500 },
  { x: 0.76, y: 0.58, k: 0.7, da: 0.25, per: 3200 },
  { x: 0.45, y: 0.93, k: 0.85, da: 0.5, per: 2800 },
]
const DURATA_FUOCO = 0.44                 // in unità di p3
// stato di ogni fuoco, ricalcolato a ogni fotogramma in un'unica memoria:
// 0 x, 1 y, 2 rg, 3 rIn, 4 racc, 5 lampo, 6 resto, 7 bu, 8 rR, 9 wr, 10 globo, 11 ampiezza, 12 raggio utile
const NF = 13
const FS = new Float64Array(FUOCHI.length * NF)

const preparaFuoco = (o: number, x: number, y: number, rg: number, Rg: number, anello: number, cw: number, u: number, amp: number) => {
  const racc = dolce(tratto(u, 0, 0.3))
  const lampo = tratto(u, 0.28, 0.36) * (1 - tratto(u, 0.36, 0.46))
  const bu = tratto(u, 0.36, 1)
  const rR = rg + (1 - (1 - bu) * (1 - bu)) * anello, wr = cw * (1.2 + 2 * bu)
  const globo = rg * (1 + 0.6 * lampo)
  FS[o] = x; FS[o + 1] = y; FS[o + 2] = rg; FS[o + 3] = Rg * (1 - racc) + rg * racc
  FS[o + 4] = racc; FS[o + 5] = lampo; FS[o + 6] = 1 - tratto(u, 0.36, 0.6); FS[o + 7] = bu
  FS[o + 8] = rR; FS[o + 9] = wr; FS[o + 10] = globo; FS[o + 11] = amp
  FS[o + 12] = bu > 0 ? Math.max(globo, rR + 3 * wr) : Math.max(globo, FS[o + 3] + 2 * cw)
}

// un fuoco su una cella: raccolta dei caratteri, globo azzurro-bianco, anello d'urto che si allarga e si disfa
const fuoco = (o: number, dG: number, sd: number, cw: number) => {
  ACC = 0
  const rg = FS[o + 2], racc = FS[o + 4], lampo = FS[o + 5], bu = FS[o + 7], globo = FS[o + 10]
  let I = 0
  if (bu <= 0 && dG > rg && sd < 0.5 + 0.5 * racc) {
    const di = dG - FS[o + 3]
    if (di > -2 * cw && di < 2 * cw) I = (0.35 + 0.4 * racc) * (1 - Math.abs(di) / (2 * cw))
  }
  if (dG < globo) {
    const k = (racc * FS[o + 6] + lampo) * (1 - 0.4 * dG / globo)
    if (k > I) { I = k; ACC = k > 0.5 ? (dG < globo * 0.5 && (racc > 0.85 || lampo > 0.3) ? 5 : 4) : 0 }
  }
  if (bu > 0 && sd > bu * 0.85) {
    const wr = FS[o + 9], dr = dG - FS[o + 8]
    if (dr > -3 * wr && dr < 3 * wr) {
      const v = Math.exp(-(dr * dr) / (wr * wr)) * Math.pow(1 - bu, 0.6) * (0.5 + 0.5 * sd)
      if (v > I) { I = v; ACC = v > 0.6 && bu < 0.4 ? 2 : 0 }
    }
  }
  return I * FS[o + 11]
}

/* Logo in caratteri: l'immagine della barra campionata su una griglia LG×LG (alfa e «bianco» per cella). */
const LG = 48
const campionaLogo = (fatto: (a: Float32Array, w: Float32Array) => void) => {
  const c = document.createElement('canvas')
  c.width = c.height = LG
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return
  const leggi = () => {
    try {
      const d = g.getImageData(0, 0, LG, LG).data
      const a = new Float32Array(LG * LG), w = new Float32Array(LG * LG)
      for (let k = 0; k < LG * LG; k++) { a[k] = d[k * 4 + 3] / 255; w[k] = d[k * 4 + 2] / 255 }   // il blu separa il bianco dall'ambra
      fatto(a, w)
    } catch { /* tela non leggibile: resta senza logo */ }
  }
  // riserva: quadrato stondato ambra e R bianca in Anton
  const riserva = () => {
    g.clearRect(0, 0, LG, LG)
    g.fillStyle = '#F28C28'
    g.beginPath(); g.roundRect(0, 0, LG, LG, LG * 0.2); g.fill()
    g.fillStyle = '#fff'
    g.font = `${LG * 0.72}px Anton, Impact, sans-serif`
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText('R', LG / 2, LG * 0.52)
    leggi()
  }
  const im = new Image()
  im.onload = () => {
    g.drawImage(im, 0, 0, LG, LG)
    try { g.getImageData(0, 0, 1, 1); leggi() } catch { riserva() }
  }
  im.onerror = riserva
  im.src = `${B}img/logo-roccia-tech.png?v=2`
}

type Evento = { t0: number; tipo: number }
type Campo = {
  g: CanvasRenderingContext2D | null
  W: number; H: number; cw: number; ch: number; cols: number; rows: number; stretto: boolean
  seme: Float32Array; file: Uint16Array[]; pieno: Uint8Array
  giro: number; ultimo: number; sporco: boolean; cambia: boolean
  tx0: number; tx1: number; ty0: number; ty1: number; tTesto: number
  logoA: Float32Array | null; logoW: Float32Array | null
}

export default function Braccia() {
  const sez = useRef<HTMLElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)        // piccola, sopra il disco: lampi degli eventi
  const campoTela = useRef<HTMLCanvasElement>(null)   // a tutto schermo, dietro la foto: il campo ASCII
  const scossa = useRef<HTMLDivElement>(null)
  const telefono = tocco || (typeof matchMedia !== 'undefined' && matchMedia('(max-width: 819px)').matches)

  /* Stato fuori da React: niente setState durante lo scorrimento. */
  const stato = useRef({
    n: fermo ? 3 : 0, eventi: [] as Evento[], giro: 0, attese: [] as number[],
    t: 0, tScroll: 0, tEvento: -1e9, tColpo: -1e9, visibile: false,
    colpi: [] as number[], usato: false,
  })
  const schermate = useRef<(HTMLDivElement | null)[]>([])
  const campo = useRef<Campo>({
    g: null, W: 0, H: 0, cw: 10, ch: 17, cols: 0, rows: 0, stretto: false,
    seme: new Float32Array(0), file: [], pieno: new Uint8Array(6),
    giro: 0, ultimo: 0, sporco: false, cambia: true, tx0: 0, tx1: 0, ty0: 0, ty1: 0, tTesto: -1e9, logoA: null, logoW: null,
  })

  /* ---------- Tela del disco: un lampo per evento, gira solo mentre ce n'è uno ---------- */
  const disegna = () => {
    const s = stato.current
    const c = tela.current
    s.giro = 0
    if (!c) return
    const g = c.getContext('2d')
    if (!g) return
    const W = c.width, H = c.height
    g.clearRect(0, 0, W, H)
    const ora = performance.now()
    let k = 0
    for (const p of s.eventi) if (ora - p.t0 < DUR[p.tipo]) s.eventi[k++] = p   // compatta senza nuovi array
    s.eventi.length = k
    if (!k) return
    const cx = W / 2, cy = H / 2
    const rDisco = W * 0.133            // il disco occupa circa 0,133 del lato della tela
    const rMax = W * 0.48
    const px = W / Math.max(c.clientWidth, 1)   // pixel della tela per pixel CSS
    g.globalCompositeOperation = 'lighter'
    for (const p of s.eventi) {
      const e = ora - p.t0
      if (p.tipo === 0) {
        // scarica: tre impulsi brevi, il bordo del disco si accende a scatti
        for (let i = 0; i < 3; i++) {
          const q = e - i * 170
          if (q < 0 || q >= 160) continue
          const l = 1 - q / 160
          const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rDisco * 0.85)
          rg.addColorStop(0, `rgba(255,214,170,${0.3 * l})`)
          rg.addColorStop(1, 'rgba(242,140,40,0)')
          g.fillStyle = rg
          g.beginPath(); g.arc(cx, cy, rDisco * 0.85, 0, Math.PI * 2); g.fill()
          g.strokeStyle = `rgba(242,160,80,${0.5 * l})`
          g.lineWidth = 1.2 * px
          g.beginPath(); g.arc(cx, cy, rDisco * 1.02, 0, Math.PI * 2); g.stroke()
        }
      } else if (p.tipo === 1) {
        // colpo: lampo caldo e anelli che partono dal centro, sfalsati di poco
        const l = Math.max(0, 1 - e / 260)
        if (l > 0) {
          const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rDisco * 0.9)
          rg.addColorStop(0, `rgba(255,226,190,${0.55 * l * l})`)
          rg.addColorStop(0.45, `rgba(242,140,40,${0.22 * l * l})`)
          rg.addColorStop(1, 'rgba(242,140,40,0)')
          g.fillStyle = rg
          g.beginPath(); g.arc(cx, cy, rDisco * 0.9, 0, Math.PI * 2); g.fill()
        }
        const anelli = telefono ? 2 : 3
        for (let i = 0; i < anelli; i++) {
          const q = (e - i * 110) / 900
          if (q <= 0 || q >= 1) continue
          const u = 1 - Math.pow(1 - q, 3)
          const r = rDisco * 0.25 + (rMax - rDisco * 0.25) * u
          const a = (q < 0.08 ? q / 0.08 : 1) * Math.pow(1 - q, 1.6) * (i === 0 ? 0.75 : 0.45)
          g.strokeStyle = i === 0 ? `rgba(255,222,186,${a})` : `rgba(242,160,80,${a})`
          g.lineWidth = Math.max(0.6, 1.4 - q * 0.8) * px
          g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke()
        }
      } else {
        // impulso: solo un bagliore caldo brevissimo sul disco (l'impulso in volo non si vede; l'azzurro è lontano, nel campo)
        const l = 1 - e / DUR[2]
        const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rDisco * 0.7)
        rg.addColorStop(0, `rgba(255,236,214,${0.6 * l * l})`)
        rg.addColorStop(1, 'rgba(255,236,214,0)')
        g.fillStyle = rg
        g.beginPath(); g.arc(cx, cy, rDisco * 0.7, 0, Math.PI * 2); g.fill()
      }
    }
    g.globalCompositeOperation = 'source-over'
    s.giro = requestAnimationFrame(disegna)
  }

  /* ---------- Campo ASCII: misure (solo al cambio di dimensione o di carattere) ---------- */
  const prepara = () => {
    const c = campoTela.current, C = campo.current, el = sez.current
    if (!c || !el) return false
    const W = c.clientWidth, H = c.clientHeight
    if (!W || !H) return false
    const stretto = telefono || innerWidth < 820
    const dpr = Math.min(devicePixelRatio || 1, stretto ? 1 : 1.5)
    c.width = Math.round(W * dpr)
    c.height = Math.round(H * dpr)
    const g = c.getContext('2d')
    if (!g) return false
    const fam = getComputedStyle(el).getPropertyValue('--mono').trim() || 'monospace'
    const max = stretto ? MAX_CELLE_TEL : MAX_CELLE
    // passo della cella scelto per stare sotto il tetto di celle; poi si misura l'avanzamento vero del carattere
    let prova = Math.max(stretto ? 10 : 9, Math.sqrt((W * H) / (max * 1.7)))
    let cw = prova, ch = 0, cols = 0, rows = 0, font = ''
    for (let k = 0; k < 10; k++) {
      font = `500 ${(prova / 0.6).toFixed(2)}px ${fam}`
      g.font = font
      cw = g.measureText('M').width || prova
      ch = cw * 1.7
      cols = Math.ceil(W / cw); rows = Math.ceil(H / ch)
      if (cols * rows <= max) break
      prova *= 1.06
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.font = font
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const seme = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) seme[j * cols + i] = hash(i + 11, j + 7)
    Object.assign(C, {
      g, W, H, cw, ch, cols, rows, stretto, seme,
      file: [0, 1, 2, 3, 4, 5].map(() => new Uint16Array(cols)), cambia: false, tTesto: -1e9,
    })
    return true
  }

  /* dove sta il blocco di testo: lì sotto il campo si dirada */
  const misuraTesto = (ora: number) => {
    const C = campo.current
    const T = sez.current?.querySelector<HTMLElement>(TEL ? '.b-tel' : '.b-testo2'), c = campoTela.current
    C.tTesto = ora
    if (!T || !c) return
    const R = T.getBoundingClientRect(), Q = c.getBoundingClientRect()
    C.tx0 = R.left - Q.left - 16; C.tx1 = R.right - Q.left + 16
    C.ty0 = R.top - Q.top - 16; C.ty1 = R.bottom - Q.top + 16
  }

  /* ---------- Campo ASCII: un fotogramma ---------- */
  const disegnaCampo = () => {
    const s = stato.current, C = campo.current
    C.giro = 0
    const t = s.t
    const ora0 = performance.now()
    let nc = 0
    for (const c of s.colpi) if (ora0 - c < DUR_COLPO) s.colpi[nc++] = c   // colpi al tocco ancora in volo
    s.colpi.length = nc
    if (fermo || !s.visibile || ((t < CAMPO_DA || t > CAMPO_A) && !nc)) {
      if (C.sporco && C.g) { C.g.clearRect(0, 0, C.W, C.H); C.sporco = false }
      return
    }
    // telefono: a schermo fermo, finiti colpi ed eventi, la tela resta com'è e il giro si ferma
    // (riparte con lo scorrimento, da useAvanza, o con un tocco sul palmo)
    if (TEL && !nc && ora0 - s.tScroll >= 300 && ora0 - s.tEvento >= 1400 && C.sporco) return
    C.giro = requestAnimationFrame(disegnaCampo)
    const ora = performance.now()
    // a pieno ritmo solo mentre si scorre o durante un evento; altrimenti al massimo 30 volte al secondo
    const vivace = ora - s.tScroll < 300 || ora - s.tEvento < 1400
    if (!vivace && !nc && ora - C.ultimo < (TEL ? 50 : 32)) return
    C.ultimo = ora
    if (C.cambia && !prepara()) return
    if (ora - C.tTesto > 250) misuraTesto(ora)
    const g = C.g
    if (!g) return
    const { W, H, cw, ch, cols, rows, stretto, seme, file, pieno } = C
    g.clearRect(0, 0, W, H)
    C.sporco = true

    // dove sta il disco: stesse regole del CSS di .b-mano (salita con --m)
    const m = dolce(tratto(t, 0.2, 0.3)), sc = 0.72 + 0.28 * m
    const S = (stretto ? Math.min(1.18 * W, (TEL ? 0.58 : 0.64) * H) : Math.min(0.92 * H, 0.62 * W)) * sc
    const cx = (stretto ? 0.5 : 0.7) * W
    const cy = (stretto ? (TEL ? 0.74 : 0.72) : 0.53) * H + (1 - m) * 0.75 * H
    const Rmax = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.02
    const r0 = 0.09 * S, diag = Math.hypot(W, H)

    // pesi delle figure: ognuna resta accesa finché il quadrato del logo non la sostituisce
    const w0 = 1 - dolce(tratto(t, 0.31, 0.34))
    const via1 = dolce(tratto(t, PASSAGGI[0] - 0.015, PASSAGGI[0] + 0.015))
    const via2 = dolce(tratto(t, PASSAGGI[1] - 0.015, PASSAGGI[1] + 0.015))
    const w1 = (1 - w0) * (1 - via1), w2 = via1 * (1 - via2), w3 = via2
    const p1 = tratto(t, 0.32, 0.41)                                  // la corrente arriva e passa
    const p2 = tratto(t, 0.485, 0.57)                                 // il fronte attraversa lo schermo
    const p3 = tratto(t, 0.61, 0.75)                                  // i fuochi partono uno dopo l'altro
    const calmo2 = tratto(t, 0.56, 0.585)                             // poi la forma calma, a intervalli
    const c2 = (ora / 1700) % 1
    const kBase = 0.55 + 0.45 * w0
    const ys = ((ora * 0.00008) % 1) * H              // linea di scansione della griglia a riposo

    // Scarica: ramo d'ingresso sull'avambraccio (dal basso), ramo d'uscita stretto verso fuori campo
    const usaLinee = w1 > 0 || w2 > 0
    const [ax, ay] = stretto ? unita(-0.3, 0.95) : unita(-0.375, 0.927)
    const [bx, by] = stretto ? unita(0.5, -0.87) : unita(-0.75, -0.66)
    const hwA = 0.13 * S, NA = 3, NB = 2
    const thA = 0.5 * (cw * Math.abs(ay) + ch * Math.abs(ax))
    const thB = 0.5 * (cw * Math.abs(by) + ch * Math.abs(bx))
    const Lin = Math.max(ch, (H - cy) / ay), Lout = diag * 0.6
    const sig = dolce(p1) * 1.1 * (Lin + Lout) - Lin  // la corrente avanza con lo scorrimento
    const passo = 0.45 * S, baseL = 0.3 + 0.15 * p1, testa = 2 * cw

    // Colpisce: raggio del fronte guidato dallo scorrimento (serve anche a spazzare le linee)
    const rC = r0 + (Rmax - r0) * (1 - (1 - p2) * (1 - p2))
    const eC = ora - s.tColpo, eco = eC < 900                       // eco ASCII del colpo sul disco
    const rEco = r0 + (eC / 900) * 0.75 * Rmax, aEco = 0.55 * (1 - eC / 900)
    const spinta = eC < 900 ? 1 + 0.3 * Math.exp(-eC / 300) : 1

    // Accende l'aria: un punto libero lontano dal palmo
    const fuochi = stretto ? FUOCHI_TEL : FUOCHI, nF = fuochi.length
    if (w3 > 0) for (let n = 0; n < nF; n++) {
      const f = fuochi[n]
      const us = tratto(p3, f.da, f.da + DURATA_FUOCO)
      let u = us, amp = us > 0 ? 1 : 0
      if (us >= 1) {                                 // finito il suo turno, ritorna a intervalli (periodi diversi: ritmo irregolare)
        const c = (ora / f.per + f.da * 3.7) % 1
        u = Math.min(1, c * 1.5); amp = c * 1.5 < 1 ? 0.8 : 0
      }
      preparaFuoco(n * NF, f.x * W, f.y * H, (stretto ? 3 : 3.2) * ch * f.k, 0.22 * Math.min(W, H) * f.k,
        0.32 * diag * f.k, cw, u, amp)
    }

    // passaggio: il quadrato del logo attraversa lo schermo in diagonale lieve e lascia una scia
    const q = tratto(t, PASSAGGI[0] - 0.03, PASSAGGI[0] + 0.03) || 0
    const q2 = tratto(t, PASSAGGI[1] - 0.03, PASSAGGI[1] + 0.03)
    const qq = q > 0 && q < 1 ? q : q2 > 0 && q2 < 1 ? q2 : -1
    const lato = stretto ? 0.42 * W : 0.34 * H
    const Xq = -lato + qq * (W + 2 * lato)
    const yq0 = (stretto ? 0.5 : 0.62) * H, pend = stretto ? 0 : -0.24 * H / W
    const Yq = yq0 + pend * Xq
    const { logoA, logoW } = C

    // colpi al tocco: posizione del globo (gx, gy), direzione (dirx, diry), quanto ha percorso (gd)
    const [dirx, diry] = unita(0.32, -1)
    const Lc = cy + 0.25 * H, rgC = 2.2 * ch
    const CG = s.colpi.map(c0 => {
      const u = (ora - c0) / DUR_COLPO
      const gd = r0 + (Lc - r0) * Math.pow(u, 1.25)
      return { u, gd, gx: cx + dirx * gd, gy: cy + diry * gd, rg: rgC * (1 + 0.5 * Math.min(1, u * 4)) }
    })

    const { tx0, tx1, ty0, ty1 } = C
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * ch, dy = y - cy
      for (let b = 0; b < 6; b++) { file[b].fill(32); pieno[b] = 0 }
      const ry = y < ty0 ? ty0 - y : y > ty1 ? y - ty1 : 0
      const scan = Math.abs(y - ys) < ch * 2.5
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * cw, dx = x - cx
        const sd = seme[j * cols + i]
        // griglia di misura a riposo: punti radi, una scansione lenta
        let I = i % 4 === 0 && j % 3 === 0 ? (0.12 + (scan ? 0.14 : 0)) * kBase : 0
        let acc = 0

        // linee della scarica (servono anche al colpo, che le spazza)
        let Lf = 0
        if (usaLinee) {
          const ta = dx * ax + dy * ay
          if (ta > 0) {
            const nu = (dx * ay - dy * ax) / hwA
            if (nu > -1.2 && nu < 1.2) {
              const k = Math.round(nu * NA)
              Lf = filo(-ta, (Math.abs(nu * NA - k) * hwA) / NA, thA, sig, testa, ora, passo, baseL)
            }
          }
          const tb = dx * bx + dy * by
          if (tb > 0) {
            const hw = 0.1 * S * Math.exp(-tb / (0.3 * S)) + 2.2 * ch
            const nu = (dx * by - dy * bx) / hw
            if (nu > -1.2 && nu < 1.2) {
              const k = Math.round(nu * NB)
              const v = filo(tb, (Math.abs(nu * NB - k) * hw) / NB, thB, sig, testa, ora, passo, baseL + 0.08)
              if (v > Lf) Lf = v
            }
          }
          if (w1 > 0 && w1 * Lf > I) { I = w1 * Lf; acc = Lf > 0.94 ? 2 : 0 }
        }

        let rho = -1
        if (w2 > 0 || eco) rho = Math.sqrt(dx * dx + dy * dy)

        // fronte d'urto, poi fronti calmi a intervalli
        if (w2 > 0) {
          let I2 = urto(rho, sd, p2, r0, Rmax, cw, ora) * (1 - calmo2), a2 = ACC
          if (calmo2 > 0) {
            const v = urto(rho, sd, c2, r0, Rmax, cw, ora) * 0.75 * calmo2
            if (v > I2) { I2 = v; a2 = ACC === 3 ? 3 : 0 }
          }
          const lin = Lf * (rho > rC ? 0.55 : 0.06)                    // le linee resistono solo davanti al fronte
          if (lin > I2) { I2 = lin; a2 = 0 }
          if (w2 * I2 > I) { I = w2 * I2; acc = a2 }
        }

        // fuochi di plasma: globi e anelli d'urto in più punti
        if (w3 > 0) {
          let I3 = 0, a3 = 0
          for (let n = 0; n < nF; n++) {
            const o = n * NF
            if (FS[o + 11] <= 0) continue
            const ex = x - FS[o], ey = y - FS[o + 1], d2 = ex * ex + ey * ey, rM = FS[o + 12]
            if (d2 > rM * rM) continue
            const v = fuoco(o, Math.sqrt(d2), sd, cw)
            if (v > I3) { I3 = v; a3 = ACC }
          }
          if (w3 * I3 > I) { I = w3 * I3; acc = a3 }
        }

        // eco del colpo: un anello rapido che parte dal disco
        if (eco) {
          const dp = rho - rEco
          if (dp > -3 * cw && dp < 3 * cw) {
            const v = aEco * Math.exp(-(dp * dp) / (4 * cw * cw))
            if (v > I) { I = v; acc = v > 0.4 ? 2 : 0 }
          }
        }

        // passaggio: quadrato del logo e scia che si disfa dietro di lui
        if (qq >= 0) {
          const fy = y - (yq0 + pend * x)
          if (fy > -lato / 2 && fy < lato / 2) {
            const ux = (x - Xq) / lato + 0.5, uy = (y - Yq) / lato + 0.5
            if (ux >= 0 && ux < 1 && uy >= 0 && uy < 1) {
              let al = 1, bi = 0
              if (logoA && logoW) { const k = ((uy * LG) | 0) * LG + ((ux * LG) | 0); al = logoA[k]; bi = logoW[k] }
              if (al > 0.5) {
                if (bi > 0.6) { I = 1; acc = 2 } else { I = 0.36 + 0.06 * sd; acc = 0 }
              } else if (al > 0.15) { I = 0.6; acc = 0 }
            } else if (ux < 0) {
              const e = Math.exp((ux * lato) / (0.22 * W))
              if (sd < e * 0.9) { const v = 0.5 * e * (0.6 + 0.4 * sd); if (v > I) { I = v; acc = 0 } }
            }
          }
        }

        // colpi al tocco: nucleo bianco freddo, alone azzurro, scia che si disfa dietro
        let colpo = false
        for (const k of CG) {
          const ex = x - k.gx, ey = y - k.gy, dG = Math.sqrt(ex * ex + ey * ey)
          if (dG < k.rg) {
            const v = 1 - 0.45 * dG / k.rg
            if (v > I) { I = v; acc = dG < k.rg * 0.5 ? 5 : 4; colpo = true }
            continue
          }
          const lu = ex * dirx + ey * diry                    // lungo la direzione (negativo = dietro il globo)
          const lsc = 0.55 * H * Math.min(1, k.u * 3)         // lunghezza della scia
          if (lu < 0 && lu > -lsc) {
            const nu = Math.abs(ex * diry - ey * dirx), f = 1 + lu / lsc
            if (nu < k.rg * (0.25 + 0.75 * f) && sd < 0.35 + 0.6 * f) {
              const v = (0.25 + 0.6 * f) * (1 - 0.6 * nu / k.rg) * (1 - 0.6 * k.u)
              if (v > I) { I = v; acc = v > 0.55 ? 4 : 0; colpo = true }
            }
          }
        }

        if (I < 0.06) continue
        I *= spinta
        // sotto il testo il campo si dirada e perde gli accenti
        const rx = x < tx0 ? tx0 - x : x > tx1 ? x - tx1 : 0
        const dd = rx > ry ? rx : ry
        if (dd < 40 && !colpo) { I *= 0.22 + (0.78 * dd) / 40; acc = 0 }
        let idx = (I * 10 + (sd - 0.5) * 0.8) | 0
        if (idx <= 0) continue
        if (idx > 10) idx = 10
        const b = acc || (I < 0.45 ? 0 : 1)
        file[b][i] = CODICI[idx]
        pieno[b] = 1
      }
      // una fillText per riga e per colore
      for (let b = 0; b < 6; b++) {
        if (!pieno[b]) continue
        g.fillStyle = COLORI[b]
        g.fillText(String.fromCharCode.apply(null, file[b] as unknown as number[]), 0, y)
      }
    }
  }

  const avviaCampo = () => {
    const C = campo.current
    if (fermo || C.giro) return
    C.giro = requestAnimationFrame(disegnaCampo)
  }

  /* Un evento sul disco: lampo sulla tela piccola, piccolo rinculo della mano, eco nel campo. */
  const evento = (tipo: number) => {
    const s = stato.current
    const ora = performance.now()
    s.eventi.push({ t0: ora, tipo })
    s.tEvento = ora
    if (tipo === 1) s.tColpo = ora
    if (!s.giro) s.giro = requestAnimationFrame(disegna)
    if (tipo === 1) scossa.current?.animate(
      [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-0.6%,0)' }, { transform: 'translate3d(0,0.25%,0)' }, { transform: 'translate3d(0,0,0)' }],
      { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' }
    )
    avviaCampo()
  }

  /* Telefono: un tocco sul palmo fa partire un colpo (solo mentre la mano è in scena). */
  const spara = () => {
    const s = stato.current
    if (!TEL || s.t < 0.27 || s.t > BUIO) return
    if (s.colpi.length >= MAX_COLPI) s.colpi.shift()
    s.colpi.push(performance.now())
    if (!s.usato) { s.usato = true; sez.current?.setAttribute('data-usato', '') }
    evento(1)
    scossa.current?.animate(
      [{ transform: 'translate3d(0,0,0) scale(1)' }, { transform: 'translate3d(0,2.2%,0) scale(.97)' }, { transform: 'translate3d(0,0,0) scale(1)' }],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)', composite: 'add' }
    )
    try { navigator.vibrate?.(12) } catch { /* niente vibrazione: va bene così */ }
  }

  /* Misure delle tele, visibilità della sezione, pulizia. */
  useEffect(() => {
    if (fermo) return
    const c = tela.current, cc = campoTela.current, el = sez.current
    const s = stato.current, C = campo.current
    const ro = new ResizeObserver(() => {
      if (c) {
        const dpr = Math.min(devicePixelRatio || 1, telefono ? 1 : 1.5)
        c.width = Math.round(c.clientWidth * dpr)
        c.height = Math.round(c.clientHeight * dpr)
      }
      // telefono: la tela del campo si rifà solo se cambia davvero misura (non al primo avviso, se è già pronta)
      if (TEL && C.g && cc && cc.clientWidth === C.W && cc.clientHeight === C.H) return
      C.cambia = true
    })
    if (c) ro.observe(c)
    if (cc) ro.observe(cc)
    const io = new IntersectionObserver(([e]) => {
      s.visibile = e.isIntersecting
      if (s.visibile && s.t >= CAMPO_DA && s.t <= CAMPO_A) avviaCampo()
    })
    if (el) io.observe(el)
    /* telefono: a due schermi di distanza la foto della mano si scarica e si decodifica e la tela del campo si prepara,
       così il primo fotogramma in cui la sezione entra non fa lavoro pesante */
    const vicino = TEL && el ? new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return
      vicino?.disconnect()
      const im = el.querySelector<HTMLImageElement>('.b-mano img')
      if (im) { im.loading = 'eager'; im.decode?.().catch(() => {}) }
      if (C.cambia && prepara()) misuraTesto(performance.now())
    }, { rootMargin: '200% 0px 200% 0px' }) : null
    if (vicino && el) vicino.observe(el)
    let vivo = true
    document.fonts?.ready.then(() => { if (vivo) C.cambia = true })
    campionaLogo((a, w) => { if (vivo) { C.logoA = a; C.logoW = w } })
    return () => {
      vivo = false
      ro.disconnect(); io.disconnect(); vicino?.disconnect()
      if (s.giro) cancelAnimationFrame(s.giro)
      if (C.giro) cancelAnimationFrame(C.giro)
      s.giro = 0; C.giro = 0
      s.attese.forEach(clearTimeout)
      s.attese = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useAvanza(sez, 'scena', (tv, el) => {
    if (fermo) return
    let t = tv
    if (TEL) {
      // telefono: schermate e invito sul tempo del telefono, tutto il resto sul tempo della scena larga
      schermate.current.forEach((n, k) => {
        if (!n) return
        const [a, b, c, d] = SCHERMATE[k]
        const ent = dolce(tratto(tv, a, b)), usc = dolce(tratto(tv, c, d))
        n.style.setProperty('--e', ent.toFixed(4)); n.style.setProperty('--u', usc.toFixed(4))
        n.style.visibility = ent > 0 && usc < 1 ? 'visible' : 'hidden'
      })
      const inv = tratto(tv, INVITO[0], INVITO[0] + 0.04)
      el.style.setProperty('--inv', (inv * (1 - tratto(tv, INVITO[1] - 0.03, INVITO[1]))).toFixed(3))
      el.style.setProperty('--invs', (inv * (1 - tratto(tv, INVITO_SCRITTA - 0.03, INVITO_SCRITTA))).toFixed(3))
      t = mappa(tv)
    }
    const s = stato.current
    s.t = t
    s.tScroll = performance.now()
    const v = (nome: string, x: number) => el.style.setProperty(nome, x.toFixed(4))

    // Tempo 1: il braccio
    v('--a', dolce(tratto(t, 0, 0.07)))           // ingresso di lato
    v('--an', dolce(tratto(t, 0.042, 0.098)))     // anelli sui motori
    v('--et', dolce(tratto(t, 0.077, 0.133)))     // etichette
    v('--f', dolce(tratto(t, 0.05, 0.155)))       // le due metà della frase si incontrano
    v('--x', dolce(tratto(t, 0.19, 0.25)))        // il braccio esce
    // Tempo 2: la mano
    v('--m', dolce(tratto(t, 0.2, 0.3)))          // la mano sale
    v('--h', dolce(tratto(t, 0.27, 0.32)))        // testo del propulsore
    // Tempo 3: il buio e la frase di chiusura
    v('--b', dolce(tratto(t, BUIO, 0.84)))
    v('--k1', dolce(tratto(t, 0.82, 0.87)))
    v('--k2', dolce(tratto(t, 0.87, 0.93)))

    // eventi: si contano le soglie attraversate; si scatta solo andando avanti e solo dentro il tempo della mano
    const n = SOGLIE.filter(x => t >= x).length
    if (n !== s.n) {
      const prima = s.n
      s.n = n
      el.dataset.n = String(n)
      if (n > prima && t < BUIO) {
        for (let i = prima; i < n; i++) {
          if (i === prima) evento(i)
          else { const k = i; s.attese.push(window.setTimeout(() => evento(k), (i - prima) * 200)) }
        }
      }
    }
    if (s.visibile && t >= CAMPO_DA && t <= CAMPO_A) avviaCampo()
  })

  return (
    <section ref={sez} className={'s-braccia' + (fermo ? ' is-fermo' : '')} id="braccia" data-n={fermo ? 3 : 0} aria-labelledby="braccia-titolo">
      <h2 id="braccia-titolo" className="solo-lettori">Braccia ed emettitore</h2>
      <div className="b-palco">

        {/* Tempo 1: il braccio */}
        <div className="b-quadro b-q1">
          <p className="eyebrow b-sopra">Braccia</p>
          <figure className="b-fig b-braccio">
            <img src={img('braccio')} width={864} height={1152} loading="lazy" decoding="async"
              alt="Il braccio dell'armatura di profilo, con i motori alla spalla e al gomito e le griglie sull'avambraccio" />
            <span className="b-anello b-spalla" aria-hidden="true"><i /><i /></span>
            <span className="b-anello b-gomito" aria-hidden="true"><i /><i /></span>
            {VOCI.map((v, k) => (
              <Voce key={k} scena={sez} vita={VITA(k)} x={v.x} y={v.y} lato={v.lato} lungo={v.lungo}
                nome={v.nome} nota={v.nota} evita=".b-testo1" />
            ))}
          </figure>
          <div className="b-testo1">
            <p className="b-frase">
              <span className="b-meta b-meta-a">Non sollevano al posto tuo:</span>{' '}
              <span className="b-meta b-meta-b">sollevano con te.</span>
            </p>
            <p className="b-nota">Un motore alla spalla, uno al gomito. Un condotto porta l’idrogeno a gomito e palmo.</p>
          </div>
        </div>

        {/* Tempo 2: la mano, con il campo ASCII sopra la foto e sotto i testi */}
        <div className="b-quadro b-q2">
          <div className="b-mano">
            <div className="b-scossa" ref={scossa}>
              <img src={img('propulsore')} width={1024} height={1024} loading="lazy" decoding="async"
                alt="La mano dell'armatura aperta, palmo in vista, con l'emettitore a disco al centro" />
              <canvas ref={tela} className="b-tela" aria-hidden="true" />
              {TEL && (
                <button type="button" className="b-tocca" onClick={spara} aria-label="Fai partire un colpo dal palmo">
                  <i aria-hidden="true" /><span aria-hidden="true">Tocca il palmo</span>
                </button>
              )}
            </div>
          </div>
          {!fermo && <canvas ref={campoTela} className="b-campo" aria-hidden="true" />}
          {TEL && (
            <div className="b-tel">
              <div className="b-tc b-tc-a" ref={n => { schermate.current[0] = n }}>
                <p className="eyebrow">Attacco</p>
                <p className="b-tg"><span>Nel palmo,</span> <span>l’emettitore.</span></p>
              </div>
              <div className="b-tc b-tc-b" ref={n => { schermate.current[1] = n }}>
                <p className="b-tg"><span>Non serve a volare.</span> <span className="b-ambra">Serve a colpire.</span></p>
              </div>
              {VERBI.map((x, k) => (
                <div className={'b-tc b-tv' + (x.nucleo ? ' is-nucleo' : '')} key={x.v} ref={n => { schermate.current[k + 2] = n }}>
                  <p className="b-tn"><b>0{k + 1}</b> / 03 · <span>{x.quando}</span></p>
                  <p className="b-tg">{x.v}</p>
                  <p className="b-tx">{x.nota.charAt(0).toUpperCase() + x.nota.slice(1)}.</p>
                  {x.nucleo && <p className="b-tx b-ta">Oggi a colpi contati. Con il nucleo, senza contarli.</p>}
                </div>
              ))}
            </div>
          )}
          <div className="b-testo2">
            <p className="eyebrow">Attacco</p>
            <p className="b-titolo2">Nel palmo. L’emettitore.</p>
            <p className="b-corpo">Un solo strumento, tre lavori. Non serve a volare: serve a colpire.</p>
            <ol className="b-verbi">
              {VERBI.map(x => (
                <li key={x.v}>
                  <span className="b-riga"><span className="b-verbo">{x.v}</span><span className={'b-quando' + (x.nucleo ? ' is-nucleo' : '')}>{x.quando}</span></span>
                  <span className="b-vnota">{x.nota}</span>
                </li>
              ))}
            </ol>
            <p className="b-attesa">Oggi a colpi contati. Con il nucleo, senza contarli.</p>
          </div>
        </div>

        {/* Tempo 3: il buio */}
        <div className="b-nero" aria-hidden="true" />
        <div className="b-quadro b-q3">
          <p className="b-chiave">
            <span className="b-k b-k1">Quello che la tuta accumula,</span>{' '}
            <span className="b-k b-k2">il palmo lo restituisce.</span>
          </p>
        </div>

      </div>
    </section>
  )
}

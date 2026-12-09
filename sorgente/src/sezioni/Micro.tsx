import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, lim, img, fermo } from '../roccia'
import './micro.css'

/* Micropropulsori: farli capire senza farli vedere.
   Una sola tela 2D: la figura di profilo resa in caratteri tenui (una fillText per riga e per colore),
   sopra di lei 160 punti ambra (i micropropulsori) piazzati in modo deterministico dentro la sagoma.
   Scena ferma guidata da --t: compaiono a ondate (contatore fino a «150+»), poi tre momenti:
   frenano (la figura scivola e si ferma), raddrizzano (la figura inclinata torna in asse),
   ti tengono in asse (una linea di mira entra, la figura scarta con le gambe, i propulsori davanti la fermano pulita,
   il colpo passa dove stava). Ogni propulsore prende aria da un lato e la rilancia dall'altro: si vede nei getti.
   La spinta di ognuno è piccola: lo spostamento lo fanno le gambe, loro lo rendono pulito.
   Chiusura: la spinta sotto i piedi per un salto. Il testo di ogni momento entra con il moto della figura. */

const N_PROP = 160                        // più di 150: il contatore si ferma su «150+»
const MAX_CELLE = 9000                    // tetto di celle di caratteri della figura
const RAMPA = ' .·:-=+*#%@'               // dal vuoto al pieno
const GETTO = '≡=-·.'                     // getto: dal più vicino al più lontano
const ARIA = '.·:', ARIA_SX = ':·.'          // aria che entra dal lato opposto al getto
const GETTO_DX: string[] = [], GETTO_SX: string[] = []
for (let n = 0; n <= GETTO.length; n++) { GETTO_DX.push(GETTO.slice(0, n)); GETTO_SX.push([...GETTO.slice(0, n)].reverse().join('')) }
const CONTA: string[] = []                // etichette del contatore già pronte: niente stringhe nuove mentre si scorre
for (let i = 0; i <= 150; i++) CONTA.push(String(i).padStart(3, '0'))
CONTA.push('150+')
const MIRA = { x: 0.52, y: 0.36 }         // dove punta la linea di mira, in frazione del riquadro di profilo.webp (il petto)
const PERNO = { x: 0.5, y: 0.95 }         // la figura ruota attorno ai piedi
const MC = 108, MR = 144                  // maschera fissa (un pixel ogni 8 della foto) per piazzare i punti e tracciare la mira
const TRATTEGGIO = [10, 8], PIENO: number[] = []
const AMBRA = '#F28C28', BIANCO = '#FFE9D2', ROSSO = '#FF2A2A'
/* Telefono (deciso al caricamento, come in App): figura più grande, racconto più corto e un colpo al tocco.
   Tocchi un punto dello schermo: lì c'è chi spara. La mira corre al petto, i micropropulsori dal lato di chi spara
   spingono, la figura scarta, quelli dall'altro lato la fermano; il colpo passa dove stava, poi lei torna in asse. */
const TEL = matchMedia('(max-width: 820px)').matches
const DUR_TIRO = 1500                     // ms di un colpo al tocco
/* Telefono: il racconto ha tempi suoi. L'avanzamento della scena (p) si rimappa sulla scaletta comune (d) a tratti lineari,
   così ogni battuta ha circa mezzo schermo di scorrimento e l'ultima resta ferma un momento prima che la scena riparta. */
const NODI_P = [0, 0.14, 0.29, 0.44, 0.62, 0.79, 0.94, 1]
const NODI_D = [0.05, 0.25, 0.46, 0.655, 0.775, 0.925, 0.99, 1]
const rimappa = (p: number) => {
  let i = 1
  while (i < NODI_P.length - 1 && p > NODI_P[i]) i++
  return NODI_D[i - 1] + (NODI_D[i] - NODI_D[i - 1]) * lim((p - NODI_P[i - 1]) / (NODI_P[i] - NODI_P[i - 1]))
}
type Tiro = { t0: number; tx: number; ty: number; cx: number; cy: number; dir: number; amp: number; ox: number }

// --- fasi della scena: un solo vettore riscritto a ogni passo, letto sia dalla tela sia dal CSS
const F = new Float32Array(32)
// i primi valori diventano variabili CSS sulla sezione, nell'ordine di questo elenco
const NOMI = ['--io', '--co', '--fx', '--fv', '--fi', '--fo', '--ra', '--ri', '--ro', '--si', '--sx', '--so', '--kk', '--kr', '--ko', '--ci', '--cv', '--cn', '--rn', '--sq'] as const
const L_ = 20, COMPARSA = 21, LINEA = 22, COLPO = 23, SPEGNI = 24, SALTO = 25, FF = 26, FR1 = 27, FR2 = 28, FS = 29, FC = 30, OMBRA = 31
const V_FRENA = 1 / 0.105                 // velocità della scivolata: percorre tutto lo spostamento in 0.05 costanti + 0.11 di frenata

function fasi(t: number) {
  F[0] = 1 - tratto(t, 0.255, 0.29)                                   // apertura che se ne va
  F[L_] = tratto(t, 0.07, 0.25)                                       // ondate di accensione
  F[1] = tratto(t, 0.06, 0.08) * (1 - tratto(t, 0.27, 0.3))           // contatore
  // la sagoma si scrive dall'alto; sul telefono c'è già quando la scena entra (niente schermo vuoto all'arrivo)
  F[COMPARSA] = TEL ? 1 : tratto(t, 0, 0.06)
  // FRENANO: scivola di lato a velocità costante, poi i propulsori davanti la fermano
  let fx = 1, fv = 0
  if (t >= 0.25 && t < 0.3) { fx = 1 - V_FRENA * (t - 0.25); fv = 1 }
  else if (t >= 0.3) { const k = Math.min(t - 0.3, 0.11); fx = 1 - V_FRENA * 0.05 - V_FRENA * (k - k * k / 0.22); fv = 1 - k / 0.11 }
  F[2] = Math.max(0, fx); F[3] = fv
  F[4] = tratto(t, 0.26, 0.3); F[5] = 1 - tratto(t, 0.45, 0.48)
  F[FF] = t > 0.3 && t < 0.455 ? lim((t - 0.3) / 0.008) * Math.max(Math.sqrt(fv), 0.55) * (1 - tratto(t, 0.42, 0.455)) : 0
  // RADDRIZZANO: la figura si inclina, poi torna dritta con un piccolo assestamento (molla smorzata)
  const pR = tratto(t, 0.51, 0.62)
  F[6] = pR > 0 ? 8 * Math.exp(-4 * pR) * Math.cos(7 * pR) * (1 - tratto(pR, 0.85, 1)) : 8 * dolce(tratto(t, 0.465, 0.505))
  F[7] = tratto(t, 0.47, 0.5); F[8] = 1 - tratto(t, 0.63, 0.66); F[18] = tratto(t, 0.585, 0.62)
  F[FR1] = pR > 0 && pR < 1 ? lim(pR * 30) * Math.max(1 - tratto(pR, 0.05, 0.4), 0.5) * (1 - tratto(pR, 0.82, 1)) : 0
  F[FR2] = pR > 0.3 && pR < 0.6 ? 0.7 * Math.sin(Math.PI * (pR - 0.3) / 0.3) : 0
  // TI TENGONO IN ASSE: entra la mira, la figura scarta con le gambe, i propulsori davanti la fermano senza sbandare
  F[LINEA] = tratto(t, 0.655, 0.705)
  const dS = tratto(t, 0.712, 0.75)
  F[10] = 1 - (1 - dS) ** 3
  F[FS] = dS > 0.35 && t < 0.86 ? lim((dS - 0.35) * 25) * Math.max(Math.sqrt(1 - dS), 0.5) * (1 - tratto(t, 0.8, 0.86)) : 0
  F[COLPO] = tratto(t, 0.735, 0.79); F[19] = F[COLPO]
  F[SPEGNI] = 1 - tratto(t, 0.86, 0.9)
  F[OMBRA] = dS > 0 ? 0.16 * (1 - tratto(t, 0.75, 0.81)) : 0
  F[9] = tratto(t, 0.665, 0.695); F[11] = 1 - tratto(t, 0.89, 0.92)
  F[12] = tratto(t, 0.77, 0.83); F[13] = tratto(t, 0.82, 0.88); F[14] = 1 - tratto(t, 0.895, 0.925)
  // SALTO: spinta sotto i piedi, su e giù, piccola frenata all'atterraggio
  const pC = tratto(t, 0.93, 0.985)
  F[SALTO] = pC
  F[FC] = pC > 0 && pC < 1 ? Math.max(lim(pC * 25) * (1 - tratto(pC, 0.08, 0.35)), 0.6 * lim((pC - 0.78) / 0.06) * (1 - tratto(pC, 0.9, 1))) : 0
  F[15] = tratto(t, 0.925, 0.955); F[16] = dolce(tratto(t, 0.95, 0.985)); F[17] = tratto(t, 0.965, 0.99)
  if (TEL) {
    // sul telefono i testi stanno tutti nello stesso posto: ognuno esce del tutto prima che entri il successivo
    F[0] = 1 - tratto(t, 0.215, 0.25)
    F[5] = 1 - tratto(t, 0.435, 0.462)
    F[11] = 1 - tratto(t, 0.758, 0.775)
    F[12] = tratto(t, 0.782, 0.835)
    F[13] = tratto(t, 0.84, 0.885)
  }
}
/** Un colpo al tocco, p = 0..1: scarto, getti di partenza (lato di chi spara) e di frenata (lato opposto), mira, proiettile. */
const TR = { off: 0, lancio: 0, frena: 0, mira: 0, via: 0, colpo: 0, ombra: 0 }
function tiroIn(p: number) {
  const s = tratto(p, 0.1, 0.32), r = dolce(tratto(p, 0.62, 1))
  TR.off = (1 - (1 - s) ** 3) * (1 - r)
  TR.lancio = p > 0.1 && p < 0.3 ? lim((p - 0.1) * 30) * (1 - tratto(p, 0.16, 0.3)) : 0
  TR.frena = p > 0.26 && p < 0.42 ? 0.9 * Math.sin(Math.PI * (p - 0.26) / 0.16) : 0
  TR.mira = dolce(tratto(p, 0, 0.12)); TR.via = 1 - tratto(p, 0.52, 0.66)
  TR.colpo = tratto(p, 0.24, 0.5); TR.ombra = p > 0.2 && p < 0.62 ? 0.18 * (1 - tratto(p, 0.45, 0.62)) * tratto(p, 0.2, 0.26) : 0
}
const attivo = (t: number) => (t > 0.3 && t < 0.455) || (t > 0.51 && t < 0.62) || (t > 0.712 && t < 0.86) || (t > 0.93 && t < 0.985)

// --- generatore deterministico: i punti cadono sempre negli stessi posti
const caso = (seme: number) => () => {
  seme = (seme + 0x6d2b79f5) | 0
  let x = Math.imul(seme ^ (seme >>> 15), 1 | seme)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

type Punti = { x: Float32Array; y: Float32Array; u: Float32Array; soglia: Float32Array; n: number }

/** Piazza i micropropulsori dentro la sagoma: mai sul bordo, più fitti su spalle, schiena, fianchi e polpacci.
    u = posizione nella larghezza del corpo su quella riga (0 davanti, 1 dietro: la figura guarda a sinistra). */
function piazza(m: Uint8Array): Punti {
  const sx = new Int16Array(MR).fill(-1), dx = new Int16Array(MR).fill(-1)
  for (let r = 0; r < MR; r++) for (let c = 0; c < MC; c++) if (m[r * MC + c]) { if (sx[r] < 0) sx[r] = c; dx[r] = c }
  const peso = (y: number) => y < 0.19 ? 0.25 : y < 0.33 ? 1 : y < 0.45 ? 0.5 : y < 0.57 ? 1 : y < 0.66 ? 0.45 : y < 0.72 ? 0.6 : y < 0.87 ? 1 : 0.75
  const P: Punti = { x: new Float32Array(N_PROP), y: new Float32Array(N_PROP), u: new Float32Array(N_PROP), soglia: new Float32Array(N_PROP), n: 0 }
  const rnd = caso(150)
  const dentro = (c: number, r: number) => c > 0 && r > 0 && c < MC - 1 && r < MR - 1 && m[r * MC + c] && m[r * MC + c - 1] && m[r * MC + c + 1] && m[(r - 1) * MC + c] && m[(r + 1) * MC + c]
  for (let prove = 0; P.n < N_PROP && prove < 80000; prove++) {
    const c = (rnd() * MC) | 0, r = (rnd() * MR) | 0
    if (!dentro(c, r)) continue
    const larg = dx[r] - sx[r]; if (larg < 3) continue
    const x = (c + 0.5) / MC, y = (r + 0.5) / MR, u = (c - sx[r]) / larg
    const p = peso(y) * (u > 0.62 && y > 0.18 && y < 0.6 ? 1.6 : 1)
    if (rnd() * 1.6 > p) continue
    const d2 = prove < 40000 ? 5 : 2.2                               // distanza minima, allentata se la sagoma è piena
    let ok = true
    for (let j = 0; j < P.n && ok; j++) { const a = (P.x[j] - x) * MC, b = (P.y[j] - y) * MR; if (a * a + b * b < d2) ok = false }
    if (!ok) continue
    // ondate: spalle, schiena, fianchi, polpacci, poi tutto il resto
    const w = y < 0.33 ? 0 : u > 0.62 && y < 0.6 ? 1 : y >= 0.45 && y < 0.6 ? 2 : y >= 0.66 && y < 0.87 ? 3 : 4
    const i = P.n++
    P.x[i] = x; P.y[i] = y; P.u[i] = u; P.soglia[i] = w * 0.18 + rnd() * 0.16 + y * 0.04
  }
  return P
}

/** Pendenza della linea di mira (in pixel) che passa dal petto e manca la figura spostata a sinistra di D. */
function pendenza(m: Uint8Array, D: number) {
  const sposta = Math.round(D * MC)
  for (let s = 0.9; s < 8; s += 0.1) {
    let tocca = false
    for (let c = 0; c < MC && !tocca; c++) {
      const ny = MIRA.y + ((c + 0.5) / MC - MIRA.x) * s * 0.75
      if (ny < 0 || ny >= 1) continue
      const r = (ny * MR) | 0
      for (let dr = -3; dr <= 3 && !tocca; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, co = c + sposta + dc
        if (rr >= 0 && rr < MR && co >= 0 && co < MC && m[rr * MC + co]) { tocca = true; break }
      }
    }
    if (!tocca) return s
  }
  return 8
}

export default function Micro() {
  const ref = useRef<HTMLElement>(null)
  const scena = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), conta = useRef<HTMLSpanElement>(null)
  const passo = useRef<(t: number) => void>(() => {})
  const cache = useRef(new Float32Array(NOMI.length).fill(-9))
  const spara = useRef<(x: number, y: number) => void>(() => {})
  const entra = useRef(TEL && !fermo ? 0 : 1)                      // telefono: quanto della sagoma è scritto mentre la scena sale
  const passoE = useRef<() => void>(() => {})
  const misure = useRef<[number, number]>([0, 0])                  // altezza della sezione e della scena
  const invito = useRef(-1)
  const [usato, setUsato] = useState(false)                        // l'invito «Tocca» sparisce dopo il primo colpo
  const tocca = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    spara.current(e.clientX - r.left, e.clientY - r.top)
    if (!usato) setUsato(true)
  }

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    if (TEL) {
      // l'invito al tocco c'è solo a scena ferma, e lascia il posto alla chiusura
      const v = tratto(t, 0.015, 0.05) * (1 - tratto(t, 0.77, 0.8))
      if (v !== invito.current) { invito.current = v; el.style.setProperty('--inv', v.toFixed(3)) }
      t = rimappa(t)
    }
    fasi(t)
    const s = el.style, k = cache.current
    for (let i = 0; i < NOMI.length; i++) {
      const v = F[i]
      if (Math.abs(v - k[i]) > 0.0015 || (v !== k[i] && (v === 0 || v === 1))) { k[i] = v; s.setProperty(NOMI[i], v.toFixed(3)) }
    }
    passo.current(t)
  })
  /* Telefono, giunzione con la sezione prima: mentre la scena sale dal basso la sagoma si scrive riga per riga,
     ed è intera quando la scena si ferma. Qui t è l'avanzamento «passa»: serve solo il tratto d'ingresso. */
  useAvanza(ref, 'passa', (t, el) => {
    if (!TEL || fermo) return
    const [Hz, H] = misure.current; if (!H) return                 // misure lette in misura(), non a ogni fotogramma
    const e = tratto(t * (Hz + H) / H, 0.1, 0.94)
    if (e === entra.current) return
    entra.current = e
    passoE.current()
  })

  useEffect(() => {
    const sc = scena.current!, c = tela.current!, cx = c.getContext('2d')!
    const prova = document.createElement('canvas'), px = prova.getContext('2d', { willReadFrequently: true })!
    // alone dei punti: una piccola sfumatura disegnata una volta sola
    const alone = document.createElement('canvas'); alone.width = alone.height = 64
    { const a = alone.getContext('2d')!, g = a.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,214,160,.95)'); g.addColorStop(0.25, 'rgba(242,140,40,.55)'); g.addColorStop(1, 'rgba(242,140,40,0)')
      a.fillStyle = g; a.fillRect(0, 0, 64, 64) }

    const foto = new Image(); foto.decoding = 'async'; foto.src = img('profilo')
    let maschera: Uint8Array | null = null, P: Punti | null = null
    let Ws = 0, Hs = 0, dpr = 1, bw = 0, bh = 0, bx = 0, by = 0, A = 0, D = 0, pend = 2
    let f = 10, cw = 6, ch = 11, righe = 0, font = ''
    let rigaA: string[] = [], rigaB: string[] = [], xA = new Float32Array(0), xB = new Float32Array(0)
    let tt = fermo ? 1 : 0, vista = false, anim = 0, finoA = 0, ultimoConto = -1
    let tiro: Tiro | null = null, oxScorre = 0

    // --- maschera fissa e punti: una volta sola, appena la foto è leggibile
    const prepara = () => {
      prova.width = MC; prova.height = MR
      px.clearRect(0, 0, MC, MR); px.drawImage(foto, 0, 0, MC, MR)
      const d = px.getImageData(0, 0, MC, MR).data
      maschera = new Uint8Array(MC * MR)
      for (let i = 0; i < MC * MR; i++) maschera[i] = d[i * 4 + 3] > 140 ? 1 : 0
      P = piazza(maschera)
    }

    // --- griglia dei caratteri: dipende dalla misura della scena
    const misura = () => {
      if (!foto.complete || !foto.naturalWidth) return
      try { if (!maschera) prepara() } catch { return }
      Ws = sc.clientWidth; Hs = sc.clientHeight
      if (!Ws || !Hs) return
      misure.current[0] = ref.current!.offsetHeight; misure.current[1] = Hs
      const telefono = Ws <= 820
      dpr = Math.min(devicePixelRatio || 1, telefono ? 1.25 : 1.5)
      c.width = Math.round(Ws * dpr); c.height = Math.round(Hs * dpr)
      // riquadro della figura (px CSS), proporzione della foto 3:4
      let centro: number
      if (fermo) { bh = Math.min(Hs - 40, (Ws * 0.8) / 0.75); centro = Ws * 0.5; by = (Hs - bh) / 2 }
      else if (telefono) { const giu = Hs * 0.6; bh = Math.min(giu - 59, (Ws * 0.95) / 0.75); centro = Ws * 0.56; by = 59 + (giu - 59 - bh) / 2 }
      else { bh = Math.min(Hs * 0.9 - 51, (Ws * 0.42) / 0.75); centro = Ws * 0.64; by = 51 + (Hs - 51 - bh) / 2 }
      bw = bh * 0.75; bx = centro - bw / 2
      A = (telefono ? 0.14 : 0.22) * bw; D = telefono ? 0.42 : 0.5
      pend = pendenza(maschera!, D)
      // corpo dei caratteri: il più piccolo che sta sotto il tetto di celle (più rado sul telefono)
      f = Math.max(telefono ? 10 : 8, Math.sqrt((bw * bh) / (0.6 * 1.12 * (telefono ? 4200 : 8400))))
      for (let giri = 0; giri < 40; giri++) {
        font = `500 ${f.toFixed(2)}px "JetBrains Mono",ui-monospace,monospace`
        cx.font = font; cw = cx.measureText('M').width || f * 0.6; ch = f * 1.12
        if (Math.floor(bw / cw) * Math.floor(bh / ch) <= MAX_CELLE) break
        f *= 1.05
      }
      const col = Math.max(1, Math.floor(bw / cw)); righe = Math.max(1, Math.floor(bh / ch))
      cw = bw / col; ch = bh / righe                                   // la griglia copre esattamente il riquadro
      prova.width = col; prova.height = righe; px.imageSmoothingQuality = 'high'
      px.clearRect(0, 0, col, righe); px.drawImage(foto, 0, 0, col, righe)
      const d = px.getImageData(0, 0, col, righe).data, n = col * righe
      const luce = new Float32Array(n); let max = 0.001
      for (let i = 0; i < n; i++) {
        const a = d[i * 4 + 3] / 255
        luce[i] = a < 0.15 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 * a
        if (luce[i] > max) max = luce[i]
      }
      // due stringhe per riga: ambra per la massa, bianco caldo per le luci; spazi dove non c'è niente
      rigaA = new Array(righe); rigaB = new Array(righe); xA = new Float32Array(righe); xB = new Float32Array(righe)
      const sa: string[] = new Array(col), sb: string[] = new Array(col)
      for (let r = 0; r < righe; r++) {
        let a0 = -1, a1 = -1, b0 = -1, b1 = -1
        for (let q = 0; q < col; q++) {
          const l = luce[r * col + q]; sa[q] = ' '; sb[q] = ' '
          if (l < 0) continue
          const v = Math.pow(l / max, 0.7), ch2 = RAMPA[1 + Math.round(v * (RAMPA.length - 2))]
          if (v > 0.8) { sb[q] = ch2; if (b0 < 0) b0 = q; b1 = q } else { sa[q] = ch2; if (a0 < 0) a0 = q; a1 = q }
        }
        rigaA[r] = a0 < 0 ? '' : sa.slice(a0, a1 + 1).join(''); xA[r] = a0 * cw
        rigaB[r] = b0 < 0 ? '' : sb.slice(b0, b1 + 1).join(''); xB[r] = b0 * cw
      }
      disegna(tt, performance.now())
    }

    // --- la figura in caratteri, nel sistema del riquadro (0,0 = angolo in alto a sinistra)
    const figura = (fino: number, alfaA: number, alfaB: number) => {
      cx.fillStyle = AMBRA; cx.globalAlpha = alfaA
      for (let r = 0; r < fino; r++) if (rigaA[r]) cx.fillText(rigaA[r], xA[r], r * ch)
      if (alfaB > 0) { cx.fillStyle = BIANCO; cx.globalAlpha = alfaB; for (let r = 0; r < fino; r++) if (rigaB[r]) cx.fillText(rigaB[r], xB[r], r * ch) }
    }

    const disegna = (t: number, ora: number) => {
      if (!righe || !P) return
      if (fermo) { F.fill(0); F[L_] = 1; F[COMPARSA] = 1 } else { fasi(t); if (TEL) F[COMPARSA] = entra.current }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0)
      cx.clearRect(0, 0, Ws, Hs)
      cx.font = font; cx.textBaseline = 'top'; cx.textAlign = 'left'
      oxScorre = fermo ? 0 : F[2] * A - F[10] * D * bw
      // colpo al tocco (telefono): si somma alla scena guidata dallo scorrimento
      const pT = tiro ? (ora - tiro.t0) / DUR_TIRO : 1
      if (tiro && pT >= 1) tiro = null
      if (tiro) tiroIn(lim(pT)); else { TR.off = TR.lancio = TR.frena = TR.ombra = 0 }
      const ox = oxScorre + (tiro ? tiro.dir * tiro.amp * TR.off : 0)
      const oy = fermo ? 0 : -0.06 * bh * Math.sin(Math.PI * F[SALTO])
      const ang = fermo ? 0 : F[6] * Math.PI / 180

      // l'ombra di dove stava, mentre il colpo passa
      if (F[OMBRA] > 0.005) { cx.translate(bx, by); figura(righe, F[OMBRA], 0); cx.setTransform(dpr, 0, 0, dpr, 0, 0) }
      if (tiro && TR.ombra > 0.005) { cx.translate(bx + tiro.ox, by); figura(righe, TR.ombra, 0); cx.setTransform(dpr, 0, 0, dpr, 0, 0) }

      // figura nel suo sistema: spostata, sollevata, ruotata attorno ai piedi
      const pxp = bx + ox + PERNO.x * bw, pyp = by + oy + PERNO.y * bh
      cx.translate(pxp, pyp); if (ang) cx.rotate(ang); cx.translate(-PERNO.x * bw, -PERNO.y * bh)
      const comp = F[COMPARSA], fino = comp >= 1 ? righe : Math.floor(comp * righe)
      figura(fino, 0.62, 0.8)
      if (fino < righe && rigaA[fino]) { cx.fillStyle = BIANCO; cx.globalAlpha = 0.85; cx.fillText(rigaA[fino], xA[fino], fino * ch) }   // il fronte della scrittura

      // micropropulsori
      const L0 = F[L_], fF = F[FF], fR1 = F[FR1], fR2 = F[FR2], fS = F[FS], fC = F[FC]
      const tL = TR.lancio, tB = TR.frena, avanti = tiro ? tiro.dir > 0 : true   // avanti: si sposta a destra, spingono quelli davanti
      const L = tiro ? 1 : L0                                         // durante un colpo si vedono tutti
      const momento = !fermo && tratto(t, 0.27, 0.3) > 0 && t < 0.99
      const lato = Math.max(2, cw * 0.5)
      let accesi = 0
      for (let i = 0; i < P.n; i++) {
        const sg = P.soglia[i]; if (sg > L) continue
        if (sg <= L0) accesi++
        const u = P.u[i], y = P.y[i], x0 = P.x[i] * bw, y0 = y * bh
        let a = 0
        if (fF && u < 0.35) a = fF
        if (fR1 && u > 0.62 && y < 0.6) a = fR1
        if (fR2 && u < 0.38 && y < 0.6) a = fR2
        if (fS && u < 0.45) a = fS
        if (fC && y > 0.86) a = fC
        if (tL && (avanti ? u < 0.4 : u > 0.6) && tL > a) a = tL
        if (tB && (avanti ? u > 0.6 : u < 0.4) && tB > a) a = tB
        const lampo = L0 < 1 && sg <= L0 ? lim(1 - (L0 - sg) / 0.05) : 0
        const fuoco = a > lampo ? a : lampo
        cx.fillStyle = AMBRA; cx.globalAlpha = momento ? 0.6 + 0.4 * a : 0.9
        cx.fillRect(x0 - lato / 2, y0 - lato / 2, lato, lato)
        if (fuoco > 0.02) {
          const R = cw * (1 + 2.2 * fuoco)
          cx.globalAlpha = fuoco * 0.8; cx.drawImage(alone, x0 - R, y0 - R, R * 2, R * 2)
          cx.fillStyle = BIANCO; cx.globalAlpha = fuoco; cx.fillRect(x0 - lato * 0.35, y0 - lato * 0.35, lato * 0.7, lato * 0.7)
        }
      }

      // getti: brevissimi, in caratteri, dalla parte dove esce la spinta
      if (fF || fR1 || fR2 || fS || tL || tB) {
        cx.fillStyle = BIANCO
        for (let i = 0; i < P.n; i++) {
          if (P.soglia[i] > L) continue
          const u = P.u[i], y = P.y[i]
          let a = 0, dx = 0
          if (fF && u < 0.35) { a = fF; dx = -1 }                       // frenano: la spinta esce davanti
          else if (fR1 && u > 0.62 && y < 0.6) { a = fR1; dx = 1 }      // raddrizzano: escono dietro, spingono avanti la parte alta
          else if (fR2 && u < 0.38 && y < 0.6) { a = fR2; dx = -1 }     // assestamento: un colpo davanti
          else if (fS && u < 0.45) { a = fS; dx = -1 }                  // fine dello scarto: tutti quelli davanti insieme, frenano pulito
          else if (tL && (avanti ? u < 0.4 : u > 0.6)) { a = tL; dx = avanti ? -1 : 1 }   // colpo al tocco: spingono dal lato di chi spara
          else if (tB && (avanti ? u > 0.6 : u < 0.4)) { a = tB; dx = avanti ? 1 : -1 }   // e dall'altro lato frenano
          if (!a) continue
          const tremo = 0.75 + 0.25 * Math.sin(i * 3.1 + ora * 0.06)
          const n = Math.min(GETTO.length, Math.round(a * GETTO.length * tremo)); if (!n) continue
          cx.globalAlpha = a * (0.55 + 0.45 * Math.sin(i * 7.3 + ora * 0.045))
          const x0 = P.x[i] * bw, y0 = P.y[i] * bh - ch / 2
          // l'aria entra dal lato opposto e scorre verso il punto
          const corsa = 1 - ((ora * 0.004 + i * 0.37) % 1), al = cx.globalAlpha
          if (dx < 0) {
            cx.textAlign = 'right'; cx.fillText(GETTO_SX[n], x0 - cw * 0.6, y0)
            cx.globalAlpha = al * 0.45; cx.textAlign = 'left'; cx.fillText(ARIA_SX, x0 + cw * (0.6 + 2 * corsa), y0)
          } else {
            cx.textAlign = 'left'; cx.fillText(GETTO_DX[n], x0 + cw * 0.6, y0)
            cx.globalAlpha = al * 0.45; cx.textAlign = 'right'; cx.fillText(ARIA, x0 - cw * (0.6 + 2 * corsa), y0)
          }
          cx.globalAlpha = al
        }
        cx.textAlign = 'left'
      }
      if (fC) {                                                         // salto: getti verso terra, scritti in un sistema ruotato di 90°
        cx.fillStyle = BIANCO; cx.rotate(Math.PI / 2)
        for (let i = 0; i < P.n; i++) {
          if (P.y[i] <= 0.86 || P.soglia[i] > L) continue
          const n = Math.min(GETTO.length, Math.round(fC * GETTO.length * (0.75 + 0.25 * Math.sin(i * 3.1 + ora * 0.06)))); if (!n) continue
          cx.globalAlpha = fC * (0.55 + 0.45 * Math.sin(i * 7.3 + ora * 0.045))
          cx.fillText(GETTO_DX[n], P.y[i] * bh + cw * 0.6, -P.x[i] * bw - ch / 2)
        }
      }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // linea di mira: dall'alto a sinistra al petto, e oltre dopo il colpo
      const k = F[LINEA], q = F[COLPO], sp = F[SPEGNI]
      if (k > 0 && sp > 0) {
        const tx = bx + MIRA.x * bw, ty = by + MIRA.y * bh               // il petto prima dello scarto
        const x0 = tx - ty / pend, x1 = tx + (Hs - ty) / pend, lT = ty / Hs
        const lFine = Math.max(k * lT, q)
        cx.strokeStyle = ROSSO; cx.lineWidth = 1.25; cx.globalAlpha = 0.85 * sp; cx.setLineDash(TRATTEGGIO)
        cx.beginPath(); cx.moveTo(x0, 0); cx.lineTo(x0 + (x1 - x0) * lFine, Hs * lFine); cx.stroke()
        cx.setLineDash(PIENO)
        const m = lim((k - 0.85) * 7) * (1 - F[10])                     // mirino sul petto, finché la figura è lì
        if (m > 0) {
          cx.globalAlpha = m; cx.lineWidth = 1.5; cx.beginPath()
          cx.moveTo(tx - 16, ty); cx.lineTo(tx - 6, ty); cx.moveTo(tx + 6, ty); cx.lineTo(tx + 16, ty)
          cx.moveTo(tx, ty - 16); cx.lineTo(tx, ty - 6); cx.moveTo(tx, ty + 6); cx.lineTo(tx, ty + 16); cx.stroke()
        }
        if (q > 0 && q < 1) {                                            // il colpo: un tratto pieno che corre lungo la linea
          const c0 = Math.max(0, q - 0.12)
          cx.globalAlpha = sp; cx.lineWidth = 2.5; cx.strokeStyle = BIANCO
          cx.beginPath(); cx.moveTo(x0 + (x1 - x0) * c0, Hs * c0); cx.lineTo(x0 + (x1 - x0) * q, Hs * q); cx.stroke()
        }
      }
      // colpo al tocco: mirino dove hai toccato, mira tratteggiata fino al petto, il proiettile passa dove stava
      if (tiro && TR.via > 0) {
        const { tx, ty, cx: px0, cy: py0 } = tiro
        const vx = px0 - tx, vy = py0 - ty, dl = Math.hypot(vx, vy) || 1, lung = Math.max(Ws, Hs) * 1.6
        const ux = vx / dl, uy = vy / dl
        cx.strokeStyle = ROSSO; cx.lineWidth = 1.5; cx.globalAlpha = TR.via
        cx.beginPath(); cx.arc(tx, ty, 9, 0, Math.PI * 2)
        cx.moveTo(tx - 15, ty); cx.lineTo(tx - 4, ty); cx.moveTo(tx + 4, ty); cx.lineTo(tx + 15, ty)
        cx.moveTo(tx, ty - 15); cx.lineTo(tx, ty - 4); cx.moveTo(tx, ty + 4); cx.lineTo(tx, ty + 15); cx.stroke()
        cx.lineWidth = 1.25; cx.globalAlpha = 0.85 * TR.via; cx.setLineDash(TRATTEGGIO)
        const fino = Math.max(TR.mira * dl, TR.colpo * lung)
        cx.beginPath(); cx.moveTo(tx + ux * 12, ty + uy * 12); cx.lineTo(tx + ux * fino, ty + uy * fino); cx.stroke()
        cx.setLineDash(PIENO)
        if (TR.colpo > 0 && TR.colpo < 1) {
          const d1 = TR.colpo * lung, d0 = Math.max(12, d1 - 70)
          cx.globalAlpha = TR.via; cx.lineWidth = 2.5; cx.strokeStyle = BIANCO
          cx.beginPath(); cx.moveTo(tx + ux * d0, ty + uy * d0); cx.lineTo(tx + ux * d1, ty + uy * d1); cx.stroke()
        }
      }
      cx.globalAlpha = 1

      // contatore: si riscrive solo quando cambia il numero
      const v = fermo || accesi > 150 ? 151 : accesi
      if (v !== ultimoConto && conta.current) { ultimoConto = v; conta.current.textContent = CONTA[v] }
    }

    // --- ciclo breve: solo mentre un getto è acceso e da poco si è scorso; fermo fuori schermo
    const giro = (ora: number) => {
      anim = 0; disegna(tt, ora)
      if (vista && ((attivo(tt) && ora < finoA) || tiro)) anim = requestAnimationFrame(giro)
    }
    // un tocco: chi spara è lì; la figura scarta dalla parte opposta, senza uscire dallo schermo
    spara.current = (x: number, y: number) => {
      if (!righe || !P || fermo) return
      const cx0 = bx + oxScorre + MIRA.x * bw, cy0 = by + MIRA.y * bh
      const dir = x < cx0 ? 1 : -1, centro = bx + oxScorre + 0.5 * bw
      const amp = Math.max(0.1 * bw, Math.min(0.3 * bw, dir > 0 ? 0.8 * Ws - centro : centro - 0.2 * Ws))
      tiro = { t0: performance.now(), tx: x, ty: y, cx: cx0, cy: cy0, dir, amp, ox: oxScorre }
      if (!anim && vista) anim = requestAnimationFrame(giro)
    }
    passoE.current = () => disegna(tt, performance.now())
    passo.current = (t: number) => {
      tt = t
      const ora = performance.now()
      disegna(t, ora)
      if (attivo(t)) { finoA = ora + 900; if (!anim && vista) anim = requestAnimationFrame(giro) }
    }

    const io = new IntersectionObserver(([e]) => {
      vista = e.isIntersecting
      if (!vista && anim) { cancelAnimationFrame(anim); anim = 0 }
    })
    const ro = new ResizeObserver(misura)
    foto.addEventListener('load', misura)
    io.observe(ref.current!); ro.observe(sc)
    document.fonts?.load('500 12px "JetBrains Mono"').then(misura, () => {})
    return () => {
      cancelAnimationFrame(anim); io.disconnect(); ro.disconnect()
      foto.removeEventListener('load', misura); passo.current = () => {}; passoE.current = () => {}; spara.current = () => {}
    }
  }, [])

  const parole = (testo: string, da: number) => testo.split(' ').map((p, i) => (
    <span key={i} className="mc-w" style={{ '--i': da + i } as CSSProperties}>{p} </span>
  ))

  return (
    <section ref={ref} className={`s-micro${fermo ? ' mc-fermo' : ''}`} id="micro" aria-labelledby="micro-titolo">
      <div className="mc-scena" ref={scena} onClick={TEL && !fermo ? tocca : undefined}>
        <canvas ref={tela} className="mc-tela" aria-hidden="true" />

        <p className="mc-conta" aria-hidden="true"><span ref={conta}>000</span><small>Sotto le placche</small></p>

        {!fermo && TEL && (
          <>
            <p className={`mc-invito${usato ? ' usato' : ''}`} aria-hidden="true"><span>Tocca lo schermo.<br />Spari tu.</span></p>

            <header className="mc-intro">
              <p className="eyebrow">Micropropulsori</p>
              <h2 id="micro-titolo" className="h2">Più di 150.<br /><span className="mc-cavo">Non ne vedi nessuno.</span></h2>
              <p className="lead">Stanno sotto le placche, dappertutto. Ognuno spinge poco.</p>
            </header>

            <div className="mc-m mc-frena">
              <p className="mc-parola">Frenano.</p>
              <p className="mc-nota">Spinte brevi contro lo slancio. Ti fermi dove decidi tu.</p>
            </div>

            <div className="mc-m mc-raddr">
              <p className="mc-parola">Raddrizzano.</p>
              <p className="mc-nota">Se perdi l’equilibrio, ti rimettono dritto.</p>
            </div>

            <div className="mc-m mc-sposta">
              <p className="mc-parola">
                <span className="mc-ombra" aria-hidden="true">Ti tengono in asse.</span>
                <span className="mc-vera">Ti tengono in asse.</span>
              </p>
              <p className="mc-nota">Tu ti sposti. Loro tengono la linea.</p>
            </div>

            <div className="mc-m mc-chiave">
              <p className="mc-frase">
                {parole('Non schiva il proiettile.', 0)}
                <span className="mc-ambra">{parole('Anticipa chi spara.', 4)}</span>
              </p>
              <ul className="mc-righe">
                <li style={{ '--i': 0 } as CSSProperties}>L’elmo legge la mira prima dello sparo.</li>
              </ul>
            </div>

            <div className="mc-m mc-fine">
              <p className="mc-salto">Sotto i piedi, una spinta in più per il salto.</p>
              <p className="mc-volo">Sembra di volare.</p>
              <p className="mc-nota">Il palmo colpisce. Questi correggono, anche la mira. Decidi sempre tu.</p>
            </div>
          </>
        )}

        {!fermo && !TEL && (
          <>
            <header className="mc-intro">
              <p className="eyebrow">Micropropulsori</p>
              <h2 id="micro-titolo" className="h2">Più di 150.<br /><span className="mc-cavo">Non ne vedi nessuno.</span></h2>
              <p className="mc-aria">Prendono aria. La rilanciano.</p>
              <p className="lead">Stanno sotto le placche, dappertutto. Ognuno spinge poco. Le gambe ti muovono, loro rendono pulito il movimento.</p>
            </header>

            <div className="mc-m mc-frena">
              <p className="mc-parola">Frenano.</p>
              <p className="mc-nota">Spinte brevi contro lo slancio. Ti fermi dove decidi tu.</p>
            </div>

            <div className="mc-m mc-raddr">
              <p className="mc-parola">Raddrizzano.</p>
              <p className="mc-nota">Se perdi l’equilibrio, ti rimettono dritto.</p>
            </div>

            <div className="mc-m mc-sposta">
              <p className="mc-parola">
                <span className="mc-ombra" aria-hidden="true">Ti tengono in asse.</span>
                <span className="mc-vera">Ti tengono in asse.</span>
              </p>
              <p className="mc-nota">Tu ti sposti. Loro tengono la linea.</p>
            </div>

            <div className="mc-m mc-chiave">
              <p className="mc-frase">
                {parole('Non schiva il proiettile.', 0)}
                <span className="mc-ambra">{parole('Anticipa chi spara.', 4)}</span>
              </p>
              <ul className="mc-righe">
                <li style={{ '--i': 0 } as CSSProperties}>L’elmo legge la mira prima dello sparo.</li>
                <li style={{ '--i': 1 } as CSSProperties}>Tu ti sposti.</li>
                <li style={{ '--i': 2 } as CSSProperties}>L’armatura accompagna il gesto.</li>
              </ul>
            </div>

            <div className="mc-m mc-fine">
              <p className="mc-salto">Sotto i piedi, una spinta in più per il salto.</p>
              <p className="mc-volo">Sembra di volare.</p>
              <p className="mc-nota">Il palmo colpisce. Questi correggono, anche la mira. Decidi sempre tu.</p>
            </div>
          </>
        )}
      </div>

      {/* meno movimento: la figura ferma con i punti accesi, e tutto il racconto qui sotto */}
      {fermo && (
        <div className="blocco mc-statico">
          <p className="eyebrow">Micropropulsori</p>
          <h2 id="micro-titolo" className="h2">Più di 150. Non ne vedi nessuno.</h2>
          <p className="mc-aria">Prendono aria. La rilanciano.</p>
          <p className="lead">Stanno sotto le placche, dappertutto. Ognuno spinge poco. Le gambe ti muovono, loro rendono pulito il movimento.</p>
          <dl className="mc-elenco">
            <dt>Frenano.</dt><dd>Spinte brevi contro lo slancio. Ti fermi dove decidi tu.</dd>
            <dt>Raddrizzano.</dt><dd>Se perdi l’equilibrio, ti rimettono dritto.</dd>
            <dt>Ti tengono in asse.</dt><dd>Tu ti sposti. Loro tengono la linea.</dd>
          </dl>
          <p className="mc-frase">Non schiva il proiettile. <span className="mc-ambra">Anticipa chi spara.</span></p>
          <ul className="mc-righe">
            <li>L’elmo legge la mira prima dello sparo.</li>
            <li>Tu ti sposti.</li>
            <li>L’armatura accompagna il gesto.</li>
          </ul>
          <p className="lead">Sotto i piedi, una spinta in più per il salto. Sembra di volare.</p>
          <p className="piccolo">Il palmo colpisce. Questi correggono, anche la mira. Decidi sempre tu.</p>
        </div>
      )}
    </section>
  )
}

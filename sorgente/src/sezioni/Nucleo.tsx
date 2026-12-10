import { useEffect, useRef, useState } from 'react'
import { useAvanza, tratto, dolce, lim, fermo, tocco, img } from '../roccia'
import ShinyText from '../reactbits/ShinyText'
import './nucleo.css'

/* Il nucleo: il finale, il momento di onestà. Oggi le batterie, domani il nucleo.
   Scena ferma, tutta guidata dallo scorrimento e reversibile.
   1. Buio: il busto emerge e lo zoom entra DENTRO la sede esagonale. Lo zoom non scala la foto nel DOM:
      è disegnato in una tela 2D grande quanto lo schermo, ritagliando solo la parte di foto che serve (memoria costante).
      Quando l'ingrandimento supera la qualità della foto, la foto si scioglie in caratteri ambra/rame
      e passa alla sede disegnata, a registro con la foto. Dentro, il titolo: «Oggi, batterie.» poi «Domani, il nucleo.»
   2. OGGI · BATTERIE: l'esagono si stringe al centro, il modulo entra e lo riempie di caratteri (tela 2D, indicatore di carica).
      I dati arrivano uno per volta attorno all'esagono, legati al bordo da un filo:
      3,8 kWh (pieno) · camminare (la carica scende lentissima) · colpi presi (impulsi, un filo di carica che torna fuori).
   3. CON IL NUCLEO: volare o colpire a distanza (la stessa carica brucia e cade in un lampo) · «× 200».
   4. Le frasi finali; sull'ultima l'esagono prende un contorno ambra che pulsa una volta.
   La sede NON è un SVG: è disegnata una volta in una tela della sua misura (densità ≤ 1,5) e solo ridisegnata quando
   cambia la sua luce. Un SVG grande quanto lo schermo, scalato a ogni fotogramma, a densità 2 veniva rasterizzato
   a tasselli e restava disegnato a metà. */

// Lunghezza della scena in "vh di scorrimento": la sezione è alta 840vh, si scorrono 740vh.
// I tempi dello zoom sono gli stessi di prima, misurati in vh: la parte che piace resta identica.
const V = 740
const v = (x: number) => x / V
type Tratto = [number, number]
const tr = (a: number, b: number): Tratto => [v(a), v(b)]

const T = {
  emerge: tr(6, 27), centra: tr(15, 51), zoom: tr(15, 78),
  sciogli: tr(74, 86),            // i caratteri dello zoom si spengono
  cambio: tr(72, 86),             // la sede disegnata si accende sotto di loro, alla stessa misura
  tit1: v(76), tit2: v(90), titVia: tr(152, 166),
  stringe: tr(150, 178), tela: tr(158, 174), entra: tr(160, 194), trama: tr(158, 194),
  oggi: tr(172, 182), oggiVia: tr(438, 448),
  cammina: tr(262, 336),
  colpi: [v(366), v(378), v(390)], ritorno: tr(404, 420),
  nucleo: tr(446, 456), ricarica: tr(446, 460), lampo: v(472),
  abbassa: tr(524, 538), x200: tr(536, 548), x200Via: tr(592, 604),
  frasi: [v(606), v(646), v(686)], riempie: tr(646, 662), acceso: tr(690, 708),
}

/* I dati. Ognuno ha un lato (attorno all'esagono), un'altezza, un tempo d'ingresso e d'uscita;
   la cifra si decifra da caratteri ASCII; le righe compaiono ciascuna al suo momento (lo spazio è già riservato: niente salti). */
type Riga = { testo: string; da: number; nota?: boolean }
type Dato = { lato: 'sx' | 'dx'; y: number; dentro: Tratto; fuori: Tratto; occhio: string; circa: boolean; cifra: string; cifraDa: number; righe: Riga[] }
const DATI: Dato[] = [
  {
    lato: 'sx', y: 0.38, dentro: tr(178, 190), fuori: tr(244, 256),
    occhio: 'Modulo di energia', circa: false, cifra: '3,8 kWh', cifraDa: v(180),
    righe: [
      { testo: 'Nella sede del petto, collegato e pieno.', da: v(190) },
      { testo: 'celle a 380 Wh/kg · 10 kg', da: v(198), nota: true },
    ],
  },
  {
    lato: 'dx', y: 0.52, dentro: tr(256, 268), fuori: tr(340, 352),
    occhio: 'Camminare · 0,5\u00a0kW', circa: true, cifra: '7 ore', cifraDa: v(260),
    righe: [
      { testo: 'di cammino per modulo.', da: v(268) },
      { testo: 'Con le due batterie sulla schiena: tre moduli. Circa venti ore.', da: v(292) },
      { testo: 'Bastano per camminare e per tutto il resto: motori, elmo, micropropulsori, diffusori.', da: v(314) },
    ],
  },
  {
    lato: 'sx', y: 0.56, dentro: tr(352, 364), fuori: tr(430, 442),
    occhio: 'Colpi presi', circa: true, cifra: '120 joule', cifraDa: v(354),
    righe: [
      { testo: 'Tanto vale un pugno forte.', da: v(360) },
      { testo: 'Un colpo preso rende poco: un quarto di secondo di cammino.', da: v(372) },
      { testo: 'Non ricarica. Torna indietro dai palmi.', da: v(402) },
    ],
  },
  {
    lato: 'dx', y: 0.44, dentro: tr(446, 458), fuori: tr(524, 536),
    occhio: 'Volo e colpi a distanza', circa: true, cifra: 'due minuti', cifraDa: T.lampo,
    righe: [
      { testo: 'Volare, o colpire a distanza: circa 100\u00a0kW.', da: v(450) },
      { testo: 'e lo stesso modulo è vuoto.', da: v(484) },
    ],
  },
]

/* Telefono (deciso al caricamento, come in App): Energia non c'è, quindi il Nucleo racconta da solo la sede.
   Scena di 600svh (500 di scorrimento): ogni schermata una idea, con il tempo di leggerla. Busto e «una sede esagonale» →
   zoom dentro → titolo → il modulo entra (3,8 kWh) → camminare (7 ore) → volare (il lampo) → «× 200» →
   le tre frasi, una per volta nello stesso posto (l'ultima resta, con la sede accesa).
   Al tocco, mentre il modulo è in scena: tocchi la sede e il modulo esce (la sede resta vuota), tocchi ancora e rientra. */
const TEL = matchMedia('(max-width: 820px)').matches
const VT = 500
const u = (a: number, b: number): Tratto => [a / VT, b / VT]
const T_TEL: typeof T = {
  emerge: u(0, 16), centra: u(28, 80), zoom: u(28, 104),
  sciogli: u(96, 114), cambio: u(94, 114),
  tit1: 104 / VT, tit2: 120 / VT, titVia: u(152, 166),
  stringe: u(154, 182), tela: u(162, 178), entra: u(166, 192), trama: u(162, 192),
  oggi: u(178, 190), oggiVia: u(298, 308),
  cammina: u(248, 292),
  colpi: [9, 9, 9], ritorno: [9, 9.1],
  nucleo: u(306, 316), ricarica: u(306, 320), lampo: 328 / VT,
  abbassa: u(364, 378), x200: u(370, 382), x200Via: u(396, 406),
  frasi: [406 / VT, 440 / VT, 474 / VT], riempie: u(440, 458), acceso: u(478, 494),
}
const APRI = u(4, 14), APRI_VIA = u(38, 50)       // la didascalia sul busto
const DATI_TEL: Dato[] = [
  {
    lato: 'sx', y: 0.38, dentro: u(184, 196), fuori: u(232, 242),
    occhio: 'Oggi · Modulo di energia', circa: false, cifra: '3,8 kWh', cifraDa: 186 / VT,
    righe: [
      { testo: 'Nella sede del petto, collegato e pieno.', da: 198 / VT },
      { testo: 'celle a 380 Wh/kg · 10 kg', da: 208 / VT, nota: true },
    ],
  },
  {
    lato: 'dx', y: 0.52, dentro: u(244, 256), fuori: u(292, 302),
    occhio: 'Camminare · 0,5\u00a0kW', circa: true, cifra: '7 ore', cifraDa: 246 / VT,
    righe: [
      { testo: 'di cammino per modulo.', da: 256 / VT },
      { testo: 'Con le due batterie sulla schiena: tre moduli. Circa venti ore.', da: 268 / VT },
    ],
  },
  {
    lato: 'dx', y: 0.44, dentro: u(308, 320), fuori: u(358, 368),
    occhio: 'Volo e colpi a distanza', circa: true, cifra: 'due minuti', cifraDa: T_TEL.lampo,
    righe: [
      { testo: 'Volare, o colpire a distanza: circa 100\u00a0kW.', da: 310 / VT },
      { testo: 'e lo stesso modulo è vuoto.', da: 342 / VT },
    ],
  },
]
const TT = TEL ? T_TEL : T
const VV = TEL ? VT : V
const DD = TEL ? DATI_TEL : DATI
const w = (x: number) => x / VV                     // x vh di scorrimento, in frazione della scena

const FRASI = [
  'Quel salto lo colma il nucleo.',
  'Oggi Fanteria 01 cammina. La sede tiene il modulo e aspetta.',
  'Il giorno in cui il nuovo King inserirà il nucleo, il posto è già suo.',
]

// Posizione della sede nella foto `petto` (1024×1024), in frazioni del lato, misurata sulla foto:
// cornice esterna da x 396 a 626 (vertice-vertice), centro verticale a y 399.
const SEDE_Y = 0.39           // centro verticale della sede (il centro orizzontale è a metà)
const SEDE_L = 0.225          // larghezza della cornice esterna, vertice-vertice
const LATO = 1024             // lato della foto in pixel

// Esagono a punte laterali (come nella foto), raggio 1 = cornice esterna. Proporzioni prese dalla foto:
// smusso interno a 0,91, anello dei contatti a 0,75, pozzo a 0,63.
const R3 = Math.sqrt(3) / 2
const POZZO = 0.63

// I contatti di rame, come nella foto: 7 sopra, 7 sotto, 7 su ciascun lato obliquo basso, 3 vicino agli spigoli alti.
// Lati: k=0 destra-basso, 1 sotto, 2 sinistra-basso, 3 sinistra-alto, 4 sopra, 5 destra-alto (y verso il basso).
const CONTATTI = (() => {
  const out: { x: number; y: number; a: number }[] = []
  const campo: [number, number, number][] = [[7, 0.14, 0.86], [7, 0.15, 0.85], [7, 0.14, 0.86], [3, 0.6, 0.86], [7, 0.15, 0.85], [3, 0.14, 0.4]]
  for (let k = 0; k < 6; k++) {
    const a0 = (Math.PI / 3) * k, a1 = (Math.PI / 3) * (k + 1)
    const [n, da, a] = campo[k]
    const ang = (Math.PI / 180) * (60 * k + 30)          // direzione radiale verso il centro del lato
    for (let j = 0; j < n; j++) {
      const f = da + ((a - da) * j) / (n - 1)
      out.push({ x: (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * 0.75, y: (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * 0.75, a: ang })
    }
  }
  return out
})()

/* ---------- La sede, disegnata in una tela della sua misura ---------- */

const esagono = (g: CanvasRenderingContext2D, r: number) => {
  g.beginPath()
  for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
  g.closePath()
}
const mescola = (a: number[], b: number[], p: number) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * p)).join(',')})`

type StatoSede = { luce: number; brilla: number; pulsa: number; resta: number }
/* luce: il modulo è dentro (orlo e contatti accesi); brilla: seme dello scintillio dei contatti (-1 fermo);
   pulsa: 0..1 l'impulso finale dell'orlo; resta: 0..1 l'orlo che rimane acceso dopo l'impulso. */
function disegnaSede(cv: HTMLCanvasElement, s: StatoSede) {
  const g = cv.getContext('2d'); if (!g) return
  const P = cv.width, u = P / 2.16
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, P, P)
  g.setTransform(u, 0, 0, u, P / 2, P / 2)
  g.lineJoin = 'round'
  esagono(g, 1); g.fillStyle = '#131417'; g.fill(); g.lineWidth = 0.006; g.strokeStyle = '#2c2e33'; g.stroke()
  esagono(g, 0.91); g.fillStyle = '#0c0d0f'; g.fill(); g.lineWidth = 0.005; g.strokeStyle = '#26282d'; g.stroke()
  esagono(g, 0.84); g.lineWidth = 0.004; g.strokeStyle = '#1b1c20'; g.stroke()
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, POZZO)
  gr.addColorStop(0, '#050505'); gr.addColorStop(1, '#0e0e10')
  esagono(g, POZZO); g.fillStyle = gr; g.fill(); g.lineWidth = 0.012; g.strokeStyle = '#000'; g.stroke()
  const col = mescola([185, 118, 62], [240, 160, 80], s.luce)
  g.fillStyle = col
  CONTATTI.forEach((c, i) => {
    g.globalAlpha = s.brilla >= 0
      ? 0.38 + 0.57 * (0.5 + 0.5 * Math.sin(s.brilla * 0.9 + i * 2.3))
      : 0.55 + 0.45 * s.luce
    g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillRect(-0.036, -0.013, 0.072, 0.026); g.restore()
  })
  // orlo ambra: si accende col modulo; alla fine un impulso (alone largo e tenue) e resta acceso
  const aOrlo = Math.min(1, s.luce * 0.6 + s.resta * 0.3 + s.pulsa * 0.4)
  if (s.pulsa > 0.01) {
    esagono(g, 1); g.globalAlpha = s.pulsa * 0.35; g.lineWidth = 0.06; g.strokeStyle = '#F28C28'; g.stroke()
  }
  if (aOrlo > 0.01) {
    esagono(g, 1); g.globalAlpha = aOrlo; g.lineWidth = 0.012 + 0.014 * s.pulsa; g.strokeStyle = '#F28C28'; g.stroke()
  }
  g.globalAlpha = 1
}

/* ---------- Zoom in tela 2D con resa ASCII ---------- */

// Rampa dei caratteri dal più leggero al più pieno, e tinte dal rame scuro all'ambra chiara.
const RAMPA = '.,:;-=+*#%@'
const TINTE = ['#5c3315', '#97571f', '#d98430', '#ffc27a']
// Tabelle per luminanza 0..255: carattere (con un po' di gamma, così le placche scure restano leggibili) e tinta.
const GLIFO = Uint8Array.from({ length: 256 }, (_, l) => Math.min(RAMPA.length - 1, Math.floor(Math.pow(l / 255, 0.6) * RAMPA.length)))
const TINTA = Uint8Array.from({ length: 256 }, (_, l) => (l < 40 ? 0 : l < 95 ? 1 : l < 170 ? 2 : 3))

/* kf: pixel della fonte per pixel dei dati. Sul telefono i dati sono a metà risoluzione (N = 512) ma la fonte disegnata
   resta la foto intera (1024): il ritaglio della foto va letto in pixel della fonte, non dei dati. */
type Dati = { im: HTMLImageElement; fonte: CanvasImageSource; kf: number; N: number; lum: Uint8Array; rame: Uint8Array; bordo: Uint8Array; M: number }

/* Una volta sola: luminanza, contatti di rame e mappa dei bordi della foto (per scegliere dove nascono i primi caratteri). */
// sul telefono metà risoluzione: un quarto del lavoro, e i caratteri sono comunque più grandi dei pixel
const latoDati = (im: HTMLImageElement) => (innerWidth <= 820 ? LATO >> 1 : im.naturalWidth || LATO)

// Tra una fetta e l'altra si lascia passare un fotogramma: nei momenti di quiete quando c'è requestIdleCallback.
const dopo = (fn: () => void) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 120 })
  else setTimeout(fn, 0)
}
const FETTA = 5                                             // ms di lavoro al massimo per fetta

/* Ripiego (senza lavoratore): come prima, ma a fette: strisce di righe disegnate e lette una per volta, poi la copia ridotta e i bordi,
   ognuna entro FETTA ms; il risultato arriva a fine(). Ritorna una funzione che interrompe il lavoro. */
function preparaDati(im: HTMLImageElement, fonte: CanvasImageSource, fine: (d: Dati) => void) {
  const N = latoDati(im)
  const FW = fonte instanceof HTMLImageElement ? fonte.naturalWidth || LATO : (fonte as ImageBitmap).width || LATO
  const kf = FW / N
  const IW = im.naturalWidth || LATO, ki = IW / N
  const vuoto: Dati = { im, fonte, kf, N, lum: new Uint8Array(0), rame: new Uint8Array(0), bordo: new Uint8Array(0), M: 0 }
  const S = 32                                              // righe per striscia
  const c = document.createElement('canvas'); c.width = N; c.height = S
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) { fine(vuoto); return () => {} }
  const lum = new Uint8Array(N * N), rame = new Uint8Array(N * N)
  const M = N >> 1, m = new Float32Array(M * M), bordo = new Uint8Array(M * M)
  let fase = 0, y = 0, via = false
  const fetta = () => {
    if (via) return
    const t0 = performance.now()
    try {
      while (performance.now() - t0 < FETTA) {
        if (fase === 0) {                                   // 1. luminanza e rame, una striscia per volta
          const h = Math.min(S, N - y)
          g.clearRect(0, 0, N, S)
          g.drawImage(im, 0, y * ki, IW, h * ki, 0, 0, N, h)   // si legge dall'immagine: niente copie dalla scheda grafica
          const d = g.getImageData(0, 0, N, h).data
          for (let i = y * N, j = 0, e = (y + h) * N; i < e; i++, j += 4) {
            const r = d[j], v = d[j + 1], b = d[j + 2], a = d[j + 3]
            if (a < 40 || (r > 232 && v > 232 && b > 232)) continue  // trasparente o fondo chiaro: niente carattere
            lum[i] = Math.max(1, Math.round((0.2126 * r + 0.7152 * v + 0.0722 * b) * a / 255))
            if (r > 110 && r - b > 55 && r >= v) rame[i] = 1        // i contatti di rame
          }
          y += h
          if (y >= N) { fase = 1; y = 0; c.width = c.height = 0 }    // libera subito la tela di appoggio
        } else if (fase === 1) {                            // 2. copia a metà risoluzione (bordi più morbidi e più leggeri)
          for (let x = 0; x < M; x++) {
            const i = 2 * y * N + 2 * x
            m[y * M + x] = (lum[i] + lum[i + 1] + lum[i + N] + lum[i + N + 1]) / 4
          }
          if (++y >= M) { fase = 2; y = 1 }
        } else {                                            // 3. bordi (Sobel)
          if (y < M - 1) for (let x = 1; x < M - 1; x++) {
            const i = y * M + x
            const gx = m[i - M + 1] + 2 * m[i + 1] + m[i + M + 1] - m[i - M - 1] - 2 * m[i - 1] - m[i + M - 1]
            const gy = m[i + M - 1] + 2 * m[i + M] + m[i + M + 1] - m[i - M - 1] - 2 * m[i - M] - m[i - M + 1]
            bordo[i] = Math.min(255, Math.hypot(gx, gy) * 1.2)
          }
          if (++y >= M - 1) { via = true; fine({ im, fonte, kf, N, lum, rame, bordo, M }); return }
        }
      }
    } catch { via = true; fine(vuoto); return }
    dopo(fetta)
  }
  dopo(fetta)
  return () => { via = true }
}

/* Il calcolo intero, senza riferimenti esterni: gira nel lavoratore qui sotto (il suo testo viene copiato lì). */
function calcolaDati(d: Uint8ClampedArray, N: number) {
  const lum = new Uint8Array(N * N), rame = new Uint8Array(N * N)
  for (let i = 0, j = 0; i < N * N; i++, j += 4) {
    const r = d[j], v = d[j + 1], b = d[j + 2], a = d[j + 3]
    if (a < 40 || (r > 232 && v > 232 && b > 232)) continue
    lum[i] = Math.max(1, Math.round((0.2126 * r + 0.7152 * v + 0.0722 * b) * a / 255))
    if (r > 110 && r - b > 55 && r >= v) rame[i] = 1
  }
  const M = N >> 1, m = new Float32Array(M * M), bordo = new Uint8Array(M * M)
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const i = 2 * y * N + 2 * x
    m[y * M + x] = (lum[i] + lum[i + 1] + lum[i + N] + lum[i + N + 1]) / 4
  }
  for (let y = 1; y < M - 1; y++) for (let x = 1; x < M - 1; x++) {
    const i = y * M + x
    const gx = m[i - M + 1] + 2 * m[i + 1] + m[i + M + 1] - m[i - M - 1] - 2 * m[i - 1] - m[i + M - 1]
    const gy = m[i + M - 1] + 2 * m[i + M] + m[i + M + 1] - m[i - M - 1] - 2 * m[i - M] - m[i - M + 1]
    bordo[i] = Math.min(255, Math.hypot(gx, gy) * 1.2)
  }
  return { lum, rame, bordo, M }
}
const LAVORO = `const calcola = ${calcolaDati.toString()};
onmessage = async e => {
  try {
    const { url, N, intera } = e.data
    const b = await (await fetch(url)).blob()
    const tutta = intera ? await createImageBitmap(b) : null
    const bmp = await createImageBitmap(tutta || b, { resizeWidth: N, resizeHeight: N, resizeQuality: 'high' })
    const c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(bmp, 0, 0); bmp.close()
    const r = calcola(g.getImageData(0, 0, N, N).data, N)
    r.tutta = tutta
    postMessage(r, tutta ? [r.lum.buffer, r.rame.buffer, r.bordo.buffer, tutta] : [r.lum.buffer, r.rame.buffer, r.bordo.buffer])
  } catch (x) { postMessage(null) }
}`
type Calcolo = { lum: Uint8Array; rame: Uint8Array; bordo: Uint8Array; M: number; tutta: ImageBitmap | null }

/* Scaricamento, decodifica, lettura dei pixel e calcolo in un lavoratore, fuori dal filo principale.
   Sul filo principale createImageBitmap(immagine) e la lettura dei pixel costavano un fotogramma da ~100 ms sul telefono.
   intera: il lavoratore rimanda anche la foto intera già decodificata (sul telefono è la fonte dello zoom).
   cb(null) se il lavoratore non c'è o non riesce: chi chiama ripiega sulla via vecchia. Ritorna una funzione che interrompe. */
function lavoratore(url: string, N: number, intera: boolean, cb: (r: Calcolo | null) => void) {
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') { cb(null); return () => {} }
  let w: Worker, u = '', via = false
  try { u = URL.createObjectURL(new Blob([LAVORO], { type: 'text/javascript' })); w = new Worker(u) } catch { cb(null); return () => {} }
  const chiudi = () => { w.terminate(); URL.revokeObjectURL(u) }
  w.onmessage = e => {
    chiudi()
    if (via) return
    const r = e.data as Calcolo | null
    cb(r && r.lum.length === N * N && (!intera || r.tutta) ? r : null)
  }
  w.onerror = () => { chiudi(); if (!via) cb(null) }
  w.postMessage({ url, N, intera })
  return () => { via = true; chiudi() }
}

type Tela = {
  dati: Dati | null; chiesto: boolean; pronta: boolean
  W: number; H: number; dpr: number; cw: number; ch: number; cols: number; rows: number
  atlante: HTMLCanvasElement | null; caso: Float32Array
  // telefono: i caratteri si scrivono a righe (una fillText per riga, tinta e trasparenza), non cella per cella
  font: string; righe: string[][] | null
}

/* Dimensiona la tela (densità massima 1.5) e prepara l'atlante dei caratteri: ogni carattere in ogni tinta,
   disegnato una volta alla risoluzione dello schermo, così copiarlo costa poco e resta nitido. */
function preparaTela(cv: HTMLCanvasElement, z: Tela) {
  const { W, H } = z
  if (!W || !H) return
  const dpr = Math.min(devicePixelRatio || 1, W < 820 ? 1.25 : 1.5)   // telefono: tela a tutto schermo, densità al massimo 1,25
  const pw = Math.round(W * dpr), ph = Math.round(H * dpr)
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph }
  const fs = W < 820 ? 13 : lim(W / 140, 12, 16)      // telefono: griglia più rada (un terzo di celle in meno)
  let cw = Math.max(4, Math.round(fs * 0.62 * dpr)), ch = Math.max(6, Math.round(fs * 1.2 * dpr))
  z.font = `500 ${Math.round(fs * dpr)}px "JetBrains Mono", ui-monospace, monospace`
  z.righe = null
  if (W < 820) {
    // telefono: la griglia segue il passo vero del carattere, così una riga di testo cade esattamente sulle celle
    const g = cv.getContext('2d')
    if (g) { g.font = z.font; const p = g.measureText('0').width; if (p > 3) cw = p }
    ch = Math.max(6, Math.round(fs * 1.2 * dpr))
  }
  if (!z.atlante || cw !== z.cw || ch !== z.ch || dpr !== z.dpr) {
    const a = z.atlante ?? document.createElement('canvas')
    a.width = cw * RAMPA.length; a.height = ch * TINTE.length
    const g = a.getContext('2d')
    if (g) {
      g.clearRect(0, 0, a.width, a.height)
      g.font = `500 ${Math.round(fs * dpr)}px "JetBrains Mono", ui-monospace, monospace`
      g.textAlign = 'center'; g.textBaseline = 'middle'
      TINTE.forEach((col, r) => {
        g.fillStyle = col
        for (let k = 0; k < RAMPA.length; k++) g.fillText(RAMPA[k], k * cw + cw / 2, r * ch + ch / 2)
      })
    }
    z.atlante = a
  }
  z.dpr = dpr; z.cw = cw; z.ch = ch
  z.cols = Math.ceil(pw / cw); z.rows = Math.ceil(ph / ch)
  if (W < 820) z.righe = Array.from({ length: TINTE.length * 5 }, () => new Array<string>(z.cols).fill(' '))
  if (z.caso.length !== z.cols * z.rows) {
    let s = 11
    z.caso = Float32Array.from({ length: z.cols * z.rows }, () => (s = (s * 16807) % 2147483647) / 2147483647)
  }
  z.pronta = true
}

/* Rilascia la memoria della tela quando lo zoom è finito (il resto della scena è vettoriale). */
function liberaTela(cv: HTMLCanvasElement, z: Tela) {
  if (!z.pronta) return
  cv.width = 1; cv.height = 1
  z.pronta = false
}

/* Un fotogramma dello zoom.
   s: pixel CSS per pixel della foto; (X0, Y0): dove cade sullo schermo il centro della sede;
   mix: quanta resa in caratteri (0..1); foto: opacità della foto sotto i caratteri. */
function disegnaZoom(cv: HTMLCanvasElement, z: Tela, s: number, X0: number, Y0: number, mix: number, foto: number) {
  const g = cv.getContext('2d'); if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.clearRect(0, 0, cv.width, cv.height)
  const d = z.dati; if (!d) return
  const { dpr, W, H } = z, N = d.N, s1 = s * LATO / N
  const fx = N / 2, fy = SEDE_Y * N

  // 1. La foto: solo il ritaglio visibile, con lo smussamento migliore.
  if (foto > 0.003) {
    const sx0 = Math.max(0, fx - X0 / s1), sx1 = Math.min(N, fx + (W - X0) / s1)
    const sy0 = Math.max(0, fy - Y0 / s1), sy1 = Math.min(N, fy + (H - Y0) / s1)
    if (sx1 > sx0 && sy1 > sy0) {
      g.globalAlpha = foto
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'
      const kf = d.kf                                   // il ritaglio in pixel della fonte (sul telefono la fonte è il doppio dei dati)
      g.drawImage(d.fonte, sx0 * kf, sy0 * kf, (sx1 - sx0) * kf, (sy1 - sy0) * kf,
        (X0 + (sx0 - fx) * s1) * dpr, (Y0 + (sy0 - fy) * s1) * dpr, (sx1 - sx0) * s1 * dpr, (sy1 - sy0) * s1 * dpr)
    }
  }

  // 2. I caratteri: griglia fissa sullo schermo, ogni cella legge la foto sotto di sé.
  //    Ogni cella ha una soglia: bassa sui bordi e sui contatti (compaiono per primi), alta sulle zone piatte.
  if (mix > 0.004 && z.atlante && d.lum.length) {
    const { cw, ch, cols, rows, atlante, caso } = z
    const inv = 1 / (s1 * dpr), M = d.M, spinta = mix * 1.6
    if (z.righe) { scriviRighe(g, z, d, s1, X0, Y0, spinta); return }
    let ga = -1
    for (let r = 0; r < rows; r++) {
      const py = fy + ((r + 0.5) * ch - Y0 * dpr) * inv
      if (py < 0 || py >= N) continue
      const iy = py | 0, riga = iy * N, rigaB = (iy >> 1) * M
      for (let c = 0; c < cols; c++) {
        const px = fx + ((c + 0.5) * cw - X0 * dpr) * inv
        if (px < 0 || px >= N) continue
        const ix = px | 0, l = d.lum[riga + ix]
        if (l < 16) continue
        const ra = d.rame[riga + ix]
        const soglia = 0.92 - (d.bordo[rigaB + (ix >> 1)] / 255) * 0.7 - ra * 0.45 + caso[r * cols + c] * 0.28
        const a = (spinta - soglia) / 0.2
        if (a <= 0) continue
        const al = a >= 1 ? 1 : Math.round(a * 8) / 8
        if (al !== ga) { g.globalAlpha = al; ga = al }
        g.drawImage(atlante, GLIFO[l] * cw, (ra ? 3 : TINTA[l]) * ch, cw, ch, c * cw, r * ch, cw, ch)
      }
    }
    g.globalAlpha = 1
  }
}

/* Telefono: gli stessi caratteri dello zoom, ma una fillText per riga e per gruppo (tinta × trasparenza in quarti)
   invece di una copia dall'atlante per cella: qualche decina di chiamate per fotogramma invece di migliaia. */
const USATI = new Uint8Array(TINTE.length * 5)
function scriviRighe(g: CanvasRenderingContext2D, z: Tela, d: Dati, s1: number, X0: number, Y0: number, spinta: number) {
  const { dpr, cw, ch, cols, rows, caso } = z, B = z.righe!
  const N = d.N, M = d.M, inv = 1 / (s1 * dpr), fx = N / 2, fy = SEDE_Y * N
  g.font = z.font; g.textAlign = 'left'; g.textBaseline = 'middle'
  for (let r = 0; r < rows; r++) {
    const py = fy + ((r + 0.5) * ch - Y0 * dpr) * inv
    if (py < 0 || py >= N) continue
    const iy = py | 0, riga = iy * N, rigaB = (iy >> 1) * M
    let alcuni = false
    for (let c = 0; c < cols; c++) {
      const px = fx + ((c + 0.5) * cw - X0 * dpr) * inv
      if (px < 0 || px >= N) continue
      const ix = px | 0, l = d.lum[riga + ix]
      if (l < 16) continue
      const ra = d.rame[riga + ix]
      const soglia = 0.92 - (d.bordo[rigaB + (ix >> 1)] / 255) * 0.7 - ra * 0.45 + caso[r * cols + c] * 0.28
      const a = (spinta - soglia) / 0.2
      if (a <= 0) continue
      const lv = a >= 1 ? 4 : Math.round(a * 4)
      if (!lv) continue
      const k = (ra ? 3 : TINTA[l]) * 5 + lv
      B[k][c] = RAMPA[GLIFO[l]]; USATI[k] = 1; alcuni = true
    }
    if (!alcuni) continue
    const y = (r + 0.5) * ch
    for (let k = 0; k < USATI.length; k++) {
      if (!USATI[k]) continue
      USATI[k] = 0
      g.globalAlpha = (k % 5) / 4; g.fillStyle = TINTE[(k / 5) | 0]
      g.fillText(B[k].join(''), 0, y)
      B[k].fill(' ')
    }
  }
  g.globalAlpha = 1
}

/* Trama ASCII discreta: anelli esagonali di caratteri attorno alla sede (Hw: larghezza dell'esagono, cy: suo centro).
   Disegnata una volta (e a ogni ridimensionamento), a densità 1, una fillText per riga e per intensità. */
function disegnaTrama(cv: HTMLCanvasElement, Hw: number, cy: number) {
  const W = cv.clientWidth, H = cv.clientHeight
  if (!W || !H) return
  cv.width = W; cv.height = H
  const g = cv.getContext('2d'); if (!g) return
  g.clearRect(0, 0, W, H)
  const fs = W < 820 ? 11 : 13
  g.font = `${fs}px "JetBrains Mono", ui-monospace, monospace`
  g.textAlign = 'left'; g.textBaseline = 'middle'
  const cw = g.measureText('0').width || fs * 0.6, ch = fs * 1.25
  const cols = Math.floor(W / cw), R = Hw / 2, cx = W / 2
  const segni = '01·:+=#/\\<>'
  const LIV = 4
  const righe = Array.from({ length: LIV }, () => new Array<string>(cols).fill(' '))
  let s = 7
  const caso = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let y = ch / 2; y < H; y += ch) {
    let usati = 0
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cw
      const dx = Math.abs(x - cx), dy = Math.abs(y - cy)
      const r = Math.max(dy / R3, dx + dy / Math.sqrt(3)) / R      // "raggio" esagonale
      if (r < 1.06) continue
      const anello = (r - 1.06) / 0.2
      const vicino = 1 - Math.min(1, Math.abs(anello - Math.round(anello)) * 3.2)
      const p = vicino * Math.max(0, 1 - (r - 1) / 1.6)
      if (caso() > p * 0.9) continue
      const lv = Math.min(LIV - 1, Math.floor(p * LIV))
      righe[lv][c] = segni[Math.floor(caso() * segni.length)]
      usati |= 1 << lv
    }
    for (let lv = 0; lv < LIV; lv++) {
      if (!(usati & (1 << lv))) continue
      g.fillStyle = `rgba(242,140,40,${(0.08 + ((lv + 0.5) / LIV) * 0.22).toFixed(3)})`
      g.fillText(righe[lv].join(''), 0, y)
      righe[lv].fill(' ')
    }
  }
}

/* ---------- La carica: l'esagono come indicatore, fatto di caratteri (tela 2D) ----------
   Una griglia fissa di celle copre il riquadro dell'esagono; si disegnano solo le celle interne al pozzo.
   Ogni fotogramma riempie due tamponi (carattere e tono per cella), poi una fillText per riga e per tono. */

// Toni: 0 puntini del vuoto, 1 rame scuro, 2 rame, 3 ambra, 4 ambra chiara, 5 incandescente
const TONI = ['#2e1d12', '#6e3d17', '#b3681f', '#F28C28', '#ffc27a', '#fff3e0']
const PIENO = '#%@*+=&'
// Dove colpiscono gli impulsi (unità dell'esagono: vertici a raggio 1, y verso il basso)
const IMPATTI: [number, number][] = [[-0.52, 0.1], [0.2, -0.5], [0.4, 0.28]]

type Carica = {
  dpr: number; fs: number; cw: number; ch: number; cols: number; rows: number; ox: number; oy: number
  idx: Int32Array; X: Float32Array; Y: Float32Array; n: Float32Array; tb: Float32Array; riga: Int16Array; col: Int16Array
  dentro: Uint8Array; ud: number; Ymin: number; Ymax: number; chU: number; rigaMax: number; xFondo: number
  gc: string[]; gt: Int8Array; linee: string[][]
}
type StatoCarica = { f: number; fDopo: number; seme: number; colpi: number[]; sl: number; via: number }

function preparaCarica(cv: HTMLCanvasElement, Hw2: number): Carica | null {
  const w = Hw2, h = Hw2 * R3
  if (w < 20) return null
  const dpr = Math.min(devicePixelRatio || 1, 1.5)
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  cv.width = pw; cv.height = ph
  const g = cv.getContext('2d'); if (!g) return null
  const fs = lim(Hw2 / 56, 10, 14) * dpr
  g.font = `500 ${fs.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`
  const cw = g.measureText('0').width || fs * 0.6
  const ch = Math.round(fs * 1.18)
  const cols = Math.floor(pw / cw), rows = Math.floor(ph / ch)
  const ox = (pw - cols * cw) / 2, oy = (ph - rows * ch) / 2
  const ud = (w / 2) * dpr                                         // pixel di tela per unità dell'esagono
  const N = cols * rows
  const dentro = new Uint8Array(N)
  const lista: number[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (ox + (c + 0.5) * cw) / ud - 1, y = (oy + (r + 0.5) * ch) / ud - R3
    const hn = Math.max(Math.abs(y) / R3, Math.abs(x) + Math.abs(y) / Math.sqrt(3))
    if (hn <= POZZO - 0.03) { dentro[r * cols + c] = 1; lista.push(r * cols + c) }
  }
  const M = lista.length
  const idx = Int32Array.from(lista)
  const X = new Float32Array(M), Y = new Float32Array(M), n = new Float32Array(M), tb = new Float32Array(M)
  const riga = new Int16Array(M), col = new Int16Array(M)
  let s = 5, Ymin = 9, Ymax = -9, rigaMax = 0
  for (let j = 0; j < M; j++) {
    const r = Math.floor(idx[j] / cols), c = idx[j] % cols
    riga[j] = r; col[j] = c
    X[j] = (ox + (c + 0.5) * cw) / ud - 1; Y[j] = (oy + (r + 0.5) * ch) / ud - R3
    n[j] = (s = (s * 16807) % 2147483647) / 2147483647
    if (Y[j] < Ymin) Ymin = Y[j]
    if (Y[j] > Ymax) { Ymax = Y[j]; rigaMax = r }
  }
  let xFondo = 0
  for (let j = 0; j < M; j++) {
    tb[j] = 0.03 + 0.55 * ((Y[j] - Ymin) / Math.max(Ymax - Ymin, 1e-3)) + 0.1 * n[j]   // quando brucia: dall'alto in basso
    if (riga[j] === rigaMax) xFondo = Math.max(xFondo, Math.abs(X[j]))
  }
  return {
    dpr, fs, cw, ch, cols, rows, ox, oy, ud, idx, X, Y, n, tb, riga, col, dentro, Ymin, Ymax, chU: ch / ud, rigaMax, xFondo,
    gc: new Array<string>(N).fill(' '), gt: new Int8Array(N),
    linee: TONI.map(() => new Array<string>(cols).fill(' ')),
  }
}

/* Un fotogramma della carica. tau: avanzamento del lampo (0 niente, 0..1 brucia, 1 bruciato). */
function disegnaCarica(cv: HTMLCanvasElement, k: Carica, s: StatoCarica, tau: number) {
  const g = cv.getContext('2d'); if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, cv.width, cv.height)
  const { idx, X, Y, n, tb, riga, col, cols, rows, gc, gt, dentro } = k
  gt.fill(-1)
  const M = idx.length
  const brucia = tau > 0 && tau < 1
  const f = brucia ? 1 : tau >= 1 ? s.fDopo : s.f
  const span = k.Ymax - k.Ymin + k.chU
  const linea = k.Ymax + k.chU / 2 - f * span                      // sotto questa linea è pieno

  // 1. Base: pieno sotto la linea (superficie ondulata, separatori delle celle), puntini nel vuoto
  for (let j = 0; j < M; j++) {
    const i = idx[j], c = col[j], y = Y[j]
    let pieno = y > linea
    if (brucia && tau >= tb[j]) pieno = false
    if (!pieno) { if (((riga[j] + c) & 1) === 0) { gc[i] = '.'; gt[i] = 0 } continue }
    const fondo = y - linea
    if (!brucia && fondo < k.chU) { gc[i] = (c + s.seme) % 3 === 0 ? '~' : '='; gt[i] = 4; continue }
    if (c % 8 === 0) { gc[i] = '|'; gt[i] = 1; continue }
    const h = (n[j] * 977.3 + s.seme * (0.31 + n[j] * 0.4)) % 1
    const q = 1 - (fondo / span) * 0.9 + (((n[j] * 53.7) % 1) - 0.5) * 0.5
    gt[i] = q > 0.8 ? 4 : q > 0.45 ? 3 : q > 0.2 ? 2 : 1
    gc[i] = PIENO[Math.floor(h * PIENO.length)]
  }

  // 2. Il lampo: ogni cella s'incendia al suo turno, poi cade e si spegne
  if (brucia) {
    for (let j = 0; j < M; j++) {
      const a = tau - tb[j]
      if (a < 0) continue
      const i = idx[j]
      if (a < 0.06) { gc[i] = n[j] < 0.5 ? '*' : '^'; gt[i] = 5; continue }
      if (a >= 0.32) continue
      const q = (a - 0.06) / 0.26
      const r2 = riga[j] + Math.round(q * q * 9)
      if (r2 >= rows) continue
      const t2 = r2 * cols + col[j]
      if (!dentro[t2] || gt[t2] > 0) continue
      gc[t2] = q < 0.3 ? '\'' : q < 0.6 ? ',' : '.'
      gt[t2] = q < 0.3 ? 4 : q < 0.6 ? 3 : q < 0.85 ? 2 : 1
    }
  }

  // 3. I colpi: un'onda di caratteri che parte dal bordo e si spegne attraversando il pozzo
  for (let h = 0; h < s.colpi.length; h++) {
    const a = s.colpi[h]
    if (a <= 0 || a >= 1) continue
    const [px, py] = IMPATTI[h]
    const R = 0.06 + a * 0.85, w = 0.035 + 0.035 * (1 - a), tono = a < 0.3 ? 5 : a < 0.65 ? 4 : 3
    for (let j = 0; j < M; j++) {
      const dx = X[j] - px, dy = Y[j] - py, d = Math.sqrt(dx * dx + dy * dy)
      const i = idx[j]
      if (d < 0.07 && a < 0.4) { gc[i] = '@'; gt[i] = 5 }
      else if (Math.abs(d - R) < w) { gc[i] = a < 0.5 ? 'o' : '·'; gt[i] = tono }
    }
  }

  // 4. Il filo di carica: un colpo aggiunge una riga sottile sopra la superficie, poi esce di lato (torna ai palmi)
  if (s.sl > 0) {
    const rS = Math.min(Math.ceil(((linea + R3) * k.ud - k.oy) / k.ch - 0.5) - 1, k.rigaMax)
    const base = rS * cols
    let c0 = -1, c1 = -1
    if (rS >= 0) for (let c = 0; c < cols; c++) if (dentro[base + c]) { if (c0 < 0) c0 = c; c1 = c }
    if (c0 >= 0) {
      const mid = (c0 + c1) / 2, half = (c1 - c0) / 2, passo = Math.round(s.via * cols * 0.5)
      for (let c = c0; c <= c1; c++) {
        const dx = c - mid
        if (Math.abs(dx) > s.sl * half + 0.01) continue
        if (s.via > 0) {
          if (((c * 7919) % 97) / 97 < s.via * 0.85) continue
          const c2 = c + (dx < 0 ? -passo : passo)
          if (c2 < c0 || c2 > c1) continue
          gc[base + c2] = dx < 0 ? '<' : '>'; gt[base + c2] = s.via < 0.4 ? 5 : s.via < 0.75 ? 4 : 3
        } else { gc[base + c] = '='; gt[base + c] = 5 }
      }
    }
  }

  // 5. Una fillText per riga e per tono
  g.font = `500 ${k.fs.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`
  g.textAlign = 'left'; g.textBaseline = 'middle'
  const L = k.linee
  for (let r = 0; r < rows; r++) {
    let usati = 0
    const base = r * cols
    for (let c = 0; c < cols; c++) {
      const t = gt[base + c]
      if (t < 0) continue
      L[t][c] = gc[base + c]; usati |= 1 << t
    }
    if (!usati) continue
    const y = k.oy + (r + 0.5) * k.ch
    for (let t = 0; t < TONI.length; t++) {
      if (!(usati & (1 << t))) continue
      g.fillStyle = TONI[t]
      g.fillText(L[t].join(''), k.ox, y)
    }
    for (let c = 0; c < cols; c++) { const t = gt[base + c]; if (t >= 0) L[t][c] = ' ' }
  }
}

/* La cifra si decifra: compare da sinistra in caratteri ASCII, che si risolvono nel valore vero. */
const SEGNI = '#%*+=-:/'
function decifra(fin: string, p: number) {
  if (p <= 0) return ''
  if (p >= 1) return fin
  const n = fin.length, vis = Math.ceil(n * Math.min(1, p * 1.7)), ok = Math.floor(n * lim((p - 0.3) / 0.7))
  const sale = Math.floor(p * 24)
  let s = ''
  for (let i = 0; i < vis; i++) {
    const c = fin[i]
    s += i < ok || c === ' ' ? c : SEGNI[(i * 5 + sale * 3) % SEGNI.length]
  }
  return s
}

function Fermo() {
  // Meno movimento: tutto leggibile, in elenco, senza animazioni.
  return (
    <section className="s-nucleo fermo" id="nucleo">
      <div className="fermo-busto">
        <img src={img('petto')} width={1024} height={1024} loading="lazy" decoding="async"
          alt="Il busto dell’armatura: al centro del petto la sede esagonale del nucleo, pronta, con i contatti di rame sul bordo." />
      </div>
      <div className="fermo-testo">
        <span className="eyebrow">Il nucleo</span>
        <h2 className="h2">Oggi, batterie.<br />Domani, il nucleo.</h2>
        <dl className="fermo-scheda">
          {DATI.map((d, i) => (
            <div key={i}>
              {i === 0 && <span className="fermo-cart">Oggi · batterie</span>}
              {i === 3 && <span className="fermo-cart nucleo">Con il nucleo</span>}
              <dt>{d.occhio}</dt>
              <dd className="fermo-val">{d.circa ? 'circa ' : ''}{d.cifra}</dd>
              {d.righe.map((r, j) => <dd key={j} className={r.nota ? 'fermo-nota' : 'fermo-desc'}>{r.testo}</dd>)}
            </div>
          ))}
          <div>
            <dt>Il salto che manca</dt>
            <dd className="fermo-val fermo-x">× 200</dd>
            <dd className="fermo-nota">da 0,5&nbsp;kW a circa 100&nbsp;kW</dd>
          </div>
        </dl>
        {FRASI.map((f, i) => <p key={i} className={i === FRASI.length - 1 ? 'lead ultima' : 'lead'}>{f}</p>)}
      </div>
    </section>
  )
}

type Mis = { S: number; Hw: number; W: number; H: number; cy: number; Hw2: number; cy2: number; col: boolean }
type RifDato = { box: HTMLDivElement | null; cifra: HTMLSpanElement | null; circa: HTMLSpanElement | null; righe: (HTMLElement | null)[]; filo: HTMLElement | null; txt: string }

function Scena() {
  const sez = useRef<HTMLElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const zoom = useRef<HTMLCanvasElement>(null)
  const sede = useRef<HTMLCanvasElement>(null)
  const oggi = useRef<HTMLSpanElement>(null)
  const nucleo = useRef<HTMLSpanElement>(null)
  const carica = useRef<HTMLCanvasElement>(null)
  const etichetta = useRef<HTMLSpanElement>(null)
  const tit1 = useRef<HTMLSpanElement>(null)
  const tit2 = useRef<HTMLSpanElement>(null)
  const x200 = useRef<HTMLDivElement>(null)
  const trama = useRef<HTMLCanvasElement>(null)
  const frasi = useRef<(HTMLParagraphElement | null)[]>([])
  const apri = useRef<HTMLParagraphElement>(null)
  // Tocco (telefono): attivo mentre il modulo è in scena; fuori = modulo estratto; usato = l'invito non serve più.
  const tw = useRef({ attivo: false, fuori: false, usato: false, invita: false })
  const dati = useRef<RifDato[]>(DD.map(() => ({ box: null, cifra: null, circa: null, righe: [], filo: null, txt: '\u0000' })))
  const mis = useRef<Mis>({ S: 800, Hw: 900, W: 1200, H: 800, cy: 400, Hw2: 500, cy2: 400, col: false })
  const st = useRef({ t: 0, x: false })
  const tela = useRef<Tela>({
    dati: null, chiesto: false, pronta: false, W: 0, H: 0, dpr: 1, cw: 0, ch: 0, cols: 0, rows: 0,
    atlante: null, caso: new Float32Array(0), font: '', righe: null,
  })
  // La carica: griglia, stato voluto dallo scorrimento, firma dell'ultimo disegno, il lampo (breve animazione a tempo).
  const car = useRef<{ k: Carica | null; s: StatoCarica; vis: boolean; firma: string }>({
    k: null, s: { f: 0, fDopo: 0, seme: 0, colpi: [0, 0, 0], sl: 0, via: 0 }, vis: false, firma: '',
  })
  const lampo = useRef({ tau: 0, meta: 0, id: 0, prima: 0 })
  // La sede: tela preparata quando serve, ridisegnata solo quando cambia la sua firma.
  const sd = useRef({ pronta: false, firma: '' })
  // Lo scintillio di «× 200» (ShinyText ha un suo ciclo): acceso solo mentre il numero è in scena.
  const [xVivo, setXVivo] = useState(false)

  // Ridisegna la carica solo se è visibile e se qualcosa è cambiato.
  const disegnaOra = () => {
    const c = car.current, cv = carica.current
    if (!cv || !c.vis) return
    if (!c.k) { c.k = preparaCarica(cv, mis.current.Hw2); c.firma = ''; if (!c.k) return }   // la tela nasce solo quando serve
    const s = c.s, tau = lampo.current.tau
    const firma = `${s.f.toFixed(4)}|${s.fDopo.toFixed(4)}|${tau.toFixed(4)}|${s.seme}|${s.colpi.map(a => a.toFixed(3)).join(',')}|${s.sl.toFixed(3)}|${s.via.toFixed(3)}`
    if (firma === c.firma) return
    c.firma = firma
    disegnaCarica(cv, c.k, s, tau)
  }

  // Il lampo del volo: 1,3 s per bruciare, 0,6 s per tornare pieno se si risale. Il ciclo si ferma da solo.
  const passo = (ora: number) => {
    const L = lampo.current
    const dt = Math.min(0.05, (ora - L.prima) / 1000); L.prima = ora
    L.tau = L.meta > L.tau ? Math.min(L.meta, L.tau + dt / 1.3) : Math.max(L.meta, L.tau - dt / 0.6)
    disegnaOra()
    L.id = L.tau !== L.meta ? requestAnimationFrame(passo) : 0
  }
  const avviaLampo = (meta: number, t: number) => {
    const L = lampo.current
    if (L.meta === meta) return
    L.meta = meta
    if (Math.abs(t - TT.lampo) > 0.06) {                 // arrivati da lontano (salto, ricarica della pagina): niente animazione
      if (L.id) cancelAnimationFrame(L.id)
      L.id = 0; L.tau = meta; return
    }
    if (!L.id) { L.prima = performance.now(); L.id = requestAnimationFrame(passo) }
  }
  const ferma = useRef<() => void>(() => {})            // interrompe la preparazione a fette della foto
  useEffect(() => () => { if (lampo.current.id) cancelAnimationFrame(lampo.current.id); ferma.current() }, [])

  // La foto del petto: decodifica e copia fuori dal filo principale, poi la preparazione in un lavoratore, una volta sola.
  // La copia già decodificata resta in memoria: la tela la disegna senza doverla decodificare al primo fotogramma.
  const chiediFoto = () => {
    const z = tela.current
    if (z.chiesto) return
    z.chiesto = true
    const im = new Image()
    im.decoding = 'async'
    const url = new URL(img('petto'), location.href).href
    const fine = (d: Dati) => { z.dati = d; aggiorna(st.current.t) }
    const daLavoro = (fonte: CanvasImageSource, FW: number, N: number, r: Calcolo) =>
      fine({ im, fonte, kf: FW / N, N, lum: r.lum, rame: r.rame, bordo: r.bordo, M: r.M })
    // via vecchia (senza lavoratore): decodifica, copia, preparazione a fette sul filo principale
    const vecchia = () => {
      if (!im.src) im.src = url
      im.decode()
        .then(() => (innerWidth <= 820 && typeof createImageBitmap === 'function' ? createImageBitmap(im).catch(() => null) : null))
        .then(bmp => { ferma.current = preparaDati(im, bmp ?? im, fine) })
        .catch(() => {})                          // niente foto: la scena prosegue con la sede vettoriale
    }
    if (innerWidth <= 820) {
      // telefono: tutto nel lavoratore, che rimanda dati e foto intera già decodificata
      const N = LATO >> 1
      ferma.current = lavoratore(url, N, true, r => (r && r.tutta ? daLavoro(r.tutta, r.tutta.width, N, r) : vecchia()))
    } else {
      // computer: la foto la disegna l'immagine, come prima; i dati li calcola il lavoratore
      im.src = url
      im.decode().then(() => {
        const N = latoDati(im)
        ferma.current = lavoratore(url, N, false, r => (r ? daLavoro(im, im.naturalWidth || LATO, N, r) : (ferma.current = preparaDati(im, im, fine))))
      }).catch(() => {})
    }
  }
  // Tre schermi prima che la scena arrivi: così il busto è pronto (e già in penombra) quando sale dal basso.
  useEffect(() => {
    const el = sez.current; if (!el || typeof IntersectionObserver !== 'function') return
    const io = new IntersectionObserver(([v]) => { if (v.isIntersecting) { chiediFoto(); io.disconnect() } }, { rootMargin: '0px 0px 300% 0px' })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Un aggiornamento della scena per un dato t. Usa solo riferimenti: la stessa funzione serve a useAvanza e al ridimensionamento.
  const aggiorna = (t: number) => {
    const { S, Hw, W, H, cy, Hw2, cy2, col } = mis.current
    const s = st.current
    s.t = t

    // Tempo 1: emersione e zoom dentro la sede, disegnati nella tela (invariato)
    // telefono: il busto è già in penombra quando la scena sale dal basso (niente schermo nero all'arrivo), poi si accende
    const e = TEL ? 0.5 + 0.5 * dolce(tratto(t, TT.emerge[0], TT.emerge[1])) : dolce(tratto(t, TT.emerge[0], TT.emerge[1]))
    const c = dolce(tratto(t, TT.centra[0], TT.centra[1]))
    const zr = tratto(t, TT.zoom[0], TT.zoom[1])
    const zE = zr * zr * (2 - zr)                     // parte piano, non rallenta alla fine: il tratto più sgranato passa in fretta
    const kFine = Hw / (SEDE_L * S)
    const k = Math.pow(kFine, zE)                     // zoom esponenziale: velocità percepita costante
    const cambio = dolce(tratto(t, TT.cambio[0], TT.cambio[1]))
    const cv = zoom.current, z = tela.current
    // La foto si carica quando la sezione è vicina, non all'apertura del sito (di solito l'ha già chiesta l'osservatore qui sotto).
    if (cv && !z.chiesto && sez.current && sez.current.getBoundingClientRect().top < innerHeight * 2) chiediFoto()
    if (cv) {
      const via = dolce(tratto(t, TT.sciogli[0], TT.sciogli[1]))
      const opa = e * 0.92 * (1 - via)
      cv.style.opacity = opa.toFixed(3)
      // telefono: la tela resta (è invisibile): liberarla e rifarla tornando indietro costava uno scatto
      if (opa <= 0.002 || t > TT.sciogli[1]) { if (!TEL) liberaTela(cv, z) }
      else {
        if (!z.pronta) preparaTela(cv, z)
        if (z.pronta) {
          const s1 = (S * k) / LATO                     // pixel CSS per pixel della foto
          // la sede quando la foto è centrata; sul telefono la foto parte già con la sede al suo posto (lo zoom non scivola)
          const Yi = W < 820 ? cy : H / 2 - (0.5 - SEDE_Y) * S
          const Y0 = Yi + (cy - Yi) * c
          // Qualità: quanti pixel dello schermo copre un pixel della foto. Oltre ~2,2 la grana si vede: entrano i caratteri.
          const grana = s1 * Math.min(devicePixelRatio || 1, 3)
          const qual = dolce(tratto(Math.log2(grana), 1.15, 2.7))
          const forza = dolce(tratto(zr, 0.62, 0.9))   // in ogni caso, al massimo zoom è tutto caratteri
          const mix = Math.max(qual, forza)
          const foto = (1 - dolce(tratto(mix, 0.3, 0.92))) * (1 - 0.3 * mix)
          disegnaZoom(cv, z, s1, W / 2, Y0, mix, foto)
        }
      }
    }

    // La sede disegnata: cresce con lo zoom, poi si stringe al suo posto (centro; su telefono in alto) e si accende col modulo.
    const m = dolce(tratto(t, TT.stringe[0], TT.stringe[1]))
    // Telefono: la didascalia sul busto, e il tocco (si spegne da solo fuori dalla sua fase, col modulo di nuovo dentro)
    const q = tw.current, pal = palco.current
    if (TEL && pal) {
      if (apri.current) apri.current.style.opacity = (dolce(tratto(t, APRI[0], APRI[1])) * (1 - dolce(tratto(t, APRI_VIA[0], APRI_VIA[1])))).toFixed(3)
      q.attivo = t > TT.entra[1] && t < TT.x200[0] - w(2)
      if (!q.attivo && q.fuori) { q.fuori = false; pal.classList.remove('fuori') }
      const invita = q.attivo && !q.usato
      if (invita !== q.invita) { q.invita = invita; pal.classList.toggle('invita', invita) }
    }
    const luce = dolce(tratto(t, TT.entra[0], TT.entra[1])) * (q.fuori ? 0 : 1)
    const sv = sede.current
    if (sv) {
      // la tela della sede è grande quanto la sede intera (Hw) e si riduce soltanto: mai scalata oltre la sua misura
      const sc = (k / kFine) * (1 + (Hw2 / Hw - 1) * m)
      sv.style.opacity = cambio.toFixed(3)
      sv.style.transform = `translate(-50%, -50%) translate(0, ${((cy2 - cy) * m).toFixed(1)}px) scale(${sc.toFixed(4)})`
      if (cambio > 0 || TEL) {   // telefono: la tela nasce subito (a pagina ferma, vedi sotto), ancora invisibile: niente scatto a metà zoom
        const d = sd.current
        if (!d.pronta) {
          const lato = Math.min(2048, Math.round(Hw * 1.08 * Math.min(devicePixelRatio || 1, 1.5)))
          sv.width = lato; sv.height = lato
          d.pronta = true; d.firma = ''
        }
        // I contatti scintillano (guidati dallo scorrimento) solo mentre la sede è protagonista col titolo.
        const brilla = t < TT.titVia[1] ? Math.floor((t * VV) / 2) : -1
        const pa = tratto(t, TT.acceso[0], TT.acceso[1])
        const ss: StatoSede = { luce: Math.round(luce * 40) / 40, brilla, pulsa: Math.round(Math.sin(Math.PI * pa) * 30) / 30, resta: Math.round(pa * 30) / 30 }
        const firma = `${ss.luce}|${ss.brilla}|${ss.pulsa}|${ss.resta}`
        if (firma !== d.firma) { d.firma = firma; disegnaSede(sv, ss) }
      }
    }
    if (etichetta.current) etichetta.current.style.opacity = col ? (1 - m).toFixed(3) : '1'

    // Titolo in due tempi, dentro la sede grande
    const tv = dolce(tratto(t, TT.titVia[0], TT.titVia[1]))
    const a1 = dolce(tratto(t, TT.tit1, TT.tit1 + w(10))), a2 = dolce(tratto(t, TT.tit2, TT.tit2 + w(10)))
    if (tit1.current) {
      tit1.current.style.opacity = (a1 * (1 - tv)).toFixed(3)
      tit1.current.style.transform = `translateY(${((1 - a1) * 0.35 - tv * 0.25).toFixed(3)}em)`
    }
    if (tit2.current) {
      tit2.current.style.opacity = (a2 * (1 - tv)).toFixed(3)
      tit2.current.style.transform = `translateY(${((1 - a2) * 0.35 + tv * 0.25).toFixed(3)}em)`
      tit2.current.style.clipPath = `inset(0 ${((1 - a2) * 100).toFixed(1)}% 0 0)`
    }

    // Trama attorno alla sede stretta: dà profondità al fondo mentre scorrono i dati
    const fr0 = dolce(tratto(t, TT.frasi[0] - w(10), TT.frasi[0]))
    if (trama.current) trama.current.style.opacity = (dolce(tratto(t, TT.trama[0], TT.trama[1])) * ((col ? 0.3 : 0.55) + 0.4 * fr0)).toFixed(3)

    // Tempo 2: la carica
    const cc = car.current
    const opC = dolce(tratto(t, TT.tela[0], TT.tela[1])) * (1 - 0.55 * dolce(tratto(t, TT.abbassa[0], TT.abbassa[1]))) * (1 - 0.33 * fr0)
    if (carica.current) carica.current.style.opacity = opC.toFixed(3)
    cc.vis = opC > 0.003
    const sc2 = cc.s
    sc2.f = dolce(tratto(t, TT.entra[0], TT.entra[1])) - 0.08 * tratto(t, TT.cammina[0], TT.cammina[1]) + 0.08 * dolce(tratto(t, TT.ricarica[0], TT.ricarica[1]))
    sc2.fDopo = dolce(tratto(t, TT.riempie[0], TT.riempie[1]))
    sc2.seme = Math.floor((t * VV) / 1.5)
    let sl = 0
    for (let h = 0; h < 3; h++) {
      sc2.colpi[h] = tratto(t, TT.colpi[h], TT.colpi[h] + w(12))
      sl += dolce(tratto(t, TT.colpi[h] + w(2), TT.colpi[h] + w(9))) / 3
    }
    sc2.sl = sl
    sc2.via = dolce(tratto(t, TT.ritorno[0], TT.ritorno[1]))
    avviaLampo(t >= TT.lampo ? 1 : 0, t)
    disegnaOra()

    // I dati, uno per volta, ognuno al suo posto
    DD.forEach((d, i) => {
      const r = dati.current[i]
      const ai = dolce(tratto(t, d.dentro[0], d.dentro[1])), bo = dolce(tratto(t, d.fuori[0], d.fuori[1]))
      const op = ai * (1 - bo)
      if (r.box) {
        r.box.style.opacity = op.toFixed(3)
        r.box.style.visibility = op > 0 ? 'visible' : 'hidden'
        const dy = (1 - ai) * 16 - bo * 16
        r.box.style.transform = col ? `translateY(${dy.toFixed(1)}px)` : `translateY(calc(-50% + ${dy.toFixed(1)}px))`
      }
      if (op <= 0) { if (r.filo) r.filo.style.transform = 'scaleX(0)'; return }
      const p = tratto(t, d.cifraDa, d.cifraDa + w(12))
      const txt = decifra(d.cifra, p)
      if (txt !== r.txt && r.cifra) { r.txt = txt; r.cifra.textContent = txt }
      if (r.circa) r.circa.style.opacity = dolce(tratto(p, 0, 0.4)).toFixed(3)
      d.righe.forEach((rg, j) => {
        const el = r.righe[j]; if (!el) return
        const q = dolce(tratto(t, rg.da, rg.da + w(8)))
        el.style.opacity = q.toFixed(3)
        el.style.transform = `translateY(${((1 - q) * 8).toFixed(1)}px)`
      })
      if (r.filo) r.filo.style.transform = `scaleX(${(dolce(tratto(t, d.dentro[0] + w(4), d.dentro[1] + w(8))) * (1 - bo)).toFixed(3)})`
    })

    // I cartellini: OGGI · BATTERIE, poi CON IL NUCLEO (che resta fino a «× 200» compreso)
    const ogA = dolce(tratto(t, TT.oggi[0], TT.oggi[1])) * (1 - dolce(tratto(t, TT.oggiVia[0], TT.oggiVia[1])))
    const nuA = dolce(tratto(t, TT.nucleo[0], TT.nucleo[1])) * (1 - dolce(tratto(t, TT.x200Via[0], TT.x200Via[1])))
    if (oggi.current) { oggi.current.style.opacity = ogA.toFixed(3); oggi.current.style.visibility = ogA > 0 ? 'visible' : 'hidden' }
    if (nucleo.current) { nucleo.current.style.opacity = nuA.toFixed(3); nucleo.current.style.visibility = nuA > 0 ? 'visible' : 'hidden' }

    // «× 200» dentro la sede
    const xi = dolce(tratto(t, TT.x200[0], TT.x200[1])), xo = dolce(tratto(t, TT.x200Via[0], TT.x200Via[1]))
    if (x200.current) {
      x200.current.style.opacity = (xi * (1 - xo)).toFixed(3)
      x200.current.style.transform = `translate(-50%, -50%) scale(${(0.92 + 0.08 * xi - 0.04 * xo).toFixed(4)})`
      x200.current.style.visibility = xi * (1 - xo) > 0 ? 'visible' : 'hidden'
    }
    const xOn = xi > 0 && xo < 1
    if (xOn !== s.x) { s.x = xOn; setXVivo(xOn) }   // cambia stato solo quando cambia la fase

    // Tempo 3: una frase per volta (dentro la sede; su telefono sotto)
    const F = TT.frasi
    frasi.current.forEach((el, i) => {
      if (!el) return
      const a = F[i], b = F[i + 1] ?? 2
      const dentro = dolce(tratto(t, a, a + w(8))), fuori = dolce(tratto(t, b - w(8), b))
      el.style.opacity = (dentro * (1 - fuori)).toFixed(3)
      el.style.transform = `translateY(${((1 - dentro) * 14 - fuori * 14).toFixed(1)}px)`
    })

  }

  // Misure. Zoom: lato della foto (S), esagono grande (Hw) e suo centro (cy), come prima.
  // Dati: esagono stretto (Hw2) e suo centro (cy2); ali ai lati per i dati, oppure (telefono, schermi stretti) una colonna sotto.
  useEffect(() => {
    const p = palco.current; if (!p) return
    let ultima = ''
    const misura = () => {
      const W = p.clientWidth, H = p.clientHeight
      if (!W || !H) return
      // la scena è alta 100svh: quando la barra di Safari rientra arriva un resize ma la misura non cambia, e non si rifà nulla
      if (`${W}x${H}` === ultima) return
      ultima = `${W}x${H}`
      const tel = W < 820
      const S = tel ? Math.min(W * 1.6, H * 0.85) : Math.min(W * 0.92, H * 0.92)
      const Hw = tel ? Math.min(W * 0.98, (H * 0.5) / R3) : Math.min(W * 0.92, (H * 0.9) / R3)
      // telefono: la sede sta al centro della parte visibile sotto la barra, e lì resta per tutto lo zoom
      const cy = tel ? (H + 51) / 2 : H / 2
      const pad = lim(W * 0.05, 20, 72), gap = Math.max(32, W * 0.03)
      let Hw2 = Math.min((0.66 * (H - 51)) / R3, 0.44 * W, Hw)
      let cy2 = 51 + (H - 51) / 2
      const ala = (W - Hw2) / 2 - pad - gap
      const col = tel || ala < 250
      let giu = 0, giuT = 0
      if (col) {
        Hw2 = Math.min(W * 0.84, (H * 0.4) / R3, Hw)
        cy2 = 51 + 58 + (Hw2 * R3) / 2                       // sopra l'esagono c'è il cartellino
        giu = cy2 + (Hw2 * R3) / 2 + (TEL ? 46 : 22)         // telefono: sotto l'esagono c'è la riga del tocco
        // telefono: su schermi alti l'insieme (cartellino, esagono, dato) scende verso il centro, niente vuoto in fondo
        if (TEL) { giuT = Math.max(0, (H - giu - 230) * 0.42); cy2 += giuT; giu += giuT }
      }
      mis.current = { S, Hw, W, H, cy, Hw2, cy2, col }
      p.classList.toggle('colonna', col)
      p.style.setProperty('--S', `${S}px`)
      p.style.setProperty('--Hw', `${Hw}px`)
      p.style.setProperty('--cy', `${cy}px`)
      p.style.setProperty('--Hw2', `${Hw2}px`)
      p.style.setProperty('--cy2', `${cy2}px`)
      p.style.setProperty('--ala', `${Math.max(ala, 0)}px`)
      p.style.setProperty('--giu', `${giu}px`)
      p.style.setProperty('--cart', `${col ? 51 + 14 + giuT : cy2 - (Hw2 * R3) / 2 - 54}px`)
      // I fili: dal bordo interno di ogni dato al bordo dell'esagono, alla sua altezza
      DD.forEach((d, i) => {
        const f = dati.current[i].filo; if (!f) return
        const y = d.y * H, dy = Math.abs(y - cy2), R = Hw2 / 2
        if (col || dy > R * R3) { f.style.width = '0px'; return }
        const mezza = R - dy / Math.sqrt(3)
        const bordo = d.lato === 'sx' ? pad + ala + 14 : W - pad - ala - 14
        const es = d.lato === 'sx' ? W / 2 - mezza - 6 : W / 2 + mezza + 6
        f.style.top = `${y}px`
        f.style.left = `${Math.min(bordo, es)}px`
        f.style.width = `${Math.max(0, Math.abs(es - bordo))}px`
      })
      if (trama.current) disegnaTrama(trama.current, Hw2, cy2)
      sd.current.pronta = false; car.current.k = null                                   // si rifà al prossimo disegno visibile
      const z = tela.current
      z.W = W; z.H = H; z.pronta = false; z.atlante = null    // atlante e griglia si rifanno al prossimo disegno
      aggiorna(st.current.t)
    }
    misura()
    // telefono: la tela della sede si prepara in un momento di quiete, molto prima che serva
    if (TEL) dopo(() => aggiorna(st.current.t))
    addEventListener('resize', misura)
    document.fonts?.ready.then(() => { ultima = ''; misura() })   // i caratteri sono arrivati: trama e atlante si rifanno
    return () => removeEventListener('resize', misura)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useAvanza(sez, 'scena', aggiorna)

  // Tocco sulla sede: il modulo esce (la sede resta vuota, i contatti si spengono), un altro tocco e rientra.
  const tocca = (e: React.MouseEvent<HTMLDivElement>) => {
    const q = tw.current, p = palco.current
    if (!q.attivo || !p) return
    const r = p.getBoundingClientRect(), { W, cy2, Hw2 } = mis.current
    const x = e.clientX - r.left, y = e.clientY - r.top
    if (Math.abs(x - W / 2) > Hw2 * 0.62 || Math.abs(y - cy2) > Hw2 * 0.55) return
    q.fuori = !q.fuori; q.usato = true
    p.classList.toggle('fuori', q.fuori)
    aggiorna(st.current.t)
  }

  return (
    <section ref={sez} className={`s-nucleo${tocco ? ' leggero' : ''}`} id="nucleo" aria-labelledby="nucleo-titolo">
      <div ref={palco} className={TEL ? 'palco tel' : 'palco'} onClick={TEL ? tocca : undefined}>
        <canvas ref={trama} className="trama" aria-hidden="true" />
        <canvas ref={zoom} className="zoom" role="img"
          aria-label="Il busto dell’armatura: al centro del petto la sede esagonale del nucleo, pronta, con i contatti di rame sul bordo." />
        <div className="velo" aria-hidden="true" />
        <canvas ref={sede} className="sede" aria-hidden="true" />
        <canvas ref={carica} className="carica" role="img"
          aria-label="La sede esagonale come indicatore di carica: si riempie col modulo, scende piano camminando, si svuota in un lampo volando." />

        <span ref={etichetta} className="eyebrow etichetta">Il nucleo</span>

        {TEL && <p ref={apri} className="apri">Al centro del petto,<br />una sede esagonale.</p>}
        {TEL && (
          <p className="tocca" aria-hidden="true">
            <span className="tocca-invito">Tocca la sede</span>
            <span className="tocca-fuori">Modulo fuori · sede vuota</span>
          </p>
        )}

        <h2 id="nucleo-titolo" className="titolo">
          <span ref={tit1}>Oggi, batterie.</span>
          <span ref={tit2}>Domani, il nucleo.</span>
        </h2>

        {DD.map((d, i) => (
          <i key={`f${i}`} ref={el => { dati.current[i].filo = el }} className={`filo ${d.lato}`} aria-hidden="true" />
        ))}
        {DD.map((d, i) => (
          <div key={i} ref={el => { dati.current[i].box = el }} className={`dato ${d.lato}`} style={{ ['--y' as string]: d.y }}>
            <span className="eyebrow dato-occhio">{d.occhio}</span>
            <p className="dato-num">
              <span className="nascosto">{d.circa ? 'circa ' : ''}{d.cifra}</span>
              {d.circa && <span ref={el => { dati.current[i].circa = el }} className="dato-circa" aria-hidden="true">circa</span>}
              <span ref={el => { dati.current[i].cifra = el }} className="dato-cifra" aria-hidden="true" />
            </p>
            {d.righe.map((r, j) => (
              <p key={j} ref={el => { dati.current[i].righe[j] = el }} className={r.nota ? 'dato-riga nota' : 'dato-riga'}>{r.testo}</p>
            ))}
          </div>
        ))}

        <p className="cartellini">
          <span ref={oggi} className="cart">Oggi · batterie</span>
          <span ref={nucleo} className="cart nucleo">Con il nucleo</span>
        </p>

        <div ref={x200} className="x200">
          <span className="x200-nome">Il salto che manca</span>
          <span className="x200-cifra" aria-hidden="true">
            <ShinyText text="× 200" color="#F28C28" shineColor="#FFE6C4" speed={2.6} delay={1.8} shineWidth={30}
              glow={tocco ? 0 : 0.3} disabled={!xVivo} />
          </span>
          <span className="nascosto">200 volte tanto</span>
          <span className="x200-nota">da 0,5&nbsp;kW a circa 100&nbsp;kW</span>
        </div>

        <div className="frasi">
          {FRASI.map((f, i) => (
            <p key={i} ref={el => { frasi.current[i] = el }} className={i === FRASI.length - 1 ? 'frase ultima' : 'frase'}>{f}</p>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Nucleo() {
  return fermo ? <Fermo /> : <Scena />
}

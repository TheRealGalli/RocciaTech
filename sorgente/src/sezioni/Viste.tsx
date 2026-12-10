import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAvanza, img, tratto, dolce, lim, fermo, tocco } from '../roccia'
import './viste.css'

/* «Da ogni lato»: scena ferma lunga. La figura resta al centro e lo scorrimento la porta da una vista all'altra:
   profilo → schiena (la figura si disfa in caratteri trascinati di lato e dalla stessa scia si ricompone di schiena)
   → aperta (scansione laser) → smontata (un'onda parte dal petto, scopre le placche separate e le etichetta).
   Sotto la figura c'è un piano di misura disegnato: griglia tenue, scala, piatto girevole con tacche che ruota con la vista.
   Tutto è funzione dell'avanzamento t: si scorre all'indietro e tutto torna com'era.
   Si disegna solo dentro la chiamata di useAvanza (che arriva solo se t cambia e la sezione è vicina): nessun ciclo continuo. */

type Vista = { nome: string; titolo: string; alt: string; testo: string[] }
const VISTE: Vista[] = [
  { nome: 'profilo', titolo: 'Profilo', alt: 'Fanteria 01 di profilo', testo: ['Motori a spalla, anca, ginocchio e caviglia.', 'Un’asta li unisce e scende fino alla suola.'] },
  { nome: 'retro', titolo: 'Schiena', alt: 'Fanteria 01 vista da dietro: spina a segmenti e due batterie', testo: ['Una spina a segmenti regge tutto.', 'Ai lati, due batterie che si sfilano con una mano.'] },
  { nome: 'sezione', titolo: 'Aperta', alt: 'Fanteria 01 con metà delle placche rimosse', testo: ['Sotto le placche: tuta, telaio, motori, cavi.', 'Nient’altro.'] },
  { nome: 'esploso', titolo: 'Smontata', alt: 'Fanteria 01 con tutte le placche separate attorno alla tuta', testo: ['Ogni placca si toglie senza toccare le altre.', 'Si ripara un pezzo, non l’armatura.'] },
]
// Punto della scena (t) in cui ogni vista è ferma e piena: lì portano i punti dell'indicatore.
const SOSTA = [0.1, 0.375, 0.625, 0.9]
// I tre passaggi. Il secondo (laser) è quello di prima, invariato.
const P1 = [0.16, 0.34] as const   // profilo → schiena: scia di caratteri
const P2 = [0.45, 0.55] as const   // schiena → aperta: laser
const P3 = [0.68, 0.86] as const   // aperta → smontata: onda dal petto
// Soglie di cambio fase: a metà di ogni passaggio.
const faseDi = (t: number) => (t < 0.25 ? 0 : t < 0.5 ? 1 : t < 0.75 ? 2 : 3)
const due = (n: number) => String(n).padStart(2, '0')

// Centro dell'onda: la sede esagonale del petto, in frazioni della foto (uguale in «sezione» ed «esploso»).
const PETTO = { x: 0.5, y: 0.285 }
// Etichette delle placche nella foto «esploso»: punto sulla placca (frazioni della foto) e lato del filo.
const PLACCHE = [
  { x: 0.60, y: 0.10, d: 1, n: 'elmo' },
  { x: 0.30, y: 0.24, d: -1, n: 'motore · spalla' },
  { x: 0.24, y: 0.355, d: -1, n: 'colpo · gomito' },
  { x: 0.845, y: 0.53, d: 1, n: 'emettitore · palmo' },
  { x: 0.655, y: 0.69, d: 1, n: 'motore · ginocchio' },
]

/* Telefono (deciso al caricamento, come in App.tsx): niente indice laterale, legenda scritta sotto la vista smontata,
   e la prima vista non è «già lì»: si compone in caratteri mentre la scena sale dal fondo dello schermo. */
const TEL = matchMedia('(max-width: 820px)').matches

const Intestazione = () => (
  <header className="vi-testa">
    <span className="eyebrow">Da ogni lato</span>
    <h2 className="h2" id="viste-titolo">Niente da nascondere.</h2>
    <p className="lead stretto vi-lead">Il nuovo King la mostra intera, poi la apre. Ogni pezzo ha un posto e un motivo.</p>
  </header>
)

/* Il nome e il testo della vista: ogni fase entra in un modo suo. */
function Didascalia({ f }: { f: number }) {
  const v = VISTE[f]
  if (f === 0) return ( // lettera per lettera
    <div className="vi-dida vi-d0">
      <h3 className="vi-nome">{[...v.titolo].map((c, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{c}</span>)}</h3>
      <p className="vi-testo">{v.testo.join(' ')}</p>
    </div>
  )
  if (f === 1) return ( // da una maschera che si apre dal centro
    <div className="vi-dida vi-d1">
      <h3 className="vi-nome"><span>{v.titolo}</span></h3>
      <p className="vi-testo">{v.testo.join(' ')}</p>
    </div>
  )
  if (f === 2) return ( // il nome grande scorre dietro la figura (vedi .vi-fondo): qui resta sottile
    <div className="vi-dida vi-d2">
      <h3 className="vi-nome">{v.titolo}</h3>
      <p className="vi-testo">{v.testo.join(' ')}</p>
    </div>
  )
  return ( // righe di terminale
    <div className="vi-dida vi-d3">
      <h3 className="vi-nome vi-riga" style={{ '--i': 0 } as CSSProperties}><span>&gt; {v.titolo.toLowerCase()}</span></h3>
      {v.testo.map((r, i) => <p key={i} className="vi-testo vi-riga" style={{ '--i': i + 1 } as CSSProperties}><span>&gt; {r}</span></p>)}
      <p className="vi-riga vi-cursore" style={{ '--i': 3 } as CSSProperties} aria-hidden="true"><span>&gt; </span><i /></p>
      {/* telefono: sulla figura stanno solo i numeri, i nomi delle placche si leggono qui */}
      {TEL && (
        <ul className="vi-legenda">
          {PLACCHE.map((p, i) => <li key={p.n} style={{ '--i': i } as CSSProperties}><b>{due(i + 1)}</b>{p.n}</li>)}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------
   Motore di disegno: due tele 2D.
   - «piano» (dietro le foto): griglia di misura in caratteri, scala verticale, piatto girevole con tacche, lettura dell'angolo.
   - «scia» (davanti alle foto): i caratteri delle transizioni 1→2 e 3→4 e le etichette delle placche.
   Le foto restano foto: si scoprono e si coprono solo con clip-path, mai deformate.
   ------------------------------------------------------------------------------------------------ */
const RAMPA = ' .·:-=+*%#@'                 // 0 = cella vuota
const SEGNI = RAMPA + '-=~+'                 // in coda: tre segni di striscia e la croce della griglia
const STRISCIA = RAMPA.length                // indice del primo segno di striscia
const INK = '#F5F1EC', AMBRA = '#F28C28', BIANCO = '#FFF4E6'
const MONO = '"JetBrains Mono",ui-monospace,monospace'
const hash = (i: number) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s) }

type Campione = { g: Uint8Array; v: Float32Array }   // per cella: segno (0 = vuoto) e luce 0..1

function creaScena(fig: HTMLElement, piano: HTMLCanvasElement, scia: HTMLCanvasElement, corta: boolean) {
  const cp = piano.getContext('2d')!, cs = scia.getContext('2d')!
  const foto: Record<string, HTMLImageElement> = {}
  const camp: Record<string, Campione> = {}
  const atlante = document.createElement('canvas'), ca = atlante.getContext('2d')!
  // geometria (px CSS): tela, foto dentro la tela, griglia di celle sulla foto
  let W = 0, H = 0, ox = 0, oy = 0, Wf = 0, Hf = 0, col = 0, rig = 0, cw = 0, ch = 0, r0 = 0, r1 = 0
  let dprS = 1, dprP = 1, aw = 0, ah = 0, pronto = false, ultimo = -1, sciaVuota = true, chiavePiano = ''
  let caso = new Float32Array(0)
  let ingresso = 1                                   // telefono: 0 = la scena sta entrando dal basso, 1 = profilo tutto composto
  const clip: Record<string, string> = {}

  const metti = (nome: string, v: string) => {         // scrive il clip-path solo se cambia
    if (clip[nome] === v) return
    clip[nome] = v
    const el = fig.querySelector<HTMLElement>(`.vi-${nome}`); if (el) el.style.clipPath = v
  }

  // --- atlante: ogni segno disegnato una volta per colore; poi si copia con drawImage (molto più rapido di fillText)
  const faiAtlante = () => {
    aw = Math.ceil(cw * dprS); ah = Math.ceil(ch * dprS)
    atlante.width = aw * SEGNI.length; atlante.height = ah * 3
    ca.font = `500 ${(ch * 0.92 * dprS).toFixed(2)}px ${MONO}`; ca.textAlign = 'center'; ca.textBaseline = 'middle'
    ;[INK, AMBRA, BIANCO].forEach((c, k) => {
      ca.fillStyle = c
      for (let i = 1; i < SEGNI.length; i++) ca.fillText(SEGNI[i], (i + 0.5) * aw, (k + 0.5) * ah)
    })
  }
  const segno = (c: CanvasRenderingContext2D, d: number, gi: number, colore: number, x: number, y: number, a: number) => {
    if (a <= 0.01) return
    c.globalAlpha = a > 1 ? 1 : a
    c.drawImage(atlante, gi * aw, colore * ah, aw, ah, Math.round(x * d), Math.round(y * d), aw, ah)
  }

  // --- campionamento: la foto ridotta a una cella per pixel; segno per luminosità × alpha
  const campiona = (nome: string) => {
    const im = foto[nome]; if (!im || !im.naturalWidth || !col) return
    const p = document.createElement('canvas'); p.width = col; p.height = rig
    const px = p.getContext('2d', { willReadFrequently: true })!; px.imageSmoothingQuality = 'high'
    let d: Uint8ClampedArray
    try { px.drawImage(im, 0, 0, col, rig); d = px.getImageData(0, 0, col, rig).data } catch { return }
    const n = col * rig, g = new Uint8Array(n), v = new Float32Array(n); let max = 0.001
    for (let i = 0; i < n; i++) {
      const a = d[i * 4 + 3] / 255
      v[i] = a < 0.22 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 * a
      if (v[i] > max) max = v[i]
    }
    for (let i = 0; i < n; i++) {
      if (v[i] < 0) { v[i] = 0; continue }
      const l = v[i] = Math.pow(v[i] / max, 0.7)
      g[i] = 1 + Math.round(l * (RAMPA.length - 2))         // mai lo spazio: la sagoma si deve leggere
    }
    camp[nome] = { g, v }
  }

  const misura = () => {
    const w = scia.clientWidth, h = scia.clientHeight
    Wf = fig.clientWidth; Hf = fig.clientHeight
    if (!w || !h || !Wf || !Hf) { pronto = false; return }
    W = w; H = h; ox = (W - Wf) / 2; oy = (H - Hf) / 2
    dprS = Math.min(devicePixelRatio || 1, 1.5); dprP = Math.min(devicePixelRatio || 1, 1.25)
    scia.width = Math.round(W * dprS); scia.height = Math.round(H * dprS)
    piano.width = Math.round(W * dprP); piano.height = Math.round(H * dprP)
    // celle: al massimo ~9.000 sulla foto (4.500 sul telefono), mai più fini di 6,5 px
    const tetto = corta ? 4500 : 9000
    const passo = Math.max(6.5, Math.sqrt(Wf * Hf / (tetto * 1.6)))
    col = Math.max(8, Math.round(Wf / passo)); rig = Math.max(8, Math.round(Hf / (passo * 1.6)))
    cw = Wf / col; ch = Hf / rig
    caso = new Float32Array(col * rig); for (let i = 0; i < caso.length; i++) caso[i] = hash(i)
    faiAtlante()
    for (const k in camp) delete camp[k]
    for (const v of VISTE) campiona(v.nome)
    // righe occupate da profilo o schiena: lì corre il fronte del primo passaggio
    r0 = rig; r1 = 0
    for (const nome of ['profilo', 'retro']) {
      const c = camp[nome]; if (!c) continue
      for (let i = 0; i < c.g.length; i++) if (c.g[i]) { const r = (i / col) | 0; if (r < r0) r0 = r; if (r > r1) r1 = r }
    }
    if (r1 <= r0) { r0 = 0; r1 = rig - 1 }
    pronto = true; sciaVuota = false; chiavePiano = ''
    if (ultimo >= 0) disegna(ultimo)
  }

  // ------------------------------------------------------------------------------------------
  // Piano di misura (dietro): reagisce all'angolo di vista θ e ai fronti delle transizioni.
  const disegnaPiano = (t: number, theta: number, fy: number, fx: number) => {
    const chiave = `${W}|${theta.toFixed(1)}|${fy.toFixed(3)}|${fx.toFixed(3)}`
    if (chiave === chiavePiano) return
    chiavePiano = chiave
    const c = cp, d = dprP
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, piano.width, piano.height)
    c.setTransform(d, 0, 0, d, 0, 0)
    const cx = ox + Wf / 2, piede = oy + Hf * 0.965
    // 1) griglia di croci, molto tenue, che sfila di lato quando la vista ruota; svanisce verso i bordi della tela
    const gx = cw * 5, gy = ch * 3, sposta = ((-(theta / 90) * gx * 2) % gx + gx) % gx
    const mx = W / 2, my = H / 2
    c.font = `400 ${Math.round(ch * 0.8)}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK
    for (let y = gy / 2; y < H; y += gy) for (let x = sposta; x < W; x += gx) {
      const q = Math.hypot((x - mx) / mx, (y - my) / my); if (q >= 1) continue
      c.globalAlpha = 0.075 * (1 - q * q)
      c.fillText('+', x, y)
    }
    // 2) registro: quattro squadrette agli angoli della foto
    c.strokeStyle = INK; c.lineWidth = 1; c.globalAlpha = 0.22; c.beginPath()
    const L = 14, a0 = ox + 0.5, b0 = oy + 0.5, a1 = ox + Wf - 0.5, b1 = oy + Hf - 0.5
    c.moveTo(a0, b0 + L); c.lineTo(a0, b0); c.lineTo(a0 + L, b0)
    c.moveTo(a1 - L, b0); c.lineTo(a1, b0); c.lineTo(a1, b0 + L)
    c.moveTo(a0, b1 - L); c.lineTo(a0, b1); c.lineTo(a0 + L, b1)
    c.moveTo(a1 - L, b1); c.lineTo(a1, b1); c.lineTo(a1, b1 - L)
    c.stroke()
    // 3) scala verticale a sinistra della figura, una tacca per riga di celle
    const sx = Math.round(ox + Wf * (corta ? 0.06 : 0.1)) + 0.5, ya = oy + r0 * ch, yb = oy + (r1 + 1) * ch
    c.globalAlpha = 0.16; c.beginPath(); c.moveTo(sx, ya); c.lineTo(sx, yb)
    for (let r = r0; r <= r1 + 1; r++) { const y = Math.round(oy + r * ch) + 0.5, lungo = (r - r0) % 5 === 0; c.moveTo(sx, y); c.lineTo(sx + (lungo ? 8 : 4), y) }
    c.stroke()
    // 4) linea di terra con tacche
    const ty = Math.round(piede) + 0.5
    c.globalAlpha = 0.12; c.beginPath(); c.moveTo(ox - Wf * 0.25, ty); c.lineTo(ox + Wf * 1.25, ty)
    for (let x = ox - Wf * 0.25, j = 0; x <= ox + Wf * 1.25; x += cw * 2, j++) { const xx = Math.round(x) + 0.5; c.moveTo(xx, ty); c.lineTo(xx, ty + (j % 5 === 0 ? 7 : 3)) }
    c.stroke()
    // 5) piatto girevole: due ellissi e 72 tacche che ruotano con θ; lo zero è ambra, l'indice fisso sta davanti
    const rx = Wf * 0.42, ry = rx * 0.17
    c.globalAlpha = 0.16; c.beginPath(); c.ellipse(cx, piede, rx, ry, 0, 0, Math.PI * 2); c.stroke()
    c.globalAlpha = 0.08; c.beginPath(); c.ellipse(cx, piede, rx * 1.12, ry * 1.12, 0, 0, Math.PI * 2); c.stroke()
    for (let g = 0; g < 360; g += 5) {
      const psi = ((g - theta) + 90) * Math.PI / 180, cs_ = Math.cos(psi), sn = Math.sin(psi)
      const lung = g === 0 ? 0.12 : g % 45 === 0 ? 0.08 : 0.04
      c.globalAlpha = (sn > 0 ? 0.34 : 0.1) * (g === 0 ? 2.4 : 1)
      c.strokeStyle = g === 0 ? AMBRA : INK
      c.beginPath(); c.moveTo(cx + rx * cs_, piede + ry * sn); c.lineTo(cx + rx * (1 + lung) * cs_, piede + ry * (1 + lung) * sn); c.stroke()
    }
    // indice fisso e lettura dell'angolo di vista
    const iy = piede + ry * 1.12 + 6
    c.globalAlpha = 0.85; c.fillStyle = AMBRA; c.beginPath(); c.moveTo(cx, iy); c.lineTo(cx - 4, iy + 6); c.lineTo(cx + 4, iy + 6); c.closePath(); c.fill()
    const ang = ((Math.round(theta) % 360) + 360) % 360
    c.font = `500 ${corta ? 10 : 11}px ${MONO}`; c.fillStyle = INK; c.globalAlpha = 0.5; c.textBaseline = 'top'
    c.fillText(`VISTA ${String(ang).padStart(3, '0')}°`, cx, iy + 10)
    // 6) cursori dei fronti: sulla scala durante 1→2, sulla linea di terra durante il laser
    c.fillStyle = AMBRA
    if (fy > 0 && fy < 1) { const y = oy + fy * Hf; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(sx - 2, y); c.lineTo(sx - 9, y - 4); c.lineTo(sx - 9, y + 4); c.closePath(); c.fill() }
    if (fx > 0 && fx < 1) { const x = ox + fx * Wf; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(x, ty + 2); c.lineTo(x - 4, ty + 9); c.lineTo(x + 4, ty + 9); c.closePath(); c.fill() }
    void t
  }

  // ------------------------------------------------------------------------------------------
  // 1 → 2: la figura si disfa riga per riga dall'alto; i caratteri vengono trascinati a destra e si stirano in strisce.
  // Dalla stessa corrente, da sinistra, arrivano i caratteri della schiena e si posano riga per riga: lì torna la foto.
  const scia12 = (k: number) => {
    const P = camp.profilo, R = camp.retro; if (!P || !R) return
    const c = cs, d = dprS, deriva = W * 0.62, n = r1 - r0 + 1
    for (let r = r0; r <= r1; r++) {
      const rho = (r - r0) / n, y = oy + r * ch
      const U = (k - 0.5 * rho) / 0.5                    // >0: la riga del profilo è già staccata
      const V = (0.5 + 0.5 * rho - k) / 0.5              // >0: la riga della schiena è ancora in viaggio
      const conU = U > 0 && U < 1, conV = V > -0.06 && V < 1
      if (!conU && !conV) continue
      const sp = 0.7 + 0.6 * hash(r * 7.31)               // ogni riga ha la sua velocità: la scia si sfrangia
      for (let q = 0, i = r * col; q < col; q++, i++) {
        const j = caso[i], x = ox + q * cw
        if (conU && P.g[i]) {
          const s = U * (0.6 + 0.8 * j) * sp
          if (j >= U * 0.85) {                            // con l'avanzare la scia si dirada
            const dx = deriva * Math.pow(s, 1.7), a = Math.pow(1 - U, 1.3) * (0.35 + 0.65 * P.v[i])
            const gi = s > 0.22 ? STRISCIA + (P.v[i] > 0.66 ? 1 : P.v[i] > 0.33 ? 2 : 0) : P.g[i]
            segno(c, d, gi, U < 0.035 ? 2 : U > 0.12 ? 1 : 0, x + dx, y, U < 0.035 ? 1 : a)
            if (s > 0.15 && s < 0.8 && j > 0.55) segno(c, d, STRISCIA, 1, x + dx * 0.55, y, a * 0.35)   // eco più indietro
          }
        }
        if (conV && R.g[i]) {
          if (V <= 0) { segno(c, d, R.g[i], 2, x, y, (1 + V / 0.06) * 0.85); continue }   // appena posato: un lampo e poi foto
          const s = V * (0.6 + 0.8 * j) * sp
          if (j < V * 0.85) continue
          const dx = -deriva * Math.pow(s, 1.7), a = Math.pow(1 - V, 1.3) * (0.35 + 0.65 * R.v[i])
          const gi = s > 0.22 ? STRISCIA + (R.v[i] > 0.66 ? 1 : R.v[i] > 0.33 ? 2 : 0) : R.g[i]
          segno(c, d, gi, V > 0.12 ? 1 : 0, x + dx, y, a)
          if (s > 0.15 && s < 0.8 && j > 0.55) segno(c, d, STRISCIA, 1, x + dx * 0.55, y, a * 0.35)
        }
      }
    }
    // i due fronti: una riga sottile ambra con le squadrette ai lati della foto
    c.setTransform(d, 0, 0, d, 0, 0)
    for (const f of [k / 0.5, (k - 0.5) / 0.5]) {
      if (f <= 0 || f >= 1) continue
      const y = Math.round(oy + (r0 + f * n) * ch) + 0.5
      c.globalAlpha = 0.55; c.strokeStyle = AMBRA; c.lineWidth = 1
      c.beginPath(); c.moveTo(ox + Wf * 0.08, y); c.lineTo(ox + Wf * 0.92, y)
      c.moveTo(ox + Wf * 0.08, y - 4); c.lineTo(ox + Wf * 0.08, y + 4); c.moveTo(ox + Wf * 0.92, y - 4); c.lineTo(ox + Wf * 0.92, y + 4); c.stroke()
    }
    c.setTransform(1, 0, 0, 1, 0, 0)
  }

  // ------------------------------------------------------------------------------------------
  // Ingresso (telefono): il profilo si compone dall'alto. Sopra il fronte c'è già la foto; sotto, per qualche riga,
  // i suoi caratteri che si accendono (bianchi sul fronte, poi ambra, poi spenti).
  const entrata = (f: number) => {
    const P = camp.profilo; if (!P) return
    const c = cs, d = dprS, n = r1 - r0 + 1, rf = r0 + f * n, CODA = 9
    for (let r = Math.max(r0, Math.floor(rf)); r <= r1 && r < rf + CODA; r++) {
      const u = (r - rf) / CODA, y = oy + r * ch
      for (let q = 0, i = r * col; q < col; q++, i++) {
        if (!P.g[i]) continue
        if (u > 0.25 && caso[i] < u * 0.8) continue                 // la coda si dirada
        segno(c, d, P.g[i], u < 0.12 ? 2 : 1, ox + q * cw, y, u < 0.12 ? 1 : (1 - u) * (0.4 + 0.6 * P.v[i]))
      }
    }
    c.setTransform(d, 0, 0, d, 0, 0)
    const y = Math.round(oy + rf * ch) + 0.5
    c.globalAlpha = 0.6; c.strokeStyle = AMBRA; c.lineWidth = 1
    c.beginPath(); c.moveTo(ox + Wf * 0.08, y); c.lineTo(ox + Wf * 0.92, y); c.stroke()
    c.setTransform(1, 0, 0, 1, 0, 0)
  }

  // ------------------------------------------------------------------------------------------
  // 3 → 4: un'onda parte dalla sede del petto. Dentro il cerchio c'è già la foto smontata, fuori ancora quella aperta;
  // sul fronte i caratteri delle placche si accendono, e ogni placca raggiunta riceve un filo e il suo nome.
  const onda34 = (k: number, R: number) => {
    const E = camp.esploso, S = camp.sezione; if (!E || !S) return
    const c = cs, d = dprS, cx = ox + PETTO.x * Wf, cy = oy + PETTO.y * Hf, banda = ch * 3
    if (k > 0 && k < 1) {
      for (let r = 0; r < rig; r++) {
        const y = oy + r * ch, yc = y + ch / 2, dy = yc - cy
        if (Math.abs(dy) > R + ch) continue
        for (let q = 0, i = r * col; q < col; q++, i++) {
          const x = ox + q * cw, dd = Math.hypot(x + cw / 2 - cx, dy), u = (dd - (R - banda)) / banda
          if (u < 0 || u > 1.2) continue
          const g = E.g[i] || S.g[i]
          if (g) {
            const v = E.g[i] ? E.v[i] : S.v[i], a = u > 1 ? (1.2 - u) / 0.2 : Math.pow(u, 1.4) * (0.4 + 0.6 * v)
            segno(c, d, g, u > 0.8 ? 2 : 1, x, y, a)
          } else if (u > 0.85 && u < 1.05 && caso[i] < 0.3) segno(c, d, 2, 1, x, y, 0.35)   // l'onda nell'aria: punti radi
        }
      }
    }
    // fili ed etichette: compaiono quando l'onda arriva alla placca, restano a vista smontata
    const corto = corta
    c.setTransform(d, 0, 0, d, 0, 0)
    c.font = `500 ${corto ? 10 : 11}px ${MONO}`; c.textBaseline = 'middle'; c.lineWidth = 1
    PLACCHE.forEach((p, n) => {
      const px = ox + p.x * Wf, py = oy + p.y * Hf, dist = Math.hypot(px - cx, py - cy)
      const e = tratto(R - dist, 0, ch * 6); if (e <= 0) return
      const l1 = cw * 2 * lim(e * 2), l2 = cw * (corto ? 2 : 4) * tratto(e, 0.4, 0.8)
      const x1 = px + p.d * l1, y1 = py - l1 * 0.7, x2 = x1 + p.d * l2
      c.globalAlpha = 0.9; c.fillStyle = AMBRA; c.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4)
      c.strokeStyle = AMBRA; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(px, py); c.lineTo(x1, y1); c.lineTo(x2, y1); c.stroke()
      const testo = corto ? due(n + 1) : `${due(n + 1)} ${p.n.toUpperCase()}`
      const quanti = Math.ceil(testo.length * tratto(e, 0.55, 1)); if (!quanti) return
      // il testo si batte da sinistra a destra; a sinistra della placca finisce attaccato al filo
      const xt = p.d > 0 ? x2 + 5 : x2 - 5 - c.measureText(testo).width
      c.textAlign = 'left'; c.fillStyle = INK; c.globalAlpha = 0.85
      c.fillText(testo.slice(0, quanti), xt, y1)
    })
    c.setTransform(1, 0, 0, 1, 0, 0)
  }

  // ------------------------------------------------------------------------------------------
  function disegna(t: number) {
    ultimo = t
    if (!pronto) return
    const k1 = tratto(t, P1[0], P1[1]), k2 = dolce(tratto(t, P2[0], P2[1])), k3 = tratto(t, P3[0], P3[1])
    const n = r1 - r0 + 1, riga = (f: number) => ((r0 + lim(f) * n) / rig) * 100   // fronte del passaggio 1, in % della foto

    // foto: profilo coperto dall'alto fino al fronte; schiena scoperta dall'alto fino al secondo fronte
    const fe = ingresso >= 1 || k1 > 0 ? 1 : tratto(ingresso, 0.3, 0.97)
    metti('profilo', k1 <= 0 ? (fe >= 1 ? 'none' : `inset(0 0 ${(100 - riga(fe)).toFixed(2)}% 0)`) : k1 >= 0.5 ? 'inset(100% 0 0 0)' : `inset(${riga(k1 / 0.5).toFixed(2)}% 0 0 0)`)
    // finito il passaggio 1 la schiena torna alla regola CSS del laser (che qui non si tocca)
    metti('retro', k1 >= 1 ? '' : k1 <= 0.5 ? 'inset(0 0 100% 0)' : `inset(0 0 ${(100 - riga((k1 - 0.5) / 0.5)).toFixed(2)}% 0)`)
    // onda: smontata dentro un cerchio che cresce dal petto, aperta fuori (poligono pari-dispari: rettangolo meno cerchio)
    const cxp = PETTO.x * Wf, cyp = PETTO.y * Hf
    const Rmax = Math.max(Math.hypot(cxp, cyp), Math.hypot(Wf - cxp, cyp), Math.hypot(cxp, Hf - cyp), Math.hypot(Wf - cxp, Hf - cyp)) + ch * 3
    const e3 = dolce(k3), R = e3 * Rmax
    metti('esploso', k3 <= 0 ? 'circle(0px at 50% 28.5%)' : k3 >= 1 ? 'none' : `circle(${R.toFixed(1)}px at 50% 28.5%)`)
    if (k3 <= 0) metti('sezione', '')                                  // prima dell'onda vale la regola CSS del laser
    else if (k3 >= 1) metti('sezione', 'inset(100% 0 0 0)')
    else {
      const pt: string[] = ['0% 0%', '100% 0%', '100% 100%', '0% 100%', '0% 0%']
      for (let a = 0; a <= 40; a++) {
        const ang = -Math.PI / 2 + a / 40 * Math.PI * 2
        pt.push(`${((cxp + R * Math.cos(ang)) / Wf * 100).toFixed(2)}% ${((cyp + R * Math.sin(ang)) / Hf * 100).toFixed(2)}%`)
      }
      metti('sezione', `polygon(evenodd, ${pt.join(', ')})`)
    }

    // piano: angolo di vista 090 (profilo) → 180 (schiena) → 360 (fronte, aperta e smontata)
    const theta = 90 + 90 * dolce(k1) + 180 * k2
    const fy = k1 > 0 && k1 < 1 ? (k1 < 0.5 ? (r0 + (k1 / 0.5) * n) / rig : (r0 + ((k1 - 0.5) / 0.5) * n) / rig) : -1
    const fx = t > P2[0] && t < P2[1] ? k2 : -1
    disegnaPiano(t, theta, fy, fx)

    // scia: si ridisegna solo se c'è qualcosa da mostrare (passaggio 1, onda, etichette)
    const serve = (k1 > 0 && k1 < 1) || k3 > 0 || fe < 1
    if (!serve) {
      if (!sciaVuota) { cs.setTransform(1, 0, 0, 1, 0, 0); cs.clearRect(0, 0, scia.width, scia.height); sciaVuota = true }
      return
    }
    cs.setTransform(1, 0, 0, 1, 0, 0); cs.globalAlpha = 1; cs.clearRect(0, 0, scia.width, scia.height); sciaVuota = false
    if (fe < 1) entrata(fe)
    if (k1 > 0 && k1 < 1) scia12(k1)
    if (k3 > 0) onda34(k3, R)
    cs.globalAlpha = 1
  }

  // --- immagini: le stesse del precarico; quando ci sono tutte si misura
  let vivo = true
  const carica = () => Promise.all(VISTE.map(v => new Promise<void>(ok => {
    const im = new Image(); im.decoding = 'async'; im.src = img(v.nome); foto[v.nome] = im
    im.decode().then(() => ok(), () => ok())
  }))).then(() => { if (vivo) misura() })
  const ro = new ResizeObserver(() => { if (Object.keys(foto).length) misura() })
  ro.observe(fig)
  document.fonts?.load(`500 12px ${MONO}`).then(() => { if (vivo && pronto) { faiAtlante(); chiavePiano = ''; if (ultimo >= 0) disegna(ultimo) } }, () => {})

  const entra = (e: number) => { if (e === ingresso) return; ingresso = e; if (pronto) disegna(ultimo < 0 ? 0 : ultimo) }

  return { disegna, entra, carica, chiudi: () => { vivo = false; ro.disconnect() } }
}

export default function Viste() {
  const ref = useRef<HTMLElement>(null)
  const figRef = useRef<HTMLDivElement>(null), pianoRef = useRef<HTMLCanvasElement>(null), sciaRef = useRef<HTMLCanvasElement>(null)
  const scena = useRef<ReturnType<typeof creaScena> | null>(null)
  const [fase, setFase] = useState(0)
  const prima = useRef(-1)
  const [corta] = useState(() => tocco || matchMedia('(max-width: 819px)').matches)

  // Ogni fotogramma (solo se t cambia): variabili CSS sul nodo e un disegno delle tele. Lo stato cambia solo al cambio di fase.
  useAvanza(ref, 'scena', fermo ? undefined : (t, el) => {
    const s = el.style
    // 1) profilo → schiena: la schiena diventa visibile dall'inizio del passaggio (le foto le scopre il motore)
    s.setProperty('--pb', t > P1[0] ? '1' : '0')
    // 2) schiena → aperta: una linea ambra attraversa la figura, dietro compare la sezione (invariato)
    const k2 = dolce(tratto(t, P2[0], P2[1]))
    const linea = lim(Math.min(tratto(t, 0.45, 0.46), 1 - tratto(t, 0.54, 0.55)))
    // 3) aperta → smontata: la figura si allarga appena mentre l'onda passa
    const k3 = dolce(tratto(t, P3[0], P3[1]))
    s.setProperty('--x', k2.toFixed(4))
    s.setProperty('--lin', linea.toFixed(3))
    s.setProperty('--k3', k3.toFixed(4))
    s.setProperty('--fondo', tratto(t, 0.42, 0.78).toFixed(4))
    scena.current?.disegna(t)

    const f = faseDi(t)
    if (f !== prima.current) { prima.current = f; setFase(f) }
  })

  // Telefono: l'ingresso. La soglia è alta uno schermo e sta in cima alla sezione: il suo «passa» va da 0 (la cima
  // della sezione tocca il fondo dello schermo) a 0,5 (la scena si ferma). In quel tratto il profilo si compone.
  const soglia = useRef<HTMLDivElement>(null)
  useAvanza(soglia, 'passa', TEL && !fermo ? t => scena.current?.entra(tratto(t, 0, 0.5)) : undefined)

  // Motore delle tele e precarico delle quattro immagini quando la sezione si avvicina.
  useEffect(() => {
    const el = ref.current, fig = figRef.current, p = pianoRef.current, sc = sciaRef.current
    if (!el || !fig || !p || !sc) return
    const m = creaScena(fig, p, sc, corta)
    scena.current = m
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      m.carica(); io.disconnect()
    }, { rootMargin: '150% 0px' })
    io.observe(el)
    // telefono: la scena viene subito dopo l'apertura. Foto e griglie si preparano a pagina ferma, poco dopo l'arrivo,
    // non al primo scorrimento (lì costerebbe un fotogramma lungo).
    const presto = TEL ? window.setTimeout(() => { m.carica(); io.disconnect() }, 900) : 0
    return () => { clearTimeout(presto); io.disconnect(); m.chiudi(); scena.current = null }
  }, [corta])

  // I punti dell'indicatore portano al punto della scena in cui quella vista è ferma.
  const vai = (i: number) => {
    const el = ref.current; if (!el) return
    const cima = el.getBoundingClientRect().top + scrollY
    scrollTo({ top: cima + SOSTA[i] * (el.offsetHeight - innerHeight), behavior: fermo ? 'auto' : 'smooth' })
  }

  // Meno movimento: le quattro viste una accanto all'altra, ferme e leggibili.
  if (fermo) return (
    <section className="s-viste is-ferma" id="lati" aria-labelledby="viste-titolo">
      <div className="blocco largo">
        <Intestazione />
        <ul className="vi-griglia">
          {VISTE.map((v, i) => (
            <li key={v.nome}>
              <img src={img(v.nome)} alt={v.alt} width={864} height={1152} loading="lazy" decoding="async" />
              <b className="vi-num">{due(i + 1)}/04</b>
              <h3 className="vi-nome">{v.titolo}</h3>
              <p className="vi-testo">{v.testo.join(' ')}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )

  return (
    <section ref={ref} className={`s-viste f-${fase}${corta ? ' is-corta' : ''}${TEL ? ' is-tel' : ''}`} id="lati" aria-labelledby="viste-titolo">
      {TEL && <div className="vi-soglia" ref={soglia} aria-hidden="true" />}
      <div className="vi-palco">
        {/* il nome «Aperta» enorme e semitrasparente che scorre dietro la figura */}
        <div className="vi-fondo" aria-hidden="true"><span>{VISTE[2].titolo}</span></div>

        <Intestazione />

        <div className="vi-figura" ref={figRef}>
          {/* piano di misura: griglia, scala, piatto girevole (dietro le foto) */}
          <canvas ref={pianoRef} className="vi-tela vi-piano" aria-hidden="true" />
          <div className="vi-pedana" aria-hidden="true" />
          <div className="vi-scala">
            <div className="vi-giro">
              {VISTE.map((v, i) => (
                <img key={v.nome} className={`vi-img vi-${v.nome}`} src={img(v.nome)} alt={i === fase ? v.alt : ''}
                  aria-hidden={i === fase ? undefined : true} width={864} height={1152} loading="lazy" decoding="async" />
              ))}
            </div>
            <div className="vi-pista" aria-hidden="true"><i /></div>
            {/* caratteri delle transizioni ed etichette delle placche (davanti alle foto) */}
            <canvas ref={sciaRef} className="vi-tela vi-scia" aria-hidden="true" />
          </div>
        </div>

        <div className="vi-fase" aria-hidden="true">
          <span className="vi-cifra"><b key={fase}>{due(fase + 1)}</b></span>
          <span className="vi-di">/04</span>
        </div>

        <div className="vi-parole" aria-hidden="true"><Didascalia key={fase} f={fase} /></div>

        {!TEL && <nav className="vi-indice" aria-label="Le quattro viste">
          <span className="vi-binario" aria-hidden="true"><i /></span>
          {VISTE.map((v, i) => (
            <button key={v.nome} type="button" className="vi-punto" style={{ '--p': SOSTA[i] } as CSSProperties}
              aria-label={`Vista ${i + 1} di 4: ${v.titolo}`} aria-current={i === fase ? 'step' : undefined} onClick={() => vai(i)}>
              <i /><span>{v.titolo}</span>
            </button>
          ))}
        </nav>}

        {/* per chi usa un lettore di schermo: le quattro viste per intero */}
        <ul className="solo-lettori">
          {VISTE.map(v => <li key={v.nome}><b>{v.titolo}.</b> {v.testo.join(' ')}</li>)}
        </ul>
      </div>
    </section>
  )
}

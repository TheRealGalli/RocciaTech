import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, lim, fermo, tocco } from '../roccia'
import { suona, fondo } from '../suono'
import './huda.css'

/* «Dentro l'elmo», variante A: solo interfaccia, su nero.
   La visiera si chiude, resti al buio, l'armatura fa l'autodiagnosi e poi si accende attorno a te
   come la strumentazione di un mezzo vero. Lo scorrimento guida le fasi; il puntatore (o il dito,
   o un lento moto automatico) muove lo sguardo. Tre livelli: il mondo (orizzonte, contatto) nel canvas,
   gli avvisi a metà, i pannelli quasi fermi; il mirino è solidale con l'elmo e non si muove mai. */

const ROSSO = '255,42,42', AMBRA = '242,140,40', BIANCO = '245,241,236'
const MONO = '"JetBrains Mono", ui-monospace, monospace'
const BASE = 312            // rotta di partenza dello sguardo (gradi)
const CB = BASE - 9         // rilevamento del contatto
const CEL = 1.5             // elevazione del contatto (gradi)

/* Righe dell'autodiagnosi: i sottosistemi veri di Fanteria 01. */
const AVVIO: string[] = [
  'ELMO · ALIMENTAZIONE',
  'TELECAMERA 1 · FRONTE', 'TELECAMERA 2 · FRONTE', 'TELECAMERA 3 · FRONTE',
  'SCHERMO · OCCHIO SX', 'SCHERMO · OCCHIO DX',
  'VOCE · MICROFONO', 'VOCE · ELABORAZIONE LOCALE', 'VENTOLA · NUCA',
  'TUTA · SENSORI NELLA TRAMA',
  'GIUNTO · SPALLA SX', 'GIUNTO · SPALLA DX', 'GIUNTO · GOMITO SX', 'GIUNTO · GOMITO DX',
  'GIUNTO · ANCA SX', 'GIUNTO · ANCA DX', 'GIUNTO · GINOCCHIO SX', 'GIUNTO · GINOCCHIO DX',
  'GIUNTO · CAVIGLIA SX', 'GIUNTO · CAVIGLIA DX',
  'MODULO ENERGIA · PETTO', 'BATTERIA · SCHIENA SX', 'BATTERIA · SCHIENA DX',
  'PROPULSORE · PALMO SX', 'PROPULSORE · PALMO DX',
  'DIFFUSORI · COLLETTO',
]
const N = AVVIO.length
const v = (o: Record<string, number>) => o as CSSProperties

/* Giunti della sagoma. La sagoma è vista da dietro, come la indossi: la tua destra è a destra del disegno. */
const GIUNTI: { x: number; y: number; dx?: boolean }[] = [
  { x: 30, y: 44 }, { x: 70, y: 44, dx: true },     // spalle
  { x: 22, y: 72 }, { x: 78, y: 72, dx: true },     // gomiti
  { x: 58, y: 96 }, { x: 42, y: 96 },               // anche
  { x: 60, y: 136 }, { x: 40, y: 136 },             // ginocchia
  { x: 60, y: 174 }, { x: 40, y: 174 },             // caviglie
]

type Stato = {
  chiudi: number; cucitura: number; entra: number; esci: number
  avvio: number; boot: number; acc: number
  contatto: number; linea: number; calcolo: number; sposta: number
  sp: number; lampo: number; consumo: number; anticipata: number; spegni: number
}
const VARS: (keyof Stato)[] = ['chiudi', 'cucitura', 'entra', 'esci', 'avvio', 'boot', 'acc', 'sposta', 'lampo', 'consumo', 'anticipata', 'spegni']

/* Tutta la regia in un punto solo: t (0..1) → valori delle fasi. */
function calcola(t: number): Stato {
  const chiudi = dolce(tratto(t, 0.03, 0.10)) * (1 - dolce(tratto(t, 0.905, 0.965)))
  const cucitura = (t < 0.5 ? 1 - tratto(t, 0.10, 0.16) : tratto(t, 0.88, 0.91)) * lim(chiudi * 6)
  const fuori = tratto(t, 0.33, 0.37)
  const sp = tratto(t, 0.725, 0.755)
  return {
    chiudi, cucitura,
    entra: 1 - tratto(t, 0.015, 0.075),
    esci: tratto(t, 0.93, 0.975),
    avvio: tratto(t, 0.12, 0.33),
    boot: tratto(t, 0.11, 0.125) * (1 - fuori),
    acc: tratto(t, 0.35, 0.46),
    contatto: tratto(t, 0.55, 0.58),
    linea: tratto(t, 0.585, 0.65),
    calcolo: tratto(t, 0.63, 0.70),
    sposta: tratto(t, 0.69, 0.71) * (1 - tratto(t, 0.755, 0.77)),
    sp,
    lampo: Math.sin(Math.PI * sp),
    consumo: tratto(t, 0.725, 0.74),
    anticipata: tratto(t, 0.76, 0.785),
    spegni: tratto(t, 0.86, 0.90),
  }
}
const faseDi = (t: number) => t < 0.09 ? 0 : t < 0.35 ? 1 : t < 0.555 ? 2 : t < 0.69 ? 3 : t < 0.725 ? 4 : t < 0.76 ? 5 : t < 0.86 ? 6 : 7
const STATO = ['NESSUNA MINACCIA', 'NESSUNA MINACCIA', 'NESSUNA MINACCIA', 'CONTATTO IN ANALISI', 'SPOSTA A SINISTRA', 'SPINTA · PALMO DX', 'MINACCIA ANTICIPATA', 'MINACCIA ANTICIPATA']

const tre = (n: number) => String(((Math.round(n) % 360) + 360) % 360).padStart(3, '0')
const CARD: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' }

type Letture = { rotta: number; becc: number; rollio: number }

/* Disegna un fotogramma dello strumento. Nessuna lettura di layout: solo calcoli e tracciati. */
function disegna(c: CanvasRenderingContext2D, w: number, h: number, s: Stato, g: { x: number; y: number }, tm: number, mob: boolean): Letture {
  const head = BASE + g.x * (mob ? 6 : 14) + Math.sin(tm * 0.11) * 0.6
  const pit = g.y * (mob ? 3 : 5) + Math.sin(tm * 0.9) * 0.15                 // un respiro, appena
  const rollG = -g.x * 2.2 + Math.sin(tm * 0.37) * 0.35
  const out = { rotta: head, becc: pit, rollio: rollG }
  c.clearRect(0, 0, w, h)
  const vis = s.acc * (1 - s.spegni)
  if (vis <= 0.001) return out

  const R = (a: number) => `rgba(${ROSSO},${a})`
  const A = (a: number) => `rgba(${AMBRA},${a})`
  const W = (a: number) => `rgba(${BIANCO},${a})`
  const cx = w / 2, cy = h * (mob ? 0.43 : 0.5)
  const ppd = Math.min(w, h * 1.2) / (mob ? 34 : 56)                          // pixel per grado
  const roll = rollG * Math.PI / 180
  const jx = s.lampo * (mob ? 3 : 5) * Math.sin(tm * 90)                       // scossa della spinta
  const sx = dolce(s.sp) * (mob ? 4 : 5)                                       // spostamento del mondo dopo la spinta
  const minaccia = s.linea > 0 && s.sp < 0.5
  if (!tocco) { c.shadowColor = R(0.5); c.shadowBlur = 5 }
  c.lineCap = 'butt'

  /* ── scala di beccheggio e orizzonte (mondo) ── */
  const fase1 = vis * lim((s.acc - 0.2) * 3)
  const RL = Math.min(w * 0.36, h * 0.34)
  c.save(); c.translate(cx + jx, cy); c.rotate(roll)
  c.font = `500 ${mob ? 9 : 10}px ${MONO}`; c.textBaseline = 'middle'
  for (let p = -30; p <= 30; p += 5) {
    const y = (pit - p) * ppd
    if (Math.abs(y) > RL) continue
    const a = fase1 * (1 - Math.abs(y) / RL)
    c.strokeStyle = R(0.8 * a); c.fillStyle = R(0.75 * a); c.lineWidth = 1
    c.beginPath()
    if (p === 0) {
      const L = RL * 1.25, gap = ppd * 2.6
      c.moveTo(-L, y); c.lineTo(-gap, y); c.moveTo(gap, y); c.lineTo(L, y)
      c.stroke()
    } else {
      const L = ppd * 3, gap = ppd * 1.5, tk = p > 0 ? 5 : -5
      c.setLineDash(p < 0 ? [4, 4] : [])
      c.moveTo(-gap - L, y + tk); c.lineTo(-gap - L, y); c.lineTo(-gap, y)
      c.moveTo(gap, y); c.lineTo(gap + L, y); c.lineTo(gap + L, y + tk)
      c.stroke(); c.setLineDash([])
      c.textAlign = 'right'; c.fillText(String(Math.abs(p)), -gap - L - 6, y)
      c.textAlign = 'left'; c.fillText(String(Math.abs(p)), gap + L + 6, y)
    }
  }

  /* ── contatto e linea di mira (mondo) ── */
  let kx = 0, ky = 0
  if (s.contatto > 0) {
    kx = (CB - head + sx) * ppd; ky = (pit - CEL) * ppd
    const ca = vis * s.contatto
    // corridoio della linea di mira: dal contatto verso di te, si allarga avvicinandosi
    if (s.linea > 0) {
      const ex = dolce(s.sp) * ppd * (mob ? 6 : 8), ey = 0                       // il punto dove eri
      const L = dolce(s.linea)
      const px = kx + (ex - kx) * L, py = ky + (ey - ky) * L
      const dx = ex - kx, dy = ey - ky, len = Math.hypot(dx, dy) || 1
      const nx = -dy / len, ny = dx / len
      const wN = 1 + (ppd * (mob ? 1.4 : 1.8)) * L
      const col = minaccia ? 1 : 0
      c.beginPath()
      c.moveTo(kx + nx, ky + ny); c.lineTo(px + nx * wN, py + ny * wN)
      c.lineTo(px - nx * wN, py - ny * wN); c.lineTo(kx - nx, ky - ny); c.closePath()
      c.fillStyle = col ? R(0.09 * ca) : W(0.035 * ca); c.fill()
      c.strokeStyle = col ? R(0.75 * ca) : W(0.3 * ca); c.lineWidth = 1; c.stroke()
      // frecce che scorrono lungo l'asse, verso di te
      c.strokeStyle = col ? A(0.9 * ca) : W(0.35 * ca); c.lineWidth = 1.2
      const ux = dx / len, uy = dy / len, passo = 26, off = (tm * 46) % passo
      for (let d = off; d < len * L - 8; d += passo) {
        const ax = kx + ux * d, ay = ky + uy * d, k = 2.5 + 4 * (d / len)
        c.beginPath()
        c.moveTo(ax - ux * k + nx * k, ay - uy * k + ny * k); c.lineTo(ax, ay); c.lineTo(ax - ux * k - nx * k, ay - uy * k - ny * k)
        c.stroke()
      }
      // dopo la spinta resta segnato dove la linea passa: una croce sottile, libera
      if (s.sp > 0) {
        c.strokeStyle = W(0.45 * ca * s.sp); c.lineWidth = 1
        c.beginPath(); c.moveTo(ex - 6, ey - 6); c.lineTo(ex + 6, ey + 6); c.moveTo(ex + 6, ey - 6); c.lineTo(ex - 6, ey + 6); c.stroke()
      }
    }
    // rombo del contatto e parentesi d'aggancio che si stringono
    const lampeggio = s.contatto < 1 ? (Math.sin(tm * 22) > 0 ? 1 : 0.35) : 1
    c.strokeStyle = A(ca * lampeggio); c.fillStyle = A(0.25 * ca); c.lineWidth = 1.4
    const r = mob ? 6 : 8
    c.beginPath(); c.moveTo(kx, ky - r); c.lineTo(kx + r, ky); c.lineTo(kx, ky + r); c.lineTo(kx - r, ky); c.closePath(); c.fill(); c.stroke()
    const b = (mob ? 13 : 17) + (1 - dolce(s.contatto)) * 40, q = 6
    c.strokeStyle = A(0.85 * ca * lampeggio); c.lineWidth = 1
    c.beginPath()
    for (const [sxg, syg] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const bx = kx + sxg * b, by = ky + syg * b
      c.moveTo(bx - sxg * q, by); c.lineTo(bx, by); c.lineTo(bx, by - syg * q)
    }
    c.stroke()
  }
  c.restore()

  /* etichette del contatto, raddrizzate per la lettura */
  if (s.contatto > 0) {
    const cs = Math.cos(roll), sn = Math.sin(roll)
    const X = cx + jx + kx * cs - ky * sn, Y = cy + kx * sn + ky * cs
    const ca = vis * s.contatto
    // un blocco a due colonne a sinistra del contatto, senza mai uscire dallo schermo
    const kw = mob ? 66 : 82, vw = mob ? 76 : 92, bw = kw + 8 + vw
    const x0 = Math.max(10, X - (mob ? 20 : 30) - bw)
    const ly = Y - (mob ? 28 : 34)
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'
    c.font = `600 ${mob ? 10 : 11}px ${MONO}`; c.fillStyle = W(0.92 * ca); c.fillText('CONTATTO 01', x0, ly)
    c.font = `500 ${mob ? 9 : 10}px ${MONO}`; c.fillStyle = A(0.95 * ca); c.fillText('RLV ' + tre(CB) + '°', x0, ly + 13)
    // calcolo: righe che compaiono una alla volta
    if (s.calcolo > 0) {
      const righe: [string, string, boolean][] = [
        ['LINEA DI MIRA', 'ACQUISITA', false],
        ['INTERSEZIONE', s.sp < 0.5 ? 'ELMO' : 'NESSUNA', s.sp < 0.5],
        ['CORREZIONE', 'SX · PALMO DX', false],
      ]
      const by0 = Y + (mob ? 32 : 40), lh = mob ? 13 : 15
      const quante = Math.min(righe.length, Math.floor(s.calcolo * (righe.length + 0.6)))
      c.font = `500 ${mob ? 9 : 10}px ${MONO}`
      for (let i = 0; i < quante; i++) {
        const [k, v, rosso] = righe[i]
        c.textAlign = 'right'; c.fillStyle = W(0.55 * ca); c.fillText(k, x0 + kw, by0 + i * lh)
        c.textAlign = 'left'; c.fillStyle = rosso ? R(0.95 * ca) : A(0.95 * ca); c.fillText(v, x0 + kw + 8, by0 + i * lh)
      }
      // barra del calcolo
      const bxx = x0, byy = by0 + righe.length * lh - 6
      c.fillStyle = R(0.18 * ca); c.fillRect(bxx, byy, bw, 2)
      c.fillStyle = A(0.9 * ca); c.fillRect(bxx, byy, bw * s.calcolo, 2)
    }
  }

  /* ── mirino (solidale con l'elmo) ── */
  {
    const a = vis * lim((s.acc - 0.1) * 3)
    const rr = ppd * 1.1
    const pul = minaccia ? 0.7 + 0.3 * Math.sin(tm * 9) : 1
    c.strokeStyle = minaccia ? A(0.95 * a * pul) : W(0.82 * a); c.fillStyle = c.strokeStyle; c.lineWidth = 1.2
    c.beginPath()
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI / 2 + 0.28, a1 = (i + 1) * Math.PI / 2 - 0.28
      c.moveTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr); c.arc(cx, cy, rr, a0, a1)
    }
    c.moveTo(cx - rr - 4, cy); c.lineTo(cx - rr - 13, cy); c.moveTo(cx + rr + 4, cy); c.lineTo(cx + rr + 13, cy)
    c.moveTo(cx, cy + rr + 4); c.lineTo(cx, cy + rr + 10)
    c.stroke()
    c.beginPath(); c.arc(cx, cy, 1.6, 0, Math.PI * 2); c.fill()
  }

  /* ── bussola a nastro (fissa in alto, ruota con lo sguardo) ── */
  {
    const a = vis * lim(s.acc * 3)
    const ty = mob ? 136 : 82, tw = Math.min(w * (mob ? 0.86 : 0.46), 560), span = mob ? 36 : 48, pxd = tw / (2 * span)
    c.lineWidth = 1; c.font = `500 ${mob ? 9 : 10}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'
    c.strokeStyle = R(0.22 * a); c.beginPath(); c.moveTo(cx - tw / 2, ty + 14); c.lineTo(cx + tw / 2, ty + 14); c.stroke()
    const d0 = Math.ceil((head - span) / 5) * 5
    for (let d = d0; d <= head + span; d += 5) {
      const x = cx + (d - head) * pxd
      const f = Math.pow(lim(1 - Math.abs(x - cx) / (tw / 2)), 0.6)
      const n = ((d % 360) + 360) % 360, mag = n % 15 === 0
      c.strokeStyle = R(0.85 * a * f)
      c.beginPath(); c.moveTo(x, ty + (mag ? 2 : 8)); c.lineTo(x, ty + 14); c.stroke()
      if (mag && Math.abs(x - cx) > 26) {
        const card = CARD[n]
        c.fillStyle = card ? W(0.9 * a * f) : R(0.8 * a * f)
        c.fillText(card ?? String(n).padStart(3, '0'), x, ty - 4)
      }
    }
    // indice e lettura della rotta
    c.fillStyle = A(a); c.beginPath(); c.moveTo(cx, ty + 16); c.lineTo(cx - 5, ty + 23); c.lineTo(cx + 5, ty + 23); c.closePath(); c.fill()
    c.strokeStyle = A(0.9 * a); c.strokeRect(cx - 21, ty - 16, 42, 16)
    c.fillStyle = A(a); c.font = `600 ${mob ? 10 : 11}px ${MONO}`; c.fillText(tre(head), cx, ty - 4)
    // il contatto sul nastro
    if (s.contatto > 0) {
      const x = cx + (CB - head) * pxd
      if (Math.abs(x - cx) < tw / 2) {
        c.fillStyle = A(a * s.contatto); c.beginPath()
        c.moveTo(x, ty + 26); c.lineTo(x + 4, ty + 30); c.lineTo(x, ty + 34); c.lineTo(x - 4, ty + 30); c.closePath(); c.fill()
      }
    }
  }
  c.shadowBlur = 0
  return out
}

export default function HudA() {
  const ref = useRef<HTMLElement>(null)
  const scena = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const livello = useRef<HTMLDivElement>(null)
  const avvisi = useRef<HTMLDivElement>(null)
  const rotta = useRef<HTMLElement>(null)
  const becc = useRef<HTMLElement>(null)
  const ora = useRef<HTMLElement>(null)
  const conta = useRef<HTMLElement>(null)
  const S = useRef<Stato>(calcola(fermo ? 0.8 : 0))
  const prima = useRef(-1)
  const dentro = useRef(false)
  const faseR = useRef(fermo ? 6 : 0)
  const motore = useRef<(() => void) | null>(null)
  const [fase, setFase] = useState(faseR.current)

  const scrivi = (s: Stato) => {
    const el = scena.current; if (!el) return
    for (const k of VARS) el.style.setProperty('--' + k, s[k].toFixed(3))
  }
  const fondoElmo = (si: boolean) => { if (si !== dentro.current) { dentro.current = si; fondo('elmo', si ? 0.5 : 0) } }

  useAvanza(ref, 'scena', fermo ? undefined : (t) => {
    const s = calcola(t); S.current = s; scrivi(s)
    const f = faseDi(t); if (f !== faseR.current) { faseR.current = f; setFase(f) }
    const k = Math.min(N, Math.floor(s.avvio * (N + 1)))
    if (conta.current) { const v = String(k).padStart(2, '0') + '/' + N; if (conta.current.textContent !== v) conta.current.textContent = v }
    // suoni: solo quando si attraversa una soglia
    const p = prima.current; prima.current = t
    if (p >= 0) {
      const passa = (x: number) => p < x && t >= x
      const varca = (x: number) => (p < x) !== (t < x)
      if (varca(0.09) || varca(0.93)) suona('visiera')
      if (passa(0.12)) suona('accensione')
      if (passa(0.56)) suona('segnale')
      if (passa(0.728)) suona('spinta')
    }
    fondoElmo(t > 0.09 && t < 0.93)
    motore.current?.()
  })

  // ora vera del dispositivo
  useEffect(() => {
    const scrivi = () => { if (ora.current) ora.current.textContent = new Date().toTimeString().slice(0, 8) }
    // scheda nascosta: l'orologio si ferma; al ritorno riparte dall'ora giusta
    let id = 0
    const avvia = () => { clearInterval(id); id = 0; if (!document.hidden) { scrivi(); id = window.setInterval(scrivi, 1000) } }
    avvia(); document.addEventListener('visibilitychange', avvia)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', avvia) }
  }, [])

  // motore del canvas: gira solo quando la sezione è vicina e l'interfaccia è accesa
  useEffect(() => {
    const cv = tela.current, st = scena.current, sez = ref.current
    if (!cv || !st || !sez) return
    const c = cv.getContext('2d'); if (!c) return
    scrivi(S.current)
    if (conta.current) conta.current.textContent = '00/' + N
    let w = 0, h = 0, mob = false
    const dpr = Math.min(devicePixelRatio || 1, 1.5)   // tela a tutto schermo: densità al massimo 1,5
    const g = { x: fermo ? -0.25 : 0, y: fermo ? 0.12 : 0 }
    const mira = { x: 0, y: 0 }
    let ultimo = -1e9, id = 0, vicino = false, prec = 0
    let lR = '', lB = ''
    const leggi = (l: Letture) => {
      const r = tre(l.rotta) + '°', b = (l.becc >= 0 ? '+' : '−') + String(Math.abs(Math.round(l.becc))).padStart(2, '0') + '°'
      if (r !== lR && rotta.current) { lR = r; rotta.current.textContent = r }
      if (b !== lB && becc.current) { lB = b; becc.current.textContent = b }
    }
    const dimensiona = () => {
      w = st.clientWidth; h = st.clientHeight; mob = w < 820
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (fermo) leggi(disegna(c, w, h, S.current, g, 0, mob))
    }
    const passo = (now: number) => {
      id = requestAnimationFrame(passo)
      const tm = now / 1000, dt = Math.min(0.05, prec ? tm - prec : 0.016); prec = tm
      const auto = now - ultimo > 2600
      const tx = auto ? Math.sin(tm * 0.17) * 0.55 + Math.sin(tm * 0.41) * 0.15 : mira.x
      const ty = auto ? Math.sin(tm * 0.23) * 0.35 : mira.y
      const k = 1 - Math.exp(-dt * (auto ? 1.5 : 4))
      g.x += (tx - g.x) * k; g.y += (ty - g.y) * k
      const s = S.current
      leggi(disegna(c, w, h, s, g, tm, mob))
      const jx = s.lampo * 4 * Math.sin(tm * 90), am = mob ? 0.5 : 1
      if (livello.current) livello.current.style.transform = `translate3d(${(-g.x * 9 * am + jx * 0.4).toFixed(2)}px,${(-g.y * 6 * am).toFixed(2)}px,0)`
      if (avvisi.current) avvisi.current.style.transform = `translate3d(${(-g.x * 22 * am + jx).toFixed(2)}px,${(-g.y * 12 * am).toFixed(2)}px,0)`
    }
    const aggiorna = () => {
      const s = S.current
      const serve = vicino && s.acc > 0 && s.spegni < 1
      if (serve && !id) { prec = 0; id = requestAnimationFrame(passo) }
      else if (!serve && id) { cancelAnimationFrame(id); id = 0; c.clearRect(0, 0, w, h) }
    }
    if (!fermo) motore.current = aggiorna
    const ro = new ResizeObserver(dimensiona); ro.observe(st); dimensiona()
    const io = new IntersectionObserver(([e]) => {
      vicino = e.isIntersecting
      if (!vicino) fondoElmo(false)
      if (!fermo) aggiorna()
    }, { rootMargin: '10% 0px' })
    io.observe(sez)
    const punta = (x: number, y: number) => { mira.x = lim((x / innerWidth) * 2 - 1, -1, 1); mira.y = lim((y / innerHeight) * 2 - 1, -1, 1); ultimo = performance.now() }
    const pm = (e: PointerEvent) => punta(e.clientX, e.clientY)
    const tm = (e: TouchEvent) => { const t = e.touches[0]; if (t) punta(t.clientX, t.clientY) }
    if (!fermo) { st.addEventListener('pointermove', pm, { passive: true }); st.addEventListener('touchmove', tm, { passive: true }) }
    if (fermo) document.fonts?.ready.then(dimensiona)
    return () => {
      cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); motore.current = null
      st.removeEventListener('pointermove', pm); st.removeEventListener('touchmove', tm)
      fondo('elmo', 0); dentro.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const usata = fase >= 5
  const allarme = fase === 4 || fase === 5
  const intro = (
    <>
      <span className="eyebrow">Dentro l’elmo</span>
      <h2 className="h2">La visiera<br />si chiude.</h2>
      <p className="lead">Fuori diventa buio. Poi l’armatura si accende attorno a te, con sopra quello che ti serve sapere.</p>
    </>
  )

  return (
    <section ref={ref} className={'p-huda' + (fermo ? ' is-fermo' : '') + (tocco ? ' is-tocco' : '')} id="dentro" aria-label="La vista da dentro l'elmo">
      {fermo && <div className="p-huda-testa">{intro}</div>}
      <div className="p-huda-scena" ref={scena}>
        <p className="solo-lettori">
          Da dentro l’elmo: la visiera si chiude, l’armatura controlla telecamere, schermi, voce, giunti, energia e propulsori,
          poi mostra rotta, orizzonte, energia, propulsori, scia e ora. Quando un contatto prende la mira, l’elmo calcola la linea,
          ti fa spostare con una spinta del palmo e la minaccia è anticipata.
        </p>
        {!fermo && <div className="p-huda-entra">{intro}</div>}
        {!fermo && (
          <div className="p-huda-esce">
            <span className="eyebrow">La visiera si apre</span>
            <h2 className="h2">Non schiva il proiettile.<br />Anticipa chi spara.</h2>
            <p className="piccolo">L’elmo decide quando, tu decidi cosa.</p>
          </div>
        )}

        <div className="p-huda-palpebra su" aria-hidden="true" />
        <div className="p-huda-palpebra giu" aria-hidden="true" />
        <div className="p-huda-cucitura" aria-hidden="true" />

        <div className="p-huda-hud" aria-hidden="true">
          {/* autodiagnosi */}
          <div className="p-huda-avvio">
            <div className="p-huda-avvio-in">
              <div className="p-huda-marca">
                <span>Roccia Industries · sequenza di avvio</span>
                <b>Fanteria 01</b>
                <i className="p-huda-avanz"><u /></i>
                <em><span>Autodiagnosi</span><span ref={conta} /></em>
              </div>
              <div className="p-huda-log" style={v({ '--n': N + 1 })}>
                <ol>
                  {AVVIO.map((r, i) => (
                    <li key={r} className="p-huda-riga" style={v({ '--i': i })}>
                      <s>{String(i + 1).padStart(2, '0')}</s><span>{r}</span><i /><b>OK</b>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="p-huda-pronta">Sistema pronto</p>
            </div>
          </div>

          <canvas ref={tela} className="p-huda-tela" />

          {/* pannelli ai bordi: livello lento */}
          <div className="p-huda-livello" ref={livello}>
            <div className="p-huda-id p-huda-on" style={v({ '--d': 0 })}>
              <b>Fanteria 01</b>
              <span>Cam 3/3 · Schermi 2/2 · Voce</span>
            </div>
            <div className="p-huda-ora p-huda-on" style={v({ '--d': 0.05 })}>
              <span>Ora</span><b ref={ora}>00:00:00</b>
              <span className="p-huda-mini">Rotta <b ref={rotta}>312°</b> · Becc <b ref={becc}>+00°</b></span>
            </div>

            <div className="p-huda-pan sx">
              <div className="p-huda-pan-in">
                <div className="p-huda-on" style={v({ '--d': 0.15 })}>
                  <header><span>Armatura</span><em>Giunti 10/10</em></header>
                  <svg className="p-huda-sagoma" viewBox="0 0 100 190" role="presentation">

                    <path className="arto" d="M30 44 L22 72 L18 100 M70 44 L78 72 L82 100 M42 96 L40 136 L40 174 L35 182 M58 96 L60 136 L60 174 L65 182" />
                    <path className="corpo" d="M38 8 h24 a6 6 0 0 1 6 6 v14 a6 6 0 0 1 -6 6 h-24 a6 6 0 0 1 -6 -6 v-14 a6 6 0 0 1 6 -6z M42 35 h16 v4 h-16z M30 41 L70 41 L65 92 L35 92 Z" />
                    <circle className="ventola" cx="50" cy="21" r="5" /><path className="ventola" d="M50 16 V26 M45 21 H55" />
                    <polygon className="esagono" points="50,48 56,51.5 56,58.5 50,62 44,58.5 44,51.5" />
                    <rect className="bat" x="36" y="46" width="9" height="26" rx="1.5" />
                    <rect className="bat" x="55" y="46" width="9" height="26" rx="1.5" />
                    <path className="spina" d="M50 66 V90" />
                    <circle className="palmo" cx="18" cy="100" r="3.2" />
                    <circle className={'palmo' + (fase === 4 || fase === 5 ? ' attivo' : '')} cx="82" cy="100" r="3.2" />
                    {GIUNTI.map((p, i) => (
                      <circle key={i} className={'giunto' + (p.dx && (fase === 4 || fase === 5) ? ' attivo' : '')} cx={p.x} cy={p.y} r="2.8" style={v({ '--j': i })} />
                    ))}
                  </svg>
                </div>
                <div className="p-huda-on" style={v({ '--d': 0.3 })}>
                  <header><span>Energia</span><em>3/3</em></header>
                  <ul className="p-huda-barre">
                    <li><span>Modulo · petto</span><i><u className="cala" style={v({ '--v': 0.8 })} /></i></li>
                    <li><span>Batteria sx</span><i><u style={v({ '--v': 0.92 })} /></i></li>
                    <li><span>Batteria dx</span><i><u style={v({ '--v': 0.9 })} /></i></li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="p-huda-pan dx">
              <div className="p-huda-pan-in">
                <div className="p-huda-on" style={v({ '--d': 0.2 })}>
                  <header><span>Propulsori</span><em>{usata ? 5 : 6}/6</em></header>
                  <div className="p-huda-tacche">
                    <div><span>Palmo sx</span><p><i /><i /><i /></p></div>
                    <div><span>Palmo dx</span><p><i /><i /><i className="ultima" /></p></div>
                  </div>
                  <p className="p-huda-nota">Spinte brevi · contate</p>
                </div>
                <div className="p-huda-on" style={v({ '--d': 0.35 })}>
                  <header><span>Scia</span><em>Diffusori 2/2</em></header>
                  <b className="p-huda-val">Corona</b>
                  <p className="p-huda-scelta"><span>Brace</span><span>Tiranno</span><span className="on">Corona</span></p>
                </div>
                <div className="p-huda-on" style={v({ '--d': 0.45 })}>
                  <header><span>Stato</span></header>
                  <b className={'p-huda-stato' + (allarme ? ' allarme' : fase >= 6 ? ' risolto' : fase === 3 ? ' attento' : '')}>{STATO[fase]}</b>
                </div>
              </div>
            </div>

            <div className="p-huda-piede p-huda-on" style={v({ '--d': 0.5 })}>
              <span>Voce · in ascolto</span><span>Nessuna rete esterna</span>
            </div>
          </div>

          {/* avvisi: livello intermedio */}
          <div className="p-huda-avvisi" ref={avvisi}>
            <div className="p-huda-sposta">
              <svg viewBox="0 0 60 40" role="presentation"><path d="M30 6 L12 20 L30 34 M48 6 L30 20 L48 34" /></svg>
              <b>Sposta</b>
            </div>
            <div className="p-huda-anticipata">
              <b>Minaccia anticipata</b>
              <span>Linea di mira libera · spinta palmo dx</span>
            </div>
          </div>
          <i className="p-huda-lampo" />
        </div>

        <div className="p-huda-vetro" aria-hidden="true" />
      </div>
    </section>
  )
}

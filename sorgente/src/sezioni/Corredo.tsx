import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useAvanza, tratto, dolce, fermo, tocco, img } from '../roccia'
import { suona } from '../suono'
import './corredo.css'

/* Corredo: scia di fragranza e mantello. Una sola scena ferma in due tempi.
   Tempo 1 (t 0 → 0,55), la scia: la figura attraversa lo schermo da sinistra a destra. Il fumo dipinto nella foto
   è nascosto da una maschera morbida (corredo.css); al suo posto i due diffusori del colletto emettono una scia viva
   in caratteri, disegnata su una tela 2D (useScia, qui sotto), del colore dell'essenza scelta. La frase arriva per ultima.
   Tempo 2 (t 0,55 → 1), il mantello: il fondo vira al rosso scuro, il mantello cala appeso ai moschettoni,
   si aggancia e oscilla fino a fermarsi; poi il testo, poi la targhetta del «Dr.».
   Lo scorrimento scrive solo variabili CSS sul nodo; lo stato React cambia solo quando cambia una fase. */

type Nome = 'Brace' | 'Tiranno' | 'Corona'
const FRAGRANZE: { nome: Nome; colore: string }[] = [
  { nome: 'Brace', colore: '#FF6A1A' },
  { nome: 'Tiranno', colore: '#46D96E' },
  { nome: 'Corona', colore: '#A06BEB' },
]

const FRASE = 'Il potere si sente anche in battaglia.'.split(' ')

/* Telefono (deciso al caricamento): la scena ha tempi suoi e l'essenza la sceglie lo scorrimento.
   Mentre la figura attraversa lo schermo la scia passa da Brace a Tiranno a Corona; il tocco su un tasto resta
   (vale finché lo scorrimento non entra nella zona dell'essenza successiva). */
const TEL = matchMedia('(max-width: 820px)').matches
const ZONE = [0.17, 0.3]                       // sotto la prima soglia Brace, poi Tiranno, poi Corona

/* ───────────────────────── la scia in caratteri ─────────────────────────
   Fumo «euleriano» su una griglia di caratteri: ogni cella ha una densità; a ogni fotogramma la densità viene
   trasportata da un campo di vento (salita lenta + deriva all'indietro + vortici da rumore coerente + getto
   in uscita dai diffusori), si attenua e si legge come carattere: # → * → + → : → ·.
   L'aria è ferma rispetto allo schermo: quando la figura avanza con lo scorrimento il diffusore si sposta
   e lascia la scia indietro, che quindi si allunga da sola. */

// diffusori nel colletto, misurati su scia.webp (864×1152) e già riportati nella foto specchiata: frazioni del riquadro
const DIFFUSORI = [
  { u: (864 - 345) / 864, v: 248 / 1152 },   // lato del colletto verso chi guarda
  { u: (864 - 490) / 864, v: 226 / 1152 },   // lato dietro la spalla
]
const GLIFI = [35, 42, 43, 58, 183]          // # * + : ·
const SOGLIE = [0.95, 0.58, 0.34, 0.17, 0.065]
const ALFA = [1, 0.82, 0.64, 0.46, 0.3]
const BIANCO = [0.24, 0.1, 0, 0, 0]          // il nucleo un poco più chiaro
const SALITA = 13, DERIVA = 11, VORTICE = 30, GETTO = 58, SMORZA = 0.34   // px/s e 1/s
const ATTESA = 0.9                            // s di «respiro» prima che la scia esca

// rumore a valori con tabella di permutazione fissa (seme costante: la scia è sempre la stessa)
const PERM = (() => {
  const p = new Uint8Array(512); let s = 1337
  for (let i = 0; i < 256; i++) p[i] = i
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); const x = p[i]; p[i] = p[j]; p[j] = x }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i]
  return p
})()
function rumore(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const X = xi & 255, Y = yi & 255
  const a = PERM[PERM[X] + Y], b = PERM[PERM[X + 1] + Y], c = PERM[PERM[X] + Y + 1], d = PERM[PERM[X + 1] + Y + 1]
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  return ((a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v) / 255
}
// potenziale del vento: due ottave che scorrono nel tempo; il vento è il suo rotore (vortici senza sorgenti)
const K = 1 / 170
const potenziale = (x: number, y: number, t: number) =>
  rumore(x * K + t * 0.11, y * K - t * 0.07) + 0.5 * rumore(x * K * 2.1 - t * 0.13 + 17, y * K * 2.1 + t * 0.05 + 31)

const esa = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

type Comando = { fx: number; fumo: number; attiva: boolean; sveglia: () => void }

function useScia(
  sezione: RefObject<HTMLElement | null>,
  tela: RefObject<HTMLCanvasElement | null>,
  figura: RefObject<HTMLDivElement | null>,
  colore: string,
) {
  const cmd = useRef<Comando>({ fx: 0, fumo: 0, attiva: true, sveglia: () => {} })
  const tinta = useRef({ cur: esa(colore), dst: esa(colore), cambio: -1, ridisegna: () => {} })

  // cambio d'essenza: nuovo colore di destinazione (la dissolvenza la fa il ciclo) e un breve respiro d'aria
  useEffect(() => {
    const ti = tinta.current
    ti.dst = esa(colore)
    ti.cambio = performance.now() / 1000
    if (fermo) { ti.cur = ti.dst.slice(); ti.ridisegna() }
    cmd.current.sveglia()
  }, [colore])

  useEffect(() => {
    const sez = sezione.current, cv = tela.current, fig = figura.current
    if (!sez || !cv || !fig) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const ti = tinta.current, c = cmd.current
    const stretto = matchMedia('(max-width: 820px)')

    // griglia (riallocata solo quando cambia la misura)
    let W = 0, H = 0, cols = 0, rows = 0, cw = 8, ch = 14, font = ''
    let dens = new Float32Array(0), tmp = new Float32Array(0), jit = new Float32Array(0)
    const S = 3                                       // il vento si calcola una cella su tre, poi si interpola
    let gw = 0, gh = 0, vx = new Float32Array(0), vy = new Float32Array(0)
    let righe: Uint16Array[] = [], conta = new Int32Array(GLIFI.length)
    const stili: string[] = GLIFI.map(() => '')
    // aria che entra: pochi punti che convergono verso il colletto (angolo, raggio, raggio iniziale, verso)
    const NA = stretto.matches ? 5 : 9
    const aria = new Float32Array(NA * 4)
    const nasci = (k: number, lontano: boolean) => {
      const r0 = 70 + Math.random() * 90
      aria[k * 4] = -1.25 + Math.random() * 2.1       // davanti alla figura, un poco sopra e sotto
      aria[k * 4 + 1] = lontano ? r0 : r0 * (0.35 + Math.random() * 0.65)
      aria[k * 4 + 2] = r0
      aria[k * 4 + 3] = Math.random() < 0.5 ? -1 : 1
    }
    for (let k = 0; k < NA; k++) nasci(k, false)

    const aggiornaStili = () => {
      const [r, g, b] = ti.cur
      for (let l = 0; l < GLIFI.length; l++) {
        const m = BIANCO[l]
        stili[l] = `rgba(${Math.round(r + (255 - r) * m)},${Math.round(g + (255 - g) * m)},${Math.round(b + (255 - b) * m)},${ALFA[l]})`
      }
    }

    const misura = () => {
      const R = cv.getBoundingClientRect()
      W = Math.max(1, R.width); H = Math.max(1, R.height)
      figW = fig.offsetWidth
      const dpr = Math.min(devicePixelRatio || 1, TEL ? 1.25 : 1.5)
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // corpo del carattere scelto perché le celle restino sotto il tetto (telefono: più rade)
      const tetto = stretto.matches ? 2200 : tocco ? 5000 : 9000
      const f = Math.max(stretto.matches ? 15 : 13, Math.sqrt((W * H) / (0.6 * 1.18 * tetto)))
      const mono = getComputedStyle(sez).getPropertyValue('--mono').trim() || 'monospace'
      font = `500 ${f.toFixed(1)}px ${mono}`
      ctx.font = font
      cw = ctx.measureText('#').width || f * 0.6
      ch = f * 1.18
      cols = Math.ceil(W / cw); rows = Math.ceil(H / ch)
      while (cols * rows > tetto * 1.05) { cw *= 1.04; ch *= 1.04; cols = Math.ceil(W / cw); rows = Math.ceil(H / ch) }
      const n = cols * rows
      dens = new Float32Array(n); tmp = new Float32Array(n); jit = new Float32Array(n)
      for (let i = 0; i < n; i++) jit[i] = ((PERM[(i * 7) & 255] ^ PERM[(i >> 3) & 255]) / 255 - 0.5) * 0.12
      gw = Math.ceil(cols / S) + 2; gh = Math.ceil(rows / S) + 2
      vx = new Float32Array(gw * gh); vy = new Float32Array(gw * gh)
      righe = GLIFI.map(() => new Uint16Array(cols))
      conta = new Int32Array(GLIFI.length)
      ctx.textBaseline = 'middle'
      aggiornaStili()
    }

    // posizione dei diffusori sullo schermo (px della tela)
    const E = new Float32Array(4), Ep = new Float32Array(4)
    let vF = 0, figW = 0
    const diffusori = () => {
      if (fermo) {
        const rc = cv.getBoundingClientRect(), ri = fig.getBoundingClientRect()
        for (let e = 0; e < 2; e++) {
          E[e * 2] = ri.left - rc.left + DIFFUSORI[e].u * ri.width
          E[e * 2 + 1] = ri.top - rc.top + DIFFUSORI[e].v * ri.height
        }
        return
      }
      // stessa formula del CSS: translateX(fx·(100vw + fw) − fw), figura appoggiata in basso
      // telefono: larghezze lette una volta in misura() (niente letture di layout a ogni fotogramma)
      const fw = TEL ? figW : fig.offsetWidth, fh = fw * 1152 / 864
      const left = c.fx * ((TEL ? W : innerWidth) + fw) - fw, top = H - fh
      for (let e = 0; e < 2; e++) {
        E[e * 2] = left + DIFFUSORI[e].u * fw
        E[e * 2 + 1] = top + DIFFUSORI[e].v * fh
      }
    }

    // un fiocco gaussiano di densità centrato in (x, y) px
    const sbuffo = (x: number, y: number, q: number) => {
      const ci = x / cw, cj = y / ch
      const i0 = Math.max(0, Math.floor(ci - 2)), i1 = Math.min(cols - 1, Math.ceil(ci + 2))
      const j0 = Math.max(0, Math.floor(cj - 2)), j1 = Math.min(rows - 1, Math.ceil(cj + 2))
      for (let j = j0; j <= j1; j++) {
        const dy = (j - cj) * ch / 9
        for (let i = i0; i <= i1; i++) {
          const dx = (i - ci) * cw / 9
          dens[j * cols + i] += q * Math.exp(-(dx * dx + dy * dy) * 0.5)
        }
      }
    }

    let tempo = 0, acceso = false, emT = 1e9, inspT = -10
    const passo = (dt: number, emissione: number) => {
      tempo += dt
      // 1. vento sulla griglia rada
      const e = 6
      for (let b = 0; b < gh; b++) {
        const y = b * S * ch
        for (let a = 0; a < gw; a++) {
          const x = a * S * cw
          let ux = (potenziale(x, y + e, tempo) - potenziale(x, y - e, tempo)) / (2 * e) * VORTICE * 170
          let uy = -(potenziale(x + e, y, tempo) - potenziale(x - e, y, tempo)) / (2 * e) * VORTICE * 170
          ux -= DERIVA; uy -= SALITA
          for (let d = 0; d < 2; d++) {
            const dx = x - E[d * 2], dy = y - E[d * 2 + 1]
            const g = Math.exp(-(dx * dx + dy * dy) / 9800)          // raggio ~70px attorno al diffusore
            ux += (-GETTO + vF * 0.22) * g; uy += -GETTO * 0.22 * g   // getto all'indietro, un poco in su; la figura trascina l'aria vicina
          }
          vx[b * gw + a] = ux; vy[b * gw + a] = uy
        }
      }
      // 2. trasporto all'indietro (semi-lagrangiano) e attenuazione
      const smorza = Math.exp(-SMORZA * dt), kx = dt / cw, ky = dt / ch
      for (let j = 0; j < rows; j++) {
        const gb = j / S, b0 = gb | 0, fb = gb - b0
        for (let i = 0; i < cols; i++) {
          const ga = i / S, a0 = ga | 0, fa = ga - a0
          const o = b0 * gw + a0
          const ux = (vx[o] * (1 - fa) + vx[o + 1] * fa) * (1 - fb) + (vx[o + gw] * (1 - fa) + vx[o + gw + 1] * fa) * fb
          const uy = (vy[o] * (1 - fa) + vy[o + 1] * fa) * (1 - fb) + (vy[o + gw] * (1 - fa) + vy[o + gw + 1] * fa) * fb
          const x = i - ux * kx, y = j - uy * ky
          let v = 0
          if (x >= 0 && y >= 0 && x < cols - 1 && y < rows - 1) {
            const x0 = x | 0, y0 = y | 0, sx = x - x0, sy = y - y0, p = y0 * cols + x0
            v = (dens[p] * (1 - sx) + dens[p + 1] * sx) * (1 - sy) + (dens[p + cols] * (1 - sx) + dens[p + cols + 1] * sx) * sy
          }
          tmp[j * cols + i] = v * smorza
        }
      }
      const sw = dens; dens = tmp; tmp = sw
      // 3. emissione lungo il tratto percorso dal diffusore (niente puntini se si scorre veloce)
      if (emissione > 0) {
        for (let d = 0; d < 2; d++) {
          const x0 = Ep[d * 2], y0 = Ep[d * 2 + 1], x1 = E[d * 2], y1 = E[d * 2 + 1]
          if (x1 < -80 && x0 < -80) continue
          const dist = Math.min(Math.hypot(x1 - x0, y1 - y0), 900)
          const n = Math.max(1, Math.ceil(dist / (cw * 0.6)))
          const soffio = 0.6 + 0.5 * rumore(tempo * 1.4, d * 9.3)   // sbuffi irregolari
          const q = (11 * dt * soffio + 0.14 * dist) * emissione * (d ? 0.85 : 1) / n
          for (let s = 1; s <= n; s++) sbuffo(x0 + (x1 - x0) * s / n - 4, y0 + (y1 - y0) * s / n - 2, q)
        }
      }
    }

    const disegna = (ariaG: number) => {
      ctx.clearRect(0, 0, W, H)
      ctx.font = font
      for (let j = 0; j < rows; j++) {
        for (let l = 0; l < GLIFI.length; l++) { righe[l].fill(32); conta[l] = 0 }
        const r0 = j * cols
        for (let i = 0; i < cols; i++) {
          const v = dens[r0 + i] + jit[r0 + i]
          if (v < SOGLIE[4]) continue
          let l = 0
          while (v < SOGLIE[l]) l++
          righe[l][i] = GLIFI[l]; conta[l]++
        }
        const y = j * ch + ch / 2
        for (let l = 0; l < GLIFI.length; l++) {
          if (!conta[l]) continue
          ctx.fillStyle = stili[l]
          ctx.fillText(String.fromCharCode.apply(null, righe[l] as unknown as number[]), 0, y)
        }
      }
      // l'aria che entra: pochi punti chiari, solo nel respiro
      if (ariaG > 0.01) {
        const cx = (E[0] + E[2]) / 2, cy = (E[1] + E[3]) / 2
        ctx.fillStyle = '#F5F1EC'
        for (let k = 0; k < NA; k++) {
          const a = aria[k * 4], r = aria[k * 4 + 1], r0 = aria[k * 4 + 2]
          const vis = Math.min(1, (r0 - r) / 30) * Math.min(1, Math.max(0, (r - 8) / 24))
          if (vis <= 0.05) continue
          ctx.globalAlpha = 0.55 * ariaG * vis
          ctx.fillText(r > 40 ? '·' : ':', cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        }
        ctx.globalAlpha = 1
      }
    }

    // ── meno movimento: una scia ferma, calcolata in anticipo e disegnata una volta ──
    if (fermo) {
      const una = () => {
        misura(); dens.fill(0); tempo = 0
        diffusori()
        const x0 = E[0], x1 = E[2], N = 140, CORSA = 260
        // il diffusore «arriva» da sinistra fino al colletto: la scia resta indietro come nel cammino
        for (let s = 0; s < N; s++) {
          Ep[0] = x0 - CORSA * (1 - s / N); Ep[2] = x1 - CORSA * (1 - s / N); Ep[1] = E[1]; Ep[3] = E[3]
          E[0] = x0 - CORSA * (1 - (s + 1) / N); E[2] = x1 - CORSA * (1 - (s + 1) / N)
          passo(1 / 30, 1)
        }
        disegna(0)
      }
      ti.ridisegna = () => { aggiornaStili(); disegna(0) }
      const ro = new ResizeObserver(una); ro.observe(cv)
      const im = fig.querySelector('img')
      im?.addEventListener('load', una)
      document.fonts?.ready.then(una)
      return () => { ro.disconnect(); im?.removeEventListener('load', una); ti.ridisegna = () => {} }
    }

    // ── ciclo vivo: gira solo se la sezione è a schermo e siamo nel tempo della scia ──
    let visibile = false, id = 0, ultimo = 0
    const giro = (ora: number) => {
      id = 0
      if (!visibile || !c.attiva || document.hidden) { ultimo = 0; return }
      const dt = ultimo ? Math.min((ora - ultimo) / 1000, 1 / 20) : 1 / 60
      ultimo = ora
      const sec = ora / 1000

      Ep.set(E); diffusori()
      vF = vF + ((E[0] - Ep[0]) / dt - vF) * 0.2
      if (vF > 900) vF = 900; else if (vF < -900) vF = -900

      // la prima volta che il colletto entra in scena: prima l'aria entra, poi esce la scia
      if (!acceso && E[0] > -20 && c.fumo > 0) { acceso = true; inspT = sec; emT = sec + ATTESA }
      else if (acceso && c.fx < 0.004) { acceso = false; emT = 1e9 }
      const emissione = Math.min(1, Math.max(0, (sec - emT) / 0.7)) * c.fumo
      const inspira = Math.max(inspT, ti.cambio)
      const age = sec - inspira
      const ariaG = acceso ? Math.min(1, age / 0.3) * (1 - Math.min(1, Math.max(0, (age - 1.2) / 0.5))) : 0

      // dissolvenza di colore verso l'essenza scelta
      const cur = ti.cur, dst = ti.dst
      if (Math.abs(cur[0] - dst[0]) + Math.abs(cur[1] - dst[1]) + Math.abs(cur[2] - dst[2]) > 1.5) {
        const k = 1 - Math.exp(-dt * 4)
        cur[0] += (dst[0] - cur[0]) * k; cur[1] += (dst[1] - cur[1]) * k; cur[2] += (dst[2] - cur[2]) * k
        aggiornaStili()
      }

      // aria: spirale verso il colletto
      if (ariaG > 0) {
        for (let k = 0; k < NA; k++) {
          const r = aria[k * 4 + 1]
          aria[k * 4 + 1] = r - (45 + 70 * (1 - r / 160)) * dt
          aria[k * 4] += aria[k * 4 + 3] * 0.5 * dt
          if (aria[k * 4 + 1] < 8) nasci(k, true)
        }
      }

      passo(dt, emissione)
      disegna(ariaG)
      id = requestAnimationFrame(giro)
    }
    const sveglia = () => { if (!id && visibile && c.attiva) id = requestAnimationFrame(giro) }
    c.sveglia = sveglia

    misura(); diffusori(); Ep.set(E)
    const ro = new ResizeObserver(() => { misura(); diffusori(); Ep.set(E); sveglia() }); ro.observe(cv)
    const io = new IntersectionObserver(v => { visibile = v[0].isIntersecting; sveglia() }, { rootMargin: '10% 0px' })
    io.observe(sez)
    const vis = () => sveglia()
    document.addEventListener('visibilitychange', vis)
    document.fonts?.ready.then(() => { misura(); sveglia() })
    return () => {
      if (id) cancelAnimationFrame(id)
      ro.disconnect(); io.disconnect()
      document.removeEventListener('visibilitychange', vis)
      c.sveglia = () => {}
    }
  }, [sezione, tela, figura])

  return cmd
}

export default function Corredo() {
  const ref = useRef<HTMLElement>(null)
  const telaRef = useRef<HTMLCanvasElement>(null)
  const figRef = useRef<HTMLDivElement>(null)
  const [scelta, setScelta] = useState<Nome>(TEL && !fermo ? 'Brace' : 'Corona')   // la foto è nata con il fumo viola: si parte da Corona
  const stato = useRef({ soffio: false, aggancio: false, targa: false, mantello: false, zona: -1 })
  const f = FRAGRANZE.find(x => x.nome === scelta)!
  const scia = useScia(ref, telaRef, figRef, f.colore)

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    const s = stato.current
    const v = (k: string, x: number) => el.style.setProperty(k, x.toFixed(4))
    if (TEL) { telefono(t, el); return }

    // tempo 1: la scia
    const fx = tratto(t, 0.03, 0.5)                                    // passo costante: niente easing, è una camminata
    const fumo = tratto(t, 0, 0.08) * (1 - tratto(t, 0.5, 0.58))
    v('--fx', fx)
    v('--fumo', fumo)
    v('--ti', dolce(tratto(t, 0.01, 0.09)) * (1 - dolce(tratto(t, 0.24, 0.31))))
    v('--fr', tratto(t, 0.33, 0.44))                                   // le parole della frase, una dopo l'altra
    v('--fo', 1 - dolce(tratto(t, 0.52, 0.58)))                        // la scia se ne va tutta insieme
    v('--bt', tratto(t, 0.02, 0.07) * (1 - tratto(t, 0.5, 0.55)))
    // la tela legge posizione e intensità dal suo comando; il suo ciclo si ferma da solo oltre il tempo della scia
    const c = scia.current
    c.fx = fx; c.fumo = fumo
    const attiva = t < 0.6
    if (attiva !== c.attiva) c.attiva = attiva
    if (attiva) c.sveglia()

    // tempo 2: il mantello
    v('--rs', dolce(tratto(t, 0.52, 0.62)) * (1 - 0.9 * tratto(t, 0.95, 1)))   // in fondo il rosso si spegne: niente stacco netto con la sezione dopo
    const cd = tratto(t, 0.55, 0.66)                                  // anticipata: prima restava un tratto rosso vuoto
    v('--cd', cd * cd)                                                 // cade accelerando, come un peso
    v('--tm', dolce(tratto(t, 0.68, 0.78)))
    v('--tg', dolce(tratto(t, 0.8, 0.88)))
    v('--td', dolce(tratto(t, 0.86, 0.93)))

    // soglie: suoni e cambi di fase, mai a ogni fotogramma
    if (!s.soffio && t > 0.04) { s.soffio = true; suona('soffio') }
    else if (s.soffio && t < 0.01) s.soffio = false
    if (!s.aggancio && cd >= 1) { s.aggancio = true; el.dataset.aggancio = ''; suona('aggancio') }
    else if (s.aggancio && cd < 0.97) { s.aggancio = false; delete el.dataset.aggancio }
    const targa = t > 0.84
    if (targa !== s.targa) { s.targa = targa; if (targa) el.dataset.targa = ''; else delete el.dataset.targa }
    // da qui in poi i tasti della scia spariscono davvero (non solo trasparenti)
    const mantello = t > 0.55
    if (mantello !== s.mantello) { s.mantello = mantello; if (mantello) el.dataset.mantello = ''; else delete el.dataset.mantello }
  })
  /* Telefono: stessa scena, tempi suoi. La figura entra, attraversa e intanto l'essenza cambia da sola con lo scorrimento;
     il testo lascia il posto alla frase senza mai sovrapporsi; il mantello cala subito dopo, senza schermo vuoto in mezzo. */
  const telefono = (t: number, el: HTMLElement) => {
    const s = stato.current
    const v = (k: string, x: number) => el.style.setProperty(k, x.toFixed(4))
    const fx = tratto(t, 0.02, 0.5)
    const fumo = tratto(t, 0, 0.06) * (1 - tratto(t, 0.5, 0.56))
    v('--fx', fx)
    v('--fumo', fumo)
    v('--ti', dolce(tratto(t, 0.01, 0.07)) * (1 - dolce(tratto(t, 0.21, 0.27))))
    v('--fr', tratto(t, 0.3, 0.41))
    v('--fo', 1 - dolce(tratto(t, 0.5, 0.56)))
    v('--bt', tratto(t, 0.02, 0.06) * (1 - tratto(t, 0.49, 0.53)))
    const c = scia.current
    c.fx = fx; c.fumo = fumo
    const attiva = t < 0.58
    if (attiva !== c.attiva) c.attiva = attiva
    if (attiva) c.sveglia()

    // l'essenza segue lo scorrimento: cambia stato solo quando si entra in un'altra zona
    const zona = t < ZONE[0] ? 0 : t < ZONE[1] ? 1 : 2
    if (zona !== s.zona) { s.zona = zona; setScelta(FRAGRANZE[zona].nome) }

    v('--rs', dolce(tratto(t, 0.5, 0.58)) * (1 - 0.9 * tratto(t, 0.95, 1)))
    const cd = tratto(t, 0.5, 0.62)
    v('--cd', cd * (2 - cd))                                           // sul telefono entra subito e frena all'aggancio: niente rosso vuoto
    v('--tm', dolce(tratto(t, 0.65, 0.72)))
    v('--tg', dolce(tratto(t, 0.8, 0.88)))
    v('--td', dolce(tratto(t, 0.86, 0.93)))

    if (!s.soffio && t > 0.04) { s.soffio = true; suona('soffio') }
    else if (s.soffio && t < 0.01) s.soffio = false
    if (!s.aggancio && cd >= 1) { s.aggancio = true; el.dataset.aggancio = ''; suona('aggancio') }
    else if (s.aggancio && cd < 0.97) { s.aggancio = false; delete el.dataset.aggancio }
    const targa = t > 0.79
    if (targa !== s.targa) { s.targa = targa; if (targa) el.dataset.targa = ''; else delete el.dataset.targa }
    const mantello = t > 0.555
    if (mantello !== s.mantello) { s.mantello = mantello; if (mantello) el.dataset.mantello = ''; else delete el.dataset.mantello }
  }

  return (
    <section
      ref={ref}
      className={`s-corredo${fermo ? ' is-fermo' : ''}`}
      id="corredo"
      aria-label="Corredo: scia di fragranza e mantello"
      style={{ '--frc': f.colore } as CSSProperties}
    >
      <div className="cr-palco">
        <div className="cr-rosso" aria-hidden="true" />

        {/* ── tempo 1: la scia ── */}
        <div className="cr-quadro cr-scia">
          <div className="cr-fumo" aria-hidden="true">
            <canvas ref={telaRef} />
          </div>

          <div className="cr-scia-testo">
            <span className="eyebrow">Corredo · Scia</span>
            <h2 className="h2">Annusa l’aria.<br />Lascia la tua scia.</h2>
            <p className="lead">Due diffusori nel colletto. L’armatura sente l’aria attorno a te, ne beve l’umidità e compone la fragranza al tuo passaggio, dalle essenze di RocciaElixir.com.</p>
          </div>

          <div className="cr-figura" ref={figRef}>
            <img
              src={img('scia')}
              alt="Fanteria 01 in cammino, mantello rosso al vento e una scia di fumo dietro le spalle"
              width={864}
              height={1152}
              loading="lazy"
              decoding="async"
            />
          </div>

          <div className="cr-frase">
            <p className="cr-frase-riga">
              {FRASE.map((p, i) => (
                <span key={i} className="cr-parola" style={{ '--i': i } as CSSProperties}><span>{p}</span></span>
              ))}
            </p>
            <a className="cr-link" href="https://rocciaelixir.com" target="_blank" rel="noopener noreferrer">
              Le fragranze sono su RocciaElixir.com <span aria-hidden="true">↗</span>
            </a>
          </div>

          <div className="cr-tasti" role="group" aria-label="Scegli l’essenza">
            <span className="cr-tasti-eti">Essenza</span>
            {FRAGRANZE.map(x => (
              <button
                key={x.nome}
                type="button"
                aria-pressed={x.nome === scelta}
                style={{ '--c': x.colore } as CSSProperties}
                onClick={() => setScelta(x.nome)}
              >
                <i aria-hidden="true" />{x.nome}
              </button>
            ))}
          </div>
        </div>

        {/* ── tempo 2: il mantello ── */}
        <div className="cr-quadro cr-mantello">
          <div className="cr-cappa">
            <div className="cr-cappa-pendolo">
              <i className="cr-cinghia sx" aria-hidden="true" />
              <i className="cr-cinghia dx" aria-hidden="true" />
              <img
                src={img('mantello')}
                alt="Il mantello rosso con cappuccio visto da dietro, appeso ai due moschettoni"
                width={864}
                height={1152}
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          <div className="cr-mantello-testo">
            <span className="eyebrow">Corredo · Mantello</span>
            <h2 className="h2">Due<br />moschettoni.</h2>
            <p className="lead">Si aggancia alle spalle. Rosso, pesante, a sgancio rapido.</p>
          </div>

          <div className="cr-targa" role="note" aria-label="Avvertenze">
            <p className="cr-avv-testa">
              <svg viewBox="0 0 24 22" width="22" height="20" aria-hidden="true" focusable="false"><path d="M12 1.5 23 20.5H1Z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /><path d="M12 8v6.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><circle cx="12" cy="17.4" r="1.35" fill="currentColor" /></svg>
              Avvertenze
            </p>
            <p className="cr-avv-riga">Quello con il cappuccio è un accessorio a parte.</p>
            <p className="cr-avv-riga">Ti permette di mettere «Dr.» davanti al tuo nome di battaglia.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

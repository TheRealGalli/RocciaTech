/* hudc-spinta: getto laterale del propulsore nel palmo, reso in caratteri su una tela trasparente.
   - colpo('dx') fa uscire il gas dal bordo destro, all'altezza della mano (~57%), verso il centro;
     'sx' è lo specchio. Più colpi ravvicinati si sommano (fino a OTTO getti vivi).
   - colpo(lato, forza, ugello): il getto nasce nel punto indicato (il palmo dell'unità, in px della tela) e il gas
     esce verso fuori, dalla parte del lato: 'dx' soffia a destra e spinge la figura a sinistra. In questo modo
     il getto è più corto e stretto e il fondo non scivola (a muoversi è la figura, non chi guarda).
   - Il getto: nucleo compatto con «diamanti» d'urto vicino all'ugello, ventaglio che si allarga,
     turbolenza ai bordi da rumore coerente che scorre via dall'ugello, onda d'urto ad arco,
     e un contraccolpo: i pochi puntini di fondo scivolano nel verso del gas (sei tu che ti sposti).
   - Busta: attacco ~70 ms, tenuta breve, poi l'ugello si chiude, la nuvola si stacca e si disfa
     in caratteri sempre più leggeri (* → + → : → ·). Durata totale DURATA ms, poi la tela torna vuota.
   - A riposo il ciclo requestAnimationFrame è fermo e non si disegna nulla.
   Nessuna dipendenza; i buffer si allocano solo in ridimensiona(). */

export type Lato = 'sx' | 'dx'
export interface Spinta {
  colpo(lato: Lato, forza?: number, ugello?: { x: number; y: number }): void   // getto dal bordo (o dall'ugello) del lato; forza 0..1
  ridimensiona(): void                       // da chiamare quando la tela cambia misura
  pulisci(): void                            // spegne i getti vivi e svuota la tela (resta pronta)
  ferma(): void                              // ferma il ciclo e libera tutto
}

// ---------------------------------------------------------------- costanti

const DURATA = 760          // ms di vita di un getto
const ATTACCO = 70          // ms per arrivare a piena spinta
const CHIUSURA = 210        // ms: l'ugello si chiude, comincia la coda
const MAX_GETTI = 8
const CELLE_MAX = 9000      // celle della griglia, al massimo (circa)
const FONT = "'JetBrains Mono', ui-monospace, monospace"

// rampa di densità (lo spazio è «niente»). È quella dei siti Roccia senza il «-»: nel gas i trattini
// accanto ai «:» disegnavano scatole; il «-» resta solo per le strisce del fondo in movimento
const RAMPA = ' .·:+=*#%@'
const R = new Uint16Array(RAMPA.length)
for (let i = 0; i < RAMPA.length; i++) R[i] = RAMPA.charCodeAt(i)

// cinque colori, dal più caldo al più scuro; l'indice 5 è il fondo (puntini del contraccolpo)
const COLORI = ['#FFF0D8', '#FFB866', '#F28C28', '#FF2A2A', '#8E2216']
const NB = 6

const SP = 32
const C_PAR_A = '('.charCodeAt(0), C_PAR_C = ')'.charCodeAt(0)
const C_BARRA = '/'.charCodeAt(0), C_ROVESCIA = '\\'.charCodeAt(0)
const C_PUNTO = R[2], C_TRATTINO = '-'.charCodeAt(0), C_PICCOLO = R[1]

// ---------------------------------------------------------------- rumore coerente (value noise 2D)

const PERM = new Uint8Array(512)
const VAL = new Float32Array(256)
{
  let s = 0x9e3779b9 >>> 0
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
  for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = rnd() }
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t }
  for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i]
}
function rumore(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = xi & 255, b = yi & 255
  const aa = VAL[PERM[a + PERM[b]]], ba = VAL[PERM[a + 1 + PERM[b]]]
  const ab = VAL[PERM[a + PERM[b + 1]]], bb = VAL[PERM[a + 1 + PERM[b + 1]]]
  const x1 = aa + (ba - aa) * u, x2 = ab + (bb - ab) * u
  return x1 + (x2 - x1) * v
}
// due ottave ruotate l'una rispetto all'altra e un filo di distorsione del dominio:
// così i grumi non si allineano alla griglia del rumore (niente «mattoni»)
function fbm(x: number, y: number): number {
  const wx = x + 0.55 * rumore(y * 0.9 + 31.7, x * 0.9 - 4.2)
  const x1 = wx * 0.8 - y * 0.6, y1 = wx * 0.6 + y * 0.8
  const x2 = x1 * 1.7 + y1 * 1.05 + 13.1, y2 = -x1 * 1.05 + y1 * 1.7 + 7.3
  return rumore(x1, y1) * 0.64 + rumore(x2, y2) * 0.36
}
// hash intero → 0..1 (posizioni fisse dei puntini di fondo)
function hash(i: number, j: number): number {
  let h = (i * 374761393 + j * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const liscio = (a: number, b: number, x: number) => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)
  return t * t * (3 - 2 * t)
}

// spostamento del fondo (px) di un getto all'età t: integrale chiuso dell'impulso, così è deterministico
const SPINTA_V = 0.42   // px/ms al picco, a forza 1
const IMP_SALITA = 50, IMP_CODA = 150
function impulso(t: number): number {   // velocità relativa 0..1
  return t < IMP_SALITA ? t / IMP_SALITA : Math.exp(-(t - IMP_SALITA) / IMP_CODA)
}
function spostamento(t: number): number {
  if (t <= 0) return 0
  if (t < IMP_SALITA) return SPINTA_V * 0.5 * t * t / IMP_SALITA
  return SPINTA_V * (0.5 * IMP_SALITA + IMP_CODA * (1 - Math.exp(-(t - IMP_SALITA) / IMP_CODA)))
}

// ---------------------------------------------------------------- modulo

// dir: verso del gas lungo x (−1 verso sinistra, +1 verso destra); xU/yU: ugello (NaN = bordo, all'altezza della mano)
// k: scala di lunghezza e larghezza; fondo: il getto fa scivolare i puntini di fondo (solo quello dal bordo)
interface Getto { vivo: boolean; dir: number; forza: number; t0: number; seme: number; xU: number; yU: number; k: number; fondo: boolean }

export function creaSpinta(tela: HTMLCanvasElement, orologio?: () => number): Spinta {
  const ora = orologio ?? (() => performance.now())
  const cx = tela.getContext('2d')
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

  const getti: Getto[] = []
  for (let i = 0; i < MAX_GETTI; i++) getti.push({ vivo: false, dir: -1, forza: 1, t0: 0, seme: 0, xU: NaN, yU: NaN, k: 1, fondo: true })
  let semi = 0

  // misure
  let W = 0, H = 0, dpr = 1
  let cw = 9, ch = 15, fs = 15, cols = 0, righe = 0
  let buf: Uint16Array[] = []
  const minC = new Int32Array(NB), maxC = new Int32Array(NB)
  // valori per getto e per (getto, colonna), riusati a ogni fotogramma
  const gT = new Float32Array(MAX_GETTI), gU = new Float32Array(MAX_GETTI), gY = new Float32Array(MAX_GETTI), gYU = new Float32Array(MAX_GETTI)
  let cLungo = new Float32Array(0), cLargo = cLungo, cS = cLungo, cOnda = cLungo, cBase = cLungo, cNucleo = cLungo
  let fondoBase = 0           // spostamento accumulato dei getti già finiti (px)
  let raf = 0, lampo = 0, fermato = false, sporco = false

  function ridimensiona() {
    if (!cx) return
    const r = tela.getBoundingClientRect()
    W = Math.max(1, r.width || tela.clientWidth || 1)
    H = Math.max(1, r.height || tela.clientHeight || 1)
    dpr = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 1.5)
    tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr)
    // cella: base 8–9 px; se lo schermo è grande la griglia si allarga per stare sotto CELLE_MAX
    const base = W < 820 ? 8 : 9
    const perArea = Math.sqrt((W * H) / CELLE_MAX / 1.45)
    cw = Math.max(base, perArea)
    ch = cw * 1.45
    fs = cw / 0.6
    righe = Math.ceil(H / ch)
    cols = 0
    misuraFont()
    sporco = true
  }
  // il passo reale del carattere (il font web può arrivare dopo): la griglia segue il font.
  // I buffer si rifanno solo se cambia il numero di colonne.
  function misuraFont() {
    if (!cx) return
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cx.font = `${fs.toFixed(2)}px ${FONT}`
    const m = cx.measureText('MMMMMMMMMM').width / 10
    if (m > 0) cw = m
    cx.textBaseline = 'middle'
    cx.textAlign = 'left'
    const n = Math.ceil(W / cw) + 1
    if (n !== cols || buf.length !== NB) {
      cols = n
      buf = []
      for (let b = 0; b < NB; b++) { const a = new Uint16Array(cols); a.fill(SP); buf.push(a) }
      const n2 = MAX_GETTI * cols
      cLungo = new Float32Array(n2); cLargo = new Float32Array(n2); cS = new Float32Array(n2)
      cOnda = new Float32Array(n2); cBase = new Float32Array(n2); cNucleo = new Float32Array(n2)
    }
  }

  function pulisci() {
    if (!cx) return
    cx.setTransform(1, 0, 0, 1, 0, 0)
    cx.clearRect(0, 0, tela.width, tela.height)
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    sporco = false
  }

  // scrive un carattere nel buffer del colore b
  function metti(b: number, c: number, code: number) {
    buf[b][c] = code
    if (c < minC[b]) minC[b] = c
    if (c > maxC[b]) maxC[b] = c
  }
  // svuota la riga: una fillText per colore
  function scaricaRiga(y: number, x0: number, b0: number, b1: number) {
    if (!cx) return
    for (let b = b0; b < b1; b++) {
      const lo = minC[b], hi = maxC[b]
      if (hi < lo) continue
      const a = buf[b]
      cx.fillStyle = b < 5 ? COLORI[b] : COLORI[4]
      cx.fillText(String.fromCharCode.apply(null, a.subarray(lo, hi + 1) as unknown as number[]), x0 + lo * cw, y)
      a.fill(SP, lo, hi + 1)
      minC[b] = cols; maxC[b] = -1
    }
  }

  // ---- disegno di un fotogramma all'istante «adesso»; restituisce false se non c'è più niente di vivo
  function disegna(adesso: number, conFondo: boolean): boolean {
    if (!cx || cols === 0) return false
    // getti finiti → il loro spostamento entra nella base
    let vivi = 0
    for (let g = 0; g < MAX_GETTI; g++) {
      const G = getti[g]
      if (!G.vivo) continue
      if (adesso - G.t0 >= DURATA) { G.vivo = false; if (G.fondo) fondoBase += G.dir * G.forza * spostamento(DURATA); continue }
      vivi++
    }
    pulisci()
    if (vivi === 0) return false

    // stato globale del fondo
    let attivita = 0, off = fondoBase, vel = 0, conF = false
    for (let g = 0; g < MAX_GETTI; g++) {
      const G = getti[g]; if (!G.vivo || !G.fondo) continue
      conF = true
      const t = adesso - G.t0
      const a = Math.min(1, t / 40) * Math.pow(Math.max(0, 1 - t / DURATA), 0.7) * (0.5 + 0.5 * G.forza)
      if (a > attivita) attivita = a
      // verso: il gas va verso il centro (−verso), il mondo scivola con lui
      off += G.dir * G.forza * spostamento(t)
      vel += G.forza * SPINTA_V * impulso(t)
    }
    const spCel = Math.floor(off / cw), spFraz = off - spCel * cw
    const strisce = vel > 0.18

    const yBordo = H * 0.575          // altezza dell'ugello dal bordo (la mano)
    const scalaW = Math.max(0.6, W / 1600)

    // ---- valori per getto (una volta per fotogramma) e per colonna (una volta per colonna):
    // nel ciclo delle celle restano solo il profilo trasversale e il rumore della turbolenza
    for (let g = 0; g < MAX_GETTI; g++) {
      const G = getti[g]; if (!G.vivo) continue
      const t = adesso - G.t0, f = G.forza
      gT[g] = t
      const L = W * (0.34 + 0.3 * f) * G.k             // lunghezza: con forza 1 arriva oltre il centro
      const portata = L * (0.12 + 0.95 * (1 - Math.exp(-t / 38))) + Math.max(0, t - CHIUSURA) * 0.3
      // busta temporale: attacco secco, tenuta breve, coda
      const att = t < ATTACCO ? 1 - Math.pow(1 - t / ATTACCO, 3) : 1
      const ten = t < CHIUSURA ? 1 - 0.12 * Math.max(0, t - ATTACCO) / (CHIUSURA - ATTACCO)
        : 0.88 * Math.pow(Math.max(0, 1 - (t - CHIUSURA) / (DURATA - CHIUSURA)), 0.85)
      gU[g] = t > CHIUSURA ? (t - CHIUSURA) / (DURATA - CHIUSURA) : 0
      const amp = att * ten * (0.55 + 0.45 * f)
      const xU = Number.isFinite(G.xU) ? G.xU : G.dir < 0 ? W + cw * 0.5 : -cw * 0.5
      gYU[g] = Number.isFinite(G.yU) ? G.yU : yBordo
      let ymax = 0
      for (let c = 0; c < cols; c++) {
        const i = g * cols + c
        const px = c * cw + cw * 0.5
        const lungo = G.dir < 0 ? xU - px : px - xU
        cLungo[i] = lungo
        if (lungo < -cw || lungo > portata + 0.12 * L) { cLargo[i] = -1; continue }
        const sN = Math.max(0, lungo) / L
        // ventaglio: stretto all'ugello, si apre in fretta e poi meno
        const largo = (H * (0.008 + 0.4 * Math.pow(sN, 0.75)) * G.k + ch * 0.55) * (0.6 + 0.4 * f)
        cLargo[i] = largo
        if (largo * 2.4 > ymax) ymax = largo * 2.4
        cS[i] = sN
        // ondeggiamento lento dell'asse
        cOnda[i] = (fbm(lungo * 0.003 - t * 0.0015, G.seme) - 0.5) * 2 * largo * 0.4 * sN
        const assiale = sN < 1 ? Math.pow(1 - sN, 1.15) : 0
        const fronte = 1 - liscio(portata - 0.1 * L, portata + 0.1 * L, lungo)
        cBase[i] = assiale * fronte * amp
        // nucleo compatto con diamanti d'urto vicino all'ugello
        cNucleo[i] = Math.exp(-sN * 11) * (0.62 + 0.38 * Math.cos(lungo / (cw * 2.4))) * fronte * amp
      }
      gY[g] = ymax
    }

    for (let r = 0; r < righe; r++) {
      const py = r * ch + ch * 0.5
      for (let b = 0; b < NB; b++) { minC[b] = cols; maxC[b] = -1 }

      for (let c = 0; c < cols; c++) {
        let I = 0, S = 0, codS = 0, vMax = 0, flusso = 0, nDom = 0.5, uDom = 0, soglD = 0.46

        for (let g = 0; g < MAX_GETTI; g++) {
          const G = getti[g]; if (!G.vivo) continue
          const t = gT[g]
          const i = g * cols + c
          const lat = py - gYU[g]
          // coordinate del getto: «lungo» dall'ugello verso il centro, «lat» di traverso
          const lungo = cLungo[i]

          // -- onda d'urto: arco che parte dall'ugello e attraversa lo schermo
          if (t > 10 && t < 520) {
            const rs = (t - 10) * 3.4 * scalaW
            const spes = 5 + t * 0.012
            const lim = rs + 3 * spes
            if (lungo > 0 && lungo < lim && lat < lim && lat > -lim) {
              const dist = Math.sqrt(lungo * lungo + lat * lat)
              const dd = (dist - rs) / spes
              if (dd > -3 && dd < 3) {
                const cos = lungo / (dist + 1e-3)
                const amp = Math.pow(1 - t / 520, 1.6) * (0.5 + 0.4 * G.forza) * liscio(0.2, 0.75, cos)
                // l'arco si rompe un po' lungo il suo sviluppo
                const rot = 0.55 + 0.9 * rumore(Math.atan2(lat, lungo) * 9 + G.seme, t * 0.01)
                const sv = Math.exp(-dd * dd) * amp * rot
                if (sv > S) {
                  S = sv
                  const q = lat / (lungo + 1e-3)
                  if (q > -0.42 && q < 0.42) codS = G.dir < 0 ? C_PAR_A : C_PAR_C
                  else if (lat < 0) codS = G.dir < 0 ? C_BARRA : C_ROVESCIA
                  else codS = G.dir < 0 ? C_ROVESCIA : C_BARRA
                }
              }
            }
          }

          // -- getto
          const largo = cLargo[i]
          if (largo < 0 || lat > gY[g] || lat < -gY[g]) continue
          const lc = lat - cOnda[i]
          const q = lc / largo
          const q2 = q * q
          if (q2 > 5.8) continue
          const sN = cS[i]

          // turbolenza coerente: vortici che crescono con la larghezza e scorrono via dall'ugello
          const n = fbm((lungo - t * 1.4) / 52, q * 1.5 + G.seme * 3.1)

          const bordo = Math.min(1, Math.abs(q) * 0.75 + sN * 0.55)
          // ai bordi e in fondo sopravvivono solo i grumi: il getto si sfrangia invece di sfumare in un tappeto
          const soglia = 0.55 * bordo - 0.1
          const turb = (0.55 + 0.9 * n) * liscio(soglia, soglia + 0.34, n)
          let v = Math.exp(-q2 * 1.5) * cBase[i] * turb * 1.05 + Math.exp(-q2 * 4) * cNucleo[i] * 1.45

          const u = gU[g]
          if (u > 0) {
            // l'ugello è chiuso: la nuvola si stacca dal bordo e scivola via
            v *= liscio(0, cw * 8, lungo - (t - CHIUSURA) * 1.2 + (n - 0.5) * cw * 9)
            // e si disfa: sopravvivono solo i grumi di rumore più densi
            v *= liscio(u * 0.6 - 0.05, u * 0.6 + 0.3, n)
          }
          I += v
          if (v > vMax) { vMax = v; flusso = lungo - t * 1.4; nDom = n; uDom = u }
        }

        // -- scelta del carattere: onda d'urto o gas
        if (S > 0.14 && S >= I * 1.4) {   // dentro il getto denso vince il gas
          metti(S > 0.7 ? 1 : S > 0.4 ? 2 : 3, c, codS)
        } else if (I > 0.045 && (I > (soglD = 0.36 + 0.4 * uDom) || hash((flusso / cw) | 0, r * 7 + 3) < Math.pow(I / soglD, 1.4))) {
          // sotto soglD (più alta nella coda) il gas si dirada con continuità: celle tenute a caso ma fisse nel gas che scorre (particelle, non sfarfallio)
          if (I > 1.05) I = 1.05
          // il carattere segue anche il rumore (non solo la densità): spezza le file di segni uguali
          const Ic = I + (nDom - 0.5) * 0.3 * (I < 0.5 ? I * 2 : 1)
          let k = 1 + (((Ic - 0.045) / 0.92) * 8.99) | 0
          if (k < 1) k = 1
          if (k > 9) k = 9
          const b = I > 0.8 ? 0 : I > 0.62 ? 1 : I > 0.45 ? 2 : I > 0.24 ? 3 : 4
          metti(b, c, R[k])
        } else if (conFondo && conF) {
          // -- fondo: pochissimi puntini fissi nel mondo, che scorrono col contraccolpo
          const h = hash(c - spCel, r)
          if (h < 0.016) metti(5, c, strisce ? C_TRATTINO : (h < 0.006 ? C_PUNTO : C_PICCOLO))
        }
      }

      // prima il fondo (spostato della frazione di cella, attenuato), poi il gas
      if (maxC[5] >= minC[5]) {
        cx.globalAlpha = Math.min(1, attivita * 0.85)
        scaricaRiga(py, spFraz, 5, 6)
        cx.globalAlpha = 1
      }
      scaricaRiga(py, 0, 0, 5)
    }
    sporco = true
    return true
  }

  function giro() {
    raf = 0
    if (fermato) return
    if (disegna(ora(), true)) raf = requestAnimationFrame(giro)
    else if (sporco) pulisci()
  }

  function colpo(lato: Lato, forza = 1, ugello?: { x: number; y: number }) {
    if (fermato || !cx) return
    if (cols === 0) ridimensiona()
    const f = Math.max(0, Math.min(1, Number.isFinite(forza) ? forza : 1))
    if (f <= 0) return
    const adesso = ora()
    // posto libero, altrimenti il getto più vecchio
    let k = -1, vecchio = Infinity
    for (let g = 0; g < MAX_GETTI; g++) {
      if (!getti[g].vivo) { k = g; break }
      if (getti[g].t0 < vecchio) { vecchio = getti[g].t0; k = g }
    }
    const G = getti[k]
    if (G.vivo && G.fondo) fondoBase += G.dir * G.forza * spostamento(adesso - G.t0)
    G.vivo = true; G.forza = f; G.seme = (semi = (semi + 1) % 97) * 1.37
    if (ugello && Number.isFinite(ugello.x) && Number.isFinite(ugello.y)) {
      // dall'ugello verso fuori: il gas va dalla parte del lato, la figura dall'altra
      G.dir = lato === 'dx' ? 1 : -1; G.xU = ugello.x; G.yU = ugello.y; G.k = 0.62; G.fondo = false
    } else {
      // dal bordo verso il centro
      G.dir = lato === 'dx' ? -1 : 1; G.xU = NaN; G.yU = NaN; G.k = 1; G.fondo = true
    }

    if (mq && mq.matches) {
      // meno movimento: un solo lampo fermo di 200 ms, niente ciclo
      for (let g = 0; g < MAX_GETTI; g++) if (g !== k) getti[g].vivo = false
      if (raf) { cancelAnimationFrame(raf); raf = 0 }
      G.t0 = adesso - 110
      misuraFont()
      disegna(adesso, false)
      clearTimeout(lampo)
      lampo = window.setTimeout(() => { G.vivo = false; pulisci() }, 200)
      return
    }
    G.t0 = adesso
    if (!raf) { misuraFont(); raf = requestAnimationFrame(giro) }
  }

  function spegni() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(lampo)
    for (let g = 0; g < MAX_GETTI; g++) getti[g].vivo = false
    fondoBase = 0
    if (cx && cols) pulisci()
  }

  function ferma() {
    fermato = true
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(lampo)
    for (let g = 0; g < MAX_GETTI; g++) getti[g].vivo = false
    if (cx && cols) pulisci()
    buf = []; cols = 0; righe = 0
  }

  ridimensiona()
  return { colpo, ridimensiona, ferma, pulisci: spegni }
}

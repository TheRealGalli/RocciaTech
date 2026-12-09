/* Il mondo come lo restituisce l'elmo: un hangar in prospettiva ricostruito in caratteri, su canvas 2D.
   Ogni cella della griglia lancia un raggio nella scena (pavimento a griglia, soffitto con luci, pareti a pannelli,
   portali, casse, l'unità alleata campionata da profilo.webp, un contatto schematico) e ne ricava una luminosità.
   La luminosità sceglie il carattere nella rampa; la profondità la decide la nebbia.
   Si disegna una riga intera per colore con fillText: al massimo cinque chiamate per riga. */
import { img, tratto } from '../roccia'

const RAMPA = ' .·:-=+*#%@'
const NR = RAMPA.length - 1
// colori dei livelli: scuro, medio, chiaro (rosso scuro → ambra spenta), poi accento ambra e contatto in rosso vivo
const COLORI = ['#5c1c13', '#8e3a1d', '#c0632c', '#f0a050', '#ff3b2f']

// misure della scena, in metri. L'occhio è a quota 0, il pavimento sotto di 1,7.
export const PAV = -1.7
const CIELO = 2.8, MURO = 4.6
const P0 = 10, PASSO = 14, PIN_X = 3.0, PIN_Y = 1.5, PSP = 0.5    // portali: primo, passo, luce interna, spessore
type Scatola = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; tipo: 0 | 1 } // 0 portale, 1 cassa
export const OSTACOLO: Scatola = { x0: 1.5, x1: 2.9, y0: PAV, y1: -0.45, z0: 45.3, z1: 46.7, tipo: 1 }
const CASSE: Scatola[] = [
  OSTACOLO,
  { x0: -4.6, x1: -3.6, y0: PAV, y1: -0.7, z0: 22, z1: 23.2, tipo: 1 },
  { x0: -4.6, x1: -3.9, y0: -0.7, y1: 0.1, z0: 22.2, z1: 22.9, tipo: 1 },
  { x0: 3.7, x1: 4.6, y0: PAV, y1: -0.9, z0: 58, z1: 59, tipo: 1 },
  { x0: -4.6, x1: -3.8, y0: PAV, y1: -1.0, z0: 74, z1: 75, tipo: 1 },
]
// unità alleata: cammina verso di te sulla corsia sinistra e si ferma; il contatto resta in fondo
export const ALL_X = -2.1
export const allZ = (t: number) => 78 - 28 * tratto(t, 0.34, 0.66)
export const CON_X = 0.9, CON_Z = 66

/** passi: quanta strada hai fatto a ogni punto dello scorrimento (rallenta durante la minaccia) */
const TAPPE: [number, number][] = [[0, 0], [0.24, 0], [0.4, 16], [0.62, 42], [0.7, 46], [0.8, 50], [0.93, 62], [1, 64]]
export function strada(t: number) {
  for (let i = 1; i < TAPPE.length; i++) {
    const [ta, za] = TAPPE[i - 1], [tb, zb] = TAPPE[i]
    if (t <= tb) return za + (zb - za) * tratto(t, ta, tb)
  }
  return TAPPE[TAPPE.length - 1][1]
}

export type Stato = { t: number; lx: number; ly: number; lato: number; ora: number; svela: number; dettaglio: number; contatto: boolean }
export type Riquadro = { vis: boolean; x: number; y: number; w: number; h: number; dist: number }
export type Uscita = { varco: Riquadro; ostacolo: Riquadro; alleato: Riquadro; contatto: Riquadro; da: [number, number]; a: [number, number]; rotta: number }

const nuovo = (): Riquadro => ({ vis: false, x: 0, y: 0, w: 0, h: 0, dist: 0 })
const frac = (v: number) => v - Math.floor(v)
const hash = (i: number, j: number, n: number) => (((i * 73856093) ^ (j * 19349663) ^ (n * 83492791)) >>> 0) % 1000 / 1000

export class Mondo {
  private ctx: CanvasRenderingContext2D
  W = 0; H = 0; cols = 0; rows = 0
  private cw = 0; private lh = 0; private x0 = 0; private fs = 0
  private tx = 1; private ty = 1
  private righe: string[][] = [[], [], [], [], []]
  // unità alleata campionata
  private aW = 0; private aH = 0; private aB: Float32Array | null = null; private aw = 1; private ah = 1.85
  // fotogramma corrente (camera)
  private cx = 0; private cy = 0; private cz = 0; private sy = 0; private cyw = 1; private sp = 0; private cp = 1

  constructor(private tela: HTMLCanvasElement, private piccolo: boolean, private dprMax: number) {
    this.ctx = tela.getContext('2d', { alpha: true })!
  }

  dimensiona(W: number, H: number) {
    if (W < 10 || H < 10) return
    this.W = W; this.H = H
    const dpr = Math.min(devicePixelRatio || 1, this.dprMax)
    this.tela.width = Math.round(W * dpr); this.tela.height = Math.round(H * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const verticale = H > W
    // griglia limitata: circa 90×45 su schermo grande, 48×60 su telefono in verticale
    this.cols = verticale ? 48 : Math.round(Math.min(96, Math.max(56, W / 15)))
    const cw = W / this.cols
    this.rows = Math.min(verticale ? 60 : 46, Math.max(20, Math.floor(H / (cw * 1.35))))
    this.lh = H / this.rows
    // corpo del carattere: la larghezza della cella decide, ma senza superare l'altezza della riga
    this.ctx.font = `500 100px "JetBrains Mono", ui-monospace, monospace`
    const m = this.ctx.measureText('M').width || 60
    this.fs = Math.min(cw * 100 / m, this.lh * 1.25)
    this.ctx.font = `500 ${this.fs.toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`
    this.cw = this.ctx.measureText('M').width || cw
    this.x0 = (W - this.cols * this.cw) / 2
    // campo visivo: in orizzontale ±32° circa in altezza
    const a = W / H
    // in verticale si allarga un poco il campo in altezza, mantenendo i pixel quadrati
    this.ty = a >= 1 ? 0.62 : 0.62 + (1 - a) * 0.6; this.tx = this.ty * a
  }

  /** campiona profilo.webp in una griglia di luminosità con il contorno acceso */
  async carica() {
    const im = new Image(); im.decoding = 'async'; im.src = img('profilo')
    await im.decode()
    const SW = 72, SH = 96
    const c = document.createElement('canvas'); c.width = SW; c.height = SH
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(im, 0, 0, SW, SH)
    const d = g.getImageData(0, 0, SW, SH).data
    let x0 = SW, x1 = 0, y0 = SH, y1 = 0
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (d[(y * SW + x) * 4 + 3] > 80) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    }
    if (x1 <= x0 || y1 <= y0) return
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1
    const B = new Float32Array(bw * bh)
    const al = (x: number, y: number) => (x < 0 || y < 0 || x >= SW || y >= SH) ? 0 : d[(y * SW + x) * 4 + 3]
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const sx = x + x0, sy = y + y0, k = (sy * SW + sx) * 4
      if (d[k + 3] < 100) { B[y * bw + x] = -1; continue }
      const lum = (d[k] * 0.3 + d[k + 1] * 0.55 + d[k + 2] * 0.15) / 255
      const bordo = al(sx - 1, sy) < 100 || al(sx + 1, sy) < 100 || al(sx, sy - 1) < 100 || al(sx, sy + 1) < 100
      B[y * bw + x] = bordo ? 1 : Math.min(0.9, 0.3 + lum * 1.6)    // l'armatura è scura: si alza e si accende il contorno
    }
    this.aW = bw; this.aH = bh; this.aB = B; this.aw = this.ah * bw / bh
  }

  /** proietta un punto del mondo sullo schermo (px), o null se è dietro */
  private proietta(x: number, y: number, z: number): [number, number] | null {
    const px = x - this.cx, py = y - this.cy, pz = z - this.cz
    const x1 = px * this.cyw - pz * this.sy, z1 = px * this.sy + pz * this.cyw
    const y2 = py * this.cp - z1 * this.sp, z2 = py * this.sp + z1 * this.cp
    if (z2 < 0.4) return null
    return [(x1 / (z2 * this.tx) + 1) / 2 * this.W, (1 - y2 / (z2 * this.ty)) / 2 * this.H]
  }
  private riquadro(r: Riquadro, pts: number[][], dist: number) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
    for (const p of pts) {
      const q = this.proietta(p[0], p[1], p[2]); if (!q) { r.vis = false; return }
      if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]
    }
    r.vis = c > 8 && a < this.W - 8 && d > 8 && b < this.H - 8 && dist > 0.8
    r.x = a; r.y = b; r.w = c - a; r.h = d - b; r.dist = dist
  }

  disegna(s: Stato, out: Uscita) {
    const { cols, rows } = this
    if (!cols) return
    const z = strada(s.t)
    const fase = z / 1.6 * Math.PI                       // un passo ogni 0,8 m: dondolio e beccheggio
    const sway = Math.sin(fase) * 0.035
    this.cx = s.lato + sway; this.cy = Math.abs(Math.sin(fase)) * 0.06 - 0.03; this.cz = z
    const yaw = s.lx * 0.32 + sway * 0.4, pit = -s.ly * 0.14
    this.sy = Math.sin(yaw); this.cyw = Math.cos(yaw); this.sp = Math.sin(pit); this.cp = Math.cos(pit)
    const { cx, cy, cz, sy, cyw, sp, cp, tx, ty } = this
    const az = allZ(s.t), aTop = PAV + this.ah + Math.abs(Math.sin(az * 2)) * 0.04, aL = ALL_X - this.aw / 2
    const n = Math.floor(s.ora / 66)                     // il rumore di ricostruzione cambia 15 volte al secondo
    const rumore = 0.004 + 0.1 * (1 - s.dettaglio)
    const livelli = 3 + Math.round(8 * s.dettaglio)
    const grezzo = s.dettaglio < 0.45
    const scritte = s.svela >= 1 ? rows : Math.floor(s.svela * (rows + 1))

    // portali vicini: tre scatole ciascuno (due montanti e l'architrave)
    const sc: Scatola[] = []
    const k0 = Math.max(0, Math.floor((cz - P0) / PASSO))
    for (let k = k0; k < k0 + 6; k++) {
      const pz = P0 + PASSO * k
      if (pz + PSP < cz + 0.2) continue
      sc.push({ x0: -MURO, x1: -PIN_X, y0: PAV, y1: CIELO, z0: pz, z1: pz + PSP, tipo: 0 },
        { x0: PIN_X, x1: MURO, y0: PAV, y1: CIELO, z0: pz, z1: pz + PSP, tipo: 0 },
        { x0: -PIN_X, x1: PIN_X, y0: PIN_Y, y1: CIELO, z0: pz, z1: pz + PSP, tipo: 0 })
    }
    for (const c of CASSE) if (c.z1 > cz + 0.2 && c.z0 < cz + 80) sc.push(c)

    const R = this.righe
    for (let j = 0; j < rows; j++) {
      let l0 = '', l1 = '', l2 = '', l3 = '', l4 = ''
      let p0 = false, p1 = false, p2 = false, p3 = false, p4 = false
      if (j <= scritte) {
        const scansione = j === scritte && s.svela < 1
        for (let i = 0; i < cols; i++) {
          // cella rappresentativa: nella fase grezza si campiona a blocchi 2×2
          const ii = grezzo ? i - (i & 1) : i, jj = grezzo ? j - (j & 1) : j
          const nx = ((this.x0 + (ii + 0.5) * this.cw) / this.W) * 2 - 1
          const ny = 1 - ((jj + 0.5) * this.lh / this.H) * 2
          let dx = nx * tx, dy = ny * ty, dz = 1
          // inclinazione e poi rotazione dello sguardo
          const y1 = dy * cp + dz * sp, z1 = -dy * sp + dz * cp
          dy = y1; dx = dx * cyw + z1 * sy; dz = -nx * tx * sy + z1 * cyw
          let best = 1e9, b = 0, kind = 0
          // pavimento a griglia con la linea di mezzeria
          if (dy < -1e-4) {
            const tt = (PAV - cy) / dy
            if (tt < best) {
              best = tt; const x = cx + dx * tt, zz = cz + dz * tt, w = 0.04 + tt * 0.007
              const gx = Math.abs(frac(x / 1.5 + 0.5) - 0.5) * 1.5, gz = Math.abs(frac(zz / 1.5 + 0.5) - 0.5) * 1.5
              b = gx < w || gz < w ? 0.72 : 0.13
              if (Math.abs(x) < 0.07 + tt * 0.004 && frac(zz / 3) < 0.5) { b = 0.95; kind = 1 }
            }
          }
          // soffitto: travi e una fila di luci
          if (dy > 1e-4) {
            const tt = (CIELO - cy) / dy
            if (tt < best) {
              best = tt; const x = cx + dx * tt, zz = cz + dz * tt, u = frac(zz / 7)
              b = Math.abs(x) < 0.4 && u > 0.15 && u < 0.7 ? 0.9 : u < 0.05 ? 0.5 : Math.abs(Math.abs(x) - 2.2) < 0.08 ? 0.35 : 0.08
            }
          }
          // pareti a pannelli, con una luce di cortesia in basso
          if (Math.abs(dx) > 1e-4) {
            const tt = ((dx > 0 ? MURO : -MURO) - cx) / dx
            if (tt < best) {
              best = tt; const y = cy + dy * tt, zz = cz + dz * tt, u = frac(zz / 3.5)
              b = u < 0.035 ? 0.55 : Math.abs(y - 0.4) < 0.05 ? 0.45 : 0.15 + hash(Math.floor(zz / 3.5), dx > 0 ? 1 : 2, 0) * 0.08
              if (Math.abs(y + 1.25) < 0.08 && u > 0.45 && u < 0.55) { b = 1; kind = 1 }
            }
          }
          // portali e casse
          const idx = 1 / dx, idy = 1 / dy, idz = 1 / dz
          for (let q = 0; q < sc.length; q++) {
            const c = sc[q]
            let ta = (c.x0 - cx) * idx, tb = (c.x1 - cx) * idx
            if (ta > tb) { const w = ta; ta = tb; tb = w }
            let tmin = ta, tmax = tb, ax = 0
            ta = (c.y0 - cy) * idy; tb = (c.y1 - cy) * idy
            if (ta > tb) { const w = ta; ta = tb; tb = w }
            if (ta > tmin) { tmin = ta; ax = 1 } if (tb < tmax) tmax = tb
            ta = (c.z0 - cz) * idz; tb = (c.z1 - cz) * idz
            if (ta > tb) { const w = ta; ta = tb; tb = w }
            if (ta > tmin) { tmin = ta; ax = 2 } if (tb < tmax) tmax = tb
            if (!(tmax >= tmin) || !(tmin > 0.05) || !(tmin < best)) continue   // scritto così scarta anche i NaN
            best = tmin; kind = 0
            const x = cx + dx * tmin, y = cy + dy * tmin, zz = cz + dz * tmin, ew = 0.05 + tmin * 0.006
            const e = ax === 0 ? Math.min(zz - c.z0, c.z1 - zz, y - c.y0, c.y1 - y)
              : ax === 1 ? Math.min(x - c.x0, c.x1 - x, zz - c.z0, c.z1 - zz)
                : Math.min(x - c.x0, c.x1 - x, y - c.y0, c.y1 - y)
            if (e < ew) b = 0.95
            else if (ax === 2) {
              if (c.tipo === 1) {
                const u = (x - c.x0) / (c.x1 - c.x0), v = (y - c.y0) / (c.y1 - c.y0)
                b = Math.abs(u - v) < 0.06 || Math.abs(u + v - 1) < 0.06 ? 0.8 : 0.42
              } else {
                b = frac((x + y) * 1.2) < 0.5 ? 0.52 : 0.38
                if (Math.abs(x) < 0.45 && Math.abs(y - 2.15) < 0.14) { b = 1; kind = 1 }   // spia sopra il varco
              }
            } else b = ax === 1 ? 0.62 : 0.3
          }
          // unità alleata (un piano rivolto verso di te)
          if (this.aB && dz > 0) {
            const tt = (az - cz) / dz
            if (tt > 0.3 && tt < best) {
              const u = (cx + dx * tt - aL) / this.aw, v = (aTop - (cy + dy * tt)) / this.ah
              if (u >= 0 && u < 1 && v >= 0 && v < 1) {
                const a = this.aB[Math.floor(v * this.aH) * this.aW + Math.floor(u * this.aW)]
                if (a >= 0) { best = tt; b = a; kind = a > 0.97 ? 1 : 0 }
              }
            }
          }
          // contatto schematico: una sagoma, niente di più
          if (s.contatto && dz > 0) {
            const tt = (CON_Z - cz) / dz
            if (tt > 0.3 && tt < best) {
              const x = cx + dx * tt - CON_X, yr = cy + dy * tt - PAV
              const dentro = (x * x + (yr - 1.62) * (yr - 1.62) < 0.03)
                || (Math.abs(x) < 0.28 && yr > 0.85 && yr < 1.45)
                || (Math.abs(Math.abs(x) - 0.13) < 0.1 && yr >= 0 && yr <= 0.85)
                || (Math.abs(Math.abs(x) - 0.37) < 0.07 && yr > 0.8 && yr < 1.42)
              if (dentro) { best = tt; b = 1; kind = 2 }
            }
          }
          // nebbia: la profondità è la densità dei caratteri
          if (kind !== 2) b *= best > 85 ? 0 : 1 / (1 + (best * 0.045) * (best * 0.045))
          const r = hash(i, j, n)
          if (r < rumore) b = (r / rumore) * 0.5
          let ci = b < 0.035 ? 0 : Math.max(1, Math.round(Math.round(Math.min(1, b) * (livelli - 1)) / (livelli - 1) * NR))
          if (kind === 2 && ci < 7) ci = (n + i) & 1 ? 9 : 8
          const ch = RAMPA[ci]
          if (ci === 0) { l0 += ' '; l1 += ' '; l2 += ' '; l3 += ' '; l4 += ' '; continue }
          const strato = scansione ? 3 : kind === 2 ? 4 : kind === 1 ? 3 : ci <= 3 ? 0 : ci <= 6 ? 1 : 2
          l0 += strato === 0 ? ch : ' '; l1 += strato === 1 ? ch : ' '; l2 += strato === 2 ? ch : ' '
          l3 += strato === 3 ? ch : ' '; l4 += strato === 4 ? ch : ' '
          if (strato === 0) p0 = true; else if (strato === 1) p1 = true; else if (strato === 2) p2 = true; else if (strato === 3) p3 = true; else p4 = true
        }
      }
      R[0][j] = p0 ? l0 : ''; R[1][j] = p1 ? l1 : ''; R[2][j] = p2 ? l2 : ''; R[3][j] = p3 ? l3 : ''; R[4][j] = p4 ? l4 : ''
    }

    const g = this.ctx
    g.clearRect(0, 0, this.W, this.H)
    g.textBaseline = 'top'
    const oy = (this.lh - this.fs) / 2
    for (let l = 0; l < 5; l++) {
      g.fillStyle = COLORI[l]
      const L = R[l]
      for (let j = 0; j < rows; j++) if (L[j]) g.fillText(L[j], this.x0, j * this.lh + oy)
    }

    // dove stanno le cose sullo schermo, per i riquadri dell'interfaccia
    const pz = P0 + PASSO * Math.max(0, Math.ceil((cz + 8 - P0) / PASSO))
    this.riquadro(out.varco, [[-PIN_X, PAV, pz], [PIN_X, PAV, pz], [-PIN_X, PIN_Y, pz], [PIN_X, PIN_Y, pz]], pz - cz)
    const o = OSTACOLO
    this.riquadro(out.ostacolo, [[o.x0, o.y0, o.z0], [o.x1, o.y0, o.z0], [o.x0, o.y1, o.z0], [o.x1, o.y1, o.z0], [o.x0, o.y1, o.z1], [o.x1, o.y1, o.z1]], o.z0 - cz)
    this.riquadro(out.alleato, [[aL, PAV, az], [aL + this.aw, aTop, az]], az - cz)
    this.riquadro(out.contatto, [[CON_X - 0.5, PAV, CON_Z], [CON_X + 0.5, PAV + 1.85, CON_Z]], CON_Z - cz)
    // linea di mira: dal contatto al punto dove eri (petto, un passo avanti); dopo lo scarto ti passa accanto
    const da = this.proietta(CON_X, PAV + 1.25, CON_Z), a = this.proietta(0, cy - 0.55, cz + 1.3)
    if (da) out.da = da
    if (a) out.a = a
    out.rotta = 20 + yaw * 57.2958
  }

  static uscita(): Uscita {
    return { varco: nuovo(), ostacolo: nuovo(), alleato: nuovo(), contatto: nuovo(), da: [0, 0], a: [0, 0], rotta: 20 }
  }
}

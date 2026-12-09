/* hudc-vira: trasforma una foto scontornata in «ripresa da visiera», una volta sola, fuori dal fotogramma.
   - esposizione automatica: la luminanza dei pixel pieni viene stirata fra il 2° e il 98° percentile;
   - contrasto alto a S, poi una scala di colore unica: nero → rosso visiera → ambra → bianco caldo;
   - distorsione a barile leggera, attorno al centro dell'immagine (i bordi si piegano verso l'interno).
   Il lavoro si spezza in blocchi di righe e cede il passo ogni ~8 ms, così lo scorrimento non scatta.
   Restituisce un URL blob (webp o png) già decodificato, da mettere in <img src>, oppure null se il canvas non si può leggere. */

// le ombre non scendono al nero pieno: l'armatura è scura e senza questo sollevamento, ingrandita, diventava una macchia
const TAPPE: [number, [number, number, number]][] = [
  [0, [9, 2, 2]], [0.22, [70, 8, 6]], [0.48, [195, 28, 20]], [0.7, [255, 82, 46]], [0.87, [255, 162, 88]], [1, [255, 236, 208]],
]
const SCALA = (() => {
  const s = new Uint8ClampedArray(256 * 3)
  for (let i = 0; i < 256; i++) {
    const v = i / 255
    let k = 0; while (k < TAPPE.length - 2 && v > TAPPE[k + 1][0]) k++
    const [a, ca] = TAPPE[k], [b, cb] = TAPPE[k + 1], f = (v - a) / (b - a)
    for (let c = 0; c < 3; c++) s[i * 3 + c] = ca[c] + (cb[c] - ca[c]) * f
  }
  return s
})()

const pausa = () => new Promise<void>(r => setTimeout(r, 0))

// bordo (0..0,5): frazione del lato su cui la foto sfuma verso il trasparente (per le foto piene fino ai bordi):
// cotta qui una volta sola, invece di una maschera CSS ricomposta a ogni fotogramma
export async function vira(src: string, lato: number, barile: number, bordo = 0): Promise<string | null> {
  try {
    const im = new Image(); im.decoding = 'async'; im.src = src
    await im.decode()
    const k = Math.min(1, lato / Math.max(im.naturalWidth, im.naturalHeight))
    const W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k), N = W * H
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const cx = c.getContext('2d', { willReadFrequently: true }); if (!cx) return null
    cx.drawImage(im, 0, 0, W, H)
    const dati = cx.getImageData(0, 0, W, H), d = dati.data

    // luminanza e alfa separate; istogramma dei soli pixel pieni
    const lum = new Float32Array(N), alfa = new Uint8Array(N), isto = new Uint32Array(256)
    let pieni = 0, t0 = performance.now()
    // anche questo passaggio cede il passo (a CPU lenta, tutto d'un fiato, era un fotogramma lungo)
    for (let y = 0; y < H; y++) {
      for (let i = y * W, f = i + W; i < f; i++) {
        const j = i * 4, a = d[j + 3]
        const l = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]
        lum[i] = l; alfa[i] = a
        if (a > 160) { isto[l | 0]++; pieni++ }
      }
      if (performance.now() - t0 > 8) { await pausa(); t0 = performance.now() }
    }
    const percentile = (p: number) => { let s = 0; for (let i = 0; i < 256; i++) { s += isto[i]; if (s >= pieni * p) return i } return 255 }
    const lo = percentile(0.02), hi = Math.max(lo + 8, percentile(0.98))

    // ricampionamento con barile + scala di colore
    const fuori = new Uint8ClampedArray(N * 4), cx0 = (W - 1) / 2, cy0 = (H - 1) / 2, R2 = cx0 * cx0 + cy0 * cy0
    t0 = performance.now()
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - cx0, dy = y - cy0, f = 1 + barile * (dx * dx + dy * dy) / R2
        const sx = cx0 + dx * f, sy = cy0 + dy * f, o = (y * W + x) * 4
        if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) continue
        // bilineare su luminanza e alfa
        const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(x0 + 1, W - 1), y1 = Math.min(y0 + 1, H - 1), fx = sx - x0, fy = sy - y0
        const i00 = y0 * W + x0, i10 = y0 * W + x1, i01 = y1 * W + x0, i11 = y1 * W + x1
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy
        const a = alfa[i00] * w00 + alfa[i10] * w10 + alfa[i01] * w01 + alfa[i11] * w11
        if (a < 2) continue
        let v = (lum[i00] * w00 + lum[i10] * w10 + lum[i01] * w01 + lum[i11] * w11 - lo) / (hi - lo)
        v = v < 0 ? 0 : v > 1 ? 1 : v
        v = 0.35 * v + 0.65 * v * v * (3 - 2 * v)          // contrasto a S
        v = Math.pow(v, 0.78)                               // mezzitoni più aperti
        const q = (v * 255 | 0) * 3
        let al = a
        if (bordo > 0) {
          const ex = Math.min(x, W - 1 - x) / (W * bordo), ey = Math.min(y, H - 1 - y) / (H * bordo)
          if (ex < 1 || ey < 1) { const u = Math.min(1, ex) * Math.min(1, ey); al *= u * u * (3 - 2 * u) }
        }
        fuori[o] = SCALA[q]; fuori[o + 1] = SCALA[q + 1]; fuori[o + 2] = SCALA[q + 2]; fuori[o + 3] = al
      }
      if (performance.now() - t0 > 8) { await pausa(); t0 = performance.now() }
    }
    cx.putImageData(new ImageData(fuori, W, H), 0, 0)
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/webp', 0.9))
    if (!blob) return null
    const u = URL.createObjectURL(blob)
    // decodifica in anticipo: quando l'<img> cambia src, la foto virata è già pronta e non lascia un fotogramma vuoto
    try { const p = new Image(); p.src = u; await p.decode() } catch { /* si decodificherà nell'<img> */ }
    return u
  } catch {
    return null                                        // immagine non leggibile: resta la foto con il filtro CSS di riserva
  }
}

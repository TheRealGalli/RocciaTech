import { useEffect, useRef } from 'react'
import './ascii.css'

/* Un pezzo scontornato che compare come arte ASCII (scansione dall'alto), sfarfalla un attimo e poi si risolve nella foto vera.
   La tela non si ridisegna mai tutta: ogni riga ha uno stato e si ritocca solo quando cambia, così sul telefono costa poco. */
const RAMPA = ' .·:-=+*1R#E%0@'                          // dal vuoto al pieno; 0 = cella trasparente
const PASSO = { x: 7, y: 9 }                             // cella in px CSS
const T_ENTRA = 0.55, T_SOSTA = 0.4, T_FOTO = 0.65       // secondi: scansione ASCII, pausa, scansione della foto
const SPORCO = -2, VUOTO = -1, VELO = 0, PIENO = 1, FRONTE = 2

export default function Ascii({ src, alt = '', className, proporzione = 1 }: { src: string; alt?: string; className?: string; proporzione?: number }) {
  const scatola = useRef<HTMLDivElement>(null), foto = useRef<HTMLImageElement>(null), tela = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return     // ci pensa il CSS: foto subito, tela spenta
    const s = scatola.current!, im = foto.current!, c = tela.current!, cx = c.getContext('2d')!
    const prova = document.createElement('canvas'), px = prova.getContext('2d', { willReadFrequently: true })!
    let id = 0, t0 = 0, vista = false, colore = '#FF6A1A', tColore = -1e9, tSfarf = 0, taglio = -1
    let col = 0, rig = 0, cw = 0, ch = 0, r0 = 0, r1 = -1               // griglia, in pixel di tela; r0..r1 = righe non vuote
    let base = new Uint8Array(0), ora = new Uint8Array(0), luce = new Float32Array(0), stato = new Int8Array(0)
    const mossi: number[] = []                                            // celle cambiate dall'ultimo sfarfallio

    // --- griglia: la foto rimpicciolita a una cella per pixel, poi un carattere per luminosità × alpha
    const misura = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr)
      if (!W || !H || !im.complete || !im.naturalWidth) return
      c.width = W; c.height = H
      col = Math.max(1, Math.round(W / (PASSO.x * dpr))); rig = Math.max(1, Math.round(H / (PASSO.y * dpr))); cw = W / col; ch = H / rig
      cx.font = `500 ${ch.toFixed(2)}px "JetBrains Mono",ui-monospace,monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle'
      const k = Math.min(W / im.naturalWidth, H / im.naturalHeight), fw = im.naturalWidth * k, fh = im.naturalHeight * k   // come object-fit: contain
      prova.width = col; prova.height = rig; px.imageSmoothingQuality = 'high'
      let d: Uint8ClampedArray
      try { px.drawImage(im, (W - fw) / 2 / cw, (H - fh) / 2 / ch, fw / cw, fh / ch); d = px.getImageData(0, 0, col, rig).data }
      catch { col = 0; im.style.clipPath = 'none'; return }               // immagine non leggibile: resta la foto e basta
      const n = col * rig; let max = 0.001
      base = new Uint8Array(n); luce = new Float32Array(n); stato = new Int8Array(rig).fill(VUOTO); mossi.length = 0; taglio = -1
      for (let i = 0; i < n; i++) {
        const a = d[i * 4 + 3] / 255
        luce[i] = a < 0.12 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 * a
        if (luce[i] > max) max = luce[i]
      }
      r0 = rig; r1 = -1
      for (let i = 0; i < n; i++) {
        if (luce[i] < 0) { luce[i] = 0; continue }
        const v = luce[i] = Math.pow(luce[i] / max, 0.7), r = (i / col) | 0
        base[i] = 1 + Math.round(v * (RAMPA.length - 2))                  // mai lo spazio: la sagoma si deve leggere
        if (r < r0) r0 = r
        r1 = r
      }
      ora = base.slice()
      if (vista) quadro(performance.now())
    }

    // --- disegno: un carattere, una cella, una riga
    const segno = (i: number, m: number) => {
      const k = ora[i]; if (!k) return
      const x = (i % col + 0.5) * cw, y = (((i / col) | 0) + 0.5) * ch, v = luce[i]
      cx.fillStyle = colore; cx.globalAlpha = m === VELO ? 0.08 + 0.04 * v : m === PIENO ? 0.34 + 0.66 * v : 1
      cx.fillText(RAMPA[k], x, y)
      if (m === FRONTE) { cx.fillStyle = '#fff'; cx.globalAlpha = 0.3 + 0.4 * v; cx.fillText(RAMPA[k], x, y) }   // il fronte: stesso colore, schiarito
    }
    const riga = (r: number, m: number) => {
      const y = Math.round(r * ch)
      cx.clearRect(0, y, c.width, Math.round((r + 1) * ch) - y)
      if (m !== VUOTO) for (let i = r * col, f = i + col; i < f; i++) segno(i, m)
    }
    const ritocca = (i: number) => {
      const r = (i / col) | 0, q = i % col; if (stato[r] < 0) return
      const x = Math.round(q * cw), y = Math.round(r * ch)
      cx.clearRect(x, y, Math.round((q + 1) * cw) - x, Math.round((r + 1) * ch) - y)
      segno(i, stato[r])
    }
    // --- cosa deve mostrare la riga r dopo t secondi
    const modo = (r: number, t: number) => {
      const n = r1 - r0 + 1
      if (t < T_ENTRA) { const f = r0 + Math.floor(t / T_ENTRA * n); return r < f ? PIENO : r === f ? FRONTE : VUOTO }
      if (t < T_ENTRA + T_SOSTA) return PIENO
      const f = r0 + Math.floor((t - T_ENTRA - T_SOSTA) / T_FOTO * n)
      return r < f ? VELO : r === f ? FRONTE : PIENO
    }

    const quadro = (adesso: number) => {
      if (!col) return
      const t = (adesso - t0) / 1000, n = r1 - r0 + 1
      if (adesso - tColore > 300) {                                        // --brace cambia con la fragranza: si rilegge ogni tanto
        tColore = adesso
        const nuovo = getComputedStyle(s).getPropertyValue('--brace').trim() || '#FF6A1A'
        if (nuovo !== colore) { colore = nuovo; stato.fill(SPORCO) }
      }
      for (let r = r0; r <= r1; r++) { const m = modo(r, t); if (stato[r] !== m) { stato[r] = m; riga(r, m) } }
      // --- la foto si scopre dall'alto, fino alla riga del fronte
      const tf = (t - T_ENTRA - T_SOSTA) / T_FOTO
      const tg = tf <= 0 ? 100 : tf >= 1 ? 0 : 100 - Math.round((r0 + Math.floor(tf * n)) * ch) / c.height * 100
      if (tg !== taglio) { taglio = tg; im.style.clipPath = tg ? `inset(0 0 ${tg.toFixed(2)}% 0)` : 'none' }
      // --- sfarfallio: qualche carattere cambia a caso, e al giro dopo torna com'era; a foto rivelata va più piano
      const fine = tf >= 1
      if (adesso - tSfarf > (fine ? 170 : 80)) {
        tSfarf = adesso
        for (const i of mossi) { ora[i] = base[i]; ritocca(i) }
        mossi.length = 0
        for (let j = Math.ceil(col * rig * (fine ? 0.008 : 0.02)); j > 0; j--) {
          const i = (Math.random() * col * rig) | 0, m = stato[(i / col) | 0]
          if (!base[i] || (m !== PIENO && m !== VELO)) continue
          ora[i] = 1 + ((Math.random() * (RAMPA.length - 1)) | 0); mossi.push(i); ritocca(i)
        }
      }
    }
    const giro = (adesso: number) => { id = requestAnimationFrame(giro); quadro(adesso) }

    // --- entra in vista: parte la sequenza; esce del tutto: torna com'era e si ferma
    const io = new IntersectionObserver(([e]) => {
      if (e.intersectionRatio >= 0.35 && !vista) { vista = true; t0 = performance.now(); id = requestAnimationFrame(giro) }
      else if (!e.isIntersecting && vista) {
        vista = false; cancelAnimationFrame(id)
        cx.clearRect(0, 0, c.width, c.height); stato.fill(VUOTO); ora.set(base); mossi.length = 0; taglio = -1; im.style.clipPath = ''
      }
    }, { threshold: [0, 0.35] })
    const ro = new ResizeObserver(misura)
    const carica = () => { t0 = performance.now(); misura() }            // foto arrivata dopo: la sequenza parte da qui
    im.addEventListener('load', carica)
    io.observe(s); ro.observe(s)
    document.fonts?.load('500 12px "JetBrains Mono"').then(() => stato.fill(SPORCO), () => {})   // col font giusto si ridisegna
    return () => { cancelAnimationFrame(id); io.disconnect(); ro.disconnect(); im.removeEventListener('load', carica); im.style.clipPath = '' }
  }, [src])

  return (
    <div className={className ? `ascii ${className}` : 'ascii'} ref={scatola} style={{ aspectRatio: proporzione }}>
      <img ref={foto} src={src} alt={alt} decoding="async" draggable={false} />
      <canvas ref={tela} aria-hidden="true" />
    </div>
  )
}

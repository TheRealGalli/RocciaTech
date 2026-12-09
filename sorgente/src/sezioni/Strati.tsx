import { useEffect, useRef, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, img, fermo, tocco, lim } from '../roccia'
import './strati.css'

/* Strati: i due strati di grafene. Scena ferma di circa 360vh (260vh su telefono).
   Tempo 1 (t 0–0.30): la tuta al centro, GRAFENE enorme la attraversa, il testo della tuta entra riga per riga.
   Tempo 2 (t 0.30–0.71): la figura si sposta a sinistra e una linea ambra la scansiona dall'alto in basso.
                          Sopra la linea c'è già l'armatura (`fronte`), sotto c'è ancora la tuta; attorno alla linea
                          le due foto diventano caratteri: la tuta si disfa, i caratteri si ricompongono nell'armatura.
                          Dall'altro lato «SEMBRA FERRO.» si barra e si spegne, «È GRAFENE.» si accende in ambra.
   Tempo 3 (t 0.64–0.96): lo zoom stringe sul petto, tre qualità si accendono e una linea ambra percorre la sede esagonale.
   Le fasi diventano variabili CSS sul nodo della sezione: nessun setState durante lo scorrimento. */

// righe della tuta: ognuna entra da sotto la sua maschera (indice → ritardo, in CSS)
const RIGHE_TUTA = [
  'Dentro, vene superconduttrici tenute al freddo.',
  'Le avvolge un aerogel di grafene.',
  'Si caricano piano. Si scaricano in un istante, nei palmi.',
  'Ogni colpo preso aggiunge qualcosa.',
]
const QUALITA = ['Sottili', 'Leggere', 'Più dure dell’acciaio']

/* Allineamento di `fronte` su `tuta` (entrambe 864×1152, misurate sull'alfa):
   piedi a y 1100 (tuta) e 1121 (fronte), spalle a y 248 e 236, centro spalle a x 448 per tutte e due.
   Quindi l'armatura si rimpicciolisce di 0,963 attorno ai piedi (448, 1121) e sale di 21 px:
   piedi e spalle cadono sulla stessa riga della tuta. Lo stesso conto vale in CSS (.st-arm) e nella tela. */
const FW = 864, FH = 1152, S = 0.963, OX = 448, OY = 1121, SU = 21

// cornice esterna della sede esagonale nella foto `fronte` (coordinate 864×1152, misurata su un ingrandimento)
const SEDE = '381,282 419,281 431,306 410,346 371,347 360,309'

// scansione: la linea va da SY0 a SY1 (in % dell'altezza del palco); SB = semi-fascia di dissolvenza delle foto
const SY0 = -4, SY1 = 104, SB = 6
const RAMPA = ' .·:-=+*x#%@'           // dal vuoto al pieno; l'indice 0 non si usa mai: la sagoma si deve leggere
const MAX_CELLE = 9000
const AMBRA = '#F28C28', OSSO = '#E9E2D9', BRACE = '#FFD9A8'

const v = (o: Record<string, string | number>) => o as CSSProperties

/* Trama esagonale finissima (il reticolo del grafene): un pattern SVG, niente canvas. */
function Trama() {
  return (
    <div className="st-trama" aria-hidden="true">
      <svg width="100%" height="100%">
        <defs>
          {/* tassello a esagoni con la punta in alto, raggio 10: si ripete senza cuciture */}
          <pattern id="st-esagoni" width="17.32" height="30" patternUnits="userSpaceOnUse">
            <path d="M8.66 0 L17.32 5 L17.32 15 L8.66 20 L0 15 L0 5 Z M8.66 20 L8.66 30" fill="none" stroke="#F28C28" strokeWidth=".6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#st-esagoni)" />
      </svg>
    </div>
  )
}

/* Testi: usati sia nella scena animata sia nella versione ferma (meno movimento). */
function TestoTuta() {
  return (
    <>
      <span className="eyebrow">Primo strato · Tuta</span>
      <h2 className="st-titolo">
        <span className="st-riga" style={v({ '--i': 0 })}><span>Una tuta</span></span>
        <span className="st-riga" style={v({ '--i': 1 })}><span>di grafene.</span></span>
      </h2>
      <p className="st-righe">
        {RIGHE_TUTA.map((r, i) => (
          <span className="st-riga" key={r} style={v({ '--i': i + 2 })}><span>{r}</span></span>
        ))}
      </p>
      <ul className="st-etichette">
        <li className="st-riga" style={v({ '--i': 6 })}><span>Sensori cuciti nella trama</span></li>
        <li className="st-riga" style={v({ '--i': 7 })}><span>Negli snodi lavora lei</span></li>
      </ul>
    </>
  )
}

function TestoPlacche() {
  return (
    <>
      <span className="eyebrow st-entra">Secondo strato · Placche</span>
      <h3 className="st-gran">
        <span className="st-ferro">Sembra ferro.</span>
        <span className="st-graf">È grafene.</span>
      </h3>
      <p className="st-nota">Giunzioni tagliate a macchina. Addosso, quasi non si sentono.</p>
      <ol className="st-qualita">
        {QUALITA.map((q, i) => (
          <li key={q} style={v({ '--i': i })}><b>0{i + 1}</b><span>{q}</span></li>
        ))}
      </ol>
      <p className="piccolo st-sede">Al centro, una sede esagonale</p>
    </>
  )
}

/* Telefono (≤ 820px, deciso al caricamento come in App.tsx): una scena sua, più corta, una idea per schermata. */
const TEL = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 820px)').matches && !fermo

export default function Strati() {
  return TEL ? <StratiTel /> : <StratiLargo />
}

/* ---------- Telefono ----------
   280vh. Schermata 1: sotto, la tuta. Schermata 2: una linea ambra verticale passa da sinistra a destra e sopra la tuta
   compaiono le placche (attorno alla linea le foto diventano caratteri). Schermata 3: «Sembra ferro. È grafene.»,
   poi lo zoom sul petto, le tre qualità e la sede esagonale.
   Al dito (solo nella fascia della figura, il resto dello schermo scorre come sempre): trascinando di lato la linea si
   sposta di quanto si sposta il dito, senza salti. Lasciata, resta dov'è; quando si riprende a scorrere torna a poco a
   poco su quella dello scorrimento (in RIENTRO di avanzamento), così non salta mai.
   Preparazione: a due schermi di distanza le foto si scaricano, si decodificano fuori dal filo principale
   (createImageBitmap), si campionano e la tela fa il suo primo disegno; quando la sezione entra è già tutto pronto. */
const SB_TEL = 9                 // semi-fascia di dissolvenza, in % della larghezza del palco
const MAX_CELLE_TEL = 2600
const SCAN_TEL: [number, number] = [0.27, 0.55]   // la linea attraversa il palco in questo tratto di t
const PASSI_TEL: [number, number, number, number][] = [   // schermate: entra da, entra a, esce da, esce a
  [-1, 0.06, 0.21, 0.26],
  [0.27, 0.33, 0.52, 0.57],
  [0.57, 0.62, 2, 3],
]
const RIENTRO = 0.07             // avanzamento di scorrimento in cui la linea lasciata dal dito torna su quella dello scorrimento
const vicino = (fn: () => void, el: Element) => {   // chiama fn una volta, quando el è a due schermi di distanza
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn() } },
    { rootMargin: '200% 0px 200% 0px' })
  io.observe(el)
  return () => io.disconnect()
}

function StratiTel() {
  const ref = useRef<HTMLElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const presa = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const fotoTuta = useRef<HTMLImageElement>(null)
  const fotoArm = useRef<HTMLImageElement>(null)
  const passi = useRef<(HTMLDivElement | null)[]>([])
  const scritto = useRef<string[]>([])   // ultimo stato scritto su ogni schermata: si riscrive solo se cambia
  /* linea: scr = dove la vuole lo scorrimento; x = dove sta adesso (in %); dito = il dito la tiene;
     off = scarto lasciato dal dito rispetto allo scorrimento, che si consuma scorrendo (via = quanto si è scorso da tRel) */
  const linea = useRef({ scr: -6, x: -6, t: 0, dito: false, off: 0, tRel: 0, via: 0, usato: false, pieno: 'tuta',
    disegna: (_x: number) => {} })

  const posa = (x: number) => {
    const L = linea.current
    if (Math.abs(x - L.x) < 0.05) return
    L.x = x
    const el = ref.current
    if (!el) return
    el.style.setProperty('--sx', x.toFixed(2))
    // a linea tutta di lato una sola foto è visibile: l'altra si nasconde e la maschera si toglie (niente maschere da ridipingere
    // durante lo zoom e la linea sulla sede)
    const pieno = x <= -6 ? 'tuta' : x >= 106 ? 'arm' : ''
    if (pieno !== L.pieno) { L.pieno = pieno; if (pieno) el.dataset.pieno = pieno; else delete el.dataset.pieno }
    L.disegna(x)
  }

  useAvanza(ref, 'scena', (t, el) => {
    const s = el.style
    passi.current.forEach((n, k) => {
      if (!n) return
      const [a, b, c, d] = PASSI_TEL[k]
      const e = dolce(tratto(t, a, b)), u = dolce(tratto(t, c, d))
      const chiave = e.toFixed(3) + u.toFixed(3)
      if (scritto.current[k] === chiave) return
      scritto.current[k] = chiave
      n.style.setProperty('--e', e.toFixed(3)); n.style.setProperty('--u', u.toFixed(3))
      n.style.visibility = e > 0 && u < 1 ? 'visible' : 'hidden'
    })
    s.setProperty('--fb', dolce(tratto(t, 0.63, 0.68)).toFixed(3))   // «Sembra ferro.» si barra
    s.setProperty('--gr', dolce(tratto(t, 0.66, 0.72)).toFixed(3))   // «È grafene.» si accende
    s.setProperty('--zz', dolce(tratto(t, 0.74, 0.86)).toFixed(4))   // zoom sul petto
    s.setProperty('--ln', tratto(t, 0.84, 0.97).toFixed(4))          // linea sulla sede
    s.setProperty('--inv', (tratto(t, 0.6, 0.64)).toFixed(3))        // invito a trascinare, ad armatura intera
    const L = linea.current
    L.t = t
    L.scr = -6 + tratto(t, SCAN_TEL[0], SCAN_TEL[1]) * 112
    if (L.dito) return
    if (L.off) {
      // lo scarto lasciato dal dito si consuma con lo scorrimento (avanti o indietro, mai all'indietro nel tempo)
      L.via = Math.max(L.via, Math.abs(t - L.tRel))
      const k = 1 - dolce(lim(L.via / RIENTRO))
      if (k <= 0) L.off = 0
      posa(L.scr + L.off * k)
    } else posa(L.scr)
  })

  /* tela: solo la fascia attorno alla linea; si ridisegna solo quando la linea si sposta */
  useEffect(() => {
    const sez = ref.current!, pal = palco.current!, c = tela.current!, cx = c.getContext('2d')!
    const it = fotoTuta.current!, ia = fotoArm.current!
    const prova = document.createElement('canvas'), px = prova.getContext('2d', { willReadFrequently: true })!
    let col = 0, rig = 0, cw = 0, ch = 0, W = 0, H = 0, dpr = 1
    let luceT = new Float32Array(0), luceA = new Float32Array(0)
    let fatto = -999, misurato = '', vivo = true
    let fonti: CanvasImageSource[] | null = null   // le due foto già decodificate (ImageBitmap, o le img se non si può)

    const campiona = (im: CanvasImageSource, arm: boolean) => {
      prova.width = col; prova.height = rig
      px.clearRect(0, 0, col, rig); px.imageSmoothingQuality = 'high'
      if (arm) px.drawImage(im, OX * (1 - S) / FW * col, (OY * (1 - S) - SU) / FH * rig, S * col, S * rig)
      else px.drawImage(im, 0, 0, col, rig)
      const d = px.getImageData(0, 0, col, rig).data, n = col * rig, l = new Float32Array(n)
      let max = 0.001
      for (let i = 0; i < n; i++) {
        const a = d[i * 4 + 3] / 255
        l[i] = a < 0.3 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255
        if (l[i] > max) max = l[i]
      }
      for (let i = 0; i < n; i++) if (l[i] >= 0) l[i] = Math.pow(l[i] / max, 0.6)
      return l
    }

    // solo al cambio di misura del palco (che è in svh e larghezza: la barra di Safari non lo tocca)
    const misura = () => {
      if (!fonti) return
      const lw = pal.offsetWidth, lh = pal.offsetHeight
      if (!lw || !lh) return
      const chiave = lw + 'x' + lh
      if (chiave === misurato) return
      misurato = chiave
      dpr = Math.min(devicePixelRatio || 1, 1.5)
      W = Math.round(lw * dpr); H = Math.round(lh * dpr); c.width = W; c.height = H
      const py = Math.max(10, Math.sqrt(lw * lh * 9 / (7 * MAX_CELLE_TEL)))
      rig = Math.max(1, Math.floor(lh / py)); col = Math.max(1, Math.floor(lw / (py * 7 / 9)))
      cw = W / col; ch = H / rig
      try { luceT = campiona(fonti[0], false); luceA = campiona(fonti[1], true) }
      catch { col = 0; return }
      ridisegna()
    }
    const ridisegna = () => {
      if (!col) return
      cx.font = `500 ${ch.toFixed(2)}px "JetBrains Mono",ui-monospace,monospace`
      cx.textAlign = 'center'; cx.textBaseline = 'middle'
      fatto = -999; disegna(linea.current.x)
    }

    const disegna = (x: number) => {
      if (!col || x === fatto) return
      fatto = x
      cx.clearRect(0, 0, W, H)
      if (x <= -SB_TEL || x >= 100 + SB_TEL) return
      const lc = x / 100 * col, R = SB_TEL / 100 * col * 1.2
      const q0 = Math.max(0, Math.floor(lc - R - 3)), q1 = Math.min(col - 1, Math.ceil(lc + R + 3))
      const passo = Math.floor(x * 1.4), N = RAMPA.length - 1
      let stile = '', a = -1, b = -1
      for (let r = 0; r < rig; r++) {
        // il confine non è mai dritto: ogni riga ha il suo scarto, che ondeggia mentre la linea si sposta
        const j = 1.1 * Math.sin(r * 0.5 + x * 0.09) + 0.8 * Math.sin(r * 1.31 - x * 0.14) + ((Math.imul(r, 2654435761) >>> 0) % 100) / 80 - 0.6
        for (let q = q0; q <= q1; q++) {
          const d = q + 0.5 - lc + j, ad = Math.abs(d)
          if (ad > R) continue
          const arm = d < 0, i = r * col + q, lu = arm ? luceA[i] : luceT[i]
          if (lu < 0) continue
          if (a < 0) a = r
          b = r
          let w = 1 - ad / R; w = w * w * (3 - 2 * w)
          let k = 1 + Math.round(lu * (N - 1))
          if (((Math.imul(i, 2654435761) ^ Math.imul(passo, 40503)) >>> 0) % 7 === 0) k = 1 + ((i + passo * 7) % N)
          const f = ad < 1 ? BRACE : arm ? AMBRA : OSSO
          if (f !== stile) { cx.fillStyle = f; stile = f }
          cx.globalAlpha = ad < 1 ? 0.95 : w * (0.3 + 0.7 * lu)
          cx.fillText(RAMPA[k], (q + 0.5) * cw, (r + 0.5) * ch)
        }
      }
      // la linea ambra verticale, solo dove c'è la figura, con le punte che sfumano
      if (a >= 0) {
        const X = x / 100 * W, y0 = a * ch - ch * 3, y1 = (b + 1) * ch + ch * 3
        const g = cx.createLinearGradient(0, y0, 0, y1)
        g.addColorStop(0, 'rgba(242,140,40,0)'); g.addColorStop(0.12, AMBRA); g.addColorStop(0.88, AMBRA); g.addColorStop(1, 'rgba(242,140,40,0)')
        cx.strokeStyle = g; cx.beginPath(); cx.moveTo(X, y0); cx.lineTo(X, y1)
        cx.globalAlpha = 0.25; cx.lineWidth = 8 * dpr; cx.stroke()
        cx.globalAlpha = 1; cx.lineWidth = 1.5 * dpr; cx.stroke()
      }
      cx.globalAlpha = 1
    }

    // a due schermi di distanza: scarica e decodifica le due foto, poi campiona e fa il primo disegno
    const carica = (im: HTMLImageElement) => im.complete && im.naturalWidth ? Promise.resolve()
      : new Promise<void>((ok, no) => { im.addEventListener('load', () => ok(), { once: true }); im.addEventListener('error', no, { once: true }) })
    const prepara = async () => {
      for (const im of [it, ia]) im.loading = 'eager'
      try { await Promise.all([carica(it), carica(ia)]) } catch { return }
      const bm: CanvasImageSource[] = await Promise.all([it, ia].map(im =>
        typeof createImageBitmap === 'function' ? createImageBitmap(im).catch(() => im) : Promise.resolve(im)))
      if (!vivo) { bm.forEach(b => { if ('close' in b) b.close() }); return }
      fonti = bm
      it.decode?.().catch(() => {}); ia.decode?.().catch(() => {})   // anche le img sullo schermo, prima che servano
      misura()
    }

    linea.current.disegna = disegna
    const ro = new ResizeObserver(misura)
    ro.observe(pal)
    const via = vicino(prepara, sez)
    document.fonts?.load('500 12px "JetBrains Mono"').then(() => { if (vivo) ridisegna() }, () => {})
    return () => {
      vivo = false
      ro.disconnect(); via()
      fonti?.forEach(b => { if ('close' in b) b.close() })
      linea.current.disegna = () => {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* il dito: solo gesti orizzontali, solo nella fascia della figura (touch-action: pan-y lascia lo scorrimento verticale
     al browser; se il gesto parte in verticale non lo si prende mai). La linea si sposta di quanto si sposta il dito. */
  useEffect(() => {
    const zona = presa.current, pal = palco.current
    if (!zona || !pal) return
    const L = linea.current
    let id = -1, x0 = 0, y0 = 0, xa = 0, largo = 1, preso = false
    const giu = (e: PointerEvent) => {
      if (id !== -1 || !e.isPrimary) return
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; preso = false
    }
    const muovi = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      if (!preso) {
        const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0)
        if (dy > dx && dy > 8) { id = -1; return }       // è uno scorrimento: lo lascio
        if (dx < 6) return
        preso = true; L.dito = true
        xa = L.x; x0 = e.clientX                         // si parte da dove sta la linea: nessun salto
        largo = pal.getBoundingClientRect().width || 1
        try { zona.setPointerCapture(id) } catch { /* va bene anche senza */ }
        if (!L.usato) { L.usato = true; ref.current?.setAttribute('data-usato', '') }
      }
      posa(lim(xa + (e.clientX - x0) / largo * 100, -6, 106))
    }
    const su = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      if (!preso) return
      preso = false; L.dito = false
      L.off = L.x - L.scr; L.tRel = L.t; L.via = 0
    }
    zona.addEventListener('pointerdown', giu)
    zona.addEventListener('pointermove', muovi)
    zona.addEventListener('pointerup', su)
    zona.addEventListener('pointercancel', su)
    return () => {
      zona.removeEventListener('pointerdown', giu); zona.removeEventListener('pointermove', muovi)
      zona.removeEventListener('pointerup', su); zona.removeEventListener('pointercancel', su)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const altTuta = 'La tuta nera in fibra di grafene, a trama esagonale, su un manichino'
  const altArm = "L'armatura completa sopra la tuta: elmo, placche, mantello rosso e la sede esagonale al centro del petto"
  return (
    <section ref={ref} className="s-strati is-tel" id="strati" data-pieno="tuta">
      <div className="st-scena stt-scena">
        <Trama />
        <div className="stt-parola" aria-hidden="true"><span>Grafene</span></div>

        <div className="stt-palco" ref={palco}>
          <img ref={fotoTuta} className="stt-tuta" src={img('tuta')} alt={altTuta} width={864} height={1152} loading="lazy" decoding="async" />
          <div className="stt-sopra">
            <div className="st-arm">
              <img ref={fotoArm} src={img('fronte')} alt={altArm} width={864} height={1152} loading="lazy" decoding="async" />
              <svg className="st-linea" viewBox="0 0 864 1152" aria-hidden="true">
                <polygon points={SEDE} pathLength={1} />
              </svg>
            </div>
          </div>
          <canvas ref={tela} className="st-tela" aria-hidden="true" />
        </div>

        <div className="stt-presa" ref={presa} aria-hidden="true" />
        <p className="stt-invito" aria-hidden="true"><i>←</i> Trascina <i>→</i></p>
        <div className="stt-ombra" aria-hidden="true" />

        <div className="stt-testi">
          <div className="stt-passo stt-p1" ref={n => { passi.current[0] = n }}>
            <span className="eyebrow">Primo strato</span>
            <h2 className="stt-gran"><span>Sotto,</span> <span>una tuta.</span></h2>
            <p className="stt-corpo">Di grafene, con i sensori cuciti nella trama.</p>
          </div>
          <div className="stt-passo stt-p2" ref={n => { passi.current[1] = n }}>
            <span className="eyebrow">Secondo strato</span>
            <h3 className="stt-gran"><span>Sopra,</span> <span>le placche.</span></h3>
            <p className="stt-corpo">Giunzioni tagliate a macchina.</p>
          </div>
          <div className="stt-passo stt-p3" ref={n => { passi.current[2] = n }}>
            <h3 className="st-gran">
              <span className="st-ferro">Sembra ferro.</span>
              <span className="st-graf">È grafene.</span>
            </h3>
            <ol className="st-qualita">
              {QUALITA.map((q, i) => (
                <li key={q} style={v({ '--i': i })}><b>0{i + 1}</b><span>{q}</span></li>
              ))}
            </ol>
            <p className="stt-sede">Al centro, una sede esagonale</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- Schermo largo: la scena di sempre ---------- */
function StratiLargo() {
  const ref = useRef<HTMLElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const fotoTuta = useRef<HTMLImageElement>(null)
  const fotoArm = useRef<HTMLImageElement>(null)
  const scansiona = useRef<(sc: number) => void>(() => {})

  useAvanza(ref, 'scena', fermo ? undefined : (t, el) => {
    const sc = tratto(t, 0.36, 0.64)                // avanzamento della scansione (lineare: segue il dito)
    const s = el.style
    s.setProperty('--tu', tratto(t, 0.27, 0.34).toFixed(3))           // il testo della tuta se ne va
    s.setProperty('--z', dolce(tratto(t, 0.30, 0.40)).toFixed(4))     // la figura si sposta di lato
    s.setProperty('--sy', (SY0 + sc * (SY1 - SY0)).toFixed(2))        // linea di scansione, in % del palco
    s.setProperty('--fi', dolce(tratto(t, 0.50, 0.58)).toFixed(3))    // «SEMBRA FERRO.» entra
    s.setProperty('--fb', dolce(tratto(t, 0.58, 0.65)).toFixed(3))    // e si barra
    s.setProperty('--gr', dolce(tratto(t, 0.63, 0.71)).toFixed(3))    // «È GRAFENE.» si accende
    s.setProperty('--zz', dolce(tratto(t, 0.64, 0.78)).toFixed(4))    // zoom sul petto, armatura già intera
    s.setProperty('--ln', tratto(t, 0.76, 0.95).toFixed(4))           // linea sulla sede
    scansiona.current(sc)
  })

  /* La tela della scansione: campiona le due foto a una cella per carattere e disegna solo la fascia
     attorno alla linea. Si ridisegna solo quando cambia l'avanzamento (useAvanza chiama solo a sezione vicina). */
  useEffect(() => {
    if (fermo) return
    const pal = palco.current!, c = tela.current!, cx = c.getContext('2d')!
    const it = fotoTuta.current!, ia = fotoArm.current!
    const prova = document.createElement('canvas'), px = prova.getContext('2d', { willReadFrequently: true })!
    let col = 0, rig = 0, cw = 0, ch = 0, W = 0, H = 0, dpr = 1
    let luceT = new Float32Array(0), luceA = new Float32Array(0)   // luminosità 0..1 per cella, -1 = vuoto (fuori sagoma)
    let sc = 0, fatto = -1
    let sporco: [number, number] | null = null                      // fascia disegnata l'ultima volta: si pulisce solo quella

    // una foto rimpicciolita alla griglia; l'armatura con lo stesso allineamento del CSS
    const campiona = (im: HTMLImageElement, arm: boolean) => {
      prova.width = col; prova.height = rig
      px.clearRect(0, 0, col, rig); px.imageSmoothingQuality = 'high'
      if (arm) px.drawImage(im, OX * (1 - S) / FW * col, (OY * (1 - S) - SU) / FH * rig, S * col, S * rig)
      else px.drawImage(im, 0, 0, col, rig)
      const d = px.getImageData(0, 0, col, rig).data, n = col * rig, l = new Float32Array(n)
      let max = 0.001
      for (let i = 0; i < n; i++) {
        const a = d[i * 4 + 3] / 255
        l[i] = a < 0.3 ? -1 : (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255
        if (l[i] > max) max = l[i]
      }
      for (let i = 0; i < n; i++) if (l[i] >= 0) l[i] = Math.pow(l[i] / max, 0.6)   // foto scure: si stende la luce
      return l
    }

    const misura = () => {
      if (!it.complete || !ia.complete || !it.naturalWidth || !ia.naturalWidth) return
      const lw = pal.offsetWidth, lh = pal.offsetHeight                // misure di impaginazione: lo zoom non conta
      if (!lw || !lh) return
      dpr = Math.min(devicePixelRatio || 1, 1.5)
      W = Math.round(lw * dpr); H = Math.round(lh * dpr); c.width = W; c.height = H
      // cella 7:9; abbastanza grande da restare sotto MAX_CELLE, mai sotto 8 px (10 sul telefono)
      const py = Math.max(tocco || innerWidth < 820 ? 10 : 8, Math.sqrt(lw * lh * 9 / (7 * MAX_CELLE)))
      rig = Math.max(1, Math.floor(lh / py)); col = Math.max(1, Math.floor(lw / (py * 7 / 9)))
      cw = W / col; ch = H / rig
      try { luceT = campiona(it, false); luceA = campiona(ia, true) }
      catch { col = 0; return }                                         // foto non leggibili: restano le maschere morbide
      cx.font = `500 ${ch.toFixed(2)}px "JetBrains Mono",ui-monospace,monospace`
      cx.textAlign = 'center'; cx.textBaseline = 'middle'
      fatto = -1; sporco = null; disegna()
    }

    const disegna = () => {
      if (!col || sc === fatto) return
      fatto = sc
      if (sporco) { cx.clearRect(0, sporco[0], W, sporco[1] - sporco[0]); sporco = null }
      if (sc <= 0 || sc >= 1) return
      const sy = (SY0 + sc * (SY1 - SY0)) / 100, lr = sy * rig, R = SB / 100 * rig * 1.35
      const r0 = Math.max(0, Math.floor(lr - R - 4)), r1 = Math.min(rig - 1, Math.ceil(lr + R + 4))
      if (r0 > r1) return
      sporco = [Math.max(0, Math.floor(r0 * ch) - 6 * dpr), Math.min(H, Math.ceil((r1 + 1) * ch) + 6 * dpr)]
      const passo = Math.floor(sc * 140), N = RAMPA.length - 1
      let stile = ''
      for (let q = 0; q < col; q++) {
        // il confine non è mai una riga dritta: ogni colonna ha il suo scarto, che ondeggia con la scansione
        const j = 1.6 * Math.sin(q * 0.55 + sc * 9) + 1.1 * Math.sin(q * 1.37 - sc * 14) + ((Math.imul(q, 2654435761) >>> 0) % 100) / 60 - 0.8
        for (let r = r0; r <= r1; r++) {
          const d = r + 0.5 - lr + j, ad = Math.abs(d)
          if (ad > R) continue
          const sopra = d < 0, i = r * col + q, lu = sopra ? luceA[i] : luceT[i]
          if (lu < 0) continue
          let w = 1 - ad / R; w = w * w * (3 - 2 * w)
          let k = 1 + Math.round(lu * (N - 1))
          if (((Math.imul(i, 2654435761) ^ Math.imul(passo, 40503)) >>> 0) % 7 === 0) k = 1 + ((i + passo * 7) % N)  // sfarfallio
          const f = ad < 1.2 ? BRACE : sopra ? AMBRA : OSSO   // sopra si ricompone in ambra, sotto la tuta si disfa in chiaro
          if (f !== stile) { cx.fillStyle = f; stile = f }
          cx.globalAlpha = ad < 1.2 ? 0.95 : w * (0.28 + 0.72 * lu)
          cx.fillText(RAMPA[k], (q + 0.5) * cw, (r + 0.5) * ch)
        }
      }
      // la linea ambra: solo dove c'è la figura, con le punte che sfumano
      const rr = Math.min(rig - 1, Math.max(0, Math.floor(lr)))
      let a = -1, b = -1
      for (let q = 0; q < col; q++) if (luceA[rr * col + q] >= 0 || luceT[rr * col + q] >= 0) { if (a < 0) a = q; b = q }
      if (a >= 0) {
        const x0 = a * cw - cw * 4, x1 = (b + 1) * cw + cw * 4, y = sy * H
        const g = cx.createLinearGradient(x0, 0, x1, 0)
        g.addColorStop(0, 'rgba(242,140,40,0)'); g.addColorStop(0.2, AMBRA); g.addColorStop(0.8, AMBRA); g.addColorStop(1, 'rgba(242,140,40,0)')
        cx.strokeStyle = g; cx.beginPath(); cx.moveTo(x0, y); cx.lineTo(x1, y)
        cx.globalAlpha = 0.25; cx.lineWidth = 8 * dpr; cx.stroke()
        cx.globalAlpha = 1; cx.lineWidth = 1.5 * dpr; cx.stroke()
      }
      cx.globalAlpha = 1
    }

    scansiona.current = (x) => { sc = x; disegna() }
    const ro = new ResizeObserver(misura)
    it.addEventListener('load', misura); ia.addEventListener('load', misura)
    ro.observe(pal)
    document.fonts?.load('500 12px "JetBrains Mono"').then(misura, () => {})   // col font giusto si ridisegna
    return () => {
      ro.disconnect(); it.removeEventListener('load', misura); ia.removeEventListener('load', misura)
      scansiona.current = () => {}
    }
  }, [])

  if (fermo) {
    // meno movimento: tutto visibile, in colonna, senza animazioni; l'armatura è già completa
    return (
      <section ref={ref} className="s-strati is-fermo" id="strati">
        <Trama />
        <div className="st-fermo-riga">
          <img src={img('tuta')} alt="La tuta nera in fibra di grafene, a trama esagonale, su un manichino" width={864} height={1152} loading="lazy" decoding="async" />
          <div className="st-fermo-testo"><TestoTuta /></div>
        </div>
        <div className="st-fermo-riga">
          <img src={img('fronte')} alt="L'armatura completa in piedi, di tre quarti, con elmo, placche e mantello rosso; al centro del petto la sede esagonale" width={864} height={1152} loading="lazy" decoding="async" />
          <div className="st-fermo-testo"><TestoPlacche /></div>
        </div>
      </section>
    )
  }

  return (
    <section ref={ref} className="s-strati" id="strati">
      <div className="st-scena">
        <Trama />

        <div className="st-parola st-dietro" aria-hidden="true"><span>Grafene</span></div>

        <div className="st-palco" ref={palco}>
          {/* sotto la linea: la tuta, che sfuma verso l'alto */}
          <img ref={fotoTuta} className="st-tuta-img" src={img('tuta')} alt="La tuta nera in fibra di grafene, a trama esagonale, su un manichino" width={864} height={1152} loading="lazy" decoding="async" />
          {/* sopra la linea: l'armatura, allineata alla tuta per piedi e spalle, che sfuma verso il basso */}
          <div className="st-sopra">
            <div className="st-arm">
              <img ref={fotoArm} src={img('fronte')} alt="L'armatura completa sopra la tuta: elmo, placche, mantello rosso e la sede esagonale al centro del petto" width={864} height={1152} loading="lazy" decoding="async" />
              <svg className="st-linea" viewBox="0 0 864 1152" aria-hidden="true">
                <polygon points={SEDE} pathLength={1} />
              </svg>
            </div>
          </div>
          <canvas ref={tela} className="st-tela" aria-hidden="true" />
        </div>

        <div className="st-parola st-davanti" aria-hidden="true"><span>Grafene</span></div>

        <div className="st-ombra" aria-hidden="true" />

        <div className="st-testo st-tuta"><TestoTuta /></div>
        <div className="st-testo st-placche"><TestoPlacche /></div>
      </div>
    </section>
  )
}

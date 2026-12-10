import { useEffect, useRef, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, fermo, tocco } from '../roccia'
import { suona, fondo } from '../suono'
import { Mondo, type Uscita, type Riquadro } from './hudb-mondo'
import './hudb.css'

/* Dentro l'elmo, variante B: il mondo in ASCII.
   L'elmo è chiuso e non ha finestre: quello che vedi lo ricompongono tre telecamere, riga per riga, in caratteri.
   Sequenza sullo scorrimento (t 0..1 su 600vh, 450vh su telefono):
   intro → la visiera si chiude (buio) → le telecamere si accendono e la scena si scrive dall'alto
   → cammini → l'armatura riconosce (varco, ostacolo, unità alleata) → un contatto in fondo: linea di mira,
   spostamento previsto, spinta breve di lato → la visiera si riapre. */

const FASI: [number, string][] = [
  [0.10, 'intro'], [0.16, 'buio'], [0.28, 'accende'], [0.42, 'cammina'], [0.645, 'riconosce'],
  [0.69, 'minaccia'], [0.74, 'prevede'], [0.88, 'scarto'], [2, 'esce'],
]
const faseDi = (t: number) => FASI.find(f => t < f[0])![1]
// finestre dei riquadri di tracciamento: l'aggancio suona all'ingresso
const AGGANCI: { k: 'varco' | 'ostacolo' | 'alleato' | 'contatto'; da: number; a: number; nome: string }[] = [
  { k: 'varco', da: 0.42, a: 0.88, nome: 'Varco' },
  { k: 'ostacolo', da: 0.46, a: 0.64, nome: 'Ostacolo' },
  { k: 'alleato', da: 0.52, a: 0.72, nome: 'Unità alleata' },
  { k: 'contatto', da: 0.66, a: 0.88, nome: 'Contatto' },
]
const SCARTO = 0.74               // la spinta breve di lato
const T_FERMO = 0.56              // il fotogramma fisso per chi chiede meno movimento
const distanza = (m: number) => (m < 10 ? 'vicino' : m < 24 ? 'medio' : 'lontano')
const PUNTI = ['N', '15', '30', 'NE', '60', '75', 'E', '105', '120', 'SE', '150', '165', 'S', '195', '210', 'SO', '240', '255', 'O', '285', '300', 'NO', '330', '345']

export default function HudB() {
  const sez = useRef<HTMLElement>(null)
  const scena = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const hud = useRef<HTMLDivElement>(null)
  const nastro = useRef<HTMLDivElement>(null)
  const ora = useRef<HTMLElement>(null)
  const linea = useRef<SVGSVGElement>(null)
  const boxes = useRef<Record<string, HTMLDivElement | null>>({})
  // stato condiviso fra scorrimento e disegno: niente setState durante l'animazione
  const st = useRef({ t: fermo ? T_FERMO : 0, prima: -1, fase: '', sporco: true, dentro: false, sveglia: () => {} })

  useAvanza(sez, 'scena', (t, el) => {
    if (fermo) return
    const s = st.current
    const prima = s.prima < 0 ? t : s.prima
    s.prima = t; s.t = t; s.sporco = true
    const chiusa = dolce(tratto(t, 0.05, 0.11)) * (1 - dolce(tratto(t, 0.9, 0.96)))
    el.style.setProperty('--v', chiusa.toFixed(3))
    el.style.setProperty('--scena', (tratto(t, 0.15, 0.17) * (1 - tratto(t, 0.875, 0.9))).toFixed(3))
    el.style.setProperty('--hud', (tratto(t, 0.24, 0.3) * (1 - tratto(t, 0.86, 0.885))).toFixed(3))
    const f = faseDi(t)
    if (f !== s.fase) { s.fase = f; el.dataset.fase = f }
    // suoni: solo attraversando una soglia in avanti
    const su = (x: number) => prima < x && t >= x
    if (su(0.1)) suona('visiera')
    if (su(0.16)) suona('accensione')
    for (const a of AGGANCI) if (su(a.da)) suona('segnale')
    if (su(SCARTO)) {
      suona('spinta')
      el.classList.add('is-scossa'); setTimeout(() => el.classList.remove('is-scossa'), 520)
    }
    const dentro = t > 0.1 && t < 0.93
    if (dentro !== s.dentro) { s.dentro = dentro; fondo('elmo', dentro ? 0.55 : 0) }
    s.sveglia()
  })

  useEffect(() => {
    const el = sez.current, box = scena.current, cv = tela.current
    if (!el || !box || !cv) return
    const s = st.current
    const piccolo = tocco || innerWidth < 820
    const m = new Mondo(cv, piccolo, tocco ? 1.5 : 2)
    const out: Uscita = Mondo.uscita()
    const look = { x: 0, y: 0, tx: 0, ty: 0, mano: -1e9 }
    let lato = 0, vl = 0, raf = 0, ultimo = 0, visibile = false, rotta = -999
    let mx = 0, my = 0
    const visti: Record<string, { on: boolean; x: number; y: number; w: number; h: number; d: string }> = {}
    let lineaVis = '', lx = '', ly = ''

    const pianoBox = (k: string, r: Riquadro, attivo: boolean) => {
      const n = boxes.current[k]; if (!n) return
      const v = visti[k] ?? (visti[k] = { on: false, x: -1, y: -1, w: -1, h: -1, d: '' })
      const on = attivo && r.vis
      if (on !== v.on) { v.on = on; n.classList.toggle('on', on) }
      if (!on) return
      if (Math.abs(r.x - v.x) > 0.4 || Math.abs(r.y - v.y) > 0.4) { v.x = r.x; v.y = r.y; n.style.transform = `translate3d(${r.x.toFixed(1)}px,${r.y.toFixed(1)}px,0)` }
      if (Math.abs(r.w - v.w) > 0.4 || Math.abs(r.h - v.h) > 0.4) { v.w = r.w; v.h = r.h; n.style.setProperty('--w', r.w.toFixed(1)); n.style.setProperty('--h', r.h.toFixed(1)) }
      const d = distanza(r.dist)
      if (d !== v.d) { v.d = d; n.dataset.d = d; const em = n.querySelector('em'); if (em) em.textContent = d }
    }

    const disegna = (ora_: number) => {
      const t = s.t
      m.disegna({
        t, lx: look.x, ly: look.y, lato, ora: fermo ? 0 : ora_,
        svela: fermo ? 1 : dolce(tratto(t, 0.16, 0.25)), dettaglio: fermo ? 1 : tratto(t, 0.19, 0.3),
        contatto: t >= 0.645 && t < 0.9,
      }, out)
      for (const a of AGGANCI) pianoBox(a.k, out[a.k], t >= a.da && t < a.a)
      // linea di mira
      const svg = linea.current
      if (svg) {
        const on = out.contatto.vis && t >= 0.665 && t < 0.88 ? '1' : ''
        if (on !== lineaVis) { lineaVis = on; svg.classList.toggle('on', !!on) }
        if (on) {
          const l = svg.querySelector('line'), c = svg.querySelector('circle')
          l?.setAttribute('x1', out.da[0].toFixed(1)); l?.setAttribute('y1', out.da[1].toFixed(1))
          l?.setAttribute('x2', out.a[0].toFixed(1)); l?.setAttribute('y2', out.a[1].toFixed(1))
          c?.setAttribute('cx', out.a[0].toFixed(1)); c?.setAttribute('cy', out.a[1].toFixed(1))
        }
      }
      // bussola a nastro e parallasse dell'interfaccia (si sposta meno della scena, al contrario)
      if (Math.abs(out.rotta - rotta) > 0.05 && nastro.current) {
        rotta = out.rotta
        const g = ((rotta % 360) + 360) % 360, S = piccolo ? 44 : 56
        nastro.current.style.transform = `translate3d(${(-(g / 15) * S - PUNTI.length * S).toFixed(1)}px,0,0)`
      }
      const nx = (-look.x * 12).toFixed(1), ny = (-look.y * 8).toFixed(1)
      if (nx !== lx || ny !== ly) { lx = nx; ly = ny; hud.current?.style.setProperty('transform', `translate3d(${nx}px,${ny}px,0)`) }
      s.sporco = false
    }

    const giro = (now: number) => {
      raf = 0
      if (!visibile) return
      raf = requestAnimationFrame(giro)
      if (now - ultimo < 32) return                       // al massimo 30 fotogrammi al secondo
      ultimo = now
      const t = s.t, dentro = t > 0.14 && t < 0.91
      // sguardo: segue puntatore o dito; senza, un lento moto da solo
      if (now - look.mano > 2600) { look.tx = Math.sin(now / 4300) * 0.38; look.ty = Math.sin(now / 5900) * 0.22 }
      else { look.tx = mx; look.ty = my }
      const ox = look.x, oy = look.y
      look.x += (look.tx - look.x) * 0.14; look.y += (look.ty - look.y) * 0.14
      // spinta laterale: una molla breve con un filo di rimbalzo
      const meta = t >= SCARTO ? -1.8 : 0
      vl += (meta - lato) * 0.3; vl *= 0.55; lato += vl
      if (Math.abs(meta - lato) < 0.002 && Math.abs(vl) < 0.002) { lato = meta; vl = 0 }
      const muove = Math.abs(look.x - ox) + Math.abs(look.y - oy) > 0.0005 || vl !== 0
      if (t < 0.145 || t > 0.905) { s.sporco = false; return }      // telecamere spente: niente da disegnare
      if (dentro || muove || s.sporco) disegna(now)
    }
    const sveglia = () => { if (visibile && !raf && !fermo) raf = requestAnimationFrame(giro) }
    s.sveglia = sveglia

    // puntatore e dito spostano lo sguardo
    const punta = (x: number, y: number) => {
      const r = box.getBoundingClientRect()
      mx = Math.max(-1, Math.min(1, ((x - r.left) / r.width - 0.5) * 2))
      my = Math.max(-1, Math.min(1, ((y - r.top) / r.height - 0.5) * 2))
      look.mano = performance.now()
    }
    const pm = (e: PointerEvent) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') punta(e.clientX, e.clientY) }
    const tm = (e: TouchEvent) => { const p = e.touches[0]; if (p) punta(p.clientX, p.clientY) }
    box.addEventListener('pointermove', pm, { passive: true })
    box.addEventListener('touchstart', tm, { passive: true })
    box.addEventListener('touchmove', tm, { passive: true })

    const misura = () => {
      const r = box.getBoundingClientRect()
      m.dimensiona(r.width, r.height)
      linea.current?.setAttribute('viewBox', `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`)
      rotta = -999; s.sporco = true
      if (fermo) disegna(0); else sveglia()
    }
    const ro = new ResizeObserver(misura); ro.observe(box)
    // il carattere e la figura alleata arrivano dopo: si ridisegna quando ci sono
    document.fonts?.load('500 20px "JetBrains Mono"').then(misura, () => {})
    m.carica().then(() => { s.sporco = true; if (fermo) disegna(0); else sveglia() }, () => {})

    // ora vera, una volta al secondo, solo se la sezione si vede
    const scriviOra = () => { if (visibile && ora.current) ora.current.textContent = new Date().toTimeString().slice(0, 8) }
    // scheda nascosta: l'orologio si ferma
    let orologio = 0
    const avviaOra = () => { clearInterval(orologio); orologio = 0; if (!document.hidden) { scriviOra(); orologio = window.setInterval(scriviOra, 1000) } }
    avviaOra(); document.addEventListener('visibilitychange', avviaOra)
    const io = new IntersectionObserver(([e]) => {
      visibile = e.isIntersecting
      if (visibile) { scriviOra(); s.sporco = true; sveglia() }
      else { if (raf) cancelAnimationFrame(raf); raf = 0; if (s.dentro) { s.dentro = false; fondo('elmo', 0) } }
    })
    io.observe(el)
    if (fermo) { s.t = T_FERMO; misura() }

    return () => {
      ro.disconnect(); io.disconnect(); clearInterval(orologio); document.removeEventListener('visibilitychange', avviaOra)
      if (raf) cancelAnimationFrame(raf)
      box.removeEventListener('pointermove', pm); box.removeEventListener('touchstart', tm); box.removeEventListener('touchmove', tm)
      s.sveglia = () => {}
      fondo('elmo', 0)
    }
  }, [])

  const giri = [...PUNTI, ...PUNTI, ...PUNTI]
  return (
    <section ref={sez} className={'p-hudb' + (fermo ? ' is-fermo' : '') + (tocco ? ' is-tocco' : '')} id="dentro"
      data-fase={fermo ? 'riconosce' : 'intro'} aria-labelledby="hudb-titolo">
      <div className="p-hudb-scena" ref={scena}>
        {/* la visiera: due palpebre che si chiudono sulla linea rossa */}
        <div className="p-hudb-palp p-hudb-su" aria-hidden="true" />
        <div className="p-hudb-palp p-hudb-giu" aria-hidden="true" />

        {/* avvio delle telecamere, nel buio */}
        <ol className="p-hudb-avvio" aria-hidden="true">
          <li style={{ '--a': 0.115 } as CSSProperties}>Visiera chiusa</li>
          <li style={{ '--a': 0.128 } as CSSProperties}>Telecamere <b>1</b> · <b>2</b> · <b>3</b></li>
          <li style={{ '--a': 0.142 } as CSSProperties}>Ricostruzione della vista</li>
        </ol>

        <canvas className="p-hudb-mondo" ref={tela} aria-hidden="true" />
        <div className="p-hudb-vetro" aria-hidden="true" />

        <div className="p-hudb-hud" aria-hidden="true">
          <div className="p-hudb-hudin" ref={hud}>
            <div className="p-hudb-bussola"><div className="p-hudb-nastro" ref={nastro}>{giri.map((p, i) => <span key={i} className={p.length < 3 ? 'p-hudb-card' : undefined}>{p}</span>)}</div><i /></div>
            <p className="p-hudb-cam"><span>Vista ricostruita</span><b><i /><i /><i /></b></p>

            <svg className="p-hudb-mira" viewBox="-50 -50 100 100" width="96" height="96">
              <circle r="30" pathLength="100" strokeDasharray="20 5" />
              <path d="M-46 0H-36M36 0H46M0-46V-36M0 36V46" />
              <circle r="1.8" className="p-hudb-punto" />
            </svg>

            <dl className="p-hudb-dati p-hudb-sx">
              <div><dt>Energia</dt><dd className="p-hudb-barre">{Array.from({ length: 10 }, (_, i) => <s key={i} className={i > 7 ? 'off' : undefined} />)}</dd></div>
              <div><dt>Propulsori</dt><dd className="p-hudb-tacche"><span>SX {[0, 1, 2, 3].map(i => <b key={i} />)}</span><span>DX {[0, 1, 2, 3].map(i => <b key={i} className={i === 3 ? 'usa' : undefined} />)}</span></dd></div>
            </dl>
            <dl className="p-hudb-dati p-hudb-dx">
              <div><dt>Scia</dt><dd>Corona</dd></div>
              <div><dt>Ora</dt><dd ref={ora}>--:--:--</dd></div>
              <div><dt>Stato</dt><dd className="p-hudb-stato"><span data-s="calmo">Nessuna minaccia</span><span data-s="contatto">Contatto</span><span data-s="anticipata">Anticipata</span></dd></div>
            </dl>
          </div>
          {/* riquadri e linea di mira seguono la scena: stanno fuori dalla parallasse */}
          <svg className="p-hudb-linea" ref={linea} preserveAspectRatio="none">
            <line x1="0" y1="0" x2="0" y2="0" />
            <circle r="14" cx="0" cy="0" />
          </svg>

          {AGGANCI.map(a => (
            <div key={a.k} className={`p-hudb-box p-hudb-box-${a.k}`} ref={n => { boxes.current[a.k] = n }}>
              <b className="p-hudb-ang"><i /><i /><i /><i /></b>
              <span className="p-hudb-et">{a.nome}</span>
              <span className="p-hudb-di"><u /><u /><u /><em>lontano</em></span>
            </div>
          ))}

          <p className="p-hudb-sposta"><span>◀</span> Spostamento</p>
          <p className="p-hudb-avviso">Minaccia anticipata</p>
        </div>

        {/* didascalie, una per fase */}
        <div className="p-hudb-did">
          <p data-f="accende">Tre telecamere, nessuna finestra. L’armatura ti restituisce il mondo, riga per riga.</p>
          <p data-f="cammina">Fanteria 01 cammina. Ogni passo, la vista si ricompone.</p>
          <p data-f="riconosce">Quello che conta ha un nome e una distanza.</p>
          <p data-f="minaccia">Un contatto, in fondo. L’elmo ne segue la linea di mira.</p>
          <p data-f="prevede">L’elmo decide quando, tu decidi cosa.</p>
          <p data-f="scarto">Una spinta breve dal palmo. Non schiva il proiettile: anticipa chi spara.</p>
        </div>

        <div className="p-hudb-testo">
          <span className="eyebrow">Dentro l’elmo</span>
          <h2 className="h2" id="hudb-titolo">La visiera<br />si chiude.</h2>
          <p className="lead">Fuori diventa buio. Poi l’armatura ti restituisce il mondo, con sopra quello che ti serve sapere.</p>
        </div>

        <div className="p-hudb-fine" aria-hidden={fermo ? true : undefined}>
          <span className="eyebrow">Fanteria 01</span>
          <p className="h2">La visiera<br />si apre.</p>
          <p className="piccolo">Spinte brevi, contate. Il resto lo decidi tu.</p>
        </div>
      </div>
    </section>
  )
}

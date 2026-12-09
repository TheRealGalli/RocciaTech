import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useAvanza, tratto, dolce, lim, fermo } from './roccia'
import './voce.css'

/* Voce: l'etichetta agganciata a un punto dell'immagine (punto · filo · cartellino), la stessa in tutto il sito.
   È guidata dallo scorrimento della sezione che la contiene: usa useAvanza sul nodo della sezione (lo stesso
   giro unico di requestAnimationFrame del sito) e scrive solo stili sui propri nodi, mai setState.

   Ciclo di vita, dentro la finestra `vita = [a, b, c, d]` (valori di t della sezione):
   · a → b  prende forma: il punto si accende, il filo si disegna, il bordo ambra cresce, il cartellino si apre
            e il testo arriva in caratteri ASCII che si assestano sulla parola giusta (idea di DecryptedText di React Bits,
            riscritta qui guidata dall'avanzamento invece che dal tempo: il componente originale richiede `motion`);
   · b → c  vive: ferma e leggibile, con una lieve deriva verticale legata allo scorrimento;
   · c → d  sparisce: il testo si disfa in caratteri, il cartellino si chiude, il filo si ritira nel punto, il punto si spegne.
   Tutto è funzione di t: scorrendo indietro il film si riavvolge.

   Mai tagliata: a ogni fotogramma in cui è viva misura dove cade sullo schermo e si tiene dentro un margine,
   sotto la barra fissa (51px), lontana dalle voci nate prima nella stessa sezione e dagli elementi indicati in `evita`.
   Il lato (sinistra/destra) si sceglie quando nasce, in base allo spazio; poi si sposta solo con continuità.

   forma="aggancio" (predefinita): assoluta nel genitore posizionato, punto in (x%, y%).
   forma="riga": la stessa voce in versione compatta, nel flusso (per le legende sotto la figura sul telefono).
   telefono="punto": sotto 820px resta solo il punto con il numero (la legenda vive altrove).
   telefono="piccola" (predefinito): sotto 820px cartellino più piccolo e filo più corto.
   telefono="nascosta": sotto 820px non c'è. */

export type Vita = readonly [number, number, number, number]

type Props = {
  scena: RefObject<HTMLElement | null>     // la sezione: da lei viene t
  vita: Vita
  nome: string
  n?: string                               // numero o sigla sopra il nome (es. «01»)
  nota?: string
  x?: number; y?: number                   // punto, in % del genitore (solo aggancio)
  lato?: 'sx' | 'dx'                       // lato preferito del cartellino
  lungo?: number                           // lunghezza del filo, in % della larghezza del genitore
  alza?: number                            // spostamento verticale del cartellino rispetto al punto, in % dell'altezza del genitore
  forma?: 'aggancio' | 'riga'
  telefono?: 'piccola' | 'punto' | 'nascosta'
  lungoTel?: number                        // fattore del filo sotto 820px
  evita?: string                           // selettore (dentro la sezione) di titoli o testi da non coprire
  posto?: { x: number; y: number }         // da 820px in su: dove mettere il cartellino sullo schermo, in frazioni della finestra
                                           // (x = bordo vicino al punto, y = cima); il filo fa il gomito per arrivarci
  className?: string
}

const GLIFI = '#%&@$*+=<>/\\01:-_|'
const BARRA = 51, MARGINE = 12, DERIVA = 7, STACCO = 6
const tel = () => innerWidth < 820

// numeri pseudo-casuali ma fissi: lo stesso t dà sempre gli stessi caratteri (reversibile, niente sfarfallio da fermo)
const hash = (a: number, b = 0) => {
  let h = (a * 374761393 + b * 668265263) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// voci vive, per sezione: ognuna evita quelle nate prima di lei
type Viva = { ordine: number; r: DOMRect | null }
const vive = new Map<HTMLElement, Set<Viva>>()
let contatore = 0
const VUOTO: RefObject<HTMLElement | null> = { current: null }

/* Il testo cifrato: una cella per carattere. Il carattere vero resta invisibile e tiene la misura,
   sopra c'è il glifo mostrato (vuoto, carattere ASCII o lettera giusta). */
function Cifrato({ testo, celle }: { testo: string; celle: { current: HTMLElement[] } }) {
  const parole = useMemo(() => testo.split(' '), [testo])
  let i = 0
  return (
    <span className="voce__cifrato" aria-hidden="true">
      {parole.map((p, k) => (
        <Fragment key={k}>
          <span className="voce__parola">
            {[...p].map(c => {
              const j = i++
              return (
                <span key={j} className="voce__cella">
                  <span className="voce__ombra">{c}</span>
                  <span className="voce__glifo" ref={el => { if (el) celle.current[j] = el }}>{c}</span>
                </span>
              )
            })}
          </span>
          {k < parole.length - 1 ? (i++, ' ') : null}
        </Fragment>
      ))}
    </span>
  )
}

export default function Voce({
  scena, vita, nome, n, nota, x = 50, y = 50, lato = 'dx', lungo = 12, alza = 0,
  forma = 'aggancio', telefono = 'piccola', lungoTel = 0.55, evita, posto, className,
}: Props) {
  const radice = useRef<HTMLDivElement>(null)
  const filo = useRef<SVGPolylineElement>(null), scintilla = useRef<HTMLSpanElement>(null)
  const carta = useRef<HTMLSpanElement>(null)
  const celleN = useRef<HTMLElement[]>([]), celleNome = useRef<HTMLElement[]>([]), celleNota = useRef<HTMLElement[]>([])
  const st = useRef({
    t: -1, nata: false, sgn: lato === 'sx' ? -1 : 1, fl: 1, dy: 0, gomito: null as boolean | null, ostacoli: [] as Element[],
    viva: { ordine: contatore++, r: null } as Viva, mostrato: new Map<HTMLElement, string>(), vt: -1,
  })

  // testo: il carattere i si assesta quando vt supera la sua soglia; prima è un glifo, ancora prima niente
  const scrivi = (celle: HTMLElement[], testo: string, vt: number, seme: number) => {
    const M = st.current.mostrato, passo = Math.floor(vt * 26), nn = Math.max(testo.length, 1)
    for (let i = 0; i < testo.length; i++) {
      const el = celle[i]; if (!el) continue
      const c = testo[i]
      let s: string, cifra = false
      if (c === ' ') s = ' '
      else {
        const soglia = 0.04 + 0.96 * (0.66 * (i / nn) + 0.34 * hash(i, seme))
        if (vt >= soglia) s = c
        else if (vt >= soglia * 0.5) { s = GLIFI[Math.floor(hash(i + seme * 31, passo) * GLIFI.length)]; cifra = true }
        else s = ''
      }
      if (M.get(el) !== s) { M.set(el, s); el.textContent = s; el.classList.toggle('is-cifra', cifra) }
    }
  }

  const aggiorna = (t: number) => {
    const r = radice.current; if (!r) return
    const S = st.current, [a, b, c, d] = vita
    S.t = t
    const ein = fermo ? 1 : dolce(tratto(t, a, b))
    const eout = fermo ? 0 : dolce(tratto(t, c, d))
    const vp = dolce(tratto(ein, 0, 0.3)) * (1 - dolce(tratto(eout, 0.7, 1)))       // punto
    const vf = dolce(tratto(ein, 0.12, 0.55)) * (1 - dolce(tratto(eout, 0.35, 0.85))) // filo
    const vb = dolce(tratto(ein, 0.32, 0.6)) * (1 - dolce(tratto(eout, 0.3, 0.62)))   // bordo ambra
    const vc = dolce(tratto(ein, 0.42, 0.8)) * (1 - dolce(tratto(eout, 0.12, 0.55)))  // cartellino
    const vt = Math.min(tratto(ein, 0.45, 1), 1 - tratto(eout, 0, 0.42))              // testo
    const s = r.style
    s.setProperty('--vp', vp.toFixed(3)); s.setProperty('--vf', vf.toFixed(3))
    s.setProperty('--vb', vb.toFixed(3)); s.setProperty('--vc', vc.toFixed(3))

    const viva = S.viva, sez = scena.current
    if (vp <= 0) {                                   // spenta: nessuna misura, si ridecide il lato alla prossima nascita
      if (S.nata) { S.nata = false; r.dataset.spenta = ''; viva.r = null; if (sez) vive.get(sez)?.delete(viva) }
      return
    }
    if (r.dataset.spenta !== undefined) delete r.dataset.spenta

    if (vt !== S.vt) {
      S.vt = vt
      if (n) scrivi(celleN.current, n, vt, 3)
      scrivi(celleNome.current, nome, vt, 7)
      if (nota) scrivi(celleNota.current, nota, vt, 11)
    }
    if (forma !== 'aggancio') return

    const C = carta.current, F = filo.current, box = r.offsetParent as HTMLElement | null
    if (!C || !F || !box || !C.offsetWidth) return   // telefono «punto»: solo il punto

    // --- misure (solo letture)
    const P = r.getBoundingClientRect(), CR = C.getBoundingClientRect()
    const w = C.offsetWidth, h = C.offsetHeight
    const kx = CR.width / w || 1, ky = CR.height / h || 1
    const L = (lungo / 100) * box.offsetWidth * (tel() ? lungoTel : 1)
    const vivo = fermo ? 0.5 : tratto(t, b, c)
    const Ay = (alza / 100) * box.offsetHeight + (0.5 - vivo) * 2 * DERIVA

    // limiti: lo schermo (meno la barra) oppure, a scena ferma, la sezione stessa
    let x0 = MARGINE, x1 = innerWidth - MARGINE, y0 = BARRA + MARGINE, y1 = innerHeight - MARGINE
    if (fermo && sez) { const R = sez.getBoundingClientRect(); x0 = Math.max(x0, R.left + MARGINE); x1 = Math.min(x1, R.right - MARGINE); y0 = R.top + MARGINE; y1 = R.bottom - MARGINE }

    const libero = posto && !tel() ? posto : null
    const scatola = (sgn: number, l: number) => {   // rettangolo del cartellino sullo schermo, prima delle correzioni
      if (libero) { const bx = libero.x * innerWidth; return { X: sgn > 0 ? bx : bx - w * kx, Y: libero.y * innerHeight, W: w * kx, H: h * ky } }
      const lx = sgn > 0 ? l : -l - w
      return { X: P.left + lx * kx, Y: P.top + (Ay - h / 2) * ky, W: w * kx, H: h * ky }
    }
    const fuori = (q: { X: number; W: number }) => Math.max(0, x0 - q.X) + Math.max(0, q.X + q.W - x1)

    if (!S.nata) {                                   // nascita: lato e lunghezza del filo si decidono qui, una volta
      S.nata = true
      const pref = lato === 'sx' ? -1 : 1
      // se dal lato preferito non entra, prima si accorcia il filo (fino a un terzo), poi si cambia lato
      const corto = (sgn: number) => { const o = fuori(scatola(sgn, L)); return o > 0 ? Math.max(0.35, (L * kx - o) / (L * kx || 1)) : 1 }
      const fp = corto(pref), fa = corto(-pref)
      const op = fuori(scatola(pref, L * fp)), oa = fuori(scatola(-pref, L * fa))
      // si cambia lato solo se dal preferito uscirebbe molto (un poco lo recupera lo spostamento qui sotto)
      S.sgn = libero || op < w * kx * 0.3 || oa >= op ? pref : -pref
      S.fl = libero ? 1 : S.sgn === pref ? fp : fa
      S.gomito = null
      r.dataset.lato = S.sgn > 0 ? 'dx' : 'sx'
      S.ostacoli = evita && sez ? [...sez.querySelectorAll(evita)] : []
      if (sez) { let set = vive.get(sez); if (!set) vive.set(sez, set = new Set()); set.add(viva) }
    }
    const q = scatola(S.sgn, L * S.fl)
    const W = q.W, H = q.H
    const X = W > x1 - x0 ? x0 : lim(q.X, x0, x1 - W)            // dentro lo schermo…
    const Yb = H > y1 - y0 ? y0 : lim(q.Y, y0, y1 - H)
    // …e lontana da titoli e voci nate prima: tra le posizioni libere (sopra o sotto ciascun ostacolo) la più vicina
    const ostacoli: DOMRect[] = []
    for (const o of S.ostacoli) { const R = o.getBoundingClientRect(); if (R.width && R.height) ostacoli.push(R) }
    if (sez) for (const v of vive.get(sez) ?? []) if (v !== viva && v.ordine < viva.ordine && v.r) ostacoli.push(v.r)
    const urta = (y: number) => ostacoli.some(R => X < R.right && X + W > R.left && y < R.bottom + STACCO && y + H > R.top - STACCO)
    let Y = Yb
    if (eout > 0) Y = lim(Yb + S.dy, y0, Math.max(y0, y1 - H))   // mentre sparisce non cambia più posto
    else if (urta(Yb)) {
      let meglio = Infinity
      for (const R of ostacoli) for (const y of [R.bottom + STACCO, R.top - STACCO - H]) {
        if (y < y0 - 0.5 || y > y1 - H + 0.5 || urta(y)) continue
        if (Math.abs(y - Yb) < meglio) { meglio = Math.abs(y - Yb); Y = y }
      }
    }
    if (eout <= 0) S.dy = Y - Yb
    viva.r = new DOMRect(X, Y, W, H)

    // --- scritture: cartellino e filo, in coordinate locali del genitore
    const lx = (X - P.left) / kx, ly = (Y - P.top) / ky
    const ex = S.sgn > 0 ? lx : lx + w                // il filo arriva sul bordo vicino del cartellino, a metà altezza
    const ey = ly + h / 2
    C.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`
    // forma del filo, decisa alla nascita: diagonale con un breve tratto finale, oppure gomito
    // (orizzontale dal punto, verticale, poi dentro il cartellino) quando il cartellino è lontano dall'altezza del punto
    if (S.gomito === null) S.gomito = Math.abs(ey) > h * 1.2
    const ax = Math.abs(ex), sg = ex >= 0 ? 1 : -1
    const pt: [number, number][] = S.gomito
      ? [[0, 0], [ex - sg * Math.min(26, ax * 0.5), 0], [ex - sg * Math.min(26, ax * 0.5), ey], [ex, ey]]
      : [[0, 0], [ex - sg * Math.min(18, ax * 0.3), ey], [ex, ey]]
    F.setAttribute('points', pt.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '))
    // la scintilla corre lungo il filo mentre si disegna
    const K = scintilla.current
    if (K) {
      const lati = pt.slice(1).map((p, i) => Math.hypot(p[0] - pt[i][0], p[1] - pt[i][1]))
      let resto = lati.reduce((u, v) => u + v, 0) * vf, i = 0
      while (i < lati.length - 1 && resto > lati[i]) { resto -= lati[i]; i++ }
      const f = lati[i] ? Math.min(resto / lati[i], 1) : 0
      K.style.transform = `translate(${(pt[i][0] + (pt[i + 1][0] - pt[i][0]) * f).toFixed(1)}px,${(pt[i][1] + (pt[i + 1][1] - pt[i][1]) * f).toFixed(1)}px)`
    }
  }

  // la voce si iscrive al giro dello scorrimento DOPO la sua sezione (al secondo render), così legge la scena
  // già aggiornata per questo fotogramma: niente ritardo di un fotogramma, niente posizione vecchia a scorrimento fermo
  const [iscritta, iscrivi] = useState<RefObject<HTMLElement | null>>(VUOTO)
  useEffect(() => { iscrivi(scena) }, [scena])
  useAvanza(iscritta, 'scena', fermo ? undefined : (t) => aggiorna(t))

  // a misura cambiata (o a scena ferma) si ricolloca senza aspettare lo scorrimento
  useEffect(() => {
    const r = radice.current, box = r?.offsetParent ?? r?.parentElement; if (!r || !box) return
    let id = 0
    const ancora = () => { cancelAnimationFrame(id); id = requestAnimationFrame(() => aggiorna(fermo ? 1 : Math.max(st.current.t, 0))) }
    const ro = new ResizeObserver(ancora); ro.observe(box)
    document.fonts?.ready.then(ancora, () => {})
    ancora()
    return () => {
      ro.disconnect(); cancelAnimationFrame(id)
      const sez = scena.current; if (sez) vive.get(sez)?.delete(st.current.viva)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const classi = ['voce', `voce--${forma}`, className].filter(Boolean).join(' ')
  const stile = { '--x': `${x}%`, '--y': `${y}%` } as CSSProperties
  return (
    <div ref={radice} className={classi} data-lato={lato} data-tel={telefono} data-spenta="" style={forma === 'aggancio' ? stile : undefined}>
      <span className="voce__punto" aria-hidden="true"><i /><b>{n ? String(Number(n) || n) : ''}</b></span>
      {forma === 'aggancio' && (
        <svg className="voce__filo" width="1" height="1" aria-hidden="true"><polyline ref={filo} pathLength={1} points="0,0 0,0" /></svg>
      )}
      {forma === 'aggancio' && <span className="voce__scintilla" ref={scintilla} aria-hidden="true" />}
      <span className="voce__carta" ref={carta}>
        <span className="solo-lettori">{[n, nome, nota].filter(Boolean).join(' · ')}</span>
        {n && <small className="voce__n"><Cifrato testo={n} celle={celleN} /></small>}
        <b className="voce__nome"><Cifrato testo={nome} celle={celleNome} /></b>
        {nota && <span className="voce__nota"><Cifrato testo={nota} celle={celleNota} /></span>}
      </span>
    </div>
  )
}

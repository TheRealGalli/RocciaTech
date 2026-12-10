/* Tasto del suono (fisso in basso a destra) e, in prova, le onde ASCII sul fondo dello schermo.
   Si monta una volta sola, senza props: <Suono />. Tutta la logica audio sta in suono.ts. */
import { useEffect, useRef, useState } from 'react'
import { accendi, acceso, ascolta, livello, spettro } from './suono'
import './tasto-suono.css'

/* Prova delle onde in caratteri: mettere false per toglierle del tutto (il canvas non viene nemmeno creato). */
const ONDE = true

const INVITO = 'rocciatech-invito-suono'   // localStorage: l'invito si mostra una volta sola, mai più
const fermoMq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null

export default function Suono() {
  const [su, setSu] = useState(acceso)
  const [invito, setInvito] = useState(false)

  useEffect(() => ascolta(setSu), [])

  // invito discreto alla prima visita: dopo 2,2 s, resta 5 s, poi non torna
  useEffect(() => {
    let visto = true
    try { visto = localStorage.getItem(INVITO) === '1' } catch { /* niente */ }
    if (visto || acceso()) return
    const a = setTimeout(() => {
      if (acceso()) return
      setInvito(true)
      try { localStorage.setItem(INVITO, '1') } catch { /* niente */ }
    }, 2200)
    const b = setTimeout(() => setInvito(false), 7200)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])

  const premi = () => { setInvito(false); accendi(!acceso()) }

  return (
    <>
      {ONDE && <Onde attive={su} />}
      <div className="suono">
        <span className={`suono-invito${invito ? ' su' : ''}`} aria-hidden={!invito}>Accendi il suono. L’armatura si sente.</span>
        <button
          type="button"
          className={`suono-tasto${su ? ' su' : ''}`}
          aria-pressed={su}
          aria-label="Suono"
          title={su ? 'Spegni il suono' : 'Accendi il suono'}
          onClick={premi}
        >
          <span className="suono-barre" aria-hidden="true"><i /><i /><i /><i /></span>
          <span className="suono-scritta" aria-hidden="true">
            SUONO<span className="suono-stato"> · {su ? 'ACCESO' : 'SPENTO'}</span>
          </span>
        </button>
      </div>
    </>
  )
}

/* ————— Onde ASCII ————— */

const SEGNI = ['·', '·', '-', '~', '=', '*', '#']   // dal più quieto al più forte

function Onde({ attive }: { attive: boolean }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const [fermo, setFermo] = useState(() => !!fermoMq?.matches)

  useEffect(() => {
    if (!fermoMq) return
    const f = () => setFermo(fermoMq.matches)
    fermoMq.addEventListener('change', f)
    return () => fermoMq.removeEventListener('change', f)
  }, [])

  useEffect(() => {
    const cv = tela.current
    if (!cv || !attive || fermo) return
    const g = cv.getContext('2d')
    if (!g) return

    const stretto = innerWidth < 820
    const cw = stretto ? 12 : 10            // larghezza di una colonna di caratteri (px)
    const ch = 12                            // altezza di una riga
    const spec = new Uint8Array(256)
    let W = 0, H = 0, cols = 0, righe = 0, dpr = 1
    let ph = 0, prima = 0, raf = 0, ultimo = 0

    const misura = () => {
      dpr = Math.min(1.5, devicePixelRatio || 1)
      W = cv.clientWidth; H = cv.clientHeight
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      cols = Math.floor(W / cw); righe = Math.floor(H / ch)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.font = `${ch - 1}px 'JetBrains Mono', ui-monospace, monospace`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = '#F28C28'
    }
    misura()
    addEventListener('resize', misura)

    const disegna = (ora: number) => {
      raf = requestAnimationFrame(disegna)
      if (document.hidden) return
      if (ora - ultimo < 33) return            // al massimo 30 fotogrammi al secondo
      const dt = prima ? Math.min(0.1, (ora - prima) / 1000) : 0
      prima = ora; ultimo = ora

      const lv = livello()
      spettro(spec)
      ph += dt * (0.3 + lv * 9)                // nel silenzio quasi ferma, ai colpi corre
      g.clearRect(0, 0, W, H)
      const mezzo = (righe - 1) / 2
      for (let c = 0; c < cols; c++) {
        // ogni colonna ascolta una banda: scala logaritmica fra ~170 Hz e ~13 kHz
        const bin = Math.min(255, Math.round(2 * Math.pow(80, c / Math.max(1, cols - 1))))
        const s = spec[bin] / 255
        const amp = Math.min(1, lv * 0.8 + s * s * 0.9)
        const y = mezzo
          + Math.sin(c * 0.16 + ph) * amp * mezzo * 0.85
          + Math.sin(c * 0.045 - ph * 0.55) * amp * mezzo * 0.35
        const r = Math.max(0, Math.min(righe - 1, Math.round(y)))
        const k = Math.min(SEGNI.length - 1, Math.floor(amp * SEGNI.length))
        g.globalAlpha = 0.22 + amp * 0.78
        g.fillText(SEGNI[k], c * cw + cw / 2, r * ch + ch / 2)
        if (amp > 0.35) {                      // eco tenue sopra e sotto, solo quando c'è energia
          g.globalAlpha = (amp - 0.35) * 0.5
          const e = r + (y > r ? 1 : -1)
          if (e >= 0 && e < righe) g.fillText('·', c * cw + cw / 2, e * ch + ch / 2)
        }
      }
    }
    raf = requestAnimationFrame(disegna)

    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', misura)
      g.clearRect(0, 0, cv.width, cv.height)
    }
  }, [attive, fermo])

  if (fermo) return null
  return <canvas ref={tela} className={`suono-onde${attive ? ' su' : ''}`} aria-hidden="true" />
}

import { lazy, Suspense, useEffect, useState, type CSSProperties, type ComponentType } from 'react'
import ClickSpark from './reactbits/ClickSpark/ClickSpark'
import { B } from './roccia'
import Apertura from './sezioni/Apertura'
import Viste from './sezioni/Viste'
import Elmo from './sezioni/Elmo'
import Strati from './sezioni/Strati'
import Energia from './sezioni/Energia'
import Braccia from './sezioni/Braccia'
import Micro from './sezioni/Micro'
import Gambe from './sezioni/Gambe'
import Corredo from './sezioni/Corredo'
import Nucleo from './sezioni/Nucleo'

/* La vista da dentro l'elmo: tre prove, si sceglie con ?hud=a|b|c (senza parametro vale HUD). */
const HUD = 'c'
const prove: Record<string, () => Promise<{ default: ComponentType }>> = {
  a: () => import('./prove/HudA'), b: () => import('./prove/HudB'), c: () => import('./prove/HudC'),
}
const scelta = new URLSearchParams(location.search).get('hud') ?? HUD
const Dentro = lazy(prove[scelta] ?? prove[HUD])

/* Telefono (schermo stretto, deciso al caricamento): il racconto si accorcia a sei sezioni. */
const TELEFONO = matchMedia('(max-width: 820px)').matches

// id="top" sta sulla prima sezione (Apertura)
// Le foto si preparano prima che servano: una alla volta, a pagina ferma, così non si decodificano mentre si scorre.
function scaldaFoto() {
  const foto = [...document.querySelectorAll<HTMLImageElement>('main img')]
  let i = 0
  const prossima = () => {
    const im = foto[i++]; if (!im) return
    im.loading = 'eager'
    const poi = () => setTimeout(prossima, 60)
    im.decode().then(poi, poi)
  }
  setTimeout(prossima, 1200)
}

/* Le animazioni CSS delle sezioni lontane (più di uno schermo) si mettono in pausa: data-lontana sulla sezione,
   la regola sta in base.css. Le sezioni arrivate dopo (la vista da dentro l'elmo è pigra) si osservano appena compaiono. */
function pausaLontane() {
  const main = document.querySelector('main'); if (!main || typeof IntersectionObserver !== 'function') return () => {}
  const io = new IntersectionObserver(es => {
    for (const e of es) (e.target as HTMLElement).toggleAttribute('data-lontana', !e.isIntersecting)
  }, { rootMargin: '100% 0px' })
  const osserva = () => { for (const s of main.querySelectorAll(':scope > section')) io.observe(s) }
  const mo = new MutationObserver(osserva)
  osserva(); mo.observe(main, { childList: true })
  return () => { io.disconnect(); mo.disconnect() }
}

export default function App() {
  useEffect(() => { if (document.readyState === 'complete') scaldaFoto(); else addEventListener('load', scaldaFoto, { once: true }) }, [])
  // parte qualche secondo dopo il caricamento, quando le animazioni d'entrata (anche quelle delle sezioni lontane) sono finite
  useEffect(() => {
    let via = () => {}
    const id = setTimeout(() => { via = pausaLontane() }, 4000)
    return () => { clearTimeout(id); via() }
  }, [])
  const [sceso, setSceso] = useState(false)
  useEffect(() => {
    const leggi = () => setSceso(scrollY > 24)
    leggi(); addEventListener('scroll', leggi, { passive: true })
    return () => removeEventListener('scroll', leggi)
  }, [])
  return (
    <ClickSpark sparkColor={['#F28C28', '#ffffff']} sparkCount={10} sparkRadius={26} sparkSize={11} glow={0.6}>
      <header className={`nav${sceso ? ' is-scrolled' : ''}`}>
        <div className="nav-bar">
          <a className="nav-brand" href="#top" aria-label="RocciaTech, torna all'inizio">
            <img src={`${B}img/logo-roccia-tech.png?v=3`} alt="" width={32} height={32} />
            <span>RocciaTech.com</span>
          </a>
          <a className="nav-ig" href="https://www.instagram.com/therealgallo.recs/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" /></svg></a>
        </div>
      </header>

      <main>
        {TELEFONO ? (
          /* Telefono: nove sezioni, senza Energia (la sede la racconta il Nucleo) e senza la vista da dentro l'elmo. */
          <>
            <Apertura />
            <Viste />
            <Elmo />
            <Strati />
            <Braccia />
            <Micro />
            <Gambe />
            <Corredo />
            <Nucleo />
          </>
        ) : (
          <>
            <Apertura />
            <Viste />
            <Elmo />
            <Strati />
            <Energia />
            <Braccia />
            <Micro />
            <Gambe />
            <Corredo />
            <Suspense fallback={null}><Dentro /></Suspense>
            <Nucleo />
          </>
        )}
      </main>

      <footer className="foot">
        <p className="foot-motto">Il nuovo King non aspetta il futuro. Lo indossa.</p>
        <div className="foot-bands"><i /><i /><i /><i /><div className="ri"><div className="ri-riga"><p className="ri-nome"><b>©</b><a href="https://rocciaindustries.com/">Roccia Industries</a><span> · proprietà del nuovo King del Rap</span></p><nav className="ri-legali" aria-label="Note legali"><a href="termini.html">Termini</a><a href="privacy.html">Privacy</a><a href="privacy.html#cookie">Cookie</a></nav></div><ul className="ri-gemme">
          <li><a href="https://www.rocciamusic.com" style={{ '--g': '#28A833' } as CSSProperties} title="RocciaMusic.com · gemma del Tempo"><i />Music</a></li>
          <li><a href="https://rocciagames.com" style={{ '--g': '#E3000F' } as CSSProperties} title="RocciaGames.com · gemma della Realtà"><i />Games</a></li>
          <li><a href="https://rocciacards.com" style={{ '--g': '#47BCF6' } as CSSProperties} title="RocciaCards.com · gemma dello Spazio"><i />Cards</a></li>
          <li><a href="https://rocciaelixir.com" style={{ '--g': '#A06BEB' } as CSSProperties} title="RocciaElixir.com · gemma del Potere"><i />Elixir</a></li>
          <li><a href="https://rocciakarats.com" style={{ '--g': '#FFD23F' } as CSSProperties} title="RocciaKarats.com · gemma della Mente"><i />Karats</a></li>
          <li><a href="./" aria-current="page" style={{ '--g': '#F28C28' } as CSSProperties} title="RocciaTech.com · gemma dell'Anima"><i />Tech</a></li>
        </ul></div></div>
      </footer>
    </ClickSpark>
  )
}

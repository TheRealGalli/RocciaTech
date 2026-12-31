import { useEffect, type RefObject } from 'react'

/* Base comune a tutte le sezioni.
   useAvanza(ref, 'scena', fn) → scena "ferma": l'elemento è più alto dello schermo e contiene un figlio position:sticky.
                                 t va da 0 (la cima dell'elemento tocca la cima dello schermo) a 1 (il fondo tocca il fondo dello schermo).
   useAvanza(ref, 'passa', fn) → sezione normale: t va da 0 (la cima entra dal basso) a 1 (il fondo esce dall'alto).
   L'elemento riceve sempre la variabile CSS --t (0..1): molte animazioni si fanno solo in CSS con calc(var(--t)).
   fn(t, el), se data, è chiamata al massimo una volta per fotogramma e solo mentre l'elemento è vicino allo schermo.
   Un solo ascoltatore di scroll e un solo requestAnimationFrame per tutto il sito: non aggiungerne altri per leggere lo scorrimento. */
export const fermo = !import.meta.env.SSR && matchMedia('(prefers-reduced-motion: reduce)').matches   // meno movimento: mostrare lo stato finale
export const tocco = !import.meta.env.SSR && matchMedia('(pointer: coarse)').matches                  // telefoni e tablet: alleggerire
export const B = import.meta.env.BASE_URL
export const img = (nome: string) => `${B}img/${nome}.webp`
export const lim = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b)
/** tratto(t, a, b): 0 prima di a, 1 dopo b, lineare in mezzo. Per dividere una scena in fasi. */
export const tratto = (t: number, a: number, b: number) => lim((t - a) / (b - a))
export const dolce = (x: number) => x * x * (3 - 2 * x)

type Tipo = 'scena' | 'passa'
type Voce = { el: HTMLElement; tipo: Tipo; fn?: (t: number, el: HTMLElement) => void; t: number; nuovo: number }
const lista = new Set<Voce>()
let id = 0
/* Altezza stabile dello schermo. Su Safari innerHeight cambia quando la barra degli indirizzi rientra, e l'avanzamento
   di ogni scena saltava. Si misura una sonda alta 100svh (non cambia con la barra) e la si rilegge solo se cambia la larghezza. */
let altoS = 0, largoS = 0
const sonda = import.meta.env.SSR ? null : document.createElement('div')
if (sonda) sonda.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none'
const alto = () => {
  if (!sonda) return 0
  if (!altoS || innerWidth !== largoS) {
    if (!sonda.isConnected) document.documentElement.appendChild(sonda)
    largoS = innerWidth; altoS = sonda.offsetHeight || innerHeight
  }
  return altoS
}
// sul computer la finestra si ridimensiona anche solo in altezza: lì si rilegge sempre
if (!import.meta.env.SSR) addEventListener('resize', () => { if (!tocco || innerWidth !== largoS) altoS = 0 })
const giro = () => {
  id = 0
  const H = alto()
  // prima tutte le letture, poi tutte le scritture: un solo calcolo d'impaginazione per fotogramma, non uno per sezione
  for (const s of lista) {
    const R = s.el.getBoundingClientRect()
    s.nuovo = R.bottom < -H * 0.5 || R.top > H * 1.5 ? -1
      : s.tipo === 'scena' ? lim(-R.top / Math.max(R.height - H, 1)) : lim((H - R.top) / (R.height + H))
  }
  for (const s of lista) {
    const t = s.nuovo
    if (t < 0 || Math.abs(t - s.t) < 0.0004) continue
    s.t = t
    s.el.style.setProperty('--t', t.toFixed(4))
    s.fn?.(t, s.el)
  }
}
const chiedi = () => { if (!id) id = requestAnimationFrame(giro) }
if (!import.meta.env.SSR) {
  addEventListener('scroll', chiedi, { passive: true })
  addEventListener('resize', chiedi)
  addEventListener('load', chiedi)
}

export function useAvanza<T extends HTMLElement>(ref: RefObject<T | null>, tipo: Tipo = 'passa', fn?: (t: number, el: HTMLElement) => void) {
  useEffect(() => {
    const el = ref.current; if (!el) return
    const v: Voce = { el, tipo, fn, t: -1, nuovo: -1 }
    lista.add(v); chiedi()
    return () => { lista.delete(v) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, tipo])
}

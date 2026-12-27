import { lazy, StrictMode, Suspense, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'

// Due ingressi indipendenti, anche per gli stili e le prove storiche dell'elmo.
const query = new URLSearchParams(location.search)
const armatura = query.has('armatura') || query.has('hud') || query.has('intro')
const Pagina = armatura ? lazy(() => import('./App')) : lazy(() => import('./Home'))

// A reload can inherit both a section hash and the last scroll offset.
// Start a new visit at the hero. Preserve explicit deep links and the
// browser's back/forward history, including the return from the armour.
const navigation = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)
  ?.type
const startAtTop = !armatura && navigation !== 'back_forward' && (!location.hash || navigation === 'reload')
if (startAtTop) {
  history.scrollRestoration = 'manual'
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
}

function Ingresso() {
  useLayoutEffect(() => {
    if (startAtTop) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      // Restore native history handling once the initial navigation settles.
      const id = requestAnimationFrame(() => {
        history.scrollRestoration = 'auto'
      })
      return () => cancelAnimationFrame(id)
    }
    const id = location.hash.slice(1)
    if (id && navigation !== 'back_forward')
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return <Pagina />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Ingresso />
    </Suspense>
  </StrictMode>,
)

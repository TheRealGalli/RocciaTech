import { lazy, StrictMode, Suspense, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'

// Due ingressi indipendenti, anche per gli stili e le prove storiche dell'elmo.
const query = new URLSearchParams(location.search)
const armatura = query.has('armatura') || query.has('hud') || query.has('intro')
const Pagina = armatura ? lazy(() => import('./App')) : lazy(() => import('./Home'))

function Ingresso() {
  // Il browser può aver già cercato l'ancora prima che sia arrivato il modulo.
  useLayoutEffect(() => {
    const id = location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return <Pagina />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><Ingresso /></Suspense>
  </StrictMode>,
)

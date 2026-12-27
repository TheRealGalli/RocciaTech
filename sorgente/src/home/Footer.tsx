import type { CSSProperties } from 'react'
import './footer.css'

const offline = location.protocol === 'file:'
const B = offline ? 'https://rocciatech.com/' : import.meta.env.BASE_URL

const gems = [
  ['Music', 'https://www.rocciamusic.com', '#28A833', 'del Tempo'],
  ['Games', 'https://rocciagames.com', '#E3000F', 'della Realtà'],
  ['Cards', 'https://rocciacards.com', '#47BCF6', 'dello Spazio'],
  ['Elixir', 'https://rocciaelixir.com', '#A06BEB', 'del Potere'],
  ['Karats', 'https://rocciakarats.com', '#FFD23F', 'della Mente'],
  ['Tech', '#mcp', '#F28C28', 'dell’Anima'],
]

export default function Footer({ armor = false }: { armor?: boolean }) {
  const home = armor ? (offline ? location.pathname : './') : '#mcp'
  return (
    <footer className="tech-foot">
      <div className="tech-foot-row">
        <p className="tech-foot-motto">Il nuovo King non aspetta il futuro. Lo indossa.</p>
        <a href={B + 'termini.html'}>Termini</a>
      </div>
      <div className="tech-foot-row">
        <p className="tech-foot-owner">
          <a href="https://rocciaindustries.com/">
            <b>©</b> Roccia Industries
          </a>
          <span> · proprietà del nuovo King del Rap</span>
        </p>
        <nav className="tech-foot-legal" aria-label="Informative">
          <a href={B + 'privacy.html'}>Privacy</a>
          <a href={B + 'privacy.html#cookie'}>Cookie</a>
        </nav>
      </div>
      <nav className="tech-foot-gems" aria-label="Siti Roccia Industries">
        {gems.map(([name, href, color, gem]) => (
          <a
            key={name}
            href={name === 'Tech' ? home : href}
            title={`Roccia${name}.com · gemma ${gem}`}
            aria-current={name === 'Tech' && !armor ? 'page' : undefined}
            style={{ '--gem': color } as CSSProperties}
          >
            <i aria-hidden="true" />
            {name}
          </a>
        ))}
      </nav>
    </footer>
  )
}

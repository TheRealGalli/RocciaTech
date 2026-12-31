import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import './header.css'

const links = [
  ['mcp', 'Roccia MCP'],
  ['tecnologia', 'Audio'],
  ['vision', 'Vision'],
  ['roadmap', 'Roadmap'],
  ['hardware', 'Hardware'],
]

export default function Header() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState('mcp')
  const header = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const sections = links.map(([id]) => document.getElementById(id))
    function update() {
      setScrolled(window.scrollY > 24)
      const line = Math.max(100, window.innerHeight * 0.3)
      const current = [...sections].reverse().find((section) => {
        const rect = section?.getBoundingClientRect()
        return rect && rect.top <= line
      })
      setActive(current?.id ?? '')
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const mq = window.matchMedia('(max-width: 720px)')
    const close = () => setOpen(false)
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) close()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        button.current?.focus()
      }
    }
    mq.addEventListener('change', close)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      mq.removeEventListener('change', close)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header
      ref={header}
      className="tech-nav"
      data-scrolled={scrolled || open}
      onClick={(event) => {
        if ((event.target as Element).closest('a')) setOpen(false)
      }}
    >
      <div className="tech-nav-bar">
        <a className="tech-nav-logo" href="#mcp" aria-label="RocciaTech.com, torna all’inizio">
          <img
            src={import.meta.env.BASE_URL + 'img/logo-roccia-tech.png?v=5'}
            alt=""
            width={32}
            height={32}
          />
          <span>RocciaTech.com</span>
        </a>
        <button
          ref={button}
          type="button"
          className="tech-nav-menu"
          aria-expanded={open}
          aria-controls="tech-nav-links"
          aria-label={open ? 'Chiudi menu' : 'Apri menu'}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? 'close' : 'menu'} size={22} />
        </button>
        <nav id="tech-nav-links" className="tech-nav-links" aria-label="Principale" data-open={open}>
          {links.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <a
          className="tech-nav-ig"
          href="https://www.instagram.com/therealgallo.recs/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Instagram"
          title="Instagram"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <rect
              x="3"
              y="3"
              width="18"
              height="18"
              rx="5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
          </svg>
        </a>
      </div>
    </header>
  )
}

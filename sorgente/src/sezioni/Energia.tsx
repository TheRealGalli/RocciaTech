import { useRef } from 'react'
import { useAvanza, tratto, dolce, fermo, img } from '../roccia'
import { suona } from '../suono'
import Voce, { type Vita } from '../Voce'
import './energia.css'

/* Energia: «un gesto e si cambia». Scena ferma in tre tempi, tutta guidata dallo scorrimento.
   Tempo 1 (t 0 → .34): il busto col modulo estratto; un esagono si traccia attorno alla sede,
                        sei contatti si accendono in ambra, la lettura di strumento si assesta su «MODULO · INSERITO».
   Passaggio (t .36 → .54): il busto esce in alto, la schiena entra dal basso.
   Tempo 2 (t .52 → .74): due riquadri sottili sulle batterie, una lista di controllo che si spunta.
   Tempo 3 (t .76 → 1): una frase sola; le tre parole finali si accendono una dopo l'altra, poi «Per ora.».
   Niente setState: la funzione scrive variabili CSS e classi direttamente sui nodi. */

// Esagono attorno alla sede, in pixel dell'immagine modulo-energia (1024×1024), misurato sulla foto.
const ESAGONO = 'M404 280 L538 281 L592 383 L516 519 L389 512 L331 380 Z'
// Sei contatti di rame sui lati della sede, in senso orario dall'alto.
const CONTATTI: [number, number][] = [[475, 313], [540, 340], [535, 450], [455, 498], [385, 440], [400, 338]]
// Le due batterie sulla schiena, in pixel dell'immagine retro (864×1152): x, y, larghezza, altezza.
const BATTERIE: [number, number, number, number][] = [[345, 241, 67, 128], [458, 241, 69, 128]]

// voci delle batterie (componente comune Voce): nascono coi riquadri, spariscono prima della frase finale
const VITA_B = (i: number): Vita => [0.53 + i * 0.03, 0.61 + i * 0.03, 0.71 + i * 0.015, 0.77 + i * 0.015]

// telefono (stessa condizione del CSS): la frase finale aspetta che il testo della schiena sia uscito del tutto
const TEL = typeof matchMedia !== 'undefined' && matchMedia('(max-width:819px), (pointer:coarse) and (max-width:1024px)').matches
const Z: [number, number] = TEL ? [0.785, 0.86] : [0.74, 0.82]

const SPUNTE = ['Un modulo nel petto', 'Due batterie sulla schiena', 'Si sostituiscono senza attrezzi']
const PAROLE = ['camminare,', 'colpire,', 'vedere.']

// Letture di strumento: testo finale e finestra di t in cui si assesta.
const LETTURE = [
  { tag: 'SEDE', finale: 'ESAGONALE', a: 0.03, b: 0.13 },
  { tag: 'STATO', finale: 'MODULO · ESTRAIBILE', a: 0.18, b: 0.3 },
]
const SEGNI = '#/<>=+*01:_'

// Testo che «si assesta»: i primi caratteri sono già quelli veri, gli altri cambiano a caso.
function assesta(finale: string, p: number) {
  if (p >= 1) return finale
  if (p <= 0) return finale.replace(/[^ ·]/g, '-')
  const fissi = Math.floor(p * finale.length)
  let s = ''
  for (let i = 0; i < finale.length; i++) {
    const c = finale[i]
    s += i < fissi || c === ' ' || c === '·' ? c : SEGNI[(Math.random() * SEGNI.length) | 0]
  }
  return s
}

export default function Energia() {
  const ref = useRef<HTMLElement>(null)
  const agganciato = useRef(false)

  useAvanza(ref, 'scena', (t, el) => {
    if (fermo) return
    const s = el.style
    // fasi continue → variabili CSS
    s.setProperty('--h', tratto(t, 0.03, 0.24).toFixed(4))              // esagono che si traccia
    s.setProperty('--o1', (1 - tratto(t, 0.34, 0.42)).toFixed(4))        // testo del tempo 1
    s.setProperty('--x', dolce(tratto(t, 0.36, 0.54)).toFixed(4))        // busto su, schiena dentro
    s.setProperty('--o2', (tratto(t, 0.47, 0.55) * (1 - tratto(t, 0.72, 0.78))).toFixed(4)) // testo del tempo 2
    s.setProperty('--r', tratto(t, 0.52, 0.6).toFixed(4))                // riquadri sulle batterie
    s.setProperty('--z', dolce(tratto(t, Z[0], Z[1])).toFixed(4))        // frase finale

    // soglie discrete → classi
    const accendi = (sel: string, soglie: (i: number) => number, classe: string) =>
      el.querySelectorAll<Element>(sel).forEach((n, i) => n.classList.toggle(classe, t >= soglie(i)))
    accendi('.e-contatto', i => 0.1 + i * 0.03, 'on')
    accendi('.e-spunta', i => 0.57 + i * 0.055, 'on')
    accendi('.e-parola', i => 0.84 + i * 0.05, 'on')
    el.querySelector('.e-perora')?.classList.toggle('on', t >= 0.97)

    // letture di strumento
    el.querySelectorAll<HTMLElement>('.e-valore').forEach((n, i) => {
      const L = LETTURE[i]
      const testo = assesta(L.finale, tratto(t, L.a, L.b))
      if (n.textContent !== testo) n.textContent = testo
      n.classList.toggle('fisso', t >= L.b)
    })

    // suono: una volta sola quando il modulo risulta inserito; si riarma tornando indietro
    if (t >= LETTURE[1].b && !agganciato.current) { agganciato.current = true; suona('aggancio') }
    else if (t < 0.15) agganciato.current = false
  })

  // con «meno movimento» tutto nasce già nello stato finale
  const on = fermo ? ' on' : ''

  return (
    <section ref={ref} className={'s-energia' + (fermo ? ' e-fermo' : '')} id="energia" aria-labelledby="energia-titolo">
      <div className="e-palco">
        <div className="e-vista">
          <figure className="e-busto">
            <img src={img('modulo-energia')} width={1024} height={1024} loading="lazy" decoding="async"
              alt="Il busto di Fanteria 01 con la sede esagonale aperta e, davanti, il modulo di energia estratto, con contatti di rame e alette" />
            <svg className="e-sopra" viewBox="0 0 1024 1024" aria-hidden="true">
              <path className="e-esagono" d={ESAGONO} pathLength={100} />
              {CONTATTI.map(([x, y], i) => (
                <g key={i} className={'e-contatto' + on}>
                  <circle className="e-alone" cx={x} cy={y} r={20} />
                  <circle className="e-punto" cx={x} cy={y} r={7} />
                </g>
              ))}
            </svg>
          </figure>
          <figure className="e-schiena">
            <img src={img('retro')} width={864} height={1152} loading="lazy" decoding="async"
              alt="Fanteria 01 vista da dietro: la spina a segmenti e, ai lati, due batterie rettangolari" />
            <svg className="e-sopra" viewBox="0 0 864 1152" aria-hidden="true">
              {BATTERIE.map(([x, y, w, h], i) => (
                <rect key={i} className="e-riquadro" x={x} y={y} width={w} height={h} pathLength={100} />
              ))}
            </svg>
            {BATTERIE.map(([x, y, w, h], i) => (
              <Voce key={i} scena={ref} vita={VITA_B(i)} x={((x + w / 2) / 864) * 100} y={((y + h / 2) / 1152) * 100}
                lato={i ? 'dx' : 'sx'} lungo={15} lungoTel={1.1} nome={'Batteria ' + (i + 1)} />
            ))}
          </figure>
        </div>

        <div className="e-testi">
          <div className="e-t1">
            <span className="eyebrow">Energia</span>
            <h2 className="h2" id="energia-titolo">Si cambia<br />in un gesto.</h2>
            <p className="lead">Nel petto c’è una sede esagonale. Oggi ci entra un modulo che si cambia in un gesto.</p>
            <dl className="e-lettura">
              {LETTURE.map(L => (
                <div key={L.tag}>
                  <dt>{'> ' + L.tag}</dt>
                  <dd>
                    <span className={'e-valore' + (fermo ? ' fisso' : '')} aria-hidden="true">{fermo ? L.finale : assesta(L.finale, 0)}</span>
                    <span className="solo-lettori">{L.finale}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="e-t2">
            <span className="eyebrow">La schiena</span>
            <p className="lead">Sulla schiena, altre due. Si sfilano con una mano.</p>
            <ul className="e-lista">
              {SPUNTE.map(v => <li key={v} className={'e-spunta' + on}><i aria-hidden="true" />{v}</li>)}
            </ul>
          </div>
        </div>

        <div className="e-t3">
          <p className="e-frase">
            Basta per{' '}
            {PAROLE.map((p, i) => (
              <span key={p}>
                <span className={'e-parola' + on} data-p={p}>{p}</span>{i < PAROLE.length - 1 ? ' ' : ''}
              </span>
            ))}
          </p>
          <p className={'e-perora' + on}>Per adesso.</p>
        </div>
      </div>
    </section>
  )
}

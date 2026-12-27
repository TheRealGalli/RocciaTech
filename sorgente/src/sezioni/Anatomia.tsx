import { useRef, useState, type CSSProperties } from 'react'
import { img } from '../roccia'
import './anatomia.css'

// Coordinate sulle due tavole 1024 × 1536. Il dettaglio usa la stessa immagine della figura.
const parti = [
  {
    nome: 'Elmo', x: 526, y: 128, cx: 475, cy: 141,
    testi: [
      'Tre obiettivi sopra la visiera. La linea rossa segue il profilo del casco fino alla tempia.',
      'Sotto il guscio, un’imbottitura circonda l’orecchio. Il cavo passa dietro la nuca, lontano dalla visiera.',
    ],
    prova: 'Verificare il campo visivo, la ventilazione e l’apertura manuale della visiera a corrente interrotta.',
  },
  {
    nome: 'Busto', x: 390, y: 391, cx: 490, cy: 388,
    testi: [
      'La sede esagonale resta libera al centro del petto. Due agganci alle spalle permettono di togliere il mantello.',
      'L’imbrago circonda il torace e lascia accesso alla sede. Sul dorso si vede una delle due batterie.',
    ],
    prova: 'Provare l’estrazione del modulo con i guanti e controllare che le cinghie lascino spazio al respiro.',
  },
  {
    nome: 'Gomito', x: 634, y: 545, cx: 587, cy: 535,
    testi: [
      'Due gusci separati lasciano scoperta la piega del gomito. Il tessuto si raccoglie quando il braccio si chiude.',
      'Il cavo segue la guida esterna del braccio. Vicino al perno serve un tratto libero per assecondare la flessione.',
    ],
    prova: 'Misurare la corsa del cavo con il braccio disteso e flesso. Controllare i punti in cui potrebbe restare pizzicato.',
  },
  {
    nome: 'Anca', x: 492, y: 693, cx: 480, cy: 695,
    testi: [
      'Le piastre del fianco terminano sopra la coscia. Fra i due bordi resta una fascia di tessuto flessibile.',
      'La cintura collega il supporto dorsale alla guida della coscia. Lo snodo laterale accompagna il passo in avanti.',
    ],
    prova: 'Il solo perno laterale limita i movimenti. Studiare anche la rotazione della coscia e l’apertura laterale della gamba.',
  },
  {
    nome: 'Guanto', x: 510, y: 805, cx: 495, cy: 799,
    testi: [
      'Piccole placche seguono le falangi. Il bordo dell’avambraccio si ferma prima del polso.',
      'La guida termina sull’avambraccio. Il polsino in tessuto lascia il guanto indipendente dal telaio.',
    ],
    prova: 'Provare la presa su oggetti di diametro diverso e verificare che la mano raggiunga le fibbie di sgancio.',
  },
  {
    nome: 'Ginocchio', x: 540, y: 1057, cx: 495, cy: 1052,
    testi: [
      'Il guscio davanti al ginocchio è separato dalle piastre di coscia e stinco. Dietro resta spazio per la flessione.',
      'Due fasce tengono le guide a contatto con la gamba. Il perno laterale indica il punto di raccordo fra le aste.',
    ],
    prova: 'Confrontare il movimento del ginocchio con quello dello snodo. Verificare lo scorrimento delle fasce durante la flessione.',
  },
  {
    nome: 'Caviglia', x: 588, y: 1388, cx: 509, cy: 1377,
    testi: [
      'Lo stivale si piega sul collo del piede. Il bordo della piastra tibiale lascia libera la parte anteriore della scarpa.',
      'La guida laterale arriva al rinforzo del tallone. Il punto di rotazione si trova accanto al malleolo.',
    ],
    prova: 'Controllare l’appoggio dal tallone alla punta e misurare quanto la guida limita i movimenti laterali del piede.',
  },
]
const viste = ['Esterno', 'Interno'] as const
const foto = [img('f01-esterno'), img('f01-interno')]
const alt = ['Fanteria 01 di profilo con piastre blu notte e mantello rosso', 'Fanteria 01 senza mantello e piastre, con imbrago, guide e cablaggio a vista']
const numero = (n: number) => String(n + 1).padStart(2, '0')

export default function Anatomia() {
  const [indice, seleziona] = useState(0)
  const [vista, cambia] = useState(0)
  const dialogo = useRef<HTMLDialogElement>(null)
  const parte = parti[indice]
  const muovi = (passo: number) => seleziona((indice + passo + parti.length) % parti.length)
  const dettaglio = (v: number) => (
    <div className="an-ritaglio" aria-hidden="true">
      <img src={foto[v]} alt="" width="1024" height="1536"
        style={{ left: (50 - parte.cx / 4) + '%', top: '50%', transform: 'translateY(-' + (parte.cy / 15.36) + '%)' }} />
    </div>
  )
  const frecce = (
    <div className="an-frecce">
      {[-1, 1].map(p => <button key={p} type="button" aria-label={p < 0 ? 'Parte precedente' : 'Parte successiva'} onClick={() => muovi(p)}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d={p < 0 ? 'M13 4l-6 6 6 6' : 'M7 4l6 6-6 6'} />
        </svg>
      </button>)}
    </div>
  )
  return (
    <section className="s-anatomia" id="top" aria-labelledby="an-titolo">
      <div className="an-palco">
        <div className="an-intro">
          <p className="eyebrow">L’armatura del nuovo King</p>
          <h1 id="an-titolo">Fanteria <span>01</span></h1>
          <p className="an-invito">Sotto le placche, un telaio segue il corpo. Scegli un punto per vederlo da vicino.</p>
          <div className="an-viste" role="group" aria-label="Vista dell’armatura">
            {viste.map((v, i) => <button key={v} type="button" aria-pressed={vista === i} onClick={() => cambia(i)}>
              <svg width="19" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                {i === 0 ? <path d="M10 1.5 18 6v8l-8 4.5L2 14V6Z M2 6l8 4.5L18 6M10 10.5v8"/> :
                  <path d="m10 2 8 4-8 4-8-4Z M2 10l8 4 8-4M2 14l8 4 8-4"/>}
              </svg>{v}
            </button>)}
          </div>
        </div>

        <div className="an-tavola">
          <div className="an-asse" aria-hidden="true" />
          <div className="an-corpo">
            {foto.map((src,i) => <img className="an-foto" key={src} src={src} alt={alt[i]} aria-hidden={i !== vista}
              width="1024" height="1536" fetchPriority={i === 0 ? 'high' : 'auto'} draggable="false" />)}
            <div className="an-punti" role="group" aria-label="Parti dell’armatura">
              {parti.map((p,i) => <button key={p.nome} type="button" onClick={() => seleziona(i)} aria-pressed={indice === i}
                style={{ '--px': p.x / 10.24 + '%', '--py': p.y / 15.36 + '%' } as CSSProperties}>
                <i aria-hidden="true" /><span><b>{numero(i)}</b>{p.nome}</span>
              </button>)}
            </div>
          </div>
        </div>

        <div className="an-info">
          <div className="an-riga"><span><b>{numero(indice)}</b> / {numero(parti.length - 1)}</span>
            <button type="button" className="an-apri" aria-haspopup="dialog" onClick={() => dialogo.current?.showModal()}>Confronta ↗</button>{frecce}</div>
          <div className="an-scheda" aria-live="polite" aria-atomic="true">
            <button type="button" className="an-mini" onClick={() => dialogo.current?.showModal()} aria-label={'Confronta esterno e interno · ' + parte.nome} aria-haspopup="dialog">
              {dettaglio(vista)}
              <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M12 6h6v6M12 18H6v-6M6 18 18 6"/>
              </svg>
            </button>
            <div><h2>{parte.nome}</h2><p>{parte.testi[vista]}</p></div>
          </div>
        </div>
        <div className="an-fine">
          <a href="#lati"><span aria-hidden="true">↓</span> Entra nel racconto</a>
          <span>Vista laterale &nbsp; / &nbsp; Studio di forma</span>
        </div>
      </div>
      <dialog ref={dialogo} aria-labelledby="an-confronto" onClick={e => { if (e.target === e.currentTarget) dialogo.current?.close() }}>
        <div className="an-contenuto">
          <div className="an-riga"><h2 id="an-confronto">{numero(indice)} &nbsp; {parte.nome}</h2>
            <button type="button" className="an-chiudi" aria-label="Chiudi confronto" onClick={() => dialogo.current?.close()}>×</button>
          </div>
          <div className="an-coppia">{viste.map((v,i) => <div key={v}>{dettaglio(i)}<h3>{v}</h3><p>{parte.testi[i]}</p></div>)}</div>
          <div className="an-prova"><div aria-live="polite"><h3>Da verificare</h3><p>{parte.prova}</p></div>{frecce}</div>
        </div>
      </dialog>
    </section>
  )
}

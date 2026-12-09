import { createElement, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAvanza, tratto, dolce, lim, fermo, tocco, img } from '../roccia'
import { fondo } from '../suono'
import { vira } from './hudc-vira'
import { creaSpinta, type Lato, type Spinta } from './hudc-spinta'
import './hudc.css'

/* Dentro l'elmo · variante C: realtà aumentata sul sito stesso.
   La visiera si chiude; al buio l'armatura fa l'autodiagnosi; poi le telecamere riprendono un'altra Fanteria 01
   (le foto vere, virate in rosso/ambra una volta sola su canvas). L'interfaccia aggancia l'unità, ne traccia i giunti,
   ispeziona elmo, sede e propulsore; infine una linea di mira cerca il tuo mirino, l'elmo legge la mira prima dello
   sparo e l'unità esce dalla linea con lo scarto più breve (spinta dal lato opposto): il colpo passa dove stava,
   lascia un'ombra in caratteri e incrina la visiera nell'aria vuota. Alla fine la visiera si riapre sulla foto a colori.

   Griglia (schermo largo): fascia alta (stato · bussola · ottica) | colonna sinistra = registro che si accumula |
   margini della figura = etichette dei giunti con il loro filo | centro = figura, foto ravvicinate, mirino, linea di mira |
   colonna destra = scheda del momento (dissolvenza incrociata fra una e l'altra) | fascia bassa = pannelli fissi.
   Scorrimento: useAvanza → applica(t) scrive variabili CSS e poche trasformazioni; la fase cambia solo come attributo.
   Tempo reale (un solo requestAnimationFrame, acceso solo con la sezione in vista): mirino, molla dello scarto,
   sequenza dello sparo, incrinatura della visiera. */

// ── linea del tempo (frazioni di t) ─────────────────────────────────────────────
// 0–0.08 visiera · 0.09–0.2 autodiagnosi al buio · 0.2–0.285 quadro, fuoco, esposizione · 0.285–0.37 aggancio
// 0.37–0.73 tre dettagli · 0.73–0.89 anticipa chi spara (interattiva) · 0.9–0.97 la visiera si riapre
const D = [0.37, 0.49, 0.61]                      // tre dettagli da 0.12
const L = 0.12
const g = (j: number, q: number) => D[j] + q * L  // da tempo locale del dettaglio j a t globale
const M0 = 0.73, M1 = 0.89                        // anticipa chi spara
const gm = (m: number) => M0 + m * (M1 - M0)
const DIAG = [0.106, 0.182]                       // le righe dell'autodiagnosi scorrono qui
const F = 0.008                                   // durata delle dissolvenze incrociate (in t)
const campana = (t: number, c: number, r: number) => { const d = Math.abs(t - c) / r; return d >= 1 ? 0 : dolce(1 - d) }

// ── autodiagnosi: i sottosistemi veri di Fanteria 01, in breve; a destra lo stato di ciascuno (mai un «OK» generico) ──
const AVVIO: [string, string][] = [
  ['Elmo · alimentazione', 'Accesa'], ['Telecamere · fronte', '3/3'], ['Micro telecamere', '360°'], ['Schermi · occhi', '2/2'],
  ['Voce · microfono', 'In ascolto'], ['Ventola · nuca', 'Attiva'], ['Tuta · sensori nella trama', 'Attivi'],
  ['Giunti · braccia', 'Motori pronti'], ['Giunti · gambe', 'Motori pronti'], ['Modulo energia · petto', 'Inserito'],
  ['Batterie · schiena', '2/2'], ['Propulsori · palmi', 'Pronti'], ['Diffusori · colletto', 'Corona'],
]
const NA = AVVIO.length

// ── l'unità alleata: punti in pixel della foto «intera» (864×1152), misurati sull'immagine ──────
// sx/dx = lato di chi guarda. La figura occupa x 205–735, y 55–1075; mantello fra x 555 e 655.
const GIUNTI = {
  testa: [432, 138], collo: [432, 232], bacino: [424, 532],
  spallaS: [296, 288], gomitoS: [262, 428], polsoS: [238, 556],
  spallaD: [558, 268], gomitoD: [612, 332], polsoD: [652, 290],
  ancaS: [312, 550], ginS: [338, 788], cavS: [320, 1000],
  ancaD: [530, 544], ginD: [512, 790], cavD: [542, 1010],
} as const
type Giunto = keyof typeof GIUNTI
const OSSA: [Giunto, Giunto][] = [
  ['testa', 'collo'], ['collo', 'bacino'], ['collo', 'spallaS'], ['collo', 'spallaD'],
  ['spallaS', 'gomitoS'], ['spallaD', 'gomitoD'], ['bacino', 'ancaS'], ['bacino', 'ancaD'],
  ['gomitoS', 'polsoS'], ['gomitoD', 'polsoD'], ['ancaS', 'ginS'], ['ancaD', 'ginD'],
  ['ginS', 'cavS'], ['ginD', 'cavD'],
]
const ESAGONO = '376,284 404,284 418,312 404,340 376,340 362,312'   // la sede nel petto

// etichette fuori dalla sagoma: una colonna a sinistra (finisce a x 176) e una a destra (comincia a x 756),
// righe distribuite in altezza; il filo va dalla riga al punto con un gomito
const XS = 176, XD = 756
type Etichetta = { p: readonly [number, number]; nome: string; y: number; lato: 'sx' | 'dx' }
const ETICHETTE: Etichetta[] = [
  { p: GIUNTI.spallaS, nome: 'Spalla', y: 252, lato: 'sx' },
  { p: GIUNTI.gomitoS, nome: 'Gomito', y: 400, lato: 'sx' },
  { p: GIUNTI.ancaS, nome: 'Anca', y: 530, lato: 'sx' },
  { p: [234, 612], nome: 'Mano', y: 660, lato: 'sx' },
  { p: GIUNTI.ginS, nome: 'Ginocchio', y: 800, lato: 'sx' },
  { p: GIUNTI.cavS, nome: 'Caviglia', y: 985, lato: 'sx' },
  { p: GIUNTI.testa, nome: 'Elmo', y: 108, lato: 'dx' },
  { p: [667, 243], nome: 'Palmo', y: 300, lato: 'dx' },
  { p: [614, 600], nome: 'Mantello', y: 560, lato: 'dx' },
  { p: GIUNTI.ginD, nome: 'Ginocchio', y: 800, lato: 'dx' },
  { p: GIUNTI.cavD, nome: 'Caviglia', y: 1000, lato: 'dx' },
]
const filo = (e: Etichetta) => {
  const x0 = e.lato === 'sx' ? XS + 6 : XD - 6, x1 = e.lato === 'sx' ? XS + 26 : XD - 26
  return `${x0},${e.y} ${x1},${e.y} ${e.p[0]},${e.p[1]}`
}

// ── zone sensibili per il mirino (pixel della foto): la prima che contiene il punto vince ─────
type Zona = { n: string; c?: readonly [number, number, number]; r?: readonly [number, number, number, number] }
const ZONE: Zona[] = [
  { n: 'Palmo · propulsore', c: [667, 240, 50] },
  { n: 'Elmo · telecamere', r: [362, 52, 504, 228] },
  { n: 'Sede · petto', r: [356, 276, 424, 348] },
  { n: 'Spalla', c: [296, 290, 40] }, { n: 'Spalla', c: [560, 262, 42] },
  { n: 'Braccio', r: [585, 280, 700, 372] },
  { n: 'Mano', r: [198, 556, 272, 668] },
  { n: 'Braccio', r: [205, 320, 300, 556] },
  { n: 'Petto · grafene', r: [300, 230, 545, 500] },
  { n: 'Ginocchio', c: [338, 788, 48] }, { n: 'Ginocchio', c: [512, 790, 48] },
  { n: 'Bacino', r: [298, 500, 556, 640] },
  { n: 'Stivale', r: [232, 975, 385, 1080] }, { n: 'Stivale', r: [488, 985, 602, 1092] },
  { n: 'Gamba', r: [280, 640, 425, 975] }, { n: 'Gamba', r: [445, 640, 590, 985] },
  { n: 'Mantello', r: [540, 330, 660, 935] }, { n: 'Mantello', r: [262, 560, 300, 930] },
]
// punti d'interesse per il moto automatico del mirino (telefono fermo, nessun puntatore)
const PUNTI: [number, number][] = [[432, 132], [390, 312], [667, 243], [338, 788], [612, 560], [296, 290]]
// gli ugelli dei propulsori (pixel della foto): il palmo alzato sul lato destro dello schermo, la mano bassa sul sinistro
const UGELLI: Record<Lato, readonly [number, number]> = { dx: [676, 236], sx: [228, 620] }

/* ── la sagoma dell'unità per la geometria dello scarto: griglia NX×NY, celle di CEL px della foto ──────
   Prima si ricava dalle zone sensibili (subito disponibile), poi dall'alfa vera della foto. Ogni riga è riempita
   fra la cella piena più a sinistra e quella più a destra: «fuori dalla linea» vale per l'intera sagoma,
   compresi i vuoti fra braccio e busto o fra le gambe. Il bordo (dalla maschera grezza) disegna l'ombra in caratteri. */
const CEL = 16, NX = 864 / CEL, NY = 1152 / CEL
type Sagoma = { g: Uint8Array; x0: number; x1: number; y0: number; y1: number; rl: Int16Array; rr: Int16Array; bordo: Int16Array; nb: number }
function chiudiSagoma(grezza: Uint8Array): Sagoma {
  let n = 0
  for (let i = 0; i < grezza.length; i++) n += grezza[i]
  if (n < 20) {                                   // maschera vuota o illeggibile: il riquadro della figura
    grezza.fill(0)
    const j0 = Math.floor(55 / CEL), j1 = Math.floor(1075 / CEL), i0 = Math.floor(205 / CEL), i1 = Math.floor(735 / CEL)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grezza[j * NX + i] = 1
  }
  const g = new Uint8Array(NX * NY), rl = new Int16Array(NY).fill(-1), rr = new Int16Array(NY).fill(-1), b: number[] = []
  const piena = (i: number, j: number) => i >= 0 && j >= 0 && i < NX && j < NY && grezza[j * NX + i] === 1
  let x0 = NX, x1 = -1, y0 = NY, y1 = -1
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      if (!piena(i, j)) continue
      if (rl[j] < 0) rl[j] = i
      rr[j] = i
      if (!piena(i - 1, j) || !piena(i + 1, j) || !piena(i, j - 1) || !piena(i, j + 1)) b.push(i, j)
    }
    if (rl[j] < 0) continue
    for (let i = rl[j]; i <= rr[j]; i++) g[j * NX + i] = 1
    if (rl[j] < x0) x0 = rl[j]
    if (rr[j] > x1) x1 = rr[j]
    if (j < y0) y0 = j
    y1 = j
  }
  return { g, x0, x1, y0, y1, rl, rr, bordo: Int16Array.from(b), nb: b.length / 2 }
}
function sagomaDaZone(): Sagoma {
  const g = new Uint8Array(NX * NY), r = CEL / 2
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const fx = (i + 0.5) * CEL, fy = (j + 0.5) * CEL
    for (const z of ZONE) {
      if (z.c) { const dx = fx - z.c[0], dy = fy - z.c[1], q = z.c[2] + r; if (dx * dx + dy * dy < q * q) { g[j * NX + i] = 1; break } }
      else if (z.r && fx >= z.r[0] - r && fx <= z.r[2] + r && fy >= z.r[1] - r && fy <= z.r[3] + r) { g[j * NX + i] = 1; break }
    }
  }
  return chiudiSagoma(g)
}
async function sagomaDaFoto(src: string): Promise<Sagoma | null> {
  try {
    const im = new Image(); im.decoding = 'async'; im.src = src
    await im.decode()
    const S = 4, w = NX * S, h = NY * S
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const cx = c.getContext('2d', { willReadFrequently: true }); if (!cx) return null
    cx.drawImage(im, 0, 0, w, h)
    const d = cx.getImageData(0, 0, w, h).data, g = new Uint8Array(NX * NY)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) g[((y / S) | 0) * NX + ((x / S) | 0)] = 1
    return chiudiSagoma(g)
  } catch {
    return null                                   // resta la sagoma dalle zone
  }
}

// ── le schede della colonna destra: una per momento, in dissolvenza incrociata ──────
type Dettaglio = { n: 'elmo' | 'petto' | 'palmo'; punto: [number, number]; zoom: number }
const DETTAGLI: Dettaglio[] = [
  { n: 'elmo', punto: [50, 11.5], zoom: 3.4 },
  { n: 'petto', punto: [45.1, 27.1], zoom: 3.8 },
  { n: 'palmo', punto: [77.2, 21.1], zoom: 3.2 },
]
type Scheda = { n: string; titolo: string; righe: string[]; esito: string; a: number; b: number; s: number; e: number }
const SCHEDE: Scheda[] = [
  { n: 'ripresa', titolo: 'Ripresa · telecamere', a: 0.205, b: 0.296, s: 0.21, e: 0.276,
    righe: ['L’elmo ti restituisce il mondo.', 'Prima il fuoco, poi la luce.'], esito: 'Quadro · a fuoco' },
  { n: 'unita', titolo: 'Unità alleata', a: 0.288, b: 0.378, s: 0.296, e: 0.356,
    righe: ['Stesso modello: un’altra Fanteria 01.', 'Placche e tuta in grafene.', 'La sagoma si traccia giunto per giunto.'], esito: 'Alleato · confermato' },
  { n: 'elmo', titolo: 'Dettaglio 01 · Elmo', a: g(0, 0), b: g(1, 0) + F, s: g(0, 0.04), e: g(0, 0.56),
    righe: ['Tre telecamere sulla fronte.', 'Visiera scura, una linea rossa.', 'Prese d’aria sulle guance.'], esito: 'Telecamere · 3 attive' },
  { n: 'petto', titolo: 'Dettaglio 02 · Sede nel petto', a: g(1, 0), b: g(2, 0) + F, s: g(1, 0.04), e: g(1, 0.56),
    righe: ['Composito di grafene.', 'Al centro, una sede esagonale.', 'Oggi ci entra un modulo di energia.'], esito: 'Sede · modulo di energia' },
  { n: 'palmo', titolo: 'Dettaglio 03 · Propulsore', a: g(2, 0), b: M0 + F, s: g(2, 0.04), e: g(2, 0.56),
    righe: ['Il propulsore principale.', 'Non serve a volare. Serve a colpire.', 'Scarica energia alle armi compatibili.'], esito: 'Propulsore · pronto' },
]
const SCH_MIN = { a: M0, b: 0.9 }                 // la scheda della minaccia (contenuto a tempo, non battuto)
// tempi di scrittura di una scheda: titolo, poi le righe una dopo l'altra, fino all'esito
const tempi = (sc: Scheda) => {
  const d = sc.e - sc.s, tit = 0.15 * d, r = (0.85 * d) / sc.righe.length
  return { tit: [sc.s, sc.s + tit], righe: sc.righe.map((_, k) => [sc.s + tit + k * r, sc.s + tit + (k + 0.85) * r]) }
}

// ── il registro della colonna sinistra: le righe si accumulano; a sinistra che cosa si controlla, a destra
//    che cosa risulta (lo stesso esito della scheda a destra, detto in breve) ──────
type Riga = { testo: string; esito: string; a: number; ok: number }
const REGISTRO: Riga[] = [
  { testo: 'Quadro', esito: 'Acceso', a: 0.206, ok: 0.214 },
  { testo: 'Fuoco · luce', esito: 'Regolati', a: 0.222, ok: 0.274 },
  { testo: 'Unità', esito: 'Alleata', a: 0.294, ok: 0.326 },
  { testo: 'Sagoma · giunti', esito: 'Tracciata', a: 0.318, ok: 0.356 },
  { testo: 'Telecamere', esito: '3 attive', a: g(0, 0.04), ok: g(0, 0.56) },
  { testo: 'Sede · petto', esito: 'Modulo', a: g(1, 0.04), ok: g(1, 0.56) },
  { testo: 'Propulsori · palmi', esito: 'Pronti', a: g(2, 0.04), ok: g(2, 0.56) },
]

const FOTO_VICINE: Record<string, string> = { elmo: 'elmo-fronte', petto: 'petto', palmo: 'propulsore' }
const NOME_VICINO: Record<string, string> = { elmo: 'Elmo · telecamere', petto: 'Sede · petto', palmo: 'Palmo · propulsore' }

/* ── i richiami sulle foto ravvicinate (1024×1024; coordinate in % della foto, misurate sull'immagine) ──────
   e = dove sta l'etichetta; m = da che lato del punto e si apre l'etichetta: sx (finisce in e), dx (comincia in e),
   su (sta sopra e, allineata a sinistra). f = il filo, da e al dettaglio: l'ultimo punto tocca il pezzo nominato.
   a = quando entra (diventa --sg), in tempo locale del dettaglio (la foto ravvicinata arriva a 0,225, l'esito a 0,56):
   uno alla volta, al passo delle righe della scheda, e tutti prima dell'esito. */
type Richiamo = { testo: string; e: [number, number]; m: 'sx' | 'dx' | 'su'; f: [number, number][]; a: number }
const RICHIAMI: Record<'elmo' | 'petto' | 'palmo', Richiamo[]> = {
  elmo: [
    // le tre lenti sulla fronte: il filo arriva sull'anello della lente più alta
    { testo: 'Telecamere · 3', e: [30, 17], m: 'sx', f: [[30, 17], [32.4, 17], [33.6, 28.3]], a: 0.27 },
    // la linea rossa dentro la visiera: il filo sale e si ferma sulla linea
    { testo: 'Linea rossa', e: [44, 57.5], m: 'dx', f: [[44, 57.5], [40, 57.5], [40, 51.6]], a: 0.34 },
    // la griglia sulla guancia destra
    { testo: 'Presa d’aria', e: [68, 86], m: 'dx', f: [[68, 86], [65, 86], [60.5, 77.6]], a: 0.41 },
    // la calotta: la trama del composito si vede sulla placca alta
    { testo: 'Grafene', e: [69, 13], m: 'dx', f: [[69, 13], [66.5, 13], [61, 19.5]], a: 0.48 },
  ],
  petto: [
    { testo: 'Grafene', e: [75, 23], m: 'dx', f: [[75, 23], [72.5, 23], [67.5, 31.5]], a: 0.27 },
    // il vertice sinistro della sede esagonale
    { testo: 'Sede esagonale', e: [29, 46], m: 'sx', f: [[29, 46], [32, 46], [38.9, 38.4]], a: 0.34 },
    // la fila di contatti sul lato destro della sede, dove si innesta il modulo
    { testo: 'Contatti', e: [67, 50], m: 'dx', f: [[67, 50], [64, 50], [57, 43]], a: 0.41 },
    // il disco del motore sulla spalla sinistra (di chi guarda)
    { testo: 'Motore · spalla', e: [8, 21], m: 'su', f: [[8, 21], [14.2, 27.6]], a: 0.48 },
  ],
  palmo: [
    // l'anello esterno del disco
    { testo: 'Propulsore', e: [65, 72], m: 'dx', f: [[65, 72], [62, 72], [56.9, 65]], a: 0.27 },
    // le palette, sul lato basso a sinistra del disco
    { testo: 'Disco a palette', e: [29, 81], m: 'sx', f: [[29, 81], [32, 81], [45.6, 61.6]], a: 0.34 },
    // il giunto medio dell'indice
    { testo: 'Giunti · dita', e: [37, 22], m: 'sx', f: [[37, 22], [39.5, 22], [43, 26.6]], a: 0.41 },
    // il condotto che dal polso porta al palmo
    { testo: 'Condotto al palmo', e: [61, 89], m: 'dx', f: [[61, 89], [58.5, 89], [53.4, 84.5]], a: 0.48 },
  ],
}
const segnoA = (a: number) => v({ '--sg': a })
/* la foto virata ha una leggera distorsione a barile (hudc-vira): i punti misurati sull'originale si portano dove
   cadono davvero sulla foto virata. Inversa di s = o·(1 + b·|o|²/R²), centro 50 %, R² = 50² + 50². */
const BARILE: Record<string, number> = { intera: 0.05, 'elmo-fronte': 0.11, petto: 0.08, propulsore: 0.11 }
const piega = (x: number, y: number, b: number): [number, number] => {
  const dx = x - 50, dy = y - 50
  let ox = dx, oy = dy
  for (let k = 0; k < 4; k++) { const f = 1 + (b * (ox * ox + oy * oy)) / 5000; ox = dx / f; oy = dy / f }
  return [50 + ox, 50 + oy]
}
// il bordo esterno della sede esagonale sulla foto «petto» (vertici misurati sull'originale)
const SEDE = ([[44.1, 29.1], [55.8, 29.1], [61, 38.1], [56.3, 48.2], [43.8, 48.2], [38.7, 38.1]] as const)
  .map(([x, y]) => piega(x, y, BARILE.petto).map(n => n.toFixed(2)).join(',')).join(' ')
const pc = (n: number) => `${n.toFixed(2)}%`
// posizione di un segno sulla foto ravvicinata, già piegata
const sul = (b: number, x: number, y: number) => { const [px, py] = piega(x, y, b); return { left: pc(px), top: pc(py) } }
const telefono = () => innerWidth < 820

const STATI: Record<string, string> = { fuori: '—', diagnosi: 'Autodiagnosi', avvio: 'Avvio', aggancio: 'Aggancio', elmo: 'Ispezione', petto: 'Ispezione', palmo: 'Ispezione', minaccia: 'Attenzione', uscita: '—' }
const BUSSOLA = ['N', '15', '30', 'NE', '60', '75', 'E', '105', '120', 'SE', '150', '165', 'S', '195', '210', 'SO', '240', '255', 'O', '285', '300', 'NO', '330', '345']
const v = (o: Record<string, string | number>) => o as CSSProperties

/* Testo che si scrive senza far saltare la scatola: sotto c'è il testo intero, invisibile, che fissa larghezza e altezza;
   sopra, nella stessa cella, il testo battuto (data-batti = testo intero, data-a/data-b = finestra in t globale). */
function Batti({ tag = 'span', testo, a, b, className }: { tag?: 'span' | 'b' | 'p' | 'strong' | 'em'; testo: string; a: number; b: number; className?: string }) {
  return createElement(tag, { className: `p-hudc-bt${className ? ' ' + className : ''}` },
    <span className="fantasma" aria-hidden="true">{testo}</span>,
    <span data-batti={testo} data-a={a.toFixed(4)} data-b={b.toFixed(4)} />,
  )
}

/* I richiami di una foto ravvicinata: un solo svg per i fili (la foto è quadrata, quindi % = unità del viewBox),
   le etichette in html sopra. Tutto è guidato da --q (tempo locale del dettaglio) e dalla soglia --a di ciascuno. */
function Richiami({ lista, b }: { lista: Richiamo[]; b: number }) {
  return (
    <>
      <svg className="p-hudc-richiami" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {lista.map((r, i) => {
          const f = r.f.map(p => piega(p[0], p[1], b)), [px, py] = f[f.length - 1]
          // il tratto parte dal pezzo e va verso l'etichetta: si disegna in quel verso
          const pts = f.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).reverse().join(' ')
          return (
            <g key={i} style={segnoA(r.a)}>
              <polyline className="alone" points={pts} pathLength={1} />
              <polyline points={pts} pathLength={1} />
              <circle cx={px.toFixed(2)} cy={py.toFixed(2)} r={0.7} />
            </g>
          )
        })}
      </svg>
      {lista.map((r, i) => (
        <span key={i} className={`p-hudc-nota ${r.m}`} style={{ ...segnoA(r.a), ...sul(b, r.e[0], r.e[1]) }}>{r.testo}</span>
      ))}
    </>
  )
}

/* ── l'occhio: come si apre e si chiude la visiera ─────────────────────────────────────────
   Un'unica forma a mandorla, centrata sullo schermo: due archi (parabole) che partono dagli STESSI due angoli
   (cx ± X, cy), quindi si incontrano esattamente lì, senza incroci né code. Prima il raggio: una linea di luce che
   si allunga dal centro ai bordi (L 0→1); poi la mandorla si apre in verticale (A 0→1). La chiusura è lo stesso
   codice al contrario. Il buio intorno è fatto di NB strati neri con un foro a mandorla via via più stretto
   (il più esterno opaco, gli altri traslucidi): il bordo è una sfumatura dell'8% dell'altezza, niente filtri.
   Il filo rosso del bordo ha un alone (un secondo tratto largo e tenue) e si spegne verso gli angoli (gradiente). */
const NB_OCC = 14
const occhio = (t: number): [number, number] => {
  if (t < 0.13) return t < 0.072 ? [1 - dolce(tratto(t, 0.03, 0.072)), 1] : [0, 1 - tratto(t, 0.074, 0.088)]
  if (t < 0.55) return t < 0.207 ? [0, tratto(t, 0.198, 0.207)] : [dolce(tratto(t, 0.207, 0.238)), 1]
  if (t < 0.9005) return t < 0.893 ? [1 - dolce(tratto(t, 0.868, 0.893)), 1] : [0, 1 - tratto(t, 0.893, 0.9)]
  return t < 0.91 ? [0, tratto(t, 0.901, 0.91)] : [dolce(tratto(t, 0.91, 0.965)), 1]
}
type Occhio = { svg: SVGSVGElement; buio: SVGPathElement[]; luce: SVGPathElement | null; orli: SVGPathElement[]; grad: SVGLinearGradientElement | null; chiave: string }
const mandorla = (cx: number, cy: number, X: number, Y: number) =>
  `M${(cx - X).toFixed(1)} ${cy.toFixed(1)}Q${cx.toFixed(1)} ${(cy - 2 * Y).toFixed(1)} ${(cx + X).toFixed(1)} ${cy.toFixed(1)}Q${cx.toFixed(1)} ${(cy + 2 * Y).toFixed(1)} ${(cx - X).toFixed(1)} ${cy.toFixed(1)}Z`
function disegnaOcchio(o: Occhio, W: number, H: number, A: number, L: number) {
  const chiave = `${W}|${H}|${A.toFixed(4)}|${L.toFixed(3)}`
  if (chiave === o.chiave) return
  o.chiave = chiave
  // aperto del tutto: nessun buio da disegnare
  if (A >= 0.9995) { o.svg.style.visibility = 'hidden'; return }
  o.svg.style.visibility = 'visible'
  const cx = W / 2, cy = H / 2, s = H * 0.09, d = s / (NB_OCC - 1)
  // angoli sui bordi dello schermo a fessura chiusa, poi oltre i bordi; a A = 1 anche il foro più stretto
  // contiene tutto lo schermo (la parabola vale Y·(1 − (x/X)²): con X = W, ai bordi è 0,75·Y)
  const X = (W / 2) * (1 + A)
  const Yp = (H / 2 + s + 2) / 0.75 + s
  const Y = Yp * Math.pow(A, 1.25)
  const rett = `M0 0H${W}V${H}H0Z`
  o.buio.forEach((p, k) => p.setAttribute('d', rett + mandorla(cx, cy, X, Math.max(0, Y - k * d))))
  const forma = mandorla(cx, cy, X, Y)
  if (o.luce) { o.luce.setAttribute('d', forma); o.luce.style.opacity = (L * (1 - dolce(tratto(A, 0.15, 0.6))) * 0.9).toFixed(3) }
  const op = (L * (1 - dolce(tratto(A, 0.6, 0.95)))).toFixed(3)
  o.orli.forEach(p => { p.setAttribute('d', forma); p.style.opacity = op })
  if (o.grad) { o.grad.setAttribute('x1', (cx - X).toFixed(1)); o.grad.setAttribute('x2', (cx + X).toFixed(1)); o.grad.setAttribute('y1', cy.toFixed(1)); o.grad.setAttribute('y2', cy.toFixed(1)) }
}

/* La riga di caratteri nella fessura: il «segnale» che arriva. Una tela bassa (solo la fascia), densità ≤ 1,5.
   Lunga quanto il raggio, scorre con lo scorrimento; i caratteri si decifrano mentre la mandorla si apre. */
const SEGNALE = 'FANTERIA 01 · SEGNALE · TELECAMERE 3/3 · ELMO · QUADRO · ROCCIA INDUSTRIES · '
const RUMORE = '01:+*#/\\|-=<>'
const hashI = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function creaSegnale(tela: HTMLCanvasElement) {
  const cx = tela.getContext('2d')
  let W = 1, H = 1, dpr = 1, cw = 7.8, sporco = false
  const ridimensiona = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5)
    W = Math.max(1, tela.clientWidth); H = Math.max(1, tela.clientHeight)
    tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr)
    if (cx) { cx.font = '600 12px "JetBrains Mono", ui-monospace, monospace'; const m = cx.measureText('MMMMMMMMMM').width / 10; if (m > 0) cw = m + 1.6 }
  }
  const disegna = (t: number, L: number, A: number, op: number) => {
    if (!cx) return
    if (op < 0.01) { if (sporco) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, tela.width, tela.height); sporco = false } return }
    sporco = true
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, tela.width, tela.height)
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cx.font = '600 12px "JetBrains Mono", ui-monospace, monospace'; cx.textBaseline = 'middle'; cx.textAlign = 'center'
    const sh = t * 26000, i0 = Math.floor(sh / cw), fr = sh - i0 * cw
    const met = (L * W) / 2, dec = lim(A * 3.2), giro = Math.floor(t * 4000), y = H / 2
    const n = Math.ceil(W / cw) + 2
    for (let c = 0; c < n; c++) {
      const x = c * cw - fr, dist = Math.abs(x - W / 2)
      if (dist > met) continue
      const bordo = 1 - Math.pow(dist / Math.max(met, 1), 4), idx = i0 + c
      const chiaro = hashI(idx, 7) < dec
      const ch = chiaro ? SEGNALE[((idx % SEGNALE.length) + SEGNALE.length) % SEGNALE.length] : RUMORE[(hashI(idx, giro) * RUMORE.length) | 0]
      if (ch === ' ') continue
      cx.globalAlpha = op * bordo * (chiaro ? 1 : 0.5)
      cx.fillStyle = chiaro ? '#fff1e6' : '#ff8a4a'
      cx.fillText(ch, x, y)
    }
    cx.globalAlpha = 1
  }
  return { ridimensiona, disegna }
}

/* ── l'incrinatura della visiera: tela 2D a densità ≤ 1.5, tutto preallocato, si disegna solo mentre vive ──────
   Raggi spezzati che partono dal punto d'impatto, aperti a ventaglio verso il lato da cui ti sei tolto (il colpo prende
   il bordo), due raggi corti verso di te. Lungo i raggi: una linea sottile e caratteri orientati (- \ | /), più fitti
   al centro, # * + nel nucleo. Lampo breve, frammenti di caratteri che cadono; poi le linee si spengono e i caratteri
   si ritirano verso il centro: la visiera «si ripara». */
const SEGNI = '-\\|/#*+.:,;\'`'
function creaCrepa(tela: HTMLCanvasElement) {
  const cx = tela.getContext('2d')
  const MS = 220, MC = 700, MF = 26
  const seg = new Float32Array(MS * 6)            // x0 y0 x1 y1 d0 lunghezza
  const car = new Float32Array(MC * 3)            // x y d
  const carK = new Uint8Array(MC)
  const fr = new Float32Array(MF * 4)             // x y vx vy
  const frK = new Uint8Array(MF)
  let W = 1, H = 1, dpr = 1, ns = 0, nc = 0, ox = 0, oy = 0, raggio = 1, t0 = -1, prec = 0, viva = false, ferma = false
  // l'ombra in caratteri della posizione che l'unità ha appena lasciato: compare quando legge la mira, svanisce dopo il colpo
  const MO = 1600
  const om = new Float32Array(MO * 2)
  let no = 0, oT0 = 0, oSvan = Infinity, oViva = false, oFs = 11
  const verso = (a: number) => { let b = a % Math.PI; if (b < 0) b += Math.PI; return b < Math.PI / 8 || b > (7 * Math.PI) / 8 ? 0 : b < (3 * Math.PI) / 8 ? 1 : b < (5 * Math.PI) / 8 ? 2 : 3 }
  const ridimensiona = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5)
    W = Math.max(1, tela.clientWidth); H = Math.max(1, tela.clientHeight)
    tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr)
  }
  const ramo = (x: number, y: number, a: number, len: number, d: number, rami: number) => {
    while (len > 0 && ns < MS) {
      const l = Math.min(len, 12 + Math.random() * 20)
      a += (Math.random() - 0.5) * 0.55
      const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l, o = ns * 6
      seg[o] = x; seg[o + 1] = y; seg[o + 2] = x1; seg[o + 3] = y1; seg[o + 4] = d; seg[o + 5] = l; ns++
      const k = verso(a)
      for (let s = 3; s < l && nc < MC; s += 6 + (d + s) * 0.055) {
        const c = nc * 3; car[c] = x + Math.cos(a) * s; car[c + 1] = y + Math.sin(a) * s; car[c + 2] = d + s; carK[nc] = k; nc++
      }
      if (d + l > raggio) raggio = d + l
      if (rami > 0 && Math.random() < 0.26) ramo(x1, y1, a + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.45), l * 1.5 + Math.random() * 30, d + l, rami - 1)
      x = x1; y = y1; d += l; len -= l
    }
  }
  // ux, uy: direzione dal mirino al punto d'impatto (verso il lato libero)
  const prepara = (x: number, y: number, ux: number, uy: number) => {
    ns = 0; nc = 0; ox = x; oy = y; raggio = 1
    const sc = lim(Math.min(W, H) / 1000, 0.55, 1.3), base = Math.atan2(uy, ux)
    for (let i = 0; i < 14 && nc < MC; i++) {          // nucleo
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 11, c = nc * 3
      car[c] = x + Math.cos(a) * r; car[c + 1] = y + Math.sin(a) * r; car[c + 2] = r; carK[nc] = 4 + (i % 3); nc++
    }
    const n = 8
    for (let i = 0; i < n; i++) ramo(x, y, base + (i / (n - 1) - 0.5) * 2.3 + (Math.random() - 0.5) * 0.25, (90 + Math.random() * 170) * sc, 6, 2)
    for (let i = 0; i < 2; i++) ramo(x, y, base + Math.PI + (i ? 0.38 : -0.38), (22 + Math.random() * 22) * sc, 6, 0)
    for (let i = 0; i < MF; i++) {                     // frammenti
      const o = i * 4
      fr[o] = x + (Math.random() - 0.5) * 16; fr[o + 1] = y + (Math.random() - 0.5) * 16
      fr[o + 2] = ux * (40 + Math.random() * 180) + (Math.random() - 0.5) * 140; fr[o + 3] = -(30 + Math.random() * 150)
      frK[i] = 7 + ((Math.random() * 6) | 0)
    }
  }
  const FINE = 1950
  const svuota = () => { if (cx) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, tela.width, tela.height) } }
  const disegnaOmbra = (now: number) => {
    if (!cx) return
    const e = now - oT0, f = now - oSvan
    if (f > 480 || e > 4500) { oViva = false; return }
    const a = lim(e / 110) * (1 - lim(f / 480))
    if (a < 0.01) return
    cx.font = `500 ${oFs}px "JetBrains Mono", ui-monospace, monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle'
    cx.fillStyle = '#ff5a44'; cx.globalAlpha = 0.62 * a
    for (let i = 0; i < no; i++) cx.fillText(i % 3 ? '·' : ':', om[i * 2], om[i * 2 + 1])
    cx.globalAlpha = 1
  }
  const disegna = (e: number, dt: number) => {
    if (!cx) return
    const cresce = dolce(lim(e / 150)), rip = ferma ? 0 : dolce(lim((e - 1150) / 700))
    const R = raggio * cresce * (1 - rip)
    // lampo
    if (!ferma && e < 170) {
      const f = 1 - e / 170
      cx.fillStyle = '#ffd6be'; cx.globalAlpha = 0.09 * f; cx.fillRect(0, 0, W, H)
      cx.globalAlpha = 0.8 * f; cx.beginPath(); cx.arc(ox, oy, 5 + e * 0.16, 0, Math.PI * 2); cx.fill()
    }
    // linee sottili: si spengono per prime
    const aL = ferma ? 0.85 : 0.85 * (1 - lim((e - 950) / 260))
    if (aL > 0.01) {
      cx.globalAlpha = aL; cx.strokeStyle = '#ffe6d4'; cx.lineWidth = 1; cx.beginPath()
      for (let i = 0; i < ns; i++) {
        const o = i * 6, d0 = seg[o + 4]
        if (d0 >= R) continue
        const f = Math.min(1, (R - d0) / seg[o + 5])
        cx.moveTo(seg[o], seg[o + 1]); cx.lineTo(seg[o] + (seg[o + 2] - seg[o]) * f, seg[o + 1] + (seg[o + 3] - seg[o + 1]) * f)
      }
      cx.stroke()
    }
    // caratteri: più fitti e accesi al centro, radi e tenui verso fuori; sul fronte che si ritira diventano punti
    cx.font = '600 11px "JetBrains Mono", ui-monospace, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle'
    cx.fillStyle = '#ffb070'
    for (let i = 0; i < nc; i++) {
      const c = i * 3, d = car[c + 2]
      if (d >= R) continue
      cx.globalAlpha = 0.25 + 0.75 * (1 - d / (raggio + 1))
      cx.fillText(SEGNI[rip > 0 && d > R - 18 ? 7 : carK[i]], car[c], car[c + 1])
    }
    // frammenti che cadono
    if (!ferma && e < 1300) {
      cx.fillStyle = '#f6ebdf'
      for (let i = 0; i < MF; i++) {
        const o = i * 4
        fr[o + 3] += 900 * dt; fr[o] += fr[o + 2] * dt; fr[o + 1] += fr[o + 3] * dt
        cx.globalAlpha = 0.8 * (1 - e / 1300)
        cx.fillText(SEGNI[frK[i]], fr[o], fr[o + 1])
      }
    }
    cx.globalAlpha = 1
  }
  return {
    ridimensiona,
    // l'incrinatura nasce nel punto (x, y); se c'è un'ombra viva, da qui comincia a svanire
    colpo(x: number, y: number, ux: number, uy: number) {
      if (!cx) return
      prepara(x, y, ux, uy); t0 = performance.now(); prec = t0; viva = true; ferma = false
      if (oViva) oSvan = Math.min(oSvan, t0 + 420)
    },
    // punti (x, y in px dello schermo) del contorno lasciato; fs = corpo dei caratteri
    ombra(punti: ArrayLike<number>, n: number, fs: number) {
      if (!cx) return
      no = Math.min(n, MO)
      for (let i = 0; i < no * 2; i++) om[i] = punti[i]
      oFs = fs; oT0 = performance.now(); oSvan = Infinity; oViva = no > 0
    },
    // meno movimento: solo l'incrinatura finale, ferma per un attimo
    fissa(x: number, y: number, ux: number, uy: number) {
      if (!cx) return
      prepara(x, y, ux, uy); ferma = true; oViva = false
      svuota(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); disegna(400, 0)
      setTimeout(() => { if (ferma) { svuota(); ferma = false } }, 1100)
    },
    // un passo per fotogramma; restituisce false quando non c'è più nulla da disegnare
    passo(now: number) {
      if (!viva && !oViva) return false
      const dt = Math.min(0.05, (now - prec) / 1000); prec = now
      svuota()
      if (!cx) return false
      cx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (oViva) disegnaOmbra(now)
      if (viva) { const e = now - t0; if (e > FINE) viva = false; else disegna(e, dt) }
      if (!viva && !oViva) { svuota(); return false }
      return true
    },
    pulisci() { viva = false; ferma = false; oViva = false; svuota() },
  }
}

export default function HudC() {
  const sez = useRef<HTMLElement>(null)
  const schermo = useRef<HTMLDivElement>(null)
  const mondo = useRef<HTMLDivElement>(null)
  const scarto = useRef<HTMLDivElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const vicini = useRef<(HTMLElement | null)[]>([])
  const schede = useRef<(HTMLElement | null)[]>([])
  const righe = useRef<(HTMLElement | null)[]>([])
  const mirino = useRef<HTMLDivElement>(null), lettura = useRef<HTMLElement>(null), hud = useRef<HTMLDivElement>(null)
  const nastro = useRef<HTMLDivElement>(null)
  const rotta = useRef<HTMLElement>(null), ora = useRef<HTMLElement>(null)
  const stato = useRef<HTMLElement>(null), ottica = useRef<HTMLElement>(null)
  const conta = useRef<HTMLElement>(null)
  const linea = useRef<SVGSVGElement>(null), lMira = useRef<SVGLineElement>(null), lTraccia = useRef<SVGLineElement>(null), lBersaglio = useRef<SVGGElement>(null)
  const telaSpinta = useRef<HTMLCanvasElement>(null), telaCrepa = useRef<HTMLCanvasElement>(null)
  const daLato = useRef<HTMLParagraphElement>(null)
  const occhioSvg = useRef<SVGSVGElement>(null), telaSegnale = useRef<HTMLCanvasElement>(null)
  const rMira = useRef<HTMLLIElement>(null), rMiraV = useRef<HTMLElement>(null)
  const rSpinta = useRef<HTMLLIElement>(null), rSpintaV = useRef<HTMLElement>(null)
  const [viste, setViste] = useState<Record<string, string>>({})
  const mem = useRef({
    t: -1, fase: 'fuori', vera: '1', stretta: '', ottica: '', palco: '', stato: '—', conta: '', dentro: false, vicini: [0, 0, 0],
    tx: 0, ty: 0, z: 1, sx: 0, sy: 0,             // trasformazione del palco (%, %, scala) e scarto della figura (px)
    schede: SCHEDE.map(() => -1), min: -1, esiti: SCHEDE.map(() => false), righe: REGISTRO.map(() => 0),
    ok: {} as Record<string, boolean>,
    geo: null as null | { l: number; t: number; w: number; h: number },
    occ: null as Occhio | null, segn: null as ReturnType<typeof creaSegnale> | null, vw: 0, vh: 0,
    vars: new Map<string, string>(), scritti: [] as { el: HTMLElement; testo: string; a: number; b: number; n: number }[],
  })

  // il palco senza trasformazioni, in pixel dello schermo (si rilegge dopo un ridimensionamento)
  const geometria = () => {
    const M = mem.current
    if (!M.geo && palco.current && mondo.current) {
      const p = palco.current, m = mondo.current
      M.geo = { l: m.offsetLeft + p.offsetLeft, t: m.offsetTop + p.offsetTop, w: p.offsetWidth || 1, h: p.offsetHeight || 1 }
    }
    return M.geo
  }
  // dove si porta lo sguardo durante gli zoom: il centro del palco (combacia con .p-hudc-vicino in hudc.css)
  const mira = () => { const G = geometria(); return G ? [(G.l + G.w / 2) / innerWidth, (G.t + G.h / 2) / innerHeight] : [0.5, 0.5] }

  // una foto è pronta (caricata o virata): lo si scrive come attributo, il CSS decide che cosa mostrare
  const pronta = (nome: string) => {
    const M = mem.current, s = schermo.current
    if (M.ok[nome]) return
    M.ok[nome] = true
    if (s) s.setAttribute('data-ok-' + nome, '1')        // data-ok-intera, data-ok-elmo-fronte, data-ok-propulsore
    if (M.t >= 0) applica(M.t)
  }

  // ── per-fotogramma (scorrimento) ─────────────────────────────────────────────
  const applica = (t: number) => {
    const s = schermo.current, M = mem.current
    if (!s) return
    const metti = (k: string, x: number) => { const val = x.toFixed(3); if (M.vars.get(k) !== val) { M.vars.set(k, val); s.style.setProperty(k, val) } }

    // fase e modo (solo quando cambiano)
    const j = t >= D[0] && t < M0 ? Math.min(2, Math.floor((t - D[0]) / L)) : -1
    const fase = t < 0.09 ? 'fuori' : t < 0.198 ? 'diagnosi' : t < 0.285 ? 'avvio' : t < D[0] ? 'aggancio' : j >= 0 ? DETTAGLI[j].n : t < M1 ? 'minaccia' : 'uscita'
    const vera = t < 0.198 || t > 0.9 ? '1' : ''
    if (fase !== M.fase) { M.fase = fase; s.dataset.fase = fase }
    if (vera !== M.vera) { M.vera = vera; if (vera) s.dataset.vera = '1'; else delete s.dataset.vera }
    // nella minaccia lo stato lo scrive la sequenza dello sparo
    if (fase !== 'minaccia') { const st = STATI[fase]; if (st !== M.stato) { M.stato = st; if (stato.current) stato.current.textContent = st } }

    // 1 · l'occhio (visiera): mandorla A, raggio L; si chiude all'inizio, si apre sul quadro, si chiude e si riapre alla fine.
    // Foto e testi entrano solo quando la mandorla li contiene interi; prima, nella fessura, solo luce e il segnale in caratteri.
    const [A, Lr] = occhio(t)
    const vis = dolce(tratto(A, 0.35, 0.7))
    metti('--apre', vis)
    metti('--intro', (1 - tratto(t, 0.04, 0.075)) * vis)
    metti('--raggio', Lr)
    metti('--raggio-op', Lr > 0 ? Math.min(1, Lr * 3) * (1 - dolce(tratto(A, 0.05, 0.45))) : 0)
    if (!M.vw) { M.vw = s.clientWidth || innerWidth; M.vh = s.clientHeight || innerHeight; occhioSvg.current?.setAttribute('viewBox', `0 0 ${M.vw} ${M.vh}`) }
    if (!M.occ && occhioSvg.current) {
      const o = occhioSvg.current
      M.occ = { svg: o, buio: [...o.querySelectorAll<SVGPathElement>('.buio')], luce: o.querySelector<SVGPathElement>('.luce'), orli: [...o.querySelectorAll<SVGPathElement>('.orlo')], grad: o.querySelector<SVGLinearGradientElement>('linearGradient'), chiave: '' }
    }
    if (M.occ) disegnaOcchio(M.occ, M.vw, M.vh, A, Lr)
    M.segn?.disegna(t, Lr, A, Lr * (1 - dolce(tratto(A, 0.3, 0.55))))

    // 2 · autodiagnosi al buio
    metti('--dg', tratto(t, 0.092, 0.104) * (1 - tratto(t, 0.186, 0.196)))
    const dp = tratto(t, DIAG[0], DIAG[1])
    metti('--dgp', dp)
    const k = Math.min(NA, Math.floor(dp * (NA + 0.6)))
    const ct = String(k).padStart(2, '0') + '/' + NA
    if (ct !== M.conta) { M.conta = ct; if (conta.current) conta.current.textContent = ct }

    // 3 · accensione del quadro (l'occhio si apre); fuoco ed esposizione con un velo (niente filtri animati sul grande)
    const fuoco = dolce(tratto(t, 0.214, 0.255)), espo = dolce(tratto(t, 0.214, 0.274))
    metti('--espo', fase === 'avvio' ? 1 - espo : 0)
    metti('--sfoca', fase === 'avvio' ? 1 - fuoco : 0)
    metti('--hud', tratto(t, 0.222, 0.245))

    // 4 · riconoscimento
    metti('--agg', dolce(tratto(t, 0.29, 0.312)))
    metti('--sch', tratto(t, 0.308, 0.345))
    metti('--lab', tratto(t, 0.335, 0.355) * (1 - tratto(t, D[0] - F, D[0])))

    // 5 · ispezione: zoom sulla foto larga, stacco d'ottica, foto ravvicinata
    let tr = '', taglio = 0, stretta = '', punta = 0, tx = 0, ty = 0, z = 1
    let rum = fase === 'avvio' ? 0.95 - 0.8 * dolce(tratto(t, 0.2, 0.272)) : 0.15
    let ott = fase === 'avvio' ? (fuoco < 1 ? 'Messa a fuoco' : espo < 1 ? 'Esposizione' : 'Larga') : 'Larga'
    const acceso = [0, 0, 0]
    const geo = geometria()
    if (j >= 0) {
      const d = DETTAGLI[j], q = (t - D[j]) / L, [px, py] = [d.punto[0] / 100, d.punto[1] / 100]
      // tutti e tre i dettagli: zoom digitale, stacco d'ottica, foto ravvicinata con i richiami
      const nome = FOTO_VICINE[d.n]
      const vicina = q > 0.225 && q < 0.9
      // se la foto ravvicinata non è ancora arrivata si resta sullo zoom digitale, senza stacco a nero
      const ok = !!M.ok[nome]
      const a = ok ? (q < 0.9 ? dolce(tratto(q, 0.03, 0.2)) : 0) : dolce(tratto(q, 0.03, 0.3)) * (1 - dolce(tratto(q, 0.84, 0.97)))
      if (ok) taglio = campana(q, 0.225, 0.03) + campana(q, 0.9, 0.025)
      if (vicina) {
        stretta = d.n
        if (ok) {
          ott = 'Stretta'
          acceso[j] = 1
          vicini.current[j]?.style.setProperty('--fuoco', (1 - dolce(tratto(q, 0.225, 0.45))).toFixed(3))
        } else ott = 'Ingrandimento'
      }
      punta = 1 - tratto(q, 0.18, 0.24)
      rum += taglio * 0.6
      z = 1 + (d.zoom - 1) * a
      // con origine in alto a sinistra: il punto P va verso il punto di mira sullo schermo mentre si ingrandisce
      const [mx, my] = mira()
      const X = geo ? (mx * innerWidth - geo.l) / geo.w : 0.5, Y = geo ? (my * innerHeight - geo.t) / geo.h : 0.5
      tx = (px + (X - px) * a - z * px) * 100; ty = (py + (Y - py) * a - z * py) * 100
      tr = a > 0.0005 ? `translate(${tx.toFixed(2)}%,${ty.toFixed(2)}%) scale(${z.toFixed(4)})` : ''
      if (!tr) { tx = 0; ty = 0; z = 1 }
      metti('--q', q)
    }
    M.tx = tx; M.ty = ty; M.z = z
    vicini.current.forEach((f, i) => { if (f && M.vicini[i] !== acceso[i]) { M.vicini[i] = acceso[i]; f.style.opacity = String(acceso[i]) } })
    if (stretta !== M.stretta) { M.stretta = stretta; if (stretta) s.dataset.stretta = stretta; else delete s.dataset.stretta }
    if (tr !== M.palco && palco.current) { M.palco = tr; palco.current.style.transform = tr }
    if (ott !== M.ottica) { M.ottica = ott; if (ottica.current) ottica.current.textContent = ott }
    metti('--taglio', Math.min(1, taglio))
    metti('--punta', punta)
    metti('--rum', Math.min(1, rum))

    // colonna destra: una scheda per momento, in dissolvenza incrociata; l'esito si accende alla sua soglia
    SCHEDE.forEach((sc, i) => {
      const el = schede.current[i]; if (!el) return
      const o = Math.round(tratto(t, sc.a, sc.a + F) * (1 - tratto(t, sc.b - F, sc.b)) * 100) / 100
      if (o !== M.schede[i]) { M.schede[i] = o; el.style.opacity = String(o); el.style.visibility = o > 0 ? 'visible' : 'hidden' }
      const es = t >= sc.e
      if (es !== M.esiti[i]) { M.esiti[i] = es; if (es) el.dataset.esito = '1'; else delete el.dataset.esito }
    })
    const em = schede.current[SCHEDE.length]
    if (em) {
      const o = Math.round(tratto(t, SCH_MIN.a, SCH_MIN.a + F) * (1 - tratto(t, SCH_MIN.b - F, SCH_MIN.b)) * 100) / 100
      if (o !== M.min) { M.min = o; em.style.opacity = String(o); em.style.visibility = o > 0 ? 'visible' : 'hidden' }
    }
    // colonna sinistra: il registro si accumula (0 = nascosta, 1 = in corso, 2 = verificata)
    REGISTRO.forEach((r, i) => {
      const el = righe.current[i]; if (!el) return
      const st = t < r.a ? 0 : t < r.ok ? 1 : 2
      if (st !== M.righe[i]) { M.righe[i] = st; el.dataset.st = String(st) }
    })

    // testi che si scrivono: si riscrive solo quando cambia il numero di caratteri
    for (const w of M.scritti) {
      const n = Math.round(lim((t - w.a) / (w.b - w.a)) * w.testo.length)
      if (n !== w.n) { w.n = n; w.el.textContent = w.testo.slice(0, n) }
    }
  }

  // ── il fondo segue dentro/fuori (i colpi singoli di suono sono stati tolti) ─────
  const suoni = (t: number) => {
    const M = mem.current
    M.t = t
    const dentro = t > 0.08 && t < 0.905
    if (dentro !== M.dentro) { M.dentro = dentro; fondo('elmo', dentro ? 0.55 : 0) }
  }

  useAvanza(sez, 'scena', t => { if (fermo) return; applica(t); suoni(t) })

  // ── montaggio: testi battuti, stato fermo, foto, mirino, sparo ─────
  useEffect(() => {
    const s = schermo.current, el = sez.current
    if (!s || !el) return
    const M = mem.current
    M.scritti = [...s.querySelectorAll<HTMLElement>('[data-batti]')].map(e => ({
      el: e, testo: e.dataset.batti ?? '', a: Number(e.dataset.a), b: Number(e.dataset.b), n: -1,
    }))
    // foto già in cache al montaggio: onLoad potrebbe non arrivare
    s.querySelectorAll<HTMLImageElement>('img[data-nome]').forEach(im => { if (im.complete && im.naturalWidth) pronta(im.dataset.nome ?? '') })
    if (fermo) { applica(0.36); M.scritti.forEach(w => { w.el.textContent = w.testo }) }
    if (ora.current) ora.current.textContent = new Date().toTimeString().slice(0, 8)
    if (conta.current && !conta.current.textContent) conta.current.textContent = '00/' + NA

    const segn = !fermo && telaSegnale.current ? creaSegnale(telaSegnale.current) : null
    segn?.ridimensiona(); M.segn = segn
    const crepa = telaCrepa.current ? creaCrepa(telaCrepa.current) : null
    crepa?.ridimensiona()
    const spinta: Spinta | null = !fermo && telaSpinta.current ? creaSpinta(telaSpinta.current) : null
    const misuraLinea = () => { linea.current?.setAttribute('viewBox', `0 0 ${s.clientWidth || innerWidth} ${s.clientHeight || innerHeight}`) }
    misuraLinea()

    let id = 0, inVista = false
    const ridimensiona = () => {
      M.geo = null; M.vw = 0; if (M.occ) M.occ.chiave = ''; segn?.ridimensiona()
      if (M.t >= 0) applica(M.t)
      misuraLinea(); crepa?.ridimensiona(); spinta?.ridimensiona(); bordoDx = 0
      if (!id) crepa?.pulisci()
    }
    addEventListener('resize', ridimensiona)

    // precarico e viraggio: a due schermi di distanza si scaricano le quattro foto, poi si virano una per volta
    // (prima quella che serve per il punto in cui si entra)
    const urls: string[] = []
    let vivo = true
    const precarica = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return
      precarica.disconnect()
      const R = el.getBoundingClientRect()
      const t = lim(-R.top / Math.max(R.height - innerHeight, 1))
      const lato = tocco || innerWidth < 820 ? 760 : 1152
      const lista = t > D[2] - 0.05 ? ['propulsore', 'intera', 'elmo-fronte', 'petto']
        : t > D[1] - 0.05 ? ['petto', 'intera', 'propulsore', 'elmo-fronte']
        : t > D[0] - 0.08 ? ['elmo-fronte', 'intera', 'petto', 'propulsore'] : ['intera', 'elmo-fronte', 'petto', 'propulsore']
      lista.forEach(n => { const im = new Image(); im.decoding = 'async'; im.src = img(n) })
      for (const nome of lista) {
        const u = await vira(img(nome), nome === 'petto' ? Math.round(lato * 0.8) : lato, BARILE[nome], nome === 'petto' ? 0.15 : 0)
        if (!vivo) { if (u) URL.revokeObjectURL(u); return }
        if (u) { urls.push(u); setViste(o => ({ ...o, [nome]: u })) }
      }
    }, { rootMargin: '200% 0px 200% 0px' })
    precarica.observe(el)

    // ── dalla foto allo schermo e ritorno, tenendo conto di zoom e scarto (nessuna allocazione) ──
    const PF = { x: 0, y: 0 }
    const daFoto = (fx: number, fy: number) => {
      const G = geometria(); if (!G) { PF.x = innerWidth / 2; PF.y = innerHeight / 2; return PF }
      PF.x = G.l + M.sx + (M.tx / 100) * G.w + M.z * (fx / 864) * G.w
      PF.y = G.t + M.sy + (M.ty / 100) * G.h + M.z * (fy / 1152) * G.h
      return PF
    }
    const HUD_ATTIVO: Record<string, boolean> = { avvio: true, aggancio: true, elmo: true, petto: true, palmo: true, minaccia: true }
    const leggi = (X: number, Y: number) => {
      if (!HUD_ATTIVO[M.fase]) return ''
      if (M.stretta && M.ok[FOTO_VICINE[M.stretta]]) {
        const [a, b] = mira(), r = Math.min(innerWidth, innerHeight) * 0.3, dx = X - a * innerWidth, dy = Y - b * innerHeight
        return dx * dx + dy * dy < r * r ? NOME_VICINO[M.stretta] : ''
      }
      const G = geometria(); if (!G) return ''
      const fx = ((X - G.l - M.sx - (M.tx / 100) * G.w) / M.z / G.w) * 864
      const fy = ((Y - G.t - M.sy - (M.ty / 100) * G.h) / M.z / G.h) * 1152
      for (const z of ZONE) {
        if (z.c) { const dx = fx - z.c[0], dy = fy - z.c[1]; if (dx * dx + dy * dy < z.c[2] * z.c[2]) return z.n }
        else if (z.r && fx >= z.r[0] && fx <= z.r[2] && fy >= z.r[1] && fy <= z.r[3]) return z.n
      }
      return ''
    }

    // ── geometria dello scarto: la sagoma (prima dalle zone, poi dalla foto), allargata del margine ──────
    let sag = sagomaDaZone()
    let dil = new Uint8Array(NX * NY), dilR = -1
    sagomaDaFoto(img('intera')).then(q => { if (q && vivo) { sag = q; dilR = -1 } })
    // la sagoma allargata di r celle (disco): è «la figura più il margine visibile»
    const dilata = (r: number) => {
      if (r === dilR) return
      dilR = r; dil = new Uint8Array(NX * NY)
      const g = sag.g, r2 = r * r + r
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        if (!g[j * NX + i]) continue
        for (let b = -r; b <= r; b++) {
          const jj = j + b; if (jj < 0 || jj >= NY) continue
          for (let a = -r; a <= r; a++) { const ii = i + a; if (ii >= 0 && ii < NX && a * a + b * b <= r2) dil[jj * NX + ii] = 1 }
        }
      }
    }
    const margine = (G: { w: number; h: number }) => Math.max(1, Math.ceil(Math.max(12, G.h * 0.03) / (G.w / NX)))
    // il punto (x, y) dello schermo cade nella sagoma (più margine) spostata di (dx, dy)?
    const dentro = (x: number, y: number, dx: number, dy: number) => {
      const G = geometria(); if (!G) return false
      const i = Math.floor(((x - G.l - dx) / G.w) * NX), j = Math.floor(((y - G.t - dy) / G.h) * NY)
      return i >= 0 && j >= 0 && i < NX && j < NY && dil[j * NX + i] === 1
    }
    // controllo esplicito: la linea del colpo, da chi spara fino al punto d'impatto compreso, tocca la sagoma spostata?
    const colpisce = (Sx: number, Sy: number, Px: number, Py: number, dx: number, dy: number) => {
      const n = Math.max(1, Math.ceil(Math.hypot(Px - Sx, Py - Sy) / 4))
      for (let k = 0; k <= n; k++) { const f = k / n; if (dentro(Sx + (Px - Sx) * f, Sy + (Py - Sy) * f, dx, dy)) return true }
      return false
    }
    // dove la figura può andare senza finire sotto il registro (sinistra) o la scheda (destra), né fuori dallo schermo
    const corsia = () => {
      const W = innerWidth
      let a = 6, b = W - 6
      const r = s.querySelector<HTMLElement>('.p-hudc-registro')?.getBoundingClientRect()
      if (r && r.width > 0 && r.right < W / 2) a = r.right + 10
      const d = s.querySelector<HTMLElement>('.p-hudc-destra')?.getBoundingClientRect()
      if (d && d.width > 0 && d.left > W / 2) b = d.left - 10
      return [a, b]
    }
    /* La scelta dello scarto. Per ogni lato (e per pochi abbassamenti del busto) si cerca lo spostamento più piccolo
       che porta l'intera sagoma, allargata del margine, fuori dalla linea del colpo. Vince il costo minore:
       |dx| + 2,5·abbassamento (meglio scartare che piegarsi), meno un filo di premio per lo spazio che resta
       (decide quando il punto è quasi sull'asse). Fuori dalla corsia si paga molto; fuori dallo schermo moltissimo:
       si sceglie solo se non c'è altro, perché essere colpita non è mai un'opzione. */
    const risolvi = (Sx: number, Sy: number, Px: number, Py: number) => {
      const G = geometria(), W = innerWidth
      if (!G) return { dx: Px < W / 2 ? 140 : -140, dy: 0, costo: 1e9 }
      dilata(margine(G))
      const [a, b] = corsia()
      const b0 = G.l + (sag.x0 / NX) * G.w, b1 = G.l + ((sag.x1 + 1) / NX) * G.w
      const minimo = Math.max(16, G.h * 0.035), passo = Math.max(3, G.w / NX / 2)
      const dyMax = G.h * (telefono() ? 0.05 : 0.09), premio = 0.05
      // prima il lato indicato dall'asse della sagoma all'altezza del colpo (serve solo a potare la ricerca)
      const j = lim(Math.floor(((Py - G.t) / G.h) * NY), sag.y0, sag.y1)
      let r0 = sag.rl[j], r1 = sag.rr[j]
      if (r0 < 0) { r0 = sag.x0; r1 = sag.x1 }
      const asse = G.l + ((r0 + r1 + 1) / 2 / NX) * G.w, mezza = ((r1 - r0 + 1) / 2 / NX) * G.w
      const ordine = Px >= asse ? [-1, 1] : [1, -1]
      // la regola: P a destra dell'asse → a sinistra, e viceversa; il lato contrario solo se dal giusto non c'è corsia.
      // Quasi al centro (entro il 15% della semilarghezza della riga) decide il costo: meno strada, più spazio libero.
      const centro = Math.abs(Px - asse) < Math.max(8, mezza * 0.15)
      let best = { dx: 0, dy: 0, costo: Infinity }
      for (const dy of [0, dyMax / 3, (2 * dyMax) / 3, dyMax]) {
        for (const v of ordine) {
          for (let k = 0; ; k++) {
            const dx = v * (minimo + k * passo)
            if (v < 0 ? b1 + dx < -20 : b0 + dx > W + 20) break
            if (Math.abs(dx) + 2.5 * dy - premio * W >= best.costo) break
            if (colpisce(Sx, Sy, Px, Py, dx, dy)) continue
            const spazio = v < 0 ? b0 + dx - a : b - (b1 + dx)
            const pen = (b0 + dx >= a && b1 + dx <= b ? 0 : b0 + dx >= 2 && b1 + dx <= W - 2 ? 1e4 : 1e6) + (centro || v === ordine[0] ? 0 : 5e3)
            const costo = Math.abs(dx) + 2.5 * dy - premio * Math.max(0, spazio) + pen
            if (costo < best.costo) best = { dx, dy, costo }
            break                                   // più in là costa solo di più
          }
        }
      }
      if (!isFinite(best.costo)) best = { dx: Px >= asse ? -(b1 + 40) : W - b0 + 40, dy: 0, costo: 1e9 }
      return best
    }
    // il punto P a cui si mira: il mirino, tenuto sulla figura o appena accanto (anche col mirino ai bordi dello schermo)
    const B = { x: 0, y: 0 }
    const bersaglio = (x: number, y: number) => {
      const G = geometria(); if (!G) { B.x = x; B.y = y; return B }
      const b0 = G.l + M.sx + (sag.x0 / NX) * G.w, b1 = G.l + M.sx + ((sag.x1 + 1) / NX) * G.w
      const t0 = G.t + M.sy + (sag.y0 / NY) * G.h, t1 = G.t + M.sy + ((sag.y1 + 1) / NY) * G.h
      B.x = lim(x, b0 - G.h * 0.05, b1 + G.h * 0.05); B.y = lim(y, t0 + G.h * 0.03, t1 - G.h * 0.05)
      return B
    }
    // il contorno della posizione che si sta per lasciare, in px dello schermo
    const OMBRA = new Float32Array(NX * NY * 2)
    const lasciaOmbra = () => {
      const G = geometria(); if (!G || !crepa) return
      const cw = G.w / NX, ch = G.h / NY, rado = cw < 8
      let n = 0
      for (let q = 0; q < sag.nb; q++) {
        const i = sag.bordo[q * 2], j = sag.bordo[q * 2 + 1]
        if (rado && (i + j) % 2) continue
        OMBRA[n * 2] = G.l + M.sx + (i + 0.5) * cw; OMBRA[n * 2 + 1] = G.t + M.sy + (j + 0.5) * ch; n++
      }
      crepa.ombra(OMBRA, n, rado ? 9 : 11)
    }

    // ── mirino: segue il puntatore con un'interpolazione rapidissima (≈ 30 ms); senza puntatore gira fra i punti d'interesse ──
    let mx = innerWidth / 2, my = innerHeight / 2, px = mx, py = my, mouse = false, ultimoTocco = -1e9
    let auto = 0, autoT = 0, prec = 0, scritto = '', letto = '\u0000', versoL = '', gradi = -1, secondo = -1, passo = 0, bordoDx = 0
    // ── lo scarto della figura (px): andata a tempo fisso (finisce prima che arrivi il colpo), ritorno con una molla smorzata ──
    const Sc = { tw: false, t0: 0, T: 0, x0: 0, y0: 0, tx: 0, ty: 0, vx: 0, vy: 0, rig: 90, sm: 1 }
    let sxScritto = ''
    const avviaScarto = (now: number, dx: number, dy: number, T: number) => {
      Sc.tw = true; Sc.t0 = now; Sc.T = T; Sc.x0 = M.sx; Sc.y0 = M.sy; Sc.tx = dx; Sc.ty = dy
    }
    const tornaAlCentro = () => { Sc.tw = false; Sc.tx = 0; Sc.ty = 0; Sc.rig = 90; Sc.sm = 1 }
    // ── sequenza dello sparo: 1 la linea cerca il mirino · 2 l'elmo legge la mira, scarto, sparo, impatto · 3 finita ──
    const Q = { stato: 0, t0: 0, fonte: 'dx' as Lato, Sx: 0, Sy: 0, ax: 0, ay: 0, dx: 0, dy: 0, impatto: false, armato: true, anti: -1, lin: -1, ritenta: 0, torna: false, traccia: false }
    const LEGGE = 470, SPARO = 600, VOLO = 240, ANDATA = 300
    const metti = (k: string, x: number) => { const val = x.toFixed(3); if (M.vars.get(k) !== val) { M.vars.set(k, val); s.style.setProperty(k, val) } }
    const scriviStato = (st: string) => { if (st !== M.stato) { M.stato = st; if (stato.current) stato.current.textContent = st } }
    const lineaA = (el: SVGLineElement | null, x1: number, y1: number, x2: number, y2: number) => {
      if (!el) return
      el.setAttribute('x1', x1.toFixed(1)); el.setAttribute('y1', y1.toFixed(1)); el.setAttribute('x2', x2.toFixed(1)); el.setAttribute('y2', y2.toFixed(1))
    }

    const spara = (now: number) => {
      const W = innerWidth, H = innerHeight
      const p = bersaglio(mx, my), ax = p.x, ay = p.y
      // chi spara entra dal bordo che lascia all'unità lo scarto più breve (si prova da destra e da sinistra)
      const Sy = lim(ay - H * 0.2, H * 0.12, H * 0.82)
      Q.fonte = risolvi(W + 30, Sy, ax, ay).costo <= risolvi(-30, Sy, ax, ay).costo ? 'dx' : 'sx'
      Q.stato = 1; Q.t0 = now; Q.impatto = false; Q.anti = -1; Q.lin = -1; Q.ritenta = 0; Q.torna = false; Q.traccia = false
      Q.Sx = Q.fonte === 'dx' ? W + 30 : -30; Q.Sy = Sy
      Q.ax = ax; Q.ay = ay
      tornaAlCentro()                                // se era ancora scartata, rientra con calma mentre la linea cerca
      s.dataset.fonte = Q.fonte; delete s.dataset.spinta; delete s.dataset.colpito; delete s.dataset.scarto
      const lato = Q.fonte === 'dx' ? 'destra' : 'sinistra'
      if (daLato.current) daLato.current.textContent = 'Linea di mira · da ' + lato
      if (rMiraV.current) rMiraV.current.textContent = 'Attenzione'
      if (rMira.current) rMira.current.dataset.st = '1'
      if (rSpinta.current) rSpinta.current.dataset.st = '0'
      lineaA(lTraccia.current, 0, 0, 0, 0)
      metti('--al', 1); metti('--anti', 0); metti('--lin', 1)
      scriviStato('Attenzione')
      crepa?.pulisci(); spinta?.pulisci()
      if (!id) id = requestAnimationFrame(giro)
    }
    const annulla = (morbido: boolean) => {
      Q.stato = 0
      tornaAlCentro()
      if (!morbido) {
        M.sx = 0; M.sy = 0; Sc.vx = 0; Sc.vy = 0; sxScritto = ''
        if (scarto.current) scarto.current.style.transform = ''
      }
      delete s.dataset.spinta; delete s.dataset.colpito; delete s.dataset.scarto
      metti('--al', 0); metti('--anti', 0); metti('--lin', 0)
      lineaA(lMira.current, 0, 0, 0, 0); lineaA(lTraccia.current, 0, 0, 0, 0)
      if (rMira.current) rMira.current.dataset.st = '0'
      if (rSpinta.current) rSpinta.current.dataset.st = '0'
      crepa?.pulisci(); spinta?.pulisci()
    }
    // l'elmo legge la mira prima dello sparo: P si fissa, si sceglie il lato, partono getto e scarto
    const leggiMira = (now: number) => {
      Q.stato = 2
      const sol = risolvi(Q.Sx, Q.Sy, Q.ax, Q.ay)
      Q.dx = sol.dx; Q.dy = sol.dy
      lasciaOmbra()
      // i propulsori spingono dal lato opposto allo scarto: il gas esce dall'ugello verso fuori
      const lato: Lato = sol.dx < 0 ? 'dx' : 'sx'
      const u = daFoto(UGELLI[lato][0], UGELLI[lato][1])
      spinta?.colpo(lato, 0.85, { x: u.x, y: u.y })
      avviaScarto(now, sol.dx, sol.dy, ANDATA)
      s.dataset.spinta = '1'; s.dataset.scarto = sol.dx < 0 ? 'sx' : 'dx'
      lineaA(lMira.current, Q.Sx, Q.Sy, Q.ax, Q.ay)
      lBersaglio.current?.setAttribute('transform', `translate(${Q.ax.toFixed(1)} ${Q.ay.toFixed(1)})`)
      if (daLato.current) daLato.current.textContent = 'Mira letta · scarto a ' + (sol.dx < 0 ? 'sinistra' : 'destra')
      if (rMiraV.current) rMiraV.current.textContent = 'Letta'
      if (rSpintaV.current) rSpintaV.current.textContent = lato === 'dx' ? 'Da destra' : 'Da sinistra'
      if (rSpinta.current) rSpinta.current.dataset.st = '2'
    }
    const sequenza = (now: number) => {
      if (Q.stato === 0 || Q.stato === 3) return
      const e = now - Q.t0
      if (Q.stato === 1) {
        // la linea cerca il mirino: la testa insegue la tua posizione finché l'elmo non legge la mira
        const k = 1 - Math.exp(-(now - prec) / 70), b = bersaglio(mx, my)
        Q.ax += (b.x - Q.ax) * k; Q.ay += (b.y - Q.ay) * k
        const c = dolce(lim(e / 420))
        lineaA(lMira.current, Q.Sx, Q.Sy, Q.Sx + (Q.ax - Q.Sx) * c, Q.Sy + (Q.ay - Q.Sy) * c)
        lBersaglio.current?.setAttribute('transform', `translate(${Q.ax.toFixed(1)} ${Q.ay.toFixed(1)})`)
        if (e >= LEGGE) leggiMira(now)
      }
      if (Q.stato === 2) {
        // il proiettile: una traccia brevissima che corre lungo la linea fino a P, dove l'unità non c'è più
        const p = (e - SPARO) / VOLO
        if (p >= 0 && p <= 1.2) {
          const a = lim(p - 0.16), b = lim(p)
          lineaA(lTraccia.current, Q.Sx + (Q.ax - Q.Sx) * a, Q.Sy + (Q.ay - Q.Sy) * a, Q.Sx + (Q.ax - Q.Sx) * b, Q.Sy + (Q.ay - Q.Sy) * b)
          Q.traccia = true
        } else if (Q.traccia) { Q.traccia = false; lineaA(lTraccia.current, 0, 0, 0, 0) }
        if (!Q.impatto && p >= 1 && !Sc.tw) {
          // controllo geometrico esplicito, con la figura dove sta davvero adesso: se la linea o P la toccassero
          // (per esempio dopo un ridimensionamento), si scarta ancora, più in fretta, e il colpo aspetta
          dilR = -1; const G = geometria(); if (G) dilata(margine(G))
          if (Q.ritenta < 3 && colpisce(Q.Sx, Q.Sy, Q.ax, Q.ay, M.sx, M.sy)) {
            Q.ritenta++
            const sol = risolvi(Q.Sx, Q.Sy, Q.ax, Q.ay)
            Q.dx = sol.dx; Q.dy = sol.dy
            avviaScarto(now, sol.dx, sol.dy, 140)
          } else {
            Q.impatto = true
            // l'incrinatura nasce in P, nell'aria vuota accanto all'unità, e si apre dalla parte opposta alla figura
            crepa?.colpo(Q.ax, Q.ay, Q.dx < 0 ? 1 : -1, -0.12)
            s.dataset.colpito = s.dataset.colpito === 'a' ? 'b' : 'a'     // scossa dell'interfaccia (riparte ogni volta)
            if (rMiraV.current) rMiraV.current.textContent = 'Evitata'
            if (rMira.current) rMira.current.dataset.st = '2'
          }
        }
        const an = dolce(lim((e - 900) / 260))
        if (an !== Q.anti) { Q.anti = an; metti('--anti', an) }
        if (e > 900) scriviStato('Minaccia anticipata')
        const li = 1 - lim((e - 1700) / 500)
        if (li !== Q.lin) { Q.lin = li; metti('--lin', li) }
        if (e > 2300 && !Q.torna && Q.impatto) { Q.torna = true; tornaAlCentro() }      // la figura rientra con calma
        if (e > 3200 && Q.impatto) Q.stato = 3
      }
    }

    const giro = (now: number) => {
      id = 0
      const dt = Math.min(0.05, (now - (prec || now)) / 1000)
      const W = innerWidth, H = innerHeight

      // ingresso e uscita dalla fase della minaccia (anche tornando indietro e riscorrendo)
      const inMin = M.fase === 'minaccia'
      if (inMin && Q.armato) { Q.armato = false; spara(now) }
      else if (!inMin && !Q.armato) { Q.armato = true; annulla(true) }

      // dove va il mirino
      const libero = !mouse && now - ultimoTocco > 3000
      if (libero) {
        if (now > autoT) { auto = (auto + 1) % PUNTI.length; autoT = now + 1900 }
        const d = M.fase === 'elmo' || M.fase === 'petto' || M.fase === 'palmo'
        if (d) { const [a, b] = mira(); px = a * W + Math.sin(now / 900) * 30; py = b * H + Math.cos(now / 1300) * 22 }
        else { const q = daFoto(PUNTI[auto][0], PUNTI[auto][1]); px = q.x; py = q.y }
      }
      const k = 1 - Math.exp(-(dt * 1000) / (libero ? 380 : 28))
      mx += (px - mx) * k; my += (py - my) * k
      const tr = `translate3d(${mx.toFixed(1)}px,${my.toFixed(1)}px,0)`
      if (tr !== scritto && mirino.current) { scritto = tr; mirino.current.style.transform = tr }
      // la lettura si gira a sinistra prima di finire sotto la scheda di destra (bordo letto solo dopo un ridimensionamento)
      if (!bordoDx) bordoDx = s.querySelector<HTMLElement>('.p-hudc-destra')?.getBoundingClientRect().left || W
      const vs = mx > Math.min(W - 220, bordoDx - 190) ? 'sx' : ''
      if (vs !== versoL && mirino.current) { versoL = vs; if (vs) mirino.current.dataset.verso = vs; else delete mirino.current.dataset.verso }

      // scarto: andata a tempo (uscita rapida, nessun rimbalzo), poi la molla tiene la posizione e riporta al centro
      if (Sc.tw) {
        const u = lim((now - Sc.t0) / Sc.T), f = 1 - (1 - u) * (1 - u) * (1 - u)
        M.sx = Sc.x0 + (Sc.tx - Sc.x0) * f; M.sy = Sc.y0 + (Sc.ty - Sc.y0) * f
        if (u >= 1) { Sc.tw = false; Sc.vx = 0; Sc.vy = 0 }
      } else if (M.sx !== Sc.tx || M.sy !== Sc.ty || Sc.vx || Sc.vy) {
        for (let i = 0; i < 2; i++) {                // due sottopassi: stabile anche a 30 fps
          const h = dt / 2, w = Math.sqrt(Sc.rig)
          Sc.vx += (Sc.rig * (Sc.tx - M.sx) - 2 * Sc.sm * w * Sc.vx) * h; M.sx += Sc.vx * h
          Sc.vy += (Sc.rig * (Sc.ty - M.sy) - 2 * Sc.sm * w * Sc.vy) * h; M.sy += Sc.vy * h
        }
        if (Math.abs(M.sx - Sc.tx) < 0.05 && Math.abs(M.sy - Sc.ty) < 0.05 && Math.abs(Sc.vx) < 0.5 && Math.abs(Sc.vy) < 0.5) { M.sx = Sc.tx; M.sy = Sc.ty; Sc.vx = 0; Sc.vy = 0 }
      }
      const st = M.sx || M.sy ? `translate3d(${M.sx.toFixed(1)}px,${M.sy.toFixed(1)}px,0)` : ''
      if (st !== sxScritto && scarto.current) { sxScritto = st; scarto.current.style.transform = st }

      sequenza(now)
      crepa?.passo(now)

      // lettura di ciò che il mirino ha sotto: si stringe con uno scatto sopra la figura
      const n = leggi(mx, my)
      if (n !== letto) {
        letto = n
        if (lettura.current) lettura.current.textContent = n || 'Campo'
        if (mirino.current) { if (n) mirino.current.dataset.preso = '1'; else delete mirino.current.dataset.preso }
      }

      // bussola e ora
      const gr = (((mx / W - 0.5) * 40 + now / 1400) % 360 + 360) % 360
      if (nastro.current) {
        if (!passo) passo = (nastro.current.firstElementChild as HTMLElement | null)?.offsetWidth || 60
        nastro.current.style.transform = `translate3d(${(-(gr / 15) * passo - BUSSOLA.length * passo).toFixed(1)}px,0,0)`
      }
      const gi = Math.round(gr) % 360
      if (gi !== gradi && rotta.current) { gradi = gi; rotta.current.textContent = String(gi).padStart(3, '0') + '°' }
      const sec = Math.floor(Date.now() / 1000)
      if (sec !== secondo && ora.current) { secondo = sec; ora.current.textContent = new Date().toTimeString().slice(0, 8) }

      prec = now
      if (inVista) id = requestAnimationFrame(giro)
    }
    const muovi = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      mouse = true; px = e.clientX; py = e.clientY
    }
    const tocca = (e: MouseEvent) => {
      // un tocco o un clic: il mirino va lì; durante la minaccia parte un nuovo colpo
      if ((e as PointerEvent).pointerType !== 'mouse' && !mouse) { ultimoTocco = performance.now(); px = e.clientX; py = e.clientY; mx = px; my = py }
      if (fermo) {
        const x = e.clientX, y = e.clientY, dir = x < innerWidth / 2 ? 1 : -1
        crepa?.fissa(x + dir * 60, y, dir, 0)
        return
      }
      // nessuno scatto: se la figura è ancora fuori centro, rientra con la molla mentre la nuova linea cerca il mirino
      if (M.fase === 'minaccia' && (Q.stato === 3 || (Q.stato === 2 && Q.impatto && performance.now() - Q.t0 > 1400))) spara(performance.now())
    }
    el.addEventListener('click', tocca)
    const vista = new IntersectionObserver(([e]) => {
      inVista = e.isIntersecting
      if (e.isIntersecting) {
        if (!fermo && !id) { prec = 0; id = requestAnimationFrame(giro); addEventListener('pointermove', muovi, { passive: true }) }
      } else {
        cancelAnimationFrame(id); id = 0
        removeEventListener('pointermove', muovi)
        if (!Q.armato) { Q.armato = true; annulla(false) }
        if (M.dentro) { M.dentro = false; fondo('elmo', 0) }
      }
    })
    vista.observe(el)

    return () => {
      vivo = false; inVista = false
      precarica.disconnect(); vista.disconnect(); cancelAnimationFrame(id)
      removeEventListener('pointermove', muovi); el.removeEventListener('click', tocca)
      removeEventListener('resize', ridimensiona)
      spinta?.ferma(); crepa?.pulisci()
      fondo('elmo', 0)
      urls.forEach(u => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const foto = (nome: string) => viste[nome] ?? img(nome)
  const grezza = (nome: string) => (viste[nome] ? undefined : 'is-grezza')

  const intro = (
    <>
      <span className="eyebrow">Dentro l’elmo</span>
      <h2 className="h2">La visiera<br />si chiude.</h2>
      <p className="lead">Fuori diventa buio. Poi l’armatura ti restituisce il mondo, con sopra quello che ti serve sapere.</p>
    </>
  )

  return (
    <section className={`p-hudc${fermo ? ' is-fermo' : ''}`} id="dentro" ref={sez} aria-label="La vista da dentro l'elmo">
      {fermo && <div className="p-hudc-intro-ferma blocco">{intro}</div>}
      <div className="p-hudc-schermo" ref={schermo} data-fase="fuori" data-vera="1">
        {/* ── la ripresa ── */}
        <div className="p-hudc-vetro">
          <div className="p-hudc-mondo" ref={mondo}>
            <div className="p-hudc-sfondo" aria-hidden="true" />
            {/* lo scarto muove solo la figura: sfondo, linea di mira e traccia restano fermi sullo schermo */}
            <div className="p-hudc-scarto" ref={scarto}>
              <div className="p-hudc-palco" ref={palco}>
                <div className="p-hudc-suolo" aria-hidden="true" />
                <img className="p-hudc-vera" src={img('intera')} width={864} height={1152} alt="" aria-hidden="true" loading="lazy" decoding="async" />
                <img className={`p-hudc-foto${viste.intera ? '' : ' is-grezza'}`} src={foto('intera')} width={864} height={1152} loading="lazy" decoding="async"
                  data-nome="intera" onLoad={() => pronta('intera')}
                  alt="Un’unità alleata dello stesso modello, ripresa dalle telecamere dell’elmo in rosso e ambra" />
                <svg className="p-hudc-ossa" viewBox="0 0 864 1152" aria-hidden="true">
                  {OSSA.map(([a, b], i) => (
                    <path key={i} d={`M${GIUNTI[a][0]} ${GIUNTI[a][1]}L${GIUNTI[b][0]} ${GIUNTI[b][1]}`} pathLength={1} style={v({ '--d': (i / OSSA.length) * 0.55 })} />
                  ))}
                  {(Object.keys(GIUNTI) as Giunto[]).map((k, i) => (
                    <circle key={k} cx={GIUNTI[k][0]} cy={GIUNTI[k][1]} r={k === 'testa' ? 13 : 6} style={v({ '--d': (i / 15) * 0.6 })} />
                  ))}
                  <polygon className="p-hudc-esagono" points={ESAGONO} />
                </svg>
                {/* etichette dei giunti: in colonna fuori dalla sagoma, unite al punto da un filo */}
                <svg className="p-hudc-fili" viewBox="0 0 864 1152" aria-hidden="true">
                  {ETICHETTE.map((e, i) => (
                    <g key={i} className={e.lato}>
                      <polyline points={filo(e)} pathLength={1} />
                      <circle cx={e.p[0]} cy={e.p[1]} r={3.5} />
                    </g>
                  ))}
                </svg>
                {ETICHETTE.map((e, i) => (
                  <span key={i} className={`p-hudc-giunto ${e.lato}`}
                    style={e.lato === 'sx' ? { right: `${(100 - (XS / 864) * 100).toFixed(2)}%`, top: `${((e.y / 1152) * 100).toFixed(2)}%` }
                      : { left: `${((XD / 864) * 100).toFixed(2)}%`, top: `${((e.y / 1152) * 100).toFixed(2)}%` }}>{e.nome}</span>
                ))}
                <div className="p-hudc-aggancio" aria-hidden="true"><i /><i /><i /><i /></div>
                <div className="p-hudc-punta" aria-hidden="true"><i /><i /><i /><i /></div>
              </div>
            </div>
            {/* linea di mira nemica: in pixel dello schermo, ferma; il colpo passa dove l'unità stava */}
            <svg className="p-hudc-linea" ref={linea} preserveAspectRatio="none" aria-hidden="true">
              <line className="mira" ref={lMira} />
              <line className="traccia" ref={lTraccia} />
              <g className="bersaglio" ref={lBersaglio}><circle r={16} /><circle r={3} /></g>
            </svg>

            {/* foto ravvicinate: cambio d'ottica; i marcatori sono quelli del dettaglio, non lo scheletro.
                Ogni segno entra con il suo richiamo (stessa soglia --sg). */}
            <figure className="p-hudc-vicino" data-n="elmo" ref={e => { vicini.current[0] = e }} style={v({ '--cx': '45%', '--cy': '42%' })}>
              <img className={grezza('elmo-fronte')} src={foto('elmo-fronte')} width={1024} height={1024} loading="lazy" decoding="async"
                data-nome="elmo-fronte" onLoad={() => pronta('elmo-fronte')}
                alt="L'elmo dell'unità alleata da vicino: tre telecamere sulla fronte e la visiera con la linea rossa" />
              <span className="p-hudc-segno cerchio" style={{ ...segnoA(0.27), ...sul(BARILE['elmo-fronte'], 34.4, 31.1) }} />
              <span className="p-hudc-segno cerchio" style={{ ...segnoA(0.27), ...sul(BARILE['elmo-fronte'], 28.1, 36) }} />
              <span className="p-hudc-segno cerchio" style={{ ...segnoA(0.27), ...sul(BARILE['elmo-fronte'], 39.4, 36.1) }} />
              <span className="p-hudc-segno scatola" style={{ ...segnoA(0.41), ...sul(BARILE['elmo-fronte'], 53.6, 64.6), width: '9.6%', height: '12.6%' }} />
              <Richiami lista={RICHIAMI.elmo} b={BARILE['elmo-fronte']} />
            </figure>
            <figure className="p-hudc-vicino" data-n="petto" ref={e => { vicini.current[1] = e }} style={v({ '--cx': '50%', '--cy': '44%' })}>
              <img className={grezza('petto')} src={foto('petto')} width={1024} height={1024} loading="lazy" decoding="async"
                data-nome="petto" onLoad={() => pronta('petto')}
                alt="Il petto dell'unità alleata da vicino: al centro la sede esagonale, con i contatti lungo i bordi" />
              <svg className="p-hudc-segno sede" viewBox="0 0 100 100" preserveAspectRatio="none" style={segnoA(0.34)} aria-hidden="true">
                <polygon points={SEDE} pathLength={1} />
              </svg>
              <Richiami lista={RICHIAMI.petto} b={BARILE.petto} />
            </figure>
            <figure className="p-hudc-vicino" data-n="palmo" ref={e => { vicini.current[2] = e }} style={v({ '--cx': '50%', '--cy': '55%' })}>
              <img className={grezza('propulsore')} src={foto('propulsore')} width={1024} height={1024} loading="lazy" decoding="async"
                data-nome="propulsore" onLoad={() => pronta('propulsore')}
                alt="Il palmo dell'unità alleata da vicino: il propulsore, un disco a palette" />
              <span className="p-hudc-segno anello" style={{ ...segnoA(0.27), ...sul(BARILE.propulsore, 50, 58.1) }} />
              <Richiami lista={RICHIAMI.palmo} b={BARILE.propulsore} />
            </figure>
            <div className="p-hudc-espo" aria-hidden="true" />
          </div>

          {/* il getto della spinta, in caratteri: sopra la foto, sotto l'interfaccia */}
          {!fermo && <canvas className="p-hudc-spinta" ref={telaSpinta} aria-hidden="true" />}
          <div className="p-hudc-grana" aria-hidden="true" />
          <div className="p-hudc-velo" aria-hidden="true" />

          {/* ── l'interfaccia, ferma sullo schermo ── */}
          <div className="p-hudc-hud" ref={hud} aria-hidden="true">
            {/* fascia alta */}
            <div className="p-hudc-bussola"><div className="p-hudc-nastro" ref={nastro}>{[...BUSSOLA, ...BUSSOLA, ...BUSSOLA].map((p, i) => <span key={i}>{p}</span>)}</div><i /></div>
            <div className="p-hudc-testa sx">
              <b>Controllo prima dell’uso</b>
              <span>Stato <u ref={stato}>—</u></span>
            </div>
            <div className="p-hudc-testa dx">
              <b>Telecamere <i /><i /><i /> <em className="giro">+ 360°</em></b>
              <span>Ottica <u ref={ottica}>Larga</u></span>
            </div>

            {/* colonna sinistra: il registro */}
            <div className="p-hudc-registro">
              <b>Registro</b>
              <ol>
                {REGISTRO.map((r, i) => (
                  <li key={r.testo} ref={e => { righe.current[i] = e }} data-st="0"><span>{r.testo}</span><i /><em>{r.esito}</em></li>
                ))}
                <li ref={rMira} data-st="0" className="mira"><span>Linea di mira</span><i /><em ref={rMiraV}>Attenzione</em></li>
                <li ref={rSpinta} data-st="0"><span>Spinta</span><i /><em ref={rSpintaV}>Da destra</em></li>
              </ol>
            </div>

            {/* colonna destra: la scheda del momento */}
            <div className="p-hudc-destra">
              {SCHEDE.map((sc, i) => {
                const tm = tempi(sc)
                return (
                  <div key={sc.n} className="p-hudc-scheda" data-n={sc.n} ref={e => { schede.current[i] = e }}>
                    <Batti tag="b" testo={sc.titolo} a={tm.tit[0]} b={tm.tit[1]} />
                    {sc.righe.map((r, k) => <Batti key={k} tag="p" testo={r} a={tm.righe[k][0]} b={tm.righe[k][1]} />)}
                    <strong>{sc.esito}</strong>
                  </div>
                )
              })}
              <div className="p-hudc-scheda minaccia" data-n="minaccia" ref={e => { schede.current[SCHEDE.length] = e }}>
                <b><span className="segnale">▲</span> Attenzione</b>
                <p className="lato" ref={daLato}>Linea di mira</p>
                <p className="lato">Visione a 360° · sparo avvertito</p>
                <svg className="p-hudc-pianta" viewBox="0 0 100 100">
                  <circle cx="50" cy="56" r="34" /><circle cx="50" cy="56" r="18" />
                  <rect className="alleato" x="46.5" y="17.5" width="7" height="7" />
                  <path className="mira sx" d="M0 30L50 56" pathLength={1} />
                  <path className="mira dx" d="M100 30L50 56" pathLength={1} />
                  <path className="tu" d="M50 49 L55 61 L50 58 L45 61 Z" />
                </svg>
                <div className="anticipa">
                  <strong>Minaccia anticipata</strong>
                  <p>Non schiva il proiettile: anticipa chi spara.</p>
                </div>
              </div>
            </div>

            {/* foto ravvicinata non ancora arrivata: lo si dice solo in quel momento */}
            <div className="p-hudc-attesa">Acquisizione immagine</div>

            {/* fascia bassa */}
            <dl className="p-hudc-dati sx">
              <div><dt>Energia · modulo</dt><dd><u className="barre" style={v({ '--v': 1 })} /></dd></div>
              <div><dt>Batterie · schiena</dt><dd><u className="barre" style={v({ '--v': 1 })} /></dd></div>
              <div><dt>Propulsori</dt><dd className="p-hudc-tacche"><i /><i /><i /><i /><i /><i /></dd></div>
              <div className="scia"><dt>Scia</dt><dd>Corona</dd></div>
            </dl>
            <p className="p-hudc-invito">{tocco ? 'Tocca lo schermo: un altro colpo' : 'Fai clic: un altro colpo'}</p>
            <dl className="p-hudc-dati dx">
              <div><dt>Ora</dt><dd ref={ora}>00:00:00</dd></div>
              <div><dt>Rotta</dt><dd ref={rotta}>000°</dd></div>
              <div><dt>Rete</dt><dd>Connessa</dd></div>
            </dl>

            {/* il mirino: croce sottile e cerchio, con la lettura accanto */}
            <div className="p-hudc-mirino" ref={mirino}>
              <span className="anello" /><i /><i /><i /><i />
              <u ref={lettura}>Campo</u>
            </div>
          </div>
          {/* l'incrinatura della visiera: sopra tutto, è sul vetro */}
          <canvas className="p-hudc-crepa" ref={telaCrepa} aria-hidden="true" />
        </div>

        <div className="p-hudc-taglio" aria-hidden="true" />
        {!fermo && <div className="p-hudc-intro">{intro}</div>}
        {/* l'occhio: il buio a mandorla con il bordo sfumato, la luce nella fessura, il filo rosso; sopra, il raggio e il segnale */}
        <svg className="p-hudc-occhio" ref={occhioSvg} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="p-hudc-orlo" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#ff2a2a" stopOpacity="0" />
              <stop offset=".2" stopColor="#ff2a2a" stopOpacity=".55" />
              <stop offset=".5" stopColor="#ff7a5a" stopOpacity="1" />
              <stop offset=".8" stopColor="#ff2a2a" stopOpacity=".55" />
              <stop offset="1" stopColor="#ff2a2a" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="p-hudc-luce">
              <stop offset="0" stopColor="#ffb070" stopOpacity=".55" />
              <stop offset=".45" stopColor="#ff3b2f" stopOpacity=".22" />
              <stop offset="1" stopColor="#ff3b2f" stopOpacity="0" />
            </radialGradient>
          </defs>
          {Array.from({ length: NB_OCC }, (_, k) => <path key={k} className="buio" fillRule="evenodd" fillOpacity={k ? 0.22 : 1} />)}
          <path className="luce" fill="url(#p-hudc-luce)" />
          <path className="orlo largo" stroke="url(#p-hudc-orlo)" />
          <path className="orlo" stroke="url(#p-hudc-orlo)" />
        </svg>
        <div className="p-hudc-raggio" aria-hidden="true" />
        {!fermo && <canvas className="p-hudc-segnale" ref={telaSegnale} aria-hidden="true" />}

        {/* ── autodiagnosi: al buio, a visiera chiusa, prima che si accenda il quadro ── */}
        {!fermo && (
          <div className="p-hudc-diagnosi" aria-hidden="true">
            <i className="ang" /><i className="ang" /><i className="ang" /><i className="ang" />
            <div className="p-hudc-diagnosi-in">
              <div className="capo">
                <span className="sopra">Roccia Industries · sequenza di avvio</span>
                <b className="marchio">Fanteria 01</b>
                <i className="barra"><u /></i>
                <em><span>Autodiagnosi</span><span ref={conta} /></em>
                <p className="pronta">Sistema pronto</p>
              </div>
              <div className="log" style={v({ '--n': NA + 0.6 })}>
                <ol>
                  {AVVIO.map(([r, e], i) => (
                    <li key={r} style={v({ '--i': i })}><s>{String(i + 1).padStart(2, '0')}</s><span>{r}</span><i /><b>{e}</b></li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

/* Suono del sito. Spento all'apertura, sempre: si accende solo dal tasto (Suono.tsx), perché i browser vietano l'audio prima di un gesto.
   Le sezioni chiamano solo queste funzioni; se il suono è spento non succede nulla, quindi si possono chiamare sempre.
   suona(nome)          → un colpo singolo (non più di una volta ogni 120 ms per nome).
   fondo(nome, volume)  → un tappeto continuo; volume 0..1, a 0 si spegne in dissolvenza. Va chiamato quando cambia, non a ogni fotogramma.
   livello(), spettro() → per chi disegna: energia recente dell'uscita (0..1) e spettro in byte.

   Catena: sorgenti → bus colpi / bus fondi → generale → compressore (fa da limitatore) → analizzatore → uscita.
   I file stanno in public/suoni/<nome>.m4a (provenienza in public/suoni/PROVENIENZA.md); si caricano solo alla prima accensione.
   Se un file non arriva o non si decodifica, quel nome viene sintetizzato qui (rumore filtrato, oscillatori) invece di tacere. */

export type Colpo = 'visiera' | 'accensione' | 'scatto' | 'servo' | 'spinta' | 'aggancio' | 'segnale' | 'allarme' | 'soffio'
export type Fondo = 'stanza' | 'elmo'
type Nome = Colpo | Fondo

const COLPI: Colpo[] = ['visiera', 'accensione', 'scatto', 'servo', 'spinta', 'aggancio', 'segnale', 'allarme', 'soffio']
const FONDI: Fondo[] = ['stanza', 'elmo']

/* Missaggio: volume di ciascun nome rispetto agli altri (i file sono già portati allo stesso picco). */
const MIX: Record<Nome, number> = {
  visiera: 0.7, accensione: 0.6, scatto: 0.5, servo: 0.45, spinta: 0.65, aggancio: 0.65,
  segnale: 0.3, allarme: 0.4, soffio: 0.5,
  stanza: 0.55, elmo: 0.45,
}
const GENERALE = 0.5          // volume generale: contenuto, il sito non deve mai «gridare»
const INTERVALLO = 120        // ms minimi fra due colpi con lo stesso nome
const DISSOLVENZA = 0.4       // s, entrata e uscita dei fondi
const CHIAVE = 'rocciatech-suono'   // sessionStorage: solo per la visita in corso

const BASE = `${import.meta.env.BASE_URL}suoni/`

let attivo = false            // la scelta di chi guarda
let ctx: AudioContext | null = null
let generale: GainNode | null = null
let busColpi: GainNode | null = null
let busFondi: GainNode | null = null
let analizzatore: AnalyserNode | null = null
let onda: Float32Array<ArrayBuffer> | null = null
let caricamento: Promise<void> | null = null
let nascosta = typeof document !== 'undefined' && document.hidden

const nastri = new Map<Nome, AudioBuffer>()
const ultimo = new Map<Colpo, number>()
const voluti = new Map<Fondo, number>()                   // ultimo volume chiesto per ogni fondo (anche a suono spento)
const vivi = new Map<Fondo, { src: AudioBufferSourceNode; g: GainNode; stop: number }>()
const ascoltatori = new Set<(acceso: boolean) => void>()

/* ————— API pubblica ————— */

export function suona(nome: Colpo, volume = 1) {
  if (!attivo || !ctx || ctx.state !== 'running' || !busColpi) return
  const ora = performance.now()
  if (ora - (ultimo.get(nome) ?? -1e9) < INTERVALLO) return
  ultimo.set(nome, ora)
  const buf = nastri.get(nome)
  if (!buf) return                                         // ancora in arrivo: meglio niente che in ritardo
  const src = ctx.createBufferSource()
  src.buffer = buf
  // piccola variazione: ±40 centesimi di intonazione, −1,5..0 dB di volume, così i colpi ripetuti non sono fotocopie
  src.playbackRate.value = Math.pow(2, (Math.random() * 0.8 - 0.4) / 12)
  const g = ctx.createGain()
  g.gain.value = lim01(volume) * MIX[nome] * (0.84 + Math.random() * 0.16)
  src.connect(g).connect(busColpi)
  src.onended = () => { src.disconnect(); g.disconnect() }
  src.start()
}

export function fondo(nome: Fondo, volume: number) {
  voluti.set(nome, lim01(volume))
  applicaFondo(nome)
}

export function acceso() { return attivo }

export function accendi(si: boolean) {
  if (si === attivo) return
  attivo = si
  try { sessionStorage.setItem(CHIAVE, si ? '1' : '0') } catch { /* navigazione privata: pazienza */ }
  if (si) {
    sveglia()
    // conferma udibile dell'accensione, appena il file c'è
    carica().then(() => { ultimo.delete('accensione'); suona('accensione', 0.9) })
  } else {
    smorza()
  }
  for (const fn of ascoltatori) fn(attivo)
}

export function ascolta(fn: (acceso: boolean) => void) {
  ascoltatori.add(fn)
  return () => { ascoltatori.delete(fn) }
}

/** Energia recente dell'uscita, 0..1 (attacco rapido, rilascio lento). 0 se il suono è spento. */
let livelloLiscio = 0
export function livello(): number {
  if (!attivo || !ctx || ctx.state !== 'running' || !analizzatore || !onda) return (livelloLiscio = 0)
  analizzatore.getFloatTimeDomainData(onda)
  let s = 0
  for (let i = 0; i < onda.length; i++) s += onda[i] * onda[i]
  const rms = Math.sqrt(s / onda.length)
  const v = Math.min(1, rms * 5)
  livelloLiscio = v > livelloLiscio ? v : livelloLiscio * 0.86 + v * 0.14
  return livelloLiscio
}

/** Spettro dell'uscita in byte (0..255) da basse ad alte; riempie al massimo dest.length valori (frequencyBinCount = 256). */
export function spettro(dest: Uint8Array): void {
  if (!attivo || !ctx || ctx.state !== 'running' || !analizzatore) { dest.fill(0); return }
  if (dest.length >= analizzatore.frequencyBinCount) analizzatore.getByteFrequencyData(dest as Uint8Array<ArrayBuffer>)
  else {
    const tutto = new Uint8Array(analizzatore.frequencyBinCount)
    analizzatore.getByteFrequencyData(tutto)
    dest.set(tutto.subarray(0, dest.length))
  }
}

/* ————— motore ————— */

function lim01(v: number) { return v > 1 ? 1 : v > 0 ? v : 0 }

/* Crea (o riprende) il contesto. Va chiamata dentro un gesto dell'utente. */
function sveglia() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC({ latencyHint: 'interactive' })
    generale = ctx.createGain()
    generale.gain.value = 0
    busColpi = ctx.createGain()
    busFondi = ctx.createGain()
    const comp = ctx.createDynamicsCompressor()            // limitatore morbido: tiene a bada i colpi che si sommano
    comp.threshold.value = -14
    comp.knee.value = 8
    comp.ratio.value = 12
    comp.attack.value = 0.003
    comp.release.value = 0.2
    analizzatore = ctx.createAnalyser()
    analizzatore.fftSize = 512
    analizzatore.smoothingTimeConstant = 0.6
    onda = new Float32Array(analizzatore.fftSize)
    busColpi.connect(generale)
    busFondi.connect(generale)
    generale.connect(comp).connect(analizzatore).connect(ctx.destination)
  }
  if (nascosta) return
  void ctx.resume()
  rampa(generale!.gain, GENERALE, 0.25)
  carica().then(() => { for (const f of FONDI) applicaFondo(f) })
}

function smorza() {
  if (!ctx || !generale) return
  rampa(generale.gain, 0, 0.2)
  const c = ctx
  setTimeout(() => { if ((!attivo || nascosta) && c.state === 'running') void c.suspend() }, 260)
}

function rampa(p: AudioParam, v: number, durata: number) {
  if (!ctx) return
  const t = ctx.currentTime
  p.cancelScheduledValues(t)
  p.setValueAtTime(p.value, t)
  p.linearRampToValueAtTime(v, t + durata)
}

/* Caricamento pigro di tutti i file (circa 170 KB in tutto), una volta sola. */
function carica() {
  if (caricamento) return caricamento
  if (!ctx) return Promise.resolve()
  const c = ctx
  caricamento = Promise.all([...COLPI, ...FONDI].map(async nome => {
    let buf: AudioBuffer | null = null
    try {
      const r = await fetch(`${BASE}${nome}.m4a`)
      if (!r.ok) throw new Error(String(r.status))
      buf = await decodifica(c, await r.arrayBuffer())
    } catch {
      buf = sintetizza(c, nome)                            // file mancante o formato non letto: si sintetizza
    }
    if (buf && (FONDI as Nome[]).includes(nome)) buf = preparaCiclo(c, buf)
    if (buf) nastri.set(nome, buf)
  })).then(() => {})
  return caricamento
}

/* decodeAudioData con la forma a callback, per i Safari che non restituiscono la promessa */
function decodifica(c: AudioContext, dati: ArrayBuffer) {
  return new Promise<AudioBuffer>((ok, no) => {
    const p = c.decodeAudioData(dati, ok, no)
    if (p && typeof p.then === 'function') p.then(ok, no)
  })
}

/* I fondi sono cicli già cuciti, ma la codifica AAC aggiunge silenzio ai bordi (diverso fra browser):
   lo togliamo e cuciamo di nuovo la fine sull'inizio con una dissolvenza incrociata di 80 ms. */
function preparaCiclo(c: AudioContext, buf: AudioBuffer) {
  const d = buf.getChannelData(0)
  let a = 0, b = d.length - 1
  while (a < b && Math.abs(d[a]) < 1e-5) a++
  while (b > a && Math.abs(d[b]) < 1e-5) b--
  const sr = buf.sampleRate
  const x = Math.min(Math.round(0.08 * sr), Math.floor((b - a) / 4))
  const n = b - a + 1 - x
  if (n <= x || x < 1) return buf
  const out = c.createBuffer(1, n, sr)
  const o = out.getChannelData(0)
  for (let i = 0; i < n; i++) o[i] = d[a + i]
  for (let i = 0; i < x; i++) {
    const k = i / x                                           // uguale potenza: niente buco a metà incrocio
    o[i] = d[a + i] * Math.sin(k * Math.PI / 2) + d[a + n + i] * Math.cos(k * Math.PI / 2)
  }
  return out
}

function applicaFondo(nome: Fondo) {
  if (!ctx || !busFondi) return
  const v = attivo && !nascosta ? (voluti.get(nome) ?? 0) * MIX[nome] : 0
  const vivo = vivi.get(nome)
  if (vivo) {
    clearTimeout(vivo.stop)
    rampa(vivo.g.gain, v, DISSOLVENZA)
    if (v === 0) {
      vivo.stop = window.setTimeout(() => {
        try { vivo.src.stop() } catch { /* già fermo */ }
        vivo.src.disconnect(); vivo.g.disconnect()
        vivi.delete(nome)
      }, DISSOLVENZA * 1000 + 80)
    }
    return
  }
  if (v === 0) return
  const buf = nastri.get(nome)
  if (!buf || ctx.state !== 'running') return               // arriverà con carica() o al ritorno sulla scheda
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const g = ctx.createGain()
  g.gain.value = 0
  src.connect(g).connect(busFondi)
  src.start(0, Math.random() * buf.duration)                 // partenza in un punto a caso: ogni visita un po' diversa
  vivi.set(nome, { src, g, stop: 0 })
  rampa(g.gain, v, DISSOLVENZA)
}

/* Scheda nascosta: silenzio e contesto sospeso. Al ritorno riprende solo se era acceso. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    nascosta = document.hidden
    if (!ctx) return
    if (nascosta) { for (const f of FONDI) applicaFondo(f); smorza() }
    else if (attivo) { sveglia() }
  })
  /* Uscita dalla pagina (anche verso un altro sito Roccia): fondi fermi e contesto sospeso subito, senza aspettare la dissolvenza.
     Se si torna indietro dalla cache del browser, riparte come al ritorno sulla scheda. */
  addEventListener('pagehide', () => {
    nascosta = true
    if (!ctx) return
    for (const f of FONDI) { const v = vivi.get(f); if (v) { clearTimeout(v.stop); try { v.src.stop() } catch { /* già fermo */ } v.src.disconnect(); v.g.disconnect(); vivi.delete(f) } }
    if (generale) { generale.gain.cancelScheduledValues(0); generale.gain.value = 0 }
    if (ctx.state === 'running') void ctx.suspend()
  })
  addEventListener('pageshow', e => {
    if (!e.persisted) return
    nascosta = document.hidden
    if (ctx && attivo && !nascosta) sveglia()
  })

  /* Nella stessa visita (ricarica della pagina) la scelta resta: se era acceso, riparte al primo gesto,
     perché senza un gesto il browser non lo permette. In una visita nuova sessionStorage è vuoto: spento. */
  let ricordato = false
  try { ricordato = sessionStorage.getItem(CHIAVE) === '1' } catch { /* niente */ }
  if (ricordato) {
    attivo = true
    const gesti = ['pointerdown', 'keydown', 'touchend'] as const
    const primo = () => {
      gesti.forEach(e => window.removeEventListener(e, primo, true))
      if (attivo) { sveglia() }
    }
    gesti.forEach(e => window.addEventListener(e, primo, true))
  }
}

/* ————— ricadute sintetiche (solo se un file non si carica) ————— */

function sintetizza(c: AudioContext, nome: Nome): AudioBuffer {
  const sr = c.sampleRate
  const durate: Record<Nome, number> = {
    visiera: 0.42, accensione: 0.5, scatto: 0.12, servo: 0.28, spinta: 0.34, aggancio: 0.3,
    segnale: 0.16, allarme: 0.9, soffio: 0.35, stanza: 4, elmo: 3,
  }
  const n = Math.round(durate[nome] * sr)
  const buf = c.createBuffer(1, n, sr)
  const d = buf.getChannelData(0)
  let lp = 0, lp2 = 0, fase = 0
  const rum = () => Math.random() * 2 - 1
  const clic = (t: number, t0: number, f: number) => t >= t0 ? Math.exp(-(t - t0) * 90) * (rum() * 0.6 + Math.sin(2 * Math.PI * f * (t - t0)) * 0.6) : 0
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = i / n
    let v = 0
    switch (nome) {
      case 'scatto': v = clic(t, 0, 2400) + clic(t, 0.035, 1700) * 0.6; break
      case 'aggancio': v = clic(t, 0, 900) + clic(t, 0.07, 2600) * 0.8; break
      case 'servo': { // dente di sega che sale, filtrato
        fase += (180 + 260 * k) / sr; const saw = 2 * (fase % 1) - 1
        lp += (saw - lp) * 0.25; v = lp * 0.5 * Math.sin(Math.PI * k) + clic(t, durate.servo - 0.03, 1800) * 0.4; break
      }
      case 'visiera': {
        lp += (rum() - lp) * 0.08; fase += (120 + 120 * k) / sr
        v = lp * 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.3)) + Math.sin(2 * Math.PI * fase) * 0.15 * (1 - k) + clic(t, 0.33, 1400) * 0.7; break
      }
      case 'accensione': {
        fase += (90 + 340 * k * k) / sr
        v = Math.sin(2 * Math.PI * fase) * 0.5 * Math.min(1, k * 4) * (1 - k * 0.6) + clic(t, 0, 1200) * 0.4; break
      }
      case 'spinta': { lp += (rum() - lp) * 0.3; lp2 += (lp - lp2) * 0.3; v = lp2 * 1.6 * Math.exp(-t * 8) * Math.min(1, t * 200); break }
      case 'soffio': { lp += (rum() - lp) * 0.5; v = (rum() - lp) * 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.2)); break }
      case 'segnale': { const on = t < 0.05 || (t > 0.09 && t < 0.14); v = on ? Math.sin(2 * Math.PI * 1320 * t) * 0.5 : 0; break }
      case 'allarme': {
        fase += (110 + 40 * k) / sr; const sq = Math.sign(Math.sin(2 * Math.PI * fase))
        lp += (sq - lp) * 0.06; v = lp * 0.6 * Math.min(1, k * 3) * (1 - Math.pow(k, 4)); break
      }
      case 'stanza': case 'elmo': { // rumore marrone, più chiuso per la stanza; i bordi li cuce preparaCiclo
        lp += (rum() * 0.05 - lp * 0.002); lp2 += (lp - lp2) * (nome === 'elmo' ? 0.2 : 0.05)
        v = lp2 * (nome === 'elmo' ? 0.8 : 1.2); break
      }
    }
    d[i] = Math.max(-0.9, Math.min(0.9, v))
  }
  // dissolvenza di 5 ms in coda contro gli scatti
  const f = Math.min(n, Math.round(0.005 * sr))
  for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f
  return buf
}

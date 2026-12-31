<p align="center">
  <img src=".github/header.svg" alt="Roccia Tech: the vision of Roccia Industries, keeper of the Soul Gem" width="100%">
</p>

<p align="center">
  <a href="https://rocciatech.com"><img src="https://img.shields.io/badge/rocciatech.com-F28C28?style=for-the-badge&logoColor=white" alt="rocciatech.com"></a>
  <a href="https://github.com/TheRealGalli"><img src="https://img.shields.io/badge/part%20of-Roccia%20Industries-F28C28?style=for-the-badge&logo=github&logoColor=white" alt="Part of Roccia Industries"></a>
  <img src="https://img.shields.io/badge/gem-soul-111111?style=for-the-badge" alt="Gem: soul">
</p>

<h3 align="center">🔶 Every kingdom needs someone who sees further. This is it.</h3>

---

Roccia Industries has six gems. **Roccia Tech holds the Soul Gem**: the vision that gives every piece a soul.

Music makes it eternal, Games makes it playable, Tech makes you *see* what comes next and then builds it.
[Roccia MCP](https://rocciamcp.com/) connects two open-source tools on your computer. Use either on its own or bring both into the same AI project.

- [Roccia Audio](https://rocciatech.com/#tecnologia) lets you compose, record, compare versions and export a mix. Try switching between four arrangements of *Supercastle* at the same playback position.
- [Roccia Vision](https://rocciatech.com/#vision) is a local engine for 3D design, physics, particle animation and film. Scroll around the crown, then explore [model construction](https://github.com/TheRealGalli/RocciaVision#from-parts-to-motion), [music-driven shots](https://github.com/TheRealGalli/RocciaVision#from-a-song-to-its-video) and [live interaction](https://github.com/TheRealGalli/RocciaVision#real-time-interaction).

[Start with Roccia MCP](https://github.com/TheRealGalli/roccia-mcp#readme). Audio comes with the starter. Vision is available separately.

The **Il nostro sogno** section leads to the original Fanteria 01 concept.

> *Il nuovo King non aspetta il futuro. Lo indossa.*

### 👁️ The hardware concept

A helmet that sees for you. Three eyes on the forehead, micro cameras looking behind and to the sides, two screens
inside, one per eye. **No windows, no blind spots, 360° vision.** Roccia's own models run inside the helmet, and the
only link to the outside is RocciaNet: nobody gets in.

That is the vision, turned into gear. The soul is what wears it.

### 🛡️ Fanteria 01

The anti-drone armor of the new King, shown whole and then opened up on the site:

- **Graphene, two layers.** A graphene suit with sensors woven into the weave, and plates that look like iron but are
  lighter and harder than steel. Every plate comes off without touching the others: you fix a piece, not the armor.
- **It walks. It doesn't fly.** Motors at shoulder, elbow, hip, knee and ankle, a load rod down to the sole.
  The motors don't lift for you: they lift *with* you. Hours of walking, not minutes.
- **Palm emitter.** Anti-drone lasers that aim together with the helmet.
- **Kit.** A heavy red cape on quick-release carabiners, and two collar diffusers that compose a fragrance trail from
  [RocciaElixir](https://rocciaelixir.com) essences.

### 💠 The empty socket

In the chest there is a hexagonal socket. Today it holds a swappable energy module, plus two batteries on the back:
about twenty hours of walking. Flight and long-range strikes need far more than that.

**That gap is for the core.** Fanteria 01 walks today. The socket waits. The day the King slots in the core, the place
is already his.

### 🏰 The family

Roccia means *rock*: the sword in the stone, built to last. Six gems, one crown.

🎵 [RocciaMusic](https://github.com/TheRealGalli/RocciaMusic) ·
🎮 [RocciaGames](https://github.com/TheRealGalli/RocciaGames) ·
🃏 [RocciaCards](https://github.com/TheRealGalli/RocciaCards) ·
💎 [RocciaKarats](https://github.com/TheRealGalli/RocciaKarats) ·
🧪 [RocciaElixir](https://github.com/TheRealGalli/RocciaElixir) ·
🔶 **RocciaTech** ·
🎛️ [Roccia MCP](https://github.com/TheRealGalli/roccia-mcp)

<details>
<summary>For developers</summary>

<br>

- **Live site:** [rocciatech.com](https://rocciatech.com), served by GitHub Pages from the root of the default branch
  (`CNAME` sets the domain; don't touch it).
- The build runs `sorgente/prerender.mjs` to put the initial React page into the HTML served by Pages. The browser hydrates it on arrival. The separate `?armatura` entry loads `src/App.tsx` and returns to `#sogno`.
- The six point clouds in `public/vision/` use eight bytes per point. WebGL2 can display the first 96,000 headphone points while the same request fills the rest of the buffer. `Letters.tsx` loads the remaining models near the 3D section. Both WebGL2 and Canvas use the same camera motion.
- Audio starts on request. The four mixes share a 64-beat timeline at 136 BPM. `src/home/movement.ts` controls body motion and `resonance.ts` samples the recorded frequency bands. The waveform comes from `src/onde.json`. To regenerate the 30 Hz bass, mid, treble and attack data, run `node scripts/bands.mjs` inside `sorgente/`.
- **Source:** `sorgente/`, a Vite + React + TypeScript app (three.js via `@react-three/fiber` and `drei`, GSAP for
  animation). Scroll-driven sections live in `sorgente/src/sezioni/`; `sorgente/src/roccia.ts` is the shared base
  (one scroll listener and one `requestAnimationFrame` for the whole site, progress exposed as the CSS variable `--t`).
- **What GitHub Pages publishes:** the built files copied to the repo root: `index.html`, `privacy.html`,
  `termini.html`, `assets/`, `img/`, `fonts/`, `audio/`, `vision/`.
- **Build and publish:**

  ```sh
  ./pubblica.sh          # npm ci (first time) + npm run build in sorgente/, then copies dist/ to the root
  git add -A && git commit -m "..." && git push
  ```

- **Local dev:** `cd sorgente && npm ci && npm run dev`.
- **Phones:** in the armor experience, narrow screens (≤ 820px) get a shorter story (no Energy section and no in-helmet view);
  `prefers-reduced-motion` shows the final state of each animation.
- The header image of this page lives in `.github/` so it never ships with the site.

</details>

<p align="center"><sub>© Roccia Industries · one soul, one vision.</sub></p>

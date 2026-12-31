import type { Pulse } from './material'

// All four edits share the 64-beat timeline. Move the rigid body on longer
// phrases. Faster transients still deform the individual particles.
const tau = 2 * Math.PI
const { sin, cos } = Math
export type Movement = { yaw: number; nod: number; bank: number; spin: number }
export const neutral: Movement = { yaw: 0, nod: 0, bank: 0, spin: 0 }

export function movement(mode: number, s: Pulse, previous: Movement, elapsed: number): Movement {
  const phase = tau * s.clock * 136 / 60
  const { bass, attack, mid, high } = s
  const weight = Math.min(1, bass + 0.62 * mid + 0.33 * high)
  let yaw: number, nod: number, bank: number
  switch (mode) {
    case 0: // Dub. The return trails the first swing by a dotted eighth.
      yaw = 0.15 * sin(phase / 8) + 0.048 * sin((phase - tau * 0.75) / 8)
      nod = 0.09 * bass + 0.046 * sin(phase / 4)
      bank = 0.068 * cos(phase / 8) * weight
      break
    case 1: // Alternating thrust, with a shorter recovery on hard kicks.
      yaw = 0.118 * sin(phase / 4) + 0.065 * attack * cos(phase / 2)
      nod = 0.155 * attack + 0.071 * bass - 0.055 * sin(phase)
      bank = 0.076 * sin(phase / 2) * weight
      break
    case 2: // Counter-rotate around the mids, lift on cymbals.
      yaw = -0.162 * sin(phase / 8) + 0.065 * mid * cos(phase / 2)
      nod = 0.096 * mid * sin(phase / 2) - 0.082 * high
      bank = -0.115 * sin(phase / 4) * weight
      break
    default: // Cinematic arc across four bars.
      yaw = 0.32 * sin(phase / 16)
      nod = 0.13 * sin(phase / 8) + 0.065 * mid
      bank = 0.105 * cos(phase / 16) * weight
  }
  // Integrate in seconds rather than frames. The previous attitude survives
  // a seek, a pause and the gap while the next file is being decoded.
  const blend = -Math.expm1(-elapsed / [0.105, 0.055, 0.075, 0.19][mode])
  return {
    yaw: previous.yaw + (yaw - previous.yaw) * blend,
    nod: previous.nod + (nod - previous.nod) * blend,
    bank: previous.bank + (bank - previous.bank) * blend,
    spin: phase / 8,
  }
}

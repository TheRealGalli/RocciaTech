import { dolce, tratto } from '../roccia'

const { sin, cos, PI } = Math
const span = (t: number, a: number, b: number) => dolce(tratto(t, a, b))
// Sample the same curved surfaces on devices without WebGL2.
export function guide(
  out: Float32Array,
  stage: number,
  progress: number,
  v: number,
  t: number,
  bass: number,
  clock: number,
) {
  const a = 2 * PI * progress,
    phase = 5 * t + clock * 0.85
  const flute = sin(a * 3 + phase)
  const height = v - 0.5
  let x = 0,
    y = 0,
    z = 0
  if (stage === 0) {
    x = 0.84 * (progress - 0.5)
    y =
      (0.105 + 0.025 * bass) * sin(a * 1.14 - 1.6 * t) +
      0.046 * flute +
      0.135 * height * cos(a * 1.65 + phase)
    z = height * sin(a * 1.65 + phase)
  } else if (stage === 1) {
    const radius = 0.145 + 0.245 * v
    x = radius * sin(a + 1.6 * t)
    y = 0.39 * height + 0.14 * radius * cos(a + 1.6 * t) + (0.043 + 0.016 * bass) * flute
    z = radius * cos(a + 1.6 * t) * 1.8
  } else if (stage === 2) {
    const latitude = height * 2.85
    const radius = 0.346 * cos(latitude)
    x = radius * sin(a + 2 * t)
    z = radius * cos(a + 2 * t) * 2
    y = 0.323 * sin(latitude) + (0.025 + 0.017 * bass) * flute
  } else {
    x = (0.39 + 0.052 * height) * cos(a)
    y = (0.115 + 0.126 * height) * sin(a) + 0.082 * cos(2 * a) + 0.022 * flute
    z = 0.62 * sin(a)
  }
  out[0] = x
  out[1] = -y
  out[2] = z
}
export function passage(t: number, u: number) {
  return span(t, 0.19 * u, 0.81 + 0.19 * u)
}

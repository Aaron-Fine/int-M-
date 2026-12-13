import type { Complex, OrbitResult, RenderQuality } from './types';

export type Pair = readonly [Complex, Complex];
export const EXAMPLE: Pair = [
  { re: 0.1875, im: 0 },
  { re: -0.875, im: 0 },
];
export const REAL_CUT: Pair = [
  { re: -1.25, im: 0 },
  { re: 0.25, im: 0 },
];
export interface StudyRequest {
  pins: Pair;
  cut: Pair;
  quality: RenderQuality;
}
export interface StudyResult {
  orbits: [OrbitResult, OrbitResult];
  samples: OrbitResult[];
}
export function interpolate([a, b]: Pair, t: number): Complex {
  if (t === 0) return a;
  if (t === 1) return b;
  return { re: a.re + (b.re - a.re) * t, im: a.im + (b.im - a.im) * t };
}
export function returnFactor(o: OrbitResult, k: number) {
  if (o.status !== 'attracting-cycle' || o.multiplierMagnitude === 0) return undefined;
  return o.multiplierMagnitude ** k;
}

import { expect, it } from 'vitest';
import { EXAMPLE, REAL_CUT, interpolate, returnFactor } from '../../../src/domain/investigation';
import { classifyOrbit } from '../../../src/domain/orbit';

it('compares equal multipliers on different clocks', () => {
  const [a, b] = EXAMPLE.map((c) => classifyOrbit(c));
  if (a?.status !== 'attracting-cycle' || b?.status !== 'attracting-cycle')
    throw Error('Expected cycles');
  expect(returnFactor(a, 2)).toBeCloseTo(0.25);
  expect(returnFactor(b, 2)).toBeCloseTo(0.25);
  expect(returnFactor(a, 2 / a.period)).toBeCloseTo(0.25);
  expect(returnFactor(b, 2 / b.period)).toBeCloseTo(0.5);
});
it('omits predictions for escaped, unresolved and superattracting points', () => {
  for (const re of [2, -0.75, -1]) {
    expect(returnFactor(classifyOrbit({ re, im: 0 }), 1)).toBeUndefined();
  }
});
it('keeps line endpoints exact, even for an oblique cut', () => {
  const pair = [
    { re: 0.1, im: -1 },
    { re: -0.3, im: 1e-22 },
  ] as const;
  expect(interpolate(pair, 0)).toEqual(pair[0]);
  expect(interpolate(pair, 1)).toEqual(pair[1]);
  expect(interpolate(REAL_CUT, 0.25)).toEqual(EXAMPLE[1]);
});

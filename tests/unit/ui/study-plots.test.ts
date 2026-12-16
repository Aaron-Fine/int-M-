import { expect, it } from 'vitest';
import { classifyOrbit } from '../../../src/domain/orbit';
import { takeaway } from '../../../src/ui/study-plots';

function compare(a: number, b: number, returns = false) {
  return takeaway([classifyOrbit({ re: a, im: 0 }), classifyOrbit({ re: b, im: 0 })], returns);
}
it('distinguishes per-return contraction from per-iteration speed', () => {
  expect(compare(0.1875, -0.9)).toContain('A attracts faster per iteration');
  expect(compare(0.1875, -0.9, true)).toContain(
    'B attracts faster per return. After two returns (2 steps for A, 4 for B)',
  );
});
it('distinguishes small factors and weak attraction', () => {
  expect(compare(1e-8, 1e-7)).toContain('A attracts faster');
  expect(compare(0.249999999999, -0.750000001)).not.toContain('100%');
});

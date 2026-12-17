import { describe, expect, it } from 'vitest';

import {
  buildPeriodKey,
  colorForAttracting,
  colorForEscaped,
  colorForOrbit,
  modulateForMultiplierAngle,
  OTHER_PERIODS_COLOR,
  PERIOD_EMPHASIS_PALETTE,
  type OrbitResult,
  type SemanticView,
} from '../../../src/domain';

const attracting: OrbitResult = {
  status: 'attracting-cycle',
  iterations: 20,
  evidence: ['converged-cycle'],
  period: 3,
  multiplierMagnitude: 0.2,
  multiplierAngle: Math.PI / 2,
  stabilityExponent: -Math.log(0.2) / 3,
};

describe('semantic coloring', () => {
  it('uses a neutral, opaque color for unresolved samples', () => {
    expect(
      colorForOrbit(
        {
          status: 'unresolved',
          iterations: 100,
          evidence: ['iteration-limit'],
        },
        'period',
      ),
    ).toEqual([96, 96, 96, 255]);
  });

  it('uses multiplier angle for hue and stability exponent for the teal ramp', () => {
    const multiplier = colorForOrbit(attracting, 'multiplier');
    const stability = colorForOrbit(attracting, 'stability');

    expect(multiplier[0]).not.toBe(multiplier[1]);
    expect(stability[0]).toBeLessThan(stability[1]);
    expect(stability[1]).toBeLessThan(stability[2]);
    expect(stability[3]).toBe(255);
  });

  it('keeps escaped samples visually distinct from unresolved gray', () => {
    const escaped = colorForOrbit(
      {
        status: 'escaped',
        iterations: 5,
        evidence: ['escape-radius'],
        escapeIteration: 5,
        smoothIteration: 4.5,
        magnitudeSquared: 12,
      },
      'stability',
    );

    expect(escaped).not.toEqual([96, 96, 96, 255]);
    expect(escaped[0]).toBeLessThan(escaped[1]);
    expect(escaped[1]).toBeLessThan(escaped[2]);
  });

  it('maps compact semantic-frame fields exactly like structured orbit results', () => {
    const views: readonly SemanticView[] = ['stability', 'multiplier', 'period'];
    for (const view of views) {
      expect(
        colorForAttracting(
          attracting.period,
          attracting.multiplierMagnitude,
          attracting.multiplierAngle,
          view,
        ),
      ).toEqual(colorForOrbit(attracting, view));

      const escaped: OrbitResult = {
        status: 'escaped',
        iterations: 5,
        evidence: ['escape-radius'],
        escapeIteration: 5,
        smoothIteration: 4.5,
        magnitudeSquared: 12,
      };
      expect(colorForEscaped(escaped.smoothIteration, view)).toEqual(colorForOrbit(escaped, view));
    }
  });

  it('colours the period view from the period key, neutral without one', () => {
    const key = buildPeriodKey(
      new Map([
        [3, 10],
        [1, 40],
      ]),
    );

    expect(colorForOrbit(attracting, 'period', key)).toEqual(PERIOD_EMPHASIS_PALETTE[1]);
    expect(colorForAttracting(1, 0.5, 0, 'period', key)).toEqual(PERIOD_EMPHASIS_PALETTE[0]);
    expect(colorForAttracting(2, 0.5, 0, 'period', key)).toEqual(OTHER_PERIODS_COLOR);
    expect(colorForOrbit(attracting, 'period')).toEqual(OTHER_PERIODS_COLOR);
  });

  it('modulates multiplier-view lightness along the argument direction', () => {
    const base = colorForAttracting(
      attracting.period,
      attracting.multiplierMagnitude,
      attracting.multiplierAngle,
      'multiplier',
    );
    const along = modulateForMultiplierAngle(base, 12, 0, 0);
    const against = modulateForMultiplierAngle(base, 12, 0, Math.PI);

    expect(along[3]).toBe(255);
    expect(along[1]).not.toBe(base[1]);
    expect(along[0] - base[0]).toBe(along[1] - base[1]);
    expect(along[1] - base[1]).toBe(along[2] - base[2]);
    expect(along[0]).not.toBe(against[0]);
  });
});

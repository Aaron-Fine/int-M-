import { interpolate, returnFactor, type Pair, type StudyResult } from '../domain/investigation';
import type { Complex, OrbitResult } from '../domain/types';
import { element, button } from './dom';
import { stabilityPosition } from './legend-model';

export const coord = (p: Complex) =>
  p.im === 0 ? String(p.re) : `${p.re} ${p.im < 0 ? '−' : '+'} ${Math.abs(p.im)}i`;
const ink = 'var(--accent)',
  gold = 'var(--warning)';
const svg = <K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number>,
) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
};
function graph(title: string) {
  const root = svg('svg', { viewBox: '0 0 480 160', role: 'img', 'aria-label': title });
  function label(x: number, y: number, text: string, color = 'currentColor') {
    const t = svg('text', { x, y, 'text-anchor': 'middle', fill: color, 'font-size': 14 });
    t.textContent = text;
    root.append(t);
  }
  for (const percent of [0, 50, 100]) {
    const y = 128 - 1.1 * percent;
    root.append(svg('path', { d: `M48 ${y}H460`, stroke: 'var(--line-strong)' }));
    label(22, y + 4, String(percent) + '%');
  }
  return { root, label };
}
/** Keep very weak and very strong contraction distinct from the endpoints. */
function percent(fraction: number) {
  const value = fraction * 100;
  if (fraction === 0) return '<1e-300%';
  if (value > 99.9999999) return '>99.9999999%';
  const digits = value > 99.99 ? Math.ceil(-Math.log10(100 - value)) + 4 : 4;
  return String(Number(value.toPrecision(digits))) + '%';
}

export function explanation(o: OrbitResult) {
  if (o.status === 'escaped') return 'Escaped at iteration ' + String(o.escapeIteration) + '.';
  if (o.status === 'unresolved') return 'Unresolved at this quality. No attraction estimate.';
  if (o.multiplierMagnitude === 0)
    return 'Period ' + String(o.period) + ' · Zero multiplier. Linear contraction vanishes.';
  return `Period ${o.period} · About ${percent(o.multiplierMagnitude)} of a tiny deviation remains after one full return.`;
}

export function takeaway([a, b]: StudyResult['orbits'], returns: boolean) {
  const unavailable = (name: string, o: OrbitResult) =>
    name +
    ' · ' +
    explanation(o) +
    ' Move ' +
    name +
    ' into a colored region away from its center.';
  if (a.status !== 'attracting-cycle' || a.multiplierMagnitude === 0) return unavailable('A', a);
  if (b.status !== 'attracting-cycle' || b.multiplierMagnitude === 0) return unavailable('B', b);
  const factor = (o: typeof a) => Math.log(o.multiplierMagnitude) / (returns ? 1 : o.period);
  const x = factor(a),
    y = factor(b);
  const verdict =
    Math.abs(x - y) <= 1e-12 * Math.max(Math.abs(x), Math.abs(y))
      ? 'A and B are effectively tied'
      : (x < y ? 'A' : 'B') + ' attracts faster';
  const clock = returns ? 'per return' : 'per iteration';
  const interval = returns
    ? `two returns (${2 * a.period} steps for A, ${2 * b.period} for B)`
    : 'two iterations';
  const estimate =
    !returns && (2 % a.period !== 0 || 2 % b.period !== 0) ? 'average trend' : 'local model';
  return `${verdict} ${clock}. After ${interval}, the ${estimate} leaves ${percent(Math.exp(2 * x))} of a tiny deviation at A and ${percent(Math.exp(2 * y))} at B.`;
}

function sampleReading(point: Complex, o: OrbitResult) {
  if (o.status === 'escaped')
    return `No stability estimate. The orbit escaped at step ${o.escapeIteration}, so it cannot settle into an attracting cycle.`;
  if (o.status === 'unresolved') {
    if (point.im === 0 && [-1.25, -0.75, 0.25].includes(point.re))
      return 'No stability estimate. This is a neutral boundary where |λ| = 1. There is no attracting cycle here.';
    return `No stability estimate. After ${o.iterations} steps the orbit had neither escaped nor shown a verifiable attracting cycle. Slow attraction and long periods can exceed the search limit. Try Detailed quality or a nearby sample.`;
  }
  const shrink = o.multiplierMagnitude === 0 ? '100%' : percent(-Math.expm1(-o.stabilityExponent));
  return `Period ${o.period} · ${shrink} average shrinkage per iteration. ${o.multiplierMagnitude === 0 ? 'At this center the linear term vanishes.' : `After a full return, about ${percent(o.multiplierMagnitude)} remains.`}`;
}

export function profile(
  samples: OrbitResult[],
  cut: Pair,
  source: HTMLSelectElement,
  inspect: (p: Complex) => void,
  sampleIndex: number,
  mark: (p: Complex, index: number) => void,
  place?: (p: Complex) => void,
) {
  const panel = element('div', { className: 'study-plot' });
  const { root, label } = graph(
    place
      ? 'Tap the curve or use the slider to move the selected point.'
      : 'Click the curve to inspect a point or move the slider and press Enter.',
  );
  let d = '',
    previous = 0;
  samples.forEach((o, i) => {
    if (o.status !== 'attracting-cycle') {
      previous = 0;
      return;
    }
    const x = 48 + (412 * i) / (samples.length - 1),
      y = 128 - 110 * stabilityPosition(o.stabilityExponent);
    d += (previous === o.period ? 'L' : 'M') + String(x) + ' ' + String(y);
    previous = o.period;
  });
  root.append(svg('path', { d, stroke: ink, fill: 'none', 'stroke-width': 2.5 }));
  for (let i = 0; i <= 4; i++) label(48 + i * 103, 151, String(i * 25) + '%');
  const cursor = svg('line', {
    y1: 10,
    y2: 128,
    stroke: gold,
    'stroke-dasharray': '4 3',
    'stroke-width': 2,
  });
  const sampleDot = svg('circle', {
    r: 4.5,
    fill: gold,
    stroke: 'var(--page)',
    'stroke-width': 1.5,
  });
  root.append(cursor, sampleDot);
  const range = element('input', {
    attributes: {
      type: 'range',
      min: '0',
      max: String(samples.length - 1),
      value: String(sampleIndex),
      'aria-label': 'Position along cross-section',
    },
  });
  const readout = element('div', { className: 'study-readout' });
  const current = () => interpolate(cut, range.valueAsNumber / (samples.length - 1));
  function update() {
    const o = samples[range.valueAsNumber];
    if (!o) return;
    const point = current(),
      x = 48 + (412 * range.valueAsNumber) / (samples.length - 1);
    cursor.setAttribute('x1', String(x));
    cursor.setAttribute('x2', String(x));
    sampleDot.setAttribute('visibility', o.status === 'attracting-cycle' ? 'visible' : 'hidden');
    if (o.status === 'attracting-cycle') {
      sampleDot.setAttribute('cx', String(x));
      sampleDot.setAttribute('cy', String(128 - 110 * stabilityPosition(o.stabilityExponent)));
    }
    readout.textContent = 'c = ' + coord(point) + ' · ' + sampleReading(point, o);
    range.setAttribute('aria-valuetext', readout.textContent);
    mark(point, range.valueAsNumber);
  }
  range.oninput = update;
  if (place) range.onchange = () => place(current());
  range.onkeydown = (event) => {
    if (!place && event.key === 'Enter') inspect(current());
  };
  root.addEventListener('click', (event) => {
    // Transform through the SVG viewBox, including any letterboxing on wide plots.
    const matrix = root.getScreenCTM();
    if (!matrix) return;
    const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    range.value = String(Math.round(((x - 48) / 412) * (samples.length - 1)));
    update();
    (place ?? inspect)(current());
  });
  const pick = button('Inspect sample');
  pick.hidden = !!place;
  pick.onclick = () => inspect(current());
  const header = element('div', { className: 'cut-heading' });
  header.append(element('h3', { text: 'Stability cross-section' }), source);
  panel.append(
    header,
    element('p', {
      className: 'plot-reading',
      text: 'Higher means faster attraction. Height shows how much a tiny deviation shrinks per iteration on average.',
    }),
    element('small', {
      text:
        (source.value === 'pins' ? 'A → B · ' : '') +
        coord(cut[0]) +
        ' to ' +
        coord(cut[1]) +
        ' · Horizontal position runs from 0% to 100% along this line.' +
        (place ? '' : ' Click the curve to inspect.'),
    }),
    root,
    range,
    readout,
    pick,
    element('small', {
      text: 'Gaps mark a change of period or a sample with no verified attraction. Select the gap to check its status. Height = 1 − exp(−κ).',
    }),
  );
  update();
  return panel;
}
function clockGraph(orbits: StudyResult['orbits'], returns: boolean) {
  const { root, label } = graph(
    'Local deviation remaining. Dots mark complete returns. Dashed curves show the average exponential trend.',
  );
  const span = returns
    ? 8
    : Math.max(8, ...orbits.map((o) => (o.status === 'attracting-cycle' ? o.period * 2 : 0)));
  for (let i = 0; i <= 4; i++) label(48 + i * 103, 151, String((span * i) / 4));
  orbits.forEach((o, i) => {
    if (o.status !== 'attracting-cycle' || o.multiplierMagnitude === 0) return;
    const step = returns ? 1 : o.period,
      color = i ? gold : ink;
    const path = Array.from(
      { length: 129 },
      (_, t) =>
        `${t ? 'L' : 'M'}${48 + (412 * t) / 128} ${128 - 110 * o.multiplierMagnitude ** ((span * t) / 128 / step)}`,
    ).join(' ');
    root.append(
      svg('path', {
        d: path,
        fill: 'none',
        stroke: color,
        'stroke-width': 2,
        'stroke-dasharray': i ? '4 4' : '9 4',
      }),
    );
    for (let k = 0; k <= span / step; k++) {
      const x = 48 + (412 * k * step) / span,
        y = 128 - 110 * o.multiplierMagnitude ** k;
      root.append(
        i
          ? svg('rect', {
              x: x - 6,
              y: y - 6,
              width: 12,
              height: 12,
              fill: 'none',
              stroke: color,
              'stroke-width': 2,
            })
          : svg('circle', { cx: x, cy: y, r: 4, fill: color }),
      );
    }
  });
  return root;
}
export function contraction(
  orbits: StudyResult['orbits'],
  initial: boolean,
  onChange: (returns: boolean) => void,
) {
  const panel = element('div', { className: 'study-plot' });
  const control = element('div', { className: 'study-actions' });
  const steps = button('Iterations'),
    cycles = button('Returns'),
    reading = element('p', { className: 'plot-reading' }),
    body = element('div');
  function draw(returns: boolean) {
    reading.textContent = returns
      ? 'Lower means stronger attraction per return. Each return takes as many steps as the period.'
      : 'Lower means faster attraction over the same number of iterations.';
    onChange(returns);
    steps.setAttribute('aria-pressed', String(!returns));
    cycles.setAttribute('aria-pressed', String(returns));
    body.replaceChildren(clockGraph(orbits, returns));
    orbits.forEach((o, i) => {
      const duration = returns ? 1 : o.status === 'attracting-cycle' ? o.period : 1;
      const factor = returnFactor(o, 2 / duration);
      const text =
        factor === undefined
          ? explanation(o)
          : `After 2 ${returns ? 'returns' : 'iterations'} ≈ ${percent(factor)} remains${Number.isInteger(2 / duration) ? '.' : ' (average trend).'}`;
      body.append(
        element('div', { text: (i ? 'B □  ' : 'A ●  ') + text, className: i ? 'pin-b' : 'pin-a' }),
      );
    });
  }
  steps.onclick = () => draw(false);
  cycles.onclick = () => draw(true);
  control.append(steps, cycles);
  panel.append(
    element('h3', { text: 'Local deviation remaining' }),
    control,
    reading,
    body,
    element('small', {
      text: 'Markers show complete returns. Dashes show the local linear trend. Individual steps can expand.',
    }),
  );
  draw(initial);
  return panel;
}

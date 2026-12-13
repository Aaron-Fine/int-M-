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
export function explanation(o: OrbitResult) {
  if (o.status === 'escaped') return 'Escaped at iteration ' + String(o.escapeIteration) + '.';
  if (o.status === 'unresolved') return 'Unresolved at this quality. No attraction estimate.';
  if (o.multiplierMagnitude === 0)
    return 'Period ' + String(o.period) + ' · Zero multiplier. Linear contraction vanishes.';
  return `Period ${o.period} · About ${Number((100 * o.multiplierMagnitude).toPrecision(4))}% of a tiny deviation remains after one full return.`;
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
  const factor = (o: typeof a) => o.multiplierMagnitude ** (returns ? 2 : 2 / o.period);
  const x = factor(a),
    y = factor(b);
  const verdict =
    Math.abs(x - y) <= 1e-12
      ? 'A and B are effectively tied'
      : (x < y ? 'A' : 'B') + ' attracts faster';
  const percent = (n: number) => String(Number((n * 100).toPrecision(4))) + '%';
  const interval = returns ? 'two returns' : 'two iterations';
  const estimate =
    !returns && (2 % a.period !== 0 || 2 % b.period !== 0) ? 'average trend' : 'local model';
  return `${verdict}. After ${interval}, the ${estimate} leaves ${percent(x)} of a tiny deviation at A and ${percent(y)} at B.`;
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
  root.append(cursor);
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
    readout.textContent = 'c = ' + coord(point) + ' · ' + explanation(o);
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
    element('small', {
      text:
        '1 − exp(−κ) · ' +
        coord(cut[0]) +
        ' to ' +
        coord(cut[1]) +
        ' · Gaps separate periods or missing attraction estimates.' +
        (place ? '' : ' Click the curve to inspect.'),
    }),
    root,
    range,
    readout,
    pick,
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
    body = element('div');
  function draw(returns: boolean) {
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
          : `After 2 ${returns ? 'returns' : 'iterations'} ≈ ${Number((factor * 100).toPrecision(4))}% remains${Number.isInteger(2 / duration) ? '.' : ' (average trend).'}`;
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
    body,
    element('small', {
      text: 'Markers show complete returns. Dashes show the local linear trend. Individual steps can expand.',
    }),
  );
  draw(initial);
  return panel;
}

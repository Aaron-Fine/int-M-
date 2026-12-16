import { createHandles } from './point-handles';
import { findCatalogComponent, type CatalogComponent } from '../catalog/components';
import {
  EXAMPLE,
  interpolate,
  REAL_CUT,
  type Pair,
  type StudyRequest,
  type StudyResult,
} from '../domain/investigation';
import type { Complex, OrbitResult, RasterSize, Viewport } from '../domain/types';
import { complexToPixel } from '../domain/viewport';
import { button, element } from './dom';
import { stabilityScale, stabilityPosition } from './legend-model';
import { parseShareDecimal } from './share-state';
import { takeaway, profile, contraction, explanation, coord } from './study-plots';
import type { QualityProfile } from './view-state';

const modes = ['Field Guide', 'Atlas', 'Laboratory'];
const chapters = [
  {
    title: 'What is a cycle?',
    description:
      'Choose a center to zoom in. In the main cardioid, 0 returns in one step. At the Basilica center, it takes two. Count the points in the dynamical plane.',
    entries: [
      ['Main cardioid', 'mi-p1-main'],
      ['Basilica', 'mi-p2-basilica'],
    ],
  },
  {
    title: 'Three paths to period three',
    description:
      'Both rabbits go from 1 to 3 at opposite angles. The Airplane takes the address 1 → 2 → 3. Each center still returns to zero in three steps.',
    entries: [
      ['Rabbit · 1/3', 'mi-p3-rabbit'],
      ['Airplane · 1 → 2 → 3', 'mi-p3-airplane'],
      ['Corabbit · 2/3', 'mi-p3-corabbit'],
    ],
  },
  {
    title: 'Which point attracts faster?',
    description:
      'Compare the two points on the real axis. Both halve a small deviation on each return. How many steps does each return take?',
    entries: [],
  },
  {
    title: 'How do periods double?',
    description:
      'Follow the real branch from period 1 to 2 to 4. In the component lens, each 1/2 step doubles the period. Try the next step yourself.',
    entries: [
      ['Period 1 center', 'mi-p1-main'],
      ['Period 2 center', 'mi-p2-basilica'],
      ['Period 4 center', 'mi-p4-6-9'],
    ],
  },
] as const;

interface Hooks {
  inspect: (point: Complex, component?: CatalogComponent) => void;
  overview: () => void;
  focusMap: () => void;
  fitPins: (pins: Pair) => void;
  showFigure: (kind: 'cycle' | 'lens') => void;
  visit: (entry: CatalogComponent) => void;
  profile: () => QualityProfile;
  changed: () => void;
  navigate: () => void;
  refresh: () => void;
  redraw: () => void;
  placementChanged: () => void;
  drawMode: (active: boolean) => void;
  drawing: () => boolean;
  feedback: (message: string) => void;
}
function action(text: string, run: () => void) {
  const b = button(text);
  b.onclick = run;
  return b;
}
function comparison(pins: Pair, orbits: StudyResult['orbits'], quality: string) {
  const table = element('table', {
    attributes: { 'aria-label': 'Pinned points at ' + quality + ' quality' },
  });
  const row = (title: string, values: readonly string[], heading = false) => {
    const tr = table.insertRow();
    tr.append(element('th', { text: title, attributes: { scope: 'row' } }));
    values.forEach((text, i) =>
      tr.append(element(heading ? 'th' : 'td', { text, className: i ? 'pin-b' : 'pin-a' })),
    );
  };
  row(quality, ['A ●', 'B □'], true);
  row('Parameter', pins.map(coord));
  row(
    'Outcome',
    orbits.map((o) => (o.status === 'attracting-cycle' ? 'Attracting' : o.status)),
  );
  row(
    'Period',
    orbits.map((o) => (o.status === 'attracting-cycle' ? String(o.period) : '—')),
  );
  row(
    '|λ|',
    orbits.map((o) =>
      o.status === 'attracting-cycle' ? o.multiplierMagnitude.toPrecision(5) : '—',
    ),
  );
  row(
    'κ per step',
    orbits.map((o) =>
      o.status === 'attracting-cycle'
        ? Number.isFinite(o.stabilityExponent)
          ? o.stabilityExponent.toPrecision(5)
          : '∞'
        : '—',
    ),
  );
  row(
    'Evidence',
    orbits.map((o) => o.evidence.join(', ').replaceAll('-', ' ') || 'No conclusion'),
  );
  return table;
}
function readSample(value: string | undefined) {
  const sample = Number(value);
  return value && Number.isInteger(sample) && sample >= 0 && sample <= 384 ? sample : 96;
}
const STUDY_LIMIT = 1e100;
function validPair(pair: Pair) {
  return pair.every(({ re, im }) => Math.abs(re) <= STUDY_LIMIT && Math.abs(im) <= STUDY_LIMIT);
}
function readPair(raw: string | undefined): Pair | undefined {
  if (!raw) return;
  const [a, b, c, d] = raw.split(',').map(parseShareDecimal);
  if (a === undefined || b === undefined || c === undefined || d === undefined) return;
  const pair: Pair = [
    { re: a, im: b },
    { re: c, im: d },
  ];
  return validPair(pair) ? pair : undefined;
}
const encodePair = (pair: Pair) => pair.flatMap((p) => [p.re, p.im]).join(',');
const part = (name: string) => element('div', { className: 'study-' + name });

// Sharing the pair by reference makes the line follow pin edits.
function restoreCut(raw: string | undefined, fixed: boolean, pins: Pair): Pair {
  const saved = readPair(raw);
  return saved && (fixed || encodePair(saved) !== encodePair(pins)) ? saved : pins;
}

export function createWorkspaces(shell: HTMLElement, hooks: Hooks) {
  const hash = location.hash.slice(0, 256).split('/');
  const restore = hash[0] === '#study';
  let mode = restore && ['1', '2'].includes(hash[1] ?? '') ? Number(hash[1]) : 0;
  let chapter = restore && ['0', '1', '2', '3'].includes(hash[2] ?? '') ? Number(hash[2]) : 0;
  let pins: Pair = restore ? (readPair(hash[3]) ?? EXAMPLE) : EXAMPLE;
  let cut = restoreCut(restore ? hash[4] : undefined, hash[7] === 'fixed', pins);
  let selection: Complex | undefined;
  let worker: Worker | undefined;
  let cursor: Complex | undefined;
  let showReturns = restore && hash[5] === 'returns';
  let sampleIndex = readSample(restore ? hash[6] : undefined);
  let result: StudyResult | undefined;
  const nav = element('nav', { className: 'study-nav', attributes: { 'aria-label': 'Workspace' } });
  const guide = part('guide'),
    heading = part('heading'),
    below = part('below'),
    overlay = part('overlay');

  const key = part('key'),
    bar = part('bar'),
    tick = part('tick'),
    summary = part('summary');
  bar.style.background = stabilityScale().background;
  bar.append(tick);
  tick.hidden = true;
  key.append('Weak', bar, 'Strong');
  const strip = part('strip');
  strip.append(key, summary);
  const intro = part('intro'),
    tools = part('actions'),
    plots = part('plots'),
    table = part('table');
  const title = element('h2'),
    number = element('span', { className: 'eyebrow' });
  const lead = part('lead');
  lead.append(number, title);
  const previous = action('‹ Previous', () => choose(chapter - 1));
  const next = action('Next step →', () => choose(chapter + 1));
  heading.append(lead, previous, next);
  const tabs = modes.map((name, i) =>
    action(name, () => {
      mode = i;
      render();
    }),
  );
  nav.append(...tabs);
  nav.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next =
      tabs[
        (tabs.indexOf(event.target as HTMLButtonElement) +
          (event.key === 'ArrowRight' ? 1 : -1) +
          tabs.length) %
          tabs.length
      ];
    next?.focus();
    next?.click();
  });
  guide.append(
    element('h2', { text: 'Field Guide' }),
    element('div', { text: 'Guided questions', className: 'eyebrow' }),
  );
  const questions = chapters.map((item, i) =>
    action('0' + String(i + 1) + '   ' + item.title, () => choose(i)),
  );
  guide.append(...questions);
  const guided = () => mode === 0 && chapter === 2;
  const handles = createHandles({
    pins: () => pins,
    move,
    inspect: hooks.inspect,
    redraw: hooks.redraw,
    placementChanged: hooks.placementChanged,
    beforeArm: () => hooks.drawMode(false),
  });
  const useSelection = part('actions');
  const assign = (index: 0 | 1) => {
    if (selection) {
      handles.cancel();
      move(index, selection);
    }
  };
  useSelection.append(
    action('Set A here', () => assign(0)),
    action('Set B here', () => assign(1)),
  );
  strip.append(useSelection);
  const source = element('select', {
    className: 'select cut-source',
    attributes: { 'aria-label': 'Cross-section line' },
  });
  for (const [value, text] of [
    ['real', 'Real axis'],
    ['pins', 'Connect A and B'],
    ['draw', 'Draw on map…'],
    ['custom', 'Drawn line'],
  ] as const) {
    const option = element('option', { text, attributes: { value } });
    if (value === 'custom') option.disabled = true;
    source.append(option);
  }
  const follows = () => cut === pins;
  function syncLine() {
    source.value = hooks.drawing()
      ? 'draw'
      : follows()
        ? 'pins'
        : encodePair(cut) === encodePair(REAL_CUT)
          ? 'real'
          : 'custom';
  }
  source.onchange = () => {
    handles.cancel();
    const choice = source.value;
    hooks.drawMode(choice === 'draw');
    if (choice === 'draw') return;
    cut = choice === 'pins' ? pins : REAL_CUT;
    request();
  };
  const options = element('details', { className: 'point-options' });
  const menu = part('actions');
  const option = (text: string, fn: () => void) =>
    action(text, () => {
      options.open = false;
      fn();
    });
  function startPlacement(index: 0 | 1) {
    handles.arm(index);
    hooks.focusMap();
  }
  menu.append(
    option('Move A', () => startPlacement(0)),
    option('Move B', () => startPlacement(1)),
    option('Swap A and B', () => replacePins([pins[1], pins[0]])),
    option('Restore example', restoreExample),
  );
  options.append(element('summary', { text: 'Point options' }), menu);
  const reset = action('Reset example', restoreExample);
  const fit = action('Show both points', () => hooks.fitPins(pins));
  fit.hidden = true;
  tools.append(handles.picker, handles.hint, fit, options, reset);
  below.append(intro, tools, plots);
  plots.addEventListener('keydown', (event) => {
    if (
      mode !== 1 ||
      !(event.target instanceof HTMLInputElement) ||
      !cursor ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key === 'a' || event.key === 'b') {
      event.preventDefault();
      const point = cursor;
      move(event.key === 'a' ? 0 : 1, point);
      hooks.inspect(point);
    }
  });
  const showStudy = () => mode !== 0 || chapter === 2;
  function choose(i: number) {
    if (!chapters[i]) return;
    chapter = i;
    render();
    if (matchMedia('(max-width: 68rem)').matches) heading.scrollIntoView({ block: 'start' });
  }
  function restoreExample() {
    handles.cancel();
    handles.setGuided(guided());
    sampleIndex = 96;
    showReturns = false;
    pins = EXAMPLE;
    cut = pins;
    hooks.overview();
    request();
  }
  function acceptPair(pair: Pair) {
    if (validPair(pair)) return true;
    hooks.feedback(
      'Pins and cross-sections require coordinates between −1e100 and 1e100. The study is unchanged.',
    );
    hooks.redraw();
    return false;
  }
  function replacePins(pair: Pair) {
    if (!acceptPair(pair)) return;
    if (follows()) cut = pair;
    pins = pair;
    request();
  }
  function move(index: 0 | 1, p: Complex) {
    if (guided()) handles.arm(index);
    replacePins(index === 0 ? [p, pins[1]] : [pins[0], p]);
  }
  function contextual() {
    useSelection.hidden =
      guided() ||
      !showStudy() ||
      !selection ||
      pins.some((p) => p.re === selection?.re && p.im === selection.im);
  }
  let hasCycle = false;
  const figureLink = action('Show cycle', () => hooks.showFigure(chapter === 3 ? 'lens' : 'cycle'));
  function syncFigure() {
    figureLink.hidden = !hasCycle || (chapter !== 0 && chapter !== 3);
    figureLink.textContent = chapter === 3 ? 'Show component lens' : 'Show cycle';
  }
  function question() {
    if (guided()) {
      intro.textContent = result
        ? takeaway(result.orbits, showReturns)
        : 'Comparing the two points…';
      return;
    }
    const item = chapters[chapter] ?? chapters[0];
    intro.replaceChildren(
      element('p', {
        text: item.description,
      }),
    );
    const links = part('actions');
    for (const [name, id] of item.entries) {
      const entry = findCatalogComponent(id);
      if (entry) links.append(action(name, () => hooks.visit(entry)));
    }
    syncFigure();
    links.append(figureLink);
    intro.append(links);
  }
  function render() {
    hooks.navigate();
    shell.dataset['mode'] = ['guide', 'atlas', 'lab'][mode];
    shell.dataset['chapter'] = String(chapter);
    shell.classList.toggle('is-study', showStudy());
    guide.hidden = mode !== 0;
    intro.hidden = mode !== 0;
    previous.hidden = next.hidden = mode !== 0;
    previous.disabled = chapter === 0;
    next.disabled = chapter === chapters.length - 1;
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === mode)));
    questions.forEach((q, i) => q.setAttribute('aria-pressed', String(i === chapter)));
    number.textContent =
      mode === 0
        ? 'Chapter 0' + String(chapter + 1)
        : mode === 1
          ? 'Parameter plane'
          : 'Pinned points';
    title.textContent =
      mode === 0
        ? (chapters[chapter]?.title ?? 'Field Guide')
        : mode === 1
          ? 'Trace a cross-section'
          : 'Compare attraction rates';
    handles.setGuided(guided());
    reset.hidden = !guided();
    options.hidden = guided();
    strip.hidden = guided();
    if (guided()) intro.setAttribute('role', 'status');
    else intro.removeAttribute('role');
    tools.hidden = plots.hidden = !showStudy();
    hooks.drawMode(false);
    handles.cancel();
    options.open = false;
    contextual();
    question();
    if (showStudy() && !result) request();
    else display();
  }
  let restoreFocus: HTMLElement | undefined;
  function request() {
    worker?.terminate();
    worker = undefined;
    result = undefined;
    cursor = undefined;
    contextual();
    if (!plots.inert) {
      const active = document.activeElement;
      restoreFocus = active instanceof HTMLElement && plots.contains(active) ? active : undefined;
    }
    plots.inert = true;
    plots.setAttribute('aria-busy', 'true');
    if (!plots.childElementCount) plots.textContent = 'Calculating…';
    table.replaceChildren();
    hooks.refresh();
    if (!showStudy()) return;
    if (mode === 0) question();
    function fail() {
      worker?.terminate();
      worker = undefined;
      restoreFocus = undefined;
      plots.inert = false;
      plots.setAttribute('aria-busy', 'false');
      if (guided()) intro.textContent = 'Calculation interrupted. Retry to update the comparison.';
      plots.replaceChildren(action('Calculation failed · Retry', request));
    }
    let task: Worker;
    try {
      task = new Worker(new URL('../worker/study.worker.ts', import.meta.url), {
        type: 'module',
        name: 'int-m-study',
      });
      worker = task;
      task.onmessage = ({ data }: MessageEvent<StudyResult>) => {
        if (worker !== task) return;
        task.terminate();
        worker = undefined;
        result = data;
        display();
      };
      task.onerror = (event) => {
        event.preventDefault();
        if (worker === task) fail();
      };
      task.postMessage({ pins, cut, quality: hooks.profile().quality } satisfies StudyRequest);
    } catch {
      fail();
    }
  }
  const sampleActions = part('actions');
  for (const index of [0, 1] as const) {
    sampleActions.append(
      action(index ? 'Use sample as B' : 'Use sample as A', () => {
        if (!cursor) return;
        const point = cursor;
        move(index, point);
        hooks.inspect(point);
      }),
    );
  }
  function addSampleActions() {
    plots.querySelector('.study-plot')?.append(sampleActions);
    plots.append(
      action('Compare A and B in Laboratory →', () => {
        mode = 2;
        render();
        title.tabIndex = -1;
        title.focus();
      }),
    );
  }
  function display() {
    plots.inert = false;
    plots.setAttribute('aria-busy', 'false');
    table.hidden = !showStudy() || mode === 1;
    const canRestore =
      showStudy() &&
      (document.activeElement === document.body || plots.contains(document.activeElement));
    const refocus = canRestore ? restoreFocus : undefined;
    restoreFocus = undefined;
    syncLine();
    if (showStudy() && result) {
      const { samples, orbits } = result;
      table.replaceChildren(comparison(pins, orbits, hooks.profile().label));
      plots.replaceChildren();
      if (mode !== 2)
        plots.append(
          profile(
            samples,
            cut,
            source,
            hooks.inspect,
            sampleIndex,
            (p, index) => {
              if (sampleIndex !== index) hooks.changed();
              sampleIndex = index;
              cursor = p;
              hooks.redraw();
            },
            guided() && !follows()
              ? (p) => {
                  handles.place(p);
                  hooks.inspect(p);
                }
              : undefined,
          ),
        );
      if (mode !== 1)
        plots.append(
          contraction(orbits, showReturns, (value) => {
            if (showReturns !== value) hooks.changed();
            showReturns = value;
            if (guided()) question();
          }),
        );
    }
    if (mode === 1 && result) addSampleActions();
    const target = refocus instanceof HTMLInputElement ? plots.querySelector('input') : refocus;
    target?.focus({ preventScroll: true });
    hooks.refresh();
  }
  const line = part('line'),
    dot = part('cursor');
  overlay.append(line, dot, handles.a, handles.b);
  function layout(view: Viewport, size: RasterSize) {
    overlay.hidden = !showStudy();
    if (overlay.hidden) return;
    const project = (p: Complex) => complexToPixel(view, size, p);
    const place = (node: HTMLElement, p: Complex) => {
      const { x, y } = project(p);
      if (node instanceof HTMLButtonElement)
        node.tabIndex = x < 0 || x > size.width || y < 0 || y > size.height ? -1 : 0;
      node.style.left = String((100 * x) / size.width) + '%';
      node.style.top = String((100 * y) / size.height) + '%';
    };
    const visiblePins = handles.display(view);
    place(handles.a, visiblePins[0]);
    place(handles.b, visiblePins[1]);
    const missing = [handles.a, handles.b].filter((node) => node.tabIndex < 0);
    fit.hidden = missing.length === 0;
    fit.textContent =
      (missing.length === 2 ? 'A and B' : missing[0] === handles.a ? 'A' : 'B') +
      ' offscreen · Show both points';
    line.hidden = mode === 2;
    dot.hidden = line.hidden || !cursor;
    line.classList.toggle('is-fixed', !follows());
    if (line.hidden) return;
    const endpoints = follows() ? visiblePins : cut;
    if (cursor)
      place(
        dot,
        follows() && visiblePins !== pins ? interpolate(endpoints, sampleIndex / 384) : cursor,
      );
    const start = project(endpoints[0]),
      end = project(endpoints[1]);
    const dx = ((end.x - start.x) / size.width) * overlay.clientWidth,
      dy = ((end.y - start.y) / size.height) * overlay.clientHeight;
    place(line, endpoints[0]);
    line.style.width = String(Math.hypot(dx, dy)) + 'px';
    line.style.transform = 'translateY(-50%) rotate(' + String(Math.atan2(dy, dx)) + 'rad)';
  }
  function select(p?: Complex, o?: OrbitResult) {
    selection = p;
    hasCycle = o?.status === 'attracting-cycle';
    syncFigure();
    if (!p) handles.cancel();
    contextual();
    tick.hidden = o?.status !== 'attracting-cycle';
    if (o?.status === 'attracting-cycle')
      tick.style.left = String(100 * stabilityPosition(o.stabilityExponent)) + '%';
    summary.textContent = o
      ? explanation(o)
      : p
        ? 'Inspecting…'
        : 'Select a point to inspect its orbit.';
  }
  function fragment() {
    if (
      mode === 0 &&
      chapter === 0 &&
      pins === EXAMPLE &&
      cut === pins &&
      !showReturns &&
      sampleIndex === 96
    )
      return '';
    const path = [mode, chapter, encodePair(pins), encodePair(cut)];
    const fixed = !follows() && encodePair(cut) === encodePair(pins);
    if (showReturns || sampleIndex !== 96 || fixed)
      path.push(showReturns ? 'returns' : 'iterations', sampleIndex);
    if (fixed) path.push('fixed');
    return '#study/' + path.join('/');
  }
  return {
    nav,
    guide,
    heading,
    below,
    overlay,
    strip,
    table,
    layout,
    select,
    fragment,
    setView: (view: string) => {
      shell.dataset['view'] = view;
      key.hidden = view !== 'stability';
    },
    start: () => {
      select();
      render();
    },
    guided,
    pick: (index: 0 | 1) => {
      if (guided()) handles.arm(index);
      else if (mode !== 0) {
        if (selection) assign(index);
        else handles.arm(index);
      }
    },
    syncLine,
    handles,
    trace: (points: Pair) => {
      if (!acceptPair(points)) return;
      cut = points;
      request();
    },
    refreshQuality: request,
    dispose: () => worker?.terminate(),
  };
}

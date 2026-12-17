import type { Pair } from '../domain/investigation';
import type { Complex, Viewport } from '../domain/types';
import { button, element } from './dom';

type Index = 0 | 1;
interface Actions {
  pins: () => Pair;
  move: (i: Index, p: Complex) => void;
  inspect: (p: Complex) => void;
  redraw: () => void;
  placementChanged: () => void;
  beforeArm: () => void;
}
const nameOf = (i: Index) => (i === 0 ? 'A' : 'B');

/** Move the handle during capture. Only a committed position starts a worker job. */
export function createHandles(actions: Actions) {
  let guided = false;
  let target: Index | undefined;
  let drag:
    { id: number; index: Index; start: Complex; x: number; y: number; scale: number } | undefined;
  let preview: Pair | undefined;
  let view: Viewport | undefined;
  const hint = element('span', { className: 'point-hint', attributes: { role: 'status' } });
  const a = handle(0),
    b = handle(1);
  const handles = [a, b] as const;
  const picker = element('div', {
    className: 'point-picker',
    attributes: { role: 'group', 'aria-label': 'Point to move' },
  });
  const choices = handles.map((_, i) => {
    const choice = button(i === 0 ? '● A' : '■ B');
    choice.onclick = () => arm(i === 0 ? 0 : 1);
    picker.append(choice);
    return choice;
  });
  function announce() {
    if (view) actions.placementChanged();
    hint.textContent = guided
      ? `Click the map to move ${nameOf(target ?? 1)}.`
      : target === undefined
        ? 'Drag A or B, or tap a marker and then its destination.'
        : `Choose a new spot for ${nameOf(target)}. Tap it again or press Escape to cancel.`;
    handles.forEach((node, i) => node.setAttribute('aria-pressed', String(target === i)));
    choices.forEach((node, i) => node.setAttribute('aria-pressed', String(target === i)));
  }
  function arm(index: Index) {
    actions.beforeArm();
    target = !guided && target === index ? undefined : index;
    if (!guided && target !== undefined) actions.inspect(actions.pins()[index]);
    announce();
  }
  function cancel() {
    const active = !!drag || (!guided && target !== undefined);
    const held = drag;
    drag = undefined;
    if (!guided) target = undefined;
    preview = undefined;
    if (held && handles[held.index].hasPointerCapture(held.id))
      handles[held.index].releasePointerCapture(held.id);
    announce();
    if (active) actions.redraw();
    return active;
  }
  function place(p: Complex) {
    if (target === undefined) return;
    const index = target;
    if (!guided) cancel();
    actions.move(index, p);
  }
  function delta(index: Index, start: Complex, x: number, y: number) {
    const point = { re: start.re + x, im: start.im - y };
    return index === 0
      ? ([point, actions.pins()[1]] as const)
      : ([actions.pins()[0], point] as const);
  }
  function begin(event: PointerEvent, index: Index, node: HTMLButtonElement) {
    if (!event.isPrimary || event.button !== 0 || !view || drag) return;
    const height = node.parentElement?.clientHeight;
    if (!height) return;
    node.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId,
      index,
      start: actions.pins()[index],
      x: event.clientX,
      y: event.clientY,
      scale: view.spanY / height,
    };
  }
  function update(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!preview && Math.hypot(dx, dy) < 4) return;
    preview = delta(drag.index, drag.start, dx * drag.scale, dy * drag.scale);
    actions.redraw();
  }
  function end(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    update(event);
    const index = drag.index,
      point = preview?.[index];
    drag = undefined;
    preview = undefined;
    if (!point) {
      arm(index);
      return;
    }
    if (!guided) target = undefined;
    announce();
    actions.move(index, point);
    actions.inspect(point);
  }
  function handle(index: Index) {
    const node = button(nameOf(index), {
      className: index === 0 ? 'map-handle' : 'map-handle is-b',
      title: `Move ${nameOf(index)} · Drag or choose a destination`,
    });
    node.setAttribute('aria-label', 'Move point ' + nameOf(index));
    node.onpointerdown = (e) => begin(e, index, node);
    node.onpointermove = update;
    node.onpointerup = end;
    node.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) cancel();
    };
    node.onclick = (e) => {
      if (e.detail === 0) arm(index);
    };
    node.onkeydown = (e) => {
      const height = node.parentElement?.clientHeight;
      if (!e.key.startsWith('Arrow') || !height || !view) return;
      e.preventDefault();
      const step = (view.spanY / height) * (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const point = delta(index, actions.pins()[index], dx, dy)[index];
      cancel();
      actions.move(index, point);
      actions.inspect(point);
    };
    return node;
  }
  announce();
  return {
    a,
    b,
    hint,
    picker,
    activeName: () => (target === undefined ? undefined : nameOf(target)),
    setGuided(value: boolean) {
      guided = value;
      picker.hidden = !value;
      target = value ? 1 : undefined;
      announce();
    },
    arm,
    cancel,
    place,
    display: (viewport: Viewport) => {
      view = viewport;
      return preview ?? actions.pins();
    },
  };
}

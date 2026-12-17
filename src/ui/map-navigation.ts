import type { Viewport } from '../domain/types';
import type { ShareSelection } from './share-state';
import { button, element } from './dom';

interface Stop {
  viewport: Viewport;
  selection: ShareSelection | undefined;
}

interface Navigation {
  canvas: HTMLCanvasElement;
  side: HTMLElement;
  inspector: HTMLElement;
  legend: HTMLElement;
  find: HTMLInputElement;
  restore: (stop: Stop) => void;
}

/** Local map history. The browser's Back button still leaves the application. */
export function createMapNavigation(ui: Navigation) {
  const stops: Stop[] = [];
  let lastWheel = -Infinity;
  const bar = element('nav', {
    className: 'map-navigation',
    attributes: { 'aria-label': 'Explorer shortcuts' },
  });
  const compact = matchMedia('(max-width: 68rem)');
  function jump(target: HTMLElement, block: ScrollLogicalPosition = 'start') {
    if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (!compact.matches) {
      // Scroll only the sidebar. scrollIntoView also moves the map on short laptops.
      const rect = target.getBoundingClientRect();
      if (ui.side.contains(target)) {
        const offset = block === 'center' ? (ui.side.clientHeight - rect.height) / 2 : 0;
        ui.side.scrollTop += rect.top - ui.side.getBoundingClientRect().top - offset;
        return;
      }
      const center = rect.top + rect.height / 2;
      if (center >= 0 && center <= innerHeight) return;
    }
    target.scrollIntoView({ block });
  }
  const map = button('Map');
  map.onclick = () => jump(ui.canvas, 'center');
  const back = button('Back', { title: 'Restore the previous map view (Backspace on map)' });
  back.disabled = true;
  back.onclick = () => {
    const stop = stops.pop();
    if (!stop) return;
    lastWheel = -Infinity;
    back.disabled = stops.length === 0;
    ui.restore(stop);
    if (compact.matches || back.disabled) jump(ui.canvas, 'center');
  };
  const find = button('Find', { title: 'Find a component (Ctrl or Command + K)' });
  find.setAttribute('aria-keyshortcuts', 'Control+k Meta+k');
  find.onclick = () => {
    jump(ui.find, 'center');
    ui.find.select();
  };
  const evidence = button('Evidence', { title: 'Point evidence (E on map)' });
  evidence.onclick = () => jump(ui.inspector);
  const legend = button('Legend', { title: 'Color key (L on map)' });
  legend.onclick = () => jump(ui.legend);
  bar.append(map, back, find, evidence, legend);
  return {
    bar,
    jump,
    showView: () => {
      if (compact.matches) {
        ui.canvas.focus({ preventScroll: true });
        ui.canvas.closest('.explorer')?.scrollIntoView({ block: 'start' });
      } else jump(ui.canvas, 'center');
    },
    map: () => jump(ui.canvas, 'center'),
    back: () => back.click(),
    evidence: () => evidence.click(),
    legend: () => legend.click(),
    find: () => find.click(),
    remember(stop: Stop, wheel = false) {
      const now = performance.now();
      const grouped = wheel && now - lastWheel < 350;
      lastWheel = wheel ? now : -Infinity;
      if (grouped) return;
      stops.push(stop);
      if (stops.length > 40) stops.shift();
      back.disabled = false;
    },
  };
}

import type { CatalogComponent } from '../catalog/components';
import type { Viewport, RasterSize } from '../domain/types';
import { complexToPixel } from '../domain/viewport';
import { element, button } from './dom';

// Address prefix membership is a catalog relation, independent of the viewport's
// estimated nesting trail and of the classification of any nearby sample.
export function sharesAddress(root: CatalogComponent, entry: CatalogComponent): boolean {
  const prefix = root.angledInternalAddress;
  if (!prefix) return root.period === 1;
  return prefix.every((step, i) => {
    const other = entry.angledInternalAddress?.[i];
    return (
      other?.toPeriod === step.toPeriod &&
      other.fromPeriod === step.fromPeriod &&
      other.rotation.numerator === step.rotation.numerator &&
      other.rotation.denominator === step.rotation.denominator
    );
  });
}
export function createBranchOverlay(redraw: () => void) {
  const canvas = element('canvas', {
    className: 'study-branch',
    attributes: { 'aria-hidden': 'true' },
  });
  const controls = element('div', { className: 'study-branches' });
  const toggle = button('Highlight address branch', { pressed: false });
  const summary = element('span', { attributes: { role: 'status' } });
  const limit = element('select', {
    className: 'select',
    attributes: { 'aria-label': 'Maximum catalog period' },
  });
  for (let period = 3; period <= 12; period++)
    limit.append(
      element('option', {
        text: 'Through period ' + String(period),
        attributes: { value: String(period) },
      }),
    );
  limit.value = '12';
  controls.append(toggle, limit, summary);
  let catalog: readonly CatalogComponent[] = [];
  let matches: readonly CatalogComponent[] = [];
  let selected: CatalogComponent | undefined;
  let enabled = false;
  function update() {
    const root = selected;
    controls.hidden = root?.period !== 3 || catalog.length === 0;
    const active = enabled && !controls.hidden;
    toggle.setAttribute('aria-pressed', String(active));
    limit.hidden = canvas.hidden = !active;
    matches = [];
    summary.textContent = '';
    if (active && root) {
      const entries = catalog.filter((row) => row.period <= Number(limit.value));
      matches = entries.filter((row) => sharesAddress(root, row));
      summary.textContent = `${matches.length} of ${entries.length} centers share this angled address prefix, including the selected center. Dots can overlap.`;
    }
    redraw();
  }
  toggle.onclick = () => {
    enabled = !enabled;
    update();
  };
  limit.onchange = update;
  controls.hidden = canvas.hidden = true;
  return {
    controls,
    canvas,
    load: (entries: readonly CatalogComponent[]) => {
      catalog = entries;
      update();
    },
    select: (entry?: CatalogComponent) => {
      selected = entry;
      update();
    },
    layout: (viewport: Viewport, size: RasterSize) => {
      if (canvas.hidden) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.fillStyle = '#ffb977';
      for (const row of matches) {
        const { x, y } = complexToPixel(viewport, size, row.center);
        ctx.fillRect(x - 1, y - 1, 3, 3);
      }
    },
  };
}

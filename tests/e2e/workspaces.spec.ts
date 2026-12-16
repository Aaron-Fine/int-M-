import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore', exact: true }).click();
  await expect(page.locator('#explorer')).toHaveAttribute('data-render-stage', 'stable', {
    timeout: 20000,
  });
});
test('guide links the catalog prefix to a real center and preserves it across modes', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Rabbit · 1/3', exact: true }).click();
  await expect(page.locator('.coordinates__magnification')).not.toHaveText('1.00×');
  await page.getByRole('button', { name: 'Highlight address branch' }).click();
  await expect(page.locator('.study-branches')).toContainText('574 of 4016');
  await page.getByLabel('Maximum catalog period').selectOption('3');
  await expect(page.locator('.study-branches')).toContainText('1 of 5');
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  await expect(page.locator('.inspector')).toContainText('Douady rabbit');
  await page.getByRole('button', { name: 'Set A here' }).click();
  await page.getByRole('button', { name: 'Laboratory', exact: true }).click();
  await expect(page.locator('.study-table')).toContainText('0.74486');
  await expect(page.locator('.study-plot')).toContainText('Zero multiplier');
});
test('an equal multiplier yields different per-iteration predictions', async ({ page }) => {
  await page.getByRole('button', { name: /03 +Which point/ }).click();
  await expect(page.locator('.study-plots svg')).toHaveCount(2);
  const b = page.locator('.study-plot .pin-b');
  await expect(b).toContainText('50%');
  await expect(page.locator('.study-intro')).toContainText('A attracts faster');
  await expect(page.locator('.study-intro')).toContainText(
    '25% of a tiny deviation at A and 50% at B',
  );
  await page.getByRole('button', { name: 'Returns', exact: true }).click();
  await expect(b).toContainText('25%');
  await expect(page.locator('.study-intro')).toContainText('effectively tied');
  await page.getByLabel('Cross-section line').selectOption('real');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  await page.getByLabel('Position along cross-section').press('ArrowRight');
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await expect(page.locator('.inspector')).toContainText('Attracting cycle');
  await expect(page.getByLabel('Position along cross-section')).toBeFocused();
  await page.getByLabel('Cross-section line').selectOption('pins');
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
  await expect(page).toHaveURL(
    /#study\/0\/2\/0.1875,0,-0.87109375,0\/0.1875,0,-0.87109375,0\/returns\/97$/,
  );
  await expect(page.getByRole('button', { name: 'Returns', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Position along cross-section')).toHaveValue('97');
  await page.reload();
  await expect(page.locator('.guidance')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Returns', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Position along cross-section')).toHaveValue('97');
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
});
test('drawing a cut preserves the viewport and Escape cancels', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const draw = page.getByLabel('Cross-section line');
  await draw.selectOption('draw');
  await page.keyboard.press('Escape');
  await expect(draw).toHaveValue('pins');
  await draw.selectOption('draw');
  const box = await page.locator('.explorer__canvas').boundingBox();
  if (!box) throw Error('Missing canvas');
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.65, { steps: 3 });
  await page.mouse.up();
  await expect(draw).toHaveValue('custom');
  await expect(page.locator('.study-plot small').first()).not.toContainText('A → B');
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();
});
test('study modes fit narrow screens and have accessible controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const name of ['Atlas', 'Laboratory', 'Field Guide']) {
    await page.getByRole('button', { name, exact: true }).click();
    if (name === 'Field Guide') await page.getByRole('button', { name: /03 +Which point/ }).click();
    await expect(page.locator('.study-plot svg')).toHaveCount(name === 'Field Guide' ? 2 : 1);
    await expect(page.locator('.study-plot svg').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  }
});
test('drag, tap to place and keyboard moves update the same pair', async ({ page }) => {
  await page.getByRole('button', { name: 'Laboratory', exact: true }).click();
  const point = page.getByRole('button', { name: 'Move point A', exact: true });
  const table = page.locator('.study-table');
  await expect(table).toContainText('0.1875');
  const rect = await point.boundingBox();
  if (!rect) throw Error('Missing A');
  await page.mouse.move(rect.x + 23, rect.y + 23);
  await page.mouse.down();
  await page.mouse.move(rect.x - 32, rect.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(table.locator('table')).toBeVisible();
  await expect(table).not.toContainText('0.1875');
  await expect(table).toContainText('-0.875');
  await point.click();
  await expect(point).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(point).toHaveAttribute('aria-pressed', 'false');
  await point.click();
  await page.locator('.explorer__canvas').click({ position: { x: 82, y: 88 } });
  await expect(point).toHaveAttribute('aria-pressed', 'false');
  await expect(table).toContainText('escaped');
  await page.locator('.point-options summary').click();
  await page.getByRole('button', { name: 'Restore example' }).click();
  await expect(table).toContainText('0.1875');
  await point.press('ArrowLeft');
  await expect(table.locator('table')).toBeVisible();
  await expect(table).not.toContainText('0.1875');
});

test.describe('touch placement', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 800 } });
  test('tap to compare repeatedly, change target and reset', async ({ page }) => {
    await page.getByRole('button', { name: /03 +Which point/ }).tap();
    const canvas = page.locator('.explorer__canvas');
    const intro = page.locator('.study-intro');
    const table = page.locator('.study-table');
    await expect(intro).toContainText('A attracts faster');
    await canvas.tap({ position: { x: 40, y: 60 } });
    await expect(intro).toContainText('B · Escaped');
    await expect(table).toContainText('0.1875');
    const first = await table.innerText();
    await canvas.tap({ position: { x: 110, y: 60 } });
    await expect(table).not.toHaveText(first);
    await expect(table).toContainText('0.1875');
    await page.getByLabel('Cross-section line').selectOption('real');
    await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.point-picker button').first().tap();
    await page.locator('.study-plot svg').first().tap();
    await expect(table.locator('table')).toBeVisible();
    await expect(table).not.toContainText('0.1875');
    await page.getByRole('button', { name: 'Reset example' }).tap();
    await expect(intro).toContainText('A attracts faster');
    await expect(table).toContainText('0.1875');
    await expect(table).toContainText('-0.875');
    await expect(page.locator('.point-picker button').last()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test('keyboard search, evidence, legend and map history form a round trip', async ({ page }) => {
  const map = page.locator('.explorer__canvas');
  await expect(map).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 720 });
  const mapTop = await map.evaluate((node) => node.getBoundingClientRect().top);
  await page.keyboard.press('Control+k');
  const find = page.getByRole('searchbox', { name: 'Find a component' });
  await expect(find).toBeFocused();
  await find.fill('rabbit');
  await find.press('ArrowDown');
  await expect(page.locator('.catalog-find__results button').first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(find).toBeFocused();
  await find.press('Enter');
  await expect(map).toBeFocused();
  await expect(page.locator('.inspector')).toContainText('Douady rabbit');
  const mag = page.locator('.coordinates__magnification');
  await expect(mag).not.toHaveText('1.00×');
  await page.keyboard.press('e');
  await expect(page.locator('.inspector')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(map).toBeFocused();
  await page.keyboard.press('l');
  await expect(page.locator('.legend')).toBeFocused();
  await expect(page.locator('.legend')).toBeInViewport();
  expect(await map.evaluate((node) => node.getBoundingClientRect().top)).toBeCloseTo(mapTop, 0);
  await page.keyboard.press('Escape');
  await expect(map).toBeFocused();
  await map.press('Backspace');
  await expect(mag).toHaveText('1.00×');
  await expect(page.locator('.inspector')).not.toContainText('Douady rabbit');
  await expect(page.locator('.map-navigation').getByText('Back')).toBeDisabled();
});

test('double-click zoom and Back return to the selected point', async ({ page }) => {
  const map = page.locator('.explorer__canvas');
  const mag = page.locator('.coordinates__magnification');
  await map.dblclick({ position: { x: 92, y: 80 } });
  await expect(mag).toHaveText('4.00×');
  await page.locator('.map-navigation').getByText('Back').click();
  await expect(mag).toHaveText('1.00×');
  await expect(page.locator('.inspector')).toContainText('Escaped');
  await map.press('z');
  await expect(mag).toHaveText('4.00×');
});

test('switch workspaces by keyboard and pin a sample without leaving the slider', async ({
  page,
}) => {
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  await nav.getByRole('button', { name: 'Field Guide' }).press('ArrowRight');
  await expect(nav.getByRole('button', { name: 'Atlas' })).toBeFocused();
  await page.getByLabel('Cross-section line').selectOption('real');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  const slider = page.getByLabel('Position along cross-section');
  await slider.press('ArrowRight');
  await slider.press('a');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  await expect(slider).toBeFocused();
  await nav.getByRole('button', { name: 'Atlas' }).press('ArrowRight');
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await nav.getByRole('button', { name: 'Laboratory' }).press('ArrowLeft');
  await page.locator('.study-plot svg').click();
  await expect(slider).not.toHaveValue('97');
  await expect(page.locator('.study-strip')).toContainText('Period 1');
});

test('only named destinations change the view while reading chapters', async ({ page }) => {
  const prev = page.getByRole('button', { name: /Previous/ });
  await expect(prev).toBeDisabled();
  await page.locator('.study-intro').getByText('Basilica', { exact: true }).click();
  const zoom = page.locator('.coordinates__magnification');
  const center = page.locator('.coordinates__center');
  await expect(zoom).not.toHaveText('1.00×');
  const z = await zoom.innerText(),
    c = await center.innerText();
  const next = page.getByRole('button', { name: 'Next step' });
  for (const step of [next, next, prev, prev]) {
    await step.click();
    await expect(zoom).toHaveText(z);
    await expect(center).toHaveText(c);
  }
  await expect(prev).toBeDisabled();
});

test('the guide tracks both pins and explains a neutral real-axis sample', async ({ page }) => {
  await page.getByRole('button', { name: /03 +Which point/ }).click();
  const source = page.getByLabel('Cross-section line');
  await expect(source).toHaveValue('pins');
  const line = page.locator('.study-line');
  const initial = await line.getAttribute('style');
  await page.locator('.explorer__canvas').click({ position: { x: 80, y: 80 } });
  await expect(line).not.toHaveAttribute('style', initial ?? '');
  await expect(page).toHaveURL(/#study\/0\/2\/([^/]+)\/\1$/);
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  await source.selectOption('real');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  const reading = page.locator('.study-readout');
  await expect(reading).toContainText('29.29% average shrinkage');
  const slider = page.getByLabel('Position along cross-section');
  await slider.evaluate((node: HTMLInputElement) => {
    node.value = '128';
    node.dispatchEvent(new Event('input'));
  });
  await expect(reading).toContainText('neutral boundary');
});

test('the eighth-turn lens opens the predicted satellite', async ({ page }) => {
  await page.goto(
    '/?v=1&c=-0.999443872065674,0.2653875324684073&s=0.0757284784600279&view=stability&q=detailed&sel=-0.999443872065674,0.2653875324684073#study/0/3',
  );
  await page.locator('.lens summary').click();
  await expect(page.locator('.lens')).toContainText('45°');
  await page.getByRole('button', { name: 'Zoom to the 1/8 child, period 64' }).click();
  await expect(page.locator('.feedback')).toContainText('Zoomed to the 1/8 child, period 64');
});

test('failed studies allow retry and pending plots cannot change pins', async ({ page }) => {
  await page.evaluate(() => {
    const Native = window.Worker;
    let attempt = 0;
    window.Worker = class extends Native {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (options?.name !== 'int-m-study') return;
        attempt++;
        if (attempt === 1) this.postMessage = () => this.dispatchEvent(new ErrorEvent('error'));
        if (attempt === 3) this.postMessage = () => undefined;
      }
    };
  });
  await page.getByRole('button', { name: /03 +Which point/ }).click();
  await page.getByText('Calculation failed · Retry').click();
  const source = page.getByLabel('Cross-section line');
  await expect(source).toBeVisible();
  await source.selectOption('real');
  const slider = page.getByLabel('Position along cross-section');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'true');
  await slider.evaluate((e) => e.focus());
  await expect(slider).not.toBeFocused();
});
test('jump to the figure, escape to the map and reveal offscreen pins', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const map = page.locator('.explorer__canvas');
  await page.keyboard.press('Control+k');
  const find = page.getByRole('searchbox');
  await find.fill('rabbit');
  await find.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(find).toBeFocused();
  await expect(find).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(map).toBeFocused();
  await page.locator('.study-intro').getByText('Basilica', { exact: true }).click();
  await page.getByText('Show cycle', { exact: true }).click();
  await expect(page.locator('.portrait')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(map).toBeFocused();
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Rabbit · 1/3', exact: true }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  const fit = page.getByRole('button', { name: /Show both points/ });
  await expect(fit).toBeInViewport();
  await fit.click();
  await expect(fit).toBeHidden();
  await expect(page.locator('.map-handle').first()).toBeInViewport();
  await expect(page.locator('.map-handle').last()).toBeInViewport();
  await expect(page.locator('.point-picker')).toBeInViewport({ ratio: 1 });
});

test('a fixed section survives reload when its endpoints match the two pins', async ({ page }) => {
  await page.goto(
    '/?v=1&c=-0.75,0&s=2.5&view=stability&q=balanced#study/1/0/-1.25,0,0.25,0/-1.25,0,0.25,0',
  );
  const line = page.getByLabel('Cross-section line');
  await line.selectOption('real');
  await expect(page).toHaveURL(/\/fixed$/);
  await page.reload();
  await expect(line).toHaveValue('real');
  await page.locator('.point-options summary').click();
  await page.getByRole('button', { name: 'Move A', exact: true }).press('Enter');
  await expect(page.locator('.explorer__canvas')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#study\/1\/0\/[^/]+,0.25,0\/-1.25,0,0.25,0$/);
  await expect(line).toHaveValue('real');
});
test('Atlas assignment and Laboratory transition keep keyboard focus', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const assign = page.getByRole('button', { name: 'Use sample as A' });
  await assign.press('Enter');
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  await expect(assign).toBeFocused();
  await page.getByRole('button', { name: /Compare A and B in Laboratory/ }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Compare attraction rates' })).toBeFocused();
});

test('Chapter 1 names both centers without covering their markers', async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const markers = [...document.querySelectorAll('.catalog-marker__dot')].map((e) =>
            e.getBoundingClientRect(),
          );
          const labels = [
            ...document.querySelectorAll(
              '.catalog-marker--room-for-callout .catalog-marker__label',
            ),
          ];
          return labels.filter((e) => {
            const r = e.getBoundingClientRect();
            return (
              r.width > 0 &&
              markers.every(
                (m) =>
                  m.right <= r.left || m.left >= r.right || m.bottom <= r.top || m.top >= r.bottom,
              )
            );
          }).length;
        }),
      )
      .toBe(2);
  }
});

test('drawing survives recomputation and yields to each pin placement method', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const line = page.getByLabel('Cross-section line');
  const options = page.locator('.point-options summary');
  const map = page.locator('.explorer__canvas');
  await line.selectOption('draw');
  await options.click();
  await page.getByRole('button', { name: 'Swap A and B' }).click();
  await expect(page.locator('.study-plots')).toHaveAttribute('aria-busy', 'false');
  await expect(line).toHaveValue('draw');
  await map.press('a');
  await expect(line).toHaveValue('pins');
  await map.press('Escape');
  await line.selectOption('draw');
  await page.getByRole('button', { name: 'Move point B' }).press('Enter');
  await expect(line).toHaveValue('pins');
  await page.keyboard.press('Escape');
  await line.selectOption('draw');
  await options.click();
  await page.getByRole('button', { name: 'Move A', exact: true }).click();
  await expect(line).toHaveValue('pins');
  const marker = page.locator('[data-catalog-id="mi-p3-1-2"].catalog-marker');
  await marker.press('Enter');
  await expect(marker).toHaveCount(0);
  await expect(map).toBeFocused();
  await expect(page).toHaveURL(/#study\/1\/0\/-0.122[^/]*,0.1875,0\//);
});
test('Shift draws a rectangle and wheel zoom cancels a pending line', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const line = page.getByLabel('Cross-section line');
  await line.selectOption('draw');
  const canvas = page.locator('.explorer__canvas');
  const preview = page.locator('.zoom-selection');
  const box = await canvas.boundingBox();
  if (!box) throw Error('No map');
  const begin = async () => {
    await page.mouse.move(box.x + 60, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 140, { steps: 4 });
  };
  await page.keyboard.down('Shift');
  await begin();
  await expect.poll(async () => (await preview.boundingBox())?.height).toBeGreaterThan(70);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await begin();
  await expect(preview).toHaveCSS('height', '2px');
  await page.mouse.wheel(0, -150);
  await expect(page.locator('.coordinates__magnification')).not.toHaveText('1.00×');
  await page.mouse.up();
  await expect(line).toHaveValue('pins');
  await expect(preview).toBeHidden();
});
test('large selections and cuts cannot silently replace shareable study coordinates', async ({
  page,
}) => {
  await page.goto('/?v=1&c=1e101,0&s=2.5&sel=1e101,0#study/1/0');
  await page.getByRole('button', { name: 'Set A here' }).click();
  await expect(page.locator('.feedback')).toContainText('study is unchanged');
  await expect(page.locator('.study-plot small').first()).toContainText('0.1875');
  await page.getByLabel('Cross-section line').selectOption('draw');
  const canvas = page.locator('.explorer__canvas');
  await canvas.dragTo(canvas, {
    sourcePosition: { x: 55, y: 55 },
    targetPosition: { x: 125, y: 135 },
  });
  await expect(page.getByLabel('Cross-section line')).toHaveValue('pins');
  await expect(page).toHaveURL(/#study\/1\/0\/0.1875,0,-0.875,0\/0.1875,0,-0.875,0$/);
});
test('the address trail keeps the map in view on a narrow Atlas screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?v=1&c=-0.11026826739331091,0.887461814882336&s=0.025#study/1/0');
  await page
    .locator('.nesting-trail')
    .getByRole('button', { name: /Zoom to Main cardioid/ })
    .click();
  await expect(page.locator('.coordinates__magnification')).toHaveText('1.00×');
  await expect(page.locator('.explorer__canvas')).toBeInViewport();
});

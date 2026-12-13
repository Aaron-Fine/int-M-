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
  await page.getByRole('button', { name: 'Rabbit · 1/3', exact: true }).click();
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
  await page.getByLabel('Position along cross-section').press('ArrowRight');
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await expect(page.locator('.inspector')).toContainText('Attracting cycle');
  await expect(page.getByLabel('Position along cross-section')).toBeFocused();
  await page.getByLabel('Cross-section line').selectOption('pins');
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
  await expect(page).toHaveURL(/#study\/0\/2\/0.1875,0,-0.87109375,0\/0.1875,0,-0.87109375,0$/);
  await expect(page.getByRole('button', { name: 'Returns', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Position along cross-section')).toHaveValue('97');
  await page.reload();
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
});
test('drawing a cut preserves the viewport and Escape cancels', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const draw = page.getByLabel('Cross-section line');
  await draw.selectOption('draw');
  await page.keyboard.press('Escape');
  await expect(draw).toHaveValue('real');
  await draw.selectOption('draw');
  const box = await page.locator('.explorer__canvas').boundingBox();
  if (!box) throw Error('Missing canvas');
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.65, { steps: 3 });
  await page.mouse.up();
  await expect(draw).toHaveValue('custom');
  await expect(page.locator('.study-plot small')).not.toContainText('-1.25 to 0.25');
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();
});
test('study modes fit narrow screens and have accessible controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const name of ['Atlas', 'Laboratory', 'Field Guide']) {
    await page.getByRole('button', { name, exact: true }).click();
    if (name === 'Field Guide') await page.getByRole('button', { name: /03 +Which point/ }).click();
    await expect(page.locator('.study-plot svg')).toBeVisible();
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

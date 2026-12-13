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
  await page.getByRole('button', { name: 'Pin as A' }).click();
  await page.getByRole('button', { name: 'Laboratory', exact: true }).click();
  await expect(page.locator('.study-table')).toContainText('0.74486');
  await expect(page.locator('.study-plot')).toContainText('Zero multiplier');
});
test('an equal multiplier yields different per-iteration predictions', async ({ page }) => {
  await page.getByRole('button', { name: /03 +Which point/ }).click();
  await expect(page.locator('.study-plots svg')).toHaveCount(2);
  const b = page.locator('.study-plot .pin-b');
  await expect(b).toContainText('50%');
  await page.getByRole('button', { name: 'Returns', exact: true }).click();
  await expect(b).toContainText('25%');
  await page.getByLabel('Position along cross-section').press('ArrowRight');
  await page.getByRole('button', { name: 'Inspect sample' }).click();
  await expect(page.locator('.inspector')).toContainText('Attracting cycle');
  await page.getByRole('button', { name: 'Pin as B' }).click();
  await page.getByRole('button', { name: 'Line A–B' }).click();
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
  await expect(page).toHaveURL(/#study\/0\/2\/0.1875,0,-0.87109375,0\/0.1875,0,-0.87109375,0$/);
  await page.reload();
  await expect(page.locator('.study-table')).toContainText('-0.87109375');
  await expect(page.locator('.study-plot small').first()).toContainText('-0.87109375');
});
test('drawing a cut preserves the viewport and Escape cancels', async ({ page }) => {
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  const draw = page.getByRole('button', { name: 'Draw line' });
  await draw.click();
  await page.keyboard.press('Escape');
  await expect(draw).toHaveAttribute('aria-pressed', 'false');
  await draw.click();
  const box = await page.locator('.explorer__canvas').boundingBox();
  if (!box) throw Error('Missing canvas');
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.65, { steps: 3 });
  await page.mouse.up();
  await expect(draw).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.study-plot small')).not.toContainText('-1.25 to 0.25');
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeDisabled();
});
test('study modes fit narrow screens and have accessible controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const name of ['Atlas', 'Laboratory']) {
    await page.getByRole('button', { name, exact: true }).click();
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

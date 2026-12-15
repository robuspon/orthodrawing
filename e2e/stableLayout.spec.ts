/**
 * Showing or hiding grading results must not move or resize the drawing
 * sheet, nor move the buttons of the "views to 3D" header.
 */
import { expect, test } from '@playwright/test';
import { dotCentre, drawChain, expectNoErrors, expectSamePlace, openSample, sheetNodes, trackErrors } from './helpers';

test('3D to views: a node of the sheet stays in place when checking, editing and clearing', async ({ page }) => {
  const errors = trackErrors(page);
  await openSample(page, 1);
  const grid = await sheetNodes(page);
  // A 2 × 2 square near the top left, where the front view would go.
  await drawChain(page, [grid[1][1], grid[1][3], grid[3][3], grid[3][1], grid[1][1]]);

  const REF = 40; // any dot well inside the sheet
  const before = await dotCentre(page, REF);
  const pitch = grid[0][1].x - grid[0][0].x;

  await page.getByRole('button', { name: 'Corregir' }).click();
  await expect(page.locator('.results')).toBeVisible();
  await expectSamePlace(page, before, REF, 'after checking');

  // Drawing again makes the results stale.
  await drawChain(page, [grid[5][1], grid[5][2]]);
  await expect(page.locator('.stale')).toBeVisible();
  await expectSamePlace(page, before, REF, 'after drawing again');

  await page.getByRole('button', { name: 'Corregir' }).click();
  await expectSamePlace(page, before, REF, 'after checking again');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Borrar todo' }).click();
  await expectSamePlace(page, before, REF, 'after clearing');

  // The node spacing did not change either.
  const after = await sheetNodes(page);
  expect(Math.abs(after[0][1].x - after[0][0].x - pitch)).toBeLessThan(0.5);
  expectNoErrors(errors);
});

test('3D to views: the scale of the sheet changes when the window is resized', async ({ page }) => {
  await openSample(page, 1);
  const before = await sheetNodes(page);
  await page.setViewportSize({ width: 1200, height: 700 });
  const after = await sheetNodes(page);
  expect(after[0][1].x - after[0][0].x).not.toBeCloseTo(before[0][1].x - before[0][0].x, 0);
});

test('isometric perspective: a node of the sheet stays in place when checking', async ({ page }) => {
  const errors = trackErrors(page);
  await openSample(page, 6);
  const REF = 30;
  const before = await dotCentre(page, REF);
  await page.getByRole('button', { name: 'Corregir' }).click();
  await expect(page.locator('.results')).toBeVisible();
  await expectSamePlace(page, before, REF, 'after checking');
  expectNoErrors(errors);
});

test('views to 3D: the header buttons stay put and the summary is visible without scrolling', async ({ page }) => {
  const errors = trackErrors(page);
  await openSample(page, 2);
  const check = page.getByRole('button', { name: 'Corregir' });
  const pdf = page.getByRole('button', { name: 'Descargar PDF' });
  const checkBefore = await check.boundingBox();
  const pdfBefore = await pdf.boundingBox();
  const targetBefore = await page.locator('.target-sheet').boundingBox();

  for (let i = 0; i < 2; i++) {
    await check.click();
    await expect(page.locator('.results')).toBeVisible();
    expect(await check.boundingBox()).toEqual(checkBefore);
    expect(await pdf.boundingBox()).toEqual(pdfBefore);
    expect(await page.locator('.target-sheet').boundingBox()).toEqual(targetBefore);
  }
  await expect(page.locator('.counter')).toHaveText(/2/);

  // Chips and the message, inside the window and without scrolling.
  const viewport = page.viewportSize()!;
  for (const el of [page.locator('.results .summary-chips'), page.locator('.results .messages')]) {
    await expect(el).toBeInViewport({ ratio: 1 });
    const box = (await el.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
  expectNoErrors(errors);
});

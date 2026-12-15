/**
 * Sheet size: room for the three views, and a sheet that scrolls rather than
 * shrinking its nodes below a comfortable spacing.
 */
import { type Page, expect, test } from '@playwright/test';
import { MIN_NODE_PX } from '../src/ui/sheet2d/Sheet2D';
import { dotCentre, expectNoErrors, expectSamePlace, openSample, sheetNodes, trackErrors } from './helpers';

/** Opens a "3D to views" exercise of a full nx × ny × nz block, through a share link (dev server modules). */
async function openBlock(page: Page, nx: number, ny: number, nz: number, grid: [number, number, number] = [nx, ny, nz]): Promise<void> {
  await page.goto('/');
  const hash = await page.evaluate(async ([x, y, z, gx, gy, gz]) => {
    // Served by the dev server; a variable path keeps the type checker out of it.
    const src = '/src/core/';
    const codec = await import(/* @vite-ignore */ `${src}share/codec.ts`);
    const { pieceFrom } = await import(/* @vite-ignore */ `${src}piece.ts`);
    const cells: Array<[number, number, number]> = [];
    for (let k = 0; k < z; k++) for (let j = 0; j < y; j++) for (let i = 0; i < x; i++) cells.push([i, j, k]);
    return codec.HASH_PREFIX + (await codec.encodeExercise({ title: 'Bloque', mode: 'toViews', piece: pieceFrom([gx, gy, gz], cells) }));
  }, [nx, ny, nz, ...grid]);
  await page.goto(`/${hash}`);
  await expect(page.locator('.drawing-sheet')).toBeVisible();
}

const spacing = (grid: Array<Array<{ x: number; y: number }>>) => grid[0][1].x - grid[0][0].x;

test('level 1: a roomier sheet (12 × 10 units) that still fits with comfortable nodes', async ({ page }) => {
  await openSample(page, 1);
  const grid = await sheetNodes(page);
  expect(grid.length).toBe(11);
  expect(grid[0].length).toBe(13);
  expect(spacing(grid)).toBeGreaterThanOrEqual(MIN_NODE_PX);
  await expect(page.locator('.drawing-scroll')).not.toHaveClass(/scrollable/);
  await expect(page.locator('.pan-hint')).toBeHidden();
});

test('a big piece: the sheet keeps 40 px between nodes and can be moved', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1200, height: 700 });
  await openBlock(page, 6, 6, 6);
  const scroller = page.locator('.drawing-scroll');
  await expect(scroller).toHaveClass(/scrollable/);
  await expect(page.locator('.pan-hint')).toBeVisible();
  expect(Math.abs(spacing(await sheetNodes(page)) - MIN_NODE_PX)).toBeLessThan(0.5);

  // Middle button drag.
  const box = (await scroller.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(cx - 120, cy - 90, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  const after1 = await scroller.evaluate((el) => [el.scrollLeft, el.scrollTop]);
  expect(after1[0]).toBeGreaterThan(100);
  expect(after1[1]).toBeGreaterThan(60);
  // Nothing drawn by moving the sheet.
  await expect(page.locator('.strokes line')).toHaveCount(0);

  // Space bar held + left drag.
  await page.mouse.move(cx, cy);
  await page.keyboard.down(' ');
  await page.mouse.down();
  await page.mouse.move(cx + 60, cy + 40, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up(' ');
  const after2 = await scroller.evaluate((el) => [el.scrollLeft, el.scrollTop]);
  expect(after1[0] - after2[0]).toBeGreaterThan(40);
  expect(after1[1] - after2[1]).toBeGreaterThan(20);
  await expect(page.locator('.strokes line')).toHaveCount(0);

  // Drawing still works on the moved sheet.
  const grid = await sheetNodes(page);
  const visible = grid.filter((row) => row[0].y > box.y + 20 && row[0].y < box.y + box.height - 20);
  const row = visible[1].filter((p) => p.x > box.x + 20 && p.x < box.x + box.width - 20);
  await page.mouse.click(row[0].x, row[0].y);
  await page.mouse.click(row[2].x, row[2].y);
  await page.mouse.click(row[2].x, row[2].y);
  await expect(page.locator('.strokes line')).not.toHaveCount(0);

  // Grading does not move it either (point 1).
  const REF = 200;
  const before = await dotCentre(page, REF);
  await page.getByRole('button', { name: 'Corregir' }).click();
  await expect(page.locator('.results')).toBeVisible();
  await expectSamePlace(page, before, REF, 'after checking on a scrolled sheet');
  expectNoErrors(errors);
});

test('a small piece built in a big grid gets the sheet of the piece, not of the grid', async ({ page }) => {
  // 3 × 2 × 2 block in a 6 × 6 × 6 grid: the sheet of level 1 (12 × 10 units), which fits.
  await openBlock(page, 3, 2, 2, [6, 6, 6]);
  const grid = await sheetNodes(page);
  expect(grid.length).toBe(11);
  expect(grid[0].length).toBe(13);
  await expect(page.locator('.drawing-scroll')).not.toHaveClass(/scrollable/);
});

test('a big piece in a large window fits without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1400 });
  await openBlock(page, 6, 6, 6);
  await expect(page.locator('.drawing-scroll')).not.toHaveClass(/scrollable/);
  expect(spacing(await sheetNodes(page))).toBeGreaterThanOrEqual(MIN_NODE_PX);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the sheet scrolls with comfortable nodes, and taps still draw', async ({ page }) => {
    const errors = trackErrors(page);
    await openSample(page, 1);
    const scroller = page.locator('.drawing-scroll');
    await scroller.scrollIntoViewIfNeeded();
    await expect(scroller).toHaveClass(/scrollable/);
    const grid = await sheetNodes(page);
    expect(Math.abs(spacing(grid) - MIN_NODE_PX)).toBeLessThan(0.5);
    // Tap, tap, and tap the same node again to end the chain.
    await page.touchscreen.tap(grid[2][1].x, grid[2][1].y);
    await page.touchscreen.tap(grid[2][3].x, grid[2][3].y);
    await page.touchscreen.tap(grid[2][3].x, grid[2][3].y);
    await expect(page.locator('.strokes line')).toHaveCount(2);
    expectNoErrors(errors);
  });
});

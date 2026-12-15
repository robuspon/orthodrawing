/** Shared helpers for the end-to-end tests. */
import { type Page, expect } from '@playwright/test';

/** Collects console errors and uncaught exceptions; check with expectNoErrors at the end. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

export function expectNoErrors(errors: string[]): void {
  expect(errors, `console errors:\n${errors.join('\n')}`).toEqual([]);
}

/** Opens a built-in sample exercise from the home screen, by its level. */
export async function openSample(page: Page, level: number): Promise<void> {
  await page.goto('/');
  await page.locator('button.sample', { hasText: `Nivel ${level}` }).first().click();
}

export interface Point { x: number; y: number }

/**
 * Screen centres of the dots of the drawing sheet, as a grid: grid[row][col],
 * row 0 at the top. Only for the square sheet.
 */
export async function sheetNodes(page: Page): Promise<Point[][]> {
  const pts = await page.locator('.drawing-sheet .dots circle').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }),
  );
  const ys = [...new Set(pts.map((p) => Math.round(p.y)))].sort((a, b) => a - b);
  return ys.map((y) => pts.filter((p) => Math.round(p.y) === y).sort((a, b) => a.x - b.x));
}

/** Screen centre of the dot at the given index (works on any lattice). */
export async function dotCentre(page: Page, index: number): Promise<Point> {
  const box = await page.locator('.drawing-sheet .dots circle').nth(index).boundingBox();
  if (!box) throw new Error(`dot ${index} not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Chained drawing through the given points, then a click on the last one again to end the chain. */
export async function drawChain(page: Page, points: Point[]): Promise<void> {
  for (const p of points) await page.mouse.click(p.x, p.y);
  const last = points[points.length - 1];
  await page.mouse.click(last.x, last.y);
}

export async function expectSamePlace(page: Page, before: Point, index: number, when: string): Promise<void> {
  const now = await dotCentre(page, index);
  expect(Math.abs(now.x - before.x), `x of the dot ${when}`).toBeLessThan(0.5);
  expect(Math.abs(now.y - before.y), `y of the dot ${when}`).toBeLessThan(0.5);
}

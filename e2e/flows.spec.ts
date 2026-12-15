/**
 * Whole flows a teacher or a student goes through: sharing an exercise by
 * link and by file, downloading the PDF of each kind of exercise, and the
 * isometric levels. No console errors anywhere. PDFs are saved in
 * test-results for inspection (see e2e/README.md).
 */
import { type Download, type Page, expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { drawChain, expectNoErrors, openSample, sheetNodes, trackErrors } from './helpers';

/** Running against the built file (playwright.dist.config.ts): no source modules to import. */
const isDist = () => !!test.info().config.metadata?.dist;

/** Builds a small L-shaped piece by clicking floor cells of the 3D editor (create screen). */
async function buildPiece(page: Page): Promise<void> {
  const canvas = page.locator('.pane-3d canvas').first();
  const b = (await canvas.boundingBox())!;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height * 0.68;
  // Floor cells around the centre of the grid: one step along each isometric axis is about (±48, 25) px.
  for (const [dx, dy] of [[0, 0], [48, 25], [-48, 25], [0, -50]]) {
    await page.mouse.move(cx + dx, cy + dy);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
  }
}

/** Title, badges and instructions of an exercise (not the back link, which depends on where it was opened from). */
const headerTexts = (page: Page) => page.locator('.topbar h1, .topbar .badge-inline, .topbar .topbar-note').allInnerTexts();

/** The part of an exercise screen that shows the exercise itself (not the back link). */
const exerciseArea = (page: Page) => page.locator('.screen .split');

/** Screenshot of the exercise once it has settled (the 3D view may still be framing the piece). */
async function settledShot(page: Page): Promise<Buffer> {
  let last = await exerciseArea(page).screenshot({ animations: 'disabled' });
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const next = await exerciseArea(page).screenshot({ animations: 'disabled' });
    if (next.equals(last)) return next;
    last = next;
  }
  return last;
}

/** Same pixels; if not, both images are saved next to the test results. */
async function expectSameImage(actual: Buffer, expected: Buffer, prefix: string): Promise<void> {
  if (!actual.equals(expected)) {
    await writeFile(`${prefix}-actual.png`, actual);
    await writeFile(`${prefix}-expected.png`, expected);
  }
  expect(actual.equals(expected), `screens differ: see ${prefix}-*.png`).toBe(true);
}

async function saved(download: Promise<Download>, dir: string): Promise<{ name: string; path: string }> {
  const d = await download;
  const path = `${dir}/${d.suggestedFilename()}`;
  await d.saveAs(path);
  return { name: d.suggestedFilename(), path };
}

async function pdfDownload(page: Page, dir: string, name = 'Lucía Núñez', group = '2º Bach B'): Promise<{ name: string; path: string }> {
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  await page.getByLabel('Nombre').fill(name);
  await page.getByLabel('Grupo').fill(group);
  const download = page.waitForEvent('download');
  await page.locator('dialog button[type=submit]').click();
  return saved(download, dir);
}

test.describe('sharing', () => {
  // Wide window: the header fits on one line whether or not it has a back link, so screens can be compared.
  test.use({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1900, height: 790 } });

  for (const mode of ['toViews', 'toPiece'] as const) {
    test(`${mode}: the link and the file open the same exercise the teacher tried`, async ({ page, context }, info) => {
      const errors = trackErrors(page);
      await page.goto('/');
      await page.getByRole('button', { name: /Crear ejercicio/ }).click();
      await page.getByLabel('Título del ejercicio').fill(`Prueba ${mode}`);
      await buildPiece(page);
      // Options away from the defaults, to see that they travel too.
      await page.getByText('Perfil derecho', { exact: true }).click();
      if (mode === 'toViews') {
        await page.getByText('Libre', { exact: true }).click();
        await page.getByRole('checkbox', { name: /Corregir también las aristas ocultas/ }).first().check();
      } else {
        await page.getByText('De vistas a 3D', { exact: true }).click();
      }

      // Link: copied to the clipboard and shown.
      await page.getByRole('button', { name: /Copiar enlace/ }).click();
      await expect(page.getByText('copiado', { exact: false })).toBeVisible();
      const link = await page.locator('.link-output').inputValue();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
      expect(link).toContain('#e=');

      // File.
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: /Descargar ejercicio/ }).click();
      const file = await saved(download, info.outputDir);
      expect(file.name).toBe(`ejercicio_prueba_${mode.toLowerCase()}.json`);
      const json = JSON.parse(await readFile(file.path, 'utf8'));
      expect(json.app).toBe('vistas3d');
      // The file carries the same code as the link.
      expect(json.code).toBe(link.split('#e=')[1]);
      if (!isDist()) await checkDecoded(page, json.code, mode);
      async function checkDecoded(page: Page, code: string, mode: string): Promise<void> {
      const decoded = await page.evaluate(async (code) => {
        const codec = await import(/* @vite-ignore */ `${'/src/core/'}share/codec.ts`);
        const e = await codec.decodeExercise(code);
        return { ...e, cubes: Array.from(e.piece.cells as Uint8Array).filter((c) => c > 0).length, piece: undefined };
      }, code);
      expect(decoded).toMatchObject(
        mode === 'toViews'
          ? { title: 'Prueba toViews', mode, profileSide: 'right', rotation: 'free', gradeHidden: true }
          : { title: 'Prueba toPiece', mode, profileSide: 'right' },
      );
      expect(decoded.cubes).toBeGreaterThanOrEqual(3);
      }

      // What the teacher sees when trying it.
      await page.getByRole('button', { name: /Probar como alumno/ }).click();
      await expect(page.locator('.topbar h1')).toHaveText(`Prueba ${mode}`);
      const tried = await settledShot(page);
      const badges = await headerTexts(page);

      // The link, in a new tab.
      const tab = await context.newPage();
      const tabErrors = trackErrors(tab);
      await tab.goto(link);
      await expect(tab.locator('.topbar h1')).toHaveText(`Prueba ${mode}`);
      expect(await headerTexts(tab)).toEqual(badges);
      await expectSameImage(await settledShot(tab), tried, `${info.outputDir}/link`);

      // The file, through "Abrir ejercicio".
      await tab.goto('/');
      await tab.getByRole('button', { name: /Abrir/ }).first().click();
      await tab.locator('input[type=file]').setInputFiles(file.path);
      await expect(tab.locator('.topbar h1')).toHaveText(`Prueba ${mode}`);
      await expectSameImage(await settledShot(tab), tried, `${info.outputDir}/file`);

      expectNoErrors(errors);
      expectNoErrors(tabErrors);
    });
  }
});

test.describe('PDF', () => {
  test('3D to views (level 1)', async ({ page }, info) => {
    const errors = trackErrors(page);
    await openSample(page, 1);
    const g = await sheetNodes(page);
    await drawChain(page, [g[1][1], g[1][3], g[3][3], g[3][1], g[1][1]]);
    await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeDisabled();
    await page.getByRole('button', { name: 'Corregir' }).click();
    await page.getByRole('button', { name: 'Corregir' }).click();
    const pdf = await pdfDownload(page, info.outputDir);
    expect(pdf.name).toBe('vistas_escalon_lucia_nunez.pdf');
    expectNoErrors(errors);
  });

  test('views to 3D (level 2)', async ({ page }, info) => {
    const errors = trackErrors(page);
    await openSample(page, 2);
    await buildPiece(page);
    await page.getByRole('button', { name: 'Corregir' }).click();
    const pdf = await pdfDownload(page, info.outputDir);
    expect(pdf.name).toBe('vistas_pieza_en_l_con_columna_lucia_nunez.pdf');
    expectNoErrors(errors);
  });
});

/**
 * Isometric levels: draws the expected perspective (computed by the app's
 * own modules, so dev server only), node by node, and checks it is accepted;
 * then downloads the PDF.
 */
for (const level of [6, 7]) {
  test(`isometric level ${level}: the right perspective is accepted, and its PDF`, async ({ page }, info) => {
    test.skip(isDist(), 'needs the source modules (dev server)');
    const errors = trackErrors(page);
    await openSample(page, level);
    const lines = await page.evaluate(async (lv) => {
      const src = '/src/core/';
      const { SAMPLES } = await import(/* @vite-ignore */ `${src}samples.ts`);
      const { cropToContent } = await import(/* @vite-ignore */ `${src}piece.ts`);
      const { isoSheetSizeFor, ISO_SHEET_MARGIN } = await import(/* @vite-ignore */ `${src}drawing.ts`);
      const { expectedIso } = await import(/* @vite-ignore */ `${src}grading/gradeIso.ts`);
      const iso = await import(/* @vite-ignore */ `${src}iso/isoLattice.ts`);
      const { getLattice } = await import(/* @vite-ignore */ `${src}lattice.ts`);
      const { gradesHidden } = await import(/* @vite-ignore */ `${src}share/exercise.ts`);
      const ex = SAMPLES.find((s: { level: number }) => s.level === lv).exercise;
      const piece = cropToContent(ex.piece);
      const { height } = isoSheetSizeFor(piece);
      const exp = expectedIso(piece, ex.isoSide ?? 'left');
      const vis: Set<string> = exp.view.visible;
      const hid: Set<string> = exp.view.hidden;
      const withHidden = gradesHidden(ex);
      const all = [...vis, ...(withHidden ? hid : [])];
      const off = iso.sheetOffset(all, ISO_SHEET_MARGIN);
      const lattice = getLattice('iso');
      const svgEl = document.querySelector('.drawing-sheet') as SVGSVGElement;
      const ctm = svgEl.getScreenCTM()!;
      const toClient = (n: [number, number]) => {
        const [x, y] = lattice.toScreen(n);
        const p = new DOMPoint((x + 0.6) * 40, (height + 0.6 - y) * 40).matrixTransform(ctm);
        return { x: p.x, y: p.y };
      };
      const put = (set: Iterable<string>, dashed: boolean) =>
        iso.isoLines(iso.translateIso(new Set(set), off[0], off[1])).map((l: { from: [number, number]; to: [number, number] }) => {
          const a = iso.fromFine(l.from);
          const b = iso.fromFine(l.to);
          // A line with one end off the grid nodes (where it meets another line) starts at its node end.
          const [p, q] = a.every(Number.isInteger) ? [a, b] : [b, a];
          return { from: toClient(p), to: toClient(q), dashed, onNodes: [...a, ...b].every(Number.isInteger) };
        });
      const lines = [...put(vis, false), ...(withHidden ? put([...hid].filter((k) => !vis.has(k)), true) : [])];
      // Lines that end where they cross another one can only be drawn once that one is there.
      return [...lines.filter((l) => l.onNodes), ...lines.filter((l) => !l.onNodes)];
    }, level);
    expect(lines.length).toBeGreaterThan(5);
    let dashed = false;
    for (const l of lines) {
      if (l.dashed !== dashed) {
        await page.keyboard.press('d');
        dashed = l.dashed;
      }
      await drawChain(page, [l.from, l.to]);
    }
    await page.getByRole('button', { name: 'Corregir' }).click();
    await expect(page.locator('.results-ok')).toBeVisible();
    const pdf = await pdfDownload(page, info.outputDir);
    expect(pdf.name).toMatch(/^vistas_.*_lucia_nunez\.pdf$/);
    expectNoErrors(errors);
  });
}

/** Runs on the built file too: open, draw a line, check, PDF; no errors. */
for (const level of [6, 7]) {
  test(`isometric level ${level}: a partial drawing is graded and exported`, async ({ page }, info) => {
    const errors = trackErrors(page);
    await openSample(page, level);
    await expect(page.locator('.target-sheet svg')).toBeVisible();
    const dot = async (i: number) => (await page.locator('.drawing-sheet .dots circle').nth(i).boundingBox())!;
    const a = await dot(40);
    const b = await dot(41);
    await drawChain(page, [{ x: a.x + a.width / 2, y: a.y + a.height / 2 }, { x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
    await page.getByRole('button', { name: 'Corregir' }).click();
    await expect(page.locator('.results .messages li').first()).toBeVisible();
    const pdf = await pdfDownload(page, info.outputDir);
    expect(pdf.name).toMatch(/^vistas_.*_lucia_nunez\.pdf$/);
    expectNoErrors(errors);
  });
}

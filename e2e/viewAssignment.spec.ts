/** The case reported: a 2 × 2 square where the front view goes, in level 1. */
import { expect, test } from '@playwright/test';
import { drawChain, expectNoErrors, openSample, sheetNodes, trackErrors } from './helpers';

test('a square drawn where the front view goes is not taken for the plan', async ({ page }) => {
  const errors = trackErrors(page);
  await openSample(page, 1);
  const g = await sheetNodes(page);
  await drawChain(page, [g[1][1], g[1][3], g[3][3], g[3][1], g[1][1]]);
  await page.getByRole('button', { name: 'Corregir' }).click();
  const messages = page.locator('.results .messages');
  await expect(messages).toContainText('El dibujo de arriba a la izquierda se parece más al perfil izquierdo que al alzado.');
  await expect(messages).not.toContainText('No encuentro el alzado');
  await expect(messages).not.toContainText('Planta:');
  expectNoErrors(errors);
});

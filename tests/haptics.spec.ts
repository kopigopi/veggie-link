import { expect, test } from '@playwright/test';
import { expectNewBoard } from './board-helpers';

test('Android requests one system haptic per successful pair, including the final pair', async ({ page }) => {
  const calls: { command: string; args: unknown }[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.exposeFunction('recordHaptic', (command: string, args: unknown) => { calls.push({ command, args }); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Android Tauri WebView' });
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        invoke: (command: string, args: unknown) => (window as unknown as {
          recordHaptic: (command: string, args: unknown) => Promise<void>;
        }).recordHaptic(command, args),
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Casual' }).click();
  const initialCount = await expectNewBoard(page);
  await page.getByRole('button', { name: 'Mute sound' }).click(); // Haptics are independent of sound.
  const first = page.locator('.tile').first();
  const kind = await first.getAttribute('data-fruit');
  await first.click();
  await first.click(); // Deselecting and mismatched tiles must not vibrate.
  await first.click();
  await page.locator(`.tile:not([data-fruit="${kind}"])`).first().click();
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
  expect(calls).toEqual([]);
  // Use real hint and tile clicks to complete a game; a finishing match must also vibrate.
  for (let count = initialCount; count > 0; count -= 2) {
    await page.getByRole('button', { name: 'Hint', exact: true }).click();
    const pair = await page.locator('.hinted').evaluateAll(elements => elements.map(element => ({
      row: element.getAttribute('data-row'), col: element.getAttribute('data-col'),
    })));
    for (const p of pair) await page.locator(`.tile[data-row="${p.row}"][data-col="${p.col}"]`).click();
    await expect(page.locator('.tile')).toHaveCount(count - 2);
    await expect.poll(() => calls.length).toBe((initialCount + 2 - count) / 2);
  }
  await expect(page.getByRole('dialog')).toContainText('Board clear!');
  expect(calls).toEqual(Array.from({ length: initialCount / 2 }, () => ({
    command: 'match_haptic', args: {},
  })));
  expect(errors).toEqual([]);
});

test('unavailable Android vibration cannot break matching or cause runtime errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Android Tauri WebView' });
    Object.assign(window, { isTauri: true, __TAURI_INTERNALS__: {
      invoke: () => Promise.reject(new Error('No vibration hardware')),
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Casual' }).click();
  const initialCount = await expectNewBoard(page);
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  const pair = await page.locator('.hinted').evaluateAll(elements => elements.map(element => ({
    row: element.getAttribute('data-row'), col: element.getAttribute('data-col'),
  })));
  for (const p of pair) await page.locator(`.tile[data-row="${p.row}"][data-col="${p.col}"]`).click();
  await expect(page.locator('.tile')).toHaveCount(initialCount - 2);
  await expect(page.getByTestId('score')).toHaveText('100');
  expect(errors).toEqual([]);
});

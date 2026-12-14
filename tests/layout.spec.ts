import { expect, test, type Page } from '@playwright/test';
import { startGame } from '../src/game/engine';
import { expectNewBoard, expectedBoardSize } from './board-helpers';
import { emptySave, STORAGE_KEY } from '../src/game/storage';

// These are usable content sizes after system bars, not physical pixel resolutions.
const viewports = [
  { width: 320, height: 480 },
  { width: 360, height: 560 },
  { width: 360, height: 720 },
  { width: 393, height: 780 },
  { width: 412, height: 840 },
  { width: 480, height: 960 },
  { width: 600, height: 880 },
  { width: 800, height: 1120 },
  { width: 640, height: 360 },
  { width: 560, height: 320 },
  { width: 844, height: 390 },
  { width: 960, height: 480 },
  { width: 1120, height: 800 },
  { width: 800, height: 800 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1080 },
];

async function fitsWithoutScroll(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode()));
  });
  const result = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell')!;
    const rect = shell.getBoundingClientRect();
    const style = getComputedStyle(shell);
    const top = rect.top + parseFloat(style.paddingTop);
    const bottom = rect.bottom - parseFloat(style.paddingBottom);
    const dialog = document.querySelector('dialog[open]');
    const surface = dialog ?? document.querySelector('.home-screen, .game-screen')!;
    const selector = 'button, h1, h2, p, .hero, .board, .hud, .best, .timer, .rules';
    const clipped = [...surface.querySelectorAll(selector)].flatMap(element => {
      const r = element.getBoundingClientRect();
      return r.top < top - 1 || r.bottom > bottom + 1 || r.left < -1 || r.right > innerWidth + 1
        ? [{ name: element.getAttribute('aria-label') ?? element.className, rect: r.toJSON() }] : [];
    });
    const scrollRanges = [...document.querySelectorAll('html, body, #root, .app-shell, .home-screen, .game-screen, .board-space, dialog[open]')]
      .filter(element => element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1)
      .map(element => element.className || element.tagName);
    // Overflow:hidden alone is insufficient: it can conceal clipped controls and still
    // leave programmatic scrolling. Assert geometry and scroll ranges as well.
    window.scrollTo(0, 300);
    surface.scrollTo(0, 300);
    return { clipped, scrollRanges, windowY: scrollY, surfaceY: surface.scrollTop };
  });
  expect(result).toEqual({ clipped: [], scrollRanges: [], windowY: 0, surfaceY: 0 });
  // On taller screens, fitting alone does not prove a balanced home: avoid a
  // large blank cap or an action/footer area occupying nearly half the page.
  const home = await page.evaluate(() => {
    const surface = document.querySelector('.home-screen');
    if (!surface) return null;
    const r = surface.getBoundingClientRect();
    const brand = surface.querySelector('.home-brand')!.getBoundingClientRect();
    const modes = surface.querySelector('.mode-buttons')!.getBoundingClientRect();
    const footer = surface.querySelector('.home-footer')!.getBoundingClientRect();
    return { height: r.height, wide: getComputedStyle(surface).display === 'grid', top: brand.top - r.top, bottom: r.bottom - footer.bottom,
      actions: modes.height, gap: footer.top - modes.bottom };
  });
  if (home && !home.wide && home.height >= 700) {
    expect(home.top / home.height).toBeLessThanOrEqual(.06);
    expect(home.bottom / home.height).toBeGreaterThanOrEqual(.025);
    expect(home.actions / home.height).toBeLessThanOrEqual(.32);
    expect(home.gap).toBeGreaterThanOrEqual(16);
  }
  await page.mouse.wheel(0, 500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
}

for (const viewport of viewports) {
  test(`all controls and full boards fit ${viewport.width}x${viewport.height} without scrolling`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Rules', exact: true }).click();
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Got it' }).click();
    await page.getByRole('button', { name: 'Casual' }).click();
    await expectNewBoard(page);
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Hint', exact: true }).click();
    await expect(page.locator('.hinted')).toHaveCount(2);
    await page.getByRole('button', { name: 'Pause game' }).click();
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Home', exact: true }).last().click();
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await fitsWithoutScroll(page); // Continue adds a third button: the original overflow trigger.
    await page.getByRole('button', { name: 'Timed' }).click();
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Start new game', exact: true }).click();
    await expectNewBoard(page);
    await fitsWithoutScroll(page);

    // Higher levels change the layout difficulty while preserving screen density.
    const size = await expectedBoardSize(page);
    await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
      key: STORAGE_KEY, save: { ...emptySave(), saved: startGame('timed', 42, 200, 0, size) },
    });
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expectNewBoard(page);
    await fitsWithoutScroll(page);
    // Resize the active WebView and leave room for cutouts / navigation bars.
    await page.setViewportSize({ width: viewport.width, height: viewport.height - 48 });
    await page.addStyleTag({ content: '.app-shell { padding-top:24px; padding-bottom:24px; }' });
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Home' }).click();
    await fitsWithoutScroll(page);
    await page.getByRole('button', { name: 'Rules', exact: true }).click();
    await fitsWithoutScroll(page);
    expect(errors).toEqual([]);
  });
}

import { expect, test, type Page } from '@playwright/test';
import { generateGame, startGame } from '../src/game/engine';
import { expectNewBoard } from './board-helpers';
import { emptySave, STORAGE_KEY } from '../src/game/storage';

async function boardGeometry(page: Page) {
  return page.locator('.board').evaluate(board => {
    const space = board.parentElement!.getBoundingClientRect();
    const rect = board.getBoundingClientRect();
    const tiles = [...board.querySelectorAll('.tile')].map(tile => tile.getBoundingClientRect());
    return { width: rect.width, height: rect.height, spaceWidth: space.width, spaceHeight: space.height,
      tileSize: Math.min(...tiles.flatMap(tile => [tile.width, tile.height])) };
  });
}

test('wide layouts rearrange content and grow the playable tiles', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 780 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Casual' }).click();
  const phone = await boardGeometry(page);
  await page.getByRole('button', { name: 'Home' }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(() => page.locator('.home-screen').evaluate(home => getComputedStyle(home).display)).toBe('grid');
  const home = await page.evaluate(() => ({
    hero: document.querySelector('.hero')!.getBoundingClientRect().toJSON(),
    modes: document.querySelector('.mode-buttons')!.getBoundingClientRect().toJSON(),
  }));
  expect(home.hero.right).toBeLessThan(home.modes.left);
  expect(home.modes.width).toBeGreaterThan(420);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.locator('.board')).toHaveAttribute('data-transposed', 'true');
  const desktop = await boardGeometry(page);
  expect(desktop.tileSize).toBeGreaterThan(phone.tileSize * 1.4);
  const layout = await page.evaluate(() => ({
    board: document.querySelector('.board')!.getBoundingClientRect().toJSON(),
    controls: document.querySelector('.game-controls')!.getBoundingClientRect().toJSON(),
    header: document.querySelector('.game-header')!.getBoundingClientRect().toJSON(),
    hud: document.querySelector('.hud')!.getBoundingClientRect().toJSON(),
    tools: document.querySelector('.tools')!.getBoundingClientRect().toJSON(),
  }));
  expect(layout.hud.bottom).toBeLessThan(layout.board.top);
  expect(layout.header.bottom).toBeLessThan(layout.board.top);
  expect(layout.tools.top).toBeGreaterThan(layout.board.bottom);
  expect(layout.header.left).toBeGreaterThanOrEqual(layout.controls.left);
  expect(layout.header.right).toBeLessThanOrEqual(layout.controls.right);
  expect(layout.controls.height).toBeLessThanOrEqual(44);
  await page.setViewportSize({ width: 2560, height: 1080 });
  await expect.poll(() => page.evaluate(() => {
    const board = document.querySelector('.board')!.getBoundingClientRect();
    const space = document.querySelector('.board-space')!.getBoundingClientRect();
    return board.height / space.height;
  })).toBeGreaterThanOrEqual(.98);
});

for (const level of [1, 10, 200]) {
  test(`level ${level} preserves selection, paths and progress across orientation changes`, async ({ page }) => {
    const game = startGame('timed', 42, level);
    await page.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    }, {
      key: STORAGE_KEY, save: { ...emptySave(), saved: game },
    });
    await page.setViewportSize({ width: 393, height: 780 });
    await page.goto('/');
    await page.clock.install();
    await page.clock.pauseAt(new Date());
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const { solution } = generateGame(game.mode, game.seed, game.level, { rows: game.board.length, cols: game.board[0].length });
    const tile = (p: { row: number; col: number }) => page.locator(`.tile[data-row="${p.row}"][data-col="${p.col}"]`);
    await tile(solution[0].a).click();
    const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved, STORAGE_KEY);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('.board')).toHaveAttribute('data-transposed', String(game.board.length > 6));
    await expect(tile(solution[0].a)).toHaveAttribute('aria-pressed', 'true');
    const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved, STORAGE_KEY);
    expect(after).toEqual(before);
    const geometry = await boardGeometry(page);
    expect(geometry.tileSize).toBeGreaterThan(38);
    expect(geometry.height / geometry.spaceHeight).toBeGreaterThan(.98);
    const centers = await Promise.all([solution[0].a, solution[0].b].map(p => tile(p).evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    })));
    await tile(solution[0].b).click();
    const endpoints = await page.locator('.link-path polyline').first().evaluate(element => {
      const line = element as SVGPolylineElement;
      const matrix = line.getScreenCTM()!;
      return [0, line.points.numberOfItems - 1].map(index => {
        const point = line.points.getItem(index).matrixTransform(matrix);
        return { x: point.x, y: point.y };
      });
    });
    endpoints.forEach((point, index) => {
      expect(Math.abs(point.x - centers[index].x)).toBeLessThan(3);
      expect(Math.abs(point.y - centers[index].y)).toBeLessThan(3);
    });
    await expect(page.getByTestId('score')).toHaveText('100');
    for (const [index, pair] of solution.slice(1).entries()) {
      if (index === 1) await page.setViewportSize({ width: 360, height: 720 });
      if (index === 3) await page.setViewportSize({ width: 1120, height: 800 });
      await tile(pair.a).click();
      await tile(pair.b).click();
      await expect(tile(pair.a)).toHaveCount(0);
    }
    await expect(page.getByRole('dialog')).toContainText('Level clear!');
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved.status, STORAGE_KEY)).toBe('won');
    await page.getByRole('button', { name: 'Home', exact: true }).last().click();
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Level clear!');
  });
}

test('portrait density stays at 36 pairs at late levels and HUD stays compact', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 780 });
  const sizes = [];
  for (const level of [1, 20, 200, 1000]) {
    await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
      key: STORAGE_KEY, save: { ...emptySave(), saved: startGame('timed', 17, level) },
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.locator('.tile')).toHaveCount(72);
    const geometry = await boardGeometry(page);
    sizes.push(geometry.tileSize);
    expect(geometry.tileSize).toBeGreaterThan(48);
    expect(geometry.tileSize).toBeLessThan(56);
    expect(geometry.width / geometry.spaceWidth).toBeGreaterThan(.85);
    expect(geometry.height / 780).toBeGreaterThan(.8);
    expect(await page.locator('.game-controls').evaluate(element => element.getBoundingClientRect().height)).toBeLessThanOrEqual(68);
    expect(await page.locator('.board').evaluate(element => parseFloat(getComputedStyle(element).borderWidth) || 0)).toBeLessThanOrEqual(1);
    const images = await page.locator('.tile img').evaluateAll(elements => elements.map(element => {
      const image = element as HTMLImageElement;
      const tile = image.parentElement!.getBoundingClientRect();
      const rect = image.getBoundingClientRect();
      return Math.min(rect.width / tile.width, rect.height / tile.height);
    }));
    expect(Math.min(...images)).toBeGreaterThan(.95);
  }
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(1);
});

test('new landscape games adapt to space while rotation, reload and retry preserve the board', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const counts: number[] = [];
  for (const viewport of [{ width: 560, height: 320 }, { width: 844, height: 390 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: 'Casual' }).click();
    const confirmation = page.getByRole('button', { name: 'Start new game', exact: true });
    if (await confirmation.isVisible()) await confirmation.click();
    counts.push(await expectNewBoard(page));
    const initial = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved, STORAGE_KEY);
    await page.setViewportSize({ width: 393, height: 780 });
    await expect(page.locator('.tile')).toHaveCount(counts.at(-1)!);
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved.board, STORAGE_KEY)).toEqual(initial.board);
    await page.reload();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved.board, STORAGE_KEY)).toEqual(initial.board);
    await page.getByRole('button', { name: 'Home' }).click();
  }
  expect(counts[1]).toBeGreaterThan(counts[0]);
  expect(counts[2]).toBeGreaterThan(counts[1]);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Timed' }).click();
  await page.getByRole('button', { name: 'Start new game', exact: true }).click();
  const timedCount = await expectNewBoard(page);
  const timed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved, STORAGE_KEY);
  expect(timed.totalMs / (timedCount / 2)).toBeCloseTo(180000 / 36, 0);
  await page.clock.install();
  await page.clock.fastForward(timed.totalMs + 1000);
  await expect(page.getByRole('dialog')).toContainText('Time is up!');
  await page.setViewportSize({ width: 393, height: 780 });
  await page.getByRole('button', { name: 'Retry level' }).click();
  await expect(page.locator('.tile')).toHaveCount(timedCount);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).saved.totalMs, STORAGE_KEY)).toBe(timed.totalMs);
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'artifacts/adaptive-retry.png' });
});

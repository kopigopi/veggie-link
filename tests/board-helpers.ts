import { expect, type Page } from '@playwright/test';
import { boardSize, type BoardSize } from '../src/game/engine';

export async function expectedBoardSize(page: Page): Promise<BoardSize> {
  const geometry = await page.locator('.board-space').evaluate(space => {
    const shell = space.closest('.app-shell')!;
    return { width: space.clientWidth, height: space.clientHeight, portrait: shell.clientWidth < shell.clientHeight };
  });
  return boardSize(geometry.width, geometry.height, geometry.portrait);
}

export async function expectNewBoard(page: Page) {
  const size = await expectedBoardSize(page);
  const count = size.rows * size.cols;
  await expect(page.locator('.tile')).toHaveCount(count);
  await expect(page.getByTestId('remaining')).toHaveText(`${count / 2}`);
  return count;
}

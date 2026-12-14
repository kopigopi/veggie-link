import { test, expect, type Page } from '@playwright/test';
import { generateGame, type Game } from '../src/game/engine';
import { expectNewBoard } from './board-helpers';

test.beforeEach(async ({page})=>{
  await page.goto('/');
  await expect(page).toHaveTitle('Veggie Link');
});

async function clearBoard(page:Page) {
  const game=await page.evaluate(()=>JSON.parse(localStorage.getItem('veggie-link.v1')!).saved) as Game;
  const {solution}=generateGame(game.mode,game.seed,game.level,{rows:game.board.length,cols:game.board[0].length});
  for(const {a,b} of solution) {
    const first=page.locator(`.tile[data-row="${a.row}"][data-col="${a.col}"]`);
    await first.click();
    await page.locator(`.tile[data-row="${b.row}"][data-col="${b.col}"]`).click();
    await expect(first).toHaveCount(0);
  }
}

test('home, rules, artwork and portrait layout have no runtime or asset errors',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.reload();
  await expect(page.getByRole('heading',{name:'Veggie Link'})).toBeVisible();
  await expect(page.locator('.home-brand p, .mode-button small')).toHaveCount(0);
  await page.getByRole('button',{name:'Rules',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Paths can turn twice');
  await page.getByRole('button',{name:'Got it'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect.poll(()=>page.locator('img').evaluateAll(imgs=>imgs.every(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0))).toBe(true);
  expect(errors).toEqual([]);
});

test('hint identifies a legal pair, shuffle preserves tiles, save survives reload',async({page})=>{
  await page.getByRole('button',{name:'Casual'}).click();
  const initialCount=await expectNewBoard(page);
  await expect(page.locator('.board-rule')).toHaveCount(0);
  await page.getByRole('button',{name:'Hint',exact:true}).click();
  await expect(page.locator('.hinted')).toHaveCount(2);
  await expect(page.getByRole('status')).toBeEmpty();
  const pair=await page.locator('.hinted').evaluateAll(xs=>xs.map(x=>({row:x.getAttribute('data-row'),col:x.getAttribute('data-col')})));
  for(const p of pair) await page.locator(`.tile[data-row="${p.row}"][data-col="${p.col}"]`).click();
  await expect(page.locator('.tile')).toHaveCount(initialCount-2);
  await page.getByRole('button',{name:'Shuffle',exact:true}).click();
  await expect(page.getByRole('status')).toBeEmpty();
  const count=await page.locator('.tile').count();
  const fruits=await page.locator('.tile').evaluateAll(xs=>xs.map(x=>x.getAttribute('data-fruit')).sort());
  await page.getByRole('button',{name:'Shuffle',exact:true}).click();
  expect(await page.locator('.tile').evaluateAll(xs=>xs.map(x=>x.getAttribute('data-fruit')).sort())).toEqual(fruits);
  await page.getByRole('button',{name:'Mute sound'}).click();
  await page.reload();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.locator('.tile')).toHaveCount(count);
  await expect(page.getByRole('button',{name:'Unmute sound'})).toBeVisible();
});

test('classic casual game can be completely solved using real tile clicks',async({page})=>{
  await page.getByRole('button',{name:'Casual'}).click();
  const initialCount=await expectNewBoard(page);
  await clearBoard(page);
  await expect(page.getByRole('dialog')).toContainText('Board clear!');
  await expect(page.getByTestId('score')).toHaveText((initialCount/2*100).toLocaleString('en-US'));
  await page.getByRole('button',{name:'Play again'}).click();
  await expectNewBoard(page);
  await expect(page.getByTestId('score')).toHaveText('0');
});

test('timed campaign wins, advances with score, pauses, expires and retries correctly',async({page})=>{
  await page.clock.install();
  await page.getByRole('button',{name:'Timed'}).click();
  const initialCount=await expectNewBoard(page);
  await clearBoard(page);
  await expect(page.getByRole('dialog')).toContainText('Level clear!');
  const firstScore=await page.getByTestId('score').textContent();
  await page.getByRole('button',{name:'Next level'}).click();
  await expect(page.getByRole('heading',{name:'Level 2'})).toBeVisible();
  await expect(page.getByTestId('score')).toHaveText(firstScore!);
  const before=await page.getByTestId('time').textContent();
  await page.evaluate(()=>window.dispatchEvent(new Event('app-pause')));
  await expect(page.getByRole('dialog')).toContainText('Paused');
  await page.clock.fastForward(300000);
  await expect(page.getByTestId('time')).toHaveText(before!);
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.clock.fastForward(300000);
  await expect(page.getByRole('dialog')).toContainText('Time is up!');
  await page.getByRole('button',{name:'Retry level'}).click();
  await expect(page.getByTestId('score')).toHaveText(firstScore!);
  await expect(page.locator('.tile')).toHaveCount(initialCount);
});

test('new-game confirmation preserves existing progress when canceled',async({page})=>{
  await page.getByRole('button',{name:'Casual'}).click();
  await page.getByRole('button',{name:'Home'}).click();
  await page.getByRole('button',{name:'Timed'}).click();
  await expect(page.getByRole('dialog')).toContainText('This replaces your current game');
  await page.getByRole('button',{name:'Keep game'}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expectNewBoard(page);
  await expect(page.getByRole('heading',{name:'Casual'})).toBeVisible();
});

import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { boardSize, generateGame } from '../src/game/engine.ts';
const browser=await chromium.connectOverCDP(process.env.WINDOWS_CDP_URL || 'http://127.0.0.1:9222');
const context=browser.contexts()[0];
const page=context.pages().find(p=>!p.url().startsWith('devtools:')) || await context.waitForEvent('page');
const errors=[];
const directory=process.env.SCREENSHOT_DIR || 'artifacts/screenshots';
page.on('pageerror',e=>errors.push(e.message));
await page.waitForLoadState();
await expect(page).toHaveTitle('Veggie Link');
await expect(page.getByRole('heading',{name:'Veggie Link'})).toBeVisible();
await expect(page.locator('.home-brand p, .mode-button small')).toHaveCount(0);
await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
async function assertNoScrolling() {
  const geometry=await page.evaluate(()=>({
    overflow:[...document.querySelectorAll('html,body,#root,.app-shell,.home-screen,.game-screen,.board-space')]
      .filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName),
    clipped:[...document.querySelectorAll('button,.hero,.board,.hud,.home-footer')]
      .filter(e=>{const r=e.getBoundingClientRect();return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1;})
      .map(e=>e.className),
  }));
  expect(geometry).toEqual({overflow:[],clipped:[]});
  await page.mouse.wheel(0,500);
  expect(await page.evaluate(()=>scrollY)).toBe(0);
}
await assertNoScrolling();
await fs.mkdir(directory,{recursive:true});
await page.screenshot({path:`${directory}/windows-home.png`});
await page.getByRole('button',{name:'Casual'}).click();
const newGame=page.getByRole('button',{name:'Start new game',exact:true});
if(await newGame.isVisible()) await newGame.click();
const initialCount=await page.locator('.tile').count();
const initialSize=await page.locator('.board-space').evaluate(space=>({width:space.clientWidth,height:space.clientHeight,portrait:innerWidth<innerHeight}));
const expectedSize=boardSize(initialSize.width,initialSize.height,initialSize.portrait);
expect(initialCount).toBe(expectedSize.rows*expectedSize.cols);
await expect(page.locator('.board-rule')).toHaveCount(0);
await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.tile img')].map(i=>i.decode()));});
const tileImages=await page.locator('.tile img').evaluateAll(xs=>xs.map(i=>({src:i.getAttribute('src'),width:i.naturalWidth,height:i.naturalHeight})));
expect(new Set(tileImages.map(i=>i.src)).size).toBe(12);
expect(tileImages.every(i=>i.width===192&&i.height===192)).toBe(true);
await page.screenshot({path:`${directory}/windows-full-board.png`});
await assertNoScrolling();
await page.getByRole('button',{name:'Hint',exact:true}).click();
await expect(page.getByRole('status')).toBeEmpty();
const pair=await page.locator('.hinted').evaluateAll(xs=>xs.map(x=>({row:x.getAttribute('data-row'),col:x.getAttribute('data-col')})));
for(const p of pair) await page.locator(`.tile[data-row="${p.row}"][data-col="${p.col}"]`).click();
await expect(page.locator('.tile')).toHaveCount(initialCount-2);
await expect(page.getByTestId('score')).toHaveText('100');
await page.getByRole('button',{name:'Shuffle',exact:true}).click();
await expect(page.getByRole('status')).toBeEmpty();
await expect(page.locator('.tile')).toHaveCount(initialCount-2);
expect(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight)).toBe(true);
expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
await page.waitForTimeout(3000);
await page.screenshot({path:`${directory}/windows-game.png`});
await page.getByRole('button',{name:'Pause game'}).click();
await expect(page.getByRole('dialog')).toContainText('Paused');
await expect(page.getByRole('dialog').locator('p')).toHaveCount(0);
await page.getByRole('button',{name:'Continue',exact:true}).click();
await page.getByRole('button',{name:'Home'}).click();
await assertNoScrolling();
await page.screenshot({path:`${directory}/windows-saved-home.png`});
await page.reload();
await page.getByRole('button',{name:'Continue',exact:true}).click();
await expect(page.locator('.tile')).toHaveCount(initialCount-2);
// Resize the actual native window so WebView2 receives real viewport changes.
const layouts=[];
const resizeScript=fileURLToPath(new URL('./resize-windows-qa.ps1',import.meta.url));
for(const [width,height] of [[1280,800],[900,550],[600,420],[500,840]]) {
  execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',resizeScript,'-Width',String(width),'-Height',String(height)]);
  await expect.poll(()=>page.evaluate(()=>Math.abs(outerWidth-innerWidth))).toBeLessThan(50);
  await page.waitForTimeout(300);
  await assertNoScrolling();
  await expect(page.locator('.tile')).toHaveCount(initialCount-2);
  const geometry=await page.evaluate(()=>{
    const board=document.querySelector('.board').getBoundingClientRect();
    const controls=document.querySelector('.game-controls').getBoundingClientRect();
    return {width:innerWidth,height:innerHeight,boardWidth:board.width,boardTop:board.top,
      controlsBottom:controls.bottom,controlsHeight:controls.height,transposed:document.querySelector('.board').dataset.transposed};
  });
  if(geometry.width>=504 && geometry.width-24>=geometry.height) {
    expect(geometry.controlsBottom).toBeLessThan(geometry.boardTop);
    expect(geometry.controlsHeight).toBeLessThanOrEqual(44);
  }
  layouts.push(geometry);
  await page.screenshot({path:`${directory}/windows-responsive-${width}x${height}.png`});
  await page.getByRole('button',{name:'Home'}).click();
  await assertNoScrolling();
  await page.screenshot({path:`${directory}/windows-responsive-home-${width}x${height}.png`});
  await page.getByRole('button',{name:'Continue',exact:true}).click();
}
await page.getByRole('button',{name:'Home'}).click();
await page.getByRole('button',{name:'Timed'}).click();
await page.getByRole('button',{name:'Start new game',exact:true}).click();
await expect(page.locator('.tile')).toHaveCount(72);
await expect(page.getByRole('heading',{name:'Level 1'})).toBeVisible();
const firstLevel=await page.evaluate(()=>JSON.parse(localStorage.getItem('veggie-link.v1')).saved);
expect(firstLevel.mode).toBe('timed');
expect(firstLevel.board).toEqual(generateGame('casual',firstLevel.seed,1,{rows:firstLevel.board.length,cols:firstLevel.board[0].length}).board);
await assertNoScrolling();
await page.screenshot({path:`${directory}/windows-timed-first-level.png`});
const newBoardCounts=[];
for(const [width,height] of [[600,420],[1280,800]]) {
  await page.getByRole('button',{name:'Home'}).click();
  execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',resizeScript,'-Width',String(width),'-Height',String(height)]);
  await page.waitForTimeout(300);
  await page.getByRole('button',{name:'Casual'}).click();
  await page.getByRole('button',{name:'Start new game',exact:true}).click();
  const space=await page.locator('.board-space').evaluate(element=>({width:element.clientWidth,height:element.clientHeight}));
  const size=boardSize(space.width,space.height,false);
  await expect(page.locator('.tile')).toHaveCount(size.rows*size.cols);
  newBoardCounts.push(size.rows*size.cols);
  await assertNoScrolling();
  await page.screenshot({path:`${directory}/windows-new-board-${width}x${height}.png`});
}
expect(newBoardCounts[1]).toBeGreaterThan(newBoardCounts[0]);
expect(errors).toEqual([]);
console.log(JSON.stringify({platform:'Windows standalone Tauri WebView2',url:page.url(),viewport:await page.evaluate(()=>({width:innerWidth,height:innerHeight})),initialTiles:initialCount,portraitTiles:72,newBoardCounts,score:0,errors,layouts,checks:['standalone-exe','home','matching','hint','shuffle','pause','save-reload','home-and-game-no-scroll','native-window-resize','campaign-first-level-matches-casual-layout','adaptive-new-boards']}));
await browser.close();

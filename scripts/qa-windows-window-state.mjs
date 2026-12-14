import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const controlScript = fileURLToPath(new URL('./control-windows-qa.ps1', import.meta.url));
const resizeScript = fileURLToPath(new URL('./resize-windows-qa.ps1', import.meta.url));
const statePath = path.join(process.env.APPDATA, 'com.veggielink.game', 'window-state.json');
const cdpUrl = process.env.WINDOWS_CDP_URL || 'http://127.0.0.1:9222';
const checks = [];
let browser;
let page;

function control(action) {
  return execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', controlScript, '-Action', action], { encoding: 'utf8' });
}

async function connect() {
  await expect.poll(async () => {
    try {
      browser = await chromium.connectOverCDP(cdpUrl, { timeout: 2000 });
      return true;
    } catch {
      return false;
    }
  }, { timeout: 20000 }).toBe(true);
  const context = browser.contexts()[0];
  page = context.pages().find(candidate => !candidate.url().startsWith('devtools:')) || await context.waitForEvent('page');
  await expect(page).toHaveTitle('Veggie Link');
  await expect(page.locator('.app-shell')).toBeVisible();
}

async function dimensions() {
  return page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
}

async function close() {
  await browser.close();
  browser = undefined;
  control('Close');
}

async function restart(expected) {
  await close();
  control('Start');
  await connect();
  await expect.poll(dimensions).toEqual(expected);
}

async function resize(width, height) {
  const previous = await dimensions();
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', resizeScript, '-Width', String(width), '-Height', String(height)]);
  await expect.poll(dimensions).not.toEqual(previous);
  await page.waitForTimeout(300);
  return dimensions();
}

try {
  await connect();
  await close();
  await fs.rm(statePath, { force: true });
  control('Start');
  await connect();
  await expect.poll(dimensions).toEqual({ width: 1200, height: 760 });
  checks.push('first-start-landscape-1200x760');
  console.log(checks.at(-1));

  const wide = await resize(1040, 640);
  await restart(wide);
  checks.push('landscape-size-restored-after-restart');
  console.log(checks.at(-1));

  const portrait = await resize(500, 840);
  await restart(portrait);
  checks.push('user-portrait-size-restored-after-restart');
  console.log(checks.at(-1));

  control('Maximize');
  await expect.poll(dimensions).not.toEqual(portrait);
  const maximized = await dimensions();
  await restart(maximized);
  expect(JSON.parse(await fs.readFile(statePath, 'utf8')).maximized).toBe(true);
  control('Restore');
  await expect.poll(dimensions).toEqual(portrait);
  checks.push('maximized-restored-with-normal-size-preserved');
  console.log(checks.at(-1));

  control('Minimize');
  await expect.poll(() => JSON.parse(control('Inspect')).minimized).toBe(true);
  await page.waitForTimeout(300);
  await close();
  control('Start');
  await connect();
  await expect.poll(dimensions).toEqual(portrait);
  checks.push('minimize-does-not-overwrite-normal-size');
  console.log(JSON.stringify({ platform: 'Windows native window persistence', checks, wide, portrait, maximized }));
} finally {
  if (browser) await browser.close();
  try {
    control('Close');
  } catch (error) {
    console.error('QA cleanup failed:', error.message);
  }
}

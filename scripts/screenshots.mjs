import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
const directory=process.env.SCREENSHOT_DIR || 'artifacts/screenshots';
await fs.mkdir(directory,{recursive:true});
const browser=await chromium.launch();
for(const [name,width,height] of [['portrait',390,844],['compact',360,640],['window',500,840],['desktop',1100,850]]) {
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.goto('http://127.0.0.1:1420');
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
  await page.screenshot({path:`${directory}/${name}-home.png`});
  await page.getByRole('button',{name:'Casual'}).click();
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));});
  await page.screenshot({path:`${directory}/${name}-game.png`});
  const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,scroll:document.documentElement.scrollHeight>innerHeight,tiles:[...document.querySelectorAll('.tile')].map(x=>{const r=x.getBoundingClientRect();return {width:r.width,height:r.height}})}));
  console.log(JSON.stringify({name,errors,overflow:layout.overflow,scroll:layout.scroll,tile:layout.tiles[0]}));
  await page.close();
}
await browser.close();

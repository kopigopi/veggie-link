import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { spriteComponents, extractSprite } from '../scripts/sprite-components.mjs';
import { ASSETS } from '../src/game/engine.ts';

test('silhouettes crossing nominal atlas cells stay complete and exclude neighbouring fragments', () => {
  const width = 40, height = 20, data = Buffer.alloc(width * height * 4);
  const put = (x, y, color, alpha = 255) => data.set([...color, alpha], (y * width + x) * 4);
  for (let y = 3; y <= 15; y++) for (let x = 12; x <= 25; x++) put(x, y, [255, 0, 0]);
  for (let y = 6; y <= 10; y++) for (let x = 28; x <= 31; x++) put(x, y, [0, 255, 0]);
  put(27, 4, [0, 0, 255]); // Detached noise inside the padded crop bounds.
  put(11, 8, [255, 0, 0], 8); // Antialiasing belonging to the red silhouette.
  const { labels, components } = spriteComponents(data, width, height, 10);
  assert.equal(components.length, 2);
  const main = components.find(c => c.size === 14 * 13);
  assert.equal(main.left, 12);
  assert.equal(main.right, 25); // Crosses the cell boundary at x=20.
  const sprite = extractSprite(data, width, height, labels, main);
  let opaque = 0, fringe = 0;
  for (let p = 0; p < sprite.data.length; p += 4) {
    if (sprite.data[p + 3] === 255) opaque++;
    if (sprite.data[p + 3] === 8) fringe++;
    if (sprite.data[p + 3]) assert.deepEqual([...sprite.data.subarray(p, p + 3)], [255, 0, 0]);
  }
  assert.equal(opaque, 14 * 13);
  assert.equal(fringe, 1);
});

test('production atlas extraction keeps every main silhouette pixel', async () => {
  for (const [atlas, count] of [['atlas.png', 8], ['atlas-additional.png', 16]]) {
    const { data, info } = await sharp(`docs/art/${atlas}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { labels, components } = spriteComponents(data, info.width, info.height);
    assert.equal(components.length, count);
    for (const component of components) {
      const sprite = extractSprite(data, info.width, info.height, labels, component);
      let count = 0;
      for (let p = 3; p < sprite.data.length; p += 4) if (sprite.data[p] >= 16) count++;
      assert.equal(count, component.size, `Lost pixels at source bounds ${JSON.stringify(component)}`);
    }
  }
});

test('all shipped tile images have transparent breathing room and a complete character', async () => {
  for (const name of ASSETS) {
    const { data, info } = await sharp(`public/assets/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 192);
    assert.equal(info.height, 192);
    const { components } = spriteComponents(data, info.width, info.height);
    assert.equal(components.length, 1, name);
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      if (x < 8 || x >= info.width - 8 || y < 8 || y >= info.height - 8) {
        assert.equal(data[(y * info.width + x) * 4 + 3], 0, `${name} reaches its image edge`);
      }
    }
  }
});

test('desktop PNGs and every Windows ICO size preserve transparent edges', async () => {
  const ico = await readFile('src-tauri/icons/icon.ico');
  assert.equal(ico.readUInt16LE(2), 1);
  const images = ['public/assets/app-icon.png', ...['icon.png', '32x32.png', '64x64.png', '128x128.png', '128x128@2x.png'].map(name => `src-tauri/icons/${name}`)];
  const sizes = [];
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const entry = 6 + i * 16;
    const size = ico[entry] || 256;
    sizes.push(size);
    const offset = ico.readUInt32LE(entry + 12);
    images.push(ico.subarray(offset, offset + ico.readUInt32LE(entry + 8)));
  }
  assert.deepEqual(sizes, [16, 24, 32, 48, 64, 256]);
  for (const image of images) {
    const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, info.height);
    let visible = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const alpha = data[(y * info.width + x) * 4 + 3];
      if (alpha > 128) visible++;
      if (x === 0 || y === 0 || x === info.width - 1 || y === info.height - 1) {
        // The 16px leaf tip covers part of the first pixel after downsampling.
        assert.ok(alpha <= (info.width === 16 ? 64 : 8), `Opaque icon border at ${info.width}px (${x}, ${y})`);
      }
    }
    assert.ok(visible > info.width * info.height * 0.3, 'Missing strawberry silhouette');
  }
});

test('Android launcher resources use the strawberry in all densities and both adaptive icons', async () => {
  const resources = 'src-tauri/gen/android/app/src/main/res';
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    for (const name of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
      const path = `mipmap-${density}/${name}.png`;
      const source = await readFile(`src-tauri/icons/android/${path}`);
      assert.deepEqual(await readFile(`${resources}/${path}`), source, `Stale Android resource: ${path}`);
      const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      let red = 0;
      for (let p = 0; p < data.length; p += 4) {
        if (data[p + 3] > 128 && data[p] > 150 && data[p + 1] < 120 && data[p + 2] < 120) red++;
      }
      assert.ok(red > info.width * info.height * (name === 'ic_launcher_foreground' ? 0.04 : 0.1), `Missing strawberry: ${path}`);
      if (name === 'ic_launcher_foreground') {
        // Adaptive launchers guarantee only the central 66dp circle of a 108dp layer.
        const center = (info.width - 1) / 2;
        const radius = info.width * 33 / 108;
        for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
          if (data[(y * info.width + x) * 4 + 3] > 16) {
            assert.ok(Math.hypot(x - center, y - center) <= radius, `Adaptive icon clips the strawberry: ${path}`);
          }
        }
      }
    }
  }
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    const xml = await readFile(`${resources}/mipmap-anydpi-v26/${name}.xml`, 'utf8');
    assert.match(xml, /@mipmap\/ic_launcher_foreground/);
    assert.match(xml, /@color\/ic_launcher_background/);
  }
  assert.match(await readFile(`${resources}/values/ic_launcher_background.xml`, 'utf8'), /#FFF9EB/);
  const manifest = await readFile('src-tauri/gen/android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest, /android:roundIcon="@mipmap\/ic_launcher_round"/);
});

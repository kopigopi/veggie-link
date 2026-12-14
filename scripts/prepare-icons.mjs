import sharp from 'sharp';
import { copyFile, cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '@tauri-apps/cli';

const directory = await mkdtemp(join(tmpdir(), 'veggie-link-icons-'));
try {
  const source = join(directory, 'source.png');
  // Preserve sprite transparency in desktop icons and Android foreground layers.
  await sharp('public/assets/strawberry.png').resize(512, 512).png().toFile(source);
  await copyFile(source, 'public/assets/app-icon.png');
  // Keep the Android foreground inside the 66dp safe circle of its 108dp canvas.
  await sharp('public/assets/strawberry.png').resize(304, 304)
    .extend({ top: 104, bottom: 104, left: 104, right: 104, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toFile(join(directory, 'android-foreground.png'));
  const manifest = join(directory, 'manifest.json');
  await writeFile(manifest, JSON.stringify({
    default: 'source.png',
    bg_color: '#fff9eb',
    android_fg: 'android-foreground.png',
  }));
  await run(['icon', manifest, '--output', directory]);
  for (const name of ['icon.ico', 'icon.png', '32x32.png', '64x64.png', '128x128.png', '128x128@2x.png']) {
    await copyFile(join(directory, name), join('src-tauri/icons', name));
  }
  const android = join(directory, 'android');
  await copyFile(join(android, 'mipmap-anydpi-v26/ic_launcher.xml'), join(android, 'mipmap-anydpi-v26/ic_launcher_round.xml'));
  await cp(android, 'src-tauri/icons/android', { recursive: true });
  const resources = 'src-tauri/gen/android/app/src/main/res';
  if (existsSync(resources)) {
    // Android builds consume the generated project's resources, not icons/android.
    await cp(android, resources, { recursive: true });
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}

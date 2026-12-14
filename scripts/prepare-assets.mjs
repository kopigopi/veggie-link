import sharp from 'sharp';
import { spriteComponents, extractSprite } from './sprite-components.mjs';
const atlases = [
  { path: 'docs/art/atlas.png', names: ['strawberry','apple','orange','lemon','grapes','carrot','broccoli','eggplant'] },
  { path: 'docs/art/atlas-additional.png', names: ['banana','watermelon','pear','peach','pineapple','cherry','blueberry','kiwi',
    'corn','pumpkin','tomato','cucumber','cabbage','mushroom','bell-pepper','radish'] },
];
for (const { path: atlas, names } of atlases) {
  const { data, info } = await sharp(atlas).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { labels, components } = spriteComponents(data, info.width, info.height);
  if (components.length !== names.length) throw new Error(`Expected ${names.length} complete sprites in ${atlas}, found ${components.length}`);
  // Reading order identifies the subjects; it is never used as a cropping boundary.
  const rowOrder = components.sort((a, b) => (a.top + a.bottom) - (b.top + b.bottom));
  const ordered = Array.from({ length: names.length / 4 }, (_, row) => rowOrder.slice(row * 4, row * 4 + 4))
    .flatMap(row => row.sort((a, b) => a.left - b.left));
  for (let i = 0; i < names.length; i++) {
    const sprite = extractSprite(data, info.width, info.height, labels, ordered[i]);
    await sharp(sprite.data, { raw: { width: sprite.width, height: sprite.height, channels: 4 } })
      .resize(176, 176, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({ top: 8, bottom: 8, left: 8, right: 8, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png().toFile(`public/assets/${names[i]}.png`);
  }
}
await sharp('docs/art/friends.png').resize({width:768}).png().toFile('public/assets/friends-hero.png');
await sharp('public/assets/strawberry.png').resize(512,512).png().toFile('public/assets/app-icon.png');

// Find complete silhouettes before cropping: generated atlases need not obey cell boundaries.
export function spriteComponents(data, width, height, minimumSize = 1000) {
  const labels = new Int32Array(width * height);
  const components = [];
  let id = 0;
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] || data[pixel * 4 + 3] < 16) continue;
    const queue = [pixel];
    labels[pixel] = ++id;
    let left = width, top = height, right = 0, bottom = 0;
    for (let index = 0; index < queue.length; index++) {
      const p = queue[index], x = p % width, y = Math.floor(p / width);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      for (const next of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1,
        y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) {
        if (next < 0 || labels[next] || data[next * 4 + 3] < 16) continue;
        labels[next] = id;
        queue.push(next);
      }
    }
    if (queue.length >= minimumSize) components.push({ id, size: queue.length, left, top, right, bottom });
  }
  return { labels, components };
}

export function extractSprite(data, width, height, labels, component) {
  // Preserve the two-pixel antialiased fringe, but never include neighbouring silhouettes.
  const left = Math.max(0, component.left - 2), top = Math.max(0, component.top - 2);
  const right = Math.min(width - 1, component.right + 2), bottom = Math.min(height - 1, component.bottom + 2);
  const cropWidth = right - left + 1, cropHeight = bottom - top + 1;
  const output = Buffer.alloc(cropWidth * cropHeight * 4);
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const p = y * width + x;
    let belongs = labels[p] === component.id;
    if (!labels[p] && data[p * 4 + 3] > 0) {
      for (let dy = -2; dy <= 2 && !belongs; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && labels[ny * width + nx] === component.id) {
          belongs = true;
          break;
        }
      }
    }
    if (belongs) output.set(data.subarray(p * 4, p * 4 + 4), ((y - top) * cropWidth + x - left) * 4);
  }
  return { data: output, width: cropWidth, height: cropHeight, channels: 4 };
}

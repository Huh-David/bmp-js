// Draws the picture on the docs start page and writes it with `encode` at every bit depth.
import { mkdirSync, writeFileSync } from "node:fs";

import { encode } from "../dist/index.js";

const WIDTH = 48;
const HEIGHT = 36;
const HORIZON = 23;
const SKY = [
  [0, [34, 52, 122]],
  [0.55, [224, 92, 108]],
  [1, [255, 205, 110]],
];

const mix = (from, to, amount) =>
  from.map((value, i) => Math.round(value + (to[i] - value) * amount));

function skyColor(y) {
  const position = y / HORIZON;
  const next = SKY.findIndex(([stop]) => stop > position);
  const [start, from] = SKY[next - 1];
  const [end, to] = SKY[next];
  return mix(from, to, (position - start) / (end - start));
}

/** Height of a mountain range at `x`. */
const ridge = (x, base, height, step, shift) =>
  base -
  height * Math.abs(Math.sin(x * step + shift)) -
  height * 0.35 * Math.abs(Math.sin(x * step * 2.7 + shift * 2));

function landColor(x, y) {
  if (y > ridge(x, 24, 7, 0.16, 2.1)) return [24, 58, 74];
  if (y > ridge(x, 21, 9, 0.105, 0.6)) return mix([92, 62, 120], [60, 44, 96], (y - 10) / 14);

  const sunDistance = Math.hypot(x - 33, y - 14);
  if (sunDistance < 4.6) return [255, 240, 190];
  return sunDistance < 7 ? mix(skyColor(y), [255, 226, 160], 0.45) : skyColor(y);
}

function pixelColor(x, y) {
  if (y < HORIZON) return landColor(x, y);
  if (y > 32 && x < 18 + (y - 33) * 3) return [14, 34, 40];

  const wave = ((y * 7) % 3) - 1;
  const mirrored = Math.max(0, 2 * HORIZON - y - (y % 3 === 0 ? 2 : 1));
  const reflection = landColor((x + wave + WIDTH) % WIDTH, mirrored);
  return mix(reflection, [16, 40, 84], 0.38 + 0.02 * (y - HORIZON));
}

const colors = [];
for (let y = 0; y < HEIGHT; y += 1) {
  for (let x = 0; x < WIDTH; x += 1) colors.push(pixelColor(x, y));
}

const image = {
  width: WIDTH,
  height: HEIGHT,
  data: Uint8Array.from(colors.flatMap(([red, green, blue]) => [255, blue, green, red])),
};

/** Median cut: halves the group with the widest color range until there are `size` groups. */
function createPalette(size) {
  const range = (group, channel) => {
    const values = group.map((color) => color[channel]);
    return Math.max(...values) - Math.min(...values);
  };
  const widest = (group) =>
    [0, 1, 2]
      .map((channel) => ({
        group,
        channel,
        weight: range(group, channel) * Math.sqrt(group.length),
      }))
      .reduce((best, entry) => (entry.weight > best.weight ? entry : best));

  const groups = [[...colors]];
  while (groups.length < size) {
    const { group, channel, weight } = groups
      .map(widest)
      .reduce((best, entry) => (entry.weight > best.weight ? entry : best));
    if (weight === 0) break;
    group.sort((a, b) => a[channel] - b[channel]);
    groups.push(group.splice(group.length >> 1));
  }

  return groups.map((group) => {
    const [red, green, blue] = [0, 1, 2].map((channel) =>
      Math.round(group.reduce((sum, color) => sum + color[channel], 0) / group.length),
    );
    return { red, green, blue, quad: 0 };
  });
}

const palettes = {
  1: [
    { red: 15, green: 74, blue: 60, quad: 0 },
    { red: 255, green: 214, blue: 140, quad: 0 },
  ],
  4: createPalette(16),
  8: createPalette(256),
};

const target = new URL("../site/public/stamps/", import.meta.url);
mkdirSync(target, { recursive: true });
for (const bitPP of [1, 4, 8, 16, 24, 32]) {
  const { data } = encode(image, { bitPP, palette: palettes[bitPP] });
  writeFileSync(new URL(`${bitPP}.bmp`, target), data);
}

// One-off helper: render PWA PNG icons from public/icon.svg using sharp.
// Run with: node scripts/gen-icons.mjs
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = await readFile(join(root, "public", "icon.svg"));
const blue = "#2563eb"; // brand background (matches the icon's rounded square)

// Transparent rounded icons for manifest "any" purpose.
const transparent = [
  { size: 192, out: "public/icon-192.png" },
  { size: 512, out: "public/icon-512.png" },
];

// Flattened (no transparent corners) for maskable + iOS home screen.
const flattened = [
  { size: 512, out: "public/icon-maskable.png" },
  { size: 180, out: "src/app/apple-icon.png" },
];

for (const { size, out } of transparent) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png()
    .toFile(join(root, out));
  console.log("wrote", out, `${size}x${size}`);
}

for (const { size, out } of flattened) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .flatten({ background: blue })
    .png()
    .toFile(join(root, out));
  console.log("wrote", out, `${size}x${size} (flattened)`);
}

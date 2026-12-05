#!/usr/bin/env node
// Recompresses the screenshots `grt capture` wrote into each flow's capture.dir (2880×1800 PNGs)
// to WebP in place, and prints the total. Builds read `<step>.<theme>.webp` like the PNGs.
//   node visuals/optimize.mjs [quality]
import { readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const quality = Number(process.argv[2] ?? 84);
const root = dirname(fileURLToPath(import.meta.url));
const flows = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== "stage");
const images = (flow) => readdirSync(join(root, flow)).filter((file) => /\.(png|webp)$/.test(file)).sort();

for (const { name } of flows) {
  for (const file of images(name).filter((file) => file.endsWith(".png"))) {
    const path = join(root, name, file);
    // Text-heavy UI: smart chroma subsampling keeps thin colored glyphs crisp.
    await sharp(path).webp({ quality, effort: 6, smartSubsample: true }).toFile(path.replace(/\.png$/, ".webp"));
    rmSync(path);
  }
}

let total = 0;
let count = 0;
for (const { name } of flows) {
  for (const file of images(name)) {
    const size = statSync(join(root, name, file)).size;
    total += size;
    count += 1;
    console.log(`${name}/${file}  ${(size / 1024).toFixed(0)} KB`);
  }
}
console.log(`${count} screenshots, ${(total / 1024 / 1024).toFixed(2)} MB`);

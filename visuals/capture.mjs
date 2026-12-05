#!/usr/bin/env node
// Captures the walkthrough screenshots of one T3 Code release (`pnpm run capture`):
//
//   1. runs `everdoc capture`, which boots ./stage/stage.mjs at the release and writes 2880×1800 PNGs
//      into each flow's capture.dir (deleting the committed WebP it replaces); the "screens" flow
//      discovers its screens from T3 Code's route table and writes them, with discovered.json, under
//      visuals/routes/<walkthrough>/;
//   2. recompresses each PNG to WebP, and keeps the committed WebP instead whenever the new one is
//      visually identical (./stage/diff.mjs), so unchanged screens never produce a git diff;
//   3. records the release, stage inputs, and image hashes in ./manifest.json, which the capture
//      check (./stage/check.mjs) compares against upstream.
//
//   node visuals/capture.mjs [--version <tag>] [--threshold 0.0015] [--quality 84]
//
// `--version` defaults to the newest upstream stable tag. If the capture fails, the committed
// screenshots are restored.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { compareImages, PIXEL_THRESHOLD } from "./stage/diff.mjs";
import { argValue, imageEntries, isListed, listImages, normalizeTag, readManifest, resolveStable, ROOT, stageHash, VISUALS, writeManifest } from "./stage/release.mjs";

const version = argValue("version");
const threshold = Number(argValue("threshold") ?? PIXEL_THRESHOLD);
const quality = Number(argValue("quality") ?? 84);
const release = await resolveStable(version ? normalizeTag(version) : undefined);

// everdoc capture deletes each committed WebP before writing its PNG; keep them to compare and restore.
const committed = new Map(listImages().map((path) => [path, readFileSync(join(VISUALS, path))]));
// A discovered route the new capture no longer lists (it now redirects, or the release removed it) stays deleted.
const restore = () => {
  for (const [path, data] of committed) {
    if (existsSync(join(VISUALS, path)) || !isListed(path)) continue;
    mkdirSync(dirname(join(VISUALS, path)), { recursive: true });
    writeFileSync(join(VISUALS, path), data);
  }
  for (const png of capturedPngs()) rmSync(join(VISUALS, png));
};

console.log(`capture: T3 Code ${release.tag} (${release.commit.slice(0, 12)})`);
const everdoc = spawnSync("pnpm", ["everdoc", "capture", "--config", "everdoc.config.ts"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, T3_CAPTURE_VERSION: release.tag },
});
if (everdoc.status !== 0) {
  restore();
  console.error(`capture: everdoc capture failed (exit ${everdoc.status ?? everdoc.signal}); the committed screenshots are unchanged`);
  process.exit(1);
}

let updated = 0;
let unchanged = 0;
for (const png of capturedPngs()) {
  const path = png.replace(/\.png$/, ".webp");
  // Text-heavy UI: smart chroma subsampling keeps thin colored glyphs crisp.
  const candidate = await sharp(join(VISUALS, png)).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
  const previous = committed.get(path);
  const diff = previous ? await compareImages(previous, candidate, { threshold }) : undefined;
  if (diff && !diff.changed) {
    writeFileSync(join(VISUALS, path), previous);
    unchanged += 1;
    console.log(`  unchanged ${path}  ${formatRatio(diff.ratio)} pixels differ`);
  } else {
    writeFileSync(join(VISUALS, path), candidate);
    updated += 1;
    console.log(`  updated   ${path}  ${diff ? `${formatRatio(diff.ratio)} pixels differ` : "new"}, ${(candidate.length / 1024).toFixed(0)} KB`);
  }
  rmSync(join(VISUALS, png));
}
restore(); // a step that failed to write its PNG keeps its committed WebP

// The manifest only changes when something it records does, so a no-op capture leaves no diff.
const images = imageEntries();
const before = readManifest();
const next = { version: release.tag, commit: release.commit, stageHash: stageHash(), capturedAt: before?.capturedAt, images };
const same = before && JSON.stringify({ ...before, capturedAt: undefined }) === JSON.stringify({ ...next, capturedAt: undefined });
if (!same) writeManifest({ ...next, capturedAt: new Date().toISOString() });

const total = Object.keys(images).length;
const megabytes = Object.values(images).reduce((sum, image) => sum + image.bytes, 0) / 1024 / 1024;
console.log(`Updated ${updated}/${total} images, ${unchanged} visually unchanged (${megabytes.toFixed(2)} MB total); manifest ${same ? "unchanged" : `now ${release.tag}`}`);

/** PNGs everdoc capture left in the flow directories (discovered walkthroughs included), relative to visuals/. */
function capturedPngs() {
  return listImages(".png");
}

function formatRatio(ratio) {
  return `${(ratio * 100).toFixed(3)}%`;
}

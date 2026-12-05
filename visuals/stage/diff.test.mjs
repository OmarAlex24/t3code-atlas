// node --test visuals/stage/diff.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { compareImages } from "./diff.mjs";
import { discoveredScreens, imageEntries, isListed, listImages, readManifest, VISUALS } from "./release.mjs";

const screenshot = readFileSync(join(VISUALS, "routes/settings/general.dark.webp"));
const raw = await sharp(screenshot).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const encode = (data, options = { lossless: true }) => sharp(data, { raw: raw.info }).webp(options).toBuffer();

test("an identical screenshot is unchanged", async () => {
  const result = await compareImages(screenshot, Buffer.from(screenshot));
  assert.equal(result.changed, false);
  assert.equal(result.changedPixels, 0);
});

test("a byte-different re-encode of the same screen is unchanged", async () => {
  const reencoded = await sharp(screenshot).webp({ quality: 84, effort: 6, smartSubsample: true }).toBuffer();
  assert.notDeepEqual(reencoded, screenshot);
  assert.equal((await compareImages(screenshot, reencoded)).changed, false);
});

test("subpixel noise (one pixel shifted 40/255, every pixel jittered under 8/255) is unchanged", async () => {
  const noisy = Buffer.from(raw.data);
  for (let i = 0; i < noisy.length; i += 4) noisy[i] = Math.min(255, noisy[i] + 7);
  noisy[4 * (raw.info.width * 900 + 1440)] ^= 40;
  const result = await compareImages(await encode(raw.data), await encode(noisy));
  assert.equal(result.changed, false);
  assert.equal(result.changedPixels, 1);
});

test("a real visual change is changed", async () => {
  // A 400×120 px block (about 1% of the screen), like a new button or a reworded heading.
  const changed = await sharp(screenshot)
    .composite([{ input: { create: { width: 400, height: 120, channels: 4, background: "#3b82f6" } }, left: 200, top: 300 }])
    .webp({ quality: 84 })
    .toBuffer();
  const result = await compareImages(screenshot, changed);
  assert.equal(result.changed, true);
  assert.ok(result.ratio > 0.005, `ratio ${result.ratio}`);
});

test("different dimensions are changed", async () => {
  const resized = await sharp(screenshot).resize(1440, 900).webp().toBuffer();
  assert.equal((await compareImages(screenshot, resized)).changed, true);
});

test("visuals/manifest.json matches every committed screenshot", () => {
  const manifest = readManifest();
  const onDisk = imageEntries();
  assert.ok(Object.keys(onDisk).length >= 40, `${Object.keys(onDisk).length} screenshots`);
  assert.deepEqual(manifest.images, onDisk);
  assert.match(manifest.version, /^v\d+\.\d+\.\d+$/);
  assert.match(manifest.commit, /^[0-9a-f]{40}$/);
});

test("every discovered screen has its screenshots, and none is left over", () => {
  const discovered = JSON.parse(readFileSync(join(VISUALS, "routes", "discovered.json"), "utf8"));
  const settings = discovered.flows.find((flow) => flow.id === "settings");
  assert.ok(settings && settings.steps.length >= 10, "the Settings walkthrough is discovered");
  const images = new Set(listImages());
  for (const flow of discovered.flows) for (const step of flow.steps) for (const theme of step.themes) assert.ok(images.has(`routes/${flow.id}/${step.id}.${theme}.webp`), `${flow.id}/${step.id}.${theme}`);
  for (const path of images) if (path.startsWith("routes/")) assert.ok(isListed(path), `${path} is not in discovered.json`);
  assert.equal(discoveredScreens("agent-chat/thread.dark.webp"), undefined);
  assert.equal(listImages(".png").length, 0, "no uncompressed PNG is committed");
});

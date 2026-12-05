#!/usr/bin/env node
// Gate 1 of the screenshot recapture: decides in a few seconds, with no install, clone, or
// browser, whether `pnpm run capture` has anything new to show. Compares the newest upstream
// stable tag, its commit, and the stage inputs against visuals/manifest.json. A new release only
// counts if it changed UI code (apps/web, packages/client-runtime), per the GitHub Compare API;
// when that API can't answer (rate limit, offline), it captures to be safe.
//
//   node visuals/stage/check.mjs [--github-output]
//
// Prints `should_capture=true|false`, `stable_tag`, `stable_commit`, and `reason`; with
// --github-output, also appends them to $GITHUB_OUTPUT.
import { appendFileSync } from "node:fs";
import { readManifest, resolveStable, stageHash, UI_PATHS } from "./release.mjs";

const COMPARE_API = "https://api.github.com/repos/pingdotgg/t3code/compare";
/** The Compare API lists at most this many files, so a longer list may hide a UI change. */
const MAX_COMPARE_FILES = 300;

const stable = await resolveStable();
const manifest = readManifest();
const hash = stageHash();
const [shouldCapture, reason] = await decide();

const outputs = { should_capture: String(shouldCapture), stable_tag: stable.tag, stable_commit: stable.commit, reason };
console.log(shouldCapture ? `capture: ${reason}` : `skip: ${reason}`);
for (const [key, value] of Object.entries(outputs)) console.log(`${key}=${value}`);
if (process.argv.includes("--github-output")) {
  if (!process.env.GITHUB_OUTPUT) throw new Error("--github-output needs $GITHUB_OUTPUT");
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`).join(""));
}

async function decide() {
  if (!manifest) return [true, "no visuals/manifest.json yet"];
  if (manifest.stageHash !== hash) return [true, `stage inputs changed since ${manifest.version}`];
  if (manifest.version === stable.tag && manifest.commit === stable.commit) return [false, `already captured ${stable.tag}`];
  const label = `${manifest.version}...${stable.tag}`;
  try {
    const files = await changedFiles(manifest.commit, stable.commit);
    const ui = files.filter((file) => UI_PATHS.some((path) => file.startsWith(path)));
    if (ui.length > 0) return [true, `${label} changed ${ui.length} UI file(s), e.g. ${ui[0]}`];
    if (files.length >= MAX_COMPARE_FILES) return [true, `${label} changed ${files.length}+ files; the file list may be truncated`];
    return [false, `${label} changed no UI files (${files.length} file(s) outside ${UI_PATHS.join(", ")}); screenshots still match ${manifest.version}`];
  } catch (error) {
    return [true, `${label}: could not compare (${error.message}); capturing to be safe`];
  }
}

/** Paths changed between two upstream commits (the file list comes with the first page). */
async function changedFiles(base, head) {
  const headers = { accept: "application/vnd.github+json", "user-agent": "t3code-atlas-capture-check" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(`${COMPARE_API}/${base}...${head}?per_page=1`, { headers, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`GitHub Compare API: HTTP ${response.status}`);
  const { files } = await response.json();
  // A file moved out of a UI path still changed the UI.
  return (files ?? []).flatMap((file) => [file.filename, file.previous_filename].filter(Boolean));
}

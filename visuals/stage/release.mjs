// Shared by the capture check (./check.mjs), the stager (./stage.mjs), and the capture driver
// (../capture.mjs): which upstream release the screenshots show, and visuals/manifest.json, the
// record of what was last captured. Node built-ins only, so the check runs without an install.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

export const UPSTREAM = "https://github.com/pingdotgg/t3code.git";
/** The stable channel in everdoc.config.ts. */
export const STABLE_TAG = /^v\d+\.\d+\.\d+$/;
/** Upstream paths whose changes can show up in the screenshots. */
export const UI_PATHS = ["apps/web/", "packages/client-runtime/"];

const here = dirname(fileURLToPath(import.meta.url));
export const VISUALS = join(here, "..");
export const ROOT = join(here, "../..");
export const MANIFEST = join(VISUALS, "manifest.json");
/**
 * What the screenshots are staged from, besides the release: the stager, its fictional workspace,
 * and the walkthrough steps. Tooling in this directory (check, diff, tests) is left out, so
 * editing it never triggers a recapture.
 */
export const STAGE_INPUTS = ["visuals/stage/stage.mjs", "visuals/stage/scenario.mjs", "visuals/flows.ts"];

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** sha256 over the stage inputs (path and content), stable across checkouts. */
export function stageHash() {
  return sha256(STAGE_INPUTS.map((path) => `${path}\0${sha256(readFileSync(join(ROOT, path)))}\n`).join(""));
}

/**
 * A stable upstream tag and its commit, from `git ls-remote` (no clone): `tag` if given (must
 * exist upstream), otherwise the newest.
 */
export async function resolveStable(tag) {
  const { stdout } = await promisify(execFile)("git", ["ls-remote", "--tags", UPSTREAM], { timeout: 30_000, maxBuffer: 64 << 20 });
  const refs = new Map(stdout.trim().split("\n").map((line) => line.split("\t").reverse()));
  const resolved =
    tag ??
    [...refs.keys()]
      .map((ref) => ref.replace(/^refs\/tags\//, ""))
      .filter((name) => STABLE_TAG.test(name))
      .sort(compareVersions)
      .at(-1);
  if (!resolved) throw new Error(`no tag in ${UPSTREAM} matches ${STABLE_TAG}`);
  // Prefer the peeled commit of an annotated tag.
  const commit = refs.get(`refs/tags/${resolved}^{}`) ?? refs.get(`refs/tags/${resolved}`);
  if (!commit) throw new Error(`${UPSTREAM} has no tag ${resolved}`);
  return { tag: resolved, commit };
}

/** `v0.1.13` or `0.1.13` → `v0.1.13`. */
export function normalizeTag(version) {
  const tag = version.startsWith("v") ? version : `v${version}`;
  if (!STABLE_TAG.test(tag)) throw new Error(`not a stable T3 Code version: ${version}`);
  return tag;
}

/** Throws unless npm has `t3@<version>` (tag `v<version>`): a tag can land before its publish. */
export async function assertPublished(tag) {
  const version = tag.slice(1);
  const published = await promisify(execFile)("npm", ["view", `t3@${version}`, "version"], { timeout: 60_000 }).then(
    (result) => result.stdout.trim(),
    () => "",
  );
  if (published !== version) throw new Error(`t3@${version} is not published on npm yet; try again after the ${tag} release finishes`);
}

/** `--name value` from argv (a bare `--` is ignored). */
export function argValue(name, argv = process.argv.slice(2)) {
  const args = argv.filter((arg) => arg !== "--");
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
}

export function readManifest() {
  return existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : undefined;
}

export function writeManifest(manifest) {
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Every committed screenshot, relative to visuals/, sorted: `<flow>/<step>.<theme>.webp` for scripted
 * flows, `routes/<walkthrough>/<step>.<theme>.webp` for the walkthroughs `everdoc capture` discovers.
 */
export function listImages(extension = ".webp") {
  const walk = (dir) =>
    readdirSync(join(VISUALS, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) return path === "stage" ? [] : walk(path);
      return dir && entry.name.endsWith(extension) ? [path] : [];
    });
  return walk("").sort();
}

/**
 * Screenshots a discover flow's `discovered.json` lists, by path relative to visuals/ without the
 * extension (`routes/settings/general.dark`), or undefined when `path` is not under such a flow.
 */
export function discoveredScreens(path) {
  const parts = path.split("/");
  for (let depth = parts.length - 2; depth >= 1; depth--) {
    const dir = parts.slice(0, depth).join("/");
    const file = join(VISUALS, dir, "discovered.json");
    if (!existsSync(file)) continue;
    const { flows } = JSON.parse(readFileSync(file, "utf8"));
    return new Set(flows.flatMap((flow) => flow.steps.flatMap((step) => step.themes.map((theme) => `${dir}/${flow.id}/${step.id}.${theme}`))));
  }
  return undefined;
}

/** False for a screenshot of a discovered route that the latest capture no longer lists (skipped or gone). */
export function isListed(path) {
  const listed = discoveredScreens(path);
  return !listed || listed.has(path.replace(/\.(?:webp|png)$/, ""));
}

/** `{ "<flow>/<file>.webp": { sha256, bytes } }` for the screenshots on disk. */
export function imageEntries() {
  return Object.fromEntries(
    listImages().map((path) => {
      const data = readFileSync(join(VISUALS, path));
      return [path, { sha256: sha256(data), bytes: data.length }];
    }),
  );
}

function compareVersions(a, b) {
  const [x, y] = [a, b].map((tag) => tag.slice(1).split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

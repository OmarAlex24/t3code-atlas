#!/usr/bin/env node
// Stages the real T3 Code for `everdoc capture`: the published `t3` CLI at a stable release, a fresh
// data directory, the fictional workspace in ./scenario.mjs, and threads played by T3 Code's own
// stand-in Claude CLI (fake-claude.mjs from its launch-video skill, fetched at the same tag),
// so no model or API key is involved. Keeps running until terminated (everdoc capture stops it).
//
//   http://127.0.0.1:$T3_CAPTURE_PORT        the T3 Code server and web client (readyUrl)
//   http://127.0.0.1:$T3_CAPTURE_PORT+1/     pairs the browser that opens it, then lands on /
//
// The server binds its port only once every thread has finished, so readyUrl answering means
// the workspace is ready. Pairing tokens are one-time, and everdoc capture opens one browser
// context per theme, so each visit to the pairing helper mints a fresh token.
//
// The release is `--version <tag>`, else $T3_CAPTURE_VERSION (set by `pnpm run capture`), else the
// newest upstream stable tag; its `t3` npm package must already be published.
import { execFile, execFileSync, spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { argValue, assertPublished, normalizeTag, resolveStable } from "./release.mjs";
import { AUTHORS, COMMITS, MACHINE, PROJECT, THREADS } from "./scenario.mjs";

const version = argValue("version") ?? process.env.T3_CAPTURE_VERSION;
const TAG = version ? normalizeTag(version) : (await resolveStable()).tag;
const T3_VERSION = TAG.slice(1);
await assertPublished(TAG);

const PORT = Number(process.env.T3_CAPTURE_PORT ?? 38773);
const PAIR_PORT = PORT + 1;
const STAGING_PORT = PORT + 2;

const here = dirname(fileURLToPath(import.meta.url));
const cache = resolve(here, "../../.cache/t3code-capture");
// The launcher keeps the downloaded runtime under T3CODE_HOME; it survives between runs.
const runtimeHome = join(cache, "runtime");
// Everything else is fresh on every run, under a short path (it can show up in the app).
const stage = join(tmpdir(), "t3code-atlas-stage");
const home = join(stage, "home"); // HOME for the server: no real dotfiles or credentials
const bin = join(stage, "bin"); // first on PATH: the stand-in `claude` and a `codex` that refuses
const baseDir = join(stage, "t3"); // T3 Code data directory (--base-dir)
const workspace = join(home, "code", PROJECT);
const fakeClaude = join(cache, `fake-claude-${TAG}.mjs`);
const log = (message) => process.stderr.write(`stage: ${message}\n`);

const npmCache = execFileSync("npm", ["config", "get", "cache"], { encoding: "utf8" }).trim();
const env = {
  PATH: `${bin}:${process.env.PATH}`,
  HOME: home,
  TMPDIR: process.env.TMPDIR ?? "/tmp",
  LANG: "en_US.UTF-8",
  TZ: "America/Los_Angeles",
  npm_config_cache: npmCache,
  npm_config_update_notifier: "false",
  T3CODE_HOME: runtimeHome,
  T3CODE_ENVIRONMENT_LABEL: MACHINE.label,
  T3CODE_ENVIRONMENT_MACHINE_KIND: MACHINE.kind,
  T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD: "0",
  T3CODE_TELEMETRY_ENABLED: "false",
  FAKE_CLAUDE_SCRIPT: join(stage, "claude-script.json"),
  FAKE_CLAUDE_LOG: join(stage, "fake-claude.log"),
};
const t3Args = (args) => ["-y", `t3@${T3_VERSION}`, ...args, "--base-dir", baseDir];
const t3 = (...args) => promisify(execFile)("npx", t3Args(args), { env, cwd: home, maxBuffer: 16 << 20 }).then((r) => r.stdout.trim());

// 1. Fresh data directory and workspace.
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(baseDir, "userdata"), { recursive: true });
mkdirSync(bin, { recursive: true });
mkdirSync(home, { recursive: true });
mkdirSync(runtimeHome, { recursive: true });

if (!existsSync(fakeClaude)) {
  const url = `https://raw.githubusercontent.com/pingdotgg/t3code/${TAG}/.agents/skills/launch-video/scripts/fake-claude.mjs`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url}: HTTP ${response.status}`);
  writeFileSync(fakeClaude, await response.text(), { mode: 0o755 });
}
// The providers find these on PATH, so their settings show the stock defaults. Codex (disabled
// anyway) gets a binary that refuses to run, so nothing can ever reach a real model.
copyFileSync(fakeClaude, join(bin, "claude"));
chmodSync(join(bin, "claude"), 0o755);
writeFileSync(join(bin, "codex"), "#!/bin/sh\necho 'staging runs no model' >&2\nexit 1\n", { mode: 0o755 });

const OTHER_PROVIDERS = ["codex", "cursor", "grok", "muse", "pi", "opencode", "antigravity"];
writeFileSync(
  join(baseDir, "userdata/settings.json"),
  JSON.stringify({
    onboardingCompletedAt: "2026-11-02T17:04:00.000Z",
    defaultModelSelection: { instanceId: "claudeAgent", model: "claude-opus-5-5" },
    providerInstances: {
      claudeAgent: { driver: "claudeAgent", enabled: true },
      ...Object.fromEntries(OTHER_PROVIDERS.map((driver) => [driver, { driver, enabled: false }])),
    },
  }),
);
// Each thread's turn, matched by its prompt, and its generated title (T3 Code asks the CLI for
// titles with `-p --json-schema`; the stand-in answers with the first matching `json` turn).
writeFileSync(
  env.FAKE_CLAUDE_SCRIPT,
  JSON.stringify(
    THREADS.flatMap((thread) => {
      const prompt = escapeRegExp(thread.prompt.slice(0, 40));
      return [
        { match: `"title"[\\s\\S]*${prompt}`, json: { title: thread.title, needsRefinement: false } },
        { match: prompt, steps: thread.turn },
      ];
    }),
  ),
);

mkdirSync(workspace, { recursive: true });
const git = (...args) => execFileSync("git", args, { cwd: workspace, env: { ...env, GIT_CONFIG_NOSYSTEM: "1" }, stdio: ["ignore", "pipe", "pipe"] });
git("init", "--quiet", "--initial-branch=main");
const day = Date.parse("2026-11-24T16:00:00Z");
COMMITS.forEach(([author, message, files], index) => {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(workspace, file)), { recursive: true });
    writeFileSync(join(workspace, file), content);
  }
  const [name, email] = AUTHORS[author];
  const date = new Date(day + index * 26 * 3_600_000).toISOString();
  git("add", "--all");
  execFileSync("git", ["-c", `user.name=${name}`, "-c", `user.email=${email}`, "commit", "--quiet", "--allow-empty", "-m", message], {
    cwd: workspace,
    env: { ...env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
  });
});
// Commits made on camera use a fictional author too.
git("config", "user.name", AUTHORS.dana[0]);
git("config", "user.email", AUTHORS.dana[1]);

// 2. Seed: a server on a staging port, the project, and every thread run to completion.
const children = new Set();
const stopAll = () => {
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
  }
};
process.on("exit", stopAll);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(0));

async function startServer(port) {
  // Its own process group, so stopping it ends the launcher's runtime and helpers too.
  const child = spawn("npx", t3Args(["serve", "--port", String(port), "--host", "127.0.0.1", "--no-browser"]), {
    env,
    cwd: workspace,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.add(child);
  let output = "";
  await new Promise((resolveReady, reject) => {
    const onData = (chunk) => {
      output = (output + chunk).slice(-8000);
      if (output.includes("T3 Code server is ready.")) resolveReady();
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("exit", (code) => reject(new Error(`t3 serve exited (${code}):\n${output.replace(/token=\S+|Token: \S+/g, "<token>")}`)));
  });
  child.stdout.removeAllListeners("data");
  child.stderr.removeAllListeners("data");
  child.stdout.resume();
  child.stderr.resume();
  return {
    stop: () =>
      new Promise((done) => {
        if (child.exitCode !== null) return done();
        child.once("exit", () => done());
        process.kill(-child.pid, "SIGTERM");
        children.delete(child);
      }),
  };
}

const pairingUrl = async (port) => `http://127.0.0.1:${port}/pair#token=${JSON.parse(await t3("auth", "pairing", "create", "--ttl", "10m", "--label", "everdoc capture", "--json")).credential}`;

log(`t3@${T3_VERSION}: seeding ${PROJECT} on :${STAGING_PORT}`);
const seeding = await startServer(STAGING_PORT);
await t3("project", "add", workspace, "--title", PROJECT);
// Prompts go through the web client, so each thread starts with the user's own message (the CLI
// would attribute it to an agent). Opening every finished thread marks it seen on the server,
// so later screenshots (in either theme) never change what the sidebar shows.
const { chromium } = await import("playwright");
const browser = await chromium.launch(process.env.EVERDOC_CHROMIUM ? { executablePath: process.env.EVERDOC_CHROMIUM } : {}).catch(() => chromium.launch({ channel: "chrome" }));
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const composer = page.locator('[data-testid="composer-editor"]');
  await page.goto(await pairingUrl(STAGING_PORT));
  await composer.waitFor({ timeout: 60_000 }); // paired: the client reloads into a new draft
  for (const thread of THREADS) {
    await page.goto(`http://127.0.0.1:${STAGING_PORT}/`);
    await composer.click();
    await page.keyboard.type(thread.prompt);
    await page.keyboard.press("Enter");
    await page.getByText(/^Worked for /).waitFor({ timeout: 90_000 });
    await page.getByText(thread.title, { exact: true }).first().waitFor({ timeout: 30_000 });
    log(`thread done: ${thread.title}`);
  }
} catch (error) {
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(stage, "seed-failure.png") });
  throw error;
} finally {
  await browser.close();
}
await seeding.stop();

// 3. Serve on the capture port, plus the pairing helper. The server answers HTTP a moment before
// it reports ready, and everdoc capture opens the helper as soon as readyUrl answers, so the helper
// listens first and waits for the server before minting a token.
const capturing = startServer(PORT);
createServer((request, response) => {
  capturing.then(() => pairingUrl(PORT)).then(
    (location) => response.writeHead(302, { location }).end(),
    (error) => response.writeHead(500).end(String(error)),
  );
}).listen(PAIR_PORT, "127.0.0.1");
await capturing;
log(`ready: http://127.0.0.1:${PORT} (pair through http://127.0.0.1:${PAIR_PORT}/)`);
await new Promise(() => {});

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

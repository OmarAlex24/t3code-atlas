# T3 Code Atlas

[![Docs](https://github.com/OmarAlex24/t3code-atlas/actions/workflows/docs.yml/badge.svg)](https://github.com/OmarAlex24/t3code-atlas/actions/workflows/docs.yml)

> [!NOTE]
> **Unofficial**, auto-generated living architecture atlas & channel reference for [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code), powered by [Everdoc](https://github.com/OmarAlex24/everdoc). Not affiliated with or endorsed by the T3 Code maintainers. Nothing here is written by hand.

**Live site: <https://t3code.everdoc.dev/>**

T3 Code ships several nightlies a day across a desktop app, a web client, a mobile app, a server, and about 40 packages. This atlas keeps up on its own: every half hour a workflow checks for new `stable` and `nightly` tags and, when one appears, regenerates the whole site from source with a zero-LLM static-analysis pass. Every box, arrow, flag, and type links to the exact line it came from at a pinned commit.

| | |
| --- | --- |
| [Stable overview](https://t3code.everdoc.dev/stable) · [Nightly overview](https://t3code.everdoc.dev/nightly) | system diagram, counts, key flows, and a **Start here** reading order through the dependency layers |
| [**Walkthroughs**](https://t3code.everdoc.dev/stable/walkthroughs) | dark and light screenshot storyboards of the real T3 Code app (<kbd>←</kbd>/<kbd>→</kbd>, filmstrip, zoom), each step linked to its UI route and the RPC, schema, or CLI command behind it |
| [**Insights**](https://t3code.everdoc.dev/stable/insights) | bug hotspots by file, workspace, and entity (fixes, reverts, fix-of-fix follow-ups), hidden co-change coupling, orphan contracts, and layer violations, from the last 2,000 commits |
| [**Suggested rules**](https://t3code.everdoc.dev/stable/rules) | engineering rules derived from the code and its history, each with confidence and evidence, with one-click `AGENTS.md`, `SKILL.md`, and `.cursor/rules` exports |
| [Architecture](https://t3code.everdoc.dev/stable/architecture) | swimlane diagram of clients, core runtimes, and shared code with bundled protocol edges (RPC, HTTP, IPC, MCP, process spawns); workspace and package diagrams, each workspace with its **blast radius** (what a change there reaches) |
| [Flows](https://t3code.everdoc.dev/stable/flows) | step-through sequence diagrams with source permalinks; complete vs partial explained |
| [RPC reference](https://t3code.everdoc.dev/stable/reference/rpc) | methods by namespace with input/output shapes; also CLI, [env vars grouped by prefix](https://t3code.everdoc.dev/stable/reference/env), HTTP, IPC, MCP, UI routes, processes, schemas |
| [Changes](https://t3code.everdoc.dev/nightly/changes) | recent releases of each channel and commits since the previous one, by subsystem |
| [**Compare stable…nightly**](https://t3code.everdoc.dev/compare/stable...nightly) | what's coming next: structural diff with breaking changes flagged and release notes by scope |

Press <kbd>⌘K</kbd> to search, <kbd>c</kbd> to flip between stable and nightly on the same page.

## For LLMs and agents

- [`/llms.txt`](https://t3code.everdoc.dev/llms.txt): site index in the [llms.txt](https://llmstxt.org) format
- [`/stable/llms-full.txt`](https://t3code.everdoc.dev/stable/llms-full.txt) · [`/nightly/llms-full.txt`](https://t3code.everdoc.dev/nightly/llms-full.txt): a whole channel in one Markdown file
- [`/compare/stable...nightly.md`](https://t3code.everdoc.dev/compare/stable...nightly.md): the channel diff as Markdown
- [`/stable/rules.md`](https://t3code.everdoc.dev/stable/rules.md) · [`/stable/skill.md`](https://t3code.everdoc.dev/stable/skill.md) · [`/stable/insights.md`](https://t3code.everdoc.dev/stable/insights.md): the suggested rules as an `AGENTS.md` section, as a `SKILL.md`, and the insights as Markdown, ready to drop into an agent's context
- [`/everdoc.json`](https://t3code.everdoc.dev/everdoc.json): the site manifest (channels, pinned commits, comparisons)
- Every page has a `.md` sibling, e.g. [`/stable/architecture.md`](https://t3code.everdoc.dev/stable/architecture.md), advertised in its `<head>` as `<link rel="alternate" type="text/markdown">` (Markdown for Agents), next to a clean `<link rel="canonical">` and an `og.png` social card

Every page also answers `Accept: text/markdown` with its Markdown twin (`Vary: Accept`, plus a `Link` header to `llms.txt`):

```sh
curl -i -H "Accept: text/markdown" https://t3code.everdoc.dev/stable/architecture
```

The site is a live MCP server over Streamable HTTP at **`https://t3code.everdoc.dev/mcp`** (default channel) and `https://t3code.everdoc.dev/<channel>/mcp`, with `search`, `get_entity`, `list_entities`, `find_usages`, `get_flow`, `diff_channels`, `get_architecture`, `get_doc`, `get_hotspots`, `get_rules` (as JSON, `AGENTS.md`, `SKILL.md`, or Cursor rules), and `get_impact` (blast radius):

```sh
claude mcp add --transport http t3code https://t3code.everdoc.dev/mcp
```

```jsonc
// Claude Code, Cursor, or any MCP client with Streamable HTTP
{ "mcpServers": { "t3code": { "type": "http", "url": "https://t3code.everdoc.dev/mcp" } } }
```

Or over stdio, backed by the same site: `everdoc mcp --remote https://t3code.everdoc.dev`.

(`everdoc` is the Everdoc CLI; see [Run it locally](#run-it-locally).)

## The entire configuration

This file, plus the walkthrough steps in [`visuals/flows.ts`](visuals/flows.ts), is everything specific to T3 Code. Everdoc's generic extractors do the rest.

```ts
// everdoc.config.ts
import { defineConfig } from "@everdoc/sdk";
import { visualFlows } from "./visuals/flows.ts";

export default defineConfig({
  repo: { url: "https://github.com/pingdotgg/t3code", name: "T3 Code" },
  site: {
    title: "T3 Code Atlas",
    description: "Unofficial, auto-generated architecture atlas and reference for T3 Code.",
    baseUrl: "https://t3code.everdoc.dev",
  },
  channels: {
    stable: { tag: /^v\d+\.\d+\.\d+$/, label: "Stable" },
    nightly: { tag: /^v\d+\.\d+\.\d+-nightly\.\d{8}\.\d+$/, label: "Nightly" },
  },
  compare: [{ base: "stable", head: "nightly", title: "What's coming in nightly" }],
  exclude: ["apps/marketing/**", "**/*.test.{ts,tsx}", "**/__fixtures__/**"],
  docs: { include: ["README.md", "docs/**/*.md", "apps/docs/**/*.{md,mdx}"] },
  groups: {
    clients: { label: "Clients", match: ["apps/web", "apps/desktop", "apps/mobile", "packages/client-runtime"] },
    server: { label: "Server", match: ["apps/server"] },
    contracts: { label: "Contracts & shared", match: ["packages/contracts", "packages/shared"] },
    providers: { label: "Agent providers", match: ["packages/provider-*", "packages/effect-*"] },
    "source-control": { label: "Source control", match: ["packages/source-control-*"] },
    integrations: {
      label: "Integrations",
      match: ["packages/secret-provider-*", "packages/issue-tracker-*", "packages/ssh", "packages/tailscale"],
    },
  },
  subsystems: { from: "commit-scope", alias: { "work-log": "client-runtime" } },
  flows: { maxKeyFlows: 12 },
  llm: { mode: "off" },
  // Dark and light screenshot walkthroughs of the real app, captured with `everdoc capture`.
  visualFlows,
});
```

No model writes the structure (`llm: { mode: "off" }`): the same two commits always produce byte-identical snapshots.

**Optional AI summaries.** Add an `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY` repository secret and set `llm: { mode: "surgical" }`: the next run adds a plain-English overview, one or two sentences per workspace and package family, a narrative per key flow, and a stable…nightly TL;DR, labeled `AI summary · cached`. They live in a `summaries.json` overlay (snapshots stay byte-identical), and each one is cached by a hash of what it describes, so later runs only pay for what changed. A cold run on T3 Code is 84 summaries, estimated at about 30k tokens (`everdoc summarize --dry-run`).

## Visual walkthroughs

[Four storyboards](https://t3code.everdoc.dev/stable/walkthroughs) (40 steps, each in dark and light) show the real T3 Code web app. Two are scripted stories: [workspace and agent chat](https://t3code.everdoc.dev/stable/walkthroughs/agent-chat) and [pairing and remote environments](https://t3code.everdoc.dev/stable/walkthroughs/pairing). The other two have no step list at all: Everdoc's route discovery reads the UI routes it extracted from `apps/web` and captured [every Settings screen](https://t3code.everdoc.dev/stable/walkthroughs/settings) (24) and [the other app screens](https://t3code.everdoc.dev/stable/walkthroughs/screens) (5) of T3 Code v0.1.14, skipping the 18 routes that need an ID, redirect elsewhere in the web app, or duplicate another screen ([`visuals/routes/discovered.json`](visuals/routes/discovered.json) lists them with the reason). A route T3 Code adds in a release is captured on the next run. Every screen is a 1440×900 capture at 2x, recompressed to WebP (80 images, about 6 MB).

Nothing in them is mocked or drawn by hand:

- [`visuals/stage/stage.mjs`](visuals/stage/stage.mjs) boots the published `t3` CLI at the newest stable release (or `--version <tag>`; the release last captured is in [`visuals/manifest.json`](visuals/manifest.json)) on a fresh data directory with a fictional repository ([`scenario.mjs`](visuals/stage/scenario.mjs)): a small TypeScript API with a few commits by made-up authors.
- Its threads are real Claude turns through T3 Code's own Claude provider, played by the stand-in `claude` CLI from T3 Code's [launch-video skill](https://github.com/pingdotgg/t3code/tree/main/.agents/skills/launch-video) (fetched at the same tag). Its edits change files for real, so the work log, checkpoints, and diffs are T3 Code's own. No model runs and no API key is needed; Codex points at a binary that refuses to start, and telemetry is off.
- Prompts are sent through the web client, so they are the user's own messages, and the server only listens once every thread has finished.
- [`visuals/flows.ts`](visuals/flows.ts) lists the steps of the two stories (the route each one shows, the clicks that get there, and the entity it links to in the atlas) and, for everything else, a `discover: { from: "routes" }` flow: which app's routes, which to leave out, and how to sign in. `everdoc capture` replays the stories and visits every discovered route in a dark and a light browser (skipping blank, error, and redirected screens), and writes the PNGs into each flow's directory; [`visuals/capture.mjs`](visuals/capture.mjs) drives it and recompresses them to WebP. The WebP files and `discovered.json` are committed, so the Pages build publishes them without a browser.

To capture them again (about five minutes; the first run also downloads the T3 Code runtime into `.cache/`):

```sh
pnpm install         # Playwright and sharp
pnpm run setup       # Everdoc, if you have not built it yet
pnpm run capture     # everdoc capture at the newest stable release; or: pnpm run capture -- --version v0.1.13
```

### Automatic recapture

[`.github/workflows/capture.yml`](.github/workflows/capture.yml) keeps the screenshots on the newest stable release without recapturing, or committing, when nothing changed. It runs every six hours (at :17) and on demand (with a `force` input).

1. **`check`** (a few seconds, no install or browser): [`visuals/stage/check.mjs`](visuals/stage/check.mjs) (`pnpm run capture:check`) resolves the newest `stable` tag and its commit with `git ls-remote` and hashes the stage inputs (`stage.mjs`, `scenario.mjs`, `flows.ts`). If all three match `visuals/manifest.json`, it stops. If only the release is new, it asks the GitHub Compare API whether any file under `apps/web/` or `packages/client-runtime/` changed, and skips the capture if none did. If the API can't answer (rate limit, offline), it captures anyway.
2. **`capture`**: runs `pnpm run capture -- --version <tag>`. `stage.mjs` refuses to boot until `t3@<version>` is on npm. Before any new WebP replaces a committed one, [`visuals/stage/diff.mjs`](visuals/stage/diff.mjs) decodes both to RGBA and counts the pixels where some channel differs by 8/255 or more. If no more than 0.15% of pixels differ (`--threshold`), the committed file stays byte for byte, so re-encode noise never reaches git. The manifest records the release, the stage hash, and each image's sha256 and size; it is only rewritten when one of those changes. Two captures on the same machine differ by at most about 0.02% of pixels, but another machine's Chromium and fonts shift glyphs by a pixel, so the first capture in CI after a hand capture replaces every image once. The job prints `Updated X/32 images, Y visually unchanged`, then commits `visuals/` only if `git status` shows a change. After pushing, it dispatches `docs.yml`, because pushes made with `GITHUB_TOKEN` don't trigger other workflows.

The walkthrough descriptions ("Captured from T3 Code …") read the version from the manifest, so they stay accurate with each release. `node --test visuals/stage/diff.test.mjs` tests the comparator and checks the manifest against the committed images.

## How it regenerates

[`.github/workflows/docs.yml`](.github/workflows/docs.yml) runs at :07 and :37 past every hour, on every push to `main`, and on demand (with a `force` input):

1. **`check`** (a few seconds): `git ls-remote` resolves the newest `stable` and `nightly` tags of T3 Code and Everdoc's `HEAD`, hashes them with this config and the committed screenshots, and looks the hash up in the Actions cache. If that exact combination was already deployed, the run stops here.
2. **`build`**: runs Everdoc's GitHub Action (`uses: OmarAlex24/everdoc@main`), which builds the CLI, restores the fact cache in `.everdoc/cache` (per-file analysis keyed by git blob SHA, so unchanged files are never re-analyzed), and runs `everdoc build` with `everdoc.config.ts`. It then validates both snapshots with `everdoc doctor` and deploys `dist` to the `t3code-atlas` Cloudflare Pages project (`cloudflare/wrangler-action@v3`, `pages deploy --branch=main`, with the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets). The build's `_worker.js` serves `/mcp`, `/<channel>/mcp`, and `Accept: text/markdown`. The optional LLM keys above are passed only if they exist.

## Run it locally

Requires Node.js 22+, pnpm 10, and git.

```sh
pnpm run setup    # clone and build Everdoc into .everdoc-fw/
pnpm run build    # extract both channels, diff them, render the site into dist/
pnpm run doctor   # validate the snapshots and print extractor coverage
pnpm run serve    # http://127.0.0.1:4321/ (with MCP at /mcp)
pnpm run capture  # re-capture the walkthrough screenshots (see Visual walkthroughs)
pnpm run mcp      # MCP over stdio, backed by the live site
```

To use `everdoc` directly: `alias everdoc="node $PWD/.everdoc-fw/packages/cli/bin/everdoc.js"`.

## License

[MIT](LICENSE) for the contents of this repository. T3 Code itself is licensed by its authors; see [pingdotgg/t3code](https://github.com/pingdotgg/t3code).

# T3 Code Atlas

[![Docs](https://github.com/OmarAlex24/t3code-atlas/actions/workflows/docs.yml/badge.svg)](https://github.com/OmarAlex24/t3code-atlas/actions/workflows/docs.yml)

> [!NOTE]
> **Unofficial**, auto-generated living architecture atlas & channel reference for [`pingdotgg/t3code`](https://github.com/pingdotgg/t3code), powered by [Groundtruth](https://github.com/OmarAlex24/groundtruth). Not affiliated with or endorsed by the T3 Code maintainers. Nothing here is written by hand.

**Live site: <https://omaralex24.github.io/t3code-atlas/>**

T3 Code ships several nightlies a day across a desktop app, a web client, a mobile app, a server, and about 40 packages. This atlas keeps up on its own: every half hour a workflow checks for new `stable` and `nightly` tags and, when one appears, regenerates the whole site from source with a zero-LLM static-analysis pass. Every box, arrow, flag, and type links to the exact line it came from at a pinned commit.

| | |
| --- | --- |
| [Stable overview](https://omaralex24.github.io/t3code-atlas/stable) · [Nightly overview](https://omaralex24.github.io/t3code-atlas/nightly) | system diagram, counts, key flows |
| [Architecture](https://omaralex24.github.io/t3code-atlas/stable/architecture) | swimlane diagram of clients, core runtimes, and shared code with bundled protocol edges (RPC, HTTP, IPC, MCP, process spawns); workspace and package diagrams |
| [Flows](https://omaralex24.github.io/t3code-atlas/stable/flows) | step-through sequence diagrams with source permalinks; complete vs partial explained |
| [RPC reference](https://omaralex24.github.io/t3code-atlas/stable/reference/rpc) | methods by namespace with input/output shapes; also CLI, [env vars grouped by prefix](https://omaralex24.github.io/t3code-atlas/stable/reference/env), HTTP, IPC, MCP, UI routes, processes, schemas |
| [Changes](https://omaralex24.github.io/t3code-atlas/nightly/changes) | recent releases of each channel and commits since the previous one, by subsystem |
| [**Compare stable…nightly**](https://omaralex24.github.io/t3code-atlas/compare/stable...nightly) | what's coming next: structural diff with breaking changes flagged and release notes by scope |

Press <kbd>⌘K</kbd> to search, <kbd>c</kbd> to flip between stable and nightly on the same page.

## For LLMs and agents

- [`/llms.txt`](https://omaralex24.github.io/t3code-atlas/llms.txt): site index in the [llms.txt](https://llmstxt.org) format
- [`/stable/llms-full.txt`](https://omaralex24.github.io/t3code-atlas/stable/llms-full.txt) · [`/nightly/llms-full.txt`](https://omaralex24.github.io/t3code-atlas/nightly/llms-full.txt): a whole channel in one Markdown file
- [`/compare/stable...nightly.md`](https://omaralex24.github.io/t3code-atlas/compare/stable...nightly.md): the channel diff as Markdown
- Every page has a `.md` sibling, e.g. [`/stable/architecture.md`](https://omaralex24.github.io/t3code-atlas/stable/architecture.md)

MCP server (stdio) backed by the live site, with `search`, `get_entity`, `list_entities`, `find_usages`, `get_flow`, `diff_channels`, `get_architecture`, and `get_doc`:

```sh
grt mcp --remote https://omaralex24.github.io/t3code-atlas
```

```jsonc
// Claude Code, Cursor, or any MCP client
{ "mcpServers": { "t3code": { "command": "grt", "args": ["mcp", "--remote", "https://omaralex24.github.io/t3code-atlas"] } } }
```

(`grt` is the Groundtruth CLI; see [Run it locally](#run-it-locally).)

## The entire configuration

This file is everything specific to T3 Code. Groundtruth's generic extractors do the rest.

```ts
// groundtruth.config.ts
import { defineConfig } from "@groundtruth/sdk";

export default defineConfig({
  repo: { url: "https://github.com/pingdotgg/t3code", name: "T3 Code" },
  site: {
    title: "T3 Code Atlas",
    description: "Unofficial, auto-generated architecture atlas and reference for T3 Code.",
    baseUrl: "https://omaralex24.github.io/t3code-atlas",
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
});
```

No model writes the structure (`llm: { mode: "off" }`): the same two commits always produce byte-identical snapshots.

**Optional AI summaries.** Add an `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY` repository secret and set `llm: { mode: "surgical" }`: the next run adds a plain-English overview, one or two sentences per workspace and package family, a narrative per key flow, and a stable…nightly TL;DR, labeled `AI summary · cached`. They live in a `summaries.json` overlay (snapshots stay byte-identical), and each one is cached by a hash of what it describes, so later runs only pay for what changed. A cold run on T3 Code is 84 summaries, estimated at about 30k tokens (`grt summarize --dry-run`).

## How it regenerates

[`.github/workflows/docs.yml`](.github/workflows/docs.yml) runs at :07 and :37 past every hour, on every push to `main`, and on demand (with a `force` input):

1. **`check`** (a few seconds): `git ls-remote` resolves the newest `stable` and `nightly` tags of T3 Code and Groundtruth's `HEAD`, hashes them with this config, and looks the hash up in the Actions cache. If that exact combination was already deployed, the run stops here.
2. **`build`**: checks out Groundtruth, builds it, restores the fact cache (per-file analysis keyed by git blob SHA, so unchanged files are never re-analyzed), runs `grt build --config groundtruth.config.ts --base /t3code-atlas/ --out dist`, validates both snapshots with `grt doctor`, and uploads `dist` as the Pages artifact.
3. **`deploy`**: publishes to GitHub Pages with `actions/deploy-pages`. No secrets needed (the build passes the optional LLM keys above only if they exist).

## Run it locally

Requires Node.js 22+, pnpm 10, and git.

```sh
pnpm run setup    # clone and build Groundtruth into .groundtruth-fw/
pnpm run build    # extract both channels, diff them, render the site into dist/
pnpm run doctor   # validate the snapshots and print extractor coverage
pnpm run serve    # http://127.0.0.1:4321/t3code-atlas/ (with MCP at /t3code-atlas/mcp)
pnpm run mcp      # MCP over stdio, backed by the live site
```

To use `grt` directly: `alias grt="node $PWD/.groundtruth-fw/packages/cli/bin/grt.js"`.

### Deploying to Cloudflare Pages instead

GitHub Pages only serves static files. On Cloudflare Pages, the same build also serves a live MCP endpoint at `/mcp` (the build writes a `_worker.js` for it). Build at the root and deploy with Wrangler, for example from a workflow step with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set:

```sh
grt build --config groundtruth.config.ts --base / --site-url https://t3code-atlas.pages.dev --out dist
npx wrangler pages deploy dist --project-name t3code-atlas
```

## License

[MIT](LICENSE) for the contents of this repository. T3 Code itself is licensed by its authors; see [pingdotgg/t3code](https://github.com/pingdotgg/t3code).

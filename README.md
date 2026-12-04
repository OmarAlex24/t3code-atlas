# T3 Code Atlas

**A living, auto-generated architecture atlas and reference for [T3 Code](https://github.com/pingdotgg/t3code).**

> [!NOTE]
> This is an **unofficial** community project. It is not affiliated with or endorsed by the T3 Code maintainers ([pingdotgg](https://github.com/pingdotgg)). Everything here is generated from T3 Code's public source; nothing is written by hand.

T3 Code moves fast: several nightlies a day across a desktop app, a web client, a mobile app, a server, and about 40 packages. This atlas keeps up automatically. It is regenerated from source by [**Groundtruth**](https://github.com/OmarAlex24/groundtruth), a zero-LLM static-analysis framework, using the ~30-line [`groundtruth.config.ts`](groundtruth.config.ts) in this repository.

## What it will contain

- **Architecture maps** — apps, packages, and runtimes (Electron main/preload/renderer, browser, React Native, Node), grouped into clients, server, contracts, agent providers, source control, and integrations.
- **Step-through flows** — end-to-end paths such as "send a message" or "open a project", hop by hop, each step linked to the exact line on GitHub.
- **Reference** — RPC methods, IPC channels, HTTP routes, UI routes, environment variables, CLI commands, MCP tools, config files, and spawned processes, with their typed payloads.
- **Stable vs nightly** — a structural diff between the latest stable release (`vX.Y.Z`) and the latest nightly (`vX.Y.Z-nightly.YYYYMMDD.N`): what was added, removed, or changed, with breaking changes flagged and release notes grouped by commit scope.
- **`llms.txt` and MCP** — the same ground truth in machine-readable form for coding agents.

Every claim links to a pinned commit permalink, so you can always check the source.

## How it works

```
pingdotgg/t3code @ stable tag ─┐
                               ├─► grt (static analysis) ─► IR snapshots ─► site · diffs · llms.txt · MCP
pingdotgg/t3code @ nightly tag ┘
```

No model writes the structure: the same commit always produces the same snapshot (`llm: { mode: "off" }`).

## Status

**Phase 1A — bootstrapping.** This repository currently holds the configuration only. The Groundtruth IR and SDK are in place; the extractors, `grt` CLI, and scheduled regeneration workflow land next, after which the generated site is published from this repository.

## License

[MIT](LICENSE) for the contents of this repository. T3 Code itself is licensed by its authors; see [pingdotgg/t3code](https://github.com/pingdotgg/t3code).

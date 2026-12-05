import { defineConfig } from "@groundtruth/sdk";
import { visualFlows } from "./visuals/flows.ts";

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
  // Dark and light screenshot walkthroughs of the real app, captured with `grt capture`.
  visualFlows,
});

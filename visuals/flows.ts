// Screenshot walkthroughs of the real T3 Code web app, captured by `everdoc capture`.
//
// Each flow boots ./stage/stage.mjs: the published `t3` CLI at a stable release on a fictional
// workspace with threads played by T3 Code's own stand-in Claude CLI, so no model or API key is
// involved. `everdoc capture` replays the steps in dark and light at 1440×900 (2x) and writes the PNGs
// into `capture.dir`; `node visuals/capture.mjs` drives it, recompresses them to WebP (what's
// committed), and records the release in ./manifest.json.
//
//   pnpm install && pnpm run capture
//
// `route` names the screen each step shows (and links it to the UI route in the atlas); patterns
// such as `/:environmentId/:threadId` label a step without navigating, so the steps click there.
import type { VisualCaptureAction, VisualCaptureConfig, VisualCaptureStep, VisualFlowConfig } from "@everdoc/sdk";
import manifest from "./manifest.json";

/** The release the committed screenshots show, e.g. `0.1.13` (kept current by `pnpm run capture`). */
const T3_VERSION = manifest.version.replace(/^v/, "");

const PORT = 38773;
const APP = `http://127.0.0.1:${PORT}`;
/** The stager's pairing helper: mints a one-time token and redirects into the app, paired. */
const PAIR = `http://127.0.0.1:${PORT + 1}/`;

const pause = (ms = 700): VisualCaptureAction => ({ type: "wait", ms });
const waitFor = (selector: string): VisualCaptureAction => ({ type: "wait", selector });
const click = (selector: string): VisualCaptureAction => ({ type: "click", selector });
const press = (key: string): VisualCaptureAction => ({ type: "press", key });
const fill = (selector: string, value: string): VisualCaptureAction => ({ type: "fill", selector, value });

const COMPOSER = '[data-testid="composer-editor"]';
/** Pairs this browser context (one per theme), then waits for the app shell. */
const paired = (...then: VisualCaptureAction[]): Pick<VisualCaptureStep, "url" | "actions"> => ({ url: PAIR, actions: [waitFor(COMPOSER), pause(1200), ...then] });
const openSettings = (section?: string): VisualCaptureAction[] => [click('button[aria-label="Settings"]'), pause(), ...(section ? [click(`:text-is("${section}")`), pause()] : [])];

const capture = (dir: string, steps: VisualCaptureStep[]): VisualCaptureConfig => ({
  startCommand: "node visuals/stage/stage.mjs",
  readyUrl: `${APP}/`,
  // The first run downloads the T3 Code runtime; every run seeds the workspace before it listens.
  readyTimeoutMs: 600_000,
  viewport: { width: 1440, height: 900 },
  themes: ["dark", "light"],
  dir,
  steps,
});

const THREAD = "/:environmentId/:threadId";
const DRAFT = "/draft/:draftId";

export const visualFlows: VisualFlowConfig[] = [
  {
    id: "agent-chat",
    title: "Workspace & agent chat",
    description:
      `From a new thread to a reviewed change: pick where the agent works, follow Claude through a real turn (thinking, commands, edits, tests), review the turn's diff, then switch models or reach for the command palette. Captured from T3 Code ${T3_VERSION}.`,
    capture: capture("visuals/agent-chat", [
      {
        id: "new-thread",
        title: "Start a thread in a project",
        caption: "Every project opens on a fresh draft. The sidebar lists recent threads with their agent and machine; the right panel shows the checkout, branch, and uncommitted changes.",
        route: DRAFT,
        linkedEntity: "rpc:orchestration.dispatchCommand",
        ...paired(fill(COMPOSER, "Add a /health/ready endpoint that checks the database connection"), pause()),
      },
      {
        id: "workspace",
        title: "Choose where the agent works",
        caption: "Run in the current checkout, or give the thread its own git worktree on a new branch so parallel threads never step on each other.",
        route: DRAFT,
        linkedEntity: "rpc:vcs.createWorktree",
        actions: [click('button:has-text("Current checkout") >> visible=true'), pause()],
      },
      {
        id: "thread",
        title: "Follow the agent's turn",
        caption: "The prompt, Claude's thinking, every command and file edit as a collapsible work log, and the final summary with links to the files it touched.",
        route: THREAD,
        linkedEntity: "rpc:orchestration.subscribeThread",
        actions: [press("Escape"), click(':text-is("Rate limit the public API")'), waitFor("text=/^Worked for/"), pause(), click("text=/^Worked for/"), pause(500), click("text=/^Ran 2 commands/"), pause()],
      },
      {
        id: "turn-diff",
        title: "Review the turn's diff",
        caption: "The diff panel scoped to the latest turn: three files, syntax-highlighted, side by side with the conversation. Other scopes cover uncommitted changes, any earlier turn, or commits.",
        route: THREAD,
        linkedEntity: "rpc:orchestration.getTurnDiff",
        actions: [click(':text-is("Changes")'), pause(1000), click('button:has-text("Changes") >> nth=0'), pause(500), click(':text-is("Latest turn")'), pause(1000), click('button[aria-label="Expand src/server/app.ts"]'), pause(1000)],
      },
      {
        id: "model-picker",
        title: "Pick a model and reasoning effort",
        caption: "Models from every enabled provider, a reasoning level per model, Fast and Ultracode modes, and the thread's permission level, all from the composer.",
        route: THREAD,
        linkedEntity: "schema:ProviderInstanceConfig",
        actions: [click('button:has-text("Opus 5.5")'), pause(900)],
      },
      {
        id: "command-palette",
        title: "Do anything from the command palette",
        caption: "Ctrl+K (⌘K on a Mac) searches commands, projects, and threads; every command shows its keybinding.",
        route: THREAD,
        linkedEntity: "schema:KeybindingCommand",
        actions: [press("Escape"), pause(400), press("Control+k"), pause(900)],
      },
    ]),
  },
  {
    id: "settings",
    title: "Settings tour",
    description: `Where T3 Code is configured: device preferences, themes, agent providers, keybindings, and worktree policy. Captured from T3 Code ${T3_VERSION}.`,
    capture: capture("visuals/settings", [
      {
        id: "general",
        title: "General",
        caption: "Notifications, sidebar grouping and order, and confirmations. Device preferences apply to this browser; project and environment settings sync through the server.",
        route: "/settings/general",
        linkedEntity: "schema:ClientSettingsSchema",
        ...paired(...openSettings(), waitFor(':text-is("Notifications")')),
      },
      {
        id: "appearance",
        title: "Appearance",
        caption: "System, light, or dark, a gallery of paired light/dark themes (or your own), and contrast and glass controls.",
        route: "/settings/appearance",
        linkedEntity: "cli-command:t3:theme",
        actions: [pause(1000)],
      },
      {
        id: "providers",
        title: "Agent providers",
        caption: "Each coding agent is a provider instance with its own binary, config directory, and launch arguments. Here only Claude is enabled.",
        route: "/settings/providers",
        linkedEntity: "rpc:server.updateProvider",
        actions: [pause(800), click('button[aria-label="Select Claude"]'), pause(500), press("Home"), pause(800)],
      },
      {
        id: "keybindings",
        title: "Keybindings",
        caption: "Every command can be rebound, with `when` conditions such as terminal focus; the rules live in keybindings.json.",
        route: "/settings/keybindings",
        linkedEntity: "schema:KeybindingsConfig",
        actions: [pause(1000)],
      },
      {
        id: "worktrees",
        title: "Worktrees",
        caption: "Where worktrees are created, how their branches are named, and when they are cleaned up after threads are deleted or merged.",
        route: "/settings/worktrees",
        linkedEntity: "rpc:vcs.removeWorktree",
        actions: [pause(1000)],
      },
    ]),
  },
  {
    id: "pairing",
    title: "Pairing & remote environments",
    description: `How browsers, phones, and other machines connect to a T3 Code server: the environment map, linking another machine, a scoped one-time pairing link, pairing the device that opens it, and the mobile app. Captured from T3 Code ${T3_VERSION}.`,
    capture: capture("visuals/pairing", [
      {
        id: "environments",
        title: "See every environment",
        caption: "The environment map: this browser, the machine it is connected to, and any linked environments, with live status.",
        route: "/settings/connections",
        linkedEntity: "cli-command:t3:environment",
        ...paired(...openSettings("Environments"), waitFor("text=This browser"), pause()),
      },
      {
        id: "add-environment",
        title: "Link another machine",
        caption: "Add a remote environment by host and pairing code, so agents here can start work there.",
        route: "/settings/connections",
        linkedEntity: "cli-command:t3:environment:link",
        actions: [waitFor("text=This browser"), click('button:has-text("Add environment")'), pause(), fill('input[placeholder="backend.example.com"]', "devbox.tail-demo.ts.net"), fill('input[placeholder="PAIRCODE"]', "R4DK7QH2"), pause()],
      },
      {
        id: "pairing-link",
        title: "Create a scoped pairing link",
        caption: "One-time links for another device, limited to the permissions it needs: read-only, standard, or each scope by hand.",
        route: "/settings/access",
        linkedEntity: "cli-command:t3:auth:pairing:create",
        actions: [click('button:has-text("Create link")'), pause(), fill('input[placeholder="e.g. Living room iPad"]', "Dana’s iPad"), pause()],
      },
      {
        id: "pair",
        title: "Pair the other device",
        caption: "On the new device, the link opens this page with its one-time token (or paste the token, or scan the QR code `t3 pair` prints). Here a browser on another origin plays the iPad.",
        // Another origin for the same server: no session yet, exactly like a second device.
        url: `http://localhost:${PORT}/pair`,
        route: "/pair",
        linkedEntity: "cli-command:t3:pair",
        actions: [waitFor("#pairing-token"), fill("#pairing-token", "K7QH2MXP9R4D"), pause()],
      },
      {
        id: "mobile-app",
        title: "Get the mobile app",
        caption: "The iOS and Android apps connect to the same server; scan to install.",
        route: "/settings/about",
        linkedEntity: "cli-command:t3:up",
        actions: [click('button:has-text("iPhone and iPad")'), pause(900)],
      },
    ]),
  },
];

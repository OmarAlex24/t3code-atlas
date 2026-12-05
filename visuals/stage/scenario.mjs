// The fictional workspace the walkthrough screenshots show: a small TypeScript repository with a
// few commits by fictional authors, and the agent turns the stand-in Claude CLI plays for each
// thread. Nothing here comes from a real person, repository, or model.

/** The published `t3` CLI the screenshots are captured from (npm `t3@<version>`, git tag `v<version>`). */
export const T3_VERSION = "0.1.13";

export const MACHINE = { label: "Workstation", kind: "desktop" };
export const PROJECT = "trailhead";

export const AUTHORS = {
  dana: ["Dana Reyes", "dana@example.com"],
  sam: ["Sam Okafor", "sam@example.com"],
};

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Commits, oldest first: [author, message, files]. Later commits overwrite earlier files. */
export const COMMITS = [
  [
    "dana",
    "Initial commit",
    {
      "README.md": `# trailhead

Live trail conditions for the Cascades: a Hono API over Postgres and a React client.

\`\`\`sh
pnpm install
pnpm dev     # API on :8787, web on :5173
pnpm test
\`\`\`
`,
      "package.json": json({
        name: "trailhead",
        private: true,
        type: "module",
        scripts: { dev: "tsx watch src/server/index.ts", build: "tsc -b && vite build", test: "vitest run" },
        dependencies: { hono: "^4.9.0", zod: "^4.1.0", postgres: "^3.4.5", react: "^19.1.0" },
        devDependencies: { typescript: "^5.9.2", vitest: "^3.2.4", tsx: "^4.20.0", vite: "^7.1.0" },
      }),
      "tsconfig.json": json({ compilerOptions: { target: "ES2023", module: "ESNext", moduleResolution: "Bundler", strict: true, jsx: "react-jsx" } }),
      ".gitignore": "node_modules\ndist\n.env\n",
      "src/server/index.ts": `import { serve } from "@hono/node-server";
import { app } from "./app";

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) });
`,
      "src/server/app.ts": `import { Hono } from "hono";
import { logger } from "hono/logger";
import { conditions } from "./routes/conditions";
import { trails } from "./routes/trails";

export const app = new Hono();

app.use("*", logger());

app.get("/health", (c) => c.json({ ok: true }));
app.route("/api/trails", trails);
app.route("/api/conditions", conditions);
`,
      "src/server/db.ts": `import postgres from "postgres";

export const sql = postgres(process.env.DATABASE_URL ?? "postgres://localhost/trailhead");
`,
      "src/server/routes/trails.ts": `import { Hono } from "hono";
import { z } from "zod";
import { sql } from "../db";

const Query = z.object({ q: z.string().trim().min(1).optional(), region: z.string().optional() });

export const trails = new Hono();

trails.get("/", async (c) => {
  const { q, region } = Query.parse(c.req.query());
  const rows = await sql\`
    select id, name, region, length_km, elevation_gain_m, difficulty
    from trails
    where (\${q ?? null}::text is null or name ilike '%' || \${q ?? ""} || '%')
      and (\${region ?? null}::text is null or region = \${region ?? ""})
    limit 50
  \`;
  return c.json(rows);
});

trails.get("/:id", async (c) => {
  const [trail] = await sql\`select * from trails where id = \${c.req.param("id")}\`;
  return trail ? c.json(trail) : c.notFound();
});
`,
      "src/server/routes/conditions.ts": `import { Hono } from "hono";
import { sql } from "../db";

export const conditions = new Hono();

conditions.get("/:trailId", async (c) => {
  const trailId = c.req.param("trailId");
  const report = await sql\`select * from condition_reports where trail_id = \${trailId} order by reported_at desc limit 1\`;
  return c.json(report[0] ?? null);
});
`,
      "test/trails.test.ts": `import { describe, expect, it } from "vitest";
import { app } from "../src/server/app";

describe("GET /api/trails", () => {
  it("searches by name", async () => {
    const res = await app.request("/api/trails?q=lake");
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.map((t: { name: string }) => t.name)).toEqual(["Lake 22", "Lake Serene"]);
  });

  it("filters by region", async () => {
    const res = await app.request("/api/trails?region=north-cascades");
    expect(res.status).toBe(200);
  });
});
`,
    },
  ],
  [
    "sam",
    "Add the trail list and condition badges",
    {
      "src/web/App.tsx": `import { useEffect, useState } from "react";
import { TrailCard, type Trail } from "./components/TrailCard";

export function App() {
  const [trails, setTrails] = useState<Trail[]>([]);
  useEffect(() => {
    fetch("/api/trails").then((res) => res.json()).then(setTrails);
  }, []);
  return (
    <main className="trail-grid">
      {trails.map((trail) => (
        <TrailCard key={trail.id} trail={trail} />
      ))}
    </main>
  );
}
`,
      "src/web/components/TrailCard.tsx": `import { ConditionsBadge } from "./ConditionsBadge";

export interface Trail {
  id: string;
  name: string;
  region: string;
  length_km: number;
  elevation_gain_m: number;
  difficulty: "easy" | "moderate" | "hard";
}

export function TrailCard({ trail }: { trail: Trail }) {
  return (
    <article className="trail-card">
      <h2>{trail.name}</h2>
      <p>
        {trail.length_km} km · {trail.elevation_gain_m} m gain · {trail.difficulty}
      </p>
      <ConditionsBadge trailId={trail.id} />
    </article>
  );
}
`,
      "src/web/components/ConditionsBadge.tsx": `import { useEffect, useState } from "react";

export function ConditionsBadge({ trailId }: { trailId: string }) {
  const [status, setStatus] = useState<string>("…");
  useEffect(() => {
    fetch(\`/api/conditions/\${trailId}\`)
      .then((res) => res.json())
      .then((report) => setStatus(report?.status ?? "No reports"));
  }, [trailId]);
  return <span className="badge">{status}</span>;
}
`,
    },
  ],
  [
    "dana",
    "Cache condition reports for five minutes",
    {
      "src/server/routes/conditions.ts": `import { Hono } from "hono";
import { cached } from "../cache";
import { sql } from "../db";

export const conditions = new Hono();

conditions.get("/:trailId", async (c) => {
  const trailId = c.req.param("trailId");
  const report = await cached(\`conditions:\${trailId}\`, 300, () =>
    sql\`select * from condition_reports where trail_id = \${trailId} order by reported_at desc limit 1\`,
  );
  return c.json(report[0] ?? null);
});
`,
      "src/server/cache.ts": `const entries = new Map<string, { value: unknown; expires: number }>();

/** Memoizes \`load\` for \`ttlSeconds\`, per key, in this process. */
export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  entries.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  return value;
}
`,
    },
  ],
];

const RATE_LIMIT = `import type { MiddlewareHandler } from "hono";

interface Options {
  /** Requests allowed per window, per client. */
  limit: number;
  windowMs: number;
}

/**
 * Sliding-window rate limiter keyed by client IP. Answers 429 with Retry-After once a client
 * exceeds \`limit\` requests in \`windowMs\`, and sets the IETF RateLimit headers on every response.
 */
export function rateLimit({ limit, windowMs }: Options): MiddlewareHandler {
  const hits = new Map<string, number[]>();

  return async (c, next) => {
    const key = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);

    if (recent.length >= limit) {
      const retryAfter = Math.ceil((windowMs - (now - recent[0]!)) / 1000);
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "Too many requests" }, 429);
    }

    recent.push(now);
    hits.set(key, recent);
    c.header("RateLimit-Limit", String(limit));
    c.header("RateLimit-Remaining", String(limit - recent.length));
    await next();
  };
}
`;

const RATE_LIMIT_TEST = `import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { rateLimit } from "../src/server/middleware/rateLimit";

const appWith = (limit: number) =>
  new Hono().use("*", rateLimit({ limit, windowMs: 60_000 })).get("/", (c) => c.text("ok"));

describe("rateLimit", () => {
  it("allows requests under the limit and reports what is left", async () => {
    const res = await appWith(3).request("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("RateLimit-Remaining")).toBe("2");
  });

  it("answers 429 with Retry-After once a client exceeds the limit", async () => {
    const app = appWith(2);
    await app.request("/");
    await app.request("/");
    const res = await app.request("/");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("counts each client separately", async () => {
    const app = appWith(1);
    await app.request("/", { headers: { "x-forwarded-for": "203.0.113.7" } });
    const res = await app.request("/", { headers: { "x-forwarded-for": "198.51.100.2" } });
    expect(res.status).toBe(200);
  });
});
`;

const VITEST_OUTPUT = ` RUN  v3.2.4 ~/code/trailhead

 ✓ test/rateLimit.test.ts (3 tests) 9ms
 ✓ test/trails.test.ts (2 tests) 41ms
 ✓ test/conditions.test.ts (4 tests) 28ms

 Test Files  3 passed (3)
      Tests  9 passed (9)
   Duration  612ms`;

/**
 * Threads, oldest first. `prompt` is what the user sends; `turn` is what the stand-in Claude CLI
 * plays back (think, text, bash with output, and real edit/write steps so diffs and checkpoints
 * are real).
 */
export const THREADS = [
  {
    title: "Explain the conditions cache",
    prompt: "How does caching work for trail condition reports? Is it safe with several API instances?",
    turn: [
      { think: "The conditions route calls cached() from src/server/cache.ts. It is an in-process Map with a TTL, so each instance has its own copy." },
      { bash: "rg -n \"cached\\(\" src", output: "src/server/routes/conditions.ts:9:  const report = await cached(`conditions:${trailId}`, 300, () =>", ms: 700 },
      {
        text: "Condition reports go through `cached()` in `src/server/cache.ts`: an in-process `Map` keyed by `conditions:<trailId>`, with a 300 second TTL.\n\n- **One instance:** safe. A report is at most five minutes stale, and a miss reloads it from Postgres.\n- **Several instances:** each keeps its own copy, so two requests can briefly see different reports, and a new report can take up to five minutes to show everywhere.\n\nIf that matters, move the cache to Redis or invalidate the key when a report is written.",
      },
    ],
  },
  {
    title: "Fix the flaky trail search test",
    prompt: "test/trails.test.ts fails about one run in five on CI. Find out why and fix it.",
    turn: [
      { think: "The search test compares names in order, but the query has no ORDER BY, so Postgres can return rows in any order." },
      { bash: "pnpm vitest run test/trails.test.ts --repeat 20", output: " ✗ test/trails.test.ts > GET /api/trails > searches by name (4 of 20 runs)\n   Expected: [\"Lake 22\", \"Lake Serene\"]\n   Received: [\"Lake Serene\", \"Lake 22\"]", ms: 1400 },
      { text: "The query has no `ORDER BY`, so Postgres returns matches in whatever order it reads them. Sorting by name makes the result stable." },
      { edit: "src/server/routes/trails.ts", old: "    limit 50", new: "    order by name\n    limit 50" },
      { bash: "pnpm vitest run test/trails.test.ts --repeat 20", output: " ✓ test/trails.test.ts (2 tests × 20 runs) 388ms\n\n Tests  40 passed (40)", ms: 1200 },
      { text: "Fixed: `GET /api/trails` now orders results by name, and the search test passed 20 runs in a row." },
    ],
  },
  {
    title: "Add a difficulty filter to the trail list",
    prompt: "Let people filter the trail list by difficulty.",
    turn: [
      { text: "I'll add a difficulty select above the grid and filter the list on the client." },
      {
        edit: "src/web/App.tsx",
        old: "  const [trails, setTrails] = useState<Trail[]>([]);",
        new: "  const [trails, setTrails] = useState<Trail[]>([]);\n  const [difficulty, setDifficulty] = useState<Trail[\"difficulty\"] | \"all\">(\"all\");",
      },
      {
        edit: "src/web/App.tsx",
        old: "      {trails.map((trail) => (",
        new: "      <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>\n        <option value=\"all\">All difficulties</option>\n        <option value=\"easy\">Easy</option>\n        <option value=\"moderate\">Moderate</option>\n        <option value=\"hard\">Hard</option>\n      </select>\n      {trails.filter((t) => difficulty === \"all\" || t.difficulty === difficulty).map((trail) => (",
      },
      { text: "Added a **difficulty** select to `App.tsx`; the grid shows only matching trails." },
    ],
  },
  {
    title: "Rate limit the public API",
    prompt: "Add per-IP rate limiting to the public /api routes: 60 requests a minute, with proper 429s and headers. Add tests.",
    turn: [
      {
        think: "The public routes are mounted in src/server/app.ts. A small sliding-window limiter as Hono middleware keyed by client IP covers it without a new dependency. It should answer 429 with Retry-After and set the RateLimit headers, and it needs tests for the limit, the 429, and per-client counting.",
      },
      { text: "I'll add a sliding-window limiter as Hono middleware in front of `/api/*`, then cover it with tests." },
      { bash: "rg -n \"app\\.(use|route)\" src/server", output: "src/server/app.ts:8:app.use(\"*\", logger());\nsrc/server/app.ts:11:app.route(\"/api/trails\", trails);\nsrc/server/app.ts:12:app.route(\"/api/conditions\", conditions);", ms: 700 },
      { write: "src/server/middleware/rateLimit.ts", content: RATE_LIMIT },
      { edit: "src/server/app.ts", old: 'import { logger } from "hono/logger";\n', new: 'import { logger } from "hono/logger";\nimport { rateLimit } from "./middleware/rateLimit";\n' },
      { edit: "src/server/app.ts", old: 'app.use("*", logger());\n', new: 'app.use("*", logger());\napp.use("/api/*", rateLimit({ limit: 60, windowMs: 60_000 }));\n' },
      { write: "test/rateLimit.test.ts", content: RATE_LIMIT_TEST },
      { bash: "pnpm test", output: VITEST_OUTPUT, ms: 1800 },
      {
        text: "Done. Every `/api/*` route is now limited to **60 requests a minute per client IP**.\n\n- `src/server/middleware/rateLimit.ts`: a sliding-window limiter. Over the limit it answers `429` with `Retry-After`; every response carries `RateLimit-Limit` and `RateLimit-Remaining`.\n- `src/server/app.ts`: registers it for `/api/*`, so `/health` stays unlimited.\n- `test/rateLimit.test.ts`: covers the limit, the 429, and per-client counting.\n\nAll 9 tests pass. Behind a proxy, make sure it sets `X-Forwarded-For`, or every request counts as one client.",
      },
    ],
  },
];

// Compares computed styles of every element of a page between two servers (same DOM structure).
import { chromium } from "playwright";
const [a, b, ...paths] = process.argv.slice(2);
const PROPS = ["display","position","width","height","margin-top","margin-bottom","margin-left","margin-right","padding-top","padding-bottom","padding-left","padding-right","font-size","line-height","font-weight","font-family","color","background-color","border-top-width","border-bottom-width","border-left-width","border-right-width","border-top-left-radius","gap","box-shadow","opacity","text-align","white-space","overflow-x","cursor","vertical-align","justify-content","align-items","flex-direction","grid-template-columns","outline-style"];
const browser = await chromium.launch({ channel: "chrome" });
for (const theme of ["light"]) for (const vw of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width: vw, height: 900 }, colorScheme: theme });
  for (const path of paths) {
    const snaps = [];
    for (const origin of [a, b]) {
      await page.goto(origin + path, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      snaps.push(await page.evaluate((props) => [...document.body.querySelectorAll("*")].filter((el) => !el.closest("astro-island[client=only]") ).map((el) => { const cs = getComputedStyle(el); return { tag: el.tagName, cls: typeof el.className === "string" ? el.className : "", s: props.map((p) => cs.getPropertyValue(p)) }; }), PROPS));
    }
    const [x, y] = snaps;
    let shown = 0;
    const counts = new Map();
    if (x.length !== y.length) console.log(`${path} @${vw}: element count differs ${x.length} vs ${y.length}`);
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i].tag !== y[i].tag) { console.log(`${path} @${vw}: structure diverges at ${i}`); break; }
      const diffs = PROPS.filter((p, k) => x[i].s[k] !== y[i].s[k] && !(p === "width" || p === "height"));
      if (diffs.length === 0) continue;
      const key = `${x[i].cls.slice(0, 60)} → ${diffs.join(",")}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (shown++ < 3) console.log(`${path} @${vw} <${x[i].tag.toLowerCase()}> ${diffs.map((p) => `${p}: ${x[i].s[PROPS.indexOf(p)]} → ${y[i].s[PROPS.indexOf(p)]}`).join("; ")}\n   old: ${x[i].cls.slice(0, 230)}\n   new: ${y[i].cls.slice(0, 230)}`);
    }
    console.log(`${path} @${vw}: ${[...counts.values()].reduce((s, n) => s + n, 0)} differing elements in ${counts.size} patterns`);
  }
  await page.close();
}
await browser.close();

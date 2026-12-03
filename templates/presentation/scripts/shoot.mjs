#!/usr/bin/env node
/**
 * shoot.mjs — 按步抽帧，做视觉检查用。
 *
 *   node scripts/shoot.mjs --from 0 --to 3 --times 0.5,3,8 [--out render/qa] [--url …]
 *
 * 对 [--from, --to] 的每个全局步：回到第 0 步 → 按 → 走到那一步 → 从那一步挂载起，
 * 在 --times 列的各个秒数各截一张 1920×1080。同时把页面的 console 警告/报错打出来
 * （缺字、关键词对不上、cue 超出时长都会在这里现形）。
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const URL_ = process.env.PRESENTATION_URL || "http://localhost:5174/";

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] != null ? argv[i + 1] : def;
};
const from = Number(opt("from", 0));
const to = Number(opt("to", from));
const times = opt("times", "0.5,3,8").split(",").map(Number);
// --rel 0.15,0.55,0.92：按每步时长的比例取帧（给了它就不看 --times）
const rel = opt("rel", "").split(",").filter(Boolean).map(Number);
const DURS = (() => {
  // 全局步 → 音频秒数：audio-segments.json 的顺序 + public/audio/index.json 的时长
  try {
    const segs = JSON.parse(readFileSync(path.join(ROOT, "audio-segments.json"), "utf8"));
    const idx = JSON.parse(readFileSync(path.join(ROOT, "public", "audio", "index.json"), "utf8"));
    return segs.map((s) => (idx[`${s.chapter}/${s.step}`] || {}).dur || 0);
  } catch { return []; }
})();
const verbose = argv.includes("--verbose");
const OUT = path.resolve(ROOT, opt("out", "render/qa"));

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") logs.push(`[${m.type()}] ${m.text()}`); });
page.on("pageerror", (e) => logs.push(`[pageerror] ${e}`));

await page.goto(URL_, { waitUntil: "networkidle" });
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bootReady === true || !!window.__bootError, null, { timeout: 120000 });
const bootErr = await page.evaluate(() => window.__bootError || null);
if (bootErr) { console.error("✗ 启动失败：", bootErr); await browser.close(); process.exit(1); }
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

const n = Number(await page.evaluate(() => window.__totalSteps || 0));
console.log(`▸ 共 ${n} 步`);

let cursor = 0; // 当前所在的步（从第 0 步开始）
for (let s = from; s <= Math.min(to, n - 1); s++) {
  while (cursor < s) { await page.keyboard.press("ArrowRight"); cursor++; }
  await page.waitForTimeout(60);
  const info = await page.evaluate(() => {
    const cv = document.querySelector("canvas.clip-canvas");
    return cv
      ? `${cv.dataset.grammar} dur=${cv.dataset.dur} exact=${cv.dataset.exact} unresolved=${cv.dataset.unresolved} dropped=${cv.dataset.dropped}`
      : "react";
  });
  const shots = rel.length ? rel.map((r) => Math.max(0.3, +(DURS[s] * r).toFixed(1))) : times;
  const t0 = Date.now();
  for (const t of shots) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await page.waitForTimeout(wait);
    const f = path.join(OUT, `s${String(s).padStart(2, "0")}_t${t.toFixed(1)}.png`);
    await page.screenshot({ path: f });
  }
  console.log(`  step ${s}  ${info}${info === "react" ? ` dur=${DURS[s] || "?"}` : ""}${verbose && shots.length ? "  @" + shots.join("/") : ""}`);
  if (verbose) {
    const cues = await page.evaluate(() => { const cv = document.querySelector("canvas.clip-canvas"); return cv ? cv.dataset.cues || "" : ""; });
    if (cues) console.log(`          ${cues}`);
  }
}
if (logs.length) {
  console.log("▸ 页面日志：");
  for (const l of [...new Set(logs)]) console.log("   ", l.slice(0, 300));
} else console.log("✓ 页面无警告/报错");
await browser.close();

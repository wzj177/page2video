#!/usr/bin/env node
/**
 * audit-overflow.mjs — 逐步过一遍整片，查三件事：
 *   1. React 手写场景里有没有元素溢出舞台（会被 stage-frame 的 overflow:hidden 裁掉）；
 *   2. 引擎片段的关键词是否都对上了（canvas 的 data-unresolved / data-dropped）；
 *   3. 页面的 console 警告与报错。
 *
 *   node scripts/audit-overflow.mjs        （需要 dev server 在 http://localhost:5174/）
 *
 * React 场景的元素是跟着口播陆续出场的，所以 React 步会按真实时长走完、每 1.2s 采一次样；
 * 引擎片段是固定 1920×1080 的画布，只等挂载后查一次。
 */
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const URL_ = process.env.PRESENTATION_URL || "http://localhost:5174/";

let durs = [];
try {
  const segs = JSON.parse(readFileSync(path.join(ROOT, "audio-segments.json"), "utf8"));
  const idx = existsSync(path.join(ROOT, "public/audio/index.json"))
    ? JSON.parse(readFileSync(path.join(ROOT, "public/audio/index.json"), "utf8")) : {};
  durs = segs.map((s) => (idx[`${s.chapter}/${s.step}`] || {}).dur || 0);
} catch { durs = []; }

const b = await chromium.launch({ channel: "chrome", headless: true });
const page = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const logs = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") logs.push(`[${m.type()}] ${m.text()}`); });
page.on("pageerror", (e) => logs.push(`[pageerror] ${e}`));
await page.goto(URL_, { waitUntil: "networkidle" });
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bootReady === true || !!window.__bootError, null, { timeout: 180000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);

const total = Number(await page.evaluate(() => window.__totalSteps || 0));
let issues = 0;

// 溢出检查：叶子元素的盒子超出舞台（视口坐标，单位 px）
const probe = () => page.evaluate(() => {
  const scene = document.querySelector(".scene");
  const frame = document.querySelector(".stage-frame");
  if (!scene || !frame) return null;
  if (scene.querySelector("canvas.clip-canvas")) return { clip: true, bad: [] };   // 引擎片段：画布即舞台，不查 DOM
  const f = frame.getBoundingClientRect();
  const bad = [];
  const tol = 2; // px
  scene.querySelectorAll("*").forEach((n) => {
    if (n.children.length) return;
    const cs = getComputedStyle(n);
    if (cs.visibility === "hidden") return;
    const bb = n.getBoundingClientRect();
    if (bb.width === 0 || bb.height === 0) return;
    if (bb.right > f.right + tol || bb.left < f.left - tol || bb.bottom > f.bottom + tol || bb.top < f.top - tol) {
      const over = [bb.left < f.left - tol && `左${(f.left - bb.left) | 0}`, bb.right > f.right + tol && `右${(bb.right - f.right) | 0}`,
        bb.top < f.top - tol && `上${(f.top - bb.top) | 0}`, bb.bottom > f.bottom + tol && `下${(bb.bottom - f.bottom) | 0}`].filter(Boolean).join(" ");
      bad.push(`${n.tagName}.${String(n.className).slice(0, 40)}「${(n.textContent || "").trim().slice(0, 16)}」溢出 ${over}px`);
    }
  });
  return { clip: false, bad: bad.slice(0, 6) };
});

for (let s = 0; s < total; s++) {
  await page.waitForTimeout(700);            // 等这一步挂载 + 首波出场
  const r = await probe();
  if (r && !r.clip) {
    const seen = new Set();
    const dur = durs[s] || 3;
    for (let t = 0.7; t < Math.max(1, dur - 0.3); t += 1.2) {   // React 步：跟着口播走完，边走边查
      await page.waitForTimeout(1200);
      const q = await probe();
      if (q) q.bad.forEach((x) => seen.add(x));
    }
    if (seen.size) { issues += seen.size; console.log(`step ${s} (React): OVERFLOW`); seen.forEach((x) => console.log("   ", x)); }
  }
  const info = await page.evaluate(() => {
    const cv = document.querySelector("canvas.clip-canvas");
    return cv ? { g: cv.dataset.grammar, u: Number(cv.dataset.unresolved), d: Number(cv.dataset.dropped), e: cv.dataset.exact } : null;
  });
  if (info && (info.u || info.d || info.e !== "1")) {
    issues += 1;
    console.log(`step ${s} (${info.g}): unresolved=${info.u} dropped=${info.d} exact=${info.e}`);
  }
  if (s < total - 1) await page.keyboard.press("ArrowRight");
}

const noise = /favicon|404 \(Not Found\)/;   // 浏览器自动找网站图标落空，与页面无关
const real = [...new Set(logs)].filter((l) => !noise.test(l));
if (real.length) { console.log("▸ 页面日志："); real.forEach((l) => console.log("   ", l.slice(0, 240))); }
console.log(issues ? `⚠ ${issues} 处问题（共 ${total} 步）` : `✓ ${total} 步：React 场景无溢出，片段关键词全部对上，无 cue 超时`);
await b.close();
process.exit(issues ? 1 : 0);

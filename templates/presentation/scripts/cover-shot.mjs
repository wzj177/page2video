#!/usr/bin/env node
/**
 * cover-shot.mjs — 从演示页面截取封面：跳到 ?cover=1 的第 0 步（x_cover 封面卡），
 * 等元素落位后把 .stage-frame 区域截成 render/cover.png（1920×1080）。
 *
 *   node scripts/cover-shot.mjs [--at 5.5] [--out render/cover.png]
 *   （需要 dev server 在 http://localhost:5174/）
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] != null ? argv[i + 1] : d; };
const AT = Number(opt("at", "5.5"));
const OUT = path.resolve(ROOT, opt("out", "render/cover.png"));
const BASE = (process.env.PRESENTATION_URL || "http://localhost:5174/").split("?")[0];
const URL_ = BASE + "?cover=1";

mkdirSync(path.dirname(OUT), { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 2080, height: 1280 }, deviceScaleFactor: 1 });   // 舞台 1:1（useStageScale 需要留边）
page.on("pageerror", (e) => console.warn("[pageerror]", String(e).slice(0, 200)));
await page.goto(URL_, { waitUntil: "networkidle" });
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => window.__bootReady === true || !!window.__bootError, null, { timeout: 180000 });
const bootErr = await page.evaluate(() => window.__bootError || null);
if (bootErr) { console.error("✗ 启动失败：", bootErr); await browser.close(); process.exit(1); }
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
// 等封面元素落位（__sceneT0 是这一步动画时钟的起点）
const wait = await page.evaluate((at) => Math.max(0, at * 1000 - (performance.now() - (window.__sceneT0 ?? performance.now()))), AT);
await page.waitForTimeout(wait);
const frame = await page.$(".stage-frame");
const box = await frame.boundingBox();
if (Math.round(box.width) !== 1920 || Math.round(box.height) !== 1080) { console.error(`✗ 舞台不是 1920×1080（${box.width}×${box.height}），视口不够大`); await browser.close(); process.exit(1); }
await page.screenshot({ path: OUT, clip: { x: box.x, y: box.y, width: 1920, height: 1080 } });
console.log(`✓ ${OUT}（${box.width | 0}×${box.height | 0}，定格于 ${AT}s）`);
await browser.close();

#!/usr/bin/env node
/**
 * render-cover.mjs — 把 render/cover.html 截成 1920×1080 cover.png。
 * 用系统 Chrome(channel)，无头。
 */
import { chromium } from "playwright";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const HTML = path.join(ROOT, "render", "cover.html");
const OUT = path.join(ROOT, "render", "cover.png");

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
});
await page.goto("file://" + HTML, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);           // 字体渲染兜底
await page.screenshot({ path: OUT, type: "png", omitBackground: false });
await browser.close();
console.log(`✓ ${OUT}`);

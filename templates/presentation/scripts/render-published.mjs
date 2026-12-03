#!/usr/bin/env node
/**
 * render-published.mjs — 一键出「发布版」：
 *   封面段（cover.png，2.5s，静音）+ 正片（ep-<num>.mp4 砍掉开头的加载/静音前导 + 尾部淡出）
 *   → render/EP<num>-final.mp4
 *
 * 片头裁多少：render-video.mjs 会把「内容起点」记在 render/content-start.txt（毫秒），
 * 这里直接读，留 LEAD_KEEP 秒空场当呼吸。没有这个文件时退回环境变量 LEAD_TRIM。
 * （EP27 及以前要靠静音检测手调 2.7–5.7 秒，现在不用了。）
 *
 * 用法:
 *   node scripts/render-published.mjs [正片.mp4] [封面.png]
 *   默认正片/封面名取自 ep.json，可用位置参数覆盖
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RENDER = path.join(ROOT, "render");

const EP = JSON.parse(readFileSync(path.join(ROOT, "ep.json"), "utf8"));
const VIDEO = process.argv[2] || path.join(RENDER, `ep-${EP.num}.mp4`);
const COVER = process.argv[3] || path.join(RENDER, "cover.png");
const OUT = path.join(RENDER, `EP${EP.num}-final.mp4`);
const COVER_DUR = 2.5;     // 封面段秒数
const LEAD_KEEP = 0.3;     // 内容起点之前留的空场（秒）
const FADE_OUT = 1.0;      // 尾部淡出秒数
const FPS = 30;

const START_FILE = path.join(RENDER, "content-start.txt");
let LEAD_TRIM = parseFloat(process.env.LEAD_TRIM || "4.5");
let leadSource = `环境变量/默认 ${LEAD_TRIM}s`;
if (process.env.LEAD_TRIM == null && existsSync(START_FILE)) {
  const ms = parseFloat(readFileSync(START_FILE, "utf8").trim());
  if (Number.isFinite(ms) && ms > 0) {
    LEAD_TRIM = Math.max(0, ms / 1000 - LEAD_KEEP);
    leadSource = `content-start.txt（内容起点 ${(ms / 1000).toFixed(2)}s − 留白 ${LEAD_KEEP}s）`;
  }
}

const tmp = (n) => path.join(RENDER, n);
const ff = (args) => execFileSync("ffmpeg", ["-y", ...args], { stdio: "inherit" });
const dur = (f) => parseFloat(
  execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", f], { encoding: "utf8" }).trim()
);

for (const f of [VIDEO, COVER]) {
  if (!existsSync(f)) { console.error(`✗ 找不到 ${f}`); process.exit(1); }
}

const vDur = dur(VIDEO);
const bodyDur = vDur - LEAD_TRIM;
if (bodyDur <= FADE_OUT + 1) { console.error(`✗ 裁完只剩 ${bodyDur.toFixed(1)}s，LEAD_TRIM 不对`); process.exit(1); }
console.log(`▸ 正片 ${vDur.toFixed(1)}s → 砍 ${LEAD_TRIM.toFixed(2)}s（${leadSource}）→ body ${bodyDur.toFixed(1)}s`);
console.log(`▸ 封面段 ${COVER_DUR}s · 尾部淡出 ${FADE_OUT}s · ${FPS}fps`);

const ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const AENC = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];

// 1. 正片砍开头 + 尾部淡出 → _body.mp4
ff([
  "-ss", String(LEAD_TRIM), "-i", VIDEO,
  "-vf", `fade=t=out:st=${(bodyDur - FADE_OUT).toFixed(2)}:d=${FADE_OUT}`,
  ...ENC, ...AENC,
  tmp("_body.mp4"),
]);

// 2. 封面段（带静音轨，编码与 body 一致 → concat 可 copy）
ff([
  "-loop", "1", "-i", COVER, "-t", String(COVER_DUR),
  "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-shortest",
  ...ENC, ...AENC,
  tmp("_cseg.mp4"),
]);

// 3. concat
const list = tmp("_list.txt");
writeFileSync(list, `file '_cseg.mp4'\nfile '_body.mp4'\n`);
ff(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", tmp("_final.mp4")]);

// 4. 核查音频 + 改名输出
const aDur = dur(tmp("_final.mp4"));
ff(["-i", tmp("_final.mp4"), "-af", "volumedetect", "-vn", "-f", "null", "-"]);  // 打印音量
rmSync(OUT, { force: true });
renameSync(tmp("_final.mp4"), OUT);
for (const x of ["_body.mp4", "_cseg.mp4", "_list.txt"]) rmSync(tmp(x), { force: true });

console.log(`\n✓ ${OUT}  (${aDur.toFixed(1)}s)`);

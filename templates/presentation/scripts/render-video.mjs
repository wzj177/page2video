#!/usr/bin/env node
/**
 * render-video.mjs — 把演示渲染成 mp4（无 OBS、无麦克风）。
 *
 * 为什么不用 Playwright 自带的录屏：它是「来一帧记一帧、按固定 25fps 计时」，画面帧供给
 * 不到 25fps 时视频时间轴就走得比真实时间慢。EP27 画面基本静止没事；这一集是持续动画，
 * 试录 75 秒就比音轨短了 4.7 秒，放到 13 分钟会漂约 50 秒。
 *
 * 所以这里自己出帧，并且两类画面分开处理：
 *   · 引擎片段（35 步）：画面是时间的纯函数 → 逐帧确定性渲染。第 n 帧固定画在音频时间轴的
 *     第 (n+0.5)/30 秒上（页面里 window.__clipFrame(τ)），既平滑又绝对同步，不依赖实时性能。
 *     这部分是纯 CPU 活，开 PRESENTATION_WORKERS 个页面并行渲（默认 3）。
 *   · 拼贴（y2，4 步）和 React 手写场景（4 步）→ 实时抓帧，但每一帧记下它对应的页面时钟，
 *     再重排到同一张 30fps 网格上（取「不晚于该帧时刻的最近一次抓帧」）。这一步怕别的进程
 *     抢 CPU 掉帧，所以等片段全部渲完后，由单个页面顺序做。
 *
 * 每步单独编码成 render/seg/NN.mp4，最后按顺序拼接、混入音轨 → render/ep-<num>.mp4。
 * 已经渲好且帧数、分辨率都对的片段会跳过，中断了直接重跑即可续上。
 *
 *   node scripts/render-video.mjs                               # 全片
 *   PRESENTATION_MAX_STEPS=5 node scripts/render-video.mjs      # 只录前 5 步，出 render/_test-ep<num>.mp4
 *   PRESENTATION_WORKERS=3 node scripts/render-video.mjs        # 并行页面数
 *   PRESENTATION_FORCE=1 node scripts/render-video.mjs          # 忽略已有片段，全部重渲
 *
 * 运行前先起 dev server：npx vite --port 5174 --strictPort
 */
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");                 // presentation/
const AUDIO_DIR = path.join(ROOT, "public", "audio");
const RENDER_DIR = path.join(ROOT, "render");
const SEG_DIR = path.join(RENDER_DIR, "seg");
const URL = process.env.PRESENTATION_URL || "http://localhost:5174/?render=1";

const FPS = 30;
const TAIL_S = 1.2;          // 末步之后定格（致谢卡多停一会儿，发布脚本再做淡出）
const MAX_STEPS = Number(process.env.PRESENTATION_MAX_STEPS || 0);
const FORCE = process.env.PRESENTATION_FORCE === "1";
const WORKERS = Math.max(1, Math.min(6, Number(process.env.PRESENTATION_WORKERS || 3)));
// PRESENTATION_ONLY=12,13,14：只渲这些步号（从 0 起；调试用），分段不齐就不拼接
const ONLY = process.env.PRESENTATION_ONLY ? new Set(process.env.PRESENTATION_ONLY.split(",").map(Number)) : null;
// 一个页面挂掉（崩溃/被导航走）后，换一个新页面重试同一步的次数
const RETRIES = 2;
const EP = JSON.parse(readFileSync(path.join(ROOT, "ep.json"), "utf8"));
const OUT_NAME = MAX_STEPS ? `_test-ep${EP.num}.mp4` : `ep-${EP.num}.mp4`;

// 浏览器出的 JPEG 是 BT.601 全范围；转成 H.264 常用的 BT.709 有限范围，颜色才不偏
const JPEG_IN = "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p";
const CAP = { format: "jpeg", quality: 92, optimizeForSpeed: true };

const allSegments = JSON.parse(readFileSync(path.join(ROOT, "audio-segments.json"), "utf8"));
const segments = MAX_STEPS ? allSegments.slice(0, MAX_STEPS) : allSegments;

const durOf = (rel) => parseFloat(execFileSync("ffprobe", [
  "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path.join(AUDIO_DIR, rel),
], { encoding: "utf8" }).trim());
const durs = segments.map((s) => durOf(s.audio));
const totalAudio = durs.reduce((a, b) => a + b, 0);
const tailFrames = Math.round(TAIL_S * FPS);
console.log(`▸ ${segments.length} 步 / 音频总长 ${totalAudio.toFixed(1)}s (${(totalAudio / 60).toFixed(1)}min) · ${WORKERS} 路并行${MAX_STEPS ? " · 试录" : ""}`);

// 帧网格：第 i 步占 [bounds[i], bounds[i+1]) 帧（末步再多 tailFrames 帧定格）。
// 边界按累计时长取整，所以每一步的误差不超过半帧，且不会累积
const bounds = [0];
let acc = 0;
for (const d of durs) { acc += d; bounds.push(Math.round(acc * FPS)); }
const frameRange = (i) => [bounds[i], bounds[i + 1] + (i === segments.length - 1 ? tailFrames : 0)];
const totalFrames = bounds[segments.length] + tailFrames;

mkdirSync(SEG_DIR, { recursive: true });

// ── ffmpeg：吃 JPEG 帧序列，出一段 H.264 ───────────────────────────
const spawnEncoder = (out) => {
  const ff = spawn("ffmpeg", [
    "-y", "-v", "error",
    "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-vf", JPEG_IN,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-g", "60", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    out,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  // 错误监听只挂一次（每帧都挂会泄漏）；成功退出要兑现，失败/异常退出要拒绝
  ff.done = new Promise((resolve, reject) => {
    ff.once("error", reject);
    ff.once("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`ffmpeg 异常退出（code=${code} signal=${signal}）`))));
  });
  ff.done.catch(() => {});
  return ff;
};
/** 往 ffmpeg 写一帧；管道满了就等 drain */
const put = async (ff, buf) => {
  if (!ff.stdin.write(buf)) await new Promise((resolve) => ff.stdin.once("drain", resolve));
};
const finish = async (ff) => { ff.stdin.end(); await ff.done; };

/** 一个片段文件的 { frames, w, h }；文件不存在或损坏（截断/无 moov）返回 null */
const probeSeg = (file) => {
  if (!existsSync(file)) return null;
  try {
    const out = execFileSync("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0",
      "-show_entries", "stream=nb_read_packets,width,height", "-of", "default=nw=1", file], { encoding: "utf8" });
    const kv = Object.fromEntries(out.trim().split("\n").map((l) => l.split("=")));
    const frames = Number(kv.nb_read_packets), w = Number(kv.width), h = Number(kv.height);
    if (!Number.isFinite(frames) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
    return { frames, w, h };
  } catch { return null; }   // 被强杀留下的半截文件：ffprobe 会失败，当作不存在，重渲
};

// ── 浏览器 ──────────────────────────────────────────────────────────
const browser = await chromium.launch({ channel: "chrome", headless: true });
const pageErrors = [];
const pageEvents = [];   // 崩溃 / 导航 / console.error，带时间；渲染中途页面没了时靠它定位原因

async function openWorker(id) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const cdp = await page.context().newCDPSession(page);
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("crash", () => pageEvents.push(`[${id}] 页面崩溃（renderer crash）`));
  page.on("close", () => pageEvents.push(`[${id}] 页面被关闭`));
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) pageEvents.push(`[${id}] 主框架导航 → ${f.url().slice(0, 80)}`); });
  page.on("console", (m) => { if (m.type() === "error") pageEvents.push(`[${id}] console.error: ${m.text().slice(0, 160)}`); });
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bootReady === true || !!window.__bootError, null, { timeout: 180000 });
  const bootErr = await page.evaluate(() => window.__bootError || null);
  if (bootErr) throw new Error(`页面启动失败：${bootErr}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  return { id, page, cdp, cur: 0 };   // 开机后停在第 0 步
}

/** 把工作页面走到第 i 步，等那一步的场景挂载（子组件的 effect 先于 App 记下 __stepKey） */
async function goTo(ctx, i) {
  const key = `${segments[i].chapter}/${segments[i].step}`;
  const keyOf = (k) => `${segments[k].chapter}/${segments[k].step}`;
  if (ctx.cur !== i && keyOf(ctx.cur) === key) ctx.cur = i;   // 清过游标后不知道自己在哪：先对一下号
  const from = ctx.cur;
  if (from !== i) {
    const arrow = i > from ? "ArrowRight" : "ArrowLeft";
    for (let k = 0; k < Math.abs(i - from); k++) await ctx.page.keyboard.press(arrow);
  }
  await ctx.page.waitForFunction((k) => window.__stepKey === k, key, { timeout: 20000 });
  ctx.cur = i;
  await ctx.page.waitForTimeout(60);
}

let doneFrames = 0;
const tAll = Date.now();

/** 渲第 i 步。确定性（引擎片段）或实时抓帧（React）由页面自己报告是哪一种 */
async function renderStep(ctx, i) {
  const seg = segments[i];
  const key = `${seg.chapter}/${seg.step}`;
  const [n0, n1] = frameRange(i);
  const want = n1 - n0;
  const file = path.join(SEG_DIR, `${String(i).padStart(2, "0")}.mp4`);

  await goTo(ctx, i);
  const isClip = await ctx.page.evaluate(() => typeof window.__clipFrame === "function");
  const tStep = Date.now();
  const ff = spawnEncoder(file);

  try {
  if (isClip) {
    for (let n = n0; n < n1; n++) {
      const tau = (Math.min(n, bounds[i + 1] - 1) - n0 + 0.5) / FPS;   // 末步定格：停在最后半帧
      const b64 = await ctx.page.evaluate((t) => window.__clipFrame(t), tau);
      await put(ff, Buffer.from(b64, "base64"));
    }
  } else {
    // React 场景：实时抓帧并记时间戳（相对这一步挂载的时刻）
    const page = ctx.page;
    const a0 = Date.now(), p0 = await page.evaluate(() => performance.now()), b0 = Date.now();
    const clock = { node: (a0 + b0) / 2, page: p0 };
    const sceneT0 = await page.evaluate(() => window.__sceneT0);
    const cap = [];
    const durT = want / FPS;
    for (;;) {
      const a = Date.now();
      const { data } = await ctx.cdp.send("Page.captureScreenshot", CAP);
      const b = Date.now();
      const ts = ((a + b) / 2 - clock.node + clock.page - sceneT0) / 1000;
      cap.push({ ts, buf: Buffer.from(data, "base64") });
      if (ts > durT + 0.2) break;
    }
    let k = 0;
    for (let n = n0; n < n1; n++) {
      const target = (n - n0 + 0.5) / FPS;
      // 取「不晚于该帧时刻（容忍半帧）的最近一次抓帧」；定格段自然停在最后一张
      while (k + 1 < cap.length && cap[k + 1].ts <= target + 1 / (FPS * 2)) k++;
      await put(ff, cap[k].buf);
    }
  }
  await finish(ff);
  } catch (err) {
    // 半截文件删掉，免得续跑时被当成渲好的
    try { ff.stdin.destroy(); } catch {}
    rmSync(file, { force: true });
    const why = pageEvents.splice(0).join("\n  ");
    err.message = `${key} 渲染中途出错：${err.message}\n  页面事件（时间戳 ms）：\n  ${why || "（无崩溃/导航/报错记录）"}`;
    throw err;
  }
  doneFrames += want;
  const got = probeSeg(file);
  if (!got || got.frames !== want || got.w !== 1920 || got.h !== 1080)
    throw new Error(`${key} 渲出来的片段不对：要 ${want} 帧 1920×1080，得到 ${got ? `${got.frames} 帧 ${got.w}×${got.h}` : "空"}`);
  const sec = (Date.now() - tStep) / 1000;
  const eta = ((Date.now() - tAll) / 1000 / doneFrames) * (totalFrames - doneFrames);
  console.log(`  [${ctx.id}] ${String(i + 1).padStart(2)}/${segments.length} ${key.padEnd(12)} ${isClip ? "片段" : "抓帧"} ${String(want).padStart(4)} 帧 ${(want / sec).toFixed(0).padStart(3)} 帧/s${isFinite(eta) && eta > 0 ? `  剩余约 ${(eta / 60).toFixed(1)} 分钟` : ""}`);
}

// 哪些步需要渲（已有的合格片段跳过）
const todo = [];
for (let i = 0; i < segments.length; i++) {
  if (FORCE) { todo.push(i); continue; }
  const [n0, n1] = frameRange(i);
  const p = probeSeg(path.join(SEG_DIR, `${String(i).padStart(2, "0")}.mp4`));
  if (p && p.frames === n1 - n0 && p.w === 1920 && p.h === 1080) doneFrames += n1 - n0;
  else todo.push(i);
}

// 第 1 阶段：先在一个页面上把每一步是「片段」还是「React」认一遍，片段并行渲
const scout = await openWorker(0);
const kinds = [];
for (let i = 0; i < segments.length; i++) {
  await goTo(scout, i);
  kinds[i] = await scout.page.evaluate(() => typeof window.__clipFrame === "function");
}
await scout.page.close();

const onlyTodo = ONLY ? todo.filter((i) => ONLY.has(i)) : todo;
const clipTodo = onlyTodo.filter((i) => kinds[i]);
const reactTodo = onlyTodo.filter((i) => !kinds[i]);
let qi = 0;
await Promise.all(Array.from({ length: Math.min(WORKERS, clipTodo.length) }, async (_, w) => {
  let ctx = await openWorker(w);
  for (;;) {
    const i = clipTodo[qi++];
    if (i == null) break;
    // 页面若在中途崩了/被导航走，换个新页面把这一步重做（最多 RETRIES 次）
    for (let attempt = 0; ; attempt++) {
      try { await renderStep(ctx, i); break; } catch (err) {
        const alive = !ctx.page.isClosed() && (await ctx.page.evaluate(() => typeof window.__stepKey).catch(() => null)) !== null;
        if (attempt >= RETRIES || alive) throw err;
        console.log(`  [${w}] ${String(i + 1).padStart(2)}/${segments.length} ${err.message.split("\n")[0]}\n          → 换新页面重试（第 ${attempt + 1} 次）`);
        await ctx.page.close().catch(() => {});
        ctx = await openWorker(w);
      }
    }
  }
  await ctx.page.close();
}));

// 第 2 阶段：React 场景单独用实时抓帧（别的页面都关了，不抢 CPU）
if (reactTodo.length) {
  let ctx = await openWorker(0);
  for (const i of reactTodo) {
    try { await renderStep(ctx, i); } catch (err) {
      await ctx.page.close().catch(() => {});
      ctx = await openWorker(0);
      await renderStep(ctx, i);
    }
  }
  await ctx.page.close();
}
await browser.close();
if (pageErrors.length) console.warn(`⚠ 页面报错 ${pageErrors.length} 条：\n  ${pageErrors.join("\n  ")}`);

// ── 拼接 + 混音 ───────────────────────────────────────────────────
const missing = segments.map((_, i) => path.join(SEG_DIR, `${String(i).padStart(2, "0")}.mp4`)).filter((f) => !existsSync(f));
if (ONLY && missing.length) { console.log(`\n▸ 只渲了指定步骤；还缺 ${missing.length} 个分段，不拼接。`); process.exit(0); }
if (missing.length) throw new Error(`缺分段：${missing.map((m) => path.basename(m)).join(", ")}`);
const vList = path.join(SEG_DIR, "_video.txt");
writeFileSync(vList, segments.map((_, i) => `file '${String(i).padStart(2, "0")}.mp4'`).join("\n") + "\n");
const aList = path.join(SEG_DIR, "_audio.txt");
writeFileSync(aList, segments.map((s) => `file '${path.join(AUDIO_DIR, s.audio)}'`).join("\n") + "\n");

const out = path.join(RENDER_DIR, OUT_NAME);
execFileSync("ffmpeg", [
  "-y", "-v", "error",
  "-f", "concat", "-safe", "0", "-i", vList,
  "-f", "concat", "-safe", "0", "-i", aList,
  "-map", "0:v:0", "-map", "1:a:0",
  "-c:v", "copy",
  "-af", "apad",                      // 音轨补到和视频一样长（末尾有定格）
  "-c:a", "aac", "-b:a", "192k",
  "-t", (totalFrames / FPS).toFixed(4),
  "-movflags", "+faststart",
  out,
], { stdio: "inherit" });
rmSync(vList, { force: true });
rmSync(aList, { force: true });

const vDur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", out], { encoding: "utf8" }).trim());
// 画面从第 0 帧就是第 1 步，没有加载态要裁；写个 300 让 render-published.mjs 的「留白 0.3s」刚好裁 0
if (!MAX_STEPS) writeFileSync(path.join(RENDER_DIR, "content-start.txt"), "300");
console.log(`\n✓ 成片:${out}  (${vDur.toFixed(2)}s = 音轨 ${totalAudio.toFixed(2)}s + 定格 ${TAIL_S}s，共 ${totalFrames} 帧 @${FPS})`);

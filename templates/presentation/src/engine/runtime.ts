/**
 * runtime.ts — huashu-art-motion 引擎的页面内运行时。
 *
 * 对应 skill 的 `engine/clip.js` 里的 boot()：加载 vendor 在 public/engine/ 下的
 * 库脚本与字体 → 载入某个语法 → 把一份 spec 变成 `draw(c, t)`。
 *
 * 和 clip.js 的三点差别：
 *   1. 画布由调用方（React）提供，不认 #c；
 *   2. 不改 location、不用同步 XHR，脚本用 <script src> 按序注入；
 *   3. 时长可以在运行时给（跟每一步的真实音频长度对齐），spec.duration 只是兜底。
 *
 * 语法是纯函数：draw 只依赖 t，没有内部状态；但 init(ctx) 会把版面算进语法模块的
 * 闭包变量里，所以同一时刻只能有一个片段「持有」一个语法——步进器一步只挂一个
 * 场景，正好满足。
 */

export interface ClipCue {
  /** 秒。缺省 = 0（由 cues.ts 把关键词解析成 at 之后才会到这里）。 */
  at?: number;
  kind: string;
  text?: string;
  sub?: string;
  data?: Record<string, unknown>;
  image?: string;
  dur?: number;
}

export interface ClipSafe {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  fill?: string;
}

export interface ClipSpec {
  grammar: string;
  /** 兜底时长（秒）。运行时优先用这一步的音频长度。 */
  duration: number;
  fps?: number;
  width?: number;
  height?: number;
  safe?: ClipSafe;
  alpha?: boolean;
  data?: Record<string, unknown>;
  theme?: Record<string, unknown>;
  cues: ClipCue[];
}

export interface ClipCtx {
  spec: ClipSpec;
  data: Record<string, unknown>;
  theme: Record<string, unknown>;
  cues: ClipCue[];
  W: number;
  H: number;
  FPS: number;
  u: number;
  portrait: boolean;
  alpha: boolean;
  IMG: Record<string, HTMLImageElement>;
  dur: number;
  safe: Required<Pick<ClipSafe, "top" | "bottom" | "left" | "right">>;
  box: { x: number; y: number; w: number; h: number };
  of: (...kinds: string[]) => ClipCue[];
  lt: (t: number, at: number) => number;
  p: (t: number, at: number, d: number) => number;
}

export interface Grammar {
  fonts?: string[];
  safe?: boolean;
  init?(ctx: ClipCtx): void;
  draw(c: CanvasRenderingContext2D, t: number, ctx: ClipCtx): void;
}

interface EngineGlobals {
  FONT_FACES?: { family: string; url: string; desc?: FontFaceDescriptors }[];
  CLIP: Record<string, unknown>;
  CLIPS: Record<string, Grammar>;
  // 库本身是 JS，这里只声明运行时用到的入口
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  U: any;
}

const BASE = `${import.meta.env.BASE_URL}engine/`;

/** 与 clip.html 的 <script> 顺序一致（后者依赖前者） */
const LIBS = [
  "fonts", "util", "paint", "kit", "motion", "camera",
  "diagram", "typo", "chart", "ui", "collage", "toon",
];

/** 只加载引擎库和语法实际用到的字体家族（省启动时间） */
const FAMILIES = new Set([
  "PuHui-Medium", "PuHui-Bold", "PuHui-Heavy", "PuHui-Black",
  "LXGWWenKai-500", "Inter", "RobotoCondensed",
  "CMU-rm", "CMU-it", "EBGaramond-400i", "EBGaramond-400",
  "NotoSansSC", "NotoSerifSC",
]);

const g = () => window as unknown as EngineGlobals;

// ── 给语法文件用的小工具（与 clip.js 的 window.CLIP 同义） ──────────────
// 片内时间：cue 在 at 这一帧第一次可见
const lt = (t: number, at: number, fps: number) => t - at + 1 / fps;
// 进度：从 at 起 dur 秒走完 0→1（at 这一帧已经 >0）
const p = (t: number, at: number, d: number, fps: number) =>
  g().U.clamp(lt(t, at, fps) / d);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
// 等比放进框里（contain，不裁）
const fit = (iw: number, ih: number, bx: number, by: number, bw: number, bh: number) => {
  const s = Math.min(bw / iw, bh / ih);
  const w = iw * s, h = ih * s;
  return { x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h, s };
};
// 归一化矩形 [x,y,w,h]（0..1，相对图片）→ 画面矩形
const sub = (r: number[], box: { x: number; y: number; w: number; h: number }) => ({
  x: box.x + r[0]! * box.w,
  y: box.y + r[1]! * box.h,
  w: r[2]! * box.w,
  h: r[3]! * box.h,
});

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`engine: 脚本加载失败 ${src}`));
    document.head.appendChild(s);
  });
}

async function loadScriptOnce(src: string, bucket: Set<string>): Promise<void> {
  if (bucket.has(src)) return;
  bucket.add(src);
  await injectScript(src);
}

const loadedScripts = new Set<string>();
let enginePromise: Promise<void> | null = null;

/** 加载引擎库 + 字体。幂等。 */
export function ensureEngine(): Promise<void> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    g().CLIPS = g().CLIPS || {};
    g().CLIP = g().CLIP || { lt, p, fit, sub };
    for (const lib of LIBS) await loadScriptOnce(`${BASE}lib/${lib}.js`, loadedScripts);

    // 字体：fonts.js 里的 url 是相对 engine 根的，这里改成绝对路径，并只留用到的家族
    const faces = (g().FONT_FACES || []).filter((f) => FAMILIES.has(f.family));
    if (faces.length === 0) throw new Error("engine: fonts.js 没有注册任何字体");
    for (const f of faces) f.url = BASE + f.url;
    await Promise.all(
      faces.map(async (f) => {
        const ff = new FontFace(f.family, `url("${f.url}")`, f.desc || {});
        await ff.load();
        document.fonts.add(ff);
      }),
    );
    await document.fonts.ready;
    await g().U.loadCmaps(faces);
  })();
  return enginePromise;
}

/** 载入一个语法文件。幂等。 */
export function ensureGrammar(name: string): Promise<void> {
  if (!/^[a-z0-9_]+$/.test(name)) return Promise.reject(new Error(`engine: 非法语法名 ${name}`));
  return loadScriptOnce(`${BASE}clips/${name}.js`, loadedScripts);
}

/** 预载过的图片。createClip 直接复用这些元素，不依赖「缓存命中时同步完成」。 */
const imageCache = new Map<string, HTMLImageElement>();

/** 预载图片（y2 等语法的 image cue 用），之后 createClip 可以同步完成。 */
export function preloadImage(src: string): Promise<void> {
  if (imageCache.has(src)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => { imageCache.set(src, im); resolve(); };
    im.onerror = () => reject(new Error(`engine: 图片加载失败 ${src}`));
    im.src = src;
  });
}

export interface Clip {
  ctx: ClipCtx;
  /** 画第 t 秒那一帧。t 会被夹在 [0, dur]。 */
  draw(t: number): void;
  dur: number;
  /** 被丢掉的 cue（at 超出时长）——给审计用 */
  dropped: ClipCue[];
}

/**
 * 把一份 spec 绑定到画布上。要求 ensureEngine() + ensureGrammar() 已完成；
 * 有 image 时对应图片已在浏览器缓存里（否则第一次 init 时 IMG 里没有它）。
 */
export function createClip(canvas: HTMLCanvasElement, spec: ClipSpec, duration?: number): Clip {
  const G = g().CLIPS[spec.grammar];
  if (!G || typeof G.draw !== "function")
    throw new Error(`engine: 语法 ${spec.grammar} 还没载入（没注册 CLIPS['${spec.grammar}']）`);

  const W = spec.width || 1920, H = spec.height || 1080, FPS = spec.fps || 30;
  const dur = duration && duration > 0 ? duration : spec.duration;
  if (!(dur > 0)) throw new Error("engine: 片段时长必须 > 0");
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  g().U.setStage(W, H);

  const IMG: Record<string, HTMLImageElement> = {};
  const urls = new Set<string>();
  for (const q of spec.cues) if (q.image) urls.add(q.image);
  const di = (spec.data || {}).image;
  if (typeof di === "string") urls.add(di);
  for (const u of urls) {
    const im = imageCache.get(u);
    if (!im) throw new Error(`engine: 图片还没预载，无法同步建片段：${u}`);
    IMG[u] = im;
  }

  // 先按 at 排序（同时刻保持书写顺序），再丢掉超出时长的
  type Indexed = ClipCue & { i: number; at: number };
  const indexed: Indexed[] = spec.cues.map((q, i) => ({
    ...q, i, at: Number.isFinite(q.at) ? (q.at as number) : 0,
  }));
  indexed.sort((a, b) => a.at - b.at || a.i - b.i);
  const dropped: ClipCue[] = [];
  const cues: ClipCue[] = indexed.filter((q) => {
    if (q.at <= dur + 1e-9) return true;
    dropped.push(q);
    return false;
  });
  // number 的说明字段各语法各认各的（t2/t3 认 text，y5 认 sub）：统一成别名
  for (const q of cues)
    if (q.kind === "number") {
      const cap = q.text ?? q.sub ?? (q.data && (q.data.text as string | undefined));
      if (cap != null) { q.text = cap; q.sub = cap; }
    }

  const safe = { top: 0, bottom: 0, left: 0, right: 0, ...(spec.safe || {}) };
  const ctx: ClipCtx = {
    spec, data: spec.data || {}, theme: spec.theme || {}, cues, W, H, FPS,
    u: Math.min(W, H) / 1080, portrait: H > W, alpha: !!spec.alpha, IMG, dur,
    safe,
    box: { x: safe.left, y: safe.top, w: W - safe.left - safe.right, h: H - safe.top - safe.bottom },
    of: (...kinds: string[]) => cues.filter((q) => kinds.includes(q.kind)),
    lt: (t, at) => lt(t, at, FPS),
    p: (t, at, d) => p(t, at, d, FPS),
  };

  // 缺字检查：spec 里的字缺字形只警告（会回退系统字体，换台机器会变样）
  const txt = cues.map((q) => [q.text, q.sub, q.data && (q.data.text as string | undefined)].filter(Boolean).join("")).join("") + JSON.stringify(spec.data || {});
  for (const fam of G.fonts || []) {
    const miss = g().U.missingGlyphs(fam, [...txt].filter((ch: string) => ch.codePointAt(0)! >= 0x2e80).join(""));
    if (miss.length) console.warn(`字体「${fam}」缺字：${miss.join("")}（会回退系统字体）`);
  }
  if (spec.safe && (safe.top || safe.bottom || safe.left || safe.right) && !G.safe)
    console.warn(`语法 ${spec.grammar} 没接 safe，spec.safe 被忽略`);
  for (const q of dropped) console.warn(`cue ${q.kind} at=${q.at} 超出片段时长 ${dur.toFixed(2)}s，看不到，已丢掉`);

  if (G.init) G.init(ctx);

  // safe.fill：让开的边涂成这个色；透明模式下不涂
  const sf = spec.safe?.fill;
  const band = sf && !spec.alpha
    ? (cc: CanvasRenderingContext2D) => {
        cc.fillStyle = sf;
        if (safe.top) cc.fillRect(0, 0, W, safe.top);
        if (safe.bottom) cc.fillRect(0, H - safe.bottom, W, safe.bottom);
        if (safe.left) cc.fillRect(0, 0, safe.left, H);
        if (safe.right) cc.fillRect(W - safe.right, 0, safe.right, H);
      }
    : null;

  const c = canvas.getContext("2d");
  if (!c) throw new Error("engine: 拿不到 2d 上下文");

  return {
    ctx,
    dur,
    dropped,
    draw(t: number) {
      const tt = Math.max(0, Math.min(dur, t));
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, W, H);
      c.save();
      G.draw(c, tt, ctx);
      c.restore();
      if (band) band(c);
    },
  };
}

export { clamp01 };

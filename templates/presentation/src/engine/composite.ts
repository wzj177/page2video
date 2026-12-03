/**
 * composite.ts — 把一个引擎片段在时刻 τ 的那一帧，合成为整幅 1920×1080 的 JPEG。
 *
 * 给 scripts/render-video.mjs 做确定性渲染用：片段是时间的纯函数，所以可以按
 * 「第 n 帧画在音频时间轴的第 (n+0.5)/30 秒」逐帧出图，不依赖实时性能，也不会漂移。
 *
 * 合成要与 React 实际渲染出来的那一帧一致（React 手写场景仍是实时截图）：
 *   壳色底 → 舞台纸面（带投影）→ 片段画布缩放进舞台 → 纸面颗粒（multiply）。
 * 舞台的位置和缩放直接量 DOM 上的 .stage-frame，不另写一套几何。
 *
 * 逐帧渲染时每一帧都要合成整幅，所以不动的东西（壳、投影、颗粒）只画一次，
 * 存成两张底图，之后每帧只做「贴底图 → 画片段 → 叠颗粒」。
 */
import type { Clip } from "./runtime";

declare global {
  interface Window {
    /** 录制模式下由 scripts/render-video.mjs 逐帧调用：画片段在 τ 秒那一帧并合成整幅，返回 JPEG base64 */
    __clipFrame?: (tau: number) => string;
    /** 当前这一步挂载时页面时钟的读数（performance.now），实时抓帧时用来对时间戳 */
    __sceneT0?: number;
    /** 当前在第几步："章节id/步号"（步号从 1 起），渲染脚本据此确认场景已挂载 */
    __stepKey?: string;
  }
}

let off: HTMLCanvasElement | null = null;      // 整幅合成的离屏画布
let base: HTMLCanvasElement | null = null;     // 静态底图：壳 + 舞台投影 + 纸面
let grainLayer: HTMLCanvasElement | null = null; // 只铺在舞台范围内的颗粒层（透明度已烘进去）
let stage = { left: 0, top: 0, width: 0, height: 0 };
let grain: CanvasPattern | null = null;

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** 从 tokens.css 的 --surface-pattern 里取出颗粒图的 data URL，做成 canvas pattern。幂等。 */
export async function preloadGrain(): Promise<void> {
  if (grain) return;
  const raw = cssVar("--surface-pattern");
  const m = /url\(["']?(.*?)["']?\)\s*$/.exec(raw);
  if (!m) return;
  const url = m[1]!.replace(/^['"]|["']$/g, "");
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("纸面颗粒图加载失败"));
    im.src = url;
  });
  const c = canvas(1, 1).getContext("2d");
  if (c) grain = c.createPattern(img, "repeat");
}

/** 量一次舞台在视口里的位置，画出两张静态底图。视口固定 1920×1080。 */
let grainBlend: GlobalCompositeOperation = "multiply";

function buildStatics(): void {
  grainBlend = /screen|overlay|lighten/.test(cssVar("--surface-pattern-blend") || "") ? "screen" : "multiply";
  const frame = document.querySelector(".stage-frame");
  if (!frame) throw new Error("composite: 找不到 .stage-frame");
  const r = frame.getBoundingClientRect();
  stage = { left: r.left, top: r.top, width: r.width, height: r.height };

  base = canvas(1920, 1080);
  const g = base.getContext("2d");
  if (!g) throw new Error("composite: 拿不到 2d 上下文");
  g.fillStyle = cssVar("--shell") || "#d8cfb8";
  g.fillRect(0, 0, 1920, 1080);
  // 舞台纸面 + 投影（对应 tokens.css 的 --shadow-stage）
  g.save();
  g.shadowColor = "rgba(40, 30, 15, 0.35)";
  g.shadowBlur = 160;
  g.shadowOffsetY = 60;
  g.fillStyle = getComputedStyle(frame).getPropertyValue("--surface").trim() || "#efe7d6";
  g.fillRect(r.left, r.top, r.width, r.height);
  g.restore();
  g.strokeStyle = "rgba(0, 0, 0, 0.04)";
  g.lineWidth = 1;
  g.strokeRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1);

  grainLayer = canvas(1920, 1080);
  const q = grainLayer.getContext("2d");
  if (q && grain) {
    // 透明度直接烘进这一层（Clip.css 里 .clip-grain 是 0.22），逐帧只贴一次图
    const blend = /screen|overlay|lighten/.test(cssVar("--surface-pattern-blend") || "") ? "screen" : "multiply";
    q.globalAlpha = blend === "screen" ? 0.10 : 0.22;
    q.fillStyle = grain;
    q.translate(r.left, r.top);
    q.fillRect(0, 0, r.width, r.height);
  }
}

/**
 * 画片段在 τ 秒的那一帧并合成整幅画面。
 * @returns JPEG 的 base64（不含 data URL 前缀）
 */
export function compositeFrame(live: HTMLCanvasElement, clip: Clip, tau: number): string {
  if (!base || !grainLayer) buildStatics();
  if (!off) off = canvas(1920, 1080);
  const g = off.getContext("2d");
  if (!g) throw new Error("composite: 拿不到 2d 上下文");

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;

  // 壳 + 舞台 + 投影
  g.drawImage(base!, 0, 0);

  // 片段：先画进它自己的画布，再缩放进舞台（与 CSS transform: scale 同几何）
  clip.draw(tau);
  g.imageSmoothingQuality = "high";
  g.drawImage(live, stage.left, stage.top, stage.width, stage.height);

  // 颗粒（混合方式随主题：夜空 screen / 纸面 multiply，已在构建颗粒层时烘入透明度）
  g.globalCompositeOperation = grainBlend;
  g.drawImage(grainLayer!, 0, 0);
  g.globalCompositeOperation = "source-over";

  const url = off.toDataURL("image/jpeg", 0.92);
  return url.slice(url.indexOf(",") + 1);
}

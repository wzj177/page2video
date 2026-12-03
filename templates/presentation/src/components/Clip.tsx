/**
 * Clip.tsx — 用 huashu-art-motion 引擎画的「动画段」，是分镜的主要画法。
 *
 * 一步一个片段：挂载那一刻开始计时，每帧调 draw(t)。时长 = 这一步 mp3 的长度
 * （没合成时按兜底时长或字数估），最后一帧停住等下一步。语法是纯函数，画面
 * 只取决于 t，所以录制和预览看到的是同一串帧。
 *
 * 分镜里的 cue 写成 on: "关键词"，这里拿口播和词级时间戳把它换算成秒。
 * 解析结果挂在 <canvas data-*> 上，scripts/audit-overflow.mjs 会收集。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { resolveSpec, resolveTimes } from "../engine/cues";
import type { AuthorSpec } from "../engine/cues";
import { useStep, type ChapterScenes } from "../engine/StepAudio";
import { createClip } from "../engine/runtime";
import { compositeFrame } from "../engine/composite";
import "./Clip.css";

const SLASH = /^\//;
/** ?render=1：录制模式。片段不再自己跑实时循环，由 scripts/render-video.mjs 逐帧调 window.__clipFrame */
const RENDER_MODE = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("render") === "1";
/** ?cover=1：封面模式。该步若声明了 coverClip，则改渲封面片段（x_cover），用于截取 cover.png */
const COVER_MODE = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cover") === "1";
/**
 * 录制时改走「实时抓帧」的语法。拼贴（y2）逐帧走渲染管道只有约 1 帧/秒——页面里合成一帧
 * 其实只要 13ms，慢在页面之外，没有继续查；它在页面里是 60fps、抓帧约 22fps，
 * 和 React 手写场景走同一条路（带时间戳抓帧再重排到 30fps 网格）。
 */
const CAPTURE_GRAMMARS = new Set(["y2_vox"]);

function asset(p: string): string {
  // 分镜里的图片路径相对站点根（"/img/x.png"）；预览和录制都走同一个 BASE_URL
  return SLASH.test(p) ? `${import.meta.env.BASE_URL}${p.slice(1)}` : p;
}

/** 把分镜里的图片路径按站点 BASE_URL 展开（spec 里的 image 字段） */
function absolutize(scenes: ChapterScenes | undefined): ChapterScenes | undefined {
  if (!scenes) return undefined;
  const out: ChapterScenes = {};
  for (const k of Object.keys(scenes)) {
    const sc = scenes[Number(k)];
    if (!sc) continue;
    const entry: { clip?: AuthorSpec; coverClip?: AuthorSpec } = {};
    for (const key of ["clip", "coverClip"] as const) {
      const clip = sc[key];
      if (clip) entry[key] = { ...clip, cues: clip.cues.map((q) => (q.image ? { ...q, image: asset(q.image) } : q)) };
    }
    out[Number(k)] = entry;
  }
  return out;
}

export function ClipStep({ step: stepProp }: { step?: number } = {}) {
  const ctx = useStep();
  const { chapterId, narration, audio, scenes } = ctx;
  // 不传就读当前步
  const step = stepProp ?? ctx.step;
  const ref = useRef<HTMLCanvasElement | null>(null);
  const scenesAbs = useMemo(() => absolutize(scenes), [scenes]);
  const author = (COVER_MODE && scenesAbs?.[step]?.coverClip) || scenesAbs?.[step]?.clip;
  const key = author ? JSON.stringify(author) : "";

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !author) return;
    const { spec, exact, unresolved } = resolveSpec(author, narration, audio);
    if (!exact) console.warn(`[${chapterId}/${step + 1}] 没有词级时间，cue 按字数比例估`);
    if (unresolved.length) console.warn(`[${chapterId}/${step + 1}] 关键词在口播里找不到：${unresolved.join("、")}`);
    const clip = createClip(cv, spec, audio?.dur);

    cv.dataset.grammar = spec.grammar;
    cv.dataset.dur = clip.dur.toFixed(2);
    cv.dataset.exact = exact ? "1" : "0";
    cv.dataset.unresolved = String(unresolved.length);
    cv.dataset.dropped = String(clip.dropped.length);
    // 解析后的 cue 时间点（秒），审计脚本打印出来核对关键词对位
    cv.dataset.cues = spec.cues.map((c) => `${c.kind}@${(c.at ?? 0).toFixed(1)}`).join(" ");

    window.__sceneT0 = performance.now();

    if (RENDER_MODE && !CAPTURE_GRAMMARS.has(spec.grammar)) {
      // 录制：片段是时间的纯函数，渲染脚本按音频时间轴逐帧来取
      window.__clipFrame = (tau: number) => compositeFrame(cv, clip, tau);
      return () => { delete window.__clipFrame; };
    }

    const t0 = performance.now();
    let raf = 0;
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      clip.draw(t);
      if (t < clip.dur) raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [key, step, narration, audio, chapterId]);

  return (
    <div className="clip-wrap">
      <canvas ref={ref} className="clip-canvas" width={1920} height={1080} />
      <div className="clip-grain" aria-hidden="true" />
    </div>
  );
}

export type CueKey = string | { on: string; lead?: number; nth?: number };

/**
 * React 手写场景用的关键词开关：返回一组布尔值，口播念到对应关键词后变 true。
 * 给元素加 class / 切 style，配 CSS transition 就是跟着口播出场的动画。
 */
export function useCues(keys: CueKey[]): boolean[] {
  const { narration, audio } = useStep();
  // keys 每次渲染都是新数组，依赖用它的内容签名
  const sig = JSON.stringify(keys);
  const times = useMemo(
    () => resolveTimes(keys.map((k) => (typeof k === "string" ? { on: k } : k)), narration, audio),
    [sig, narration, audio],
  );
  const [hit, setHit] = useState(0);

  useEffect(() => {
    const t0 = performance.now();
    window.__sceneT0 = t0;   // 实时抓帧时给渲染脚本对时间戳用
    let raf = 0;
    let cur = -1;
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      const n = times.filter((x) => x <= t).length;
      if (n !== cur) { cur = n; setHit(n); }
      if (n < times.length) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [times]);

  return times.map((_, i) => i < hit);
}

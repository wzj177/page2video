/**
 * cues.ts — 把「挂在口播关键词上」的 cue 解析成绝对秒数。
 *
 * 写分镜时不写死时间，写 on: "关键词"。TTS 合成时会顺手导出每个词的起止时间
 * （scripts/tts-edge.py → public/audio/index.json），这里拿它把关键词换成 at。
 * 没有词级时间（还没合成、或边界文本和口播对不上）时，按字数比例估。
 *
 * 对位口径：
 *   · 归一化只留汉字与 ASCII 字母数字（小写），空白、标点、符号全部去掉——
 *     这样「turn/end」「agent loop」「--patch」这类关键词不怕符号被念成什么；
 *   · 关键词默认从上一个 cue 的关键词之后开始找（分镜和口播同序），
 *     要回头引用就用 nth 指定第几次出现；
 *   · lead：在解析出的时刻上再加减秒数（白板要早开笔就填负数）。
 */
import type { ClipCue, ClipSpec } from "./runtime";

/** 分镜里的一条 cue：on（关键词）或 at（绝对秒）二选一 */
export interface AuthorCue extends ClipCue {
  /** 关键词：这一帧落在口播念到这个词的时候（与 at 二选一） */
  on?: string;
  /** 在解析出的时刻上再推后多少秒（可为负） */
  lead?: number;
  /** 关键词出现多次时取第几次（从 0 起）。不给 = 接着上一个 cue 往后找 */
  nth?: number;
}

export type AuthorSpec = Omit<ClipSpec, "cues" | "duration"> & {
  /** 兜底时长（秒），只在拿不到音频长度时使用 */
  duration?: number;
  cues: AuthorCue[];
};

/** 词级边界：[起始秒, 时长秒, 文本]。与 scripts/tts-edge.py 写进 index.json 的格式一致 */
export type Word = [number, number, string];

export interface StepAudio {
  /** mp3 时长（秒） */
  dur: number;
  /** 词级边界；拿不到就没有这个字段 */
  words?: Word[];
}

/** 归一化：小写，只留汉字与 ASCII 字母数字 */
export function normalize(s: string): string {
  return [...s.toLowerCase()].filter((ch) => /[\u4e00-\u9fff0-9a-z]/.test(ch)).join("");
}

/** 没有词级时间时的口播速度（字/秒），由 EP27 的 18 段音频实测 */
export const FALLBACK_RATE = 5;

/** 估算法：按字数比例摊到整段时长上 */
export function estimateDuration(text: string): number {
  return normalize(text).length / FALLBACK_RATE;
}

interface Timeline {
  /** 每个归一化字符的起始秒 */
  starts: number[];
  /** 每个归一化字符的时长（秒），用于在词内插值 */
  lens: number[];
  exact: boolean;
}

/**
 * 给一段口播建时间轴：第 i 个归一化字符什么时候念到。
 * 词级边界拼起来必须和归一化后的口播逐字相等，否则视为不可信，退回比例估算。
 */
export function buildTimeline(text: string, audio?: StepAudio): Timeline {
  const n = normalize(text);
  const dur = audio?.dur ?? estimateDuration(text);
  if (audio?.words?.length) {
    const starts: number[] = [], lens: number[] = [];
    let ok = true, k = 0;
    for (const [t, d, w] of audio.words) {
      const wn = normalize(w);
      if (!wn) continue;
      if (n.slice(k, k + wn.length) !== wn) { ok = false; break; }
      for (let j = 0; j < wn.length; j++) { starts.push(t + (d * j) / wn.length); lens.push(d / wn.length); }
      k += wn.length;
    }
    if (ok && k === n.length) return { starts, lens, exact: true };
  }
  // 比例估算：开头留 0.3s 起播，结尾留 0.4s 余韵
  const span = Math.max(0.5, dur - 0.7);
  return {
    starts: Array.from({ length: n.length }, (_, i) => 0.3 + (span * i) / Math.max(1, n.length - 1)),
    lens: Array.from({ length: n.length }, () => span / Math.max(1, n.length - 1)),
    exact: false,
  };
}

export interface ResolvedCue extends ClipCue {
  /** 没对上关键词（口播里找不到）时为 true——审计脚本会收集 */
  unresolved?: boolean;
}

/**
 * 把一份分镜 spec 的 cue 全部解析成绝对秒数。
 * @returns 解析后的 spec；duration 取音频长度（没有就按字数估）
 */
export function resolveSpec(
  spec: AuthorSpec,
  text: string,
  audio?: StepAudio,
): { spec: ClipSpec; exact: boolean; unresolved: string[] } {
  const tl = buildTimeline(text, audio);
  const n = normalize(text);
  const unresolved: string[] = [];
  let cursor = 0; // 下一个关键词从归一化口播的这个位置开始找

  const cues: ResolvedCue[] = spec.cues.map((q) => {
    const { on, lead = 0, nth, ...rest } = q;
    if (!on) return { ...rest, at: rest.at ?? 0 };
    const key = normalize(on);
    let idx = nth != null ? -1 : n.indexOf(key, cursor);
    if (nth != null) {
      idx = -1;
      for (let from = 0, k = 0; k <= nth; k++) {
        idx = n.indexOf(key, from);
        if (idx < 0) break;
        from = idx + 1;
      }
    }
    if (idx < 0 || tl.starts[idx] == null) {
      // 找不到：退回上一个 cue 的位置（保证分镜顺序不乱），并记下来
      unresolved.push(on);
      const i = Math.min(cursor, Math.max(0, tl.starts.length - 1));
      return { ...rest, at: Math.max(0, (tl.starts[i] ?? 0) + lead), unresolved: true };
    }
    cursor = idx + key.length;
    return { ...rest, at: Math.max(0, tl.starts[idx]! + lead) };
  });

  const duration = audio?.dur ?? spec.duration ?? estimateDuration(text);
  return { spec: { ...spec, duration, cues }, exact: tl.exact, unresolved };
}

/** 给 React 场景用：一组关键词各自对应的秒数（从这一步开始算） */
export function resolveTimes(
  keys: { on: string; lead?: number; nth?: number }[],
  text: string,
  audio?: StepAudio,
): number[] {
  const { spec } = resolveSpec({ grammar: "", duration: 0, cues: keys.map((k) => ({ kind: "x", ...k })) }, text, audio);
  return spec.cues.map((c) => c.at ?? 0);
}

/**
 * StepAudio.tsx — 当前这一步的上下文：哪一章、第几步、口播全文、它的音频、分镜。
 *
 * App 在启动时把 audio/index.json 读进来（每步 mp3 的时长 + 词级边界），
 * 场景组件通过 useStep() 拿到，用来把「挂在关键词上」的 cue 解析成秒数。
 */
import { createContext, useContext } from "react";
import type { AuthorSpec } from "./cues";
import type { StepAudio } from "./cues";

export interface ChapterScenes {
  /** 步序号 → 分镜 spec（关键词式 cue） */
  /** coverClip：?cover=1 时同一步改渲的封面片段（x_cover），见 references/cover-and-title.md */
  [step: number]: { clip?: AuthorSpec; coverClip?: AuthorSpec };
}

export interface StepContextValue {
  chapterId: string;
  /** 步序号，从 0 起 */
  step: number;
  /** 这一步的口播全文 */
  narration: string;
  /** 这一步的音频信息；还没合成时为 undefined */
  audio: StepAudio | undefined;
  /** 当前章节的分镜表 */
  scenes: ChapterScenes | undefined;
}

export const StepContext = createContext<StepContextValue>({
  chapterId: "", step: 0, narration: "", audio: undefined, scenes: undefined,
});

export function useStep(): StepContextValue {
  return useContext(StepContext);
}

export type AudioIndex = Record<string, StepAudio>;

export async function loadAudioIndex(): Promise<AudioIndex> {
  const base = import.meta.env.BASE_URL;
  try {
    // 文件不存在时 dev server 会回落成 index.html（200 + HTML），所以不能只看 r.ok
    const r = await fetch(`${base}audio/index.json`, { cache: "no-store" });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return {};
    return (await r.json()) as AudioIndex;
  } catch {
    return {}; // 还没合成：场景会按字数估时长，照样能预览
  }
}

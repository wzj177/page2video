import type { ComponentType } from "react";
import type { ChapterScenes } from "../engine/StepAudio";

export interface ChapterStepProps {
  step: number; // 0..(narrations.length - 1)
}

/**
 * One narration entry — the spoken text for that step.
 *
 * Empty string ("") means "no audio for this step" (e.g. silent transition
 * shot). Auto mode falls back to a short estimate when audio is missing or
 * the text is empty.
 */
export type Narration = string;

export interface ChapterDef {
  id: string;
  title: string;
  /**
   * Per-step narration text. **Length === total steps in this chapter.**
   * This is the single source of truth for step count and audio synthesis.
   */
  narrations: Narration[];
  /**
   * 分镜表：步序号 → 这一步的引擎片段（huashu-art-motion 语法 + 关键词式 cue）。
   * App 启动时据此预载语法和图片；ClipStep 渲染时读取。
   */
  scenes?: ChapterScenes;
  Component: ComponentType<ChapterStepProps>;
}

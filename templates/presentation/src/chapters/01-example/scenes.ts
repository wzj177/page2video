import type { ChapterScenes } from "../../engine/StepAudio";

/** 示例分镜：cue 写 on: "关键词"，由 TTS 词级时间戳解析成秒 */
export const scenes: ChapterScenes = {
  // coverClip：?cover=1 时 step 0 改渲 x_cover 封面卡（node scripts/cover-shot.mjs 截成 render/cover.png）
  0: { clip: {
    grammar: "y5_kinetic_type",
    duration: 12,
    cues: [
      { at: 0, kind: "title", text: "示例", sub: "把这份模板跑通" },
      { on: "关键词", kind: "point", text: "关键词", sub: "念到就出场", data: { label: "01", key: "念到就出场" } },
    ],
    },
    coverClip: { grammar: "x_cover", duration: 6, cues: [], data: {
      kicker: "示例系列 · 第 1 期",
      badge: "EP.1",
      title: "示例标题",
      accent: "示例",
      sub: "把这份模板跑通",
      chips: ["示例章"],
      footer: "EXAMPLE/COVER",
    } },
  },
};

/**
 * export-script.ts — 从工程里的真实数据导出 ../../script.md（口播稿 + 分镜）。
 *
 *   npm run export-script
 *
 * 口播取各章 narrations.ts，画面取 scenes.ts（引擎片段：语法 + cue）。
 * 文档和成片同源，不会出现「稿子一个版本、视频一个版本」。
 */
import { writeFile, readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "..", "script.md");
const EP = JSON.parse(readFileSync(resolve(ROOT, "ep.json"), "utf8"));

const GRAMMAR: Record<string, string> = {
  y5_kinetic_type: "动态文字",
  y3_whiteboard: "白板手绘",
  y1_kurzgesagt: "星图节点",
  y2_vox: "拼贴取证",
  t1_3b1b: "公式推导",
  t2_keynote_ui: "发布会界面",
};
/** React 手写场景：章节 id / 步号 → 一句话 */
const CUSTOM: Record<string, string> = {
  "sponsor/1": "React · 推广结束卡（网址 / 试用额度 / 链接在评论区置顶）",
  "kernel/6": "React · 整条替换把字段刷没了",
  "loop/8": "React · 领取制 claim",
  "outro/1": "React · 下一期预告 + 致谢卡",
};

interface Cue { kind: string; text?: string; sub?: string; on?: string; at?: number; image?: string }
interface Spec { grammar: string; cues: Cue[] }

const registry = await readFile(join(ROOT, "src/registry/chapters.ts"), "utf8");
const ids = [...registry.matchAll(/id:\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const titles = [...registry.matchAll(/title:\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const folders = [...registry.matchAll(/from\s+["']\.\.\/chapters\/([^"'\/]+)\/narrations["']/g)].map((m) => m[1]!);

const fmt = (n: number) => `${n.toFixed(1)}s`;
const lines: string[] = [];
lines.push(`# EP${EP.num} 口播稿 · ${EP.title}`);
lines.push("");
lines.push("> 本文件由 `presentation/scripts/export-script.ts` 从工程数据导出，**不要手改**；改口播请改各章 `narrations.ts`，改画面请改 `scenes.ts`。");
lines.push("> `---` 是 step 边界（一步一个画面）。画面里的「@词」= 该元素在口播念到这个词时出场。");
lines.push("");

let totalChars = 0, totalSteps = 0;
for (let c = 0; c < ids.length; c++) {
  const id = ids[c]!, folder = folders[c]!;
  const nar = (await import(pathToFileURL(join(ROOT, "src/chapters", folder, "narrations.ts")).href)).narrations as string[];
  const scenesFile = join(ROOT, "src/chapters", folder, "scenes.ts");
  const scenes: Record<number, { clip?: Spec }> = existsSync(scenesFile)
    ? (await import(pathToFileURL(scenesFile).href)).scenes
    : {};
  lines.push(`## ${String(c + 1).padStart(2, "0")} ${titles[c]}（${id}，${nar.length} 步）`);
  lines.push("");
  for (let s = 0; s < nar.length; s++) {
    const clip = scenes[s]?.clip;
    const chars = [...nar[s]!].filter((ch) => /[\u4e00-\u9fff0-9a-z]/i.test(ch)).length;
    totalChars += chars; totalSteps++;
    lines.push(`### 步 ${s + 1} · ${clip ? GRAMMAR[clip.grammar] ?? clip.grammar : CUSTOM[`${id}/${s}`] ?? "React"}`);
    lines.push("");
    lines.push(nar[s]!);
    if (clip) {
      lines.push("");
      lines.push("| 画面 | 时机 |");
      lines.push("|---|---|");
      for (const q of clip.cues) {
        const what = [q.text ?? q.sub ?? "", q.image ? `图 ${q.image}` : "", q.kind === "highlight" ? "〔高亮〕" : "", q.kind === "number" ? `〔数字 ${JSON.stringify(q.data ?? {})}〕` : ""].filter(Boolean).join(" · ");
        lines.push(`| ${what || `〔${q.kind}〕`} | ${q.on ? `@「${q.on}」` : `${fmt(q.at ?? 0)}`} |`);
      }
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }
}
lines.splice(4, 0, `> 共 ${totalSteps} 步，口播约 ${totalChars} 字；晓晓实测约 ${Math.round(totalChars / 4.3 / 60 * 10) / 10} 分钟。`);
lines.push("## 发布");
lines.push("");
lines.push("标题、简介、标签、评论区置顶见 [publish.md](publish.md)。");
lines.push("");
await writeFile(OUT, lines.join("\n"), "utf8");
console.log(`✓ ${OUT}  （${totalSteps} 步 / 约 ${totalChars} 字）`);

#!/usr/bin/env node
/**
 * check-jsx.mjs — 用 vite 自带的 oxc 把 src 下所有 .tsx 过一遍解析。
 *
 *   node scripts/check-jsx.mjs
 *
 * tsc 对 JSX 文本里裸露的 `}`、以逗号开头的文本、相邻的顶层元素比较宽容，
 * 但 vite:oxc 会直接报错。EP27 就是 tsc 全过、oxc 三个章节挂掉。所以提交前两个都跑。
 */
import { transformWithOxc } from "vite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");

function walk(dir, out = []) {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, n.name);
    if (n.isDirectory()) walk(f, out);
    else if (f.endsWith(".tsx")) out.push(f);
  }
  return out;
}

let bad = 0;
const files = walk(SRC);
for (const f of files) {
  try {
    await transformWithOxc(readFileSync(f, "utf8"), f, {});
  } catch (e) {
    bad++;
    const msg = String(e.message).replace(/\x1b\[[0-9;]*m/g, "");
    console.log("BAD", path.relative(ROOT, f));
    for (const l of msg.split("\n")) {
      if (l.includes("PARSE_ERROR") || /─\[ src/.test(l)) console.log("   ", l.trim().slice(0, 220));
    }
  }
}
console.log(bad ? `✗ oxc: ${bad}/${files.length} 个文件解析失败` : `✓ oxc: ${files.length} 个 tsx 全部解析通过`);
process.exit(bad ? 1 : 0);

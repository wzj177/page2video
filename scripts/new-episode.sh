#!/usr/bin/env bash
# new-episode.sh — 从模板 scaffold 一集。
# 用法: new-episode.sh <集目录> <期号> ["标题"]
#   产出 <集目录>/presentation/（Vite 工程）+ 同级的文档占位。
#   例: bash new-episode.sh ~/src/page2video/videos/ep-29 29 "解剖 DeepSeek Harness ②"
set -euo pipefail
SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$SELF_DIR/../templates/presentation"
EP_DIR="${1:?用法: new-episode.sh <集目录> <期号> [\"标题\"]}"
NUM="${2:?缺期号}"
TITLE="${3:-}"
[[ -d "$SRC" ]] || { echo "✗ 模板缺失: $SRC" >&2; exit 1; }
[[ -e "$EP_DIR" ]] && { echo "✗ 目标已存在: $EP_DIR" >&2; exit 1; }

mkdir -p "$EP_DIR"
cp -R "$SRC" "$EP_DIR/presentation"
printf '{\n  "num": %s,\n  "slug": "ep-%s",\n  "title": "%s"\n}\n' "$NUM" "$NUM" "$TITLE" > "$EP_DIR/presentation/ep.json"
printf '# EP%s 发布信息\n\n## 标题\n\n（写标题）\n' "$NUM" > "$EP_DIR/publish.md"

echo "✓ 已生成 ${EP_DIR}（EP.${NUM}：${TITLE}）"
cat <<NEXT
下一步（工程在 ${EP_DIR}/presentation）:
  cd "${EP_DIR}/presentation"
  npm install                # 或从上一集 ditto node_modules（快很多）
  npx vite --port 5174 --strictPort &   # 预览 http://localhost:5174 （示例章可以直接播）
  # 1. 写口播: src/chapters/*/narrations.ts（删掉示例章）
  # 2. 写分镜: scenes.ts（cue 用 on: "关键词"）
  # 3. npm run extract-narrations && bash scripts/tts.sh
  # 4. node scripts/audit-overflow.mjs   # 检查对位
  # 5. PRESENTATION_MAX_STEPS=5 node scripts/render-video.mjs   # 先试录!
  # 6. node scripts/render-video.mjs && node scripts/render-cover.mjs && node scripts/render-published.mjs
NEXT

#!/usr/bin/env bash
# tts.sh — 用 edge-tts 启动器自带的解释器跑 tts-edge.py。
# edge_tts 装在哪个 python 里取决于当初怎么装的（pipx / ~/.local/bin），
# 这里从 edge-tts 这个启动脚本的 shebang 读出来，不把路径写死。
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN="$(command -v edge-tts || true)"
[[ -z "$BIN" && -x "$HOME/.local/bin/edge-tts" ]] && BIN="$HOME/.local/bin/edge-tts"
[[ -z "$BIN" ]] && { echo "✗ 找不到 edge-tts" >&2; exit 1; }
PY="$(head -1 "$BIN" | sed 's/^#!//')"
[[ -x "$PY" ]] || { echo "✗ edge-tts 的解释器不存在：$PY" >&2; exit 1; }
exec "$PY" "$SCRIPT_DIR/tts-edge.py" "$@"

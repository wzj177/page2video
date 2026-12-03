#!/usr/bin/env bash
tts_check() {
  command -v edge-tts >/dev/null 2>&1 || [[ -x "$HOME/.local/bin/edge-tts" ]] || { echo "✗ edge-tts 未找到" >&2; return 1; }
}
tts_synthesize() {
  local text="$1" out="$2" voice="${3:-zh-CN-YunxiNeural}"
  local bin="edge-tts"; command -v edge-tts >/dev/null 2>&1 || bin="$HOME/.local/bin/edge-tts"
  local attempt=0 pid w sz
  while [[ $attempt -lt 4 ]]; do
    rm -f "$out"
    "$bin" --text "$text" --voice "$voice" --write-media "$out" >/dev/null 2>&1 &
    pid=$!; w=0
    while kill -0 "$pid" 2>/dev/null; do
      [[ $w -ge 20 ]] && { kill -9 "$pid" 2>/dev/null; break; }
      sleep 1; w=$((w+1))
    done
    wait "$pid" 2>/dev/null || true
    sz=$(stat -f%z "$out" 2>/dev/null || echo 0)
    [[ "$sz" -gt 1000 ]] && return 0
    attempt=$((attempt+1)); sleep $((attempt*2))
  done
  rm -f "$out"; return 1
}

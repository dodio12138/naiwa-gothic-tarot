#!/bin/bash
# 奶蛙一键启动器（macOS：在 Finder 里双击）
# 依次拉起 Ollama、本地 AI 接口（ai/runtime/server.py）、网站（Vite），再打开浏览器。
# 关掉这个终端窗口或按 Ctrl+C，会一并停掉它自己启动的进程；本来就在跑的 Ollama / 接口 / 网站不动。
# 没装 Ollama 或没导入模型也能用：网站照常打开，只是没有「奶蛙的 AI 解读」那一段。

cd "$(dirname "$0")" || exit 1

WEB_PORT=5188
AI_PORT="${NAIWA_PORT:-8788}"
MODEL="${NAIWA_MODEL:-naiwa-v4-dpo2:1.7b}"
OLLAMA_URL="http://127.0.0.1:11434"
LOG_DIR="${TMPDIR:-/tmp}/naiwa-launcher"
mkdir -p "$LOG_DIR"
PIDS=""

say()  { printf '\033[33m奶蛙\033[0m  %s\n' "$*"; }
warn() { printf '\033[31m注意\033[0m  %s\n' "$*"; }
up()   { curl -fsS -o /dev/null --max-time 2 "$1" 2>/dev/null; }
wait_up() {   # wait_up <url> <秒数>
  local i=0
  while [ "$i" -lt "$2" ]; do up "$1" && return 0; sleep 1; i=$((i + 1)); done
  return 1
}

cleanup() {
  trap - EXIT INT TERM HUP
  if [ -n "$PIDS" ]; then
    echo
    say "正在停止本次启动的进程……"
    kill $PIDS 2>/dev/null
    sleep 1
    kill -9 $PIDS 2>/dev/null
  fi
  say "已退出。"
  exit 0
}
trap cleanup EXIT INT TERM HUP

# ── 0. 基本环境 ──
if ! command -v npm >/dev/null 2>&1; then
  warn "没找到 Node.js / npm。请先安装 Node 20 以上（https://nodejs.org 或 brew install node），再双击一次。"
  read -r -p "按回车关闭……" _
  exit 1
fi
if [ ! -d node_modules ]; then
  say "第一次运行，安装网站依赖（npm install）……"
  npm install || { warn "npm install 失败，日志见上方。"; read -r -p "按回车关闭……" _; exit 1; }
fi

# ── 1. Ollama ──
AI_OK=1
if up "$OLLAMA_URL/api/tags"; then
  say "Ollama 已经在运行。"
elif command -v ollama >/dev/null 2>&1; then
  say "启动 Ollama……"
  ollama serve >"$LOG_DIR/ollama.log" 2>&1 &
  PIDS="$PIDS $!"
  wait_up "$OLLAMA_URL/api/tags" 20 || { warn "Ollama 没起来，日志：$LOG_DIR/ollama.log"; AI_OK=0; }
else
  warn "没装 Ollama（https://ollama.com），这次没有 AI 解读。"
  AI_OK=0
fi
if [ "$AI_OK" = 1 ] && ! curl -fsS --max-time 3 "$OLLAMA_URL/api/tags" | grep -q "\"$MODEL\""; then
  warn "Ollama 里没有模型 $MODEL，用 ai/train/import_to_ollama.sh 导入后才有 AI 解读。"
fi

# ── 2. AI 接口 ──
if [ "$AI_OK" = 1 ]; then
  if up "http://127.0.0.1:$AI_PORT/api/health"; then
    say "AI 接口已经在运行（端口 $AI_PORT）。"
  elif command -v python3 >/dev/null 2>&1; then
    say "启动 AI 接口（端口 $AI_PORT）……"
    NAIWA_PORT="$AI_PORT" NAIWA_MODEL="$MODEL" python3 ai/runtime/server.py >"$LOG_DIR/ai.log" 2>&1 &
    PIDS="$PIDS $!"
    wait_up "http://127.0.0.1:$AI_PORT/api/health" 15 || warn "AI 接口没起来，日志：$LOG_DIR/ai.log"
  else
    warn "没找到 python3，这次没有 AI 解读。"
  fi
fi

# ── 3. 网站 ──
URL="http://localhost:$WEB_PORT/"
if up "$URL"; then
  say "网站已经在运行。"
else
  say "启动网站……"
  NAIWA_AI_URL="http://127.0.0.1:$AI_PORT" ./node_modules/.bin/vite --port "$WEB_PORT" --strictPort >"$LOG_DIR/web.log" 2>&1 &
  WEB_PID=$!
  PIDS="$PIDS $WEB_PID"
  wait_up "$URL" 30 || { warn "网站没起来，日志：$LOG_DIR/web.log"; tail -20 "$LOG_DIR/web.log"; read -r -p "按回车关闭……" _; exit 1; }
fi

# ── 4. 打开浏览器 ──
say "打开 $URL"
if command -v open >/dev/null 2>&1; then open "$URL"; else xdg-open "$URL" >/dev/null 2>&1 || true; fi
IP=$(ipconfig getifaddr en0 2>/dev/null)
[ -n "$IP" ] && say "同一 Wi-Fi 的手机可访问：http://$IP:$WEB_PORT/"
say "日志在 $LOG_DIR/。关掉这个窗口或按 Ctrl+C 即可全部停止。"

# 前台等着：网站是本次启动的就跟着它，否则一直等到窗口关闭
if [ -n "$WEB_PID" ]; then
  while kill -0 "$WEB_PID" 2>/dev/null; do sleep 2; done
  warn "网站进程退出了，日志：$LOG_DIR/web.log"
else
  while true; do sleep 60; done
fi

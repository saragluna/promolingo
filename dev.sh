#!/usr/bin/env bash
#
# dev.sh - 一键启动 PromoLingo 前后端开发环境
#
#   ./dev.sh
#
# 后端 (server/, Express)  -> http://localhost:3001
# 前端 (web/, Next.js)     -> http://localhost:3000
#
# Ctrl+C 会同时关闭前后端两个进程。

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$ROOT_DIR/server"
WEB_DIR="$ROOT_DIR/web"

# 端口：后端默认 3000 会和 Next.js 冲突，这里把后端放到 3001。
SERVER_PORT="${SERVER_PORT:-3001}"
WEB_PORT="${WEB_PORT:-3000}"

info()  { printf '\033[0;36m[dev]\033[0m %s\n' "$*"; }
warn()  { printf '\033[0;33m[dev]\033[0m %s\n' "$*"; }

# ---- 依赖检查 ----
command -v node >/dev/null 2>&1 || { warn "未找到 node，请先安装 Node.js >= 20"; exit 1; }
command -v npm  >/dev/null 2>&1 || { warn "未找到 npm"; exit 1; }

# ---- 后端 .env ----
if [ ! -f "$SERVER_DIR/.env" ]; then
  if [ -f "$SERVER_DIR/.env.example" ]; then
    warn "server/.env 不存在，已从 .env.example 复制一份。"
    warn "请填入 Azure 相关密钥后，生成海报/翻译等接口才能正常工作。"
    cp "$SERVER_DIR/.env.example" "$SERVER_DIR/.env"
  fi
fi

# ---- 安装依赖（缺 node_modules 时才装）----
install_deps() {
  local dir="$1" name="$2"
  if [ ! -d "$dir/node_modules" ]; then
    info "安装 $name 依赖 ..."
    (cd "$dir" && npm install)
  fi
}
install_deps "$SERVER_DIR" "后端"
install_deps "$WEB_DIR" "前端"

# ---- 进程管理：Ctrl+C 时清理子进程 ----
PIDS=()

# 递归杀掉某个进程及其所有子孙进程（npm -> next-server / node --watch 都是孙子进程）。
kill_tree() {
  local pid="$1" sig="${2:-TERM}"
  # 先杀子进程，再杀自己，避免子进程被 reparent 成孤儿。
  local child
  for child in $(pgrep -P "$pid" 2>/dev/null); do
    kill_tree "$child" "$sig"
  done
  kill "-$sig" "$pid" >/dev/null 2>&1 || true
}

cleanup() {
  # 防止清理过程中再次触发 trap。
  trap - INT TERM EXIT
  info "正在关闭前后端 ..."
  # 第一轮：温和地请求退出（SIGTERM）。
  for pid in "${PIDS[@]:-}"; do
    [ -n "$pid" ] && kill_tree "$pid" TERM
  done
  # 给进程一点时间优雅退出。
  local i
  for i in 1 2 3 4 5 6 7 8 9 10; do
    local alive=0 pid
    for pid in "${PIDS[@]:-}"; do
      [ -n "$pid" ] && kill -0 "$pid" >/dev/null 2>&1 && alive=1
    done
    [ "$alive" -eq 0 ] && break
    sleep 0.3
  done
  # 第二轮：还没退干净的强制 SIGKILL。
  for pid in "${PIDS[@]:-}"; do
    [ -n "$pid" ] && kill_tree "$pid" KILL
  done
  wait 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM EXIT

# ---- 启动后端 ----
info "启动后端 -> http://localhost:$SERVER_PORT"
(cd "$SERVER_DIR" && PORT="$SERVER_PORT" exec npm run dev) &
PIDS+=($!)

# ---- 启动前端 ----
info "启动前端 -> http://localhost:$WEB_PORT"
(cd "$WEB_DIR" && exec npm run dev -- --port "$WEB_PORT") &
PIDS+=($!)

info "两个服务已启动，按 Ctrl+C 停止。"
wait

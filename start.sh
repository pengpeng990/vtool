#!/bin/bash
# vTool 快速启动脚本

cd "$(dirname "$0")"
source "$HOME/.cargo/env" 2>/dev/null

BINARY="src-tauri/target/debug/vtool"
VITE_PORT=5378

# 检查 Vite 是否在运行
if ! lsof -i :$VITE_PORT | grep -q LISTEN 2>/dev/null; then
  echo "启动 Vite dev server..."
  cd vtool-app && npm run dev &
  cd ..
  echo "等待 Vite 就绪..."
  sleep 4
fi

echo "启动 vTool 原生窗口..."
"$BINARY"

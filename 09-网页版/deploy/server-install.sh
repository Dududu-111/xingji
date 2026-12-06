#!/usr/bin/env bash
# 行迹 · 服务器一键安装（Ubuntu 22.04 / 24.04，Debian 12 也可）
#
# 用法（把整个 09-网页版 目录上传或 clone 到服务器后，在这个目录里执行）：
#   sudo bash deploy/server-install.sh
#
# 可选参数：
#   XINGJI_PORT=8787       对外端口，默认 8787
#   XINGJI_AMAP_KEY=xxx    高德 Key（不填就只能用内置地点）
#   XINGJI_LLM_KEY=xxx     大模型 Key（不填就用规则排程）
#
# 装完访问：http://服务器IP:8787
# 日志：journalctl -u xingji -f

set -euo pipefail

APP_DIR=/opt/xingji
PORT="${XINGJI_PORT:-8787}"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 sudo 运行：sudo bash deploy/server-install.sh"
  exit 1
fi

echo "== 1/5 安装 Node.js 20 =="
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed 's/v//;s/\..*//')"
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  apt-get update -qq
  apt-get install -y -qq curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y -qq nodejs
fi
node -v

echo "== 2/5 复制文件到 $APP_DIR =="
mkdir -p "$APP_DIR"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete "$SRC_DIR"/ "$APP_DIR"/
else
  rm -rf "$APP_DIR"/* && cp -r "$SRC_DIR"/* "$APP_DIR"/
fi
cd "$APP_DIR"
mkdir -p server/data

echo "== 3/5 写配置 =="
if [ -f server/.env.local ] && [ -z "${XINGJI_AMAP_KEY:-}" ] && [ -z "${XINGJI_LLM_KEY:-}" ]; then
  echo "  保留已有的 server/.env.local"
else
cat > server/.env.local <<EOF
XJ_HOST=0.0.0.0
XJ_PORT=$PORT
XJ_AMAP_KEY=${XINGJI_AMAP_KEY:-}
XJ_LLM_KEY=${XINGJI_LLM_KEY:-}
XJ_RATE_PLAN=20
EOF
fi
chmod 600 server/.env.local

echo "== 4/5 注册开机自启 =="
cat > /etc/systemd/system/xingji.service <<EOF
[Unit]
Description=Xingji travel planner
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
ExecStart=$(command -v node) server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable xingji >/dev/null
systemctl restart xingji

echo "== 5/5 检查 =="
sleep 2
if curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null; then
  IP=$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
  echo
  echo "装好了。"
  echo "  地址：http://$IP:$PORT"
  echo "  日志：journalctl -u xingji -f"
  echo "  改配置：nano $APP_DIR/server/.env.local && systemctl restart xingji"
  echo
  echo "如果打不开，去云厂商控制台的安全组里放行 TCP $PORT。"
else
  echo "服务没起来，看日志：journalctl -u xingji -n 50 --no-pager"
  exit 1
fi

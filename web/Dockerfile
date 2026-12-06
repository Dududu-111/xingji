FROM node:22-alpine

ENV NODE_ENV=production \
    XJ_HOST=0.0.0.0 \
    XJ_PORT=8080

WORKDIR /app

# 先只拷服务端，npm 层能缓存；这个项目零依赖，所以没有 npm install
COPY server ./server
COPY 404.html index.html app.html privacy.html terms.html manifest.webmanifest sw.js ./
COPY assets ./assets

# 云平台上 uid 会被随机分配，用非 root 跑
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "const p=process.env.XJ_PORT||8080;fetch('http://127.0.0.1:'+p+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]

# 上线手册

这份文档只回答一件事：把这个项目放到公网上，让别人打开链接就能用。

当前形态：**静态前端（index/app/privacy/terms）+ 一个零依赖 Node 服务（server/）**。没有数据库，没有账号系统，行程存在用户浏览器的 localStorage 里。服务端只做三件事：托管静态文件、调高德/DeepSeek/OSRM、把结果算成行程。

---

## 0. 先决定：走哪条路

| | A. 国内云 + 域名备案 | B. 境外 PaaS / 香港节点 | C. 静态托管 + Serverless |
|---|---|---|---|
| 典型平台 | 腾讯云轻量、阿里云 ECS | Zeabur、Railway、Fly.io、Render | Vercel、Cloudflare Workers |
| 国内访问 | 快 | 一般，晚高峰会抖 | Vercel 域名在国内经常打不开 |
| 备案 | 必须（7–20 个工作日） | 不需要 | 不需要 |
| 跑 40 秒的 SSE | 可以 | 可以 | 要改运行时，Workers 有 CPU 时间限制 |
| 月成本 | 服务器 ¥50–100 + 域名 ¥6/月 | $5–10 起 | 免费额度够小流量 |
| 适合 | 正式对外、要稳定 | 先内测、给同学用 | 只放静态页，AI 另找服务 |

**建议：先用 B 上线内测（当天能拿到链接），同时办 A 的备案，备案下来再迁。** 两边都是同一个 Docker 镜像，迁的时候只换服务器。

不建议一上来用 Vercel：这个项目的核心是 `/api/plan` 那条几十秒的流式请求，Vercel 的函数时长和流式行为都要额外适配。

---

## 1. 上线前必须改的（已经改好的打勾）

- [x] 密钥只在服务端：前端拿不到 `XJ_AMAP_KEY` / `XJ_LLM_KEY`
- [x] 限流：每个 IP 每分钟 6 次规划，进程内并发上限 4（`XJ_RATE_PLAN` / `XJ_MAX_CONCURRENT` 可调）
- [x] 健康检查：`/healthz`、`/api/health`
- [x] 安全头：CSP、nosniff、referrer-policy；内联脚本已挪到 `assets/js/boot.js`，CSP 不需要放开 inline
- [x] gzip、静态缓存、SIGTERM 优雅退出
- [x] 请求体上限 200KB、请求超时 180s
- [ ] 隐私页改成线上版：`privacy.html` 现在写的是「页面不发起任何网络请求」，上线后前端会调 `/api/*`，这句必须改
- [ ] 把 `XJ_HOST` 设成 `0.0.0.0`，`XJ_TRUST_PROXY=1`（在反向代理后面时）
- [ ] 关掉 `server/data` 下的本地缓存写盘，或者挂个卷（高德/检索结果有 20 分钟缓存，写的是 JSON 文件）

---

## 2. 方案 B：境外 PaaS，当天上线

以 Zeabur / Railway / Fly.io 任一为例，步骤一样：

1. 把 `web` 单独建一个 Git 仓库（不要把整个课程项目推上去，里面还有旧版 App 和截图）。
2. 仓库根目录放好 `Dockerfile`（已提供），平台会自己识别。
3. 环境变量里填：
   ```
   XJ_HOST=0.0.0.0
   XJ_PORT=8080
   XJ_TRUST_PROXY=1
   XJ_AMAP_KEY=...
   XJ_LLM_KEY=...
   ```
4. 部署完会得到一个 `xxx.zeabur.app` 之类的域名，直接能用，不用备案。
5. 绑定自己的域名时，把 DNS 指到平台给的 CNAME，HTTPS 由平台自动签。

Fly.io 的命令行版：

```bash
fly launch --dockerfile Dockerfile --name xingji
fly secrets set XJ_AMAP_KEY=... XJ_LLM_KEY=...
fly deploy
```

---

## 3. 方案 A：国内云 + 备案

### 3.1 备案（这是唯一慢的一步）

- 买域名（`.com` / `.cn`），域名实名认证。
- 买一台国内云服务器（轻量 2 核 2G 就够，这个服务基本是 IO 等待，不吃 CPU）。
- 在云厂商的「备案」控制台提交：主体信息（身份证、手机号、人脸核验）、网站信息（名称、用途、服务内容）。
- 管局审核一般 7–20 个工作日，期间域名不能对外提供访问。
- 个人备案的网站不能做经营性内容（不能卖东西、不能放广告联盟），行迹这种工具站属于可以的范围。

### 3.2 服务器上跑起来

```bash
# 1) 装 Docker（Ubuntu）
curl -fsSL https://get.docker.com | sh

# 2) 把 web 传上去（本地执行）
scp -r "web" user@server:/opt/xingji

# 3) 写环境变量
cd /opt/xingji
cat > server/.env.local <<'EOF'
XJ_HOST=0.0.0.0
XJ_PORT=8080
XJ_TRUST_PROXY=1
XJ_AMAP_KEY=你的高德 Key
XJ_LLM_KEY=你的模型 Key
EOF

# 4) 构建 + 起
docker build -t xingji:1 .
docker run -d --name xingji --restart unless-stopped \
  --env-file server/.env.local -p 127.0.0.1:8080:8080 xingji:1

# 5) 看一眼
curl -s localhost:8080/healthz
```

### 3.3 反向代理 + 自动 HTTPS（Caddy）

```bash
docker run -d --name caddy --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -v /opt/caddy/Caddyfile:/etc/caddy/Caddyfile \
  -v caddy_data:/data \
  caddy:2
```

`/opt/caddy/Caddyfile`：

```
xingji.example.com {
  encode gzip
  reverse_proxy 127.0.0.1:8080 {
    flush_interval -1
  }
}
```

`flush_interval -1` 是给 SSE 用的，不加的话进度要攒到结束才吐出来。

安全组只开 22 / 80 / 443，8080 不要对公网暴露。

---

## 4. 三个必须知道的合规风险

1. **地图瓦片**：现在前端直接加载 `webrd0{s}.is.autonavi.com` 的高德瓦片。个人学习一般没人管，**对外运营需要高德开放平台的商用授权**。两条路：去高德开放平台申请 Web 端 Key（有免费额度，需实名），或换成 OSM 瓦片（免费，但国内加载慢）。
2. **OSRM 公共实例**：`router.project-osrm.org` 是演示服务，条款里写着不适合生产流量。量小能撑，量大了要自建 OSRM，或改用高德的驾车路径规划 API（有免费配额）。
3. **网页抓取**：`server/providers/websearch.mjs` 是直接抓 Bing 结果页，没有授权。商用建议换成有合同的搜索 API（Serper、Brave、Exa 之类，按次计费），或者干脆只用自己的地点库 + 高德 POI，去掉这一层。

另外：Bing Web Search 官方 API 已经停止对新用户开放，所以「换成官方 Bing」这条路走不通，别在这上面花时间。

---

## 5. 成本

| 项 | 估算 | 说明 |
|---|---|---|
| 服务器 | ¥50–100/月 | 2C2G 轻量，按厂商活动浮动 |
| 域名 | ¥60–80/年 | `.com` |
| 备案 | 免费 | 花钱的是时间 |
| 高德 | 免费额度内 | POI 检索、路径规划都有日配额，超了按次计费 |
| DeepSeek | 每次规划约 ¥0.005–0.03 | 一次规划几千 token，按现价估，以账单为准 |
| OSRM / 天气 / 检索 | ¥0 | 公共实例，量大有风险，见上一节 |

一个宿舍几十个人用，一个月的模型费用通常是个位数到几十块。

---

## 6. 上线后第一周

- 看日志：`docker logs -f xingji`，每个 `/api/*` 请求都有一行「状态码 方法 路径 耗时 IP」，429/503 一多就说明限流太小或有人在刷。
- **不要**用 UptimeRobot 之类的常驻探活：Render 免费实例每月 750 小时，一个每 5 分钟的监控会把它跑成满额，同时消耗 5GB 带宽。演示前自己打开一次预热即可；确实要监控，就改成每天一次、只在大活动前临时开。
- 备份：数据都在用户浏览器里，服务端没有用户数据要备。要备的是 `.env.local` 和地点库 `server/data/*.json`。
- 回滚：镜像打 tag（`xingji:1`、`xingji:2`），出问题 `docker run` 回上一个 tag，30 秒内完成。

---

## 7. 还没做、但上线前建议补的

- **错误兜底**：现在 `/api/plan` 失败时前端只弹一句错误。建议加「不联网也能用内置库排一份」的降级路径（引擎本来就有这个能力，只是 AI 页没接）。
- **用量统计**：不接第三方，自己在服务端记一行「时间 / IP 哈希 / 耗时 / 是否成功」到日志文件，够回答「一天多少人用、失败率多少」。
- **隐私页更新**：见第 1 节最后一条。
- **robots.txt 与 sitemap**：想让搜索引擎收录的话补上；不想被收录就在 `robots.txt` 里 Disallow。


## 进程与限额（v8.6）

- **别用 root 跑**：仓库里带了 `deploy/xingji.service`（User=xingji、ProtectSystem=strict、内存上限 512M、只监听 127.0.0.1）。装法：
  ```bash
  useradd --system --home /opt/xingji --shell /usr/sbin/nologin xingji
  cp deploy/xingji.service /etc/systemd/system/
  systemctl daemon-reload && systemctl enable --now xingji
  ```
- **每日总额度**：`XJ_DAILY_PLANS`（默认 120，全站合计，进程重启归零）。到顶会回 429「今天排得够多了，明天再来」，防止演示站被人刷模型。
- **关页面即停**：浏览器断开后服务端会取消上游请求，日志里出现「客户端断开，已取消」，不会继续烧 token。
- **健康检查只回答进程活着**：`/healthz` 与 `/api/health` 都只回 `{"ok":true}`；上游（高德/模型）是否可用不对外暴露，也不假装健康。

## 密钥轮换（只在怀疑泄露时做）

**不需要定期换。** 三个 Key 都只存在服务端环境变量里，前端代码和仓库里都没有（`.env.local` 从未提交）。只有这几种情况才需要轮换：

- Key 被贴进聊天、截图、issue、公开仓库
- 电脑丢了、借给别人用过、`server/.env.local` 被同步到网盘
- 平台通知异常调用或账单突增
- 换服务商（例如从 DeepSeek 换到别的模型）

平时放着不动是正常的。真要换时按下面五步，全程约 5 分钟，服务不会中断（新旧 Key 可以同时有效）：

1. 去对应平台新建一个 Key，先不要删旧的。
2. Render Dashboard → 服务 → Environment → 改 `XJ_AMAP_KEY` / `XJ_LLM_KEY` / `XJ_LLM_BASE_URL`，保存后会自动重启。
3. 本地跑一次 `npm run server` 和一次 AI 规划，确认新 Key 生效（看日志有没有 `llm.ok`）。
4. 确认没问题后再停用旧 Key。
5. 仓库里永远不要提交 `.env.local`（已在 `.gitignore`）；如果误提交，先撤销 Key 再清历史。

涉及 Key：`XJ_AMAP_KEY`（高德 Web 服务，可换）、`XJ_LLM_KEY`（模型），以及可选的 `XJ_SEARCH_*`（目前不需要）。

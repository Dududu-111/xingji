# 行迹 · 汕大周边行程规划

说一句「南澳两天，喜欢海边和拍照，两个人，人均 400」，它去查真实地点、车程和天气，按片区归天，排出一份能照着走的行程：几点出门、每段路多久、人均多少、赶不赶得上末班车。

不用注册，行程存在你自己的浏览器里。

## 三个版本，按需要选

| 版本 | 能做什么 | 适合 |
|---|---|---|
| 纯前端 | 挑地点、排行程、改时间、预览、导出、打印、分享、离线 | Netlify / Vercel / Cloudflare Pages 免费托管 |
| 前端 + 后端 | 加上「AI 一句话排行程」、任意城市地点、实时车程 | 一台服务器或容器平台 |
| Docker 一体化 | 同上，一个镜像跑起来 | Hugging Face Spaces、Render、自己的 VPS |

前端和后端可以分开放：前端在 Pages，后端在一台小机器，改 `assets/js/config.js` 里的 `XJ_API_BASE` 指过去即可（已带 CORS 白名单）。

## 免费上线（学生可用的几条路）

**只放前端**，三家都给免费子域名，拖拽或连仓库就能部署：

- Netlify：`xxx.netlify.app`
- Vercel：`xxx.vercel.app`
- Cloudflare Pages：`xxx.pages.dev`

这样上线后 AI 按钮会提示「这个版本只放了前端」，其余功能完整。

**要带 AI**，后端得跑在一台能常驻的机器上：

- Hugging Face Spaces（Docker，免费 CPU，给 `xxx.hf.space` 域名，国内访问不稳）
- Render / Koyeb 免费档（会休眠，冷启动慢）
- 学生机（阿里云/腾讯云学生优惠，约 10 元/月；国内主机绑域名要备案，不备案就用 IP + 端口）
- 自己的电脑 + 内网穿透临时演示

注意：上面三家给的是**免费子域名**，不是免费域名。想要 `xingji.com` 这种要自己买（约 40–80 元/年）。

## 功能

- 一句话 AI 排行程：解析需求 → 高德找地点 → 算车程 → 查天气 → 排时间 → 出发前检查
- 也可以不用 AI：19 个内置地点，按片区点选，右侧时刻表实时重排
- 改行程：改几点到、待多久、门票，上移下移，拖到另一天，移出
- 改完先预览：底部预览条写明「改了什么、影响哪一天」，应用后才写库，可撤销
- 自动检查：末班车、换乘次数、预算、每天一顿正餐、收工时间
- 导出：长图 PNG、纯文本、日历 `.ics`、只读分享链接、打印
- 多份行程、备份导入导出、离线可用（Service Worker）、手机适配

## 本地跑

后端（零依赖，Node 22）：

```bash
cp server/.env.example server/.env.local   # 不填也能跑，用内置地点库
node server/index.mjs                       # http://127.0.0.1:8787
```

只预览前端：

```bash
python -m http.server 8080
```

## 目录

```
index.html app.html privacy.html terms.html 404.html   官网与工作台
assets/css  assets/js  assets/img  assets/fonts        前端资源（无框架、无构建）
server/                                                零依赖 Node 服务
  index.mjs        路由、限流、并发、每日额度、静态托管
  planner.mjs      排程：分区、就近排序、2-opt、时间表、检查
  providers/       高德 / OSRM / 中央气象台 / Bing / 大模型
  data/seeds.mjs   19 个内置地点
deploy/            systemd 与安装脚本
Dockerfile         一体化镜像
DEPLOY.md          服务器部署细节
```

## 配置

复制 `server/.env.example` 为 `server/.env.local`。全部可选：

| 变量 | 作用 | 默认 |
|---|---|---|
| `XJ_AMAP_KEY` | 高德 Web 服务 Key，规划内置库以外的城市 | 空（只用内置库） |
| `XJ_LLM_KEY` | 大模型 Key，解析需求、写每天主题 | 空（规则解析） |
| `XJ_LLM_BASE` / `XJ_LLM_MODEL` | 模型地址与名字 | DeepSeek |
| `XJ_PORT` / `XJ_HOST` | 监听 | 8787 / 127.0.0.1 |
| `XJ_RATE_PLAN` | 每 IP 每分钟规划次数 | 6 |
| `XJ_MAX_CONCURRENT` | 同时规划上限 | 4 |
| `XJ_DAILY_PLANS` | 全站每天总额度 | 120 |
| `XJ_TRUST_PROXY` | 在 Nginx/Caddy 后面时打开 | 0 |

## 数据

行程、地点、预算都在浏览器 `localStorage`（键名 `xingji.v2`），不上传服务器。分享链接把整份行程压进地址栏，打开就能看，不经过任何后端。清浏览器数据会一起删，所以「设置」里留了导出备份。

## 已知限制

- 内置地点只覆盖汕大周边的南澳、潮州、汕头老城；别的城市需要配高德 Key
- 车程按平峰估算，票价按单人公交/门票原价，不含堵车与临时封路
- 天气取中央气象台，出发前请再看一眼实时路况
- 分享链接上限约 1800 字符，点位特别多时会提示改用长图

## 说明

课设作品，非商业服务。地图与地点来自高德地图，车程来自 OSRM，天气来自中央气象台，照片来自项目组拍摄与收集；使用前请遵守各自条款。

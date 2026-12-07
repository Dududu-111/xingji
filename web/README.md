# web · 开发说明

线上地址：<https://xingji-2hxb.onrender.com/index.html>

产品介绍、功能、数据来源看根目录的 [README](../README.md)。这里只写怎么改、怎么跑、接口长什么样。

## 快速开始

```bash
cp server/.env.example server/.env.local   # 可选，不填也能跑
node server/index.mjs                       # http://127.0.0.1:8787
```

零依赖，Node 22+。只看前端：`python -m http.server 8080`，此时 `config.js` 需要 `window.XJ_NO_SERVER = true` 才不会一直等接口。

## 目录

```
index.html            官网（单页，锚点分节）
app.html              工作台（hash 路由）
privacy.html / terms.html / 404.html
assets/css/           tokens（变量）→ site（官网）→ app（工作台）→ ai → doc
assets/js/
  boot.js             启动顺序、错误兜底
  config.js           后端地址、是否纯前端
  data.js             内置地点与车程（15 个地点、10 条车程）
  engine.js           排程引擎（纯函数，浏览器和 Node 共用）
  store.js            多行程、草稿、分享编码、localStorage
  site.js             官网交互（点选演示、导航）
  app.js              工作台路由与视图
  ai.js               AI 规划页（SSE 进度、结果、保存）
server/
  index.mjs           HTTP 服务、静态托管、接口、限流、CORS
  planner.mjs         规划流水线（解析 → 找点 → 路径 → 排程 → 检查）
  providers/          高德、OSRM、天气、搜索
  data/seeds.mjs      服务端地点库（21 个，AI 用）
tools/                构建与自检脚本（字体子集、引擎测试、截图）
```

## 工作台路由

`app.html#/...`，全部在前端切换，不刷新：

| 路由 | 页面 |
|---|---|
| `#/plan` | 挑地点 |
| `#/area/:id` | 片区详情 |
| `#/trip` | 行程总览 |
| `#/day/:id` | 单日 |
| `#/trips` | 我的行程 |
| `#/me` | 设置 |
| `#/ai` | AI 规划 |
| `#/export` | 导出分享 |
| `#/s/:payload` | 只读分享 |

## 服务端接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/healthz`、`/api/health` | 健康检查，返回 `{"ok":true}` |
| GET | `/api/search?q=` | 地点检索（高德，缺 Key 时返回内置库） |
| GET | `/api/weather?lat=&lon=` | 天气预报（中央气象台） |
| POST | `/api/plan` | 规划。`Accept: text/event-stream` 时走 SSE 进度，否则一次性返回 |

`POST /api/plan` 请求体：

```json
{
  "brief": "南澳两天，喜欢海边，两个人，人均 400",
  "chips": { "days": 0, "people": 2, "budget": 0, "pacing": "normal" },
  "startISO": "2026-12-07"
}
```

`sse` 事件依次是 `log`、`result`、`done`，出错时 `error`，payload 里带 `code`（`RATE_LIMIT`、`NO_DESTINATION`、`NO_CANDIDATES`、`NO_SCHEDULE`、`CONFIG`）。

限流：每 IP 每分钟 6 次规划（`XJ_RATE_PLAN`），并发 4（`XJ_MAX_CONCURRENT`），全站每日上限 `XJ_DAILY_PLANS`。

## 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `XJ_HOST` | `127.0.0.1` | 线上填 `0.0.0.0` |
| `XJ_PORT` | `8787` | 云平台会注入 `PORT`，优先用它 |
| `XJ_TRUST_PROXY` | `0` | 放在反代后面时填 `1`，才能拿到真实 IP |
| `XJ_AMAP_KEY` | 空 | 配了才能搜内置库以外的城市、用实时驾车 |
| `XJ_LLM_KEY` / `XJ_LLM_BASE` / `XJ_LLM_MODEL` | 空 | 配了用模型解析需求，不配用规则 |
| `XJ_DAILY_PLANS` | `120` | 全站每日规划次数上限 |
| `XJ_RATE_PLAN` | `6` | 单 IP 每分钟规划次数 |
| `XJ_CORS` | 同源 | 前后端分域时列白名单，逗号分隔 |

## 数据模型

一份行程：

```js
{
  id, title, created,
  people, budget, startISO,
  picks: ["qingao", "zongbing"],          // 顺序即列表顺序
  overrides: { qingao: { dur: 120, day: 0, cost: 0, at: "10:15" } },
  custom: { myspot: { name, area, dur, cost, indoor, food, note } },
  ai: { brief, days } | null              // AI 生成时保留原始结果
}
```

- `day` 从 0 开始；`overrides` 只存与默认值不同的字段
- 自定义地点统一进 `custom`，分享和备份都带上
- 分享链接把整份行程压成 base64 放进 `#/s/`，不经过服务器
- 草稿存在 `sessionStorage`，应用后才写 `localStorage`（键 `xingji.v2`）

## 部署

- Render：Root Directory `web`，Build `echo skip`，Start `node server/index.mjs`，环境变量 `XJ_HOST=0.0.0.0`、`XJ_TRUST_PROXY=1`
- 自有服务器：`deploy/server-install.sh` 或 `DEPLOY.md`
- 纯静态：见根 README 的「部署」

## 已知问题

- 前端地点库 15 个，服务端候选库 21 个，多出来的 6 个只会在 AI 结果里出现
- 分享链接长度随地点数增长，40 个以上建议改用导出文件
- 长图与分享页的金额按当前草稿计算，草稿未应用时页面会提示

## 自检

```bash
node tools/test-engine.js      # 排程引擎的固定用例
python tools/shoot.py          # 截图（需要 Playwright）
```

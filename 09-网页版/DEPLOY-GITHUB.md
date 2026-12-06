# 学生版上线方案（0 元或接近 0 元）

目标：让别人点开一个链接就能用，而不是只能在你电脑上 `localhost`。

先说结论：

| 方案 | 花多少钱 | 要多久 | 稳定性 | 适合 |
|---|---|---|---|---|
| **A. Hugging Face Space（Docker）** | 0 元 | 1 小时 | 48 小时没人访问会休眠，冷启动 20–40 秒 | 先拿到链接，发给同学试用 |
| **B. GitHub Pages（前端）+ 免费后端** | 0 元 | 2 小时 | 前端快，后端看用哪家 | 首屏要快、只换后端 |
| **C. Oracle Cloud 永久免费 ARM 机** | 0 元 | 半天（要信用卡验证） | 最稳，4 核 24G，但闲置可能被回收 | 想长期挂着 |
| **D. GitHub Student Pack → DigitalOcean $200** | 0 元（额度内） | 1 天（等审核） | 稳，跟随普通 VPS | 最省心的正规服务器 |
| **E. 阿里云/腾讯云学生机** | ¥9.9–10/月 | 1 小时 | 国内最快 | 想给国内同学用；域名要备案，或者直接用 IP |

我的建议：**先做 A 拿到链接，同时申请 D 的额度，最后再决定要不要备案上国内。** 四条路用的是同一个 Docker 镜像，切换只换服务器。

---

## A. Hugging Face Space（最快，0 元）

HF 的免费 Space 可以跑任意 Docker，给一个 `https://用户名-项目名.hf.space` 的地址，不用信用卡。

1. 注册 huggingface.co，邮箱验证即可。
2. 新建 Space：SDK 选 **Docker**，模板选 **Blank**，可见性选 Public。
3. Space 根目录要有一个 `README.md`，开头的 front matter 告诉它用 Docker、监听哪个端口：

   ```markdown
   ---
   title: 行迹
   emoji: 🧭
   sdk: docker
   app_port: 7860
   ---
   ```

4. 我已经把要推的东西打成一个包：`发布包\xingji-hf-space.zip`（4 MB，含 `server/`、`Dockerfile`、静态页、`assets/`、自动生成的 `README.md`）。把 Space 仓库拉下来，解压进去再推：

   ```powershell
   git clone https://huggingface.co/spaces/你的用户名/xingji
   cd xingji
   Expand-Archive "D:\工作\AI旅游规划项目\发布包\xingji-hf-space.zip" -DestinationPath . -Force
   git add -A
   git commit -m "deploy"
   git push
   ```

   Mac / Git Bash 用 `unzip "…/xingji-hf-space.zip" -d .`。

   **不要**把 `server/.env.local` 一起提交，密钥放下一步的 Secrets 里。

5. 在 Space 的 **Settings → Variables and secrets** 里加：

   | 名称 | 类型 | 值 |
   |---|---|---|
   | `XJ_HOST` | Variable | `0.0.0.0` |
   | `XJ_PORT` | Variable | `7860` |
   | `XJ_AMAP_KEY` | Secret | 你的高德 Key |
   | `XJ_LLM_KEY` | Secret | 你的模型 Key |

   **端口必须是 7860**，这是 HF Space 固定监听的端口；`Dockerfile` 里的健康检查会读 `XJ_PORT`，不用改。

6. 等构建完成，打开 `https://用户名-xingji.hf.space`。

注意两件事：

- 免费 Space 48 小时没有任何访问会休眠，下次打开要等 20–40 秒冷启动。自己先点一下「唤醒」即可。
- 国内访问 `hf.space` 有时慢。给同学用之前自己先测。

---

## B. GitHub Pages（前端）+ 免费后端

前端是纯静态的，可以放 GitHub Pages。后端（`/api/plan`）需要常驻 Node，Pages 跑不了，得另找地方，推荐还是 A 的 Space，或者 C 的 Oracle 机器。

已经准备好的东西：

- `.github/workflows/pages.yml`：push 到 main 时，自动把 `09-网页版` 里的静态文件发到 Pages。
- `assets/js/config.js`：默认空字符串（同源），填后端地址就能跨域。
- 服务端 `XJ_CORS`：只放行你写进去的前端域名。

步骤：

1. 把项目推到 GitHub（新建仓库，`git remote add origin …`，`git push -u origin main`）。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**。
3. 等 Actions 跑完，得到 `https://你的用户名.github.io/仓库名/`。
4. 后端按 A 部署好后，把 Space 地址填进 `assets/js/config.js`：

   ```js
   window.XJ_API_BASE = 'https://用户名-xingji.hf.space';
   ```

5. 后端那边加一个 `XJ_CORS`：

   ```
   XJ_CORS=https://你的用户名.github.io
   ```

   只写域名，不要带路径。多个用逗号分隔。

改完 `config.js` 提交，Pages 会自动重新部署。

---

## C. Oracle Cloud 永久免费 ARM 机

Oracle 的 Always Free 送 4 核 24G ARM 实例，长期不花钱，缺点是要信用卡验证（不扣费）和开机名额经常满。

1. 注册 Oracle Cloud，选一个离国内近的区域（日本大阪、韩国首尔、新加坡）。
2. 创建实例：Shape 选 `VM.Standard.A1.Flex`，4 OCPU / 24GB，系统 Ubuntu 22.04，下载 SSH 私钥。
3. 安全组放行 22 / 80 / 443；系统内 `ufw` 也放行。
4. 按 [DEPLOY.md](DEPLOY.md) 第 3.2 节跑 Docker，用 Caddy 上 HTTPS。没有域名就用免费的 DuckDNS（`xxx.duckdns.org`），Caddy 也能自动签证书。

注意：Oracle 会回收长期闲置的实例，别让它一直空转；跑个小定时任务保活。

---

## D. GitHub Student Developer Pack

学生认证（`education.github.com/pack`，用学信网截图或学生证）通过后，能拿到一堆免费额度。对上线有用的：

| 权益 | 能干什么 | 备注 |
|---|---|---|
| DigitalOcean $200 | 开一台 $6/月 的 Singapore VPS，能跑 30 多个月 | 最实用 |
| Azure $100 + 免费服务 | App Service / VM | 额度用完要自己续 |
| Namecheap 免费域名 + SSL | 省一年域名钱 | 首年免费 |
| JetBrains / Copilot 等 | 开发工具 | 与上线无关 |

额度与规则以 Pack 页面为准，每年会变。

有了 DigitalOcean，就是标准 VPS：按 [DEPLOY.md](DEPLOY.md) 第 3.2 节的命令装 Docker、跑容器、Caddy 反代。新加坡节点国内访问一般能接受。

---

## E. 国内学生机

阿里云「飞天加速」、腾讯云学生机常年 ¥9.9–10/月，1 核 2G，国内访问最快。

- **不想备案**：直接用「IP:端口」访问，能用，但没有 HTTPS，链接也难看。适合小范围内测。
- **想用域名**：必须备案（7–20 个工作日），流程见 [DEPLOY.md](DEPLOY.md) 第 3.1 节。

### 学生机最简操作（不用懂前后端）

买 1 核 2G、Ubuntu 22.04，然后用云控制台的网页终端，三步：

```bash
# 1) 上传发布包 xingji-server.zip 后，解压并进入
sudo apt-get install -y unzip && unzip -o ~/xingji-server.zip -d /opt/xingji-src && cd /opt/xingji-src

# 2) 安装（自动装 Node、写配置、开机自启）
sudo bash deploy/server-install.sh

# 3) 看结果
curl -s http://127.0.0.1:8787/healthz
```

然后在控制台安全组放行 TCP 8787，浏览器打开 `http://服务器IP:8787`。

要填 Key，改 `/opt/xingji/server/.env.local`，再 `sudo systemctl restart xingji`。

---

## 免费额度的坑（别踩）

- **Render 免费实例**：15 分钟无访问就睡，冷启动约 50 秒，比 HF 更慢。
- **Railway**：已经没有长期免费额度，只有试用金。
- **Fly.io**：现在要绑卡，按量计费，不是纯免费。
- **Vercel**：Hobby 的函数默认 10 秒超时，而一次 AI 规划要 20–40 秒，会直接失败。要用得改最长时长配置，且国内访问不稳。
- **Cloudflare Workers**：免费，但要把 Node 的 http 服务改写成 fetch 入口，`server/index.mjs` 不能直接用。
- **GitHub Actions 不能当服务器**：它只在 push 时跑几分钟，不能接用户请求。

---

## 上线前最后检查

- [ ] 密钥只放在平台的 Variables / Secrets 里，没有写进前端
- [ ] `XJ_HOST=0.0.0.0`
- [ ] 端口和平台要求一致（HF 是 7860）
- [ ] 前后端分开时：`config.js` 填了后端域名，`XJ_CORS` 填了前端域名
- [ ] 打开 `/healthz` 返回 `{"ok":true,...}`
- [ ] 手机 4G 下打开一次，确认能规划、能出图
- [ ] 隐私页说清楚「AI 规划会把那句话发给服务端」（已改）

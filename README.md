# 行迹 · 汕大版 —— AI 旅游规划项目

> 一句话：**不替你决定去哪，只负责把你自己挑的地点排成能走完的两天。**
> 输入：你选的地点 + 一句话偏好。输出：带理由的行程、4 项校验（末班车 / 换乘 / 预算 / 天气）、可分享长图。

- 团队：5 人（队长、用户与内容、视觉与界面、技术接口人、测试与交付）
- 形态：可离线运行的单页原型（`08-设计壳/行迹`），不是接后端的产品
- 现在：按《02-五人分工与六站排期》推进，处于**第 3 站（11.25 课堂演示）**

---

## 30 秒跑起来

```bat
cd 08-设计壳\行迹
start index.html
```

不用装任何东西，断网也能跑（GSAP 等依赖都在 `vendor/` 本地）。
三套配色：`index.html` 冷白钴蓝 / `index-paper.html` 米白墨绿 / `index-night.html` 夜底薄荷。

**改界面之后要重新构建**（三个 `index*.html` 是生成物，不要手改）：

```bat
cd 08-设计壳\行迹
node src\_build.js        :: 或双击 build.cmd
```

---

## 目录

| 路径 | 是什么 | 谁维护 |
|---|---|---|
| `01`–`08` 号 `.md` | 方案、分工排期、比较表、立项单、陈述稿、线框、交接单 | 队长 / 用户与内容 |
| `08-设计壳/行迹/` | **可运行原型**（`src/` 是构建源，`index*.html` 是产物） | 视觉 / 技术接口人 |
| `08-设计壳/行迹/shots/` | 成品截图（@2x，带机身外框） | 视觉 |
| `08-设计壳/行迹/shots-proof/` | 4 种窗口尺寸的整窗证明图 | 视觉 |
| `_diagrams/` | 文档里用的流程图 / 结构图 | 队长 |
| `交付-DOCX/`、`交付-PDF/` | 交付文档成品 | 测试与交付 |
| `build_docx.py`、`to_pdf.ps1` | 把 md 转交付文档的脚本 | 技术接口人 |

> `_rea_yuanzhou/`、`*.apk`、`*.mp4` **不进仓库**（体积 + 版权原因），详见 `.gitignore`。

---

## 怎么协作

**先读 [CONTRIBUTING.md](CONTRIBUTING.md)**，那是给零基础同学写的操作手册。三条入口：

| 我要…… | 去哪儿 |
|---|---|
| 报一个问题 / 认领一个活 | [新建 Issue](/issues/new/choose) |
| 改一份文档、一段文案 | 打开文件 → 右上角 ✏️ → 提 PR |
| 改界面 / 样式 / 交互 | 本地改 `src/` → 构建 → 提 PR |

**铁律**：不手改 `index*.html`、不推 main、不放 APK/录屏进仓库。

---

## 预览

合并进 main 后自动发布（需在 Settings → Pages 把 Source 设为 **GitHub Actions**）：

```
https://<用户名>.github.io/<仓库名>/
```

> 私有仓库的 Pages 需要 GitHub Pro（学生用 [Student Developer Pack](https://education.github.com/pack) 免费领，同时还带 Copilot）。
> 不想开 Pages 也不影响协作——队友把仓库拉下来双击 `index.html` 一样能看。

---

## 版本标记

```bat
git tag demo-1125
git push origin demo-1125
```

答辩日用的那一版，打完 tag 就再也改不丢了。

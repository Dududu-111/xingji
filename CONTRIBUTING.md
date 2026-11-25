# 协作手册（零基础版）

> 一句话：**5 个人都能往同一个项目里交东西，而且交坏了能退回去。**
> 你不需要会写代码，也不需要装 Git —— 下面三种做法里，第 1、2 种**全程在浏览器里**完成。

---

## 0. 三句话版本

| 你想干的事 | 怎么做 | 需要装软件吗 |
|---|---|---|
| 发现问题、提建议、认领任务 | 开一个 **Issue** | 不用，手机也能开 |
| 改文档 / 文案 / 数据表 | 在网页上点 ✏️ 改，GitHub 自动帮你开 **PR** | 不用 |
| 改界面 / 样式 / 交互 | 网页上直接改 `src/`，提 **PR**（机器人自动构建）；老手也可本地改 | 不用，机器人替你构建 |

**为什么不让大家直接改主分支（main）**：main 是"随时能拉出来演示的那一版"。5 个人同时直推，答辩前一天被谁改坏了，就没人说得清是哪一次改的。PR 的作用就是**把每一次改动变成一条可回退、可署名、可复查的记录**——顺便，你们要交的「贡献记录」和「修改对照表」就不用另外整理了。

---

## 1. 谁能改什么（按现有五人分工）

| 角色 | 主要动什么 | 用哪种方式 | 提交前缀 |
|---|---|---|---|
| **队长 / 统筹** | 01、03、04 号文档、看板、合并别人的 PR | 网页改文档 + **负责合并** | `docs:` |
| **用户与内容** | 02 号排期、40 个点位数据集、文案 | 网页改文档（数据表见 §3.3） | `content:` |
| **视觉与界面** | `行迹/src/_style.css`、`_shell.html`、截图 | 本地改 + 构建 | `style:` |
| **技术接口人** | `行迹/src/_app.js`、`_v3.js`、构建脚本 | 本地改 + 构建 | `feat:` / `fix:` |
| **测试与交付** | Issue（bug 单）、测试记录、交付包清单 | 网页开 Issue + 网页改文档 | `test:` |

> **只有一个人负责"合并"**（建议队长）。这样只需要一个人学会点 Merge，其余四个人永远只需要学会"发起"。

---

## 2. 开一个 Issue（所有人的第一课）

1. 仓库首页 → **Issues** → 绿色 **New issue**
2. 从三个模板里选一个：
   - 🐞 **问题反馈** —— "点生成一直转圈" 这种
   - 📝 **内容与资料** —— 点位信息错了、缺一段文案
   - 🎨 **功能与界面建议** —— "这个按钮太小"
3. 填空。**截图直接 Ctrl+V 粘进输入框就行**，不用先存文件。
4. 右侧 **Assignees** 选负责人，**Labels** 打标签（`bug` / `content` / `design`）。
5. **Submit**。

> 报 bug 的最低标准：**在哪个页面、点了什么、期望看到什么、实际看到什么**。
> "它坏了" 没法修；"点『排时间』后按钮一直转圈，控制台报 no such file" 十分钟能修。

---

## 3. 三种具体操作

### 3.1 在网页上改一份文档（不装任何东西）

1. 打开要改的文件，比如 `01-项目方案文档-v2.0.md`
2. 右上角 **铅笔图标 ✏️** → 直接改
3. 拉到最下面 **Commit changes**，**不要**选 "Commit directly to main"，选中：
   **Create a new branch for this commit and start a pull request**
4. 分支名按 §4 的规则填，点 **Propose changes** → **Create pull request**
5. 等队长合并。合并后你的名字会永久留在提交记录里（这就是贡献证明）

### 3.2 改界面 / 样式（两种做法，选一种）

#### 3.2A 网页上改（视觉同学推荐，不装任何东西）

1. 打开 `08-设计壳/行迹/src/_style.css`（或 `_app.js`）
2. 右上角 **✏️** → 改 → **Create a new branch for this commit and start a pull request**
3. 提 PR。**不用管 `index.html`** —— 机器人会自动重新生成并追加到你的 PR 里

> 界面上的文案、地点名、门票价格都在 `src/_app.js` 的 `DATA` 里（第 53 行起），
> 都是 `name: '青澳湾'`、`cost: 12` 这种一眼能看懂的行，改数字和引号里的字就行。

#### 3.2B 本地改（技术接口人）

```bat
git clone <仓库地址>
cd AI旅游规划项目\08-设计壳\行迹

git switch -c style/day-card-spacing    :: 开自己的分支，别在 main 上改
:: …… 改 src/ 里的文件 ……

node src\_build.js                      :: 本地也构建一遍（或双击 build.cmd）
start index.html                        :: 浏览器打开，肉眼验一遍

git add src index.html index-paper.html index-night.html
git commit -m "style: 单日卡片行距 18→20px"
git push -u origin style/day-card-spacing
```

推完回到网页，会看到一条黄色横幅 **Compare & pull request**，点它，写清"改了什么、为什么"，然后 **Create pull request**。

> **本地构建是可选的**：只改 `src/`、把产物交给机器人也行，CI 会补。

### 3.3 内容与数据（40 个点位数据集）

**不要**在网页编辑器里手敲 40 行 Markdown 表格 —— 会敲到怀疑人生。建议：

1. 用飞书 / 腾讯文档在线表格，5 个人一起填（这才是表格工具该干的活）
2. 填完导出 `points.csv`，由**用户与内容**这一个同学一次性提交
3. 提交时在 PR 描述里写清数据来源和核对人

> 原则：**表格进表格工具，文件进 GitHub。** 别用 git 去解决多人同时改一张表的问题。

---

## 4. 分支名与提交信息

分支名：`类型/一句话英文或拼音`，例：

```
docs/update-schedule-1118
content/points-dataset-v1
style/day-card-spacing
fix/sheet-close-animation
test/1125-regression
```

提交信息：`类型: 做了什么`，例：

```
docs: 补充第 3 站演示脚本
fix: 弹层关闭时 mask 残留
content: 潮州片区 12 个点位补坐标
```

类型只有六个：`feat` `fix` `docs` `content` `style` `test`。

---

## 5. 四条铁律

### ① 不要手改 `index.html` / `index-paper.html` / `index-night.html`

这三个文件是 `src/` **生成出来的**（`_shell.html` + `_style.css` + `_app.js` 拼起来）。
手改的话，下一个人一跑构建就全部覆盖，你的改动无声消失。
**只改 `src/`** —— 改了 `src/` 别管产物，机器人（`auto-build.yml`）会自动重建并提交到你的 PR；
合并进 main 后还有一道 `check-build.yml` 兜底，手改产物的会被打回。

### ② 不要往仓库里放 APK、录屏、任何 >50MB 的文件

- GitHub 单文件硬上限 100MB，超了直接推不上去
- `圆周旅迹 逆向用.apk`（121MB）和 `圆周旅迹录屏.mp4`（43MB）已在 `.gitignore` 里排除
- **APK 是别人 App 的反编译产物**，公开仓库会涉及版权问题，绝对不要推

### ③ 不要直接推 main

main 一直是"能演示的状态"。要合并，走 PR。

### ④ `git add .` 之前先 `git status` 看一眼

`.gitignore` 挡住了大部分，但你自己新建的临时文件它不认识。

---

## 6. 出事了怎么办

| 症状 | 处理 |
|---|---|
| 提示 **CONFLICT / 冲突** | **别硬修**。截图发群里，让最后改这个文件的人处理，或者关掉这个 PR 重开一次（PR 关掉不丢东西） |
| 提 PR 时选错了目标分支 | PR 页面标题旁边有个 **Edit**，可以直接改 base 分支 |
| 本地改乱了想重来 | `git switch main` → `git pull` → 重新开分支。**本地永远以 main 为准** |
| 忘了自己改了什么 | `git status`（改了哪些文件）、`git diff`（改了哪些行） |
| 已经合并了但发现是错的 | 在 GitHub 上找到那个 commit → 右上 **Revert**，会自动开一个反向 PR |

---

## 7. 队长每天 3 分钟

1. **PR 列表** → 点 **Files changed** 扫一眼 → 没问题点 **Merge pull request**
2. **Issues** → 打标签、派给人、把做完的关掉
3. 演示前打一个版本标记：

```bat
git tag demo-1125
git push origin demo-1125
```

打上 tag 之后，哪怕后面全改烂了，也能一条命令回到这天：
`git switch --detach demo-1125`

> 这比"每天存一个压缩包"强的地方：压缩包占空间、还不知道哪版是哪版；tag 只占几十字节，而且永远对应一份完整代码。

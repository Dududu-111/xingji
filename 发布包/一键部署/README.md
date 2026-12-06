# 一键部署到 Hugging Face Space（Windows）

双击 `一键部署.ps1`，或者在这个文件夹里右键「在终端中打开」，输入：

```powershell
powershell -ExecutionPolicy Bypass -File .\一键部署.ps1
```

需要准备：

1. 一个 Hugging Face 账号（邮箱注册，不用信用卡）
2. 一个 Access Token：打开 https://huggingface.co/settings/tokens 点 **New token**，类型选 **Write**，复制那串 `hf_...`
3. 高德 Key 和大模型 Key（可以先跳过，之后再在 Space 的 Settings 里补）

脚本会自己建 Space、上传、写变量，最后给你一个地址，形如：

```
https://你的名字-xingji.hf.space
```

第一次打开要等 1 到 3 分钟构建；之后 48 小时没人访问会睡，第一次打开等 20 到 40 秒。

## 不想用脚本

打开 https://huggingface.co/new-space ，选 **Docker** + **Blank**，然后把 `xingji-hf-space.zip` 解压进去，用网页的「Add file → Upload files」一个个传，再在 Settings 里加：

| 类型 | 名字 | 值 |
|---|---|---|
| Variable | `XJ_HOST` | `0.0.0.0` |
| Variable | `XJ_PORT` | `7860` |
| Secret | `XJ_AMAP_KEY` | 你的高德 Key |
| Secret | `XJ_LLM_KEY` | 你的模型 Key |

## 出问题看这里

- **构建失败**：Space 页面点 Logs，多半是 `XJ_PORT` 没设成 7860，或者 zip 解压后多了一层文件夹（`server/` 必须在根目录）。
- **页面能开，但「AI 规划」报错**：说明后端没起来，看 Logs 里有没有 `XJ_AMAP_KEY` 相关的报错。
- **地址打不开**：免费 Space 冷启动，等 40 秒再刷新。

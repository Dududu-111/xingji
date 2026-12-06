# -*- coding: utf-8 -*-
"""
把「行迹」部署到 Hugging Face Space。

用法（在 PowerShell 里）：
    python deploy.py

脚本会依次问你三件事：
    1. Hugging Face 的 Access Token（在 https://huggingface.co/settings/tokens 新建，类型选 Write）
    2. 高德地图 Key（可留空，留空就只能用内置地点，不能按城市搜）
    3. 大模型 Key（可留空，留空就用规则排程，不调用模型）

Token 和 Key 只保存在你本机这次的输入里，不会被打印出来。
"""
import getpass
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ZIP_CANDIDATES = [HERE / "xingji-hf-space.zip", HERE.parent / "xingji-hf-space.zip"]
REPO_NAME = "xingji"
SPACE_PORT = "7860"


def find_zip() -> Path:
    for p in ZIP_CANDIDATES:
        if p.exists():
            return p
    print("找不到 xingji-hf-space.zip。请把它和本脚本放在同一个文件夹里。")
    sys.exit(1)


def ensure_hub():
    try:
        import huggingface_hub  # noqa: F401
    except ImportError:
        print("第一次运行，先装一个上传用的小工具（约 5 MB）…")
        code = os.system(f'"{sys.executable}" -m pip install -q huggingface_hub')
        if code != 0:
            print("安装失败。请手动运行：pip install huggingface_hub")
            sys.exit(1)


def main():
    ensure_hub()
    from huggingface_hub import HfApi

    zip_path = find_zip()
    print(f"部署包：{zip_path}（{zip_path.stat().st_size / 1024 / 1024:.1f} MB）\n")

    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        print("打开 https://huggingface.co/settings/tokens 点 New token，类型选 Write，复制出来。")
        token = getpass.getpass("粘贴 Hugging Face Token（输入时不会显示）：").strip()
    if not token:
        print("没有 Token，退出。")
        sys.exit(1)

    api = HfApi(token=token)
    try:
        me = api.whoami()
    except Exception as e:  # noqa: BLE001
        text = str(e)
        if "10060" in text or "10013" in text or "timed out" in text.lower() or "Connection" in text:
            print("连不上 huggingface.co（不是 Token 的问题）。")
            print("可以试试：手机热点、或者换网络再运行一次。")
        elif "401" in text or "Unauthorized" in text:
            print("Token 无效。确认复制全了，并且类型选的是 Write。")
        elif "403" in text:
            print("Token 没有写权限，去 Token 页面重新建一个 Write 类型的。")
        else:
            print(f"验证失败：{text}")
        sys.exit(1)

    user = me.get("name") or me.get("user") or ""
    repo_id = f"{user}/{REPO_NAME}"
    print(f"\n账号：{user}")
    print(f"目标：https://huggingface.co/spaces/{repo_id}\n")

    print("1/4 解开部署包…")
    tmp = Path(tempfile.mkdtemp(prefix="xingji-deploy-"))
    try:
        with zipfile.ZipFile(zip_path) as z:
            z.extractall(tmp)

        print("2/4 建 Space（已存在就复用）…")
        api.create_repo(repo_id=repo_id, repo_type="space", space_sdk="docker", exist_ok=True, private=False)

        print("3/4 上传文件（约 4 MB，网慢要等一会）…")
        api.upload_folder(
            folder_path=str(tmp),
            repo_id=repo_id,
            repo_type="space",
            commit_message="deploy 行迹",
        )
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print("4/4 写环境变量…")
    try:
        api.add_space_variable(repo_id=repo_id, key="XJ_HOST", value="0.0.0.0")
        api.add_space_variable(repo_id=repo_id, key="XJ_PORT", value=SPACE_PORT)
    except Exception as e:  # noqa: BLE001
        print(f"  变量没写进去（可以稍后在网页上手动加）：{e}")

    amap = getpass.getpass("\n高德 Key（直接回车跳过）：").strip()
    if amap:
        try:
            api.add_space_secret(repo_id=repo_id, key="XJ_AMAP_KEY", value=amap)
            print("  高德 Key 已写入 Secrets")
        except Exception as e:  # noqa: BLE001
            print(f"  写入失败：{e}")

    llm = getpass.getpass("大模型 Key（直接回车跳过）：").strip()
    if llm:
        try:
            api.add_space_secret(repo_id=repo_id, key="XJ_LLM_KEY", value=llm)
            print("  模型 Key 已写入 Secrets")
        except Exception as e:  # noqa: BLE001
            print(f"  写入失败：{e}")

    print("\n完成。Space 正在构建，通常 1 到 3 分钟。")
    print(f"地址：https://{user.lower()}-{REPO_NAME}.hf.space")
    print("打开后先点一下「AI 规划」页，能出结果就说明后端也起来了。")
    print("免费 Space 48 小时没人访问会休眠，第一次打开等 20 到 40 秒是正常的。")


if __name__ == "__main__":
    main()

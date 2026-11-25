"""生成 Apple 风版本：shell.html + skin-apple.css -> shell-apple.html

结构与交互完全沿用 shell.html，只在 <!-- SKIN-SLOT --> 处注入一层覆写样式，
并给 <body> 打上 data-skin="apple"。改完 shell.html 后重跑本脚本即可同步。
"""
import pathlib, re

ROOT = pathlib.Path(__file__).parent
base = (ROOT / "shell.html").read_text(encoding="utf-8")
css = (ROOT / "skin-apple.css").read_text(encoding="utf-8").strip()

assert "<body>" in base, "shell.html 的 <body> 标签变了"
assert "<!-- SKIN-SLOT -->" in base, "shell.html 里找不到 SKIN-SLOT"

out = base.replace("<body>", '<body data-skin="apple">', 1)
skin = (
    "<!-- ================= SKIN: APPLE =================\n"
    "     由 _build_apple.py 从 skin-apple.css 生成，勿手改本文件。\n"
    "     只覆盖视觉：留白、分组列表、圆角、投影、按钮与 tabbar。 -->\n"
    '<style id="skin-apple">\n' + css + "\n</style>"
)
out = out.replace("<!-- SKIN-SLOT -->", skin, 1)
(ROOT / "shell-apple.html").write_text(out, encoding="utf-8")
print("shell-apple.html", len(out), "chars")

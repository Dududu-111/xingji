# -*- coding: utf-8 -*-
"""把站点上用到的字抽成子集字体，避免整包 1MB+ 的展示字拖慢首屏。
用法：python tools/subset_fonts.py
源字体放在 assets/fonts/src/ 下（SmileySans-Oblique.ttf / JetBrainsMono-Regular.ttf），
产物写到 assets/fonts/*.woff2。纯本地处理，不联网。
"""
import base64
import glob
import os
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets", "fonts", "src")
OUT = os.path.join(ROOT, "assets", "fonts")

TEXT_GLOBS = [
    "index.html", "app.html", "privacy.html", "terms.html", "404.html",
    "assets/js/*.js", "assets/css/*.css",
]

CJK = re.compile(r"[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]")
LATIN = re.compile(r"[\x20-\x7e\u00a5\u2192\u00b7\u2014\u2013\u2018\u2019\u201c\u201d\u2026\u00d7\u00b0\u2032]")


def collect():
    chars = set()
    for pattern in TEXT_GLOBS:
        for path in glob.glob(os.path.join(ROOT, pattern)):
            with open(path, encoding="utf-8") as fh:
                chars.update(fh.read())
    return chars


def build(src_name, out_name, charset):
    src = os.path.join(SRC, src_name)
    if not os.path.exists(src):
        print("skip (missing source):", src)
        return
    unicodes = sorted({ord(c) for c in charset if c and ord(c) > 31})
    font = TTFont(src)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.desubroutinize = True
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=unicodes)
    sub.subset(font)
    out = os.path.join(OUT, out_name)
    font.save(out)
    size = os.path.getsize(out)
    print("%-28s %6d glyphs  %6.1f KB" % (out_name, len(unicodes), size / 1024))


def emit_inline_css():
    """把 woff2 以 data URI 写进 fonts.css：file:// 下 Chrome 会以 CORS 拒绝加载字体文件，
    data: 协议在白名单里，双击 index.html 也能拿到展示字体。"""
    faces = [
        ("JX Display", "smiley-sans-subset.woff2", "400 900"),
        ("JX Mono", "jbmono-400.woff2", "400"),
        ("JX Mono", "jbmono-500.woff2", "500"),
    ]
    out = ["/* 由 tools/subset_fonts.py 生成，勿手改。字体以 data URI 内嵌，file:// 直开也能用。 */", ""]
    for fam, name, weight in faces:
        p = os.path.join(OUT, name)
        if not os.path.exists(p):
            print("  ! missing", name)
            continue
        with open(p, "rb") as fh:
            b64 = base64.b64encode(fh.read()).decode("ascii")
        out.append("@font-face {")
        out.append("  font-family: '%s';" % fam)
        out.append("  src: url('data:font/woff2;base64,%s') format('woff2');" % b64)
        out.append("  font-weight: %s;" % weight)
        out.append("  font-style: normal;")
        out.append("  font-display: swap;")
        out.append("}")
        out.append("")
    css = os.path.join(ROOT, "assets", "css", "fonts.css")
    with open(css, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out))
    print("fonts.css %.1f KB" % (os.path.getsize(css) / 1024))


if __name__ == "__main__":
    chars = collect()
    cjk = {c for c in chars if CJK.match(c)}
    latin = {c for c in chars if LATIN.match(c)}
    print("collected %d chars (cjk %d, latin %d)" % (len(chars), len(cjk), len(latin)))
    build("SmileySans-Oblique.ttf", "smiley-sans-subset.woff2", cjk | latin)
    build("JetBrainsMono-Regular.ttf", "jbmono-subset.woff2", latin)
    emit_inline_css()

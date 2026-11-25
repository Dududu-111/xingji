#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把等宽 ASCII 图（含中文）渲染成对齐可靠的 PNG，用于插入 DOCX。

两条保证：
1. 按字符网格定位绘制，中英混排不会因为字体前进量不同而错位；
2. 框线字符（─│┌┐└┘├┤┬┴┼）用几何线段绘制，不是打印字形，
   所以边框是连续的实线，不会出现虚线断口。
"""

import unicodedata

from PIL import Image, ImageDraw, ImageFont

CONSOLA = r"C:\Windows\Fonts\consola.ttf"
CJK = r"C:\Windows\Fonts\msyh.ttc"

CELL_W = 28          # 半角单元宽（2x 超采样）
LINE_H = 56
LATIN_SIZE = 51      # Consolas 等宽前进量 0.5498em → 51 ≈ 28px
CJK_SIZE = 54
PAD_X = 26
PAD_Y = 18

BG = (247, 246, 243)
BORDER = (226, 223, 216)
INK = (36, 40, 38)
LINE = (96, 103, 99)
LW = 4               # 线宽（2x 下 4px，缩小后 2px；太细会在打印稿里看不见）

# 每格可画一条「横」和一条「竖」；坐标以格为单位
SEG = {
    "─": [("h", 0.0, 1.0, 1)],
    "━": [("h", 0.0, 1.0, 2)],
    "│": [("v", 0.0, 1.0, 1)],
    "┃": [("v", 0.0, 1.0, 2)],
    "┌": [("h", 0.0, 1.0, 1), ("v", 0.5, 1.0, 1)],
    "┐": [("h", 0.0, 1.0, 1), ("v", 0.5, 1.0, 1)],
    "└": [("h", 0.0, 1.0, 1), ("v", 0.0, 0.5, 1)],
    "┘": [("h", 0.0, 1.0, 1), ("v", 0.0, 0.5, 1)],
    "├": [("v", 0.0, 1.0, 1), ("h", 0.0, 1.0, 1)],
    "┤": [("v", 0.0, 1.0, 1), ("h", 0.0, 1.0, 1)],
    "┬": [("h", 0.0, 1.0, 1), ("v", 0.5, 1.0, 1)],
    "┴": [("h", 0.0, 1.0, 1), ("v", 0.0, 0.5, 1)],
    "┼": [("h", 0.0, 1.0, 1), ("v", 0.0, 1.0, 1)],
    "╭": [("h", 0.0, 1.0, 1), ("v", 0.5, 1.0, 1)],
    "╮": [("h", 0.0, 1.0, 1), ("v", 0.5, 1.0, 1)],
    "╰": [("h", 0.0, 1.0, 1), ("v", 0.0, 0.5, 1)],
    "╯": [("h", 0.0, 1.0, 1), ("v", 0.0, 0.5, 1)],
}


def char_cells(ch):
    eaw = unicodedata.east_asian_width(ch)
    if eaw in ("W", "F"):
        return 2
    if eaw == "A":
        # 箭头、圈号、中文引号等，与手绘稿的宽度保持一致
        return 2 if ch in "「」『』【】" else 1
    return 1


def _draw_box(draw, ch, x, y_top, y_mid, color):
    for kind, a, b, thick in SEG[ch]:
        lw = LW * thick
        if kind == "h":
            draw.line(
                [(x + a * CELL_W, y_mid), (x + b * CELL_W, y_mid)],
                fill=color, width=lw,
            )
        else:
            draw.line(
                [(x + CELL_W / 2, y_top + a * LINE_H), (x + CELL_W / 2, y_top + b * LINE_H)],
                fill=color, width=lw,
            )


def normalize_block(lines):
    """把手绘 ASCII 框的宽度对齐（手写时常少 1–2 个空格，右边框会错位）。

    只对「单层外框」的图生效：整块宽度差 ≤3 格时，按最宽行补齐，
    补在右边框之前；分隔线补的是 ─ 而不是空格。
    """
    lines = [ln.rstrip() for ln in lines]
    widths = [sum(char_cells(c) for c in ln) for ln in lines]
    if not widths or max(widths) - min(widths) > 3:
        return lines

    target = max(widths)
    out = []
    for ln in lines:
        d = target - sum(char_cells(c) for c in ln)
        if d == 0:
            out.append(ln)
            continue
        body = ln[1:-1] if len(ln) >= 2 else ""
        if d > 0 and ln and ln[-1] in "│┤┐┘┃┫┓┛":
            if body and set(body) <= {"─", "━"}:
                out.append(ln[0] + body + ("─" if "─" in body else "━") * d + ln[-1])
            else:
                out.append(ln[:-1] + " " * d + ln[-1])
        elif d > 0:
            out.append(ln + " " * d)
        else:
            out.append(ln.rstrip())
    return out


BORDER_CHARS = set("│┃┌┐└┘├┤┬┴┼╭╮╰╯")


def snap_verticals(lines):
    """把手绘时错开一格的竖线/角点吸附到出现次数最多的列上。

    手写 ASCII 框最容易出的错是内层小框的右边界少算一格，
    于是「┐」和内层的「│」差一列。这里按列统计支撑度：
    支撑度为 1 的边框字符，若相邻列支撑度 ≥2 且那一格是空的，就挪过去。
    """
    grid = {}          # (row, col) -> ch
    span = {}          # (row, col) -> cells
    for r, ln in enumerate(lines):
        c = 0
        for ch in ln:
            n = char_cells(ch)
            grid[(r, c)] = ch
            span[(r, c)] = n
            c += n

    support = {}
    for (r, c), ch in grid.items():
        if ch in BORDER_CHARS and span[(r, c)] == 1:
            support[c] = support.get(c, 0) + 1

    moved = 0
    for (r, c), ch in list(grid.items()):
        if ch not in BORDER_CHARS or span[(r, c)] != 1:
            continue
        if support.get(c, 0) > 1:
            continue
        cand = [x for x in (c - 1, c + 1) if (r, x) not in grid and support.get(x, 0) >= 2]
        if not cand:
            continue
        tgt = max(cand, key=lambda x: support.get(x, 0))
        if abs(tgt - c) != 1:
            continue
        del grid[(r, c)]
        del span[(r, c)]
        grid[(r, tgt)] = ch
        span[(r, tgt)] = 1
        moved += 1

    out = []
    for r in range(len(lines)):
        cols = sorted(c for (rr, c) in grid if rr == r)
        s = []
        for c in cols:
            s.append(grid[(r, c)])
        out.append("".join(s))
    return out


def render_block(lines, out_path):
    lines = snap_verticals(normalize_block(lines))
    font_latin = ImageFont.truetype(CONSOLA, LATIN_SIZE)
    font_cjk = ImageFont.truetype(CJK, CJK_SIZE, index=0)

    cols = max((sum(char_cells(c) for c in ln) for ln in lines), default=1)
    rows = max(len(lines), 1)

    w = int(PAD_X * 2 + cols * CELL_W)
    h = int(PAD_Y * 2 + rows * LINE_H)
    img = Image.new("RGB", (w, h), BG)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([3, 3, w - 4, h - 4], radius=12, outline=BORDER, width=2)

    for ri, ln in enumerate(lines):
        y_top = PAD_Y + ri * LINE_H
        baseline = y_top + int(LINE_H * 0.72)
        y_mid = y_top + int(LINE_H * 0.49)
        col = 0
        for ch in ln:
            cells = char_cells(ch)
            x = PAD_X + col * CELL_W
            if ch in SEG:
                _draw_box(draw, ch, x, y_top, y_mid, LINE)
            elif ch.strip():
                if cells == 2:
                    draw.text((x, baseline), ch, font=font_cjk, fill=INK, anchor="ls")
                else:
                    draw.text((x, baseline), ch, font=font_latin, fill=INK, anchor="ls")
            col += cells

    img = img.resize((w // 2, h // 2), Image.LANCZOS)
    img.save(out_path)
    return w // 2, h // 2


if __name__ == "__main__":
    demo = [
        "┌──────────────────────────────┐",
        "│ ←  D2 · 太湖与古镇       ···  │",
        "├──────────────────────────────┤",
        "│ 09:00 │ ● 拙政园             │",
        "│       │   2h · ¥70 · 室外    │",
        "│       │   「早上人少」        │",
        "└──────────────────────────────┘",
    ]
    render_block(demo, "_diagram_test.png")
    print("ok")
#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""将项目 Markdown 文档批量转换为排版良好的 DOCX。"""

import os
import re
import sys

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

BODY_FONT_EA = "宋体"
BODY_FONT_LATIN = "Times New Roman"
HEAD_FONT = "微软雅黑"
CODE_FONT = "NSimSun"

DIAG_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_diagrams")
os.makedirs(DIAG_DIR, exist_ok=True)

from render_diagram import render_block  # noqa: E402

# Consolas 缺字，替换成等宽可显示字符
FALLBACK = {
    "⋯": "·", "⊕": "+", "⇄": "->", "⌄": "v", "▔": "-", "◐": "o",
    "★": "*", "⚠": "!", "✅": "√", "✓": "√", "❌": "×", "℃": "C",
}


def sanitize(text):
    return "".join(FALLBACK.get(ch, ch) for ch in text)

INK = RGBColor(0x1F, 0x24, 0x21)
MUTED = RGBColor(0x6B, 0x73, 0x70)
ACCENT = RGBColor(0x2F, 0x6B, 0x4F)


def set_font(run, latin=None, ea=None, size=None, bold=None, color=None):
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    latin = latin or BODY_FONT_LATIN
    ea = ea or BODY_FONT_EA
    run.font.name = latin
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), latin)
    rfonts.set(qn("w:hAnsi"), latin)
    rfonts.set(qn("w:eastAsia"), ea)
    rfonts.set(qn("w:cs"), latin)


def shade(paragraph_or_cell, hexcolor):
    el = paragraph_or_cell._element
    pr = el.get_or_add_tcPr() if hasattr(el, "get_or_add_tcPr") else el.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hexcolor)
    pr.append(shd)


INLINE_RE = re.compile(r"(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))")


def add_inline(paragraph, text, size=10.5, color=INK, bold=False):
    """处理 **加粗**、`代码`、[文本](链接)。"""
    for piece in INLINE_RE.split(text):
        if not piece:
            continue
        if piece.startswith("**") and piece.endswith("**") and len(piece) > 4:
            run = paragraph.add_run(piece[2:-2])
            set_font(run, size=size, bold=True, color=color)
        elif piece.startswith("`") and piece.endswith("`") and len(piece) > 2:
            run = paragraph.add_run(piece[1:-1])
            set_font(run, latin="Consolas", ea=BODY_FONT_EA, size=size - 1, color=color)
        elif piece.startswith("[") and "](" in piece and piece.endswith(")"):
            label = piece[1 : piece.index("](")]
            run = paragraph.add_run(label)
            set_font(run, size=size, bold=bold, color=ACCENT)
        else:
            run = paragraph.add_run(piece)
            set_font(run, size=size, bold=bold, color=color)


def add_page_number_footer(section):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    set_font(run, size=8, color=MUTED)
    for instr in ("begin", "instrText", "end"):
        pass
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    r = OxmlElement("w:r")
    t = OxmlElement("w:t")
    t.text = "1"
    r.append(t)
    fld.append(r)
    p._p.append(fld)


def split_table_row(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip() for c in line.split("|")]


def is_sep_row(cells):
    for c in cells:
        if not re.fullmatch(r":?-{2,}:?", c.replace(" ", "")):
            return False
    return len(cells) > 0



def tighten_table(table):
    tblPr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for side, w in (("top", "20"), ("left", "80"), ("bottom", "20"), ("right", "80")):
        el = OxmlElement("w:" + side)
        el.set(qn("w:w"), w)
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tblPr.append(mar)


def build(md_path, docx_path, compact=False):
    with open(md_path, "r", encoding="utf-8") as f:
        lines = f.read().split("\n")

    # 版式参数：compact 用于必须压进一页的文档
    M = dict(
        body=9.2 if compact else 10.5,
        ls=1.16 if compact else 1.45,
        sa=1.0 if compact else 4,
        h1=15 if compact else 19,
        h2=11.5 if compact else 14,
        h3=10.5 if compact else 11.5,
        tbl=8.0 if compact else 8.5,
        left=1.45 if compact else 2.2,
        top=1.2 if compact else 2.0,
        code=8 if compact else 8,
    )
    G = {"M": M}

    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(M["left"])
    sec.right_margin = Cm(M["left"])
    sec.top_margin = Cm(M["top"])
    sec.bottom_margin = Cm(1.35 if compact else 1.9)
    add_page_number_footer(sec)

    normal = doc.styles["Normal"]
    normal.font.name = BODY_FONT_LATIN
    normal.font.size = Pt(M["body"])
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT_EA)
    normal.paragraph_format.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    normal.paragraph_format.line_spacing = M["ls"]
    normal.paragraph_format.space_after = Pt(M["sa"])

    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        stripped = line.strip()

        # 空行
        if not stripped:
            i += 1
            continue

        # 代码块
        if stripped.startswith("```"):
            i += 1
            block = []
            while i < n and not lines[i].strip().startswith("```"):
                block.append(lines[i])
                i += 1
            i += 1
            is_diagram = any(
                ch in "─│┌┐└┘├┤┬┴┼━┃┏┓┗┛╭╮╰╯" for cl in block for ch in cl
            )
            if is_diagram:
                # 线框图/流程图交给 PIL 按字符网格渲染，保证中英混排不错位
                G["n"] = G.get("n", 0) + 1
                png = os.path.join(
                    DIAG_DIR, f"{os.path.splitext(os.path.basename(docx_path))[0]}-d{G['n']}.png"
                )
                w, h = render_block([sanitize(c) for c in block], png)
                content_cm = 21.0 - 2 * M["left"]
                width_cm = min(content_cm, w * 2.54 / 96 * 1.02)
                height_cm = h * 2.54 / 96 * 1.02
                if height_cm > 16.8:  # 太高会被挤到下一页，留出正文空间
                    width_cm *= 16.8 / height_cm
                p = doc.add_paragraph()
                p.paragraph_format.space_before = Pt(4)
                p.paragraph_format.space_after = Pt(6)
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.add_run().add_picture(png, width=Cm(width_cm))
                continue
            for k, cl in enumerate(block):
                p = doc.add_paragraph()
                pf = p.paragraph_format
                pf.space_before = Pt(0)
                pf.space_after = Pt(0)
                pf.line_spacing = 1.0
                pf.left_indent = Cm(0.3)
                run = p.add_run(cl if cl else " ")
                set_font(run, latin=CODE_FONT, ea=CODE_FONT, size=M["code"], color=RGBColor(0x2B, 0x2B, 0x2B))
                shade(p, "F4F2EE")
            doc.add_paragraph().paragraph_format.space_after = Pt(2)
            continue

        # 表格
        if stripped.startswith("|") and "|" in stripped[1:]:
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                cells = split_table_row(lines[i])
                if not is_sep_row(cells):
                    rows.append(cells)
                i += 1
            if rows:
                ncol = max(len(r) for r in rows)
                rows = [r + [""] * (ncol - len(r)) for r in rows]
                table = doc.add_table(rows=len(rows), cols=ncol)
                table.style = "Table Grid"
                table.alignment = WD_TABLE_ALIGNMENT.CENTER
                table.autofit = True
                if compact:
                    tighten_table(table)
                for ri, row in enumerate(rows):
                    for ci, cell_text in enumerate(row):
                        cell = table.cell(ri, ci)
                        cell.text = ""
                        p = cell.paragraphs[0]
                        p.paragraph_format.space_after = Pt(1)
                        p.paragraph_format.space_before = Pt(1)
                        p.paragraph_format.line_spacing = 1.2
                        add_inline(
                            p,
                            cell_text,
                            size=M["tbl"],
                            color=INK,
                            bold=(ri == 0),
                        )
                        if ri == 0:
                            shade(cell, "E7EFE9")
            if not compact:
                doc.add_paragraph().paragraph_format.space_after = Pt(2)
            continue

        # 标题
        m = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if m:
            level = len(m.group(1))
            text = m.group(2).strip()
            p = doc.add_paragraph()
            pf = p.paragraph_format
            if level == 1:
                pf.space_before = Pt(0)
                pf.space_after = Pt(10)
                add_inline(p, text, size=M["h1"], color=INK, bold=True)
                for r in p.runs:
                    set_font(r, latin=HEAD_FONT, ea=HEAD_FONT, size=M["h1"], bold=True, color=INK)
                pbdr = OxmlElement("w:pBdr")
                bottom = OxmlElement("w:bottom")
                bottom.set(qn("w:val"), "single")
                bottom.set(qn("w:sz"), "8")
                bottom.set(qn("w:color"), "2F6B4F")
                bottom.set(qn("w:space"), "4")
                pbdr.append(bottom)
                p._p.get_or_add_pPr().append(pbdr)
            elif level == 2:
                pf.space_before = Pt(3.5 if compact else 14)
                pf.space_after = Pt(4 if compact else 6)
                add_inline(p, text, size=M["h2"], color=ACCENT, bold=True)
                for r in p.runs:
                    set_font(r, latin=HEAD_FONT, ea=HEAD_FONT, size=M["h2"], bold=True, color=ACCENT)
            else:
                pf.space_before = Pt(9)
                pf.space_after = Pt(3)
                add_inline(p, text, size=M["h3"], color=INK, bold=True)
                for r in p.runs:
                    set_font(r, latin=HEAD_FONT, ea=HEAD_FONT, size=M["h3"], bold=True, color=INK)
            i += 1
            continue

        # 强制分页标记
        if stripped.lower() in ("<!-- pagebreak -->", "<!--pagebreak-->"):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.add_run().add_break(WD_BREAK.PAGE)
            i += 1
            continue

        # 分隔线
        if re.fullmatch(r"-{3,}|\*{3,}", stripped):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            i += 1
            continue

        # 引用：把连续的 ">" 行合并成一组；空 ">" 行只作为组间空档
        if stripped.startswith(">"):
            groups = [[]]
            while i < len(lines) and lines[i].strip().startswith(">"):
                seg = lines[i].strip().lstrip(">").strip()
                if seg:
                    groups[-1].append(seg)
                elif groups[-1]:
                    groups.append([])
                i += 1
            groups = [g for g in groups if g]
            for gi, group in enumerate(groups):
                p = doc.add_paragraph()
                pf = p.paragraph_format
                pf.left_indent = Cm(0.6)
                pf.space_before = Pt(3 if gi == 0 else 7)
                pf.space_after = Pt(3)
                for li, seg in enumerate(group):
                    if li:
                        p.add_run().add_break(WD_BREAK.LINE)
                    add_inline(p, seg, size=M["body"] - 0.4, color=MUTED)
                pbdr = OxmlElement("w:pBdr")
                left = OxmlElement("w:left")
                left.set(qn("w:val"), "single")
                left.set(qn("w:sz"), "12")
                left.set(qn("w:space"), "8")
                left.set(qn("w:color"), "C9D6CE")
                pbdr.append(left)
                p._p.get_or_add_pPr().append(pbdr)
            continue

        # 任务清单 / 无序列表
        m = re.match(r"^(\s*)[-*+]\s+(.*)$", line)
        if m:
            indent = len(m.group(1)) // 2
            body = m.group(2)
            box = None
            mb = re.match(r"^\[( |x|X)\]\s*(.*)$", body)
            if mb:
                box = "☑" if mb.group(1).lower() == "x" else "☐"
                body = mb.group(2)
            p = doc.add_paragraph()
            pf = p.paragraph_format
            pf.left_indent = Cm(0.55 + 0.5 * indent)
            pf.first_line_indent = Cm(-0.35)
            pf.space_before = Pt(1)
            pf.space_after = Pt(2)
            prefix = (box + " ") if box else "• "
            run = p.add_run(prefix)
            set_font(run, size=M["body"], color=ACCENT if box else MUTED)
            add_inline(p, body, size=M["body"])
            i += 1
            continue

        # 有序列表
        m = re.match(r"^(\s*)(\d+)[.)]\s+(.*)$", line)
        if m:
            indent = len(m.group(1)) // 2
            p = doc.add_paragraph()
            pf = p.paragraph_format
            pf.left_indent = Cm(0.6 + 0.5 * indent)
            pf.first_line_indent = Cm(-0.45)
            pf.space_before = Pt(1)
            pf.space_after = Pt(2)
            run = p.add_run(m.group(2) + ". ")
            set_font(run, size=M["body"], color=ACCENT, bold=True)
            add_inline(p, m.group(3), size=M["body"])
            i += 1
            continue

        # 普通段落
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(4)
        add_inline(p, stripped, size=M["body"])
        i += 1

    doc.save(docx_path)
    return docx_path


def main():
    base = os.path.dirname(os.path.abspath(__file__))
    targets = sorted(
        f for f in os.listdir(base) if f.endswith(".md") and re.match(r"^0\d-", f)
    )
    outdir = os.path.join(base, "交付-DOCX")
    os.makedirs(outdir, exist_ok=True)
    for name in targets:
        src = os.path.join(base, name)
        stem = os.path.splitext(name)[0]
        dst = os.path.join(outdir, stem + ".docx")
        build(src, dst, compact=name.startswith("04-"))
        print("OK", dst)


if __name__ == "__main__":
    main()
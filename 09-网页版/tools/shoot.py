# -*- coding: utf-8 -*-
"""渲染走查：把官网与工作台的关键页在几种宽度下截图，顺便收集控制台报错。
用法：python tools/shoot.py [name]
产物落在 D:\\Dongxiaoku\\_xingji_preview\\<name>\\。
"""
import json
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(r"D:\工作\AI旅游规划项目\09-网页版")
OUT = pathlib.Path(r"D:\Dongxiaoku\_xingji_preview")

SEED = "qingao,zongbing,beigui,guangji,paifang,xiaogongyuan,zongqiu"


def url(page, hash_=""):
    base = (ROOT / page).as_uri()
    if hash_:
        return base + "?p=" + SEED + "&n=2&b=450" + hash_
    return base


def run(tag):
    out = OUT / tag
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, w, h, mobile in [("desk", 1440, 900, False), ("mid", 768, 1024, False), ("phone", 390, 844, True)]:
            ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile,
                                device_scale_factor=1)
            pg = ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
            pg.on("console", lambda m: errs.append("CONSOLE " + m.type + ": " + m.text) if m.type == "error" else None)
            pg.goto((ROOT / "index.html").as_uri())
            pg.wait_for_timeout(500)
            pg.evaluate("() => document.fonts.ready")
            pg.wait_for_timeout(900)
            pg.screenshot(path=str(out / f"index-{name}-top.png"))
            if name == "desk":
                pg.screenshot(path=str(out / "index-desk-full.png"), full_page=True)
            report[name + "-index"] = {
                "scrollW": pg.evaluate("document.documentElement.scrollWidth"),
                "innerW": pg.evaluate("window.innerWidth"),
                "displayFont": pg.evaluate("document.fonts.check('600 40px \"JX Display\"')"),
                "heroH": pg.evaluate("document.querySelector('.hero').getBoundingClientRect().height"),
                "errors": errs,
            }
            if name == "desk":
                # 逐段截图
                for sec in ["how", "try", "routes", "areas", "decisions", "open"]:
                    el = pg.query_selector("#" + sec)
                    if el:
                        el.scroll_into_view_if_needed()
                        pg.wait_for_timeout(700)
                        el.screenshot(path=str(out / f"sec-{sec}.png"))
                # 点一个点位，看反馈
                pg.query_selector('[data-pick="hanwengong"]').click()
                pg.wait_for_timeout(300)
                report["pick_toggle"] = pg.evaluate("document.querySelector('[data-pick=\"hanwengong\"]').getAttribute('aria-pressed')")
                pg.query_selector("#try").screenshot(path=str(out / "sec-try-after-pick.png"))
            ctx.close()

        # 工作台
        routes = [
            ("#/plan", "plan"), ("#/area/nanao", "area"), ("#/trip", "trip"),
            ("#/day/d1", "day"), ("#/budget", "budget"), ("#/export", "export"),
            ("#/trips", "trips"), ("#/me", "me"),
        ]
        for w, h, label in [(1440, 900, "desk"), (390, 844, "phone")]:
            ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=(w < 500),
                                has_touch=(w < 500), device_scale_factor=1)
            pg = ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            for hash_, key in routes:
                pg.goto(url("app.html", hash_))
                pg.wait_for_timeout(700)
                pg.screenshot(path=str(out / f"app-{key}-{label}.png"), full_page=(key in ("day", "export", "trips")))
                report[f"app-{key}-{label}"] = {
                    "h": pg.evaluate("document.documentElement.scrollHeight"),
                    "w": pg.evaluate("document.documentElement.scrollWidth"),
                }
            report[f"app-{label}-errors"] = errs
            ctx.close()
        b.close()
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "r1")

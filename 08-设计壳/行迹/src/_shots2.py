import time, tempfile, shutil, base64, json
from pathlib import Path
from PIL import Image
from _shots import boot, ROOT, VW

OUT = ROOT / "shots2"
OUT.mkdir(parents=True, exist_ok=True)
profile = tempfile.mkdtemp(prefix="sh2-")
p, c = boot(9340, profile)
missing = []


def shot(name):
    time.sleep(0.45)
    c.js("window.scrollTo(0,0); document.activeElement && document.activeElement.blur()")
    box = c.js("""(() => { const e=document.querySelector('.device'); const r=e.getBoundingClientRect();
        return {x:r.x, y:r.y, w:r.width, h:r.height}; })()""")
    data = c.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": True})
    raw = base64.b64decode(data["data"])
    tmp = OUT / (name + ".raw.png")
    tmp.write_bytes(raw)
    im = Image.open(tmp)
    s = im.width / float(VW)
    pad = 9 * s
    crop = (int(box["x"] * s - pad), int(box["y"] * s - pad),
            int((box["x"] + box["w"]) * s + pad), int((box["y"] + box["h"]) * s + pad))
    im.crop(crop).save(OUT / (name + ".png"))
    tmp.unlink()


def click(sel, n=0, pause=0.3):
    ok = c.js(f"""(() => {{ const es=[...document.querySelectorAll({json.dumps(sel)})];
        if(!es.length) return false; es[{n}].click(); return true; }})()""")
    if not ok:
        missing.append((sel, n))
    time.sleep(pause)


def click_text(sel, text, pause=0.3):
    ok = c.js(f"""(() => {{ const es=[...document.querySelectorAll({json.dumps(sel)})];
        const e=es.find(x=>x.textContent.includes({json.dumps(text)})); if(!e) return false; e.click(); return true; }})()""")
    if not ok:
        missing.append((sel, text))
    time.sleep(pause)


def ensure_menu():
    c.js("""(() => { const m=document.getElementById('menu');
        if (!m || !m.classList.contains('on')) { const b=document.querySelector('[data-act="menu"]'); b&&b.click(); } })()""")
    time.sleep(0.45)


def close_menu():
    c.js("""(() => { const m=document.getElementById('menu');
        if (m && m.classList.contains('on')) { const b=document.querySelector('[data-act="menu"]'); b&&b.click(); } })()""")
    time.sleep(0.35)


try:
    c.send("Page.navigate", {"url": (ROOT / "index.html").as_uri()})
    time.sleep(1.8)

    shot("01-chat")
    click_text('[data-act="chip"]', "周末", 0.9)
    shot("02-ask")
    click('[data-act="chip"]', 0, 1.2)
    shot("03-generating")
    time.sleep(3.8)
    shot("04-result")
    click('[data-act="open-trip"]', 0, 0.5)
    shot("05-trip")
    click('[data-act="seg"]', 1, 0.5)
    shot("06-timeline")
    click('[data-act="seg"]', 0, 0.4)
    click('[data-act="checks"]', 0, 0.45)
    shot("07-checks")
    click('[data-act="checks"]', 0, 0.35)
    click('[data-act="weather"]', 0, 0.55)
    shot("08-route")
    click('[data-act="apply-change"]', 0, 0.6)
    shot("09-after")
    time.sleep(2.4)
    click('[data-act="day"]', 0, 0.55)
    shot("10-day")
    click('[data-act="swap"]', 0, 0.8)
    shot("11-stack")
    click('[data-act="close-all"]', 0, 0.4)
    click('[data-act="tab"]', 2, 0.5)
    shot("12-budget")
    click('[data-act="cat"]', 0, 0.45)
    shot("13-budget-open")
    click('[data-act="tab"]', 1, 0.4)
    click('[data-act="export"]', 0, 0.5)
    shot("14-export")
    click('[data-act="back"]', 0, 0.4)
    ensure_menu()
    shot("15-menu")
    close_menu()

    # 空状态：重新开始后切到行程 tab
    ensure_menu()
    click('[data-act="reset"]', 0, 0.8)
    click('[data-act="tab"]', 1, 0.6)
    shot("16-empty")
    click('[data-act="tab"]', 0, 0.4)

    # 失败态
    ensure_menu()
    click('[data-act="demo-fail"]', 0, 1.2)
    shot("17-fail")
    print("MISSING", json.dumps(missing, ensure_ascii=False))
finally:
    c.close()
    p.terminate()
    time.sleep(0.3)
    try:
        p.kill()
    except Exception:
        pass
    shutil.rmtree(profile, ignore_errors=True)

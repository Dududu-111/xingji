"""整窗截图：验证不同窗口尺寸下外框都在（1440x900 / 1280x800 / 900x700）。"""
import time, tempfile, shutil, base64
from PIL import Image
import _shots as SH
from _shots import boot, ROOT

SIZES = [(1440, 900, "laptop-1440x900"), (1280, 800, "laptop-1280x800"), (900, 700, "small-900x700")]
OUT = ROOT / "shots-proof"
OUT.mkdir(exist_ok=True)

for w, h, name in SIZES:
    profile = tempfile.mkdtemp(prefix="pf-")
    p, c = boot(9350, profile, width=w, height=h, dsf=1)
    try:
        c.send("Page.navigate", {"url": (ROOT / "index.html").as_uri()})
        time.sleep(2.0)
        c.js("(()=>{const e=[...document.querySelectorAll('[data-act=\"chip\"]')].find(x=>/周末/.test(x.textContent)); e&&e.click();})()")
        time.sleep(0.8)
        c.js("document.querySelectorAll('[data-act=\"chip\"]')[0].click()")
        time.sleep(4.6)
        c.js("document.querySelector('[data-act=\"open-trip\"]').click()")
        time.sleep(0.6)
        fit = c.js("getComputedStyle(document.documentElement).getPropertyValue('--fit')")
        data = c.send("Page.captureScreenshot", {"format": "png"})
        (OUT / (name + ".png")).write_bytes(base64.b64decode(data["data"]))
        print(name, "fit=", fit.strip())
    finally:
        c.close()
        p.terminate()
        time.sleep(0.3)
        try:
            p.kill()
        except Exception:
            pass
        shutil.rmtree(profile, ignore_errors=True)

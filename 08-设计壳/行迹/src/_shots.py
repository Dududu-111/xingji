import json, os, sys, time, tempfile, pathlib, shutil, base64, subprocess
import websocket
from PIL import Image

CHROME = pathlib.Path(os.environ["LOCALAPPDATA"]) / "ms-playwright" / "chromium-1248" / "chrome-win64" / "chrome.exe"
ROOT = pathlib.Path(r"D:\Dongxiaoku\行迹-v2")
VW = 520


class CDP:
    def __init__(self, port):
        self.port = port
        self.id = 0
        self.msgs = []
        pages = []
        for _ in range(80):
            try:
                import urllib.request
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1) as r:
                    pages = json.loads(r.read())
                pages = [p for p in pages if p.get("type") == "page" and not p.get("url", "").startswith("chrome")]
                if pages:
                    break
            except Exception:
                pass
            time.sleep(0.25)
        if not pages:
            raise RuntimeError("chrome did not come up")
        self.ws = websocket.create_connection(pages[0]["webSocketDebuggerUrl"], timeout=30, max_size=64 * 1024 * 1024)
        self.send("Page.enable")
        self.send("Runtime.enable")
        self.send("Log.enable")

    def send(self, method, params=None):
        self.id += 1
        mid = self.id
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == mid:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m.get("result", {})
            self.msgs.append(m)

    def js(self, expr):
        r = self.send("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        return r.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


def boot(port, profile, width=VW, height=1000, dsf=2):
    args = [str(CHROME), "--headless=new", f"--remote-debugging-port={port}", f"--user-data-dir={profile}",
            f"--window-size={width},{height}", "--no-first-run", "--no-default-browser-check",
            "--disable-extensions", "--disable-gpu", "--hide-scrollbars", "--force-color-profile=srgb",
            "--allow-file-access-from-files", "about:blank"]
    p = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = CDP(port)
    c.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": dsf, "mobile": False})
    return p, c


def run(html, outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    profile = tempfile.mkdtemp(prefix="cdp-prof-")
    p, c = boot(9333, profile)
    errors = []

    def shot(name):
        time.sleep(0.45)
        c.js("window.scrollTo(0,0); document.activeElement && document.activeElement.blur()")
        box = c.js("""(() => { const e=document.querySelector('.device'); const r=e.getBoundingClientRect();
            return {x:r.x, y:r.y, w:r.width, h:r.height}; })()""")
        data = c.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": True})
        raw = base64.b64decode(data["data"])
        tmp = outdir / (name + ".raw.png")
        tmp.write_bytes(raw)
        im = Image.open(tmp)
        s = im.width / float(VW)
        crop = (int(box["x"] * s), int(box["y"] * s), int((box["x"] + box["w"]) * s), int((box["y"] + box["h"]) * s))
        im.crop(crop).save(outdir / (name + ".png"))
        tmp.unlink()

    def click(sel, n=0):
        ok = c.js(f"""(() => {{ const es=[...document.querySelectorAll({json.dumps(sel)})];
            if(!es.length) return false; es[{n}].click(); return true; }})()""")
        if not ok:
            errors.append(("missing", sel, n))
        time.sleep(0.22)

    try:
        c.send("Page.navigate", {"url": html.as_uri()})
        time.sleep(1.8)

        shot("01-chat")
        c.js("(()=>{const e=[...document.querySelectorAll('[data-act=\"chip\"]')].find(x=>/周末/.test(x.textContent)); if(e) e.click();})()")
        time.sleep(0.85)
        shot("02-ask")
        click('[data-act="chip"]', 0)          # 450 够
        time.sleep(1.0)
        shot("03-generating")
        time.sleep(3.8)
        shot("04-result")
        click('[data-act="open-trip"]')
        time.sleep(0.55)
        shot("05-trip")
        click('[data-act="weather"]')
        time.sleep(0.55)
        shot("06-route")
        click('[data-act="apply-change"]')
        time.sleep(0.7)
        shot("07-after")
        click('[data-act="day"]', 0)
        time.sleep(0.55)
        shot("08-day")
        click('[data-act="swap"]', 0)
        time.sleep(0.75)
        shot("09-stack")
        c.js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
        time.sleep(0.45)
        click('[data-act="back"]')
        time.sleep(0.35)
        click('[data-act="tab"][data-tab="budget"]')
        time.sleep(0.45)
        shot("10-budget")
        click('[data-act="tab"][data-tab="trip"]')
        time.sleep(0.35)
        click('[data-act="export"]')
        time.sleep(0.55)
        shot("11-export")
        click('[data-act="back"]')
        time.sleep(0.35)
        click('[data-act="menu"]')
        time.sleep(0.4)
        shot("12-menu")

        dims = c.js("""(() => { const q=s=>document.querySelector(s), r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]};
          const sc=q('#app');
          return {phone:r(q('.phone')), app:[sc.clientWidth, sc.clientHeight], overX: document.documentElement.scrollWidth > window.innerWidth,
                  view:q('.view')?r(q('.view')):null, bodyScroll: document.body.scrollHeight}; })()""")
        print("DIMS", json.dumps(dims, ensure_ascii=False))

        bad = []
        for m in c.msgs:
            meth = m.get("method")
            if meth == "Log.entryAdded":
                e = m["params"]["entry"]
                if e.get("level") in ("error", "warning"):
                    bad.append((e.get("level"), e.get("text")[:220]))
            elif meth == "Runtime.exceptionThrown":
                bad.append(("exception", json.dumps(m["params"].get("exceptionDetails", {}), ensure_ascii=False)[:400]))
        print("CONSOLE", json.dumps(bad, ensure_ascii=False) if bad else "clean")
    finally:
        c.close()
        p.terminate()
        time.sleep(0.4)
        try:
            p.kill()
        except Exception:
            pass
        shutil.rmtree(profile, ignore_errors=True)
    return errors


if __name__ == "__main__":
    html = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "index.html")
    out = ROOT / (sys.argv[2] if len(sys.argv) > 2 else "shots")
    print("MISSING", run(html, out))


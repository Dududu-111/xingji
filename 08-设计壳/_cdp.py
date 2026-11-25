import json, os, subprocess, sys, time, tempfile, pathlib, shutil, urllib.request
import websocket
from PIL import Image

CHROME = pathlib.Path(os.environ["LOCALAPPDATA"]) / "ms-playwright" / "chromium-1248" / "chrome-win64" / "chrome.exe"

ROOT = pathlib.Path(r"D:\Dongxiaoku\行迹-shell")

class CDP:
    def __init__(self, port):
        self.port = port
        self.id = 0
        self.msgs = []
        pages = []
        for _ in range(80):
            try:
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
        url = pages[0]["webSocketDebuggerUrl"]
        self.ws = websocket.create_connection(url, timeout=30, max_size=64 * 1024 * 1024)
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


def boot(port, profile, width=520, height=1000, dsf=2):
    args = [
        str(CHROME),
        "--headless=new",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={profile}",
        f"--window-size={width},{height}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-color-profile=srgb",
        "about:blank",
    ]
    p = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = CDP(port)
    c.send("Emulation.setDeviceMetricsOverride",
           {"width": width, "height": height, "deviceScaleFactor": dsf, "mobile": False})
    return p, c


def run(html, outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    url = html.as_uri()
    profile = tempfile.mkdtemp(prefix="cdp-prof-")
    port = 9333
    p, c = boot(port, profile)
    errors = []
    try:
        c.send("Page.navigate", {"url": url})
        time.sleep(1.6)
        c.js("window.scrollTo(0,0)")

        def hover_none():
            c.js("document.activeElement && document.activeElement.blur()")

        def shot(name):
            time.sleep(0.42)
            hover_none()
            box = c.js("""(() => { const e=document.querySelector('.device'); const r=e.getBoundingClientRect();
                return {x:r.x, y:r.y, w:r.width, h:r.height}; })()""")
            data = c.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": True})
            import base64
            raw = base64.b64decode(data["data"])
            tmp = outdir / (name + ".raw.png")
            tmp.write_bytes(raw)
            im = Image.open(tmp)
            s = im.width / 520.0
            crop = (int(box["x"] * s), int(box["y"] * s), int((box["x"] + box["w"]) * s), int((box["y"] + box["h"]) * s))
            im.crop(crop).save(outdir / (name + ".png"))
            tmp.unlink()

        def click(sel, x=None):
            s = sel if x is None else f'{sel}[data-x="{x}"]'
            ok = c.js(f"""(() => {{ const e=document.querySelector({json.dumps(s)}); if(!e) return false; e.click(); return true; }})()""")
            if not ok:
                errors.append(("missing", s))
            time.sleep(0.28)

        shot("01-trip")
        click('[data-act="strip"]'); shot("02-checks")
        click('[data-act="strip"]')
        click('[data-act="day"]', "0"); shot("03-day")
        click('[data-act="replace"]', "d1p1"); shot("04-replace")
        c.js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); time.sleep(0.2)
        click('[data-act="back"]')
        click('[data-act="route"]'); shot("05-route")
        click('[data-act="apply-route"]'); time.sleep(0.4)
        click('[data-act="day"]', "1"); shot("06-day-after-route")
        click('[data-act="back"]')
        click('[data-act="tab"]', "budget"); shot("07-budget")
        click('[data-act="cat"]', "food"); shot("08-budget-open")
        click('[data-act="tab"]', "timeline"); click('[data-act="ev"]', "4"); shot("09-timeline")
        click('[data-act="tab"]', "export"); click('[data-act="qr"]'); shot("10-export")
        click('[data-act="tab"]', "trip"); click('[data-act="menu"]'); shot("11-menu")
        click('[data-act="demo"]', "empty"); shot("12-empty")
        click('[data-act="generate"]'); time.sleep(0.5); shot("13-loading")
        time.sleep(2.9)
        click('[data-act="menu"]'); click('[data-act="demo"]', "error"); shot("14-error")
        click('[data-act="demo"]', "normal"); time.sleep(0.3)

        dims = c.js("""(() => { const q=s=>document.querySelector(s), r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]};
          const sc=q('#screen');
          return {phone:r(q('.phone')), screen:[sc.clientWidth, sc.clientHeight], scroll:sc.scrollHeight,
                  card:r(q('.daycard')), hd:r(q('.hd')),
                  overX: document.documentElement.scrollWidth > window.innerWidth}; })()""")
        print("DIMS", json.dumps(dims, ensure_ascii=False))

        bad = []
        for m in c.msgs:
            meth = m.get("method")
            if meth == "Log.entryAdded":
                e = m["params"]["entry"]
                if e.get("level") in ("error", "warning"):
                    bad.append((e.get("level"), e.get("text")))
            elif meth == "Runtime.exceptionThrown":
                bad.append(("exception", json.dumps(m["params"].get("exceptionDetails", {}), ensure_ascii=False)[:300]))
        if bad:
            print("CONSOLE", json.dumps(bad, ensure_ascii=False))
        else:
            print("CONSOLE clean")
    finally:
        c.close()
        p.terminate()
        time.sleep(0.4)
        try: p.kill()
        except Exception: pass
        shutil.rmtree(profile, ignore_errors=True)
    return errors


if __name__ == "__main__":
    html = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "shell.html")
    out = ROOT / (sys.argv[2] if len(sys.argv) > 2 else "shots")
    errs = run(html, out)
    print("MISSING", errs)

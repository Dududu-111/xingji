import time,tempfile,shutil,base64,os
from _shots import boot, ROOT, VW
from PIL import Image
out=ROOT/"shots3"; out.mkdir(exist_ok=True)
profile=tempfile.mkdtemp(prefix="pf-")
p,c=boot(9379,profile,width=520,height=1000,dsf=2)
def shot(name, pad=9):
    b=c.js("(()=>{const r=document.querySelector('.device').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()")
    data=c.send("Page.captureScreenshot",{"format":"png","captureBeyondViewport":True})
    tmp=ROOT/"_raw.png"; tmp.write_bytes(base64.b64decode(data["data"]))
    im=Image.open(tmp); s=im.width/float(VW); pd=pad*s
    im.crop((int(b["x"]*s-pd),int(b["y"]*s-pd),int((b["x"]+b["w"])*s+pd),int((b["y"]+b["h"])*s+pd))).save(out/(name+".png"))
    os.remove(tmp); print("shot",name)
def clickjs(expr,sleep=.6):
    c.js(expr); time.sleep(sleep)
try:
    c.send("Page.navigate",{"url":(ROOT/"index.html").as_uri()}); time.sleep(2.2)
    for pid in ["qingao","zongbing","guangji","paifang","xiaogongyuan","ferry"]:
        clickjs("document.querySelector('[data-act=\"pick\"][data-v=\"%s\"]').click()"%pid, .3)
    time.sleep(3.0)
    clickjs("document.querySelector('.view').scrollTop = 640", .6)
    shot("a2-picked")
    clickjs("document.querySelector('[data-act=\"go-plan\"]').click()", 1.2)
    shot("a3-plan")
    clickjs("document.querySelector('[data-act=\"point\"]').click()", 1.0)
    shot("a5-day")
    clickjs("document.querySelector('[data-act=\"back\"]').click()", .8)
    clickjs("document.querySelector('[data-tab=\"budget\"]').click()", .9)
    shot("a6-budget")
    clickjs("document.querySelector('[data-act=\"tab\"][data-tab=\"plan\"]').click()", .8)
    clickjs("document.querySelector('[data-act=\"export\"]').click()", 1.0)
    shot("a7-export")
    clickjs("document.querySelector('[data-act=\"back\"]').click()", .7)
    clickjs("document.querySelector('[data-act=\"ai\"]').click()", 1.0)
    shot("a8-ai")
    print("ERRS:", c.js("JSON.stringify(window.__errs||'ok')"))
finally:
    c.close(); p.terminate(); time.sleep(.3)
    try:p.kill()
    except Exception:pass
    shutil.rmtree(profile,ignore_errors=True)

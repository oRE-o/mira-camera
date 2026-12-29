"""Smoke test on the disposable Actions emulator, never on a personal phone."""
from pathlib import Path
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET

if os.getenv("GITHUB_ACTIONS") != "true" or os.getenv("ANDROID_SERIAL") != "emulator-5554":
    raise SystemExit("Requires the dedicated CI emulator")

out = Path("tmp/virtual-android")
out.mkdir(parents=True,exist_ok=True)

def adb(*args):
    return subprocess.check_output(["adb", "-s", "emulator-5554", *args], timeout=30)

def shell(*args):
    return adb("shell", *args).decode(errors="replace").strip()

def screen(name):
    (out/(name+".png")).write_bytes(adb("exec-out", "screencap", "-p"))

def scan():
    shell("uiautomator", "dump", "/sdcard/mira-window.xml")
    content = adb("exec-out", "cat", "/sdcard/mira-window.xml")
    return ET.fromstring(content)

def find(*names, tap=False):
    for _ in range(5):
        ui=scan()
        rows=list(ui.iter("node"))
        for row in rows:
            label=(row.get("text") or row.get("content-desc") or "").strip()
            if label in names:
                if tap:
                    x1,y1,x2,y2=map(int,re.findall(r"\d+",row.get("bounds")))
                    shell("input","tap",str((x1+x2)//2),str((y1+y2)//2))
                    time.sleep(1)
                return
        time.sleep(2)
    print("Visible controls:",[r.get("text") or r.get("content-desc") for r in rows][:65])
    raise AssertionError(names)

try:
    print(shell("am","start","-W","-n","io.github.oreo.mira/.MainActivity"))
    time.sleep(5)
    screen("01-home")
    find("Edit photo","사진 편집","写真編集",tap=True)
    screen("02-gallery")
    find("Mask","마스크","マスク",tap=True)
    time.sleep(6)
    screen("03-face")
    find("Auto","자동","自動",tap=True)
    time.sleep(1)
    screen("04-edited")
    find("Save","저장","保存",tap=True)
    time.sleep(1)
    screen("05-save")
    find("Save to gallery","갤러리에 저장","ギャラリーに保存",tap=True)
    time.sleep(2)
    screen("06-saved")
    files=shell("ls","/sdcard/Pictures/Mira").splitlines()
    assert len(files)==1 and re.fullmatch("Mira-[0-9]+[.]jpg",files[0]),files
    data=adb("exec-out","cat","/sdcard/Pictures/Mira/"+files[0])
    assert data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9") and len(data)>10000
    print("Offline sample exported to MediaStore",len(data),"bytes")
    shell("input","keyevent","KEYCODE_BACK")
    time.sleep(1)
    find("Save","저장","保存")
except Exception:
    screen("error")
    print("\n".join(shell("logcat","-d","-t","700").splitlines()[-20:]))
    print("\n".join(x for x in shell("logcat","-d","-t","1600").splitlines()
                    if "chromium" in x or "FATAL EXCEPTION" in x)[-2500:])
    raise

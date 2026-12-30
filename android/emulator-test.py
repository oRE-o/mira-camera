"""Smoke test on the disposable Actions emulator, never on a personal phone."""
from pathlib import Path
import base64
import json
import os
import re
import struct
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

# Pull evidence from the accessibility tree and exported file. GPU readback
# through screencap can crash the headless emulator on shared CI runners.
checkpoint = None

def screen(name):
    global checkpoint
    checkpoint = name

def scan():
    global checkpoint
    # On a cold emulator WebView may still be loading or resizing the window.
    target = "/data/local/tmp/mira-window.xml"
    # UIAutomation can die during an accessibility service restart on a
    # cold emulator. Never read a previous XML dump or replay the tap.
    for attempt in range(3):
        try:
            message = shell("uiautomator", "dump", target)
            break
        except subprocess.CalledProcessError as exc:
            if exc.returncode != 137 or attempt == 2:
                raise
            print("Retrying interrupted accessibility scan", attempt + 1)
            time.sleep(2)
    if "dumped to" not in message:
        print("Waiting for the active window", message[:180])
        return []
    content = adb("exec-out", "cat", target)
    try:
        rows = list(ET.fromstring(content).iter("node"))
        if checkpoint and len(rows) > 4:
            (out/(checkpoint+".xml")).write_bytes(content)
            checkpoint = None
        return rows
    except ET.ParseError:
        print("Waiting for complete UI tree", content[:90])
        return []

def find(*names, tap=False, attempts=12, optional=False):
    for _ in range(attempts):
        rows=scan()
        for row in rows:
            label=(row.get("text") or row.get("content-desc") or "").strip()
            # DocumentsUI appends size and time to its spoken filename.
            if label in names or (label.startswith("Mira-") and label.split(",", 1)[0] in names):
                if tap:
                    x1,y1,x2,y2=map(int,re.findall(r"\d+",row.get("bounds")))
                    shell("input","tap",str((x1+x2)//2),str((y1+y2)//2))
                    time.sleep(1)
                return True
        time.sleep(2)
    if optional:
        return False
    print("Visible controls:",[r.get("text") or r.get("content-desc") for r in rows][:65])
    raise AssertionError(names)

def check_chooser(kind):
    # Only open and cancel the system chooser. Never select a recipient.
    find("Share","공유","共有",tap=True)
    for _ in range(10):
        active=shell("dumpsys", "activity", "activities")
        if any(("ChooserActivity" in line or "intentresolver" in line)
               and ("ResumedActivity" in line or "topResumedActivity" in line)
               for line in active.splitlines()):
            break
        time.sleep(1)
    else:
        screen("missing-chooser")
        scan()
        raise AssertionError("Android chooser did not open for "+kind)
    print("Android",kind,"chooser opened")
    shell("input","keyevent","KEYCODE_BACK")
    time.sleep(2)
    find("Share","공유","共有")

def check_filter_package():
    from effect_fixture import make_effect

    fixture = Path("tmp/Mira-Prism.tar.zst")
    fixture.write_bytes(make_effect())
    adb("push",str(fixture),"/sdcard/Download/"+fixture.name)
    screen("08-filter")
    find("Filters","필터","フィルター",tap=True)
    find("Import filter","필터 가져오기","フィルターを読み込む",tap=True)
    screen("08-files")
    names = (fixture.name,fixture.stem,"Mira-Prism")
    if not find(*names,tap=True,attempts=2,optional=True):
        find("Show roots",tap=True)
        find("Downloads",tap=True)
        screen("08-downloads")
        find(*names,tap=True)
    screen("08-prism")
    find("Delete LUT","색상표 삭제","LUTを削除")
    find("Toggle contacts for this filter","이 필터의 렌즈","このフィルターのカラコン",tap=True)
    print("Imported a .tar.zst color table and switched on its embedded test lens")


def check_preset_file():
    # Seed the disposable device with a 33^3 identity LUT. This forces an
    # actual multi-chunk file share instead of a text link.
    item = json.loads(Path("docs/examples/knight.json").read_text())
    item["shapes"]["waist"]["pin"] = [0.3, 0.6]
    axis = [255 * i / 32 for i in range(33)]
    table = b"".join(struct.pack("<fff",r,g,b) for b in axis for g in axis for r in axis)
    item["color"] = {"size":33, "rgb":base64.b64encode(table).decode("ascii")}
    fixture = Path("tmp/Mira-Grid.json")
    fixture.write_text(json.dumps(item))
    adb("push",str(fixture),"/sdcard/Download/"+fixture.name)
    screen("09-tools")
    find("Presets","프리셋","プリセット",tap=True)
    screen("10-presets")
    find("Import preset","프리셋 가져오기","プリセットを読み込む",tap=True)
    screen("11-files")
    if not find(fixture.name,fixture.stem,tap=True,attempts=2,optional=True):
        find("Show roots",tap=True)
        find("Downloads",tap=True)
        screen("12-downloads")
        find(fixture.name,fixture.stem,tap=True)
    screen("13-cube")
    find("Include reshaping","얼굴·체형 보정 포함","顔・体型補正を含む",tap=True)
    check_chooser("CUBE JSON")
    folder = "/sdcard/Download/Mira"
    files = shell("ls",folder).splitlines()
    assert len(files)==1 and re.fullmatch("Mira-[0-9]+[.]json",files[0]),files
    data = adb("exec-out","cat",folder+"/"+files[0])
    assert json.loads(data)=={**item, "shapes":{}}, "unexpected CUBE data or portrait settings"
    listing = shell("content","query","--uri","content://media/external/downloads",
                    "--projection","_display_name:is_pending:mime_type:relative_path")
    row = next((line for line in listing.splitlines() if files[0] in line), "")
    assert all(text in row for text in ("is_pending=0","application/json","Download/Mira")), listing[:500]
    print("CUBE data matched with reshaping excluded",len(data),"bytes",row)
    check_chooser("same JSON")
    assert shell("ls",folder).splitlines()==files, "chooser retry saved a duplicate"
    print("Reused the same JSON after cancellation")

def check_video():
    # This CI device has only the emulator's software front camera.
    package = "io.github.oreo.mira"
    shell("pm", "grant", package, "android.permission.CAMERA")
    shell("am", "start", "-S", "-W", "-n", package + "/.MainActivity")
    time.sleep(6)
    screen("14-camera")
    find("Camera", "카메라", "カメラ", tap=True)
    screen("15-preview")
    find("Record without audio", "무음 녹화 시작", "無音録画を開始", tap=True)
    time.sleep(3)
    # The recording timer can keep UIAutomator from reaching idle. Android's
    # Back gesture stops the recorder without having to read a moving label.
    shell("input", "keyevent", "KEYCODE_BACK")
    screen("16-video")
    find("Save video", "영상 저장", "動画を保存")
    # Check elapsed playback, not just a decoded poster or a saved file.
    find("play", "Play", "재생", "再生", tap=True)
    for attempt in range(5):
        screen("16-playback-" + str(attempt))
        labels = [n.get("text") or n.get("content-desc") or "" for n in scan()]
        elapsed = next((label for label in labels
                        if re.match(r"(?:elapsed time:\s*)?0:0[1-9]", label, re.I)), None)
        if elapsed:
            print("WebView playback advanced", elapsed)
            break
        time.sleep(1)
    find("Save to gallery", "갤러리에 저장", "ギャラリーに保存", tap=True)
    screen("17-saved")
    check_chooser("video")
    folder = "/sdcard/Movies/Mira"
    files = shell("ls", folder).splitlines()
    assert len(files) == 1 and re.fullmatch("Mira-[0-9]+[.](mp4|webm)", files[0]), files
    name = files[0]
    ext = name.split(".")[-1]
    data = adb("exec-out", "cat", folder + "/" + name)
    assert len(data) > 1000
    if ext == "mp4":
        assert data[4:8] == b"ftyp"
    else:
        assert data.startswith(bytes.fromhex("1a45dfa3"))
    listing = shell("content", "query", "--uri", "content://media/external/video/media",
                    "--projection", "_display_name:is_pending:mime_type:relative_path:width:height:duration")
    row = next((line for line in listing.splitlines() if name in line), "")
    assert all(text in row for text in ("is_pending=0", "video/" + ext, "Movies/Mira")), listing[:500]
    print("Recorded video exported to MediaStore", len(data), "bytes", row)
    duration = re.search(r"duration=(\d+)", row)
    assert duration and int(duration.group(1)) >= 1000, row
    assert elapsed, ("No elapsed video time", labels[:40])
    check_chooser("same video")
    assert shell("ls", folder).splitlines() == files, "chooser retry saved a duplicate"
    print("Reused the same video after cancellation")

try:
    print(shell("am","start","-W","-n","io.github.oreo.mira/.MainActivity"))
    time.sleep(9)
    find("Edit photo","사진 편집","写真編集")
    # Use a QA input outside of the package, as on a fresh install.
    adb("push","tests/fixtures/masked.webp","/sdcard/Download/Mira-mask.webp")
    shell("am","broadcast","-a","android.intent.action.MEDIA_SCANNER_SCAN_FILE",
          "-d","file:///sdcard/Download/Mira-mask.webp")
    screen("01-home")
    find("Edit photo","사진 편집","写真編集",tap=True)
    screen("02-gallery")
    if not find("Mira-mask.webp","Mira-mask",tap=True,attempts=3,optional=True):
        find("Show roots",tap=True)
        find("Downloads",tap=True)
        find("Mira-mask.webp","Mira-mask",tap=True)
    find("Reshape","얼굴·체형","顔・体型",tap=True)
    find("Mask","마스크","マスク",tap=True)
    time.sleep(6)
    screen("03-face")
    find("Show area","범위 보기","範囲表示",tap=True)
    print("Tracked photo mesh enabled")
    find("Eyes","눈","目",tap=True)
    screen("04-eyes")
    find("Eye size","눈 크기","目の大きさ")
    find("Eye width","눈 폭","目の横幅",tap=True)
    find("Zoom to selection","선택 부위 확대","選択部分を拡大",tap=True)
    find("Eye width +","눈 폭 +","目の横幅 +",tap=True)
    screen("04a-zoomed-eyes")
    find("Show area","범위 보기","範囲表示",tap=True)
    print("Adjusted eye width and hid the area guide")
    find("Full screen","사진 크게 보기","全画面表示",tap=True)
    find("Compare original","원본 비교","元の写真と比較",tap=True)
    screen("04b-original")
    find("Compare original","원본 비교","元の写真と比較",tap=True)
    # Back dismisses full screen and detail zoom separately, retaining the edit.
    shell("input","keyevent","4")
    find("Fit photo","사진 전체 보기","写真全体を表示")
    find("Eye width +","눈 폭 +","目の横幅 +")
    shell("input","keyevent","4")
    find("Zoom to selection","선택 부위 확대","選択部分を拡大")
    print("Zoomed in, compared original and returned to editing via Android Back")
    find("Face","얼굴","顔",tap=True)
    find("Auto","자동","自動",tap=True)
    time.sleep(3)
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
    (out/"gallery-output.jpg").write_bytes(data)
    # A file on disk is not sufficient. The gallery must see a published image.
    listing=shell("content","query","--uri","content://media/external/images/media",
                  "--projection","_display_name:is_pending:mime_type:relative_path")
    row=next((line for line in listing.splitlines() if files[0] in line), "")
    assert all(text in row for text in ("is_pending=0", "image/jpeg", "Pictures/Mira")), listing[:500]
    print("Offline sample exported to MediaStore",len(data),"bytes",row)
    check_chooser("image")
    shell("input","keyevent","KEYCODE_BACK")
    time.sleep(1)
    find("Save","저장","保存")
    shell("input","keyevent","KEYCODE_BACK")
    time.sleep(2)
    if not find("Import photos","기기에서 가져오기","端末から選ぶ",tap=True,attempts=2,optional=True):
        find("Edit photo","사진 편집","写真編集",tap=True)
    time.sleep(2)
    screen("07-picker")
    names=(files[0], files[0][:-4])
    if not find(*names, tap=True, attempts=3, optional=True):
        # DocumentsUI can cache an empty Recent list on a fresh install.
        # Browse the image collection just as a user would, without passing
        # a URI directly to the app or bypassing the system chooser.
        print("Browsing the gallery because the output was missing in Recent")
        find("Show roots",tap=True)
        screen("07b-roots")
        find("Images",tap=True)
        screen("07c-images")
        if not find(*names, tap=True, attempts=2, optional=True):
            find("Mira",tap=True)
            screen("07d-album")
            find(*names, tap=True)
    time.sleep(3)
    find("Save","저장","保存")
    screen("08-imported")
    print("Opened the saved photo via the system document picker")
    check_filter_package()
    check_preset_file()
    check_video()
except Exception:
    if shell("getprop","sys.boot_completed") != "1":
        print("Android emulator disconnected")
        raise
    print("\n".join(shell("logcat","-d","-t","700").splitlines()[-20:]))
    print("\n".join(x for x in shell("logcat","-d").splitlines()
                    if "chromium" in x or "FATAL EXCEPTION" in x)[-2500:])
    raise

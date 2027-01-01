#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Składa instalatory z wydanie/panel. Na Macu składa wszystkie, na Linuksie win-x64 i linux-x64.

    python3 instalatory/zbuduj-instalatory.py                 wszystkie
    python3 instalatory/zbuduj-instalatory.py mac-arm64       jeden: mac-arm64, mac-x64, win-x64, linux-x64

Wynik: wydanie/instalatory/. Python i biblioteki leżą w wydanie/skladniki/ (opis w instalatory/README.md).
Z certyfikatem Apple „Developer ID Application” w pęku kluczy podpisuje nim aplikację, bez niego podpisuje ją lokalnie.
"""

import json
import os
import platform
import plistlib
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

TU = os.path.dirname(os.path.abspath(__file__))
K = os.path.dirname(TU)
PANEL, SKL = os.path.join(K, "wydanie", "panel"), os.path.join(K, "wydanie", "skladniki")
WYNIK, PRACA = os.path.join(K, "wydanie", "instalatory"), os.path.join(K, "wydanie", "praca")
NAZWA = "Turniejowy Asystent AI"
IKONY = os.path.join(TU, "ikony")
with open(os.path.join(PANEL, "wersja.json"), encoding="utf-8") as f:
    WERSJA = json.load(f)["wersja"]
PY = os.path.join(SKL, "linux-x64" if sys.platform == "linux" else "mac-arm64" if platform.machine() == "arm64" else "mac-x64", "python", "bin", "python3")       # ta sama wersja co w instalatorach, więc kompiluje dla wszystkich
ZBEDNE = ("idlelib", "ensurepip", "pydoc_data", "test", "turtledemo", "lib2to3", "site-packages/pip")


def sh(*p, **kw):
    subprocess.run([str(x) for x in p], check=True, **kw)


def kopia(skad, dokad):
    """Kopia przez klony APFS: szybka i prawie nie zajmuje dysku."""
    os.makedirs(os.path.dirname(dokad), exist_ok=True)
    sh("cp", "-Rc" if sys.platform == "darwin" else "-R", skad, dokad)


def srodek(system, cel):
    """python/ z bibliotekami, panel/, uruchom.py i ikona w jednym folderze."""
    shutil.rmtree(cel, ignore_errors=True)
    os.makedirs(cel)
    kopia(os.path.join(SKL, system, "python"), os.path.join(cel, "python"))
    lib = os.path.join(cel, "python", "Lib" if system.startswith("win") else "lib/python3.13")
    for z in ZBEDNE:
        shutil.rmtree(os.path.join(lib, z), ignore_errors=True)
    for z in ("include", "share", "libs", "Scripts"):
        shutil.rmtree(os.path.join(cel, "python", z), ignore_errors=True)
    b = os.path.join(SKL, "biblioteki-" + system)
    for n in os.listdir(b):
        if n not in ("bin", "__pycache__"):
            kopia(os.path.join(b, n), os.path.join(lib, "site-packages", n))
    sh(PY, "-m", "compileall", "-q", "-j", "4", "--invalidation-mode", "unchecked-hash", lib, stdout=subprocess.DEVNULL)
    kopia(PANEL, os.path.join(cel, "panel"))
    for n in ("uruchom.py", "ikony/ikona.png"):
        shutil.copy2(os.path.join(TU, n), cel)


def certyfikat():
    r = subprocess.run(["security", "find-identity", "-v", "-p", "codesigning"], capture_output=True, text=True).stdout
    return next((w.split('"')[1] for w in r.splitlines() if "Developer ID Application" in w), "-")


def mac(system):
    arch = "arm64" if system.endswith("arm64") else "x86_64"
    app = os.path.join(PRACA, system, NAZWA + ".app")
    shutil.rmtree(os.path.dirname(app), ignore_errors=True)
    os.makedirs(os.path.join(app, "Contents", "MacOS"))
    srodek(system, os.path.join(app, "Contents", "Resources"))
    shutil.copy2(os.path.join(IKONY, "ikona.icns"), os.path.join(app, "Contents", "Resources"))
    sh("swiftc", "-O", "-target", arch + "-apple-macos13.0", "-o", os.path.join(app, "Contents", "MacOS", "asystent"), os.path.join(TU, "Aplikacja.swift"))
    with open(os.path.join(app, "Contents", "Info.plist"), "wb") as f:
        plistlib.dump({"CFBundleName": NAZWA, "CFBundleDisplayName": NAZWA, "CFBundleIdentifier": "pl.progresscup.asystent", "CFBundleExecutable": "asystent",
                       "CFBundleIconFile": "ikona", "CFBundlePackageType": "APPL", "CFBundleShortVersionString": WERSJA, "CFBundleVersion": WERSJA,
                       "LSMinimumSystemVersion": "13.0", "NSHighResolutionCapable": True, "CFBundleDevelopmentRegion": "pl",
                       "CFBundleLocalizations": ["pl", "en"], "LSApplicationCategoryType": "public.app-category.productivity",
                       "NSHumanReadableCopyright": "Fundacja Warto Mieć Marzenia"}, f)
    cert = certyfikat()
    opcje = ["--force", "--sign", cert] + (["--options", "runtime", "--timestamp", "--entitlements", os.path.join(TU, "uprawnienia.plist")] if cert != "-" else [])
    maszynowe = []
    for folder, _, pliki in os.walk(os.path.join(app, "Contents", "Resources", "python")):
        for n in pliki:
            p = os.path.join(folder, n)
            if not os.path.islink(p):
                with open(p, "rb") as f:
                    if f.read(4) in (b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe"):
                        maszynowe.append(p)
    sh("codesign", *opcje, *maszynowe, stderr=subprocess.DEVNULL)
    sh("codesign", *opcje, app, stderr=subprocess.DEVNULL)
    sh("codesign", "--verify", "--deep", "--strict", app)
    dmg = os.path.join(WYNIK, "Turniejowy-Asystent-AI-Mac-" + ("Apple" if arch == "arm64" else "Intel") + ".dmg")
    ust = os.path.join(PRACA, system, "dmg.json")
    with open(ust, "w", encoding="utf-8") as f:
        json.dump({"title": NAZWA if arch == "arm64" else NAZWA + " Intel", "icon": os.path.join(IKONY, "ikona.icns"), "background": os.path.join(IKONY, "tlo-dmg.png"), "icon-size": 128,
                   "window": {"position": {"x": 300, "y": 200}, "size": {"width": 640, "height": 400}}, "format": "ULFO",
                   "contents": [{"x": 170, "y": 190, "type": "file", "path": app}, {"x": 470, "y": 190, "type": "link", "path": "/Applications"}]}, f)
    if os.path.exists(dmg):
        os.remove(dmg)
    sh(os.path.join(SKL, "narzedzia", "bin", "dmgbuild"), "-s", ust, NAZWA, dmg, stdout=subprocess.DEVNULL)
    return dmg


def win(system):
    cel = os.path.join(PRACA, system)
    srodek(system, cel)
    shutil.copy2(os.path.join(IKONY, "ikona.ico"), cel)
    exe = os.path.join(WYNIK, "Turniejowy-Asystent-AI-Windows.exe")
    sh("makensis", "-V2", "-INPUTCHARSET", "UTF8", "-DZRODLO=" + cel, "-DWYNIK=" + exe, "-DWERSJA=" + WERSJA, "-DWERSJA4=" + ".".join((WERSJA.split(".") + ["0"] * 4)[:4]), "-DIKONA=" + os.path.join(IKONY, "ikona.ico"), os.path.join(TU, "instalator.nsi"),
       env=dict(os.environ, LC_ALL="en_US.UTF-8"))       # bez tego makensis odrzuca polskie znaki
    return exe


def linux(system):
    cel = os.path.join(PRACA, system)
    srodek(system, cel)
    os.symlink("ikona.png", os.path.join(cel, ".DirIcon"))
    with open(os.path.join(cel, "turniejowy-asystent-ai.desktop"), "w", encoding="utf-8") as f:
        f.write("[Desktop Entry]\nType=Application\nName=" + NAZWA + "\nExec=AppRun\nIcon=ikona\nCategories=Office;\nTerminal=false\n")
    with open(os.path.join(cel, "AppRun"), "w", encoding="utf-8") as f:
        f.write('#!/bin/sh\nD="$(dirname "$(readlink -f "$0")")"\nexec "$D/python/bin/python3" -s -B "$D/uruchom.py" "$@"\n')
    os.chmod(os.path.join(cel, "AppRun"), 0o755)
    obraz, app = os.path.join(PRACA, system + ".squashfs"), os.path.join(WYNIK, "Turniejowy-Asystent-AI-Linux.AppImage")
    sh("mksquashfs", cel, obraz, "-noappend", "-all-root", "-no-xattrs", "-comp", "zstd", "-Xcompression-level", "19", "-no-progress", "-quiet")
    with open(app, "wb") as do:
        for p in (os.path.join(SKL, "runtime-x86_64"), obraz):
            with open(p, "rb") as f:
                shutil.copyfileobj(f, do)
    os.chmod(app, 0o755)
    os.remove(obraz)
    return app


if __name__ == "__main__":
    ktore = sys.argv[1:] or ["mac-arm64", "mac-x64", "win-x64", "linux-x64"]
    os.makedirs(WYNIK, exist_ok=True)
    with ThreadPoolExecutor(2) as w:
        for p in w.map(lambda s: {"mac": mac, "win": win, "lin": linux}[s[:3]](s), ktore):
            print(p, round(os.path.getsize(p) / 1e6, 1), "MB")

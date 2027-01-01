#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pobiera to, z czego powstają instalatory, do wydanie/skladniki/: Pythona, biblioteki, runtime AppImage i dmgbuild.

    python3 instalatory/pobierz-skladniki.py

Każdy plik Pythona i runtime ma zapisaną sumę. Inna suma przerywa budowanie.
"""

import hashlib
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

TU = os.path.dirname(os.path.abspath(__file__))
SKL = os.path.join(os.path.dirname(TU), "wydanie", "skladniki")
PYTHON = "https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.13.18%2B20261215-{}-install_only_stripped.tar.gz"
MANY = ["manylinux_2_28_x86_64", "manylinux_2_17_x86_64", "manylinux2014_x86_64", "manylinux_2_5_x86_64", "manylinux1_x86_64"]
MAC = ["macosx_13_0_{a}", "macosx_11_0_{a}", "macosx_13_0_universal2", "macosx_11_0_universal2", "macosx_10_13_universal2", "macosx_10_9_universal2"]
# system: (nazwa w wydaniu Pythona, suma, platformy pip, wersja cryptography)
SYSTEMY = {
    "mac-arm64": ("aarch64-apple-darwin", "d48c41b0e03bb060c3a87e18b00e4b1947671fb0286fa6c9066e1637f40c82c8", [m.format(a="arm64") for m in MAC], "51.0.1"),
    "mac-x64": ("x86_64-apple-darwin", "f42a1c210e73a27dcbecb5bafc0ef6733b5d9f2606c73fc714ecef3e3428cfc0", [m.format(a="x86_64") for m in MAC] + ["macosx_10_15_x86_64", "macosx_10_13_x86_64"], "48.0.1"),
    "win-x64": ("x86_64-pc-windows-msvc", "8eeb270d51cc9cd544cb6c314719f170b251859b61016ec7915494d016ef5932", ["win_amd64"], "51.0.1"),
    "linux-x64": ("x86_64-unknown-linux-gnu", "ff74eb4cbfedf13968cb04545b4626bbcd1c05bf976f7dbaa625cb5143ef44b7", MANY, "51.0.1"),
}
RUNTIME = ("https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64", "2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d")


def pobierz(adres, suma, cel):
    if not os.path.isfile(cel) or hashlib.sha256(open(cel, "rb").read()).hexdigest() != suma:
        for proba in range(4):
            try:
                with urllib.request.urlopen(adres, timeout=120) as r:
                    b = r.read()
                break
            except OSError:
                if proba == 3:
                    raise
                time.sleep(5 * (proba + 1))
        if hashlib.sha256(b).hexdigest() != suma:
            sys.exit("Inna suma pliku: " + adres)
        with open(cel, "wb") as f:
            f.write(b)
    return cel


def system(s):
    nazwa, suma, platformy, crypto = SYSTEMY[s]
    paczka = pobierz(PYTHON.format(nazwa), suma, os.path.join(SKL, s + ".tgz"))
    shutil.rmtree(os.path.join(SKL, s), ignore_errors=True)
    os.makedirs(os.path.join(SKL, s))
    subprocess.run(["tar", "-xzf", paczka, "-C", os.path.join(SKL, s)], check=True)      # suma sprawdzona wyżej
    cel = os.path.join(SKL, "biblioteki-" + s)
    shutil.rmtree(cel, ignore_errors=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--timeout", "20", "--retries", "8", "--no-deps", "--only-binary=:all:", "--python-version", "3.13",
                    "--implementation", "cp", "--target", cel, "-r", os.path.join(TU, "biblioteki.txt"), "cryptography==" + crypto]
                   + [x for p in platformy for x in ("--platform", p)], check=True)


if __name__ == "__main__":
    os.makedirs(SKL, exist_ok=True)
    pobierz(*RUNTIME, os.path.join(SKL, "runtime-x86_64"))
    with ThreadPoolExecutor(4) as w:
        list(w.map(system, SYSTEMY))
    n = os.path.join(SKL, "narzedzia")
    if sys.platform == "darwin" and not os.path.isfile(os.path.join(n, "bin", "dmgbuild")):
        subprocess.run([sys.executable, "-m", "venv", n], check=True)
        subprocess.run([os.path.join(n, "bin", "pip"), "install", "--quiet", "dmgbuild==1.6.5"], check=True)
    print(SKL)

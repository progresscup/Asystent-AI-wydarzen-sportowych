#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Próba gotowego instalatora na prawdziwym systemie: instaluje, uruchamia, pyta panel o stronę i zamyka.

    python3 instalatory/proba.py <plik instalatora>

Uruchamia ją GitHub Actions na Windowsie, Macu i Linuksie. Na własnym komputerze nie jest potrzebna.
"""

import glob
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request

NAZWA = "Turniejowy Asystent AI"
ADRES = "http://127.0.0.1:%s/" % os.environ.get("PANEL_PORT", "8790")
plik = os.path.abspath(sys.argv[1])
dane = tempfile.mkdtemp()
e = dict(os.environ, PANEL_DANE=dane, PANEL_BEZ_PRZEGLADARKI="1")
if plik.endswith(".exe"):
    subprocess.run([plik, "/S"], check=True, timeout=600)
    p = os.path.join(os.environ["LOCALAPPDATA"], "Programs", NAZWA)
    assert os.path.isfile(os.path.join(p, "Odinstaluj.exe")), "brak odinstalowania"
    assert glob.glob(os.path.join(os.environ["APPDATA"], "Microsoft", "Windows", "Start Menu", "Programs", NAZWA + ".lnk")), "brak skrótu w menu Start"
    polecenie = [os.path.join(p, "python", "python.exe"), "-s", "-B", os.path.join(p, "uruchom.py"), "--cicho"]
elif plik.endswith(".dmg"):
    dysk = tempfile.mkdtemp()
    subprocess.run(["hdiutil", "attach", "-nobrowse", "-readonly", "-mountpoint", dysk, plik], check=True, stdout=subprocess.DEVNULL)
    app = os.path.join(tempfile.mkdtemp(), NAZWA + ".app")
    subprocess.run(["ditto", os.path.join(dysk, NAZWA + ".app"), app], check=True)
    subprocess.run(["hdiutil", "detach", dysk, "-force"], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
    polecenie = [os.path.join(app, "Contents", "MacOS", "asystent")]
else:
    os.chmod(plik, 0o755)
    polecenie = [plik, "--appimage-extract-and-run", "--cicho"]

s = subprocess.Popen(polecenie, env=e, stdin=subprocess.PIPE)
strona = b""
for _ in range(120):
    try:
        strona = urllib.request.urlopen(ADRES, timeout=5).read()
        break
    except OSError:
        if s.poll() is not None:
            break
        time.sleep(1)
if b"<title>Panel turniejowy" not in strona:
    dziennik = os.path.join(dane, "panel.log")
    sys.exit("Panel nie wstał, kod %s\n%s" % (s.poll(), open(dziennik, encoding="utf-8").read() if os.path.isfile(dziennik) else "brak panel.log"))
stan = json.load(urllib.request.urlopen(ADRES + "api/aktualizacja", timeout=60))
print("Panel działa, wersja", stan.get("wersja"))
assert stan.get("wersja"), stan
s.stdin.close()
if plik.endswith(".dmg"):
    s.terminate()
print("Zamknięty, kod", s.wait(60))

# -*- coding: utf-8 -*-
"""Nowa wersja panelu: raz dziennie pyta progresscup.pl o numer, a wgrywa ją dopiero po kliknięciu w Ustawieniach.

Numer wydania stoi w wersja.json obok serwer.py. W folderze z .git (autor, git clone) nic się nie wgrywa.
Przed podmianą nowa wersja musi się uruchomić w osobnym folderze. Podmienione pliki zostają w stan/poprzednia-wersja,
folder stan/ i .venv zostają nietknięte, a własne logo i bohater (zmienione pliki w img/) nie są nadpisywane.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import zipfile

import siec

ADRES = "https://progresscup.pl/pobierz/"
KATALOG = os.path.dirname(os.path.abspath(__file__))
FOLDER = "asystent-turniejowy/"          # tak nazywa się folder w paczce
NIETYKALNE = {"stan", ".venv", ".git"}
LIMIT = 80_000_000
_wynik = {"kiedy": 0.0, "nowa": None}
_blokada = threading.Lock()


class Blad(Exception):
    pass


def _numer(w) -> tuple:
    return tuple(int(x) for x in w.split(".")) if isinstance(w, str) and re.fullmatch(r"\d{1,5}(\.\d{1,5}){0,3}", w) else ()


def _suma(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def _wydanie(katalog: str) -> dict:
    if os.path.exists(os.path.join(katalog, ".git")):
        return {}
    try:
        with open(os.path.join(katalog, "wersja.json"), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _bajty(plik: str, limit: int, czas: int) -> bytes:
    b, koncowy, _ = siec.bajty(ADRES + plik, limit + 1, czas)
    if not koncowy.startswith(ADRES) or len(b) > limit:
        raise Blad("Strona z nową wersją odpowiada inaczej niż zwykle.")
    return b


def _nowa(teraz: bool = False) -> dict | None:
    """Opis nowszej wersji albo None. Udany odczyt trzyma dobę, nieudany godzinę."""
    if not teraz and time.time() < _wynik["kiedy"]:
        return _wynik["nowa"]
    nowa, na = None, 3600
    try:
        d = json.loads(_bajty("wersja.json", 20_000, 8).decode("utf-8"))
        if not _numer(d.get("wersja")) or not re.fullmatch(r"[0-9a-f]{64}", str(d.get("sha256"))):
            raise ValueError("wersja.json")
        na = 86400
        nowa = d if _numer(d["wersja"]) > _numer(_wydanie(KATALOG).get("wersja")) else None
    except Exception:
        if teraz:
            raise Blad("Nie udało się połączyć ze stroną. Spróbuj później.")
    _wynik.update(kiedy=time.time() + na, nowa=nowa)
    return nowa


def stan(teraz: bool = False) -> dict:
    w = _wydanie(KATALOG).get("wersja")
    if not _numer(w):
        return {"wersja": "", "nowa": ""}
    n = _nowa(teraz)
    return {"wersja": w, "nowa": n["wersja"] if n else ""}


def _rozpakuj(paczka: bytes, dokad: str) -> list:
    with zipfile.ZipFile(io.BytesIO(paczka)) as z:
        wpisy = [i for i in z.infolist() if not i.is_dir()]
        if sum(i.file_size for i in wpisy) > 3 * LIMIT:
            raise Blad("Paczka z nową wersją jest uszkodzona.")
        pliki = []
        for i in wpisy:
            p = i.filename[len(FOLDER):]
            czesci = p.split("/")
            if not i.filename.startswith(FOLDER) or "\\" in p or ":" in p or any(c in ("", ".", "..") for c in czesci) or czesci[0].lower() in NIETYKALNE:
                raise Blad("Paczka z nową wersją jest uszkodzona.")
            cel = os.path.join(dokad, *czesci)
            os.makedirs(os.path.dirname(cel), exist_ok=True)
            with open(cel, "wb") as f:
                f.write(z.read(i))
            if p.endswith(".command"):
                os.chmod(cel, 0o755)
            pliki.append(p)
    return pliki


def _wlasny_obraz(p: str, sumy: dict) -> bool:
    """Obraz podmieniony przez organizatora na własny."""
    plik = os.path.join(KATALOG, p)
    if p not in sumy or not os.path.isfile(plik):
        return False
    with open(plik, "rb") as f:
        return _suma(f.read()) != sumy[p]


def _podmien(skad: str, pliki: list) -> None:
    kopia = os.path.join(KATALOG, "stan", "poprzednia-wersja")
    shutil.rmtree(kopia, ignore_errors=True)
    os.makedirs(kopia)
    zrobione = []
    try:
        for p in pliki:
            cel, stary = os.path.join(KATALOG, p), os.path.join(kopia, p)
            byl = os.path.isfile(cel)
            if byl:
                os.makedirs(os.path.dirname(stary), exist_ok=True)
                shutil.copy2(cel, stary)
            os.makedirs(os.path.dirname(cel), exist_ok=True)
            shutil.copy2(os.path.join(skad, p), cel + ".nowy")
            zrobione.append((cel, stary if byl else ""))
            os.replace(cel + ".nowy", cel)          # start.command jest właśnie czytany, więc nowy plik zamiast pisania w starym
    except OSError as e:
        for cel, stary in zrobione:
            if stary:
                shutil.copy2(stary, cel)
            elif os.path.exists(cel):
                os.remove(cel)
        raise Blad("Nie udało się zapisać nowej wersji: " + str(e)[:120] + ". Panel zostaje w obecnej.")


def zainstaluj() -> dict:
    if not _numer(_wydanie(KATALOG).get("wersja")):
        raise Blad("Ten folder nie jest wydaniem panelu.")
    if not _blokada.acquire(blocking=False):
        raise Blad("Nowa wersja już się wgrywa.")
    try:
        n = _nowa(True)
        if not n:
            raise Blad("Masz najnowszą wersję.")
        try:
            paczka = _bajty("asystent-turniejowy.zip?v=" + n["wersja"], LIMIT, 120)
        except OSError:
            raise Blad("Nie udało się pobrać nowej wersji. Spróbuj jeszcze raz.")
        if _suma(paczka) != n["sha256"]:
            raise Blad("Paczka z nową wersją jest uszkodzona.")
        with tempfile.TemporaryDirectory(prefix="panel-nowy-") as kat:
            pliki = _rozpakuj(paczka, kat)
            if _wydanie(kat).get("wersja") != n["wersja"]:
                raise Blad("Paczka z nową wersją jest uszkodzona.")
            try:
                proba = subprocess.run([sys.executable, "-B", "-c", "import serwer"], cwd=kat, capture_output=True, timeout=90).returncode
            except subprocess.TimeoutExpired:
                proba = 1
            if proba:
                raise Blad("Tej wersji nie da się wgrać stąd. Pobierz ją z progresscup.pl.")
            sumy = _wydanie(KATALOG).get("obrazy") or {}
            _podmien(kat, [p for p in pliki if not _wlasny_obraz(p, sumy)])
        return {"wersja": n["wersja"]}
    finally:
        _blokada.release()


def uruchom_ponownie() -> None:
    """Ten sam proces z nowym kodem, więc okno start.command działa dalej."""
    def ponow():
        time.sleep(0.7)
        if os.environ.get("PANEL_NADZORCA"):        # panel z instalatora: nowy proces uruchamia uruchom.py
            os._exit(75)
        os.execv(sys.executable, [sys.executable, os.path.join(KATALOG, "serwer.py")] + sys.argv[1:])
    threading.Thread(target=ponow, daemon=True).start()

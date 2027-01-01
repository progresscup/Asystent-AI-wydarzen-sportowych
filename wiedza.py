# -*- coding: utf-8 -*-
"""Wiedza marki poza panelem: dokumenty z folderów wskazanych w Ustawieniach i notatki z pamięci Claude.

Tu jest samo szukanie w plikach źródłowych. Ułożone z nich pliki tematyczne i spis prowadzi wiedza_md.py.
Szukanie odbywa się na tym komputerze, do modelu idą tylko znalezione fragmenty. Z pamięci Claude wchodzą wyłącznie notatki, w których pada nazwa marki,
bo ta sama pamięć trzyma też inne projekty. Wybór jest osobny dla każdej organizacji (org.py)."""

from __future__ import annotations

import datetime
import glob
import hashlib
import json
import logging
import math
import os
import re
import subprocess
import sys
import threading
import unicodedata
import zipfile

import org

PAMIEC = os.path.join(os.path.expanduser("~"), ".claude", "projects", "*", "memory", "*.md")
TYPY = (".md", ".txt", ".docx", ".pdf")
MAX_PLIKOW, MAX_ROZMIAR, LIMIT, KAWALEK = 1500, 15_000_000, 24_000, 1400
# archiwa to nieaktualne wersje; umowy i dokumenty dotacji mają dane osób i kwoty, więc nigdy nie idą do modelu
POMIN_FOLDER = re.compile(r"^[._~]|archiw|^umow|^programy ue$|^node_modules$|^stan$", re.I)
POMIN_PLIK = re.compile(r"^[._~]|poufn|has[lł][ao]|password|sekret|secret|credential|token|\bumow|changelog|^licen[cs]|^robots", re.I)
PUSTE = set("""ale albo ani bardzo bez bedzie beda byc byl byla bylo byly chce ci cie czy czym czyli daj dla dlaczego gdy gdzie go i ich ile im ja jak jaka jaki jakich jakie jakiego jakim jego jej jest jestem jeszcze juz
kiedy kogo komu kto ktora ktore ktory ktorych lub ma maja mam mamy mi mial mnie moj moja moje moze mozna na nad nam nas nasz nasza nasze naszego nie nim od ona one oni po pod podaj powiedz przez przy sie sa skad tak tam te
tego tej ten teraz to tu twoj ty tylko tym u w we wiesz wszystkie z za ze co cos zeby what when where who how the and our for are was were with did does""".split())
logging.getLogger("pypdf").setLevel(logging.CRITICAL)   # uwagi o budowie cudzych PDF-ów
_kesz: dict = {}
_blokada = threading.Lock()


def _prosto(t: str) -> str:
    return "".join(z for z in unicodedata.normalize("NFD", t.lower().replace("ł", "l")) if not unicodedata.combining(z))


def _ustawienia() -> dict:
    try:
        with open(org.plik("wiedza.json"), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    return {"foldery": [str(x) for x in d.get("foldery") or []], "pamiec": bool(d.get("pamiec"))}


def _zapisz(u: dict) -> None:
    p = org.plik("wiedza.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(u, f, ensure_ascii=False, indent=2)
    os.replace(p + ".tmp", p)


def _pliki(folder: str) -> list:
    wynik = []
    for d, podfoldery, nazwy in os.walk(folder):
        podfoldery[:] = sorted(x for x in podfoldery if not POMIN_FOLDER.search(unicodedata.normalize("NFC", x)))
        for n in sorted(nazwy):
            p = os.path.join(d, n)
            if n.lower().endswith(TYPY) and not POMIN_PLIK.search(unicodedata.normalize("NFC", n)) and not os.path.islink(p):
                try:
                    if os.path.getsize(p) <= MAX_ROZMIAR:
                        wynik.append(p)
                except OSError:
                    continue
                if len(wynik) >= MAX_PLIKOW:
                    return wynik
    return wynik


def _tekst(p: str) -> str:
    if p.lower().endswith(".docx"):
        with zipfile.ZipFile(p) as z:
            x = z.read("word/document.xml").decode("utf-8", "replace")
        x = re.sub(r"<w:tab/>|</w:tc>", " ", re.sub(r"</w:p>|<w:br/>", "\n", x))
        x = re.sub(r"<[^>]+>", "", x)
        return x.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    if p.lower().endswith(".pdf"):
        return _pdf(p)
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()


def _pdf(p: str) -> str:
    """Odczyt PDF trwa najdłużej, więc jego tekst zostaje na dysku do zmiany pliku."""
    k = os.path.join(org.STAN, "wiedza-pdf", hashlib.sha1(p.encode("utf-8")).hexdigest() + ".txt")
    try:
        if os.path.getmtime(k) >= os.path.getmtime(p):
            with open(k, encoding="utf-8") as f:
                return f.read()
    except OSError:
        pass
    import pypdf   # bez tej biblioteki PDF-y są pomijane, reszta działa
    t = _bez_danych("\n\n".join((s.extract_text() or "") for s in pypdf.PdfReader(p).pages[:60]))
    os.makedirs(os.path.dirname(k), exist_ok=True)
    with open(k, "w", encoding="utf-8", errors="replace") as f:
        f.write(t)
    return t


def _bez_danych(t: str) -> str:
    """Te same dane, które wycina js/nadzis-dane.js: e-maile, konta, telefony, PESEL."""
    t = re.sub(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", "(e-mail)", t)
    t = re.sub(r"\b(?:PL ?)?\d{2}(?:[ -]?\d{4}){6}\b", "(numer konta)", t)
    t = re.sub(r"(?<![\d\w./-])(?:\+\d{2}[ -]?)?\d{3}[ -]\d{3}[ -]\d{3}(?!\d)", "(telefon)", t)
    t = re.sub(r"((?:tel|kom|telefon)[a-z.]*:?\s*)(?:\+\d{2}[ -]?)?\d{9}(?!\d)", r"\1(telefon)", t, flags=re.I)
    return re.sub(r"(PESEL\W*)\d{11}", r"\1(PESEL)", t, flags=re.I).replace("<<<", "").replace(">>>", "")


def _kawalki(tekst: str) -> list:
    """Akapity łączone do ok. 1400 znaków; każdy kawałek pamięta nagłówek, pod którym stoi."""
    wynik, naglowek, bufor = [], "", ""

    def oddaj():
        nonlocal bufor
        if len(bufor.strip()) > 30:
            wynik.append((naglowek, bufor.strip()))
        bufor = ""
    for akapit in re.split(r"\n\s*\n|\n(?=#{1,4} )|\n(?=[|] )", tekst.replace("\r", "")):
        m = re.match(r"#{1,4} +(.+)", akapit.strip())
        if m:
            oddaj()
            naglowek = m.group(1).strip()[:120]
        for i in range(0, len(akapit), KAWALEK):
            if len(bufor) + len(akapit[i:i + KAWALEK]) > KAWALEK:
                oddaj()
            bufor += akapit[i:i + KAWALEK].strip() + "\n"
    oddaj()
    return wynik


def _wczytaj(p: str) -> tuple:
    """(data zmiany, kawałki, cały tekst do sprawdzenia nazwy marki); drugi raz z pamięci, dopóki plik się nie zmieni."""
    try:
        mt = os.path.getmtime(p)
    except OSError:
        return "", [], ""
    if p not in _kesz or _kesz[p][0] != mt:
        try:
            t = _bez_danych(unicodedata.normalize("NFC", _tekst(p)))
        except Exception:   # uszkodzony plik albo brak biblioteki nie zatrzymuje szukania
            t = ""
        _kesz[p] = (mt, [(n, k, _prosto(n + " " + k)) for n, k in _kawalki(t)], _prosto(t))
    return (datetime.date.fromtimestamp(mt).isoformat(),) + _kesz[p][1:]


def _dokumenty(u: dict, marka: list) -> list:
    """[(nazwa dla czytelnika, data, kawałki)] z folderów i z pamięci."""
    wynik = []
    with _blokada:
        for f in u["foldery"]:
            for p in _pliki(f):
                data, k, _ = _wczytaj(p)
                if k:
                    wynik.append((unicodedata.normalize("NFC", os.path.relpath(p, os.path.dirname(f))), data, k))
        if u["pamiec"]:
            nazwy = [x for x in (" ".join(_prosto(str(m)).split()) for m in marka + [os.path.basename(f) for f in u["foldery"]]) if len(x) > 3]
            for p in sorted(glob.glob(PAMIEC)):
                if os.path.basename(p) == "MEMORY.md" or os.path.basename(p).startswith("user_"):   # spis notatek i notatki o osobie
                    continue
                data, k, calosc = _wczytaj(p)
                if k and any(re.search(r"\b" + re.escape(n) + r"\b", calosc) for n in nazwy):
                    wynik.append(("pamięć Claude: " + os.path.basename(p)[:-3], data, k))
    return wynik


def _rdzenie(t: str) -> list:
    """Początki słów, żeby „medali” trafiało też w „medale”."""
    r = []
    for w in re.findall(r"[a-z0-9]+", _prosto(t)):
        if w in PUSTE or len(w) < 3 and not w.isdigit():
            continue
        x = w if w.isdigit() or len(w) < 5 else w[:max(4, len(w) - 3 if len(w) > 7 else len(w) - 2)]
        if x not in r:
            r.append(x)
    return r[:30]


def szukaj(pytanie: str, marka: list, limit: int = LIMIT, u: dict | None = None) -> str:
    """Fragmenty najlepiej pasujące do pytania, od najlepszego. Pusty tekst, gdy nic nie podpięto albo nic nie pasuje."""
    u = u or _ustawienia()
    rdzenie = _rdzenie(pytanie)
    if not rdzenie or not (u["foldery"] or u["pamiec"]):
        return ""
    wzory = [re.compile(r"\b" + re.escape(r)) for r in rdzenie]
    kandydaci = []
    for nazwa, data, kawalki in _dokumenty(u, marka):
        tytul = _prosto(nazwa)
        for n, k, prosty in kawalki:
            ile = [len(w.findall(prosty)) for w in wzory]
            if any(ile):
                kandydaci.append((ile, [bool(w.search(tytul) or w.search(_prosto(n))) for w in wzory], nazwa, data, n, k))
    if not kandydaci:
        return ""
    # słowo rzadkie w dokumentach waży więcej niż to, które pada wszędzie
    wagi = [math.log(1 + len(kandydaci) / (1 + sum(1 for c in kandydaci if c[0][i]))) + .1 for i in range(len(wzory))]
    ocena = lambda c: sum(w * ((1 + math.log(i) if i else 0) + (.6 if t else 0)) for w, i, t in zip(wagi, c[0], c[1]))
    wynik, razem, widziane = [], 0, set()
    for c in sorted(kandydaci, key=ocena, reverse=True):
        if c[5] in widziane:
            continue
        widziane.add(c[5])
        t = "[" + c[2] + ", zmieniony " + c[3] + (", " + c[4] if c[4] else "") + "]\n" + c[5]
        if razem + len(t) > limit:
            break
        wynik.append(t)
        razem += len(t)
    return "\n\n".join(wynik)


def stan() -> dict:
    import wiedza_md
    u = _ustawienia()
    return {"ok": True, "foldery": [{"adres": f, "nazwa": unicodedata.normalize("NFC", os.path.basename(f) or f), "jest": os.path.isdir(f), "plikow": len(_pliki(f))} for f in u["foldery"]],
            "pamiec": u["pamiec"], "jestPamiec": bool(glob.glob(PAMIEC)), "pliki": wiedza_md.stan()}


def _okno_wyboru() -> str:
    """Systemowe okno wyboru folderu. Pusty tekst, gdy organizator je zamknął."""
    if sys.platform == "darwin":
        # „System Events” wynosi okno na wierzch, bo serwer panelu sam nie ma okna
        kod = ["osascript", "-e", 'tell me to activate', "-e", 'POSIX path of (choose folder with prompt "PROGRESS CUP")']
    elif os.name == "nt":
        kod = ["powershell", "-NoProfile", "-STA", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName System.Windows.Forms;$o=New-Object System.Windows.Forms.Form -Property @{TopMost=$true};"
               "$d=New-Object System.Windows.Forms.FolderBrowserDialog;if($d.ShowDialog($o) -eq 'OK'){$d.SelectedPath}"]
    else:
        kod = ["zenity", "--file-selection", "--directory"]
    try:
        return subprocess.run(kod, capture_output=True, encoding="utf-8", timeout=300).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def wejscie(d: dict) -> dict:
    import wiedza_md
    u, a = _ustawienia(), d.get("akcja")
    marka = [str(x)[:120] for x in d["marka"][:4] if x] if isinstance(d.get("marka"), list) else []
    if a == "otworz":
        fol = wiedza_md.stan()["folder"]
        os.makedirs(fol, exist_ok=True)
        os.startfile(fol) if os.name == "nt" else subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", fol])
        return stan()
    if a == "uloz":
        wiedza_md.uloz(marka, True)
        return stan()
    if a == "dodaj":
        f = _okno_wyboru()
        if f:
            f = os.path.realpath(f)
            if f in (os.path.realpath(os.path.expanduser("~")), os.path.abspath(os.sep)):
                raise ValueError("Wybierz folder marki, a nie cały dysk.")
            if f not in u["foldery"]:
                u["foldery"].append(f)
    elif a == "usun":
        u["foldery"] = [x for x in u["foldery"] if x != d.get("adres")]
    elif a == "pamiec":
        u["pamiec"] = bool(d.get("jest"))
    else:
        raise ValueError("nieznana akcja")
    _zapisz(u)
    wiedza_md.uloz(marka, True)
    return stan()

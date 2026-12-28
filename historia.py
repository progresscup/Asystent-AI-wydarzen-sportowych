# -*- coding: utf-8 -*-
"""Historia złożonych wniosków: „Oznacz jako złożony” zapisuje treść i PDF z tego dnia w stan/zlozone/.

Złożony wniosek jest szkicem na kolejną edycję (`dla_pisma`), a przy pisaniu każdego następnego AI widzi, jak organizator
odpowiadał wcześniej (`wzory`): te same pytania i kilka tekstów jako próbkę jego języka. Zostaje na tym komputerze.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import time

import ai
import org


def _katalog() -> str:
    return org.plik("zlozone")


def _folder(id_: str) -> str:
    if not re.match(r"^[a-f0-9]{12}-[\w-]{1,60}$", str(id_ or "")):
        raise ai.BladAI("Nie ma takiego wniosku w historii.")
    return os.path.join(_katalog(), id_)


def _wszystkie() -> list:
    out = []
    for n in os.listdir(_katalog()) if os.path.isdir(_katalog()) else []:
        try:
            with open(os.path.join(_katalog(), n, "wniosek.json"), encoding="utf-8") as f:
                out.append(json.load(f))
        except (OSError, ValueError):
            continue
    return sorted(out, key=lambda x: x.get("czas", 0), reverse=True)


def _norma(t: str) -> str:
    return re.sub(r"\W+", " ", str(t or "").lower()).strip()


def _wiersz(z: dict) -> dict:
    return {k: z.get(k) for k in ("id", "pismo", "tytul", "kiedy", "turniejId", "turniej", "pdf", "klucz")}


def _klucz(m: dict) -> str:
    """Wspólny dla kolejnych wersji tego samego wniosku: instytucja i tytuł, a przy piśmie od zera jego rodzaj."""
    return ((m.get("patronat") or {}).get("klucz") or ("nowe" if m["typ"] == "nowe" else m["id"])) + "|" + (m.get("rodzaj") if m["typ"] == "nowe" else _norma(m.get("tytul") or m["nazwa"]))


def zloz(dane: dict) -> dict:
    """Zapisuje wniosek taki, jaki wychodzi do instytucji. Drugi raz dla tego samego turnieju zastępuje poprzedni zapis."""
    import pismo
    import wniosek_ocena
    id_, t = str(dane.get("id") or ""), dane.get("turniej") or {}
    pismo.zapisz_wartosci(id_, dane.get("wartosci") or {}, dane)
    m = pismo._meta(id_)
    w = m.get("wartosci") or {}
    if not any(str(v).strip() for v in w.values()):
        raise ai.BladAI("Ten wniosek jest jeszcze pusty.")
    nr = m["id"] + "-" + (re.sub(r"[^\w-]", "", str(t.get("id") or ""), flags=re.A)[:60] or "bez")
    pytania = [{k: q[k] for k in ("id", "pytanie", "sekcja", "odpowiedz", "opisowe")} for q in wniosek_ocena._pytania(m, w) if q["odpowiedz"]]
    z = {"id": nr, "pismo": m["id"], "klucz": _klucz(m), "tytul": (w.get("temat") if m["typ"] == "nowe" else "") or m.get("tytul") or m["nazwa"], "kiedy": time.strftime("%d.%m.%Y"), "czas": time.time(),
         "turniejId": str(t.get("id") or ""), "turniej": str(t.get("nazwa") or "")[:200], "dataOd": str(t.get("dataOd") or "")[:10], "wartosci": w,
         "etykiety": {p["id"]: [p.get("sekcja") or "", p["etykieta"]] for p in m["pola"]}, "pytania": pytania, "pdf": False}
    folder, nowy = _folder(nr), _folder(nr) + ".nowy"
    shutil.rmtree(nowy, ignore_errors=True)
    os.makedirs(nowy)
    if m["typ"] != "www":
        bajty, _ = pismo.pdf({"rodzaj": m["rodzaj"], "wartosci": w, "logo": dane.get("logo") or ""} if m["typ"] == "nowe" else {"id": id_, "wartosci": w})
        with open(os.path.join(nowy, "wniosek.pdf"), "wb") as f:
            f.write(bajty)
        z["pdf"] = True
    with open(os.path.join(nowy, "wniosek.json"), "w", encoding="utf-8") as f:
        json.dump(z, f, ensure_ascii=False, indent=1)
    shutil.rmtree(folder, ignore_errors=True)
    os.rename(nowy, folder)
    return {"historia": dla_pisma(m)}


def dla_pisma(m: dict) -> list:
    """Złożone wersje tego wniosku, najnowsza pierwsza, z wartościami przełożonymi na pola, które pismo ma dziś."""
    out, klucz = [], _klucz(m)
    for z in _wszystkie():
        if z["klucz"] != klucz:
            continue
        w = z["wartosci"]
        if z["pismo"] != m["id"] and m["typ"] != "nowe":          # urząd podmienił plik: te same pytania mogą mieć inne numery
            stare = {}
            for id_, (sekcja, etykieta) in z["etykiety"].items():
                stare.setdefault((_norma(sekcja), _norma(etykieta)), []).append(w.get(id_, ""))
            w = {}
            for p in m["pola"]:
                l = stare.get((_norma(p.get("sekcja")), _norma(p["etykieta"])))
                if l:
                    w[p["id"]] = l.pop(0)
        out.append(dict(_wiersz(z), wartosci=w))
    return out


def lista() -> list:
    return [_wiersz(z) for z in _wszystkie()]


def plik(id_: str) -> tuple:
    try:
        with open(os.path.join(_folder(id_), "wniosek.json"), encoding="utf-8") as f:
            z = json.load(f)
        with open(os.path.join(_folder(id_), "wniosek.pdf"), "rb") as f:
            return f.read(), re.sub(r'[\\/:*?"<>|]+', "-", "%s, %s" % (z["tytul"], z["turniej"] or z["kiedy"]))[:120] + ".pdf"
    except OSError:
        raise ai.BladAI("Nie ma takiego wniosku w historii.")


def usun(id_: str) -> None:
    f = _folder(id_)
    if os.path.isdir(f):
        shutil.rmtree(f)


def wzory(etykieta: str = "", ile: int = 3) -> list:
    """Odpowiedzi ze złożonych wniosków dla modelu: najpierw na to samo pytanie, potem inne teksty opisowe jako próbka języka."""
    slowa, kandydaci = set(_norma(etykieta).split()), []
    for i, z in enumerate(_wszystkie()[:12]):
        for q in z["pytania"]:
            if not q["opisowe"] or len(q["odpowiedz"]) < 80:
                continue
            s = set(_norma(q["pytanie"]).split())
            kandydaci.append((-len(slowa & s) / max(1, len(slowa | s)), i, {"zlozony": z["kiedy"], "turniej": z["turniej"], "pytanie": q["pytanie"], "odpowiedz": q["odpowiedz"][:1800]}))
    out, byly = [], set()
    for _, _, x in sorted(kandydaci, key=lambda k: k[:2]):
        if x["odpowiedz"] not in byly:
            byly.add(x["odpowiedz"])
            out.append(x)
    return out[:ile]

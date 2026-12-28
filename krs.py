# -*- coding: utf-8 -*-
"""Kto podpisuje pisma organizatora: odczyt z publicznego API KRS (api-krs.ms.gov.pl).

Organizator nie wpisuje stanowiska ręcznie. Serwer pobiera aktualny odpis po numerze KRS z profilu
(najpierw rejestr stowarzyszeń i fundacji, potem przedsiębiorców) i bierze z działu 2: organ
reprezentacji, sposób reprezentacji i funkcje członków. API maskuje imiona i nazwiska
(„S******** M********”), więc funkcję przypisujemy osobie kontaktowej z profilu tylko wtedy,
gdy zgadzają się pierwsze litery i długość imienia i nazwiska. Inaczej zostaje sam organ i sposób
reprezentacji, a asystent wstawia [uzupełnij: osoba uprawniona do podpisu].

Do API idzie wyłącznie numer KRS. Odczyt trzymany 24 godziny w stan/krs.json.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import time
import unicodedata
import urllib.error
import urllib.request

KATALOG = os.path.dirname(os.path.abspath(__file__))
PLIK = os.path.join(KATALOG, "stan", "krs.json")
ADRES = "https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/{nr}?rejestr={rejestr}&format=json"
WAZNOSC = 24 * 3600


def _wczytaj() -> dict:
    try:
        with open(PLIK, encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _zapisz(d: dict) -> None:
    os.makedirs(os.path.dirname(PLIK), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(PLIK), prefix=".krs-", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, PLIK)


def _pobierz(nr: str) -> dict | None:
    """Odpis; {}, gdy rejestr nie zna numeru; None, gdy nie odpowiedział."""
    nieznany = 0
    for rejestr in ("S", "P"):
        try:
            req = urllib.request.Request(ADRES.format(nr=nr, rejestr=rejestr), headers={"Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.status == 200:
                    return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            nieznany += e.code in (400, 404)
        except Exception:
            continue
    return {} if nieznany == 2 else None


def _wzorzec(tekst: str) -> tuple:
    """Pierwsza litera i długość słowa, w postaci porównywalnej z maską API."""
    t = unicodedata.normalize("NFC", str(tekst or "").strip().upper())
    return (t[:1], len(t)) if t else ("", 0)


def _pasuje(osoba: str, czlonek: dict) -> bool:
    slowa = [w for w in re.split(r"\s+", str(osoba or "").strip()) if w]
    if len(slowa) < 2:
        return False
    imie = (czlonek.get("imiona") or {}).get("imie") or ""
    nazwisko = (czlonek.get("nazwisko") or {}).get("nazwiskoICzlon") or ""
    return _wzorzec(slowa[0]) == _wzorzec(imie) and _wzorzec(slowa[-1]) == _wzorzec(nazwisko)


def _ladnie(t: str) -> str:
    """„PREZES ZARZĄDU” -> „Prezes Zarządu”, zdania z rejestru zostają zdaniami."""
    t = str(t or "").strip()
    return t[:1] + t[1:].lower() if len(t) > 40 else t.title()


def _ladnie_miejsce(t: str) -> str:
    """„MIELECKI” -> „mielecki”, „NOWA WIEŚ” -> „Nowa Wieś”."""
    t = str(t or "").strip().lower()
    return t if re.search(r"(?:ski|cki|dzki|skie|ckie|dzkie)$", t) and " " not in t else t.title()


def odczyt(nr: str, osoba: str = "", odswiez: bool = False) -> dict:
    nr = re.sub(r"\D", "", str(nr or ""))
    if not nr:
        return {"ok": False, "blad": "W profilu nie ma numeru KRS."}
    nr = nr.zfill(10)
    pamiec = _wczytaj()
    zapis = pamiec.get(nr)
    if odswiez or not zapis or "adres" not in zapis or time.time() - zapis.get("czas", 0) > WAZNOSC:
        d = _pobierz(nr)
        if not d:
            if zapis:
                zapis = dict(zapis, nieaktualny=True)
            else:
                return {"ok": False, "nieznany": d is not None,
                        "blad": "W rejestrze nie ma takiego numeru." if d is not None else "Rejestr KRS teraz nie odpowiada."}
        else:
            dane = (d.get("odpis") or {}).get("dane") or {}
            rep = (dane.get("dzial2") or {}).get("reprezentacja") or {}
            podmiot = (dane.get("dzial1") or {}).get("danePodmiotu") or {}
            zapis = {
                "czas": time.time(),
                "data": time.strftime("%Y-%m-%d"),
                "nazwa": podmiot.get("nazwa") or "",
                "forma": podmiot.get("formaPrawna") or "",
                "siedziba": ((dane.get("dzial1") or {}).get("siedzibaIAdres") or {}).get("siedziba") or {},
                "adres": ((dane.get("dzial1") or {}).get("siedzibaIAdres") or {}).get("adres") or {},
                "nip": (podmiot.get("identyfikatory") or {}).get("nip") or "",
                "regon": (podmiot.get("identyfikatory") or {}).get("regon") or "",
                "organ": rep.get("nazwaOrganu") or "",
                "sposob": rep.get("sposobReprezentacji") or "",
                "sklad": [{"imie": (c.get("imiona") or {}).get("imie") or "",
                           "nazwisko": (c.get("nazwisko") or {}).get("nazwiskoICzlon") or "",
                           "funkcja": c.get("funkcjaWOrganie") or ""} for c in (rep.get("sklad") or [])],
            }
            pamiec[nr] = zapis
            _zapisz(pamiec)
    funkcja = ""
    for c in zapis.get("sklad") or []:
        if _pasuje(osoba, {"imiona": {"imie": c["imie"]}, "nazwisko": {"nazwiskoICzlon": c["nazwisko"]}}):
            funkcja = c["funkcja"]
            break
    a = zapis.get("adres") or {}
    jednoosobowo = bool(re.search(r"JEDNOOSOBOWO|SAMODZIELNIE", zapis.get("sposob", ""), re.I))
    return {
        "ok": True,
        "krs": nr,
        "data": zapis.get("data", ""),
        "nieaktualny": bool(zapis.get("nieaktualny")),
        "nazwa": zapis.get("nazwa", ""),
        "forma": _ladnie(zapis.get("forma", "")),
        "nip": zapis.get("nip", ""),
        "regon": zapis.get("regon", ""),
        "adres": {"ulica": " ".join(x for x in (_ladnie_miejsce(a.get("ulica")), str(a.get("nrDomu") or "")) if x) if a.get("ulica") else "",
                  "kod": a.get("kodPocztowy") or ""},
        "siedziba": {k: _ladnie_miejsce((zapis.get("siedziba") or {}).get(k)) for k in ("wojewodztwo", "powiat", "gmina", "miejscowosc")},
        "organ": _ladnie(zapis.get("organ", "")),
        "sposob": _ladnie(zapis.get("sposob", "")),
        "funkcje": [_ladnie(c["funkcja"]) for c in zapis.get("sklad") or []],
        "osoba": osoba if funkcja else "",
        "funkcja": _ladnie(funkcja),
        "funkcjaPelna": (_ladnie(funkcja) + " " + _nazwa_w_dopelniaczu(zapis.get("nazwa", ""))).strip() if funkcja else "",
        "jednoosobowo": jednoosobowo,
    }


def dla_pisma(profil: dict) -> dict:
    """Blok „podpis” do danych asystenta: kto podpisuje i czy wystarczy jeden podpis."""
    o = odczyt((profil or {}).get("krs", ""), (profil or {}).get("osoba", ""))
    if not o.get("ok"):
        return {"zrodlo": "brak odczytu KRS", "uwaga": o.get("blad", "")}
    wynik = {"zrodlo": "KRS " + o["krs"] + ", odpis z " + o["data"], "organ": o["organ"],
             "sposob_reprezentacji": o["sposob"]}
    if o["funkcja"]:
        wynik.update(osoba=o["osoba"], funkcja=o["funkcjaPelna"],
                     wystarczy_jeden_podpis=o["jednoosobowo"])
    else:
        wynik["uwaga"] = ("Osoba kontaktowa z profilu nie pasuje do składu organu w KRS. "
                          "Podpis: [uzupełnij: osoba uprawniona do podpisu].")
    return wynik


DOPELNIACZ = [("Fundacja ", "Fundacji "), ("Stowarzyszenie ", "Stowarzyszenia "),
              ("Uczniowski Klub Sportowy ", "Uczniowskiego Klubu Sportowego "), ("Klub Sportowy ", "Klubu Sportowego "),
              ("Akademia ", "Akademii "), ("Związek ", "Związku ")]


def _nazwa_w_dopelniaczu(nazwa: str, forma: str = "") -> str:
    """Nazwa z rejestru w zwykłej wielkości liter, z odmienionym słowem formy na początku
    („Prezes Zarządu Fundacji …”). Reszty nazwy własnej nie odmieniamy."""
    n = str(nazwa or "").strip()
    if not n:
        return ""
    if n.isupper():
        male = {"W", "Z", "I", "O", "NA", "DO", "DLA", "IM.", "SP.", "O.O."}
        n = " ".join(w.lower() if w in male and i else w.capitalize() for i, w in enumerate(n.split()))
    for a, b in DOPELNIACZ:
        if n.startswith(a):
            return b + n[len(a):]
    return n

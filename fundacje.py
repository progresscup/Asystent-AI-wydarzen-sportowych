# -*- coding: utf-8 -*-
"""Programy, których nie ma na listach otwartych naborów: fundacje dużych spółek i mikrogranty operatorów.

Fundacje spółek przyjmują wnioski cały rok albo robią jeden nabór w roku, więc na zwykłej liście „otwarte dziś”
zwykle ich brakuje. Stan naboru czytamy z ich strony przy każdym pobraniu:
- „cały rok”, tylko gdy strona sama to mówi,
- data końca, gdy strona ją podaje; po tej dacie program znika z listy i wraca, gdy strona poda nowy termin,
- „bez podanego terminu”, gdy jest formularz wniosku, a strona nie mówi o terminach.

Operatorzy: generatory wniosków GrantOMat (Centrum OPUS w Łódzkiem, w tym Re_Action Łódzkiej Specjalnej Strefy Ekonomicznej).

Nowa fundacja to jeden wpis w PROGRAMY, nowy operator na tym samym generatorze to jeden wpis w GENERATORY.
"""

from __future__ import annotations

import datetime
import re
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

import bip
from siec import czysty, pobierz

# `od`: tekst, od którego na stronie zaczynają się zasady (wcześniej jest menu). `szukaj`: ten sam program w innych źródłach.
PROGRAMY = [
    {"tytul": "Program Grantów Fundacji LOTTO – Sport", "kto": "Fundacja LOTTO", "link": "https://www.fundacjalotto.pl/program-grantow-sport/", "od": "Cel programu",
     "szukaj": r"program\w* grant\w* .*(?:lotto|sport)", "opis": "Turnieje, zawody i zajęcia sportowe, sprzęt, wynajem obiektów, obsługa medyczna i sędziowska."},
    {"tytul": "Darowizny Fundacji KGHM: Sport i rekreacja", "kto": "Fundacja KGHM Polska Miedź", "link": "http://fundacjakghm.pl/dla-instytucji",
     "od": "WNIOSKI DLA INSTYTUCJI", "szukaj": r"fundacj\w+ kghm", "opis": "Darowizny na projekty w czterech obszarach: zdrowie, nauka, sport i rekreacja, kultura."},
    {"tytul": "Darowizny Fundacji TAURON", "kto": "Fundacja TAURON", "link": "https://fundacja.tauron.pl/jak-uzyskac-pomoc",
     "od": "Fundacja TAURON każdego roku", "szukaj": r"fundacj\w+ tauron", "opis": "Darowizny na działalność statutową i konkretne projekty. Cele: wyrównywanie szans i talenty dzieci "
     "i młodzieży, zdrowie, osoby z niepełnosprawnościami i wykluczone, bezpieczeństwo, pomoc rodzinom."},
    {"tytul": "Dotacje Fundacji PZU", "kto": "Fundacja PZU", "link": "https://fundacja.pzu.pl/dotacje", "od": "Aktualne terminy",
     "szukaj": r"fundacj\w+ pzu", "opis": "Projekty w obszarach: kompetencje przyszłości, kapitał społeczny, edukacja i kultura."},
    {"tytul": "Darowizny Fundacji PGE", "kto": "Fundacja PGE", "link": "https://fundacjapge.pl/o-nas/dokumenty", "od": "Darowizny dla osób prawnych",
     "szukaj": r"fundacj\w+ pge", "opis": "Dofinansowanie lub współfinansowanie projektów non-profit stowarzyszeń, fundacji i szkół, zgodnych ze statutem fundacji. "
     "Wniosek o wydarzenie z datą trzeba złożyć z wyprzedzeniem."},
    {"tytul": "Darowizny Fundacji Energa", "kto": "Fundacja Energa", "link": "https://fundacja.energa.pl/otoczenie/fundacja/zloz-wniosek", "od": "Misją Fundacji",
     "szukaj": r"fundacj\w+ energa", "opis": "Pomoc potrzebującym oraz przedsięwzięcia w obszarach zdrowia, edukacji i ekologii."},
    {"tytul": "Darowizny Fundacji ORLEN", "kto": "Fundacja ORLEN", "link": "https://fundacja.orlen.pl/pl/darowizny", "od": "Celem Fundacji ORLEN",
     "szukaj": r"darowizn\w+ fundacj\w+ orlen", "opis": "Darowizny na projekty zgodne ze statutem fundacji: edukacja, bezpieczeństwo, zdrowy styl życia."},
]

GENERATORY = [{"woj": "łódzkie", "kto": "Centrum OPUS", "url": "https://konkursy.opus.org.pl/nabory"}]

CALY_ROK_RE = re.compile(r"(?:cały|całego) rok|przez cały rok|trybie ciągłym|nabór ciągły", re.I)
WYJATKI = {"re_action": "Centrum OPUS i Łódzka Specjalna Strefa Ekonomiczna"}


def _wpis(**k) -> dict:
    return dict({"opis": "", "termin": "", "caloroczny": False, "miejsce": "Cała Polska", "poziom": "krajowy", "kwota": "", "budzet": "",
                 "sport": True, "data": "", "zrodlo": "fundacje", "staly": True, "zamkniety": False, "start": "", "szukaj": ""}, **k)


def _strona(link: str, od: str) -> str:
    t = czysty(pobierz(link))
    i = t.find(od)
    return t[max(i, 0):]


def program(z: dict) -> dict:
    """Jeden stały program ze stanem naboru odczytanym z jego strony."""
    t = _strona(z["link"], z["od"])
    dzis = datetime.date.today().isoformat()
    daty = []
    for m in re.finditer(r"(\d{1,2}\s+[a-ząćęłńóśźż]+\s+20\d\d)\s*(?:r\.|roku)?\s+zakończymy|(?:składać|nabór\w*|wniosk\w+)\s[^.]{0,60}?\bdo\s+(?:dnia\s+)?(\d{1,2}\s+[a-ząćęłńóśźż]+\s+20\d\d|\d{1,2}\.\d{1,2}\.20\d\d)", t, flags=re.I):
        d = bip.data_po("do " + (m.group(1) or m.group(2)), r"\bdo\b", 40)
        if d:
            daty.append(d)
    przyszle, przeszle = sorted(d for d in daty if d >= dzis), sorted(d for d in daty if d < dzis)
    caly = bool(CALY_ROK_RE.search(t))
    return _wpis(tytul=z["tytul"], link=z["link"], opis=z["opis"], kto=z["kto"], szukaj=z["szukaj"], caloroczny=caly,
                 termin=przyszle[0] if przyszle else "", zamkniety=not caly and not przyszle and bool(przeszle))


def _iso(d: str) -> str:
    return "-".join(reversed(d.split(".")))


def generator(g: dict, o: dict) -> list:
    """Nabory z generatora: otwarte i te z ogłoszonym startem."""
    moje = [re.sub(r"\s*\(.*\)$", "", x).lower()[:5] for x in (o.get("powiat"), o.get("gmina")) if x]

    def lista(q):
        try:
            h = pobierz(g["url"] + "?" + q)
        except Exception:
            if q == "status=active":
                raise
            return {}
        out = {}
        for karta in h.split('class="competition-card-body"')[1:]:
            m = re.search(r'competition-title">\s*<a href="(/nabory/[^"]+)"[^>]*>(.*?)</a>', karta, flags=re.S)
            kw = re.search(r"Kwota grantu\s+((?:do\s+)?[\d ]+zł(?:\s*-\s*[\d ]+zł)?)", czysty(karta))
            if m:
                out[urllib.parse.urljoin(g["url"], m.group(1))] = (czysty(m.group(2)), re.sub(r"^([\d ]+?)\s*zł\s*-\s*", r"od \1 do ", kw.group(1)) if kw else "")
        return out

    def szczegoly(x):
        link, (tytul, kwota) = x
        # mikrogranty jednej gminy albo powiatu są tylko dla tamtejszych organizacji
        if (re.search(r"powiat|gmin|prezydent|burmistrz|wójt|miejsk", tytul, re.I) or re.match(r"Mikrogranty [A-ZĆŁŚŹŻ]", tytul)) and not any(m in tytul.lower() for m in moje):
            return None
        try:
            t = czysty(pobierz(link))
        except Exception:
            return None
        m = re.search(r"Nabór wniosków\s+(\d\d\.\d\d\.20\d\d)\s*[-–]\s*(\d\d\.\d\d\.20\d\d)", t)
        if not m:
            return None
        start, koniec, dzis = _iso(m.group(1)), _iso(m.group(2)), datetime.date.today()
        if koniec < dzis.isoformat():
            return None
        i = t.find("Aplikuj ")
        return _wpis(tytul=tytul.capitalize() if tytul.isupper() else tytul, link=link, opis=t[i + 8:i + 408] if i >= 0 else "", miejsce=g["woj"], poziom="województwo", zrodlo=g["kto"],
                     kto=next((v for k, v in WYJATKI.items() if k in tytul.lower()), g["kto"]),
                     kwota=kwota,
                     termin=koniec, start=start if start > dzis.isoformat() else "")

    with ThreadPoolExecutor(max_workers=6) as tp:
        strony = {}
        for d in tp.map(lista, ("status=active", "status=starting_soon")):
            strony.update(d)
        wpisy = [p for p in tp.map(szczegoly, strony.items()) if p]
    # „Program 2026” i „Program 2026 - II nabór” to jeden program: zostaje najnowszy nabór
    naj: dict = {}
    for p in sorted(wpisy, key=lambda p: p["termin"]):
        naj[re.sub(r"\s*[-–]?\s*\b[IVX]+\s+(?:nabór|edycja)\b.*$|\b20\d\d\b|\W+", "", p["tytul"].lower(), flags=re.I)] = p
    return list(naj.values())


def zadania(o: dict) -> list:
    """Pary (źródło, funkcja) do wspólnego pobierania w konkursy.py."""
    z = [({"nazwa": p["kto"], "url": p["link"]}, lambda p=p: [program(p)]) for p in PROGRAMY]
    return z + [({"nazwa": g["kto"], "url": g["url"]}, lambda g=g: generator(g, o)) for g in GENERATORY if g["woj"] == o.get("wojewodztwo")]


def tresc(link: str) -> str:
    """Zasady stałego programu dla dopasowania: nasz opis i tekst jego strony bez menu."""
    p = next((x for x in PROGRAMY if x["link"] == link), None)
    return p["opis"] + " " + _strona(link, p["od"]) if p else ""


def scal(pozycje: list) -> list:
    """Ten sam program z innej listy: przy otwartym naborze zostaje wpis z listy, w innym razie wpis stały.
    Program po terminie, bez ogłoszonego następnego naboru, wypada."""
    out = list(pozycje)
    for s in [p for p in pozycje if p.get("szukaj")]:
        te_same = [p for p in out if not p.get("staly") and re.search(s["szukaj"], p["tytul"] + " " + p["kto"], re.I)]
        if te_same and s["zamkniety"] and any(p["termin"] for p in te_same):
            out.remove(s)
        else:
            s["inne"] = s.get("inne", []) + [p["link"] for p in te_same]
            out = [p for p in out if p not in te_same]
    return [p for p in out if not p.get("zamkniety")]

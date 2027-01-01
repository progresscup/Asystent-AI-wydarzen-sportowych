# -*- coding: utf-8 -*-
"""Otwarte nabory dla organizatora turnieju: gmina, powiat, województwo i cała Polska.

Skąd:
- fundusze.ngo.pl, jedyny serwis z naborami wszystkich szczebli w jednym miejscu. Podaje poziom,
  termin, budżet i kwotę dotacji, a obszar wybiera się kodem terytorialnym (terc);
- strona Ministerstwa Sportu i Turystyki: programy na ten i następny rok oraz zapowiedzi z rocznego planu;
- kanały RSS instytucji krajowych i tych urzędów marszałkowskich, które je mają;
- Biuletyny Informacji Publicznej gminy i powiatu (bip.py). Adres bierze się ze spisu bip.gov.pl,
  a gdy urzędu tam nie ma, z linku na jego oficjalnej stronie. Wyjątki stoją w URZEDY.

Obszar bierze się z profilu, a gdy nie ma w nim powiatu i gminy, z siedziby w odpisie KRS.
Do serwisów zewnętrznych idzie wyłącznie kod obszaru i numer KRS.

Nabór po terminie, wyniki i powtórki tego samego konkursu z kilku źródeł odpadają tutaj.
Dopasowanie do profilu robi dopiero dopasowanie.py.
"""

from __future__ import annotations

import datetime
import json
import os
import re
import threading
import time
import urllib.parse
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime

import bip
import fundacje
from obszary import WOJEWODZTWA, _nazwa, _terc, obszar, obszary
from siec import czysty, pobierz, publiczny

KATALOG = os.path.dirname(os.path.abspath(__file__))
WAZNE_S = 6 * 3600
NGO = "https://fundusze.ngo.pl/aktualne"

KANALY = [
    {"nazwa": "Narodowy Instytut Wolności", "url": "https://niw.gov.pl/feed/"},
    {"nazwa": "Fundacja LOTTO", "url": "https://www.fundacjalotto.pl/feed/"},
    {"nazwa": "Krajowe Zrzeszenie LZS", "url": "https://lzs.pl/feed/"},
    {"nazwa": "Urząd Marszałkowski: ogłoszenia konkursów", "woj": "łódzkie", "url": "https://ngo.lodzkie.pl/ogloszenia-konkursow/feed/"},
    {"nazwa": "Urząd Marszałkowski: BIP", "woj": "łódzkie",
     "url": "https://bip.lodzkie.pl/ogloszenia/konkursy/otwarte-konkursy-ofert?format=feed&type=rss"},
    {"nazwa": "Urząd Marszałkowski", "woj": "lubelskie", "url": "https://www.lubelskie.pl/feed/"},
    {"nazwa": "Urząd Marszałkowski", "woj": "opolskie", "url": "https://www.opolskie.pl/feed/"},
    {"nazwa": "Urząd Marszałkowski", "woj": "świętokrzyskie", "url": "https://www.swietokrzyskie.pro/feed/"},
]

# Urzędy, których nie ma w spisie bip.gov.pl albo ogłaszają konkursy poza BIP. Klucz: kod powiatu (4 cyfry)
# albo gminy (6 cyfr). Wystarczy adres strony głównej. Dopisz swój urząd, a skorzystają wszyscy z tego terenu.
URZEDY = {
    "1010": [("Powiat Piotrkowski", "https://powiat-piotrkowski.pl/ogloszenia/")],
}

NABOR_RE, NIE_NABOR_RE = bip.NABOR_RE, bip.NIE_NABOR_RE
# Najważniejszy krajowy program dla turniejów ministerstwo ogłasza na własnej stronie, nie w ngo.pl.
MSIT = "https://www.gov.pl/web/sport/"
PLAN_MSIT = MSIT + "plan-programow-ministerstwa-sportu-i-turystyki-na-2027-rok"
# Programy zapowiedziane w rocznym planie ministerstwa, których nabór dopiero ruszy. Przepisane z planu na 2027 rok,
# raz w roku do wymiany. Znikają po dacie `do` albo wtedy, gdy pojawi się prawdziwy nabór o tej nazwie.
ZAPOWIEDZI = [
    {"tytul": "Aktywni Lokalnie", "kiedy": "I kwartał 2027", "do": "2027-03-31", "kwota": "do 50 tys. zł",
     "opis": "Dofinansowanie otwartych, ogólnodostępnych imprez i zajęć sportowo-rekreacyjnych: turnieje, biegi, festiwale sportowe, zajęcia dla "
             "rodzin. Wnioskodawcy: kluby, stowarzyszenia i fundacje prowadzące działalność w obszarze kultury fizycznej oraz działalność pożytku publicznego."},
    # termin z „Pytań i odpowiedzi” do planu, warunki z regulaminu edycji 2026; ogłasza operator, nie ministerstwo
    {"tytul": "Program KLUB", "kiedy": "I kwartał 2027", "do": "2027-03-31", "kwota": "12 tys. zł dla klubu jednosekcyjnego, 17 tys. zł dla wielosekcyjnego",
     "kto": "Ministerstwo Sportu i Turystyki, operator: Krajowe Zrzeszenie LZS", "link": "https://rzadowyprogramklub.pl/", "szukaj": r"program\w*\s+[„\"]?klub(?!\s+pro)\b",
     "opis": "Szkolenie sportowe dzieci i młodzieży w klubie: wynagrodzenia trenerów, sprzęt, obóz sportowy. Wnioskodawcy: kluby sportowe działające jako "
             "stowarzyszenie. W edycji 2026: co najmniej 3 lata działalności i do 250 tys. zł dotacji publicznych na szkolenie w poprzednim roku."},
]

# Nabór spoza własnej gminy i powiatu musi mieć związek ze sportem, dziećmi albo wydarzeniem.
TEMAT_RE = re.compile(r"sport|turniej|kultur\w+\s+fizyczn|rekreac|aktywno\w+\s+fizyczn|piłk|dzie(?:ci|ck)|młodzie|wypoczyn|wydarze|imprez|integrac", re.I)

BLOKADA = threading.Lock()
_pamiec: dict = {}
_terminy: dict = {}


# ---------- fundusze.ngo.pl ----------

def _poziom(opis: str, miejsce: str, o: dict) -> str:
    if miejsce.lower() == "cała polska":
        return "krajowy"
    if "powiatow" in opis:
        return "powiat"
    if re.search(r"gminn|dzielnic|miejsk", opis):
        return "gmina"
    if re.search(r"marszałk|wojew", opis) or miejsce.lower() in WOJEWODZTWA:
        return "województwo"
    return "gmina" if miejsce else "krajowy"


def _z_ngo(h: str, o: dict) -> list:
    """Lista konkursów: tytuł, opis, miejsce, termin, poziom, budżet, dotacja i organizator z jednego bloku."""
    trafienia = list(re.finditer(r'<h4\b.*?<a\s[^>]*href="(https://fundusze\.ngo\.pl/\d+[^"]*)"[^>]*>(.*?)</a>', h, flags=re.S | re.I))
    out = []
    for i, m in enumerate(trafienia):
        blok = h[m.end():trafienia[i + 1].start() if i + 1 < len(trafienia) else m.end() + 14000]
        pola = [czysty(x) for x in re.findall(r'<div class="lh-title[^"]*"[^>]*>(.*?)</div>', blok, flags=re.S)]
        caly = czysty(blok)
        akapit = re.search(r"<p>(.*?)</p>", blok, flags=re.S)
        termin = re.search(r"Nabór do\s+(\d\d)\.(\d\d)\.(20\d\d)\s*(\S*)", caly)
        miejsce = pola[0] if pola else ""
        kwota = re.search(r"Dotacje\s+((?:od|do)\s+.+?)(?=\s+[A-ZŁŚŻ][a-ząćęłńóśźż]|\s*$)", caly)
        budzet = re.search(r"Łączny budżet\s+([\d,.  ]+\s*(?:tys\.|mln|mld)?\s*(?:PLN|EUR))", caly)
        opis_poziomu = (termin.group(4) if termin else "").lower()
        calorocznie = re.search(r"Nabór całoroczny", caly)
        out.append({
            "tytul": czysty(m.group(2)), "link": m.group(1).split("?")[0], "opis": czysty(akapit.group(1))[:400] if akapit else "",
            "termin": "-".join((termin.group(3), termin.group(2), termin.group(1))) if termin else "",
            "caloroczny": bool(calorocznie), "miejsce": miejsce, "poziom": _poziom(opis_poziomu, miejsce, o),
            "kwota": kwota.group(1).strip() if kwota else "", "budzet": budzet.group(1).strip() if budzet else "",
            "sport": bool(re.search(r"[Ss]port, czas wolny", caly)), "kto": pola[-1] if len(pola) > 1 else "",
            "zrodlo": "fundusze.ngo.pl", "data": "",
        })
    return out


def _strony_ngo(zapytanie: dict, o: dict) -> list:
    out, widziane = [], set()
    for nr in range(1, 9):
        nowe = [p for p in _z_ngo(pobierz(NGO + "?" + urllib.parse.urlencode(dict(zapytanie, page=nr))), o) if p["link"] not in widziane]
        if not nowe:
            break
        out += nowe
        widziane.update(p["link"] for p in nowe)
    return out


# ---------- kanały RSS i strony urzędów ----------

def _doczytaj_termin(p: dict) -> dict:
    """Kanał i lista ogłoszeń nie podają terminu, więc zaglądamy do samego ogłoszenia."""
    if p["link"] not in _terminy:
        try:
            _terminy[p["link"]] = bip.data_po(czysty(pobierz(p["link"])), r"(?:skład\w+|złoż\w+|nab[oó]r\w*|upływa)")
        except Exception:
            return p
    return dict(p, termin=_terminy[p["link"]])


def _swieze(data: str, dni: int = 45) -> bool:
    return not data or data >= (datetime.date.today() - datetime.timedelta(days=dni)).isoformat()


def _z_rss(zrodlo: dict, o: dict) -> list:
    korzen = ET.fromstring(pobierz(zrodlo["url"]).lstrip("\ufeff \t\r\n").encode("utf-8"))
    out = []
    for it in korzen.iter("item"):
        tytul, link = czysty(it.findtext("title")), (it.findtext("link") or "").strip()
        opis = czysty(it.findtext("description"))[:400]
        try:
            data = parsedate_to_datetime(it.findtext("pubDate") or "").date().isoformat()
        except Exception:
            data = ""
        if not tytul or not link.startswith("http") or not _swieze(data) or not NABOR_RE.search(tytul + " " + opis) or NIE_NABOR_RE.search(tytul):
            continue
        out.append({"tytul": tytul, "link": link, "opis": opis, "termin": "", "caloroczny": False,
                    "miejsce": zrodlo.get("woj") or "Cała Polska", "poziom": "województwo" if zrodlo.get("woj") else "krajowy",
                    "kwota": "", "budzet": "", "sport": False, "kto": zrodlo["nazwa"], "zrodlo": zrodlo["nazwa"], "data": data})
    return out


def _z_bip(zrodlo: dict, o: dict) -> list:
    """Strona urzędu: jego BIP albo adres z URZEDY. Kanał RSS czytamy jak każdy inny kanał."""
    url = zrodlo["url"]
    if re.search(r"rss|/feed|\.xml", url, re.I):
        return [dict(p, miejsce=zrodlo["miejsce"], poziom=zrodlo["poziom"]) for p in _z_rss(dict(zrodlo, woj=""), o)]
    return [{"tytul": p["tytul"], "link": p["link"], "opis": "", "termin": p["termin"], "caloroczny": False, "miejsce": zrodlo["miejsce"],
             "poziom": zrodlo["poziom"], "kwota": "", "budzet": "", "sport": False, "kto": zrodlo["nazwa"], "zrodlo": "BIP", "data": p["data"]}
            for p in bip.nabory(url)]


def _termin_programu(t: str) -> str:
    """Ostatni dzień naboru: w zdaniu „od 5 lutego 2027 r. do 5 marca 2027 r.” liczy się druga data."""
    daty = []
    for m in re.finditer(r"(?:nab[oó]r\w*|termin\w*\s+(?:skład|nabor|przyjm)\w*|skład\w+\s+wniosk\w+|wniosk\w+\s+(?:można|należy|przyjm)\w*)", t, flags=re.I):
        if re.search(r"(?:wynik\w*|rozstrzygni\w*|realizacj\w*)\s+(?:\w+\s+)?$", t[max(0, m.start() - 40):m.start()], re.I):
            continue                                      # „Wyniki naboru zostaną ogłoszone do 31 marca” to nie termin składania
        zdanie = re.split(r"\b(?:wyniki|rozstrzygnięci)", t[m.start():m.start() + 320], flags=re.I)[0]
        d = bip.data_po(zdanie, r"^\w+|\bdo\b(?:\s+dnia)?", 120)
        drugie = bip.data_po(zdanie, r"\bdo\b(?:\s+dnia)?", 30)
        daty += [x for x in (d, drugie) if x]
    dzis = datetime.date.today()
    return max([x for x in daty if x <= (dzis + datetime.timedelta(days=200)).isoformat()] or [""])


def _z_msit() -> list:
    """Programy Departamentu Sportu dla Wszystkich na ten i następny rok oraz aktualności o naborach."""
    def linki(adres):
        try:
            return bip._linki(adres, pobierz(adres))
        except Exception:
            return {}
    start = MSIT + "programy-departamentu-sportu-dla-wszystkich"
    dzial = bip._linki(start, pobierz(start))
    rok = datetime.date.today().year
    with ThreadPoolExecutor(max_workers=8) as tp:
        lata = [l for l, t in dzial.items() if t.strip() in ("Programy %d" % rok, "Programy %d" % (rok + 1))]
        programy, wiesci = list(tp.map(linki, lata)), list(tp.map(linki, [MSIT + "wiadomosci", MSIT + "wiadomosci?page=2"]))
        strony = {l: t for d in programy for l, t in d.items() if l.startswith(MSIT) and l not in dzial and l != start and t.lower().startswith(("program", "konkurs"))}
        strony.update({l: t for d in wiesci for l, t in d.items() if l.startswith(MSIT) and l not in dzial
                       and re.search(r"nab[oó]r|wnios|konkurs", t, re.I) and not NIE_NABOR_RE.search(t)})

        def odczyt(x):
            link, tytul = x
            try:
                t = czysty(pobierz(link))
            except Exception:
                return None
            i = t.rfind(tytul[:40])
            t = t[max(i, 0):]
            return {"tytul": tytul, "link": link, "opis": t[len(tytul):len(tytul) + 400].strip(), "termin": _termin_programu(t), "caloroczny": False,
                    "miejsce": "Cała Polska", "poziom": "krajowy", "kwota": "", "budzet": "", "sport": True, "kto": "Ministerstwo Sportu i Turystyki",
                    "zrodlo": "Ministerstwo Sportu i Turystyki", "data": ""}
        return [p for p in tp.map(odczyt, list(strony.items())[:30]) if p and p["termin"]]


def _zapowiedzi(pozycje: list) -> list:
    dzis = datetime.date.today().isoformat()
    tytuly = " ".join(p["tytul"] for p in pozycje).lower()
    return [dict({k: z[k] for k in ("tytul", "kiedy", "kwota", "opis")}, link=z.get("link") or PLAN_MSIT + "#" + z["tytul"].lower().replace(" ", "-"), termin="",
                 zapowiedz=True, caloroczny=False, miejsce="Cała Polska", poziom="krajowy", budzet="", sport=True, moj=False, inne=[],
                 kto=z.get("kto") or "Ministerstwo Sportu i Turystyki", zrodlo="plan ministerstwa", data="")
            for z in ZAPOWIEDZI if z["do"] >= dzis and not re.search(z.get("szukaj") or re.escape(z["tytul"].lower()), tytuly)]


def _urzad(kod: str, o: dict, poziom: str) -> dict:
    """Biuletyn urzędu, znaleziony po kodzie obszaru. W mieście na prawach powiatu jest jeden urząd, więc szukamy go jak gminy."""
    miasto = poziom == "powiat" and int(kod[2:4]) >= 61
    z = {"poziom": "gmina" if miasto else poziom, "miejsce": o["powiat"] if poziom == "powiat" else o["gmina"], "lokalne": True}
    try:
        u = bip.urzad(kod, o["wojewodztwo"], o["powiat"], o["powiat"] if miasto else o["gmina"] if poziom == "gmina" else "")
    except Exception:
        return dict(z, nazwa="Spis bip.gov.pl", url="https://www.gov.pl/web/bip", nie="spis urzędów nie odpowiedział")
    if not u:
        return dict(z, nazwa=("Gmina " if z["poziom"] == "gmina" else "Powiat ") + z["miejsce"], url="", nie="brak")
    return dict(z, **u)


def tresc(p: dict, limit: int = 3000) -> str:
    """Treść samego ogłoszenia, bez menu i stopki. Tytuł rzadko mówi, co wolno sfinansować."""
    if not publiczny(p["link"]):
        return ""
    if p.get("poziom") in ("gmina", "powiat") and "ngo.pl" not in p["link"]:
        return bip.strona(p["link"], str(p.get("tytul") or ""))[:limit]
    staly = fundacje.tresc(p["link"])
    if staly:
        return staly[:limit]
    t = czysty(pobierz(p["link"]))
    if "fundusze.ngo.pl" in p["link"]:
        start = t.find(" Reklama ")
    else:
        proba = str(p.get("opis") or "")[:50] or str(p.get("tytul") or "")[:50]
        start = t.rfind(proba) if not p.get("opis") else t.find(proba)
    return t[max(start, 0):max(start, 0) + limit]


# ---------- całość ----------

def _klucz_konkursu(p: dict) -> str:
    """Ten sam konkurs ma w każdym źródle inny tytuł, ale tę samą nazwę w cudzysłowie albo po „nabór wniosków do”."""
    if p.get("staly"):
        return p["link"]
    nazwy = re.findall(r"[„\"”]\s*([^„”\"]{10,}?)\s*[\"”“]", p["tytul"] + " " + p["opis"])
    numer = re.search(r"(pierwsz|drug|trzeci|czwart|piąt|szóst|siódm|ósm|dziewiąt|dziesiąt)\w*\s+otwart\w+\s+konkurs", p["tytul"], re.I)
    program = re.search(r"nab[oó]r\w*\s+wniosk\w+\s+(?:do|w ramach)\s+(.{10,})", p["tytul"], re.I)
    rdzen = program.group(1) if program else nazwy[0] if nazwy else numer.group(1) + " otwarty" if numer else p["tytul"]
    return p["poziom"] + "|" + re.sub(r"[^a-ząćęłńóśźż]+", "", rdzen.lower())


def _scal(pozycje: list) -> list:
    """Jeden wiersz na konkurs: zostaje wpis z terminem, adresy pozostałych trzymamy przy nim."""
    po_kluczu: dict = {}
    for p in sorted(pozycje, key=lambda x: (not x["termin"], x["zrodlo"] != "fundusze.ngo.pl")):
        k = _klucz_konkursu(p)
        if k not in po_kluczu:
            po_kluczu[k] = dict(p, inne=[])
        elif p["link"] != po_kluczu[k]["link"]:
            po_kluczu[k]["inne"].append(p["link"])
            if po_kluczu[k]["tytul"].endswith(("...", "…")) and not p["tytul"].endswith(("...", "…")):
                po_kluczu[k]["tytul"] = p["tytul"]      # ngo.pl ucina długie tytuły, urząd podaje pełny
    return list(po_kluczu.values())


def konkursy(wojewodztwo: str = "", powiat: str = "", gmina: str = "", nr_krs: str = "", odswiez: bool = False) -> dict:
    o = obszar(wojewodztwo, powiat, gmina, nr_krs)
    klucz = json.dumps([o["woj"], o["pow"], o["gmi"]])
    zapis = _pamiec.get(klucz)
    if not odswiez and zapis and time.time() - zapis[0] < WAZNE_S:
        return zapis[1]

    zadania = [({"nazwa": "fundusze.ngo.pl", "url": NGO}, lambda: _strony_ngo({"terc": o["woj"]} if o["woj"] else {"location": "country"}, o))]
    if o["pow"]:
        zadania.append(({"nazwa": "fundusze.ngo.pl: powiat " + o["powiat"], "url": NGO + "?terc=" + (o["gmi"] or o["pow"])},
                        lambda: _strony_ngo({"terc": o["gmi"] or o["pow"]}, o)))
    zadania.append(({"nazwa": "Ministerstwo Sportu i Turystyki", "url": MSIT + "programy-departamentu-sportu-dla-wszystkich"}, _z_msit))
    for z in KANALY:
        if not z.get("woj") or z["woj"] == o["wojewodztwo"]:
            zadania.append((z, lambda z=z: _z_rss(z, o)))
    zadania += fundacje.zadania(o)
    with ThreadPoolExecutor(max_workers=2) as tp:
        szczeble = [(o["pow"], "powiat")] if o["pow"] else []
        if o["gmi"] and int(o["pow"][2:4]) < 61:
            szczeble.append((o["gmi"], "gmina"))
        urzedy = list(tp.map(lambda x: _urzad(x[0], o, x[1]), szczeble))
    urzedy += [dict(nazwa=n, url=u, poziom="gmina" if len(k) == 6 else "powiat", miejsce=o["gmina"] if len(k) == 6 else o["powiat"], lokalne=True)
               for k in (o["pow"], o["gmi"]) if k for n, u in URZEDY.get(k, [])]
    zadania += [(z, lambda z=z: _z_bip(z, o)) for z in urzedy if not z.get("nie")]

    def wykonaj(zadanie):
        z, f = zadanie
        try:
            lista = f()
            return {"nazwa": z["nazwa"], "url": z["url"], "ile": len(lista), "blad": "", "lokalne": bool(z.get("lokalne"))}, lista
        except Exception as e:
            return {"nazwa": z["nazwa"], "url": z["url"], "ile": 0, "blad": str(e)[:160] or "brak odpowiedzi", "lokalne": bool(z.get("lokalne"))}, []

    with ThreadPoolExecutor(max_workers=12) as tp:
        wyniki = list(tp.map(wykonaj, zadania))
        zebrane = [p for _, lista in wyniki for p in lista]
        bez_terminu = [p for p in zebrane if not p["termin"] and not p.get("staly") and p["zrodlo"] not in ("fundusze.ngo.pl", "BIP")]
        zebrane = [p for p in zebrane if p["termin"] or p.get("staly") or p["zrodlo"] in ("fundusze.ngo.pl", "BIP")] + list(tp.map(_doczytaj_termin, bez_terminu))

    dzis = datetime.date.today().isoformat()
    moje = {_nazwa(x) for x in (o["powiat"], o["gmina"], re.sub(r"\s*\(.*\)$", "", o["gmina"])) if x}
    pozycje = []
    for p in zebrane:
        if p["termin"] and p["termin"] < dzis:
            continue
        # ogłoszenie bez terminu liczy się, gdy jest świeże albo dotyczy przyszłego roku; reszta to wpisy sprzed lat
        if not p["termin"] and not p["caloroczny"] and not p.get("staly") and p["zrodlo"] != "fundusze.ngo.pl" \
                and not (p["data"] and _swieze(p["data"])) and str(datetime.date.today().year + 1) not in p["tytul"]:
            continue
        p = dict(p, moj=p["poziom"] in ("gmina", "powiat") and (p["zrodlo"] != "fundusze.ngo.pl" or _nazwa(p["miejsce"]) in moje))
        if not p["moj"] and not p["sport"] and not TEMAT_RE.search(p["tytul"] + " " + p["opis"]):
            continue
        pozycje.append(p)
    zrodla = [w[0] for w in wyniki] + [{"nazwa": z["nazwa"], "url": z["url"], "ile": 0, "lokalne": True, "blad": "" if z["nie"] == "brak" else z["nie"],
                                        "brak": z["nie"] == "brak"} for z in urzedy if z.get("nie")]
    d = {"ok": not zrodla[0]["blad"] or bool(pozycje), "pobrano": time.strftime("%Y-%m-%d %H:%M"), "obszar": o, "zrodla": zrodla,
         "pozycje": fundacje.scal(_scal(pozycje)) + _zapowiedzi(pozycje)}
    if d["ok"]:
        _pamiec[klucz] = (time.time(), d)
    else:
        d["blad"] = "żadne źródło nie odpowiedziało"
    return d

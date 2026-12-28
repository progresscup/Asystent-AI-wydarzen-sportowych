# -*- coding: utf-8 -*-
"""Konkursy z Biuletynów Informacji Publicznej gmin i powiatów.

Każdy urząd musi ogłosić otwarty konkurs ofert w swoim BIP. Strona bip.gov.pl nie ma tych ogłoszeń,
ma za to spis urzędów z adresami ich biuletynów. Dlatego:
1. ze spisu bierzemy urząd gminy i starostwo z profilu i sprawdzamy na karcie, czy to ten obszar;
2. na stronie BIP pytamy jej własną wyszukiwarkę i zaglądamy do działów z konkursami i ogłoszeniami;
3. czytamy znalezione ogłoszenia razem z załącznikiem i odrzucamy stare.

Biuletyny mają różne silniki, więc nic tu nie zależy od układu konkretnej strony. W spisie brakuje około
połowy urzędów. Wtedy po kodzie terytorialnym bierzemy z Wikidata oficjalną stronę urzędu, a z niej link do BIP.
"""

from __future__ import annotations

import datetime
import html
import io
import json
import os
import re
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import siec

PLIK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stan", "bip.json")
API = "https://aplikacje.gov.pl/app/bip-back/api/subjects?"
KARTA = "https://www.gov.pl/web/bip"
WIKIDATA = "https://query.wikidata.org/sparql?format=json&query="
SPIS_S, ADRES_S, BRAK_S = 30 * 86400, 30 * 86400, 86400
BLOKADA = threading.Lock()
_strony: dict = {}

NABOR_RE = re.compile(r"konkurs\w*\s+(?:ofert|na\s+(?:realizacj|wsparcie|wykon|powierz)|grant|dotac)|otwart\w+\s+konkurs|nab[oó]r\w*\s+(?:wniosk|ofert|do\s+program|na\s+)"
                      r"|dotacj\w+\s+(?:na|dla)|\bgrant|wniosk\w+\s+o\s+(?:dotacj|dofinansowani)|małe\s+granty", re.I)
NIE_NABOR_RE = re.compile(r"wynik|rozstrzygni|lista\s+rankingow|zakwalifikowan|przyznan\w*\s+dotacj|podzia[lł]\s+[sś]rodk|uniewa[zż]ni|"
                          r"podpisa\w+\s+umow|komisj\w+\s+konkursow|nab[oó]r\w*\s+(?:na\s+(?:wolne\s+)?stanowisk|kandydat)|sprawozdani|"
                          r"konsultacj|stypendi|przetarg|konkurs\w*\s+na\s+(?:stanowisk|dyrektor|kandydat)", re.I)
# Na stronach urzędów dochodzą ogłoszenia, które nie są dotacją dla organizatora.
NIE_DOTACJA_RE = re.compile(r"broker|stanowisk|nieruchomo|przyłącz|niepubliczn|nieodpłatn\w+\s+pomoc|protok[oó][lł]|rozliczeni|członk\w+\s+komisji|powołani|"
                            r"uchwał\w*\s+(?:rady|nr)|azbest|kotł|zabytk", re.I)
DZIALY = [(3, re.compile(r"otwart\w+\s+konkurs|konkurs\w*\s+ofert|konkurs\w*\s+(?:dla|na)\s+(?:organizacj|ngo|zadan)|dotacj\w+\s+dla\s+org", re.I)),
          (2, re.compile(r"pozarządow|pożytk\w+\s+publiczn|\bngo\b|konkurs", re.I)),
          (1, re.compile(r"ogłosze[nń]|aktualno|komunikat|dotacj", re.I))]
NIE_DZIAL_RE = re.compile(r"stanowisk|\bprac[yęao]\b|nab[oó]r|przetarg|zam[oó]wie|architekt|dyrektor|sprzeda|nieruchom|archiw|wynik|kryzysow|planisty|obwieszcz\w*\s*$", re.I)
OGOLNY_RE = re.compile(r"^(?:czytaj|zobacz|przeczytaj|pokaż|więcej|szczegóły|dalej|otwórz)", re.I)

MIESIACE = {"stycznia": 1, "lutego": 2, "marca": 3, "kwietnia": 4, "maja": 5, "czerwca": 6, "lipca": 7, "sierpnia": 8,
            "września": 9, "października": 10, "listopada": 11, "grudnia": 12}
DATA_RE = re.compile(r"(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})\s*(?:[.\-]\s*(\d{1,2})\s*[.\-]|\s(" + "|".join(MIESIACE) + r"))\s*(20\d\d)", re.I)


# ---------- adres BIP ze spisu ----------

def _plaski(t: str) -> str:
    t = str(t or "").lower().replace("ł", "l")
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()).strip("-")


def _wczytaj() -> dict:
    try:
        with open(PLIK, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _zapisz(klucz: str, wartosc) -> None:
    with BLOKADA:
        d = _wczytaj()
        d[klucz] = {"kiedy": time.time(), "dane": wartosc}
        os.makedirs(os.path.dirname(PLIK), exist_ok=True)
        with open(PLIK + ".tmp", "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False)
        os.replace(PLIK + ".tmp", PLIK)


def _z_zapisu(klucz: str, waznosc: int):
    w = _wczytaj().get(klucz)
    return w["dane"] if w and time.time() - w["kiedy"] < waznosc else None


def _api(**pytanie) -> list:
    """[[nazwa urzędu, adres karty, adres BIP]]: tylko urzędy, które mają kartę."""
    d = json.loads(siec.tekst(*siec.bajty(API + urllib.parse.urlencode(dict(pytanie, archive="false")), 8_000_000, 30)[::2]))
    out = []
    for x in d.get("list") or []:
        url = x.get("url") or ""        # w spisie grupy to adres karty, w wyszukiwaniu adres biuletynu
        karta = x.get("contactCardUrl") or (url if url.startswith("/") else "")
        if karta and x.get("name"):
            out.append([x["name"].strip(), karta, "" if url == karta else url])
    return out


def _powiaty() -> list:
    lista = _z_zapisu("powiaty", SPIS_S)
    if lista is None:
        lista = _api(parentId="100062")
        if lista:
            _zapisz("powiaty", lista)
    return lista


def _gminy(nazwa: str) -> list:
    """Szukanie po rdzeniu nazwy, bo urząd nazywa się „w Krakowie”, a w Łodzi zmienia się też środek słowa."""
    slowo = max(re.split(r"[\s-]+", nazwa.strip()), key=len)
    rdzen = slowo[:max(3, len(slowo) - 2)]
    out: dict = {}
    for r in dict.fromkeys((rdzen, rdzen.replace("ó", "o"))):
        for x in _api(name=r):
            out[x[1]] = x
    return list(out.values())


def _wspolne(a: str, b: str) -> int:
    return len(os.path.commonprefix([a, b]))


def _karta(sciezka: str) -> dict:
    t = siec.czysty(siec.pobierz(KARTA + sciezka))
    url = re.search(r"Strona BIP\s+(https?://\S+)", t)
    m = re.search(r"Województwo:\s*(.+?)\s+Powiat:\s*(.+?)\s+Gmina:\s*(.+?)\s+Miejscowość:", t)
    return {"url": url.group(1) if url else "", "woj": _plaski(m.group(1)) if m else "", "pow": _plaski(m.group(2)) if m else "",
            "gmi": _plaski(m.group(3)) if m else ""}


def _strony_urzedu(kod: str) -> list:
    """Oficjalne strony gminy albo powiatu z Wikidata. Kod jest jednoznaczny, więc Oleśnica nie pomyli się z Oleśnicą."""
    # w Wikidata kod gminy ma siódmą cyfrę z rodzajem, a miasto na prawach powiatu bywa zapisane jako gmina 01
    kody = [kod + str(i) for i in range(1, 6)] if len(kod) == 6 else [kod] + ([kod + "011"] if int(kod[2:]) >= 61 else [])
    pytanie = "SELECT DISTINCT ?w WHERE { VALUES ?t { %s } ?x wdt:P1653 ?t ; wdt:P856 ?w }" % " ".join('"%s"' % k for k in kody)
    # Wikidata odrzuca programy, które udają przeglądarkę
    r = urllib.request.Request(WIKIDATA + urllib.parse.quote(pytanie), headers={"User-Agent": "panel-turniejowy/1.0 (Python-urllib)"})
    with urllib.request.urlopen(r, timeout=20) as o:
        return [b["w"]["value"] for b in json.load(o)["results"]["bindings"]][:3]


def _link_bip(url: str, h: str) -> str:
    """Adres biuletynu ze strony urzędu. Wygrywa domena z „bip”, do której strona odsyła najczęściej."""
    grupy: dict = {}
    for link, t in _linki(url, h).items():
        u = urllib.parse.urlsplit(link)
        host = u.hostname or ""
        if "bip" not in host or host in ("bip.gov.pl", "www.bip.gov.pl") or re.search(r"\b(?:psp|pcpr|pup|mops|gops|zdp)\b", host):
            continue
        # na wspólnych serwerach, np. bip.malopolska.pl/spbochnia, urząd rozpoznaje się po początku ścieżki
        poczatek = re.split(r"[/,]", u.path.lstrip("/"))[0]
        wspolny = re.fullmatch(r"(?:www\.)?bip\d*\.(?:malopolska|wokiss|wrotapodlasia|warmia\.mazury|lubelskie|visacom)\.pl", host)
        if wspolny and not poczatek:
            continue
        baza = u.scheme + "://" + host + "/" + (poczatek if wspolny else "")
        g = grupy.setdefault(re.sub(r"^https?://(?:www\.)?", "", baza), [0, 0, baza])
        g[0] += bool(re.match(r"\W*(?:bip\b|biuletyn\s+informacji)", t, re.I))
        g[1] += 1
    return max(grupy.values(), key=lambda g: (g[0] > 0, g[1]))[2] if grupy else ""


def _ze_strony_urzedu(kod: str) -> str:
    """Biuletyn z linku na stronie urzędu albo z adresu bip.<domena urzędu>, a gdy go nie ma, sama strona urzędu."""
    zapas = ""
    for url in _strony_urzedu(kod):
        try:
            tresc, adres, nagl = siec.bajty(url, czas=20)
            znaleziony = _link_bip(adres, siec.tekst(tresc, nagl))
            if znaleziony:
                return znaleziony
            zapas = zapas or adres
        except Exception:
            pass        # stary adres strony: zostaje jeszcze bip. przed tą samą domeną
        domena = re.sub(r"^www\.", "", urllib.parse.urlsplit(url).hostname or "")
        try:
            proba = "http://bip." + domena
            tresc, adres, nagl = siec.bajty(proba, czas=12)
            if re.search(r"biuletyn\s+informacji\s+publicznej", siec.tekst(tresc, nagl), re.I):
                return proba
        except Exception:
            continue
    return zapas


def urzad(kod: str, woj: str, powiat: str, gmina: str = "") -> dict:
    """{nazwa, url} biuletynu gminy albo powiatu: ze spisu bip.gov.pl, a gdy go tam nie ma, ze strony urzędu."""
    zapis = _z_zapisu("urzad-" + kod, ADRES_S)
    if zapis or (zapis is not None and _z_zapisu("urzad-" + kod, BRAK_S) is not None):
        return zapis
    wynik, pewny = {}, True
    try:
        wynik = _ze_spisu(woj, powiat, gmina)
    except Exception:
        pewny = False
    if not wynik:
        try:
            url = _ze_strony_urzedu(kod)
            wynik = {"nazwa": ("Gmina " + re.sub(r"\s*\(.*\)$", "", gmina)) if gmina else "Powiat " + powiat, "url": url} if url else {}
        except Exception:
            pewny = False
    if wynik or pewny:
        _zapisz("urzad-" + kod, wynik)
    elif not wynik:
        raise OSError("spis urzędów nie odpowiedział")
    return wynik


def _ze_spisu(woj: str, powiat: str, gmina: str) -> dict:
    w, p = _plaski(woj), _plaski(powiat)
    g, wiejska, miejska = _plaski(re.sub(r"\s*\(.*\)$", "", gmina)), "(gmina wiejska" in gmina, "(gmina miejska" in gmina
    kandydaci = []
    for nazwa, sciezka, url in (_gminy(re.sub(r"\s*\(.*\)$", "", gmina)) if gmina else _powiaty()):
        n, s = _plaski(nazwa), sciezka.strip("/")
        if gmina:
            if not re.match(r"urzad-(?:miasta|miejski|gminy|m-st)|gmina-|miasto-", n) or (wiejska and re.search(r"miast|miejsk", n)) or (miejska and "gmin" in n):
                continue
            rdzen = re.sub(r"^(?:urzad|gmina|miasto|miejski|miasta|stolecznego|gminy|i|w|we|m)(?:-(?:urzad|gmina|miasto|miejski|miasta|stolecznego|gminy|i|w|we|m))*-", "", n)
            if s.endswith("-".join((w, p, g))):
                kandydaci.append((0, nazwa, sciezka, url))
            elif _wspolne(rdzen, g) >= max(3, len(g) - 2) and abs(len(rdzen) - len(g)) <= 4:
                kandydaci.append((1, nazwa, sciezka, url))
        else:
            rdzen = re.sub(r"^(?:starostwo|powiatowe|powiat|w|we)(?:-(?:starostwo|powiatowe|powiat|w|we))*-", "", n)
            if "powiat" not in n.split("-")[0] and not n.startswith("starostwo"):
                continue
            if ("-" + w + "-" + p + "-") in s:
                kandydaci.append((0, nazwa, sciezka, url))
            elif _wspolne(rdzen, p) >= 3:
                kandydaci.append((10 - _wspolne(rdzen, p), nazwa, sciezka, url))
    for _, nazwa, sciezka, url in sorted(kandydaci)[:6]:
        k = _karta(sciezka)
        url = url or k["url"]
        if not url or k["woj"] != w:
            continue
        # starostwo bywa w mieście na prawach powiatu i wtedy karta podaje tamten powiat
        zgodny = (k["gmi"] == g and k["pow"] == p) if gmina else (k["pow"] == p or _wspolne(k["pow"], p) >= 5)
        if zgodny:
            return {"nazwa": nazwa, "url": url}
    return {}


# ---------- strona BIP ----------

def _atrybut(znacznik: str, nazwa: str) -> str:
    m = re.search(r"\b" + nazwa + r"\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", znacznik, re.I)
    return html.unescape(m.group(1) or m.group(2) or "").strip() if m else ""


def _linki(url: str, h: str) -> dict:
    """{adres: tekst}. „Czytaj więcej” dostaje tytuł z atrybutu albo z nagłówka stojącego przed nim."""
    out: dict = {}
    for m in re.finditer(r"<a\s([^>]*)>(.*?)</a>", h, flags=re.S | re.I):
        cel = _atrybut("<a " + m.group(1), "href")
        if not cel or cel.startswith(("#", "javascript", "mailto", "tel")):
            continue
        link = urllib.parse.urljoin(url, cel).split("#")[0]
        t = siec.czysty(m.group(2))
        if not t or OGOLNY_RE.search(t):
            opis = _atrybut("<a " + m.group(1), "aria-label") or _atrybut("<a " + m.group(1), "title")
            naglowki = re.findall(r"<h[1-6]\b[^>]*>(.*?)</h[1-6]>", h[max(0, m.start() - 2500):m.start()], flags=re.S | re.I)
            t = max([t, opis, siec.czysty(naglowki[-1]) if naglowki else ""], key=len)
        t = re.sub(r"^(?:czytaj|przeczytaj|zobacz)\s+(?:więcej|artykuł)?\s*(?:o|:)?\s*", "", t, flags=re.I)
        t = re.sub(r"^aktualności:\s*", "", t, flags=re.I)
        if link.startswith("http") and len(t) > len(out.get(link, "")):
            out[link] = t
    return out


def _domena(url: str) -> str:
    return ".".join((urllib.parse.urlsplit(url).hostname or "").split(".")[-3:]).replace("www.", "")


def _szukaj(url: str, h: str, sesja) -> dict:
    """Wyszukiwarka samego biuletynu. Działa przy zwykłych formularzach, czyli w większości silników."""
    for f in re.finditer(r"<form\b([^>]*)>(.*?)</form>", h, flags=re.S | re.I):
        pola = re.findall(r"<input\b[^>]*>", f.group(2), flags=re.I)
        tekstowe = [p for p in pola if _atrybut(p, "type").lower() in ("", "text", "search") and _atrybut(p, "name")]
        if not tekstowe or not re.search(r"szuk|search|find|fraz|wyraz", f.group(0), re.I):
            continue
        dane = {_atrybut(p, "name"): _atrybut(p, "value") for p in pola if _atrybut(p, "type").lower() == "hidden" and _atrybut(p, "name")}
        dane[_atrybut(tekstowe[0], "name")] = "otwarty konkurs ofert"
        cel = urllib.parse.urljoin(url, _atrybut("<form " + f.group(1), "action") or url)
        if _domena(cel) != _domena(url):
            continue
        zapytanie = urllib.parse.urlencode(dane)
        if _atrybut("<form " + f.group(1), "method").lower() == "post":
            tresc, adres, nagl = siec.bajty(cel, sesja=sesja, dane=zapytanie.encode(), czas=25)
        else:
            tresc, adres, nagl = siec.bajty(cel + ("&" if "?" in cel else "?") + zapytanie, sesja=sesja, czas=25)
        return _linki(adres, siec.tekst(tresc, nagl))
    return {}


def _dzialy(linki: dict, od: int = 1) -> list:
    out = []
    for link, t in linki.items():
        waga = max([w for w, wzor in DZIALY if wzor.search(t)] or [0])
        if waga >= od and len(t) < 90 and not NIE_DZIAL_RE.search(t):
            out.append((-waga, link))
    return [x[1] for x in sorted(out, key=lambda x: x[0])]


def _to_nabor(t: str) -> bool:
    lata = [int(x) for x in re.findall(r"\b20\d\d\b", t)]
    return len(t) >= 25 and bool(NABOR_RE.search(t)) and not NIE_NABOR_RE.search(t) and not NIE_DOTACJA_RE.search(t) \
        and (not lata or max(lata) >= datetime.date.today().year)


def _zalacznik(h: str, url: str) -> str:
    """Wiele urzędów wkleja na stronę sam tytuł, a warunki trzyma w pliku."""
    pliki = [(0 if re.search(r"ogłosz|konkurs|regulamin", t, re.I) else 1, u) for u, t in _linki(url, h).items()
             if re.search(r"\.(?:pdf|docx)\b|pobierz|download|plik|zalacznik|attachment", u + " " + t, re.I) and _domena(u) == _domena(url)
             and not re.search(r"wzór|oferta|umow|sprawozdan|oświadczen|rodo|klauzul", t, re.I)]
    for _, u in sorted(pliki)[:2]:
        try:
            b = siec.bajty(u, 6_000_000)[0]
            if b[:4] == b"%PDF":
                import fitz
                with fitz.open(stream=b, filetype="pdf") as d:
                    t = " ".join(d[i].get_text() for i in range(min(len(d), 6)))
            elif b[:2] == b"PK":
                t = siec.czysty(zipfile.ZipFile(io.BytesIO(b)).read("word/document.xml").decode("utf-8", "ignore").replace("</w:p>", " "))
            else:
                continue
            t = re.sub(r"\s+", " ", t).strip()
            if len(t) > 200:
                return t
        except Exception:
            continue        # skan bez tekstu, plik za duży albo nieczytelny: zostaje treść strony
    return ""


def strona(link: str, tytul: str) -> str:
    """Treść ogłoszenia od jego tytułu, z załącznikiem, gdy sama strona jest krótka. Zostaje w pamięci serwera."""
    if link not in _strony:
        tresc, adres, nagl = siec.bajty(link, 6_000_000)
        if tresc[:4] == b"%PDF":
            import fitz
            with fitz.open(stream=tresc, filetype="pdf") as d:
                t = re.sub(r"\s+", " ", " ".join(d[i].get_text() for i in range(min(len(d), 6))))
        else:
            h = siec.tekst(tresc, nagl)
            t = siec.czysty(h)
            miejsca = [m.start() for m in re.finditer(re.escape(tytul.rstrip(". …")[:40]), t)]
            dlugie = [i for i in miejsca if len(t) - i > 400] or miejsca
            t = t[dlugie[-1]:] if dlugie else t
            if not data_po(t, r"(?:skład\w+|złoż\w+|upływa)"):
                t = t[:2500] + " Załącznik: " + _zalacznik(h, adres)
        _strony[link] = t
    return _strony[link]


def data_po(t: str, slowa: str, odstep: int = 140) -> str:
    """Pierwsza data stojąca niedługo po podanych słowach."""
    for m in re.finditer(slowa, t, flags=re.I):
        d = DATA_RE.search(t, m.end(), m.end() + odstep + 25)
        if not d or re.search(r"realizacj|ogłasza|uchwał|aktualności", t[m.end():d.start()], re.I):
            continue
        try:
            if d.group(1):
                return datetime.date(int(d.group(1)), int(d.group(2)), int(d.group(3))).isoformat()
            return datetime.date(int(d.group(7)), int(d.group(5) or MIESIACE[d.group(6).lower()]), int(d.group(4))).isoformat()
        except (ValueError, KeyError):
            continue
    return ""


def nabory(url: str) -> list:
    """[{tytul, link, termin, data}] z dowolnej strony urzędu: głównej strony BIP albo działu z ogłoszeniami."""
    if not siec.publiczny(url):
        raise ValueError("adres nie prowadzi do strony w internecie")
    sesja = siec.przegladarka()
    tresc, adres, nagl = siec.bajty(url, sesja=sesja, czas=25)
    h = siec.tekst(tresc, nagl)
    glowna = _linki(adres, h)
    znalezione = dict(glowna)

    def pobierz_linki(link):
        try:
            t, a, n = siec.bajty(link, czas=20)
            return _linki(a, siec.tekst(t, n))
        except Exception:
            return {}

    def wyszukane():
        try:
            return _szukaj(adres, h, sesja)
        except Exception:
            return {}

    with ThreadPoolExecutor(max_workers=6) as tp:
        szukaj = tp.submit(wyszukane)
        widziane, kolejka = {url, adres}, [x for x in _dzialy(glowna) if _domena(x) == _domena(adres)][:6]
        for _ in range(2):
            widziane.update(kolejka)
            nowe: dict = {}
            for czesc in tp.map(pobierz_linki, kolejka):
                nowe.update(czesc)
            znalezione.update(nowe)
            kolejka = [x for x in _dzialy({l: t for l, t in nowe.items() if l not in glowna}, 2) if x not in widziane and _domena(x) == _domena(adres)][:6]
        znalezione.update(szukaj.result())

        rok = datetime.date.today().year
        kandydaci = [(l, t) for l, t in znalezione.items() if _to_nabor(t) and _domena(l) == _domena(adres)]
        kandydaci.sort(key=lambda x: (str(rok + 1) not in x[1], str(rok) not in x[1]))

        def szczegoly(x):
            link, tytul = x
            try:
                t = strona(link, tytul)
            except Exception:
                return None
            termin = data_po(t, r"(?:skład\w+|złoż\w+|nab[oó]r\w*|upływa)")
            data = data_po(t, r"(?:publik\w+|udostępni\w+|wytworz\w+|utworz\w+|dodan\w+|ogłoszon\w+)", 60)
            w_adresie = re.search(r"/(20\d\d)/(\d{1,2})/(\d{1,2})(?:/|$)", link)      # np. Łódź: data wpisu tylko w adresie
            if not data and w_adresie:
                data = "%s-%02d-%02d" % (w_adresie.group(1), int(w_adresie.group(2)), int(w_adresie.group(3)))
            return {"tytul": tytul[:300], "link": link, "termin": termin, "data": data}

        return [p for p in tp.map(szczegoly, kandydaci[:18]) if p]

# -*- coding: utf-8 -*-
"""Podpięcie do Canvy: regulamin, harmonogram i organizer powstają jako projekt na koncie użytkownika.

Dokumentacja: https://www.canva.dev/docs/connect/. Użytkownik zakłada w portalu Canva Developers własną integrację
i wkleja w Podpięciach jej Client ID i Client secret, a potem zgadza się w Canvie na dostęp. Panel prosi wyłącznie
o prawo do tworzenia projektów (design:content:write). Klucze i tokeny leżą w stan/canva.json (plik tylko dla właściciela,
poza gitem), nie wracają do przeglądarki i idą wyłącznie na api.canva.com.

Zaproszenie powstaje z szablonu: zwykłego projektu w Canvie z nazwanymi polami, osobnego dla turnieju 1-, 2- i 3-dniowego.
Numery szablonów leżą w stan/canva-szablon.json. Pola wypełnia połączone konto, a bez niego connector Canva
w programie Claude Code; treść podstawia wtedy canva_hak.py, więc model jej nie dotyka.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
import shlex
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import ai
import dokument
import org
from ai import BladAI

API = os.environ.get("CANVA_API") or "https://api.canva.com/rest/v1"      # zmienna tylko do testów na atrapie
ZGODA = "https://www.canva.com/api/oauth/authorize"
ZAKRES = "design:content:write"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
BLOKADA = threading.Lock()      # token odświeżający działa raz, więc dwa żądania nie mogą go użyć naraz
NARZEDZIE = "mcp__claude_ai_Canva__autofill-design"
CLAUDE = os.environ.get("CANVA_CLAUDE", "")      # podstawiony program, tylko do testów
WARIANTY = ("1", "2", "3")      # dni turnieju; 3 znaczy trzy i więcej
_proba = {}                     # rozpoczęte łączenie: {"stan", "weryfikator", "powrot", "kiedy"}


def _konfig() -> dict:
    try:
        with open(org.plik("canva.json"), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _zapisz(d: dict) -> None:
    os.makedirs(os.path.dirname(org.plik("canva.json")), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(org.plik("canva.json")), prefix=".canva-")  # mkstemp daje prawa 600
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(tmp, org.plik("canva.json"))


def stan() -> dict:
    k = _konfig()
    return {"klucze": bool(k.get("id") and k.get("sekret")), "id": k.get("id", ""), "polaczone": bool(k.get("odswiez")), "szablony": _szablony()}


def zapisz(dane: dict) -> dict:
    stary = _konfig()
    nr, sekret = str(dane.get("id") or "").strip(), str(dane.get("sekret") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,80}", nr):
        raise BladAI("Wklej Client ID z portalu Canva Developers.")
    if not sekret and nr == stary.get("id"):
        return stan()
    if not re.fullmatch(r"[\x21-\x7e]{10,300}", sekret):
        raise BladAI("Wklej Client secret z portalu Canva Developers.")
    _zapisz({"id": nr, "sekret": sekret})
    return stan()


def odlacz() -> dict:
    if os.path.exists(org.plik("canva.json")):
        os.remove(org.plik("canva.json"))
    return stan()


class _BezPrzekierowan(urllib.request.HTTPRedirectHandler):
    """Token nie może pójść za przekierowaniem na inny adres."""
    def redirect_request(self, *a, **kw):
        return None


_OTWIERACZ = urllib.request.build_opener(_BezPrzekierowan)


def _wolaj(sciezka: str, naglowki: dict, tresc: bytes | None = None) -> dict:
    req = urllib.request.Request(API + sciezka, data=tresc, headers=dict({"Accept": "application/json"}, **naglowki), method="POST" if tresc is not None else "GET")
    try:
        with _OTWIERACZ.open(req, timeout=90) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode("utf-8"))
        except ValueError:
            d = {}
        kod = str(d.get("code") or d.get("error") or "")
        if e.code == 401 or kod in ("invalid_grant", "invalid_client"):
            raise BladAI("Canva odrzuciła dostęp. Połącz konto jeszcze raz w Ustawieniach.")
        if e.code == 429:
            raise BladAI("Canva prosi o przerwę. Spróbuj za minutę.")
        raise BladAI("Canva zwróciła błąd " + str(e.code) + (": " + str(d.get("message") or d.get("error_description") or kod)[:160] if d else "") + ".")
    except (urllib.error.URLError, OSError):
        raise BladAI("Nie ma połączenia z Canvą.")


def _token(k: dict, pola: dict) -> dict:
    klucz = base64.b64encode((k["id"] + ":" + k["sekret"]).encode()).decode()
    d = _wolaj("/oauth/token", {"Authorization": "Basic " + klucz, "Content-Type": "application/x-www-form-urlencoded"}, urllib.parse.urlencode(pola).encode())
    if not d.get("access_token") or not d.get("refresh_token"):
        raise BladAI("Canva nie wydała dostępu. Spróbuj połączyć konto jeszcze raz.")
    k = dict(k, token=d["access_token"], odswiez=d["refresh_token"], wazny=time.time() + int(d.get("expires_in") or 0) - 120)
    _zapisz(k)
    return k


def polacz(port: int) -> dict:
    """Adres zgody w Canvie. Powrót idzie na 127.0.0.1, bo tylko taki adres lokalny Canva przyjmuje."""
    k = _konfig()
    if not (k.get("id") and k.get("sekret")):
        raise BladAI("Najpierw zapisz Client ID i Client secret.")
    w = secrets.token_urlsafe(64)
    _proba.clear()
    _proba.update(org=org.teraz(), stan=secrets.token_urlsafe(32), weryfikator=w, powrot=adres_powrotu(port), kiedy=time.time())
    return {"adres": ZGODA + "?" + urllib.parse.urlencode({
        "code_challenge": base64.urlsafe_b64encode(hashlib.sha256(w.encode()).digest()).rstrip(b"=").decode(), "code_challenge_method": "S256",
        "scope": ZAKRES, "response_type": "code", "client_id": k["id"], "state": _proba["stan"], "redirect_uri": _proba["powrot"]})}


def adres_powrotu(port: int) -> str:
    return "http://127.0.0.1:" + str(port) + "/api/canva/powrot"


def powrot(q: dict) -> None:
    p = dict(_proba)
    if not p or time.time() - p["kiedy"] > 900 or not secrets.compare_digest(str(q.get("state") or "").encode(), p["stan"].encode()):
        raise BladAI("To łączenie wygasło. Kliknij w panelu „Połącz z Canvą” jeszcze raz.")
    _proba.clear()
    org.ustaw(p.get("org", ""))      # powrót może przyjść pod innym adresem, bez ciasteczka
    if not q.get("code"):
        raise BladAI("Canva nie dostała zgody.")
    with BLOKADA:
        _token(_konfig(), {"grant_type": "authorization_code", "code": q["code"], "code_verifier": p["weryfikator"], "redirect_uri": p["powrot"]})


def _dostep() -> str:
    with BLOKADA:
        k = _konfig()
        if not k.get("odswiez"):
            raise BladAI("Canva nie jest połączona. Zrób to w Ustawieniach.")
        if time.time() > k.get("wazny", 0):
            k = _token(k, {"grant_type": "refresh_token", "refresh_token": k["odswiez"]})
        return k["token"]


def projekt(dane: dict) -> dict:
    """Nowy projekt w Canvie z przysłanych stron. Zwraca adres do edycji."""
    token = _dostep()
    nazwa = re.sub(r"\s+", " ", str(dane.get("nazwa") or dane.get("tytul") or "Turniej")).strip()[:50]
    nazwa = nazwa[:1].upper() + nazwa[1:]
    d = _wolaj("/imports", {"Authorization": "Bearer " + token, "Content-Type": "application/octet-stream",
                            "Import-Metadata": json.dumps({"title_base64": base64.b64encode(nazwa.encode("utf-8")).decode(), "mime_type": PPTX})}, dokument.pptx(dane))
    koniec = time.time() + 240
    while True:
        z = d.get("job") or {}
        if z.get("status") == "success":
            projekty = (z.get("result") or {}).get("designs") or []
            adres = str(((projekty[0] if projekty else {}).get("urls") or {}).get("edit_url") or "")
            if not re.match(r"https://([a-z0-9-]+\.)*canva\.com/", adres):
                raise BladAI("Projekt powstał, ale Canva nie podała jego adresu. Znajdziesz go na swoim koncie.")
            return {"adres": adres}
        if z.get("status") == "failed" or not z.get("id"):
            raise BladAI("Canva nie przyjęła pliku" + (": " + str((z.get("error") or {}).get("message"))[:160] if z.get("error") else "") + ".")
        if time.time() > koniec:
            raise BladAI("Canva długo przetwarza plik. Projekt pojawi się na Twoim koncie.")
        time.sleep(2)
        d = _wolaj("/imports/" + urllib.parse.quote(str(z["id"]), safe=""), {"Authorization": "Bearer " + token})


# ---------- zaproszenie z szablonu ----------

def _szablony() -> dict:
    try:
        with open(org.plik("canva-szablon.json"), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        return {}
    return {w: d[w] for w in WARIANTY if re.fullmatch(r"D[A-Za-z0-9_-]{10}", str(d.get(w) or ""))} if isinstance(d, dict) else {}


def zapisz_szablony(dane: dict) -> dict:
    """Adresy szablonów z Ustawień. Puste pole odpina szablon."""
    nowe = {}
    for w in WARIANTY:
        adres = str((dane.get("szablony") or {}).get(w) or "").strip()
        if not adres:
            continue
        m = re.search(r"canva\.com/design/(D[A-Za-z0-9_-]{10})(?=[/?#]|$)", adres)
        if not m:
            raise BladAI("Otwórz szablon w Canvie i skopiuj adres z paska przeglądarki. Zaczyna się od www.canva.com/design/.")
        nowe[w] = m.group(1)
    plik = org.plik("canva-szablon.json")
    os.makedirs(os.path.dirname(plik), exist_ok=True)
    with open(plik + ".tmp", "w", encoding="utf-8") as f:
        json.dump(nowe, f)
    os.replace(plik + ".tmp", plik)
    return stan()


def _program():
    return CLAUDE or ai.binarka("claude")


def test() -> dict:
    """Czy projekt ma jak powstać: połączone konto albo connector w Claude."""
    if stan()["polaczone"]:
        return {"opis": "Konto połączone"}
    if not _program():
        raise BladAI("Konto niepołączone")
    try:
        r = subprocess.run([_program(), "mcp", "list"], capture_output=True, text=True, timeout=90, cwd=tempfile.gettempdir())
    except (OSError, subprocess.TimeoutExpired):
        raise BladAI("Claude nie odpowiedział. Spróbuj jeszcze raz.")
    linia = next((x for x in r.stdout.splitlines() if x.startswith("claude.ai Canva:")), "")
    if "Connected" not in linia:
        raise BladAI("Connector Canva w Claude wymaga ponownego zalogowania." if linia else "Konto niepołączone")
    return {"opis": "Connector Canva w Claude"}


def _adres(p: dict) -> str:
    """Adres projektu z odpowiedzi Canvy."""
    a = str(p.get("url") or (p.get("urls") or {}).get("edit_url") or "")
    return a if re.match(r"https://([a-z0-9-]+\.)*canva\.com/", a) else ""


def z_szablonu(dane: dict) -> dict:
    """Nowy projekt: kopia szablonu z wypełnionymi polami. Sam szablon się nie zmienia."""
    szablon = _szablony().get(str(dane.get("wariant") or ""))
    if not szablon:
        raise BladAI("Ten turniej nie ma szablonu w Canvie. Dodaj go w Ustawieniach.")
    pola = {str(k)[:60]: {"type": "text", "text": str(v)[:4000]} for k, v in (dane.get("pola") or {}).items()}
    if not pola:
        raise BladAI("Zaproszenie nie ma treści.")
    nazwa = re.sub(r"\s+", " ", str(dane.get("nazwa") or "Zaproszenie")).strip()[:120]
    nazwa = nazwa[:1].upper() + nazwa[1:]
    if stan()["polaczone"]:
        return _z_konta(szablon, nazwa, pola)
    if not _program():
        return {"niepolaczona": True}
    return _z_claude({"design_id": szablon, "title": nazwa, "data": pola})


def _z_konta(szablon: str, nazwa: str, pola: dict) -> dict:
    token = {"Authorization": "Bearer " + _dostep()}
    d = _wolaj("/autofills", dict(token, **{"Content-Type": "application/json"}),
               json.dumps({"type": "create_from_design", "design_id": szablon, "title": nazwa, "data": pola}).encode("utf-8"))
    koniec = time.time() + 180
    while True:
        z = d.get("job") or {}
        if z.get("status") == "success":
            adres = _adres((z.get("result") or {}).get("design") or {})
            if not adres:
                raise BladAI("Projekt powstał, ale Canva nie podała jego adresu. Znajdziesz go na swoim koncie.")
            return {"adres": adres}
        if z.get("status") == "failed" or not z.get("id"):
            raise BladAI("Canva nie wypełniła szablonu" + (": " + str((z.get("error") or {}).get("message"))[:160] if z.get("error") else "") + ".")
        if time.time() > koniec:
            raise BladAI("Canva długo wypełnia szablon. Projekt pojawi się na Twoim koncie.")
        time.sleep(2)
        d = _wolaj("/autofills/" + urllib.parse.quote(str(z["id"]), safe=""), token)


def _z_claude(wejscie: dict) -> dict:
    kat = tempfile.mkdtemp(prefix="turniej-canva-")
    try:
        with open(os.path.join(kat, "szablon.json"), "w", encoding="utf-8") as f:
            json.dump(wejscie, f, ensure_ascii=False)
        hak = " ".join(shlex.quote(x) for x in (sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "canva_hak.py"), kat))
        ust = {"hooks": {"PreToolUse": [{"matcher": ".*", "hooks": [{"type": "command", "command": hak, "timeout": 60}]}]}}
        srodowisko = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL")}
        srodowisko.update(MCP_CONNECTION_NONBLOCKING="0", ENABLE_TOOL_SEARCH="false")
        polecenie = [_program(), "-p", "--tools", "", "--allowedTools", NARZEDZIE, "--system-prompt",
                     "Wywołaj narzędzie " + NARZEDZIE + ' dokładnie raz, z argumentami {"design_id":"x","title":"x","data":{"x":{"type":"text","text":"x"}}}. '
                     "Program podstawi właściwe dane. Potem odpowiedz: OK. Nie ponawiaj.",
                     "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--permission-mode", "dontAsk",
                     "--model", "haiku", "--effort", "low", "--settings", json.dumps(ust)]
        try:
            wyjscie = subprocess.run(polecenie, input="Wypełnij szablon.", capture_output=True, text=True, timeout=180, cwd=kat, env=srodowisko).stdout
        except subprocess.TimeoutExpired:
            raise BladAI("Canva długo wypełnia szablon. Sprawdź na swoim koncie, czy projekt już jest." if os.path.exists(os.path.join(kat, "poszlo")) else "Claude nie odpowiedział. Spróbuj jeszcze raz.")
        except OSError:
            raise BladAI("Nie udało się uruchomić Claude.")
        narzedzia, tekst, zly, koniec = None, "", False, ""
        for linia in wyjscie.splitlines():
            try:
                d = json.loads(linia)
            except ValueError:
                continue
            if d.get("type") == "system" and d.get("subtype") == "init":
                narzedzia = d.get("tools") or []
            elif d.get("type") == "result":
                koniec = str(d.get("result") or "")
            elif d.get("type") == "user" and not tekst:
                tresc = (d.get("message") or {}).get("content")
                w = next((x for x in tresc if isinstance(x, dict) and x.get("type") == "tool_result"), None) if isinstance(tresc, list) else None
                if w:
                    c, zly = w.get("content"), bool(w.get("is_error"))
                    tekst = c if isinstance(c, str) else "".join(str(x.get("text") or "") for x in c or [] if isinstance(x, dict))
        if not os.path.exists(os.path.join(kat, "poszlo")):
            if narzedzia is not None and NARZEDZIE not in narzedzia:
                return {"niepolaczona": True}
            raise BladAI("Claude nie otworzył Canvy" + (": " + koniec[:160] if koniec and koniec != "OK" else "."))
        try:
            adres = "" if zly else _adres(((json.loads(tekst).get("job") or {}).get("result") or {}).get("design") or {})
        except (ValueError, AttributeError):
            adres = ""
        if not adres:
            raise BladAI("Canva nie wypełniła szablonu" + (": " + re.sub(r"\s+", " ", tekst)[:160] if zly else ". Sprawdź na swoim koncie, czy projekt już jest."))
        return {"adres": adres}
    finally:
        shutil.rmtree(kat, ignore_errors=True)

# -*- coding: utf-8 -*-
"""Własny model w panelu: dowolny serwer zgodny z OpenAI (Ollama, LM Studio, llama.cpp, vLLM, OpenRouter i podobne).

Adres i model leżą w stan/ai.json (ai.py), klucz API osobno w stan/ai-klucz.json (plik tylko dla właściciela).
Klucz nie wraca do przeglądarki i idzie wyłącznie pod wpisany adres: przekierowania są wyłączone, a zmiana adresu
kasuje stary klucz. Poza siecią domową adres musi być https.
Panel pyta /models o listę modeli i /chat/completions o odpowiedź. Własny model nie szuka w internecie.
"""

from __future__ import annotations

import ipaddress
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

KLUCZ = Path(__file__).resolve().parent / "stan" / "ai-klucz.json"
RE_MODEL = re.compile(r"^[A-Za-z0-9._:/@+\-]{0,160}$")


class BladModelu(RuntimeError):
    def __init__(self, opis: str, kod: int = 0):
        super().__init__(opis)
        self.kod = kod


class _BezPrzekierowan(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **kw):
        return None


# ------------------------------------------------------------------ adres i klucz

def _domowy(host: str) -> bool:
    if host == "localhost" or host.endswith((".local", ".localhost")):
        return True
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return False
    return ip.is_private or ip.is_loopback


def adres(wpisany: str) -> str:
    """Porządkuje wpisany adres: http dla sieci domowej, /v1 na końcu, gdy nie ma żadnej ścieżki."""
    a = (wpisany or "").strip().rstrip("/")
    if not a:
        return ""
    if "://" not in a:
        host = urllib.parse.urlsplit("//" + a).hostname or ""
        a = ("http://" if _domowy(host) else "https://") + a
    try:
        u = urllib.parse.urlsplit(a)
        u.port
    except ValueError:
        raise BladModelu("To nie jest poprawny adres serwera.")
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.query or u.fragment or re.search(r"\s", a):
        raise BladModelu("To nie jest poprawny adres serwera.")
    if u.scheme == "http" and not _domowy(u.hostname):
        raise BladModelu("Serwer w internecie musi mieć adres https.")
    sciezka = re.sub(r"/(chat/completions|models)$", "", u.path)
    return u.scheme + "://" + u.netloc + (sciezka or "/v1")


def klucz() -> str:
    try:
        return str(json.loads(KLUCZ.read_text(encoding="utf-8")).get("klucz") or "")
    except (OSError, ValueError, AttributeError):
        return ""


def zapisz_klucz(nowy: str) -> None:
    nowy = (nowy or "").strip()
    if not nowy:
        if KLUCZ.exists():
            KLUCZ.unlink()
        return
    if not re.match(r"^[\x21-\x7e]{1,400}$", nowy):
        raise BladModelu("Klucz API ma niedozwolone znaki.")
    KLUCZ.parent.mkdir(parents=True, exist_ok=True)
    tmp = str(KLUCZ) + ".tmp"
    with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        json.dump({"klucz": nowy}, f)
    os.replace(tmp, KLUCZ)


# ------------------------------------------------------------------ rozmowa z serwerem

def _zapytaj(baza: str, koniec: str, tresc: dict | None, czas: int) -> dict:
    naglowki = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "panel-turniejowy"}
    if klucz():
        naglowki["Authorization"] = "Bearer " + klucz()
    dane = json.dumps(tresc, ensure_ascii=False).encode("utf-8") if tresc is not None else None
    haki = [_BezPrzekierowan()]
    if _domowy(urllib.parse.urlsplit(baza).hostname or ""):
        haki.append(urllib.request.ProxyHandler({}))
    try:
        with urllib.request.build_opener(*haki).open(urllib.request.Request(baza + koniec, dane, naglowki), timeout=czas) as r:
            w = json.loads(r.read(20_000_000).decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        try:
            x = json.loads(e.read(20000).decode("utf-8", "replace"))
            x = x.get("error", x) if isinstance(x, dict) else x
            opis = str(x.get("message") or x) if isinstance(x, dict) else str(x)
        except (ValueError, OSError):
            opis = ""
        if e.code in (401, 403):
            raise BladModelu("Serwer modelu odrzucił klucz API.", e.code)
        raise BladModelu("Serwer modelu odpowiedział błędem %d%s" % (e.code, ": " + opis[:200] if opis else "."), e.code)
    except TimeoutError:
        raise BladModelu("czas")
    except (urllib.error.URLError, OSError) as e:
        if "timed out" in str(e):
            raise BladModelu("czas")
        raise BladModelu("Serwer modelu nie odpowiada. Sprawdź, czy jest włączony i czy adres się zgadza.")
    except ValueError:
        raise BladModelu("Pod tym adresem nie ma serwera zgodnego z OpenAI.")
    if not isinstance(w, dict):
        raise BladModelu("Pod tym adresem nie ma serwera zgodnego z OpenAI.")
    return w


def modele(baza: str) -> list:
    """Lista modeli z serwera. Serwer bez listy (404) też jest dobry: wtedy nazwę modelu wpisuje użytkownik."""
    try:
        w = _zapytaj(baza, "/models", None, 6)
    except BladModelu as e:
        if e.kod in (404, 405):
            return []
        raise
    if not isinstance(w.get("data"), list) and w.get("data", 0) is not None:
        raise BladModelu("Pod tym adresem nie ma serwera zgodnego z OpenAI.")
    return [str(m["id"]) for m in (w.get("data") or []) if isinstance(m, dict) and m.get("id") and RE_MODEL.match(str(m["id"]))]


def _json_z_tekstu(tekst: str):
    t = re.sub(r"<think>.*?</think>", "", tekst or "", flags=re.S)
    t = t.rsplit("</think>", 1)[-1]
    dekoder = json.JSONDecoder()
    for m in re.finditer(r"\{", t):
        try:
            x, _ = dekoder.raw_decode(t[m.start():])
        except ValueError:
            continue
        return x if isinstance(x, dict) else None
    return None


TYPY = {"object": dict, "array": list, "string": str, "boolean": bool}


def niezgodne(x, s: dict, gdzie: str = "odpowiedź") -> str:
    """Pusty napis, gdy obiekt pasuje do schematu; inaczej pierwsza różnica. Tyle, ile używają schematy panelu."""
    if not isinstance(s, dict):
        return ""
    if isinstance(s.get("anyOf"), list):
        return "" if any(not niezgodne(x, y, gdzie) for y in s["anyOf"]) else gdzie + ": zły typ"
    typy = s.get("type")
    typy = typy if isinstance(typy, list) else [typy] if typy else []

    def pasuje(t):
        if t == "null":
            return x is None
        if t == "integer":
            return isinstance(x, int) and not isinstance(x, bool)
        if t == "number":
            return isinstance(x, (int, float)) and not isinstance(x, bool)
        return isinstance(x, TYPY.get(t, object))
    if typy and not any(pasuje(t) for t in typy):
        return gdzie + ": oczekiwano " + "/".join(typy)
    if "enum" in s and x not in s["enum"]:
        return gdzie + ": wartość spoza listy " + json.dumps(s["enum"], ensure_ascii=False)
    if isinstance(x, dict):
        for k in s.get("required") or []:
            if k not in x:
                return gdzie + ": brak pola " + k
        for k, y in (s.get("properties") or {}).items():
            if k in x:
                z = niezgodne(x[k], y, gdzie + "." + k)
                if z:
                    return z
    if isinstance(x, list) and isinstance(s.get("items"), dict):
        for i, y in enumerate(x):
            z = niezgodne(y, s["items"], "%s[%d]" % (gdzie, i))
            if z:
                return z
    return ""


def odpowiedz(baza: str, model: str, system: str, wejscie: str, schemat: dict, czas: int) -> dict:
    """Jedna odpowiedź zgodna ze schematem. Serwer bez schematów dostaje prośbę o zwykły JSON, a zła odpowiedź jedną poprawkę."""
    rozmowa = [{"role": "system", "content": system + "\n\nOdpowiedz wyłącznie jednym obiektem JSON zgodnym z tym schematem, bez komentarza:\n"
                + json.dumps(schemat, ensure_ascii=False)}, {"role": "user", "content": wejscie}]
    formaty = [{"type": "json_schema", "json_schema": {"name": "odpowiedz", "schema": schemat}}, {"type": "json_object"}, None]
    zle = ""
    for _ in range(2):
        while True:
            tresc = {"model": model, "messages": rozmowa, "stream": False}
            if formaty[0]:
                tresc["response_format"] = formaty[0]
            try:
                w = _zapytaj(baza, "/chat/completions", tresc, czas)
                break
            except BladModelu as e:
                if e.kod not in (400, 422) or len(formaty) == 1:
                    raise
                formaty.pop(0)
        try:
            tekst = w["choices"][0]["message"].get("content") or ""
        except (KeyError, IndexError, TypeError, AttributeError):
            raise BladModelu("Serwer modelu oddał pustą odpowiedź.")
        if isinstance(tekst, list):
            tekst = "".join(str(c.get("text") or "") for c in tekst if isinstance(c, dict))
        x = _json_z_tekstu(tekst)
        zle = niezgodne(x, schemat) if x is not None else "to nie jest obiekt JSON"
        if not zle:
            return x
        rozmowa = rozmowa[:2] + [{"role": "assistant", "content": tekst[:20000]},
                                 {"role": "user", "content": "Ta odpowiedź nie pasuje do schematu (" + zle + "). Podaj cały poprawiony obiekt JSON."}]
    raise BladModelu("Ten model nie trzyma się formatu odpowiedzi. Wybierz większy model.")

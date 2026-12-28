# -*- coding: utf-8 -*-
"""Pobieranie stron: wspólne dla konkursy.py i bip.py."""

from __future__ import annotations

import html
import http.cookiejar
import ipaddress
import re
import socket
import urllib.parse
import urllib.request

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0 Safari/537.36")


def czysty(h: str) -> str:
    h = re.sub(r"<(script|style|svg)\b.*?</\1>", " ", h or "", flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def publiczny(url: str) -> bool:
    """Adres bywa wpisany przez użytkownika albo wzięty z cudzej strony, a pobiera go serwer: nic z sieci lokalnej."""
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        return False
    try:
        return all(ipaddress.ip_address(x[4][0]).is_global for x in socket.getaddrinfo(u.hostname, None))
    except (OSError, ValueError):
        return False


class _Przekierowania(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not publiczny(newurl):
            raise ValueError("przekierowanie poza internet")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def przegladarka():
    """Sesja z ciasteczkami: część BIP-ów bez nich nie odda wyników wyszukiwania."""
    o = urllib.request.build_opener(_Przekierowania(), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    o.addheaders = [("User-Agent", UA), ("Accept-Language", "pl")]
    return o


def bajty(url: str, limit: int = 3_000_000, czas: int = 15, sesja=None, dane: bytes | None = None) -> tuple:
    """(treść, adres po przekierowaniach, nagłówki)"""
    url = urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]")      # polskie znaki i spacje w nazwach plików
    with (sesja or przegladarka()).open(url, dane, timeout=czas) as r:
        return r.read(limit), r.geturl(), r.headers


def tekst(tresc: bytes, naglowki) -> str:
    kod = naglowki.get_content_charset()
    if not kod:
        m = re.search(rb"charset=[\"']?([\w-]+)", tresc[:3000])
        kod = m.group(1).decode("ascii") if m else "utf-8"
    try:
        return tresc.decode(kod, errors="ignore")
    except LookupError:
        return tresc.decode("utf-8", errors="ignore")


def pobierz(url: str, limit: int = 3_000_000) -> str:
    tresc, _, naglowki = bajty(url, limit)
    return tekst(tresc, naglowki)

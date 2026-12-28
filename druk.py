"""PDF z widoku, który panel drukuje: ten sam HTML i te same style, tylko zamiast okna drukowania powstaje plik.
Składa go Chrome, Edge, Brave albo Chromium z tego komputera, w osobnym, pustym profilu."""

import os
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

LIMIT = 80 * 1024 * 1024
_strony = {}
_kolejka = threading.Semaphore(2)

NAZWY = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "msedge", "brave-browser", "chrome")
MAC = ("Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium")
WIN = (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe")


class BrakPrzegladarki(Exception):
    pass


def przegladarka():
    kandydaci = [os.environ.get("PANEL_PRZEGLADARKA", "")]
    if sys.platform == "darwin":
        kandydaci += [os.path.join(d, n + ".app", "Contents", "MacOS", n) for d in ("/Applications", os.path.expanduser("~/Applications")) for n in MAC]
    elif os.name == "nt":
        kandydaci += [os.path.join(os.environ[d], n) for d in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA") if os.environ.get(d) for n in WIN]
    kandydaci += [shutil.which(n) or "" for n in NAZWY]
    return next((k for k in kandydaci if k and os.path.isfile(k)), None)


def strona(znacznik):
    """HTML czekający na przeglądarkę; adres działa tylko w czasie składania pliku."""
    return _strony.get(znacznik)


def _zakoncz(p):
    if p.poll() is not None:
        return
    try:
        if os.name == "nt":
            p.kill()
        else:
            os.killpg(p.pid, signal.SIGKILL)
    except OSError:
        pass
    p.wait()


def pdf(html, port, czas=45):
    if not isinstance(html, str) or not html.strip():
        raise ValueError("pusty widok")
    if len(html) > LIMIT:
        raise ValueError("widok jest za duży")
    program = przegladarka()
    if not program:
        raise BrakPrzegladarki("Do pliku PDF potrzebny jest Chrome albo Edge na tym komputerze.")
    znacznik = secrets.token_urlsafe(24)
    folder = tempfile.mkdtemp(prefix="panel-pdf-")
    plik = os.path.join(folder, "druk.pdf")
    _strony[znacznik] = html
    try:
        with _kolejka:
            p = subprocess.Popen(
                [program, "--headless=new", "--user-data-dir=" + os.path.join(folder, "profil"), "--no-first-run", "--no-default-browser-check",
                 "--disable-extensions", "--disable-background-networking", "--disable-sync", "--use-mock-keychain", "--password-store=basic",
                 "--disable-gpu", "--no-pdf-header-footer", "--print-to-pdf=" + plik, "http://127.0.0.1:%d/api/druk/%s" % (port, znacznik)],
                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=os.name != "nt")
            try:
                koniec = time.time() + czas
                while time.time() < koniec:
                    zakonczony = p.poll() is not None
                    if os.path.isfile(plik):
                        with open(plik, "rb") as f:
                            b = f.read()
                        if b.startswith(b"%PDF") and b.rstrip().endswith(b"%%EOF"):
                            return b
                    if zakonczony:
                        break
                    time.sleep(0.1)
            finally:
                _zakoncz(p)
        raise RuntimeError("przeglądarka nie złożyła pliku PDF")
    finally:
        _strony.pop(znacznik, None)
        shutil.rmtree(folder, ignore_errors=True)

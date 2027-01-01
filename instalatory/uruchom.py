# -*- coding: utf-8 -*-
"""Program startowy zainstalowanego panelu (Windows, Linux i wnętrze aplikacji na Maca).

Kod panelu i dane leżą w folderze użytkownika, a nie w folderze programu: dzięki temu działa „Zaktualizuj” w Ustawieniach,
a ponowna instalacja nie rusza danych. Obok tego pliku leży panel/ z instalatora.

    python uruchom.py            okno z przyciskami Otwórz i Zakończ
    python uruchom.py --cicho    bez okna; kończy się, gdy zamknie się wejście (tak woła go aplikacja na Maca)
"""

from __future__ import annotations

import locale
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

TU = os.path.dirname(os.path.abspath(__file__))
Z_INSTALATORA = os.path.join(TU, "panel")
NAZWA = "Turniejowy Asystent AI"
PORT = int(os.environ.get("PANEL_PORT") or 8790)       # dane są w przeglądarce pod tym adresem, więc port się nie zmienia
ADRES = "http://localhost:%d/" % PORT
JUZ_DZIALA, ZAJETY, BLAD, PONOW = 3, 4, 5, 75


def folder_danych() -> str:
    if os.environ.get("PANEL_DANE"):
        return os.environ["PANEL_DANE"]
    if os.name == "nt":
        return os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), NAZWA)
    if sys.platform == "darwin":
        return os.path.expanduser("~/Library/Application Support/" + NAZWA)
    return os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share"), "turniejowy-asystent-ai")


DANE = folder_danych()
PANEL = os.path.join(DANE, "panel")
STOP = os.path.join(DANE, "zakoncz")                    # instalator Windows tworzy ten plik, żeby zamknąć panel przed podmianą


def rozloz() -> None:
    """Pierwsze uruchomienie kopiuje panel. Nowszy instalator podmienia pliki, a dane i własne obrazy zostają."""
    os.makedirs(DANE, exist_ok=True)
    if not os.path.isfile(os.path.join(PANEL, "wersja.json")):
        nowy = PANEL + ".nowy"
        shutil.rmtree(nowy, ignore_errors=True)
        shutil.copytree(Z_INSTALATORA, nowy)
        if os.path.isdir(PANEL):                        # przerwana kopia albo sam stan/
            shutil.copytree(nowy, PANEL, dirs_exist_ok=True)
            shutil.rmtree(nowy)
        else:
            os.rename(nowy, PANEL)
        return
    sys.path.insert(0, Z_INSTALATORA)
    import aktualizacja as a
    a.KATALOG = PANEL
    z, na = a._wydanie(Z_INSTALATORA), a._wydanie(PANEL)
    if a._numer(z.get("wersja")) > a._numer(na.get("wersja")):
        pliki = [os.path.relpath(os.path.join(f, n), Z_INSTALATORA).replace(os.sep, "/") for f, _, ns in os.walk(Z_INSTALATORA) for n in ns if "__pycache__" not in f]
        a._podmien(Z_INSTALATORA, [p for p in pliki if not a._wlasny_obraz(p, na.get("obrazy") or {})])


def kto_na_porcie() -> str:
    """"" - wolny, "panel" - działa już panel, "inny" - port zajmuje inny program"""
    import socket
    with socket.socket() as s:
        s.settimeout(2)
        if s.connect_ex(("127.0.0.1", PORT)):
            return ""
    try:
        bez_proxy = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        return "panel" if b"<title>Panel turniejowy" in bez_proxy.open("http://127.0.0.1:%d/" % PORT, timeout=5).read(4000) else "inny"
    except (OSError, ValueError):
        return "inny"


def srodowisko() -> dict:
    e = {k: v for k, v in os.environ.items() if k not in ("PYTHONHOME", "PYTHONPATH")}
    e.update(PANEL_NADZORCA="1", PYTHONUTF8="1", PYTHONDONTWRITEBYTECODE="1", PYTHONNOUSERSITE="1")
    if os.name != "nt":
        # programy spoza Terminala nie znają tych folderów, a tu bywają claude, codex i node
        e["PATH"] = os.pathsep.join([e.get("PATH") or "/usr/bin:/bin", "/opt/homebrew/bin", "/usr/local/bin", os.path.expanduser("~/.local/bin")])
        import certifi
        e.setdefault("SSL_CERT_FILE", certifi.where())
    return e


class Serwer:
    def __init__(self):
        self.p, self.koniec, self.kod = None, False, None

    def start(self) -> None:
        dziennik = open(os.path.join(DANE, "panel.log"), "w", encoding="utf-8")
        python = sys.executable
        if os.name == "nt":
            python = os.path.join(os.path.dirname(python), "python.exe")

        def pilnuj():
            while not self.koniec:
                self.p = subprocess.Popen([python, "-u", os.path.join(PANEL, "serwer.py"), str(PORT)], cwd=PANEL, env=srodowisko(),
                                          stdin=subprocess.DEVNULL, stdout=dziennik, stderr=dziennik,
                                          creationflags=0x08000000 if os.name == "nt" else 0)      # bez czarnego okna
                if self.koniec:
                    self.p.terminate()
                kod = self.p.wait()
                if kod != PONOW:                        # 75 to ponowny start po aktualizacji
                    self.kod = kod
                    return
        threading.Thread(target=pilnuj, daemon=True).start()

    def gotowy(self, czas: float = 60) -> bool:
        do = time.time() + czas
        while time.time() < do and self.kod is None:
            if kto_na_porcie() == "panel":
                return True
            time.sleep(0.2)
        return False

    def stop(self) -> None:
        self.koniec = True
        if self.p and self.p.poll() is None:
            self.p.terminate()
            try:
                self.p.wait(5)
            except subprocess.TimeoutExpired:
                self.p.kill()


def otworz() -> None:
    if os.environ.get("PANEL_BEZ_PRZEGLADARKI"):
        return
    if sys.platform == "darwin":
        subprocess.run(["/usr/bin/open", ADRES])
    else:
        webbrowser.open(ADRES)


def po_polsku() -> bool:
    if os.name == "nt":
        import ctypes
        return ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == 0x15
    return (locale.getlocale()[0] or os.environ.get("LANG") or "").lower().startswith("pl")


def napisy() -> dict:
    if po_polsku():
        return {"start": "Uruchamiam panel…", "dziala": "Panel działa w przeglądarce", "okno": "To okno możesz zminimalizować.\nZamknięcie okna wyłącza panel.",
                "otworz": "Otwórz panel", "koniec": "Zakończ", "zajety": "Inny program używa adresu " + ADRES + "\nZamknij go i uruchom panel jeszcze raz.",
                "blad": "Panel się nie uruchomił. Opis błędu jest w pliku:\n" + os.path.join(DANE, "panel.log")}
    return {"start": "Starting the panel…", "dziala": "The panel is open in your browser", "okno": "You can minimise this window.\nClosing it stops the panel.",
            "otworz": "Open the panel", "koniec": "Quit", "zajety": "Another program is using " + ADRES + "\nClose it and start the panel again.",
            "blad": "The panel did not start. The error is described in:\n" + os.path.join(DANE, "panel.log")}


def zapisz_blad(e: Exception) -> None:
    try:
        os.makedirs(DANE, exist_ok=True)
        with open(os.path.join(DANE, "panel.log"), "w", encoding="utf-8") as f:
            f.write(type(e).__name__ + ": " + str(e) + "\n")
    except OSError:
        pass


def cicho() -> int:
    kto = kto_na_porcie()
    if kto == "panel":
        otworz()
        return JUZ_DZIALA
    if kto:
        return ZAJETY
    s = Serwer()
    try:
        rozloz()
        s.start()
    except Exception as e:
        zapisz_blad(e)
        return BLAD
    if not s.gotowy():
        s.stop()
        return BLAD
    otworz()
    zamkniete = threading.Event()

    def czekaj():
        while os.read(0, 64):                           # bez bufora: zwykły odczyt wejścia blokuje zamykanie Pythona
            pass
        zamkniete.set()
    threading.Thread(target=czekaj, daemon=True).start()
    while not zamkniete.wait(0.5) and s.kod is None:
        pass
    sam = s.kod is not None
    s.stop()
    return BLAD if sam else 0


def okno() -> int:
    import tkinter as tk
    from tkinter import messagebox
    t = napisy()
    kto = kto_na_porcie()
    if kto == "panel":
        otworz()
        return JUZ_DZIALA
    o = tk.Tk(className=NAZWA)
    o.title(NAZWA)
    o.resizable(False, False)
    o.configure(bg="#ffffff")
    try:
        o.iconphoto(True, tk.PhotoImage(file=os.path.join(TU, "ikona.png")))
    except tk.TclError:
        pass
    if kto:
        o.withdraw()
        messagebox.showerror(NAZWA, t["zajety"])
        return ZAJETY
    if os.path.exists(STOP):
        os.remove(STOP)
    s, wynik = Serwer(), {"kod": 0, "stan": ""}
    ramka = tk.Frame(o, bg="#ffffff", padx=34, pady=26)
    ramka.pack()
    napis = tk.Label(ramka, text=t["start"], bg="#ffffff", fg="#111111", font=("Segoe UI" if os.name == "nt" else "DejaVu Sans", 14, "bold"))
    napis.pack()
    tk.Label(ramka, text=t["okno"], bg="#ffffff", fg="#555555", justify="center", pady=12).pack()
    guzik = tk.Button(ramka, text=t["otworz"], command=otworz, state="disabled", bg="#D4B36B", fg="#111111", activebackground="#c3a25a", relief="flat", padx=22, pady=8)
    guzik.pack(fill="x")

    def zamknij(kod=0):
        wynik["kod"] = kod
        s.stop()
        o.destroy()
    tk.Button(ramka, text=t["koniec"], command=zamknij, bg="#ffffff", fg="#111111", relief="flat", padx=22, pady=8).pack(fill="x", pady=(8, 0))
    o.protocol("WM_DELETE_WINDOW", zamknij)

    def rusz():
        try:
            rozloz()
            s.start()
            wynik["stan"] = "gotowy" if s.gotowy() else "blad"
        except Exception as e:
            zapisz_blad(e)
            wynik["stan"] = "blad"

    def patrz():
        if os.path.exists(STOP):
            os.remove(STOP)
            return zamknij()
        if wynik["stan"] == "gotowy":
            wynik["stan"] = "dziala"
            napis.config(text=t["dziala"])
            guzik.config(state="normal")
            otworz()
        if wynik["stan"] == "blad" or (wynik["stan"] == "dziala" and s.kod is not None):
            messagebox.showerror(NAZWA, t["blad"])
            return zamknij(BLAD)
        o.after(400, patrz)
    threading.Thread(target=rusz, daemon=True).start()
    patrz()
    o.mainloop()
    return wynik["kod"]


if __name__ == "__main__":
    sys.exit(cicho() if "--cicho" in sys.argv else okno())

#!/bin/bash
# Panel turniejowy - kliknij dwa razy, żeby uruchomić panel w przeglądarce.
# Zamknięcie tego okna zatrzymuje panel. Dane zostają w przeglądarce.

cd "$(dirname "$0")" || exit 1
PORT="${PORT:-8790}"

if lsof -i ":$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $PORT jest zajęty. Otwieram w przeglądarce."
  open "http://localhost:$PORT/"
  exit 0
fi

# Przy pierwszym uruchomieniu panel dokłada potrzebne biblioteki do własnego folderu .venv.
BIBLIOTEKI="import pdfplumber, pypdfium2, pypdf, reportlab, docx, pptx"
if ! python3 --version >/dev/null 2>&1; then
  echo "Potrzebny jest Python 3.9 lub nowszy. Pobierz go z python.org i kliknij ten plik jeszcze raz."
  read -r -p "Enter zamyka okno. "
  exit 1
fi
PY=python3
if ! "$PY" -c "$BIBLIOTEKI" >/dev/null 2>&1; then
  PY=.venv/bin/python
  if ! "$PY" -c "$BIBLIOTEKI" >/dev/null 2>&1; then
    echo "Pierwsze uruchomienie: pobieram biblioteki. Potrzebny jest internet."
    if ! { python3 -m venv .venv && "$PY" -m pip install --quiet --disable-pip-version-check pdfplumber pypdfium2 pypdf "reportlab<5" python-docx python-pptx; }; then
      echo "Nie udało się pobrać bibliotek. Sprawdź internet i kliknij ten plik jeszcze raz."
      read -r -p "Enter zamyka okno. "
      exit 1
    fi
  fi
fi

"$PY" serwer.py "$PORT" &
SERWER=$!
sleep 1
open "http://localhost:$PORT/"

echo ""
echo "  Panel turniejowy: http://localhost:$PORT/"
echo "  Zostaw to okno otwarte. Ctrl+C zatrzymuje panel."
echo ""

trap 'kill $SERWER 2>/dev/null' EXIT
wait $SERWER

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

python3 serwer.py "$PORT" &
SERWER=$!
sleep 1
open "http://localhost:$PORT/"

echo ""
echo "  Panel turniejowy: http://localhost:$PORT/"
echo "  Zostaw to okno otwarte. Ctrl+C zatrzymuje panel."
echo ""

trap 'kill $SERWER 2>/dev/null' EXIT
wait $SERWER

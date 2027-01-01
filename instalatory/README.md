# Instalatory panelu

Składa je GitHub Actions po wysłaniu tagu z numerem wersji (`.github/workflows/instalatory.yml`). Ręcznie, na Macu z procesorem Apple:

```bash
brew install makensis squashfs
python3 instalatory/pobierz-skladniki.py
python3 zbuduj.py
python3 instalatory/zbuduj-instalatory.py
```

Wynik leży w `wydanie/instalatory/`.

| Plik | Co robi |
|---|---|
| `pobierz-skladniki.py` | Pobiera Pythona i biblioteki, sprawdza sumy |
| `proba.py` | Instaluje i uruchamia gotowy plik na jego systemie |
| `uruchom.py` | Start zainstalowanego panelu: kopiuje go do folderu użytkownika, pilnuje serwera, otwiera przeglądarkę |
| `Aplikacja.swift` | Aplikacja na Maca wokół `uruchom.py` |
| `instalator.nsi` | Instalator i odinstalowanie na Windowsie |
| `biblioteki.txt` | Wersje bibliotek w instalatorach |
| `ikony/rysuj.py` | Ikony i tło DMG z księgi znaku |

## Podpisy

Bez podpisów Mac i Windows pytają przy pierwszym otwarciu, czy na pewno.
Mac: z certyfikatem „Developer ID Application” w pęku kluczy skrypt podpisze nim aplikację, potem DMG idzie do `xcrun notarytool submit` i `xcrun stapler staple`.

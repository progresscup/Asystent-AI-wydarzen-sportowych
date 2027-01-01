# Dla programistów

Budowa panelu. Opis dla organizatora i uruchomienie są w [README](README.md).

Prosty panel dla organizatorów turniejów piłkarskich dzieci i młodzieży. Działa na Twoim
komputerze, bez zakładania konta. Każda zakładka zdejmuje jeden kłopot:

| Kłopot | Zakładka |
|---|---|
| Te same dane wpisywane w każde pismo | Profil organizatora |
| Wnioski o patronat, podziękowania, formularze do wypełnienia | Patronaty i wnioski |
| Nie wiadomo, z jakiej dotacji można skorzystać | Konkursy i dotacje |
| Co obiecaliśmy sponsorowi i czy to zrobiliśmy | Partnerzy i sponsorzy, osobno dla każdego turnieju |
| Kto się zgłosił i kto zapłacił | Zapisy, Płatności |
| Podział zespołów na pokoje i lista dla ośrodka | Noclegi |
| Regulamin pisany od zera | Regulamin |
| Układanie meczów na boiska i godziny | Harmonogram |
| Wyniki na kartce, rodzice pytają o tabelę | Wyniki turnieju, Kartki sędziowskie |
| Co i kiedy napisać do trenerów i na Facebooka | Mailing, Social media |
| Plakat z herbami drużyn i opis na grupy, na których szukasz drużyn | Social media, „Plakat na zapisy” |
| Zaproszenie dla trenerów składane w Canvie | Zaproszenie |
| Dyplomy wypisywane ręcznie | Dyplomy, Nagrody |
| Umowy, rachunki, faktury | Umowy i faktury, Budżet |
| Ile czego kupić (najpierw wpisujesz, ile i dla kogo, potem „Potrzebę” sam albo po „Sprawdź zapotrzebowanie”, rachunek sprawdza JEV) | Magazyn |

Licencja: PolyForm Shield 1.0.0 (`LICENSE`) z dodatkową zgodą (`ZGODA-DLA-ORGANIZATOROW.md`). Biblioteki mają licencje MIT, BSD i Apache. PDF obsługuje `pdfy.py`.

## Wydanie

```bash
python3 zbuduj.py
```

Panel do pobrania powstaje w `wydanie/panel/`, z tych samych plików bez narzędzi autora. Skrypt dopisuje przy tym do `wersja.json` sumy obrazów z `img/`,
więc uruchom go przed commitem, w którym zmienia się obraz. Potrzebuje listy `stan/zakazane-nazwy.txt`, której nie ma w repozytorium.

## Jak uruchomić

Kliknij dwa razy `start.command` (macOS) albo uruchom:

```bash
python3 serwer.py 8790
```

i otwórz http://localhost:8790/. Serwer słucha wyłącznie na tym komputerze (127.0.0.1).

Potrzebny jest Python 3.9 lub nowszy oraz biblioteki do plików PDF i DOCX:

```bash
python3 -m pip install pdfplumber pypdfium2 pypdf "reportlab<5" python-docx python-pptx
```

## Co jest opcjonalne

Podpinasz w Ustawieniach. Bez nich działa reszta panelu.

- **Model AI.** Pisma, teksty na stronę, ocena naborów i tłumaczenia idą przez program `claude` (Claude Code)
  albo `codex` zainstalowany na Twoim komputerze i zalogowany na Twoje konto. Treść trafia
  odpowiednio do Anthropic albo OpenAI. Numer konta i logo z profilu nie są wysyłane.
- **Własny model.** Zamiast Claude i Codex: Ollama, LM Studio, OpenRouter albo inny serwer zgodny z OpenAI. Adres, model
  i klucz wpisujesz w Ustawieniach, treść idzie tylko pod ten adres. Model lokalny musi zmieścić długie teksty:
  w Ollamie ustaw `OLLAMA_CONTEXT_LENGTH=32768`. Szukanie w internecie działa przy Claude i Codex.
- **Fakturownia.** Lista faktur, PDF, wystawianie i oznaczanie wpłat. Wklejasz nazwę konta i kod
  autoryzacyjny API (Ustawienia konta > Integracja). Kod leży w `stan/fakturownia.json` na Twoim
  komputerze i idzie wyłącznie do Fakturowni.

- **Szablon zaproszenia w Canvie.** Osobny na turniej 1-, 2- i 3-dniowy, adresy wklejasz w Ustawieniach (`stan/canva-szablon.json`). Szablon to zwykły
  projekt, którego pola tekstowe mają nazwy (w Canvie: aplikacja do masowego tworzenia albo connector), a listę nazw daje `szablon()` w `js/views/zaproszenie.js`.
  „Otwórz w Canvie” robi kopię i wypełnia ją danymi turnieju, szablon zostaje bez zmian. Działa przez połączone konto albo przez connector Canva
  w Claude Code (`canva_hak.py` podstawia treść). Bez szablonu zaproszenie idzie do Canvy jako gotowe strony.
- **Plakat w Canvie.** Baza to pusty projekt 1080 × 1350 px, adres wklejasz w Ustawieniach (klucz `plakat` w `stan/canva-szablon.json`). „Otwórz w Canvie” robi
  kopię przez connector Canva w Claude Code i układa na niej napisy, kształty, zdjęcie i herby jako osobne elementy (ponad 6 herbów idzie jednym obrazem, bo Canva
  ogranicza liczbę wgrań). Kod: `_plakat` w `canva.py`, kroków pilnuje `canva_hak.py`.
- **Canva.** Regulamin, harmonogram i organizer otwierają się jako nowy projekt na Twoim koncie. Włączasz w Canvie
  logowanie dwuetapowe, zakładasz własną aplikację na canva.com/developers, wklejasz jej Client ID i Client secret i zgadzasz się na dostęp. Klucze leżą
  w `stan/canva.json` na Twoim komputerze. Bez podpięcia pobierzesz plik PPTX i przeciągniesz go na stronę Canvy. Kod: `canva.py`.
- **Facebook.** Zaplanowane posty z zakładki Social media trafiają na stronę turnieju, a Facebook publikuje je o wybranej godzinie
  (od 10 minut do 30 dni naprzód). Potrzebna jest własna aplikacja z developers.facebook.com; jej identyfikator i klucz tajny wklejasz
  w Ustawieniach, dostęp zostaje w `stan/facebook.json` na Twoim komputerze. Kod: `facebook.py`, `js/facebook.js`.
- **Formularze Google.** Panel tworzy formularze zgłoszeniowe na Twoim koncie Google i pobiera odpowiedzi. Kopiujesz z Ustawień gotowy
  skrypt, wklejasz go na script.new, wdrażasz jako aplikację internetową z dostępem „Każdy” i wklejasz jej adres. Skrypt przyjmuje
  tylko polecenia z hasłem, które panel wylosował; hasło i adres leżą w `stan/formularze.json`. Kod: `formularze.py`, `js/formularze.js`.

## Gdzie są dane

Turnieje, zespoły i ustawienia leżą w pamięci przeglądarki (localStorage, klucz `panel-turniejowy.v1`).
Po każdej zmianie panel sam odkłada ich kopię do `stan/kopie/`, a w pustej przeglądarce proponuje jej wczytanie.
Wgrane pisma, wzory dyplomów, zdjęcia i podpięcia są w folderze
`stan/`, którego git nie obejmuje.
Plik pobrany w Ustawieniach zawiera same dane, bez wgranych plików.

## Jak działają większe zakładki

**Patronaty i wnioski.** Pismo od zera jest rozłożone na fragmenty, a obok od razu widać gotową stronę.
Gdy gmina albo instytucja ma swój szablon (PDF, DOCX, TXT), wgrywasz go w tym samym miejscu: panel rozkłada go
na pola i kratki, uzupełnia z profilu, turnieju i napisanego już pisma, a resztę zostawia Tobie.
Szablon z Worda pobierzesz jako DOCX w układzie urzędu albo jako PDF w układzie uproszczonym.
Czego nie ma w danych, zostaje jako `[uzupełnij: ...]`. Przycisk „Oceń” sprawdza w JEV (TypeSafe AI, klucz w Ustawieniach), czy pismo spełnia wymagania.
Kod: `asystent.py`, `pismo.py`, `jev.py`, `js/views/pismo-edytor.js`.

**Na dziś.** Bohater marki w rogu ekranu mówi, co jest dziś ważne: dzień gry, wpłaty, maile, posty, świadczenia dla partnerów, nabory, noclegi, zadania i braki
w magazynie. Raz dziennie odzywa się sam, potem czeka zwinięty z liczbą spraw. Kliknięcie sprawy otwiera jej zakładkę. Liczy to kod z danych panelu,
bez modelu AI. Kod: `js/nadzis.js`, grafika: `img/bohater.png`. Przy podpiętym modelu jest też pole na pytanie. Do modelu idzie wyciąg ze wszystkich zakładek (`ZAKLADKI` w `js/nadzis-dane.js`),
bez osób, telefonów, maili i uwag, a odpowiada `pytanie_ai.py`. Pamięta ostatnie pytania z rozmowy. „Przypomnij mi w piątek o medalach” zapisuje jako zadanie (`zrodlo: 'przypomnienie'`) i w swoim dniu, a z godziną o tej godzinie, sam się z nim otwiera; panel musi być otwarty w przeglądarce. Gdy szuka odpowiedzi, pisze na laptopie (druga klatka: `img/bohater-pisze.png`).
Polecenia logowania Claude i Codex w Ustawieniach układa `podpiecie()` w `ai.py`, osobno dla Maca i Windowsa.

**Nowa wersja.** `aktualizacja.py` i `js/aktualizacja.js`: pobrany panel raz dziennie czyta `progresscup.pl/pobierz/wersja.json` i po kliknięciu wgrywa nową paczkę.
W folderze z `.git` aktualizacja jest wyłączona, tam służy `git pull`. Numer wydania stoi w `wersja.json`: podnieś go przed wgraniem zmienionej paczki na serwer.
Paczka ZIP i `wersja.json` z sumą idą na progresscup.pl razem.

**Instalatory.** Po wysłaniu tagu z numerem z `wersja.json` (`git tag v1.2 && git push origin v1.2`) GitHub Actions składa pliki na Windowsa, Maca i Linuksa,
uruchamia je na próbę i wydaje wersję. Wydanie czeka na Windowsa, Maca Intel i Linuksa; próba na Macu z procesorem Apple idzie osobno, bo tam GitHub ma długą kolejkę. Linki `releases/latest/download/…` prowadzą zawsze do najnowszej. Kod: `.github/workflows/instalatory.yml`, `instalatory/`.

**Gotowość turnieju.** Karta turnieju ma w spisie wszystkie zakładki przygotowania i obsługi. Przy każdej stoi, ile jest
zrobione, a przy dziale średnia w procentach. Liczy się z danych zakładek, bez odhaczania. Kod: `js/gotowosc.js`.
Zaproszenie układa się w karcie turnieju, z podglądem obok; ta sama lista stron jest w zakładce Zaproszenie.

**Usprawnienia.** Po turnieju wpisujesz, co nie zadziałało i co zmienić. Przy kolejnych turniejach te punkty stoją na górze
zakładki, dopóki ich nie odhaczysz. Kod: `js/views/usprawnienia.js`.
Przy każdym problemie jest „5 razy dlaczego”: ostatnia odpowiedź to przyczyna. „Zapytaj z AI” zadaje następne
pytanie, a gdy przyczyna jest znaleziona, proponuje usprawnienie. Pod każdą odpowiedzią jest
komentarz AI; opiera się na trzech sprawdzeniach JEV, których na ekranie nie widać (`czemu_ai.py`).

Herby drużyn: Organizer sam szuka ich w bazie 90minut.pl i na stronach klubów (`herby.py`), wycina tło
(`js/obrazy.js`, `herb`) i pokazuje do akceptacji. Herb można też wgrać. Herby są własnością klubów.

**Oferta.** Pod Turniejami, Usprawnieniami i Ustawieniami stoi blok z zapytaniem o panel dopasowany do organizatora. Kod: `js/uslugi.js`.

**Logo i ikony.** Logo w menu (`img/logo.png`) jest stałe. Logo organizatora z profilu idzie na dokumenty, stronę i dyplomy.
Ikony zakładek leżą w `img/ikony/<klucz>.png`, w kresce bohatera marki.

**Patronaty.** Po wpisaniu danych rejestrowych panel sam sprawdza wójta albo burmistrza, starostę, marszałka, ministra sportu
i PZPN: znajduje formularz, regulamin i załączniki, pobiera je i rozkłada na termin, sposób złożenia, warunki, wymagane dokumenty
i obowiązki. Punkt bez cytatu w źródle odpada. Formularz otwiera się od razu jako pola do wypełnienia. Wynik jest ważny 30 dni.
Szukanie robi model z bloku Model AI. Kod: `patronaty.py`, `js/patronaty.js`.

**Kilka organizacji.** Przełącznik nad menu. Każda organizacja ma osobne dane, pisma oraz konta Fakturowni, Facebooka i Canvy; Gmail, JEV i model AI są wspólne (`org.py`, `js/store.js`).

**Konkursy i dotacje.** Panel zbiera otwarte nabory z gminy, powiatu, województwa i całej Polski i pokazuje tylko te,
które pasują do profilu. Powiat i gmina biorą się z odpisu KRS albo z wyboru w profilu, a adresy ich biuletynów panel znajduje sam: w spisie
bip.gov.pl, a gdy urzędu tam nie ma, na jego oficjalnej stronie (adres z Wikidata po kodzie gminy lub powiatu).
Urząd, który ogłasza konkursy poza BIP, dopisuje się w słowniku `URZEDY` w pliku `konkursy.py`.
Nabory z niepełną informacją nie są pokazywane. Kod: `konkursy.py`, `bip.py`, `dopasowanie.py`, `js/views/konkursy.js`.

**Rozłożenie naboru.** Wklejasz link albo klikasz „Rozłóż nabór” przy pozycji z listy. Panel czyta stronę i dokumenty i rozkłada je na termin,
kwotę, wkład własny, sposób złożenia, wymagane dokumenty, koszty, warunki, punktację i rozliczenie. Wzory do wypełnienia otwierają się
rozłożone na pola. Wynik zostaje w `stan/nabory/`. Kod: `nabor.py`, `js/nabor.js`.

**Zapisy.** „Zespoły” to lista zgłoszeń, „Zawodnicy” to lista zawodników każdego zespołu (pusty PDF dla trenera, wklejanie listy, bramki, podpowiedzi w Dyplomach i Nagrodach). W „Wynikach” przy meczu wpisujesz numery strzelców, a nazwiska i klasyfikacja strzelców biorą się z tej listy; numer wpisany dwa razy to dwie bramki. Klasyfikacja jest tylko w panelu, nie na stronie turnieju. Mecze dzielą się na „W trakcie” i „Zakończone”: mecz kończy przycisk „Zakończ”, a litery grup i awans biorą się z harmonogramu, „Formularze” to formularze dla trenerów: rejestracyjny, ilościowy i własne. Pytania układasz sam,
a odpowiedzi wchodzą do listy zespołów. Gdy panel nie jest pewny, którego zespołu dotyczy odpowiedź, pyta. Pusta odpowiedź niczego
nie kasuje. Link do formularza trafia do maili i na stronę turnieju. Kod: `js/formularze.js`, `js/views/zespoly.js`.

**Noclegi.** Zakładka „Zespoły” to lista wszystkich zespołów z obiektem i pobytem. Nowy obiekt dodajesz nazwą albo linkiem do strony ośrodka. „Wypełnij z AI” czyta tę stronę, a bez linku sam ją znajduje po nazwie; drogę na boisko liczy z OpenStreetMap (`odleglosc.py`). Panel czyta adres, godziny zameldowania, wyżywienie, pokoje, udogodnienia i zdjęcia (`osrodek.py`), a po akceptacji dane wchodzą do zaproszenia. Każdy obiekt ma swoją zakładkę, a zespół przeciągasz na zakładkę obiektu; kolejność zakładek też zmieniasz przeciąganiem; „Podziel na pokoje” rozdziela zawodników, sztab i kierowcę. W „Pokojach
obiektu” wpisujesz pulę: ile jest pokoi 1-, 2-, 3- i 4-osobowych albo większych. Podział trzyma się puli i mówi, ilu osobom zabrakło miejsc.
Bez puli powstaje spis potrzebnych pokoi. „Pobierz Excel” daje jeden plik na obiekt,
z kartą na każdy turniej z tego roku. Kod: `js/views/noclegi.js`, `js/excel.js`.

**Budżet.** Osobna karta każdej edycji (koszty, przychody, kluby, sztab) i Łączny budżet sezonu.
W polach z liczbą działają proste działania, np. `300*2`. Szare liczby panel wylicza sam, wpisana je zastępuje. Kod: `js/views/budzet.js`.

**Profil organizatora.** Na górze stoi ocena: kompletność, poprawność i szczegółowość, a pod nią lista pól do uzupełnienia i poprawy.
Numery i zgodność z KRS sprawdza kod, a adres państwowy geokoder GUGiK (`adres.py`, wychodzi do niego sam adres), treść ocenia JEV (`js/ocena-profilu.js`, wymagania pól w `pola_ai.py`).

**O nas i Historia działań.** Organizator opisuje własnymi słowami całą działalność, także bez turniejów za sobą (np. szkółka, obozy). Pod oboma polami stoi „Co warto dopisać”: pojedyncze pytania, każde z polem na odpowiedź, bez tych, na które odpowiada reszta profilu. Zapisaną odpowiedź model wplata w opis (`nanies()` w `pola_ai.py`), zmianę można cofnąć, a bez modelu odpowiedź zostaje na końcu opisu. „Sprawdź opis” zadaje pytania do konkretnych fragmentów i odczytuje z tekstu lata, liczby, roczniki i obiekty; nie mają osobnych pól, a korzystają z nich konkursy, patronaty i wnioski, sponsorzy, maile i strona (`oNas()` w `profil.js`).

**Pisanie odpowiedzi opisowych (`pisanie.py`).** Każde pole opisowe wniosku ma osobne przejście z wymaganiami instytucji, resztą odpowiedzi i danymi panelu. Limit i liczby sprawdza kod, odpowiedź na pytanie i konkretność JEV, a niezaliczone wraca raz do poprawy.

**Historia wniosków.** „Oznacz jako złożony” zapisuje treść i PDF wniosku w `stan/zlozone/` (`historia.py`). Złożony wniosek jest szkicem na kolejną edycję, a przy każdym następnym AI bierze z niego język i stałe fakty. Odpowiedzi na pytania AI zapisują się przy piśmie i idą do modelu jako dane.

**Limit zespołów** z turnieju decyduje, na ile drużyn układa się harmonogram (`sklad` w `js/views/harmonogram.js`).

**Patronaty.** Dokumenty urzędu dzielą się na „Do wysłania”, „Po wydarzeniu” i „Załączniki” (`patronaty.py`).
Wniosek i wzory składane po turnieju otwierają się rozłożone na pola.
Odpowiedzi na jedno pytanie to jedno pole do wyboru, tabela to wiersze z kolumnami, a wpis staje nad kropkami (`pismo.py`).

**Turniej.** Otwiera się jako strona ze spisem części po lewej i polami po prawej. Pola zapisują się same.
Układ jest wspólny dla kolejnych zakładek: `js/wniosek.js`.

**JEV w tekstach i naborach.** Ocenia teksty regulaminu i strony, a w Konkursach odrzuca nabory, które na pewno nie pasują.
Bez klucza te miejsca działają jak dotąd.

**Regulamin.** Paragrafy wypełniają się z danych turnieju, profilu i harmonogramu, każdy można poprawić, przestawić
albo usunąć. Czego panel nie wie, stoi jako `[uzupełnij: ...]`. Wzór jest punktem wyjścia, nie poradą prawną.
Układ i zasady gry pochodzą z regulaminów prawdziwych turniejów i zależą od formatu (6v6, 7v7, 9v9). Zapisy, bezpieczeństwo,
dane osobowe i postanowienia końcowe dodaje się guzikami pod listą.
Kod: `js/views/regulamin.js`.

**Harmonogram.** Wybierasz jedną z 14 formuł (`js/formuly.js`), a ona ustawia boiska, długość meczu, grupy i finały. Panel pokazuje trzy najlepiej dopasowane formuły opisane zdaniami dla dokładnej liczby drużyn, a wszystkie pozostałe są w Symulacji. W bloku „Koszyki” drużyny przesuwasz między koszykami i turami, a „Losuj grupy” rozdziela każdy koszyk między grupy. Regulamin i zaproszenie biorą system rozgrywek z tej samej formuły.
Drużyna ma między meczami możliwie krótką przerwę, ale co najmniej jeden wolny termin. Gdy brakuje czasu, panel dopuszcza mecze po sobie, w miarę możliwości po tyle samo dla każdej drużyny, a na końcu rezygnuje z meczów o dalsze miejsca. Po zapisaniu każdy mecz da się poprawić, a kolizje są zaznaczone. Po wpisaniu wyników
do finałów wchodzą nazwy drużyn. Turniej dwudniowy dostaje układ z wiosny 2026: grupy na dwie zmiany, GOLD A i GOLD B, grupy
o dalsze miejsca, mecze o miejsca 1-8 i plan ramowy dnia. Kod: `js/uklad-meczow.js`, `js/views/harmonogram.js`.

**Organizer.** Rozpiski posiłków, aquaparku i zdjęć, podział szatni, transporty.
Panel rozdziela drużyny na tury tak, żeby nie wypadały w czasie meczu, a drużyny przeciągasz wprost na slajdzie: na inną drużynę, żeby je zamienić, na puste pole albo nagłówek, żeby przenieść. Rozpiski mogą wejść
też do harmonogramu. Kod: `js/views/organizer.js`.

**Wygląd dokumentów.** Regulamin i harmonogram idą na białej, pionowej kartce A4 (`js/a4.js`), organizer na stronach 16:9 (`js/slajdy.js`).
Logo jest z profilu, kolor linii z ustawień strony turnieju. Układ 16:9 regulaminu i harmonogramu z wiosny 2026 został w `js/slajdy.js` na wersję
pod konkretnego organizatora. Podgląd: `js/dokument.js`, PDF i PPTX: `dokument.py`.

**Co wychodzi z harmonogramu.** Wyniki, Organizer i Kartki sędziowskie biorą zapisane mecze. Bez nich pokazują jeden guzik: „Wgraj mecze z harmonogramu” albo „Ułóż harmonogram”.
Godziny posiłków w Organizerze idą z planu ramowego, a drużyna zmieniona w harmonogramie zmienia się też w poprawionych rozpiskach. Gotowy harmonogram z PDF wgrywa się w zakładce Harmonogram.

**Strona internetowa i Wyniki turnieju.** Wpisujesz wyniki, tabele liczą się same. Strona główna to początek, odliczanie do
najbliższego meczu (w trakcie turnieju trzy ostatnie wyniki), partnerzy i kontakt, a w menu są O turnieju, Wyniki Live, Zapisy i Kontakt. W „Zapisach” każdy nadchodzący turniej ma blok, który otwiera jego podstronę. Stronę turnieju pobierasz jako jeden plik
HTML i wrzucasz na dowolny serwer. Kod: `strona_ai.py`, `js/strona.js`, `js/views/wyniki.js`.

**Zasady i symulacja.** Zasady turnieju opisujesz własnymi słowami, model zamienia je na ustawienia, a formuły i mecze liczy panel. Symulacja pokazuje
formułę dla każdej liczby drużyn z wybranego zakresu. Kod: `zasady_ai.py`, `js/formuly.js`, `js/views/harmonogram.js`.

**Losowanie.** Kluby z tego samego województwa, miejscowości albo dwa zespoły jednego klubu mogą trafiać do różnych grup. Województwo panel ustala
z miejscowości w publicznym geokoderze GUGiK. Wysyła tam samą nazwę miejscowości. Kod: `miejscowosci.py`.

**Pobierz PDF.** Zakładki z drukiem składają też plik PDF na komputerze, w przeglądarce działającej w tle. Kod: `druk.py`, `css/druk.css`.

**Dyplomy.** Wgrywasz PDF dyplomu, przeciągasz imię i nazwę zespołu na miejsce, a panel składa
jeden plik do druku dla wszystkich wyróżnionych. Kod: `dyplom.py`, `js/views/dyplomy.js`.

**Zaproszenie.** Poziomy PDF dla trenerów: informacje ogólne, program, noclegi, oferta, płatności i kontakt. Termin, czas gry, noclegi i opłaty Karta turnieju rysuje to samo zaproszenie na żywo z wpisywanych pól (`podglad()` w `turnieje.js`).
bierze z panelu, resztę wpisujesz w miejscu; miejsca `[uzupełnij: …]` są policzone nad podglądem. W Mailingu „+ Zaproszenie PDF” dołącza je
do maila, a po zmianie danych guzik podmienia plik na świeży. Kod: `js/views/zaproszenie.js`, elementy stron: `js/slajdy.js`.

**Nagrody.** Kategorie wyróżnień zmieniasz, usuwasz i dopisujesz; lista przechodzi na następny turniej. Na dole arkusza stoją partnerzy turnieju.

**Mailing.** Ścieżkę układasz sam: ile dni przed albo po, od którego wydarzenia, o której i jaki mail. Wydarzenia to dni gry,
termin wpłaty i własne, np. otwarcie zapisów. Zmiana daty wydarzenia przesuwa wszystkie jego maile. Na start możesz wziąć gotową
ścieżkę, ścieżkę z innej edycji albo pustą. Odbiorcy mają typy: trenerzy, sponsorzy i własne
z listą adresów. Maile wysyła Gmail: z guzika albo sam, gdy przy mailu zaznaczysz „Wyślij automatycznie”. Automat działa, gdy komputer i serwer panelu są włączone;
po terminie mail wychodzi jeszcze tego samego dnia. Połączenie z Gmailem: connector Gmail na koncie Claude, potem „Połącz” w Ustawieniach (`poczta.py`, `poczta_hak.py`, `js/poczta.js`). „Napisz z AI” pisze temat i treść w stylu wcześniejszych maili organizatora (`mail_ai.py`). Kod: `js/maile.js`, `js/views/mailing.js`.

**Social media.** Plan komunikacji układa się z daty turnieju: przed, w dni gry i tydzień po. Wybierasz kanał i rodzaj publikacji (post, rolka, relacja, karuzela), w okienku tekstu wpisujesz temat i „Napisz z AI” zamienia go w copy w języku marki, wziętym z wcześniejszych postów (też z pliku stan/jezyk-marki.txt). Post układa się w okienkach jak w Meta Business Suite: kanały, zdjęcia i film,
tekst (wspólny albo osobny dla kanału), termin, a obok stoi podgląd. Tekst z planu wchodzi do posta dopiero, gdy panel ma wszystkie dane, które w nim stoją;
linia bez danych nie trafia do publikacji. Kod: `js/komunikacja.js`, `js/views/social.js`.

**Języki.** 28 języków. Tłumaczone są napisy panelu, nie treści wpisane przez organizatora. Szablony maili,
postów, umów i strony turnieju są po polsku. Słowniki: `jezyki/`, generator: `jezyki.py`.

**Strona turnieju.** Zmienia się sama przed turniejem, w trakcie i po nim: wolne miejsca i zapisy, potem wyniki na żywo, na końcu podium
i liczby. Kibic wybiera drużynę i dostaje jej mecze, miejsce w tabeli i link do wysłania. Liczby pochodzą wyłącznie z danych turnieju,
harmonogramu i profilu. Kod: `js/strona.js`, `js/views/wyniki.js`, `strona_ai.py`.

**Formularze od razu na polach.** Wnioski i wzory po wydarzeniu rozkładają się same w tle (`przygotuj.py`), zanim ktoś kliknie „Wypełnij”. Pytania AI o brakujące dane stoją pod polem, którego dotyczą.

**Formularze urzędów w internecie.** Panel czyta formularz pod linkiem, rozkłada go na pola, wypełnia z danych i daje do skopiowania.
Listy rozwijane z formularza (także z PDF) są listami w panelu. Niczego nie wysyła. Kod: `formularz_www.py`.

**Ocena wniosku.** Każde pismo dostaje szybką ocenę JEV i dokładniejszą od modelu, z uwagami przy polach. Kod: `wniosek_ocena.py`.

## Znane ograniczenia

- Plik PPTX sprawdzono, wgrywając go na canva.com. Szablon zaproszenia sprawdzono na prawdziwej Canvie przez connector w Claude. Łączenia konta własną aplikacją nie sprawdzono, tylko na atrapie API.
- Wystawiania faktur nie sprawdzono na prawdziwym koncie Fakturowni, tylko na atrapie API.

## Licencje zewnętrzne

Krój Anton (`fonty/anton.woff2`, `fonty/anton.ttf`): Copyright 2020 The Anton Project Authors, SIL Open Font License 1.1.

**Linki do maili** wpisujesz w Mailingu pod przyciskiem „Linki”.

**Kontakt na stronie turnieju.** Formularz otwiera gotową wiadomość w poczcie piszącego, bo strona jest jednym plikiem bez serwera. Dane organizatora idą z profilu.

**Ile dni trwa turniej.** Wybór w karcie turnieju, `js/dni.js`. Od liczby dni zależą: ścieżka i treść maili, plan postów, checklista, pytanie o nocleg w formularzu zgłoszeniowym oraz program i oferty w zaproszeniu. Zmiana liczby dni wymienia tylko pozycje, których nikt nie wysłał, nie odhaczył i nie poprawił.

**Wygląd dokumentów.** Każdy dokument ma białe tło, a dolny pasek i akcenty w głównym kolorze strony internetowej turnieju (`PC.slajdy.kolorStrony`).

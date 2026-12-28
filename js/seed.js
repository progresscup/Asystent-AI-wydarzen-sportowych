/* Panel turniejowy
   seed.js - dane startowe i słowniki.

   ZASADA: w danych startowych są wyłącznie rzeczy wspólne dla każdego organizatora.
   Stany magazynowe, liczby zespołów i kwoty wpłat startują puste - wpisuje je człowiek. */

window.PC = window.PC || {};

PC.seed = (function () {

  /* Kopia open source startuje bez turniejów: organizator zakłada własne. */
  const TURNIEJE_STARTOWE = [];

  /* Obiekty noclegowe pochodzą z profilu organizatora (jeden obiekt w linii). */
  function obiekty() {
    const p = (PC.store && PC.store.stan && PC.store.stan().profil) || {};
    const lista = String(p.obiektyNoclegowe || '').split('\n').map((x) => x.trim()).filter(Boolean);
    return ['Do ustalenia', 'Bez noclegu'].concat(lista);
  }

  const PRZYJAZD = ['Do ustalenia', 'Od piątku', 'Od soboty', 'Bez noclegu'];
  const STATUSY_ZESPOLU = ['Zapytanie', 'Zgłoszony', 'Potwierdzony', 'Rezygnacja'];
  const STATUSY_ZAPISOW = ['Zapisy otwarte', 'Brak wolnych miejsc', 'Zamknięte', 'Zakończony'];
  const STATUSY_ZAMOWIENIA = ['Do zamówienia', 'Zamówione', 'Dostarczone', 'Anulowane'];

  const KATEGORIE_MAGAZYNU = [
    'Nagrody', 'Materiały drukowane', 'Strefa rekreacyjna',
    'Sprzęt turniejowy', 'Fan Store', 'Biuro i logistyka'
  ];

  const TYPY_PARTNEROW = ['Sponsor główny', 'Sponsor', 'Partner', 'Patronat'];
  const PRIORYTETY = ['Wysoki', 'Zwykły', 'Niski'];

  const KATEGORIE_ZADAN = ['Wpłaty', 'Zapisy', 'Zamówienia', 'Materiały', 'Partnerzy', 'Nocleg', 'Marketing', 'Turniej'];

  /* ============================================================
     RYTM TYGODNIOWY PRZY TURNIEJU
     Źródło: rozpiska organizatora (miesiące w kolumnach, tygodnie w wierszach),
     Tydzień 0 to tydzień, w którym gramy.
     Zadania siadają na poniedziałku swojego tygodnia.
     ============================================================ */
  const RYTM_TURNIEJOWY = [
    {
      tydzien: -3, zadania: [
        { tytul: 'Przypomnienie o dopłacie wpisowego', kategoria: 'Wpłaty', priorytet: 'Wysoki' },
        { tytul: 'Ustalić ilości worków', kategoria: 'Zamówienia', priorytet: 'Zwykły' },
        { tytul: 'Projekty ubrań', kategoria: 'Materiały', priorytet: 'Zwykły' }
      ]
    },
    {
      tydzien: -2, zadania: [
        { tytul: 'Przypomnienie o opłacie rejestracyjnej', kategoria: 'Wpłaty', priorytet: 'Wysoki' },
        { tytul: 'Plansze dla rodziców', kategoria: 'Materiały', priorytet: 'Zwykły' },
        { tytul: 'Zamówienie ubrań', kategoria: 'Zamówienia', priorytet: 'Wysoki' }
      ]
    },
    {
      tydzien: -1, zadania: [
        { tytul: 'Zamówienie tuszy i ramek', kategoria: 'Zamówienia', priorytet: 'Zwykły' },
        { tytul: 'Zaproszenia dla partnerów', kategoria: 'Partnerzy', priorytet: 'Zwykły' }
      ]
    },
    {
      tydzien: 0, zadania: [
        { tytul: 'Zamówienie tuszy i ramek', kategoria: 'Zamówienia', priorytet: 'Zwykły' },
        { tytul: 'Zaproszenia dla partnerów', kategoria: 'Partnerzy', priorytet: 'Zwykły' }
      ]
    }
  ];

  /* Stały punkt każdego tygodnia w całym cyklu. */
  const ZADANIE_COTYGODNIOWE = { tytul: 'Przegląd wpłat', kategoria: 'Wpłaty', priorytet: 'Wysoki' };

  /* Zadania jednorazowe sezonu, z planu organizatora.
     Data = poniedziałek tygodnia, w którym stoi karteczka.
     Pozycje oznaczone `doPotwierdzenia` odczytałem z małego druku i wymagają Twojego potwierdzenia. */
  const PLAN_SEZONU = [];

  /* ============================================================
     Generatory
     ============================================================ */

  function zadanie(tytul, termin, opcje) {
    return Object.assign({
      id: PC.util.uid('zad'),
      tytul: tytul,
      termin: termin,
      turniejId: '',
      kategoria: '',
      priorytet: 'Zwykły',
      zrodlo: '',
      zrobione: false,
      notatki: ''
    }, opcje || {});
  }

  /* Rytm tygodniowy dla jednego turnieju. Zwraca liczbę dodanych zadań. */
  function rytmDlaTurnieju(db, turniej) {
    const poniedzialekTurnieju = PC.util.poniedzialek(turniej.dataOd);
    let dodano = 0;
    /* klucz globalny, bo w tygodniach, w których nakładają się dwie edycje,
       ta sama czynność nie ma się dublować - rozróżnia je rocznik w nazwie */
    const maja = new Set(db.zadania.map((z) => z.termin + '|' + z.tytul));
    const etykieta = turniej.rocznik ? ' (rocznik ' + turniej.rocznik + ')' : '';

    RYTM_TURNIEJOWY.forEach((tydz) => {
      const termin = PC.util.przesun(poniedzialekTurnieju, tydz.tydzien * 7);
      tydz.zadania.forEach((zz) => {
        const z = { tytul: zz.tytul + etykieta, kategoria: zz.kategoria, priorytet: zz.priorytet };
        if (maja.has(termin + '|' + z.tytul)) return;
        maja.add(termin + '|' + z.tytul);
        db.zadania.push(zadanie(z.tytul, termin, {
          turniejId: turniej.id,
          kategoria: z.kategoria,
          priorytet: z.priorytet || 'Zwykły',
          zrodlo: 'rytm'
        }));
        dodano++;
      });
    });

    /* sam turniej jako pozycja w kalendarzu zadań */
    const kluczTurnieju = turniej.dataOd + '|Turniej: ' + turniej.nazwa;
    if (!maja.has(kluczTurnieju)) {
      db.zadania.push(zadanie('Turniej: ' + turniej.nazwa, turniej.dataOd, {
        turniejId: turniej.id, kategoria: 'Turniej', priorytet: 'Wysoki', zrodlo: 'rytm'
      }));
      dodano++;
    }
    return dodano;
  }

  /* Cotygodniowy przegląd wpłat na wszystkie poniedziałki cyklu. */
  function przegladyWplat(db, odIso, doIso) {
    let dodano = 0;
    const maja = new Set(db.zadania
      .filter((z) => z.tytul === ZADANIE_COTYGODNIOWE.tytul)
      .map((z) => z.termin));
    let kursor = PC.util.poniedzialek(odIso);
    const koniec = PC.util.poniedzialek(doIso);
    let bezpiecznik = 0;
    while (kursor <= koniec && bezpiecznik++ < 200) {
      if (!maja.has(kursor)) {
        db.zadania.push(zadanie(ZADANIE_COTYGODNIOWE.tytul, kursor, {
          kategoria: ZADANIE_COTYGODNIOWE.kategoria,
          priorytet: ZADANIE_COTYGODNIOWE.priorytet,
          zrodlo: 'rytm'
        }));
        dodano++;
      }
      kursor = PC.util.przesun(kursor, 7);
    }
    return dodano;
  }

  /* Jednorazowe pozycje sezonu z rozpiski. */
  function planSezonu(db) {
    let dodano = 0;
    const maja = new Set(db.zadania.map((z) => z.termin + '|' + z.tytul));
    PLAN_SEZONU.forEach((p) => {
      if (maja.has(p.data + '|' + p.tytul)) return;
      db.zadania.push(zadanie(p.tytul, p.data, {
        kategoria: p.kategoria,
        priorytet: p.priorytet || 'Zwykły',
        zrodlo: 'plan',
        notatki: p.doPotwierdzenia ? 'Nazwa do potwierdzenia.' : ''
      }));
      dodano++;
    });
    return dodano;
  }

  /* ---------- umowy ----------
     Listy rodzajów i statusów są moją propozycją, nie spisem z Twoich dokumentów.
     Nadpisz je, jak tylko będzie wiadomo, jakie umowy realnie podpisujecie. */
  const TYPY_UMOW = [
    'Sponsorska', 'Barterowa', 'Najem obiektu', 'Nocleg', 'Catering', 'Transport',
    'Ekipa foto-wideo', 'Sędziowie', 'Ubezpieczenie', 'Wizerunek', 'Darowizna', 'Inna'
  ];

  const STATUSY_UMOWY = ['Projekt', 'Do podpisu', 'Podpisana', 'Zakończona', 'Odrzucona'];

  /* ---------- checklista tygodnia przed turniejem ----------
     `dni` liczy się od pierwszego dnia gry i służy tylko do podpowiedzi z datą. */
  const CHECKLISTA = [
    { sekcja: '3 tyg. do', dni: 21, pozycje: ['Liczba osób od zespołów', 'Woda i przekąski'] },
    { sekcja: 'Sobota', dni: 7, pozycje: ['Terminarz i regulamin dla klubów', 'Terminarz i regulamin dla sędziów'] },
    { sekcja: 'Niedziela', dni: 6, pozycje: ['Zgody rodziców', 'Informacja o noclegach'] },
    { sekcja: 'Poniedziałek', dni: 5, pozycje: ['Terminarz do obiektu', 'Potwierdzenie noclegów'] },
    { sekcja: 'Wtorek', dni: 4, pozycje: ['Ubezpieczenie', 'Terminarz online'] },
    { sekcja: 'Środa', dni: 3, pozycje: ['Zliczenie zgód', 'Posiłki i transport', 'Sędziowie i medyk'] },
    { sekcja: 'Czwartek', dni: 2, pozycje: ['Odprawa trenerów', 'Paczka do druku'] },
    { sekcja: 'Piątek', dni: 1, pozycje: ['Sprawdzenie wpłat', 'Sprzęt i nagrody spakowane'] },
    { sekcja: 'Po', dni: -3, pozycje: ['Podziękowania', 'Rozliczenie turnieju'] }
  ];

  /* stabilne id pozycji, żeby odhaczenia przeżyły zmianę kolejności w tablicy wyżej */
  function pozycjeChecklisty() {
    const out = [];
    CHECKLISTA.forEach((s, i) => {
      s.pozycje.forEach((p, j) => {
        out.push({ id: 'ch' + i + '-' + j, sekcja: s.sekcja, dni: s.dni, tytul: p, nocleg: /nocleg/i.test(p) });
      });
    });
    return out;
  }
  function zadanieChecklisty(t, p, ok) {
    const termin = PC.util.przesun(t.dataOd, -p.dni);
    return { id: PC.util.uid('zad'), poz: p.id, tytul: p.tytul, termin: termin, terminWzor: termin, turniejId: t.id,
      kategoria: 'Checklista', priorytet: 'Zwykły', zrodlo: 'checklista', status: ok ? 'Zrobione' : 'Do zrobienia', zrobione: ok, notatki: '' };
  }

  function zaloz(db) {
    const istniejace = new Set(db.turnieje.map((t) => t.dataOd + '|' + t.rocznik));
    const nowe = [];
    TURNIEJE_STARTOWE.forEach((t) => {
      if (istniejace.has(t.dataOd + '|' + t.rocznik)) return;
      const rekord = Object.assign({
        id: PC.util.uid('tur'),
        miejsce: '',
        limit: null,
        notatki: ''
      }, t);
      db.turnieje.push(rekord);
      nowe.push(rekord);
    });

    nowe.forEach((t) => rytmDlaTurnieju(db, t));
    planSezonu(db);

    if (db.turnieje.length) {
      const chrono = db.turnieje.slice().sort((a, b) => String(a.dataOd).localeCompare(String(b.dataOd)));
      /* przeglądy wpłat idą od pierwszej pozycji sezonu, nie dopiero od pierwszego turnieju */
      const daty = db.zadania.map((z) => z.termin).filter(Boolean).concat([chrono[0].dataOd]);
      daty.sort();
      przegladyWplat(db, daty[0], chrono[chrono.length - 1].dataOd);
    }
  }

  return {
    TURNIEJE_STARTOWE, zadanieChecklisty, get OBIEKTY() { return obiekty(); }, PRZYJAZD, STATUSY_ZESPOLU, STATUSY_ZAPISOW,
    STATUSY_ZAMOWIENIA, KATEGORIE_MAGAZYNU, TYPY_PARTNEROW,
    PRIORYTETY, KATEGORIE_ZADAN,
    RYTM_TURNIEJOWY, ZADANIE_COTYGODNIOWE, PLAN_SEZONU,
    CHECKLISTA, pozycjeChecklisty,
    TYPY_UMOW, STATUSY_UMOWY,
    zaloz, rytmDlaTurnieju, przegladyWplat, planSezonu
  };
})();

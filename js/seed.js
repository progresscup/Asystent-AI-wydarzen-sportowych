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

  /* ---------- checklista przygotowań ----------
     Kolejność z arkusza i tablicy organizatora: najpierw rytm tygodniowy, potem ostatni tydzień dzień po dniu i to, co po turnieju.
     `dni` liczy się od pierwszego dnia gry; null: pozycja bez terminu, bo dotyczy tylko części turniejów. */
  const CHECKLISTA = [
    { sekcja: 'Wcześniej', dni: 26, pozycje: ['Przypomnienie o dopłacie wpisowego', 'Ustalić ilości worków', 'Projekty ubrań', 'Batony', 'Woda'] },
    { sekcja: '3 tyg. do', dni: 21, pozycje: ['Formularz końcowy'] },
    { sekcja: '2 tyg. do', dni: 19, pozycje: ['Przypomnienie o opłacie rejestracyjnej', 'Plansze dla rodziców', 'Zamówienie ubrań'] },
    { sekcja: 'Tydzień do', dni: 12, pozycje: ['Zamówienie tuszy i ramek', 'Zaproszenia dla partnerów'] },
    { sekcja: 'Sobota', dni: 7, pozycje: ['Harmonogram dla klubów', 'Harmonogram dla sędziów', 'Regulamin dla klubów', 'Regulamin dla sędziów'] },
    { sekcja: 'Niedziela', dni: 6, pozycje: ['Agenda noclegowa', 'Wysłanie zgód'] },
    { sekcja: 'Poniedziałek', dni: 5, pozycje: ['Harmonogram do obiektu', 'Lista pokoi do noclegów', 'Potwierdzenie noclegów'] },
    { sekcja: 'Wtorek', dni: 4, pozycje: ['Ubezpieczenie', 'Harmonogram online'] },
    { sekcja: 'Środa', dni: 3, pozycje: ['Zliczenie zgód', 'Grupa trenerska', 'Transport, pizza i sparingi', 'Plan marketingowy', 'MVP'] },
    { sekcja: 'Czwartek', dni: 2, pozycje: ['Odprawa', 'Paczka do druku', 'Organizer'] },
    { sekcja: 'Piątek', dni: 1, pozycje: ['Sprawdzenie zaliczek na koncie', 'Aktualizacja budżetu'] },
    { sekcja: 'Po', dni: -3, pozycje: ['Kody do nagród', 'Mail z promocją partnera'] },
    { sekcja: 'Inne', dni: null, pozycje: ['Sprawozdanie z patronatu', 'Odebrać nośniki', 'Oddać nośniki'] }
  ];

  /* id pozycji to miejsce w tablicy wyżej; po zmianie tablicy trzeba podnieść WZOR_CHECKLISTY i dopisać przejście w przejdzNaWzor */
  const WZOR_CHECKLISTY = 2;
  function pozycjeChecklisty() {
    const out = [];
    CHECKLISTA.forEach((s, i) => {
      s.pozycje.forEach((p, j) => {
        out.push({ id: 'ch' + i + '-' + j, sekcja: s.sekcja, dni: s.dni, tytul: p, nocleg: /nocleg|pizza/i.test(p) });
      });
    });
    return out;
  }
  const terminPozycji = (t, p) => p.dni === null ? '' : PC.util.przesun(t.dataOd, -p.dni);
  function zadanieChecklisty(t, p, ok) {
    const termin = terminPozycji(t, p);
    return { id: PC.util.uid('zad'), poz: p.id, tytul: p.tytul, termin: termin, terminWzor: termin, turniejId: t.id,
      kategoria: 'Checklista', priorytet: 'Zwykły', zrodlo: 'checklista', status: ok ? 'Zrobione' : 'Do zrobienia', zrobione: ok, notatki: '' };
  }

  /* Pozycje pierwszego wzoru i zadania z dawnego „rytmu tygodniowego”: co je zastępuje teraz. */
  const DAWNE = {
    'Liczba osób od zespołów': ['Formularz końcowy'], 'Woda i przekąski': ['Batony', 'Woda'],
    'Terminarz i regulamin dla klubów': ['Harmonogram dla klubów', 'Regulamin dla klubów'], 'Terminarz i regulamin dla sędziów': ['Harmonogram dla sędziów', 'Regulamin dla sędziów'],
    'Zgody rodziców': ['Wysłanie zgód'], 'Informacja o noclegach': ['Agenda noclegowa'], 'Terminarz do obiektu': ['Harmonogram do obiektu'],
    'Potwierdzenie noclegów': ['Lista pokoi do noclegów', 'Potwierdzenie noclegów'], 'Ubezpieczenie': ['Ubezpieczenie'], 'Terminarz online': ['Harmonogram online'],
    'Zliczenie zgód': ['Zliczenie zgód'], 'Posiłki i transport': ['Transport, pizza i sparingi'], 'Sędziowie i medyk': [], 'Odprawa trenerów': ['Odprawa'],
    'Paczka do druku': ['Paczka do druku'], 'Sprawdzenie wpłat': ['Sprawdzenie zaliczek na koncie'], 'Sprzęt i nagrody spakowane': [], 'Podziękowania': [], 'Rozliczenie turnieju': []
  };

  /* Raz: zadania z pierwszego wzoru, których nikt nie ruszał, zastępuje obecna lista. Odhaczone przenoszą odhaczenie,
     a poprawione, z notatką albo przypisane do osoby zostają jako zwykłe zadania. Pozycja skasowana wcześniej nie wraca. */
  function przejdzNaWzor(db) {
    if (db.checklistaWzor === WZOR_CHECKLISTY) return false;
    db.checklistaWzor = WZOR_CHECKLISTY;
    const wzor = pozycjeChecklisty(), rytm = new Set(RYTM_TURNIEJOWY.reduce((a, x) => a.concat(x.zadania.map((z) => z.tytul)), []));
    let zmiana = false;
    db.turnieje.filter((t) => t.checklistaZalozona).forEach((t) => {
      const zrobione = {}, byly = new Set(), usun = new Set();
      db.zadania.filter((z) => z.turniejId === t.id).forEach((z) => {
        const tytul = String(z.tytul || '').replace(/ \(rocznik [^)]*\)$/, ''), zRytmu = z.zrodlo === 'rytm' && rytm.has(tytul), nowe = zRytmu ? [tytul] : z.poz && DAWNE[tytul];
        const poprawione = z.notatki || z.osobaId || (z.poz && z.termin !== z.terminWzor);
        if (nowe) {
          nowe.forEach((n) => { byly.add(n); if (z.zrobione) zrobione[n] = true; });
          if (!poprawione && (nowe.length || !z.zrobione)) { usun.add(z.id); return; }
          if (nowe.length) {      /* poprawione zostaje na swoim miejscu listy, z terminem i treścią organizatora */
            nowe.forEach((n) => byly.delete(n));
            const p = wzor.find((x) => x.tytul === nowe[0]);
            z.poz = p.id; z.terminWzor = terminPozycji(t, p);
            return;
          }
        }
        if (z.zrodlo === 'rytm' && /^Turniej: /.test(tytul) && !poprawione) { usun.add(z.id); return; }
        if (z.poz) { delete z.poz; delete z.terminWzor; }
      });
      const stare = new Set(Object.keys(DAWNE).reduce((a, k) => a.concat(DAWNE[k]), []));
      db.zadania = db.zadania.filter((z) => !usun.has(z.id));
      wzor.forEach((p) => {
        if (stare.has(p.tytul) && !byly.has(p.tytul)) return;
        if (p.nocleg && !PC.dni.nocuje(t)) return;
        db.zadania.push(zadanieChecklisty(t, p, !!zrobione[p.tytul]));
      });
      zmiana = true;
    });
    return zmiana;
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
    zaloz, przejdzNaWzor, terminPozycji, przegladyWplat, planSezonu
  };
})();

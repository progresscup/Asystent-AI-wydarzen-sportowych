/* Panel turniejowy
   store.js - jedno miejsce na dane. Zapis w localStorage przeglądarki.
   Dane nie wychodzą poza ten komputer. Kopia zapasowa = eksport JSON z zakładki Ustawienia. */

window.PC = window.PC || {};

PC.store = (function () {
  const KLUCZ = 'panel-turniejowy.v1';
  const WERSJA = 1;
  const sluchacze = [];

  let db = null;
  let nowa = false;          // baza założona przed chwilą, bo przeglądarka była pusta

  function pustaBaza() {
    return {
      wersja: WERSJA,
      utworzono: PC.util.iso(new Date()),
      idBazy: PC.util.uid('baza'),
      ustawienia: {
        organizator: '',
        osoba: '',
        email: '',
        telefon: '',
        wpisowe: null,
        zaliczka: null,
        linkZapisow: '',
        linkArkusza: '',
        ekipa: '',
        walutaInfo: ''
      },
      /* Profil organizatora: wypełnia go sam organizator (js/views/profil.js). */
      profil: {},
      turnieje: [],
      /* Konkursy: własne nabory i statusy naborów z sieci (klucz: adres wpisu). */
      nabory: [],
      konkursyStatusy: {},
      przychody: [],
      cykl: [],
      /* Budżet: osoby ze sztabu w noclegach i posiłkach, księga konta i gotówki, stany początkowe lat. */
      sztabNoclegi: [],
      kasa: [],
      kasaRok: {},
      aktywnyTurniejId: '',
      zespoly: [],
      /* Formularze zgłoszeniowe turniejów (js/formularze.js). */
      formularze: [],
      usprawnienia: [],
      magazyn: [],
      ruchy: [],
      zamowienia: [],
      zadania: [],
      partnerzy: [],
      posty: [],
      /* Plan komunikacji turnieju (js/komunikacja.js): termin to odstęp od pierwszego albo ostatniego dnia. */
      komunikacja: [],
      produkcja: [],
      obsada: [],
      zalozenia: [],
      dyplomy: [],
      /* Wgrane PDF-y dyplomów: plik leży w stan/dyplomy, tu położenie pól. Wybór dla turnieju: turniej.wzorDyplomu. */
      wzoryDyplomow: [],
      nagrody: {},
      mecze: [],
      kroki: [],
      umowy: [],
      wykonawcy: [],
      zlecenia: [],
      wiadomosci: [],
      budzet: [],
      todo: [],
      rozpiskaStan: {},
      checklista: {}
    };
  }

  /* Grupa wpisana samymi znakami, np. „<<<<”, robiła w harmonogramie osobną tabelę. Mecz wraca do grupy, w której grają obie drużyny. */
  function naprawGrupy() {
    const wGrupie = (m) => !m.faza || m.faza === 'Grupa', dobra = (g) => /[\p{L}\d]/u.test(g || '');
    (db.mecze || []).filter((m) => wGrupie(m) && m.grupa && !dobra(m.grupa)).forEach((m) => {
      const grupy = (n) => db.mecze.filter((x) => x.turniejId === m.turniejId && wGrupie(x) && dobra(x.grupa) && (x.zespolA === n || x.zespolB === n)).map((x) => x.grupa);
      const b = grupy(m.zespolB);
      m.grupa = grupy(m.zespolA).find((g) => b.indexOf(g) !== -1) || '';
    });
  }

  function wczytaj() {
    try {
      const raw = localStorage.getItem(KLUCZ);
      if (raw) {
        db = JSON.parse(raw);
        // uzupełnienie brakujących kolekcji po ewentualnej starszej wersji pliku
        const wzor = pustaBaza();
        Object.keys(wzor).forEach((k) => {
          if (db[k] === undefined) db[k] = wzor[k];
        });
        naprawGrupy();
        podpiszOrg();
        return db;
      }
    } catch (e) {
      console.error('Nie udało się odczytać zapisanych danych:', e);
    }
    nowa = true;
    db = pustaBaza();
    if (window.PC && PC.seed) PC.seed.zaloz(db);
    podpiszOrg();
    zapisz();
    return db;
  }

  /* Przeniesienie grupy z notatek do własnego pola, dla baz założonych przed tą zmianą. */
  function przeniesGrupy() {
    const d = stan();
    if (d.grupyPrzeniesione) return;
    zmien((baza) => {
      baza.zespoly.forEach((z) => {
        const m = /Z arkusza:\s*([^.]+)/.exec(z.notatki || '');
        if (m && !z.grupa) {
          z.grupa = m[1].trim();
          z.notatki = String(z.notatki).replace(m[0], '').trim();
        }
      });
      baza.grupyPrzeniesione = true;
    });
  }

  /* Obsada z arkusza wchodzi raz, do edycji, które nie mają jeszcze żadnego zespołu.
     Dzięki temu działa też przy bazie założonej wcześniej, a Twoich zmian nie rusza. */
  function wgrajObsade() {
    if (!window.PC || !PC.daneZespolow) return;
    const d = stan();
    if (d.obsadaWgrana) return;
    let wynik = { dodano: 0 };
    zmien((baza) => {
      wynik = PC.daneZespolow.wgraj(baza);
      baza.obsadaWgrana = true;
    });
    if (wynik.dodano) {
      PC.util.toast('Wgrano obsadę z arkusza: ' + wynik.dodano + ' zespołów w ' +
        wynik.edycji + ' ' + PC.util.odmiana(wynik.edycji, 'edycji', 'edycjach', 'edycjach') + '.');
    }
  }

  /* Kartoteka zleceniobiorców z umów 2025. Wchodzi raz, tylko do pustej kartoteki.
     Po wgraniu plik js/dane-wykonawcy.js można skasować - dane są już w przeglądarce. */
  function wgrajWykonawcow() {
    if (!window.PC || !PC.daneWykonawcy) return;
    const d = stan();
    if (d.wykonawcyWgrani) return;
    let wynik = { dodano: 0 };
    zmien((baza) => {
      wynik = PC.daneWykonawcy.wgraj(baza);
      baza.wykonawcyWgrani = true;
    });
    if (wynik.dodano) {
      PC.util.toast('Wgrano kartotekę zleceniobiorców: ' + wynik.dodano + ' osób z umów 2025.');
    }
  }

  /* Odpowiedzi z formularzy ilościowych. Wchodzą raz, po wgraniu list zgłoszeń.
     Po tym plik js/dane-formularzy.js można skasować - dane są już w przeglądarce. */
  function wgrajFormularze() {
    if (!window.PC || !PC.daneFormularzy) return;
    const d = stan();
    if (d.formularzeWgrane) return;
    let wynik = { uzupelnione: 0, dodane: 0 };
    zmien((baza) => {
      wynik = PC.daneFormularzy.wgraj(baza);
      baza.formularzeWgrane = true;
    });
    if (wynik.uzupelnione || wynik.dodane) {
      PC.util.toast('Formularze ilościowe: uzupełnione ' + wynik.uzupelnione +
        (wynik.dodane ? ', dopisane nowe ' + wynik.dodane : '') + '.');
    }
  }

  /* ---------- terminy zadań ----------
     Zadanie zostaje w swoim dniu: po terminie jest czerwone, zrobione zielone. Zadania przesunięte kiedyś przez panel
     (`terminPierwotny`) wracają raz na pierwotny termin, chyba że ktoś sam ustawił im później inny. */
  function cofnijPrzeniesienia() {
    const jutro = PC.util.przesun(PC.util.iso(PC.util.dzis()), 1);
    if (!stan().zadania.some((z) => z.terminPierwotny || z.przeniesienia)) return;
    zmien((db) => db.zadania.forEach((z) => {
      if (z.terminPierwotny && z.termin <= jutro) z.termin = z.terminPierwotny;
      delete z.terminPierwotny; delete z.przeniesienia;
    }));
  }
  function poTerminie(z) { return !z.zrobione && !!z.termin && PC.util.doDni(z.termin) < 0; }

  function pilnujTerminow() {
    cofnijPrzeniesienia();
    if (rozpiszChecklisty(stan())) zapisz();
  }

  /* ---------- checklista przygotowań ----------
     Checklista i tablica pokazują te same rekordy z kolekcji `zadania`. Pozycja wzoru ma pole `poz`
     (id z PC.seed.pozycjeChecklisty) i raz zakłada się dla każdego turnieju. Skasowana nie wraca,
     bo turniej ma znacznik. Dawna mapa `checklista` służy już tylko do przeniesienia starych odhaczeń. */
  function rozpiszChecklisty(d) {
    let zmiana = PC.seed.przejdzNaWzor(d);
    const wzor = PC.seed.pozycjeChecklisty();
    d.turnieje.forEach((t) => {
      if (!t.dataOd) return;
      if (!t.checklistaZalozona) {
        wzor.forEach((p) => {
          if (p.nocleg && !PC.dni.nocuje(t)) return;
          d.zadania.push(PC.seed.zadanieChecklisty(t, p, !!(d.checklista || {})[t.id + '|' + p.id]));
        });
        t.checklistaZalozona = t.dataOd;
        zmiana = true;
      } else if (t.checklistaZalozona !== t.dataOd) {
        /* turniej zmienił datę: niezrobione pozycje idą za nim, chyba że ktoś sam ustawił termin */
        d.zadania.forEach((z) => {
          const p = z.turniejId === t.id && z.poz && wzor.find((x) => x.id === z.poz);
          if (!p) return;
          const termin = PC.seed.terminPozycji(t, p);
          if (!z.zrobione && z.termin === z.terminWzor) {
            z.termin = termin;
          }
          z.terminWzor = termin;
        });
        t.checklistaZalozona = t.dataOd;
        zmiana = true;
      }
    });
    return zmiana;
  }

  /* Pozycja checklisty turnieju, który dawno się odbył: zostaje na liście, ale nie jest zaległością na dziś. */
  function poTurnieju(z) {
    if (!z.poz) return false;
    const t = znajdz('turnieje', z.turniejId);
    return !!t && PC.util.doDni(t.dataDo || t.dataOd) < -14;
  }

  /* ---------- umowy ---------- */

  function umowyChrono() {
    return stan().umowy.slice().sort((a, b) =>
      String(b.dataDo || b.dataPodpisania || '').localeCompare(String(a.dataDo || a.dataPodpisania || '')));
  }

  function umowyDoPodpisu() {
    return stan().umowy.filter((u) => u.status === 'Projekt' || u.status === 'Do podpisu');
  }

  /* Ścieżka mailowa powstaje sama z kalendarza: każdy turniej, który jeszcze jej nie ma,
     dostaje komplet kroków liczonych od swojej daty. Dotyczy też turniejów dodanych później. */
  function wgrajSciezki() {
    const d = stan(), dzis = PC.util.iso(PC.util.dzis());
    const bez = d.turnieje.filter((t) => !t.sciezka && !d.kroki.some((k) => k.turniejId === t.id));   /* pusta ścieżka ułożona celowo zostaje pusta */
    const stare = d.turnieje.filter((t) => bez.indexOf(t) < 0 && (t.sciezka || 1) < PC.maile.WERSJA_SCIEZKI);
    if (stare.length) zmien((baza) => baza.turnieje.forEach((t) => {
      if (stare.some((x) => x.id === t.id)) PC.maile.uaktualnij(baza, t, dzis);
    }));
    if (!bez.length) return 0;
    zmien((baza) => {
      bez.forEach((t) => {
        const x = baza.turnieje.find((y) => y.id === t.id);
        if (x) x.sciezka = PC.maile.WERSJA_SCIEZKI;
        PC.maile.TYPY.forEach((typ) => {
          PC.maile.krokiStartowe(t, typ, dzis).forEach((k) => {
            baza.kroki.push(PC.maile.krok(t.id, typ, k));
          });
        });
      });
    });
    return bez.length;
  }

  function zapisz() {
    try {
      localStorage.setItem(KLUCZ, JSON.stringify(db));
    } catch (e) {
      PC.util.toast('Nie udało się zapisać danych w przeglądarce.', 'blad');
      console.error(e);
    }
    if (PC.kopia) PC.kopia.planuj();
  }

  /* ---------- organizacje ----------
     Czynna baza leży pod KLUCZ, pozostałe pod KLUCZ_ORG + idBazy. Dodana organizacja ma „osobno”: serwer trzyma jej
     pisma i konta w osobnym folderze (org.py), a rozpoznaje ją po ciasteczku. */
  const KLUCZ_ORG = 'panel-turniejowy.org.';

  function podpiszOrg() {
    document.cookie = 'pc_org=' + (db.osobno ? db.idBazy : '') + '; path=/; SameSite=Lax; max-age=' + (db.osobno ? 31536000 : 0);
  }

  function opisOrg(b, czynna) {
    const p = b.profil || {};
    return { id: b.idBazy, nazwa: p.skrot || p.nazwa || '', logo: p.logo || '', czynna: czynna };
  }

  function odlozone() {
    const w = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.indexOf(KLUCZ_ORG) !== 0) continue;
      try { w.push(JSON.parse(localStorage.getItem(k))); } catch (e) { console.error(e); }
    }
    return w;
  }

  function organizacje() {
    return [opisOrg(stan(), true)].concat(odlozone().map((b) => opisOrg(b, false))).sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl') || (a.id < b.id ? -1 : 1));
  }

  const pustaOrg = (b) => !b.turnieje.length && !b.zespoly.length && !b.partnerzy.length && !Object.keys(b.profil || {}).length;

  /* Najpierw odkładamy bieżącą, dopiero potem wczytujemy następną: brak miejsca przerywa zmianę bez straty danych. */
  function podmienOrg(tekst, idNowej) {
    const byla = stan();
    if (!byla.idBazy) byla.idBazy = PC.util.uid('baza');
    if (!(byla.osobno && pustaOrg(byla))) localStorage.setItem(KLUCZ_ORG + byla.idBazy, JSON.stringify(byla));
    try { localStorage.setItem(KLUCZ, tekst); } catch (e) { localStorage.removeItem(KLUCZ_ORG + byla.idBazy); throw e; }
    localStorage.removeItem(KLUCZ_ORG + idNowej);
    db = JSON.parse(tekst);
    podpiszOrg();
  }

  function przelaczOrg(id) {
    const tekst = localStorage.getItem(KLUCZ_ORG + id);
    if (!tekst) throw new Error('Nie ma już tej organizacji.');
    podmienOrg(tekst, id);
  }

  function nowaOrg() {
    const b = pustaBaza();
    if (PC.seed) PC.seed.zaloz(b);
    b.osobno = true;
    podmienOrg(JSON.stringify(b), b.idBazy);
  }

  /* Dane wczytane z kopii w pustej przeglądarce: pozostałe organizacje wracają do przełącznika. */
  function odlozOrg(b) { if (b && b.idBazy && b.idBazy !== stan().idBazy) localStorage.setItem(KLUCZ_ORG + b.idBazy, JSON.stringify(b)); }

  function stan() {
    if (!db) wczytaj();
    return db;
  }

  function zmien(fn) {
    fn(stan());
    rozpiszChecklisty(stan());
    zapisz();
    sluchacze.forEach((s) => s());
  }

  function nasluchuj(fn) { sluchacze.push(fn); }
  function odswiez() { sluchacze.forEach((s) => s()); }

  /* ---------- ogólne CRUD ---------- */

  function dodaj(kolekcja, obiekt) {
    const rekord = Object.assign({ id: PC.util.uid(kolekcja.slice(0, 3)) }, obiekt);
    zmien((d) => d[kolekcja].push(rekord));
    return rekord;
  }

  function aktualizuj(kolekcja, id, zmiany) {
    zmien((d) => {
      const r = d[kolekcja].find((x) => x.id === id);
      if (r) Object.assign(r, zmiany);
    });
  }

  /* Turniej znika razem ze wszystkim, co do niego należy. Wspólne dla usun() i wyczyscKalendarz(). */
  function usunTurniejZ(d, id) {
    d.turnieje = d.turnieje.filter((x) => x.id !== id);
    d.zespoly = d.zespoly.filter((z) => z.turniejId !== id);
    d.formularze = d.formularze.filter((z) => z.turniejId !== id);
    d.usprawnienia = d.usprawnienia.filter((z) => z.turniejId !== id);
    d.zadania = d.zadania.filter((z) => z.turniejId !== id);
    d.posty = d.posty.filter((z) => z.turniejId !== id);
    d.produkcja = d.produkcja.filter((z) => z.turniejId !== id);
    d.dyplomy = d.dyplomy.filter((z) => z.turniejId !== id);
    d.mecze = d.mecze.filter((z) => z.turniejId !== id);
    d.kroki = d.kroki.filter((z) => z.turniejId !== id);
    d.zalozenia = d.zalozenia.filter((z) => z.turniejId !== id);
    d.budzet = d.budzet.filter((z) => z.turniejId !== id);
    d.przychody = d.przychody.filter((z) => z.turniejId !== id);
    d.sztabNoclegi = (d.sztabNoclegi || []).filter((z) => z.turniejId !== id);
    d.zlecenia.forEach((z) => { if (z.turniejId === id) z.turniejId = ''; });
    if (d.aktywnyTurniejId === id) d.aktywnyTurniejId = '';
  }

  /* Czyści zakładkę Kalendarz: wszystkie turnieje razem z tym, co do nich należy (zespoły,
     wpłaty, noclegi, posty, produkcja, dyplomy, mecze, kroki mailowe, założenia, budżet edycji,
     przychody), wszystkie zadania, kroki i odhaczenia checklisty. Magazyn, zamówienia, umowy
     i ustawienia zostają. Wywoływane z Kalendarza po potwierdzeniu
     i po pobraniu kopii. */
  function wyczyscKalendarz() {
    const ile = { turnieje: 0, zadania: 0, kroki: 0 };
    zmien((d) => {
      ile.turnieje = d.turnieje.length;
      ile.zadania = d.zadania.length;
      ile.kroki = d.kroki.length;
      d.turnieje.map((t) => t.id).forEach((id) => usunTurniejZ(d, id));
      d.zadania = [];
      d.kroki = [];
      d.checklista = {};
      d.checklistaUkryte = {};
      d.aktywnyTurniejId = '';
    });
    return ile;
  }

  function usun(kolekcja, id) {
    zmien((d) => {
      if (kolekcja === 'turnieje') { usunTurniejZ(d, id); return; }
      d[kolekcja] = d[kolekcja].filter((x) => x.id !== id);
      if (kolekcja === 'magazyn') {
        d.ruchy = d.ruchy.filter((r) => r.pozycjaId !== id);
      }
    });
  }

  /* Zapis bez przerysowania widoku. Używany przy edycji w wierszu: przerysowanie
     w trakcie pisania zabiera kursor z komórki. Widok i tak pokazuje już nową wartość,
     bo wpisałeś ją ręcznie. Liczniki dociągną się przy najbliższym przerysowaniu. */
  function aktualizujCicho(kolekcja, id, dane) {
    const rek = stan()[kolekcja].find((x) => x.id === id);
    if (!rek) return;
    Object.assign(rek, dane);
    zapisz();
  }

  /* dodanie i usunięcie bez przerysowania całego widoku: ekran odświeża sam swoją listę */
  function dodajCicho(kolekcja, rekord) { stan()[kolekcja].push(rekord); zapisz(); }
  function usunCicho(kolekcja, id) { const d = stan(); d[kolekcja] = d[kolekcja].filter((x) => x.id !== id); zapisz(); }

  function znajdz(kolekcja, id) {
    return stan()[kolekcja].find((x) => x.id === id) || null;
  }

  /* ---------- turnieje ---------- */

  function turniejeChrono() {
    return stan().turnieje.slice().sort((a, b) => String(a.dataOd).localeCompare(String(b.dataOd)));
  }

  function najblizszyTurniej() {
    return turniejeChrono().find((t) => PC.util.doDni(t.dataDo || t.dataOd) >= 0) || null;
  }

  /* Aktywny event: jeden wybór na cały panel, wspólny dla wszystkich zakładek realizacji.
     Zwraca rekord albo null, więc wchodzi w miejsce najblizszyTurniej() bez innych zmian.
     Gdy nic nie wybrano albo wybrany event zniknął, wraca najbliższy termin, a po sezonie
     ostatni z listy - żeby zakładki realizacji nigdy nie stały puste przy pełnej bazie. */
  function aktywnyTurniej() {
    const d = stan();
    const wybrany = d.turnieje.find((t) => t.id === d.aktywnyTurniejId);
    if (wybrany) return wybrany;
    const chrono = turniejeChrono();
    return najblizszyTurniej() || chrono[chrono.length - 1] || null;
  }

  function ustawAktywny(id) {
    const nowy = id || '';
    if (stan().aktywnyTurniejId === nowy) return;   /* bez tego wejście z parametrem w adresie zapętla render */
    zmien((d) => { d.aktywnyTurniejId = nowy; });
  }

  function zespolyTurnieju(turniejId) {
    return stan().zespoly.filter((z) => z.turniejId === turniejId);
  }

  /* ile pieniędzy wpłacono i ile brakuje na danym turnieju */
  function bilansTurnieju(turniejId) {
    const u = stan().ustawienia;
    const zesp = zespolyTurnieju(turniejId).filter((z) => z.status !== 'Rezygnacja');
    let wplacono = 0;
    zesp.forEach((z) => { wplacono += Number(z.wplacono || 0); });
    const naleznosc = zesp.length * Number(u.wpisowe || 0);
    return { zespolow: zesp.length, wplacono: wplacono, naleznosc: naleznosc, brakuje: Math.max(0, naleznosc - wplacono) };
  }

  /* ---------- magazyn ---------- */

  const STANY_POZYCJI = { BRAK: 'brak', NISKI: 'niski', OK: 'ok' };

  function statusPozycji(p) {
    const stanAkt = Number(p.stan || 0);
    const min = potrzeba(p);
    if (stanAkt <= 0) return STANY_POZYCJI.BRAK;
    if (min > 0 && stanAkt < min) return STANY_POZYCJI.NISKI;
    return STANY_POZYCJI.OK;
  }

  /* liczba bez „ile i dla kogo” nie ma z czego wynikać, więc się nie liczy */
  function potrzeba(p) { return String(p.notatki || '').trim() ? Number(p.stanMin || 0) : 0; }

  function pozycjeDoZamowienia() {
    return stan().magazyn
      .filter((p) => {
        const s = statusPozycji(p);
        return s === STANY_POZYCJI.BRAK ? potrzeba(p) > 0 : s === STANY_POZYCJI.NISKI;
      })
      .map((p) => Object.assign({}, p, { brakuje: Math.max(0, potrzeba(p) - Number(p.stan || 0)) }));
  }

  /* ruch magazynowy: dodatni = przyjęcie, ujemny = wydanie.
     `osoba` zostaje w historii, żeby było wiadomo, kto dołożył albo zabrał. */
  function ruchMagazynowy(pozycjaId, ilosc, opis, turniejId, osoba) {
    zmien((d) => {
      const p = d.magazyn.find((x) => x.id === pozycjaId);
      if (!p) return;
      p.stan = Number(p.stan || 0) + Number(ilosc);
      if (p.stan < 0) p.stan = 0;
      d.ruchy.unshift({
        id: PC.util.uid('ruch'),
        pozycjaId: pozycjaId,
        ilosc: Number(ilosc),
        opis: opis || '',
        osoba: osoba || '',
        turniejId: turniejId || '',
        data: PC.util.iso(new Date())
      });
      if (d.ruchy.length > 500) d.ruchy.length = 500;
    });
  }

  /* ---------- zadania ---------- */

  /* Kolejność zadań: termin, a w tym samym dniu miejsce na liście organizatora; bez terminu na końcu. */
  function poKolei(lista) {
    const miejsce = {}, nr = (z) => miejsce[z.poz] === undefined ? 999 : miejsce[z.poz];
    PC.seed.pozycjeChecklisty().forEach((p, i) => { miejsce[p.id] = i; });
    return lista.slice().sort((a, b) => String(a.termin || '9999').localeCompare(String(b.termin || '9999')) || nr(a) - nr(b));
  }

  function zadaniaOtwarte() {
    return stan().zadania.filter((z) => !z.zrobione && !poTurnieju(z));
  }

  /* Kolumny tablicy. Stare zadania nie mają pola status, więc wyliczamy je z `zrobione`. */
  const KOLUMNY = ['Do zrobienia', 'W trakcie', 'Zrobione'];

  function statusZadania(z) {
    if (z.zrobione) return 'Zrobione';
    return KOLUMNY.indexOf(z.status) > -1 && z.status !== 'Zrobione' ? z.status : 'Do zrobienia';
  }

  function ustawStatusZadania(id, status) {
    aktualizuj('zadania', id, { status: status, zrobione: status === 'Zrobione' });
  }

  function zadaniaSpoznione() {
    return zadaniaOtwarte().filter((z) => z.termin && PC.util.doDni(z.termin) < 0);
  }

  /* ---------- kalendarz ----------
     Wszystko, co ma datę, sprowadzone do jednego formatu:
     { typ, tytul, podtytul, data, kolor, zrobione, id, gdzie } */

  function pozycjeDnia(dataIso) {
    const u = PC.util;
    const d = stan();
    const out = [];

    d.turnieje.forEach((t) => {
      const od = t.dataOd, doo = t.dataDo || t.dataOd;
      if (dataIso >= od && dataIso <= doo) {
        out.push({
          typ: 'turniej', id: t.id, tytul: t.nazwa,
          podtytul: (t.rocznik ? 'rocznik ' + t.rocznik + ' · ' : '') + (t.format || '') + ' · ' + (t.miejsce || ''),
          kolor: 'turniej', data: dataIso
        });
      }
    });

    d.zadania.forEach((z) => {
      if (z.termin !== dataIso) return;
      if (z.kategoria === 'Turniej') return; /* turniej jest już wyżej jako osobny typ */
      const t = z.turniejId ? znajdz('turnieje', z.turniejId) : null;
      out.push({
        typ: 'zadanie', id: z.id, tytul: z.tytul,
        podtytul: [z.kategoria, t ? 'rocznik ' + t.rocznik : ''].filter(Boolean).join(' · '),
        kolor: z.zrobione ? 'zrobione' : poTerminie(z) ? 'zalegle' : (z.priorytet === 'Wysoki' ? 'pilne' : 'zadanie'),
        zrobione: z.zrobione, data: dataIso
      });
    });

    d.kroki.forEach((k) => {
      const t = znajdz('turnieje', k.turniejId);
      if (!t) return;
      if (PC.maile.dataKroku(t, k) !== dataIso) return;
      const sz = PC.maile.mail(k);
      if (!sz) return;
      out.push({
        typ: 'mail', id: k.id, tytul: 'Mail: ' + sz.nazwa,
        podtytul: 'rocznik ' + (t.rocznik || '') + (k.wyslano ? ' · wysłane' : ''),
        kolor: k.wyslano ? 'zrobione' : 'mail',
        zrobione: !!k.wyslano, data: dataIso
      });
    });

    d.zamowienia.forEach((z) => {
      if (z.terminNa !== dataIso) return;
      if (z.status === 'Dostarczone' || z.status === 'Anulowane') return;
      out.push({
        typ: 'zamowienie', id: z.id, tytul: 'Potrzebne: ' + z.nazwa,
        podtytul: (z.dostawca || 'brak dostawcy') + ' · ' + z.status,
        kolor: 'zamowienie', data: dataIso
      });
    });

    d.posty.forEach((p) => {
      if (p.dataPub !== dataIso) return;
      if (p.status !== 'Opublikowany' && p.turniejId) return;   /* szkice z planu publikacji nie są kalendarzem */
      /* Kanał rozdziela posty w legendzie i filtrze: Facebook i LinkedIn osobno, reszta jako post. */
      const kanal = String(p.kanal || '').toLowerCase();
      const typ = kanal.indexOf('linkedin') !== -1 ? 'linkedin' : (kanal.indexOf('facebook') !== -1 ? 'facebook' : 'post');
      out.push({
        typ: typ, id: p.id, tytul: (typ === 'linkedin' ? 'LinkedIn: ' : (typ === 'facebook' ? 'Facebook: ' : 'Post: ')) + (p.tytul || '(bez tytułu)'),
        podtytul: [p.godzina, p.status].filter(Boolean).join(' · '),
        kolor: typ === 'post' ? 'social' : typ, data: dataIso
      });
    });

    /* Komunikacja turnieju: przed i po turnieju każdy post osobno, w dni gry jedna pozycja na dzień. */
    d.turnieje.forEach((t) => {
      if (!t.planKomunikacji) return;
      const dnia = PC.komunikacja.lista(t).filter((p) => p.data === dataIso);
      if (!dnia.length) return;
      const doKalendarza = (id, tytul, podtytul, zrobione) => out.push({
        typ: 'komunikacja', id: id, tytul: tytul, podtytul: podtytul, kolor: zrobione ? 'zrobione' : 'social', zrobione: zrobione, data: dataIso
      });
      if (dnia[0].faza === 'turniej') {
        const ok = dnia.filter((p) => p.zrobione).length;
        doKalendarza(t.id, 'Komunikacja: ' + ok + '/' + dnia.length, t.nazwa || '', ok === dnia.length);
      } else dnia.forEach((p) => doKalendarza(t.id, p.kanal + ': ' + p.tytul, [p.godz, t.nazwa].filter(Boolean).join(' · '), !!p.zrobione));
    });

    const waga = { turniej: 0, zalegle: 0.5, pilne: 1, zadanie: 2, mail: 3, facebook: 4, linkedin: 4, social: 4, zamowienie: 5, zrobione: 9 };
    return out.sort((a, b) => (waga[a.kolor] === undefined ? 5 : waga[a.kolor]) - (waga[b.kolor] === undefined ? 5 : waga[b.kolor]));
  }

  /* Mapa data -> pozycje, dla całego zakresu. Liczona raz na render kalendarza. */
  function pozycjeZakresu(odIso, doIso) {
    const u = PC.util;
    const mapa = {};
    let kursor = odIso;
    let bezpiecznik = 0;
    while (kursor <= doIso && bezpiecznik++ < 400) {
      const poz = pozycjeDnia(kursor);
      if (poz.length) mapa[kursor] = poz;
      kursor = u.przesun(kursor, 1);
    }
    return mapa;
  }

  function przelaczPozycje(poz) {
    if (poz.typ === 'zadanie') {
      aktualizuj('zadania', poz.id, { zrobione: !poz.zrobione });
    } else if (poz.typ === 'mail') {
      aktualizuj('kroki', poz.id, {
        wyslano: !poz.zrobione,
        dataWyslania: poz.zrobione ? '' : PC.util.iso(new Date())
      });
    }
  }

  /* ---------- kluby (grupowanie po znormalizowanej nazwie) ---------- */

  function kluby() {
    const mapa = new Map();
    stan().zespoly.forEach((z) => {
      const k = PC.util.klucz(z.klub);
      if (!k) return;
      if (!mapa.has(k)) mapa.set(k, { klucz: k, nazwa: z.klub, warianty: new Set(), udzialy: [], kontakt: {} });
      const rec = mapa.get(k);
      rec.warianty.add(z.klub);
      rec.udzialy.push(z);
      if (z.email && !rec.kontakt.email) rec.kontakt.email = z.email;
      if (z.trener && !rec.kontakt.trener) rec.kontakt.trener = z.trener;
      if (z.telefon && !rec.kontakt.telefon) rec.kontakt.telefon = z.telefon;
    });
    return Array.from(mapa.values())
      .map((r) => Object.assign(r, { warianty: Array.from(r.warianty) }))
      .sort((a, b) => b.udzialy.length - a.udzialy.length || a.nazwa.localeCompare(b.nazwa, 'pl'));
  }

  /* ---------- alerty na pulpit ---------- */

  function alerty() {
    const out = [];
    const d = stan();

    const spoznione = zadaniaSpoznione();
    if (spoznione.length > 3) {
      out.push({
        waga: 'pilne',
        tekst: spoznione.length + ' ' + PC.util.odmiana(spoznione.length,
          'zadanie po terminie', 'zadania po terminie', 'zadań po terminie') +
          ', najstarsze z ' + PC.util.fmtData(spoznione.map((z) => z.termin).sort()[0]),
        gdzie: '#/zadania'
      });
    } else {
      spoznione.forEach((z) => {
        out.push({ waga: 'pilne', tekst: 'Zadanie po terminie: ' + z.tytul, gdzie: '#/zadania', kiedy: z.termin });
      });
    }

    d.turnieje.forEach((t) => {
      const dni = PC.util.doDni(t.dataOd);
      if (dni === null || dni < 0) return;
      const b = bilansTurnieju(t.id);
      if (dni <= 21 && b.brakuje > 0) {
        out.push({
          waga: dni <= 7 ? 'pilne' : 'uwaga',
          tekst: t.nazwa + ': brakuje ' + PC.util.zl(b.brakuje) + ' wpisowego (' + PC.util.wzglednie(t.dataOd) + ')',
          gdzie: '#/zespoly?turniej=' + t.id
        });
      }
      const bezNoclegu = zespolyTurnieju(t.id).filter((z) => z.status === 'Potwierdzony' && z.nocleg === 'Do ustalenia');
      if (PC.dni.nocuje(t) && dni <= 21 && bezNoclegu.length) {
        out.push({
          waga: 'uwaga',
          tekst: t.nazwa + ': ' + bezNoclegu.length + ' ' + PC.util.odmiana(bezNoclegu.length, 'zespół bez przydzielonego noclegu', 'zespoły bez przydzielonego noclegu', 'zespołów bez przydzielonego noclegu'),
          gdzie: '#/zespoly?turniej=' + t.id
        });
      }
    });

    const braki = pozycjeDoZamowienia();
    if (braki.length) {
      out.push({
        waga: braki.some((p) => Number(p.stan || 0) <= 0) ? 'pilne' : 'uwaga',
        tekst: braki.length + ' ' + PC.util.odmiana(braki.length, 'pozycja magazynowa poniżej minimum', 'pozycje magazynowe poniżej minimum', 'pozycji magazynowych poniżej minimum'),
        gdzie: '#/magazyn'
      });
    }

    const otwarteZam = d.zamowienia.filter((z) => z.status !== 'Dostarczone' && z.status !== 'Anulowane');
    otwarteZam.forEach((z) => {
      if (z.terminNa && PC.util.doDni(z.terminNa) <= 7) {
        out.push({
          waga: PC.util.doDni(z.terminNa) < 0 ? 'pilne' : 'uwaga',
          tekst: 'Zamówienie „' + z.nazwa + '” potrzebne ' + PC.util.wzglednie(z.terminNa),
          gdzie: '#/zamowienia'
        });
      }
    });

    const zalegleMaile = d.kroki.filter((k) => {
      if (k.wyslano) return false;
      const t = znajdz('turnieje', k.turniejId);
      if (!t) return false;
      const data = PC.maile.mail(k) && PC.maile.dataKroku(t, k);
      return data && PC.util.doDni(data) < 0 &&
        PC.util.doDni(t.dataOd) >= 0;
    });
    if (zalegleMaile.length) {
      out.push({
        waga: 'uwaga',
        tekst: zalegleMaile.length + ' ' + PC.util.odmiana(zalegleMaile.length,
          'mail ze ścieżki po terminie', 'maile ze ścieżki po terminie', 'maili ze ścieżki po terminie'),
        gdzie: '#/mailing'
      });
    }

    const kolejnosc = { pilne: 0, uwaga: 1, info: 2 };
    return out.sort((a, b) => kolejnosc[a.waga] - kolejnosc[b.waga]);
  }

  /* ---------- kopia zapasowa ---------- */

  function eksportJSON() {
    const nazwa = 'panel-turniejowy-' + PC.util.iso(new Date()) + '.json';
    PC.util.pobierz(nazwa, JSON.stringify(stan(), null, 2), 'application/json');
    return nazwa;
  }

  function importJSON(tekst) {
    const nowa = JSON.parse(tekst);
    if (!nowa || !Array.isArray(nowa.turnieje)) throw new Error('To nie wygląda na plik kopii zapasowej panelu.');
    /* przy kilku organizacjach kopia wchodzi do tej, która jest otwarta */
    if (odlozone().length) { nowa.idBazy = stan().idBazy; nowa.osobno = !!stan().osobno; }
    db = nowa;
    podpiszOrg();
    const wzor = pustaBaza();
    Object.keys(wzor).forEach((k) => { if (db[k] === undefined) db[k] = wzor[k]; });
    /* kopia sprzed podziału na sekcje nie ma katalogu usług - wchodzi od razu, bez restartu */
    zapisz();
    odswiez();
  }

  function wyczysc() {
    const byla = stan();
    db = pustaBaza();
    if (byla.osobno) { db.osobno = true; db.idBazy = byla.idBazy; }
    zapisz();
    odswiez();
  }

  return {
    KLUCZ, STANY_POZYCJI,
    wczytaj, wgrajObsade, wgrajSciezki, przeniesGrupy, wgrajWykonawcow, wgrajFormularze,
    pilnujTerminow, poTerminie, stan, zmien, zapisz, nasluchuj, odswiez,
    poTurnieju,
    umowyChrono, umowyDoPodpisu,
    dodaj, aktualizuj, aktualizujCicho, usun, znajdz, potrzeba, wyczyscKalendarz,
    turniejeChrono, najblizszyTurniej, aktywnyTurniej, ustawAktywny, zespolyTurnieju, bilansTurnieju,
    statusPozycji, pozycjeDoZamowienia, ruchMagazynowy,
    dodajCicho, usunCicho, poKolei, zadaniaOtwarte, zadaniaSpoznione, kluby, alerty,
    KOLUMNY, statusZadania, ustawStatusZadania,
    pozycjeDnia, pozycjeZakresu, przelaczPozycje,
    eksportJSON, importJSON, wyczysc, czyNowa: () => nowa,
    organizacje, przelaczOrg, nowaOrg, odlozOrg
  };
})();

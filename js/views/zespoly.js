/* Widok: Zapisy - formularze dla trenerów (js/formularze.js) i lista zgłoszeń w układzie roboczym, rocznik po roczniku.

   Wszystko edytujesz wprost w tabeli, bez otwierania okien. Wiersze nie przeskakują
   przy pisaniu, bo kolejność jest taka, w jakiej dopisywałeś zespoły.

   Status wpłaty i noclegu jest tu tekstem i liczbą, nie kolorem komórki. Kolor w arkuszu
   ginie po sortowaniu albo wklejeniu i nie da się go odczytać maszynowo. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.zespoly = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let zakladka = 'zespoly';
  let filtrTurnieju = '', zMenu = null;
  let szukaj = '';
  /* sortowanie klikiem w nagłówek; 'lp' to kolejność dopisywania, czyli stan wyjściowy */
  let sortowanie = { pole: 'lp', kierunek: 1 };

  const KOLUMNY = [
    { pole: 'lp', etykieta: 'Lp.', klasa: 'num' },
    { pole: 'klub', etykieta: 'Nazwa klubu' },
    { pole: 'email', etykieta: 'Mail trenera' },
    { pole: 'wplacono', etykieta: 'Zaliczka', klasa: 'num', typ: 'liczba' },
    { pole: 'liczbaZawodnikow', etykieta: 'Zaw.', klasa: 'num', typ: 'liczba' },
    { pole: 'liczbaSztabu', etykieta: 'Sztab', klasa: 'num', typ: 'liczba' },
    { pole: 'kierowca', etykieta: 'Kierowca', typ: 'flaga' },
    { pole: 'deklaracjaPoczatkowa', etykieta: 'Dekl. pocz.', typ: 'flaga' },
    { pole: 'deklaracjaKoncowa', etykieta: 'Dekl. końc.', typ: 'flaga' },
    { pole: 'notatki', etykieta: 'Uwagi' }
  ];

  function naglowki() {
    const u = PC.util;
    return KOLUMNY.map((k) => {
      const aktywna = sortowanie.pole === k.pole;
      return '<th class="' + (k.klasa || '') + ' sortowalna' + (aktywna ? ' is-sort' : '') +
        '" data-sort="' + k.pole + '" title="Kliknij, żeby posortować">' +
        u.esc(k.etykieta) +
        (aktywna ? '<span class="strzalka">' + (sortowanie.kierunek > 0 ? '▲' : '▼') + '</span>' : '') +
        '</th>';
    }).join('') + '<th></th>';
  }

  function posortuj(lista) {
    if (sortowanie.pole === 'lp') return lista;
    const kol = KOLUMNY.find((k) => k.pole === sortowanie.pole) || {};
    const kier = sortowanie.kierunek;
    return lista.slice().sort((a, b) => {
      const x = a[sortowanie.pole], y = b[sortowanie.pole];
      if (kol.typ === 'liczba') return (Number(x || 0) - Number(y || 0)) * kier;
      if (kol.typ === 'flaga') return ((x ? 1 : 0) - (y ? 1 : 0)) * kier;
      const sx = String(x || ''), sy = String(y || '');
      if (!sx && sy) return 1;   /* puste zawsze na koniec */
      if (sx && !sy) return -1;
      return sx.localeCompare(sy, 'pl') * kier;
    });
  }

  const UDZIAL = ['Do ustalenia', 'Od piątku', 'Od soboty', 'Bez noclegu'];

  /* ---------- znaczniki używane przez inne widoki ---------- */

  function statusZnacznik(status) {
    const mapa = { 'Zapytanie': 'neutralny', 'Zgłoszony': 'niebieski', 'Potwierdzony': 'zielony', 'Rezygnacja': 'czerwony' };
    return PC.util.znacznik(status || '—', mapa[status] || 'neutralny');
  }

  function wplataZnacznik(z) {
    const u = PC.util, ust = PC.store.stan().ustawienia;
    const w = Number(z.wplacono || 0);
    const pelna = Number(ust.wpisowe || 0);
    if (w <= 0) return u.znacznik('brak wpłaty', 'czerwony');
    if (pelna > 0 && w >= pelna) return u.znacznik(u.zl(w), 'zielony');
    return u.znacznik(u.zl(w), 'bursztyn');
  }

  /* ---------- formularz pełny ---------- */

  function pola() {
    const turnieje = PC.store.turniejeChrono().map((t) => ({
      wartosc: t.id,
      tekst: PC.util.fmtZakres(t.dataOd, t.dataDo) + ' - ' + t.nazwa
    }));
    return [
      { nazwa: 'klub', etykieta: 'Nazwa klubu', wymagane: true, szer: 'pelna' },
      { nazwa: 'miejscowosc', etykieta: 'Miejscowość klubu', szer: 'pelna' },
      { nazwa: 'turniejId', etykieta: 'Turniej', typ: 'select', opcje: turnieje, wymagane: true, szer: 'pelna' },
      {
        nazwa: 'email', etykieta: 'Mail trenera', typ: 'email'
      },
      { nazwa: 'trener', etykieta: 'Trener' },
      { nazwa: 'telefon', etykieta: 'Telefon' },
      { nazwa: 'status', etykieta: 'Status zgłoszenia', typ: 'select', opcje: PC.seed.STATUSY_ZESPOLU, wymagane: true },
      {
        nazwa: 'grupa', etykieta: 'Kategoria w turnieju',
        placeholder: 'np. Dziewczęta 2014'
      },
      { nazwa: 'wplacono', etykieta: 'Kwota zaliczki (zł)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'dataWplaty', etykieta: 'Data wpłaty', typ: 'date' },
      { nazwa: 'liczbaZawodnikow', etykieta: 'Ilość zawodników', typ: 'number', min: 0 },
      { nazwa: 'liczbaSztabu', etykieta: 'Ilość sztabu', typ: 'number', min: 0 },
      { nazwa: 'przyjazd', etykieta: 'Udział', typ: 'select', opcje: UDZIAL },
      { nazwa: 'daneFaktury', etykieta: 'Dane do faktury', szer: 'pelna' },
      { nazwa: 'kierowca', etykieta: 'Kierowca', typ: 'checkbox', szer: 'pelna' },
      {
        nazwa: 'deklaracjaPoczatkowa', etykieta: 'Deklaracja początkowa', typ: 'checkbox', szer: 'pelna'
      },
      {
        nazwa: 'deklaracjaKoncowa', etykieta: 'Deklaracja końcowa', typ: 'checkbox', szer: 'pelna'
      },
      { nazwa: 'notatki', etykieta: 'Uwagi', typ: 'textarea', szer: 'pelna' }
    ];
  }

  const NOWY = { status: 'Zgłoszony', trener: '', telefon: '', dataWplaty: '', nocleg: 'Do ustalenia', przyjazd: 'Do ustalenia',
    wplacono: 0, liczbaZawodnikow: null, liczbaSztabu: null, kierowca: false, deklaracjaPoczatkowa: false, deklaracjaKoncowa: false,
    grupa: '', notatki: '' };

  /* Dodajesz klub i mail trenera. Resztę podaje trener w formularzu rejestracyjnym. */
  function nowy(turniejId) {
    const u = U();
    const t = S().znajdz('turnieje', turniejId || filtrTurnieju || (S().aktywnyTurniej() || {}).id || '');
    if (!t) { u.toast('Najpierw dodaj turniej.', 'blad'); return; }
    u.modal({
      tytul: 'Nowy zespół',
      tresc: '<form id="nz" class="siatka-pol">' +
        '<div class="pole pole--pelna"><label for="nz-klub">Nazwa klubu</label><input id="nz-klub" name="klub" required></div>' +
        '<div class="pole pole--pelna"><label for="nz-email">Mail trenera</label><input id="nz-email" name="email" type="email"></div></form>',
      stopka: '<span class="rozpychacz"></span><button class="btn" id="nz-dodaj">Dodaj</button>' +
        '<button class="btn btn--glowny" id="nz-wyslij">Dodaj i wyślij formularz</button>',
      poOtwarciu(root) {
        const f = root.querySelector('#nz'), klub = f.elements.klub, email = f.elements.email;
        const dodaj = (wyslij) => {
          klub.value = klub.value.trim(); email.required = wyslij;
          if (!f.reportValidity()) return;
          const rek = S().dodaj('zespoly', Object.assign({}, NOWY, { turniejId: t.id, klub: klub.value, email: email.value.trim() }));
          u.zamknijModal();
          if (wyslij) wyslijFormularz(rek.id); else u.toast('Zespół dodany.');
        };
        root.querySelector('#nz-dodaj').onclick = () => dodaj(false);
        root.querySelector('#nz-wyslij').onclick = () => dodaj(true);
        f.onsubmit = (e) => { e.preventDefault(); dodaj(!!email.value.trim()); };
      }
    });
  }

  /* Mail z formularzem rejestracyjnym otwiera się gotowy w poczcie, wysyłasz go sam.
     Link wpisany raz zostaje przy turnieju. */
  function wyslijFormularz(id) {
    const u = U(), s = S();
    const z = s.znajdz('zespoly', id), t = z && s.znajdz('turnieje', z.turniejId);
    if (!t) return;
    const szablon = PC.maile.SZABLONY.find((x) => x.id === 'formularz');
    const wypelnij = (x) => PC.widoki.mailing.wypelnij(PC.maile.poDniach(x, t), t.id);
    u.modal({
      tytul: 'Formularz dla: ' + z.klub,
      szeroki: true,
      tresc: '<form id="wf" class="siatka-pol">' +
        '<div class="pole"><label for="wf-do">Do</label><input id="wf-do" type="email" required value="' + u.esc(z.email || '') + '"></div>' +
        '<div class="pole"><label for="wf-link">Link do formularza</label><input id="wf-link" type="url" required placeholder="https://forms.gle/…" value="' +
        u.esc(t.linkRejestracji || s.stan().ustawienia.linkZapisow || '') + '"></div>' +
        '<div class="pole pole--pelna"><label for="wf-temat">Temat</label><input id="wf-temat" value="' + u.esc(wypelnij(szablon.temat)) + '"></div>' +
        '<div class="pole pole--pelna"><label for="wf-tresc">Treść</label><textarea id="wf-tresc" rows="14">' + u.esc(wypelnij(szablon.tresc)) + '</textarea></div>' +
        '<p class="profil__blad pole--pelna" id="wf-braki"></p></form>',
      stopka: '<button class="btn btn--cichy" id="wf-kopiuj">Kopiuj treść</button><span class="rozpychacz"></span>' +
        '<button class="btn" id="wf-poczta">Inna poczta</button><button class="btn btn--glowny" id="wf-gmail">Otwórz w Gmailu</button>',
      poOtwarciu(root) {
        const el = (n) => root.querySelector('#wf-' + n);
        const f = root.querySelector('#wf');
        let recznie = false;
        const braki = () => {
          const l = (el('temat').value + '\n' + el('tresc').value).match(/\[uzupełnij[^\]]*\]/g) || [];
          el('braki').textContent = l.length ? 'Do uzupełnienia: ' + l.map((x) => x.slice(1, -1).replace(/^uzupełnij[^:]*: /, ''))
            .filter((x, i, a) => a.indexOf(x) === i).join(', ') + '.' : '';
        };
        const zapisz = () => {
          const mail = el('do').value.trim(), link = el('link').value.trim();
          if (mail !== (s.znajdz('zespoly', id).email || '')) s.aktualizujCicho('zespoly', id, { email: mail });
          if (link && link !== t.linkRejestracji) { s.aktualizujCicho('turnieje', t.id, { linkRejestracji: link }); t.linkRejestracji = link; }
        };
        el('tresc').oninput = () => { recznie = true; braki(); };
        el('temat').oninput = braki;
        let poprzedni = el('link').value.trim();
        el('link').onchange = () => {
          const link = el('link').value.trim();
          if (!f.elements['wf-link'].checkValidity()) return;
          zapisz();
          if (!recznie) el('tresc').value = wypelnij(szablon.tresc);
          else el('tresc').value = el('tresc').value.split(poprzedni || '[uzupełnij: link do formularza]').join(link);
          poprzedni = link; braki();
        };
        const otworz = (adres) => {
          el('link').onchange();
          if (!f.reportValidity()) return;
          zapisz();
          const e = encodeURIComponent, m = e(el('do').value.trim()), temat = e(el('temat').value), tresc = e(el('tresc').value.replace(/\r?\n/g, '\r\n'));
          if (adres === 'gmail') window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + m + '&su=' + temat + '&body=' + tresc, '_blank', 'noopener');
          else location.href = 'mailto:' + m + '?subject=' + temat + '&body=' + tresc;
          s.aktualizuj('zespoly', id, { formularzWyslany: u.iso(new Date()) });
          u.zamknijModal();
        };
        el('gmail').onclick = () => otworz('gmail');
        el('poczta').onclick = () => otworz('mailto');
        el('kopiuj').onclick = () => { el('link').onchange(); u.kopiuj(el('tresc').value); };
        f.onsubmit = (e) => e.preventDefault();
        braki();
      }
    });
  }

  function edytuj(id) {
    const z = S().znajdz('zespoly', id);
    if (!z) return;
    U().formularz({
      tytul: z.klub,
      szeroki: true,
      pola: pola(),
      wartosci: z,
      onZapisz(dane) { S().aktualizuj('zespoly', id, dane); U().toast('Zapisano.'); },
      usun() { S().usun('zespoly', id); U().toast('Zespół usunięty.'); },
      usunOpis: 'Zespół „' + z.klub + '” zniknie z listy razem z wpisaną wpłatą.'
    });
  }

  /* ---------- wklejanie z arkusza ----------
     Czyta układ z Twojego arkusza: sześć edycji obok siebie, w każdej numer, klub i kontakt.
     Adresy trenerów lecą prosto do pamięci przeglądarki, nie zapisuję ich w żadnym pliku. */

  function parsujArkusz(tekst) {
    const wiersze = String(tekst).replace(/\r/g, '').split('\n').map((w) => w.split('\t'));
    const wzorzecDaty = /(\d{1,2})\s*[-–]\s*(\d{1,2})\.(\d{2})\.(\d{4})/;

    /* wiersz z datami wyznacza, gdzie zaczyna się która edycja */
    let wierszDat = -1;
    const bloki = [];
    for (let i = 0; i < wiersze.length && wierszDat === -1; i++) {
      wiersze[i].forEach((kom, j) => {
        const m = wzorzecDaty.exec(String(kom).trim());
        if (m) {
          if (wierszDat === -1) wierszDat = i;
          bloki.push({ od: j, dataOd: m[4] + '-' + m[3] + '-' + String(m[1]).padStart(2, '0') });
        }
      });
    }
    if (!bloki.length) throw new Error('Nie znalazłem wiersza z datami edycji.');
    bloki.forEach((b, i) => { b.do = i + 1 < bloki.length ? bloki[i + 1].od : 9999; b.zespoly = []; });

    const kontakt = (v) => {
      const t = String(v || '').trim();
      if (!t) return {};
      if (t.indexOf('@') > -1) return { email: t };
      if (/^[\d\s+()-]{9,}$/.test(t)) return { telefon: t };
      return { trener: t };
    };

    for (let i = wierszDat + 1; i < wiersze.length; i++) {
      const w = wiersze[i];
      bloki.forEach((b) => {
        const kom = w.slice(b.od, b.do).map((x) => String(x || '').trim()).filter(Boolean);
        if (!kom.length) return;
        if (wzorzecDaty.test(kom[0])) return;
        if (/^\d+$/.test(kom[0])) {
          const klub = kom[1];
          if (!klub) return;
          b.zespoly.push(Object.assign({ lp: Number(kom[0]), klub: klub, grupa: b.grupa || '' }, kontakt(kom[2])));
        } else if (kom.length === 1) {
          /* podnagłówek w środku kolumny, na przykład „Dziewczęta 2016" */
          b.grupa = kom[0];
        }
      });
    }
    return bloki.filter((b) => b.zespoly.length);
  }

  function wklejZArkusza() {
    const u = U(), s = S();
    u.modal({
      tytul: 'Wklej listy z arkusza',
      szeroki: true,
      tresc:
        '<p class="opis">Zaznacz w arkuszu blok z datami, rocznikami i zespołami, skopiuj i wklej poniżej. ' +
        'Panel rozpozna, która kolumna należy do której edycji, po dacie w nagłówku.</p>' +
        '<div class="notka">Adresy trenerów trafiają wyłącznie do pamięci tej przeglądarki, tak jak reszta ' +
        'danych panelu. Nie zapisuję ich w żadnym pliku w bazie wiedzy.</div>' +
        '<div class="pole pole--pelna"><label>Wklejony fragment arkusza</label>' +
        '<textarea id="wklejka" rows="10" placeholder="wklej tutaj (Cmd+V)"></textarea></div>' +
        '<div id="podsumowanie-wklejki"></div>',
      stopka:
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="wczytaj-wklejke" disabled>Wczytaj</button>',
      poOtwarciu(root) {
        const pole = root.querySelector('#wklejka');
        const podsum = root.querySelector('#podsumowanie-wklejki');
        const przycisk = root.querySelector('#wczytaj-wklejke');
        let bloki = [];

        const przelicz = () => {
          try {
            bloki = parsujArkusz(pole.value);
            const znane = bloki.map((b) => {
              const t = s.stan().turnieje.find((x) => x.dataOd === b.dataOd);
              return { b: b, t: t };
            });
            podsum.innerHTML = '<ul class="lista-prosta">' + znane.map((z) =>
              '<li><i class="kropka kropka--' + (z.t ? 'zamowienie' : 'pilne') + '"></i>' +
              '<div><div class="mocne">' + u.fmtData(z.b.dataOd) +
              (z.t ? ' · ' + u.esc(z.t.nazwa) : ' · <span style="color:var(--czerwony)">brak takiej edycji w panelu</span>') +
              '</div><div class="male przygaszone">' + z.b.zespoly.length + ' ' +
              u.odmiana(z.b.zespoly.length, 'zespół', 'zespoły', 'zespołów') +
              (z.t && s.zespolyTurnieju(z.t.id).length
                ? ', zastąpi obecne ' + s.zespolyTurnieju(z.t.id).length : '') +
              '</div></div></li>').join('') + '</ul>';
            przycisk.disabled = !znane.some((z) => z.t);
          } catch (e) {
            podsum.innerHTML = '<div class="alert alert--pilne"><span>' + u.esc(e.message) + '</span></div>';
            przycisk.disabled = true;
          }
        };

        pole.oninput = przelicz;
        pole.onpaste = () => setTimeout(przelicz, 0);

        przycisk.onclick = () => {
          let dodano = 0, edycji = 0;
          s.zmien((db) => {
            bloki.forEach((b) => {
              const t = db.turnieje.find((x) => x.dataOd === b.dataOd);
              if (!t) return;
              edycji++;
              db.zespoly = db.zespoly.filter((z) => z.turniejId !== t.id);
              b.zespoly.forEach((z) => {
                db.zespoly.push({
                  id: PC.util.uid('zes'),
                  turniejId: t.id,
                  klub: z.klub,
                  email: z.email || '',
                  trener: z.trener || '',
                  telefon: z.telefon || '',
                  status: 'Zgłoszony',
                  przyjazd: 'Do ustalenia',
                  nocleg: 'Do ustalenia',
                  wplacono: 0,
                  liczbaZawodnikow: null,
                  liczbaSztabu: null,
                  kierowca: false,
                  deklaracjaPoczatkowa: true,   /* skoro jest na liście zgłoszeń */
                  deklaracjaKoncowa: false,
                  notatki: z.grupa ? 'Z arkusza: ' + z.grupa : ''
                });
                dodano++;
              });
            });
          });
          u.zamknijModal();
          u.toast('Wczytano ' + dodano + ' zespołów w ' + edycji + ' ' +
            u.odmiana(edycji, 'edycji', 'edycjach', 'edycjach') + '.');
        };
      }
    });
  }

  /* ---------- odpowiedzi z formularzy: rejestracyjnego i ilościowego ----------
     Odpowiedzi z arkusza Google: jeden arkusz na edycję. Kolumny rozpoznajemy po nazwach
     w nagłówku, nie po pozycji, bo formularz dziewcząt ma jedną kolumnę więcej.
     Numery telefonów i dane do faktury zostają w pamięci przeglądarki, tak jak reszta. */

  const FORMA_UCZESTNICTWA = {
    'bez noclegu': 'Bez noclegu',
    'od piatku': 'Od piątku',
    'od soboty': 'Od soboty'
  };

  function parsujFormularz(tekst) {
    const u = PC.util;
    /* Sheets kopiuje tabulatorami, a wklejka z podglądu przychodzi w kreskach - bierzemy oba.
       Komórka z enterem w środku (np. adres do faktury) przychodzi w cudzysłowie. */
    const czysty = String(tekst).replace(/\r/g, '')
      .replace(/(^|[\t\n])"((?:[^"]|"")*)"(?=[\t\n]|$)/g, (_, przed, w) => przed + w.replace(/""/g, '"').replace(/\s*[\n\t]+\s*/g, ', '));
    const wiersze = czysty.split('\n')
      .filter((w) => w.trim() && !/^\s*\|?[\s:|-]+\|?\s*$/.test(w))
      .map((w) => (w.indexOf('\t') > -1 ? w.split('\t') : w.trim().replace(/^\||\|$/g, '').split('|'))
        .map((k) => k.trim()));
    if (wiersze.length < 2) throw new Error('Za mało wierszy - skopiuj nagłówek razem z odpowiedziami.');

    const naglowek = wiersze[0].map((k) => u.klucz(k));
    const kol = (frazy) => {
      for (let i = 0; i < naglowek.length; i++) {
        if (frazy.some((f) => naglowek[i].indexOf(f) > -1)) return i;
      }
      return -1;
    };
    const iKlub = kol(['nazwa zespolu', 'nazwa klubu']);
    if (iKlub === -1) throw new Error('Nie znalazłem kolumny „Nazwa zespołu”.');
    const iMiejsc = kol(['miejscowosc']);
    const iMail = kol(['mail']);
    const iTrener = kol(['imie i nazwisko']);
    const iDaneFak = kol(['dane do faktury']);
    const iFak = naglowek.indexOf('faktura');
    const iZaw = kol(['ilosc zawodnik', 'ilosc zawodnicz']);
    const iSztab = kol(['sztabu']);
    const iKier = naglowek.findIndex((n) => n.indexOf('kierowc') > -1 && n.indexOf('sztabu') === -1);
    const iTel = kol(['telefon']);
    const iForma = kol(['forma uczestnictwa']);
    const iKat = kol(['kategoria wiekowa']);

    const liczba = (v) => {
      const m = /\d+/.exec(String(v || ''));
      return m ? Number(m[0]) : null;
    };

    return wiersze.slice(1).map((w) => {
      const klub = w[iKlub] || '';
      if (!klub) return null;
      const forma = u.klucz(w[iForma] || '');
      let przyjazd = '';
      Object.keys(FORMA_UCZESTNICTWA).forEach((f) => {
        if (forma.indexOf(f) > -1) przyjazd = FORMA_UCZESTNICTWA[f];
      });
      const kat = u.klucz(w[iKat] || '');
      let grupa = '';
      if (iKat > -1 && kat.indexOf('2014') > -1 && kat.indexOf('2016') === -1) grupa = 'Dziewczęta 2014';
      else if (iKat > -1 && kat.indexOf('2016') > -1 && kat.indexOf('2014') === -1) grupa = 'Dziewczęta 2016';

      const surowaLiczba = iZaw > -1 ? String(w[iZaw] || '') : '';
      return {
        klub: klub,
        miejscowosc: iMiejsc > -1 ? String(w[iMiejsc] || '').trim() : '',
        liczbaZawodnikow: liczba(surowaLiczba),
        niepewnaLiczba: !!surowaLiczba && !/^\d+$/.test(surowaLiczba.trim()),
        surowaLiczba: surowaLiczba,
        liczbaSztabu: iSztab > -1 ? liczba(w[iSztab]) : null,
        kierowca: iKier > -1 ? /^tak/i.test(String(w[iKier] || '').trim()) : null,
        email: iMail > -1 && String(w[iMail] || '').indexOf('@') > -1 ? w[iMail].trim() : '',
        trener: iTrener > -1 ? String(w[iTrener] || '').trim() : '',
        daneFaktury: iDaneFak > -1 && (iFak === -1 || /^tak/i.test(w[iFak] || '')) && /[a-z0-9]/i.test(w[iDaneFak] || '') ? w[iDaneFak] : '',
        telefon: iTel > -1 ? String(w[iTel] || '').trim() : '',
        przyjazd: przyjazd,
        grupa: grupa
      };
    }).filter(Boolean);
  }

  /* Dopasowanie po mailu trenera, potem po nazwie klubu: najpierw dokładne, potem zawieranie w jedną i drugą stronę. */
  function dopasuj(wiersz, zespoly) {
    const u = PC.util;
    const k = u.klucz(wiersz.klub);
    const mail = String(wiersz.email || '').toLowerCase();
    const poMailu = mail ? zespoly.filter((z) => String(z.email || '').trim().toLowerCase() === mail) : [];
    if (poMailu.length === 1) return { zespol: poMailu[0], pewne: true };
    const t = zespoly.find((z) => u.klucz(z.klub) === k);
    if (t) return { zespol: t, pewne: true };
    const kandydaci = zespoly.filter((z) => {
      const kz = u.klucz(z.klub);
      return kz && (kz.indexOf(k) > -1 || k.indexOf(kz) > -1);
    });
    if (kandydaci.length === 1) return { zespol: kandydaci[0], pewne: false };
    return { zespol: null, pewne: false };
  }

  /* Odpowiedzi trafiają do zespołów: pary to [{wiersz, zespol albo null}]. Wspólne dla wklejonego arkusza i js/formularze.js. */
  function uzupelnij(db, pary, ilosciowy, turniejId) {
    const wynik = { uzupelnione: 0, dodane: 0 };
    pary.forEach((p) => {
      const w = p.wiersz;
      const pola = { liczbaZawodnikow: w.liczbaZawodnikow, liczbaSztabu: w.liczbaSztabu, kierowca: w.kierowca };
      if (w.przyjazd) pola.przyjazd = w.przyjazd;
      Object.keys(pola).forEach((k) => { if (pola[k] === null) delete pola[k]; });   /* puste odpowiedzi nic nie kasują */
      let z = p.zespol && db.zespoly.find((x) => x.id === p.zespol.id);
      if (p.zespol && !z) return;
      if (z) {
        /* liczby z formularza ilościowego są nowsze, rejestracyjny ich nie cofa */
        if (ilosciowy || !z.deklaracjaKoncowa) Object.assign(z, pola);
        wynik.uzupelnione++;
      } else {
        z = Object.assign({ id: PC.util.uid('zes') }, NOWY, pola, { turniejId: turniejId, klub: w.klub });
        db.zespoly.push(z);
        wynik.dodane++;
      }
      ['miejscowosc', 'telefon', 'grupa', 'email', 'trener', 'daneFaktury'].forEach((k) => {
        if (w[k] && !String(z[k] || '').trim()) z[k] = w[k];
      });
      if ((w.zawodnicy || []).length && !PC.zawodnicy.pelni(z).length) { z.zawodnicy = w.zawodnicy; z.liczbaZawodnikow = w.zawodnicy.length; }
      if (w.notatki && String(z.notatki || '').indexOf(w.notatki) === -1) z.notatki = [z.notatki, w.notatki].filter(Boolean).join(' · ');
      z[ilosciowy ? 'deklaracjaKoncowa' : 'deklaracjaPoczatkowa'] = true;
    });
    return wynik;
  }

  function wklejFormularz() {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    let wybrany = filtrTurnieju || (s.aktywnyTurniej() || turnieje[0] || {}).id || '';

    u.modal({
      tytul: 'Odpowiedzi z formularza',
      szeroki: true,
      tresc:
        '<div class="pole pole--pelna"><label for="fi-rodzaj">Formularz</label><select id="fi-rodzaj">' +
        '<option value="rejestracyjny">Rejestracyjny</option><option value="ilosciowy">Ilościowy</option></select></div>' +
        '<div class="pole pole--pelna"><label for="fi-turniej">Turniej</label><select id="fi-turniej">' +
        turnieje.map((t) => '<option value="' + t.id + '"' + (wybrany === t.id ? ' selected' : '') + '>' +
          u.esc(u.etykietaTurnieju(t)) + '</option>').join('') +
        '</select></div>' +
        '<div class="pole pole--pelna"><label for="fi-wklejka">Odpowiedzi</label>' +
        '<textarea id="fi-wklejka" rows="8" placeholder="Wklej arkusz odpowiedzi razem z nagłówkiem"></textarea></div>' +
        '<div id="fi-podsumowanie"></div>',
      stopka:
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="fi-wczytaj" disabled>Uzupełnij</button>',
      poOtwarciu(root) {
        const pole = root.querySelector('#fi-wklejka');
        const sel = root.querySelector('#fi-turniej');
        const podsum = root.querySelector('#fi-podsumowanie');
        const przycisk = root.querySelector('#fi-wczytaj');
        let pary = [];

        const przelicz = () => {
          if (!pole.value.trim()) { podsum.innerHTML = ''; przycisk.disabled = true; return; }
          try {
            const zespoly = s.zespolyTurnieju(sel.value);
            const dane = parsujFormularz(pole.value);
            pary = dane.map((w) => Object.assign({ wiersz: w }, dopasuj(w, zespoly)));
            const trafione = pary.filter((p) => p.zespol);
            const nowe = pary.filter((p) => !p.zespol);
            const niepewne = trafione.filter((p) => !p.pewne || p.wiersz.niepewnaLiczba);

            podsum.innerHTML =
              '<div class="notka"><strong>' + trafione.length + ' z ' + pary.length +
              '</strong> wierszy pasuje do zespołów tej edycji.' +
              (nowe.length ? ' <strong>' + nowe.length + '</strong> bez pary.' : '') +
              '</div>' +
              (niepewne.length
                ? '<ul class="lista-prosta">' + niepewne.map((p) =>
                  '<li><i class="kropka kropka--pilne"></i><div><div class="mocne">' +
                  u.esc(p.wiersz.klub) + (p.zespol && !p.pewne ? ' → ' + u.esc(p.zespol.klub) : '') + '</div>' +
                  '<div class="male przygaszone">' +
                  (p.wiersz.niepewnaLiczba ? 'liczba zawodników wpisana słownie: „' +
                    u.esc(p.wiersz.surowaLiczba) + '” - wezmę ' + p.wiersz.liczbaZawodnikow + '. ' : '') +
                  (p.zespol && !p.pewne ? 'nazwa dopasowana z przybliżenia - sprawdź.' : '') +
                  '</div></div></li>').join('') + '</ul>'
                : '') +
              (nowe.length
                ? '<ul class="lista-prosta">' + nowe.map((p) => '<li><i class="kropka kropka--pilne"></i><div style="flex:1"><div class="mocne">' +
                  u.esc(p.wiersz.klub) + '</div><select data-para="' + pary.indexOf(p) + '" aria-label="Zespół dla: ' + u.esc(p.wiersz.klub) + '">' +
                  '<option value="">Dodaj jako nowy zespół</option>' + zespoly.filter((z) => !trafione.some((x) => x.zespol.id === z.id))
                  .map((z) => '<option value="' + z.id + '">To jest: ' + u.esc(z.klub) + '</option>').join('') + '</select></div></li>').join('') + '</ul>'
                : '');
            podsum.querySelectorAll('[data-para]').forEach((x) => {
              x.onchange = () => { pary[Number(x.getAttribute('data-para'))].zespol = s.znajdz('zespoly', x.value) || null; };
            });
            przycisk.disabled = !pary.length;
          } catch (e) {
            podsum.innerHTML = '<div class="alert alert--pilne"><span>' + u.esc(e.message) + '</span></div>';
            przycisk.disabled = true;
          }
        };

        pole.oninput = przelicz;
        pole.onpaste = () => setTimeout(przelicz, 0);
        sel.onchange = przelicz;

        przycisk.onclick = () => {
          const turniejId = sel.value;
          let wynik = {};
          s.zmien((db) => { wynik = uzupelnij(db, pary, root.querySelector('#fi-rodzaj').value === 'ilosciowy', turniejId); });
          u.zamknijModal();
          u.toast('Uzupełnione: ' + wynik.uzupelnione +
            (wynik.dodane ? ', dopisane nowe: ' + wynik.dodane : '') + '.');
        };
      }
    });
  }

  /* ---------- eksport ---------- */

  function eksportCSV(lista, nazwaPliku) {
    const u = U(), s = S();
    const naglowki = ['Lp.', 'Rocznik', 'Kategoria', 'Termin', 'Nazwa klubu', 'Mail trenera',
      'Kwota zaliczki', 'Ilość zawodników', 'Ilość sztabu', 'Kierowca',
      'Deklaracja początkowa', 'Deklaracja końcowa', 'Uwagi'];
    const wiersze = lista.map((z, i) => {
      const t = s.znajdz('turnieje', z.turniejId) || {};
      return [i + 1, t.rocznik || '', z.grupa || '', u.fmtZakres(t.dataOd, t.dataDo), z.klub || '', z.email || '',
        String(z.wplacono || 0).replace('.', ','),
        z.liczbaZawodnikow || '', z.liczbaSztabu || '', z.kierowca ? 'tak' : 'nie',
        z.deklaracjaPoczatkowa ? 'tak' : 'nie', z.deklaracjaKoncowa ? 'tak' : 'nie', z.notatki || ''];
    });
    const nazwa = 'zespoly-' + (nazwaPliku || 'wszystkie')
      .replace(/[^\wąćęłńóśźż -]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() + '.csv';
    u.pobierz(nazwa, u.csv(naglowki, wiersze), 'text/csv');
    u.toast('Pobrano ' + nazwa);
  }

  /* ---------- widok ---------- */

  function render(root, params) {
    /* lista idzie za turniejem wybranym w menu, dopóki tu nie wybierzesz inaczej */
    const wMenu = (S().aktywnyTurniej() || {}).id || '';
    if (wMenu !== zMenu) { zMenu = wMenu; filtrTurnieju = wMenu; }
    if (params && params.turniej) filtrTurnieju = params.turniej;
    if (params && params.zakladka) zakladka = params.zakladka;
    const f = PC.formularze.doSprawdzenia();
    root.innerHTML = '<div class="zakladki">' + [['zespoly', 'Zespoły'], ['zawodnicy', 'Zawodnicy'], ['formularze', 'Formularze']].map((z) =>
      '<button data-zak="' + z[0] + '" class="' + (zakladka === z[0] ? 'is-aktywna' : '') + '">' + z[1] + (z[0] === 'formularze' && f ? ' <i class="kropka kropka--pilne"></i>' : '') + '</button>').join('') +
      '</div><div id="tresc-zapisow"></div>';
    root.querySelectorAll('[data-zak]').forEach((b) => { b.onclick = () => { zakladka = b.getAttribute('data-zak'); render(root); }; });
    const cel = root.querySelector('#tresc-zapisow');
    if (zakladka === 'zespoly') rysuj(cel); else turnieju(cel, zakladka === 'zawodnicy' ? PC.zawodnicy : PC.formularze);
    PC.formularze.pobierzWTle();
  }

  function turnieju(root, modul) {
    const u = U(), turnieje = S().turniejeChrono();
    if (!turnieje.length) { root.innerHTML = u.bezTurnieju(); return; }
    const id = filtrTurnieju || (S().aktywnyTurniej() || turnieje[0]).id;
    root.innerHTML = '<div class="filtry"><select id="f-turniej" aria-label="Turniej">' + turnieje.map((t) => '<option value="' + t.id + '"' + (id === t.id ? ' selected' : '') + '>' +
      u.esc(u.etykietaTurnieju(t)) + '</option>').join('') + '</select></div><div id="fz-tresc"></div>';
    root.querySelector('#f-turniej').onchange = (e) => { filtrTurnieju = e.target.value; turnieju(root, modul); };
    modul.rysuj(root.querySelector('#fz-tresc'), id);
  }

  function rysuj(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();

    let html = '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowy-zespol">+ Nowy zespół</button>' +
      '<button class="btn" id="wklej">Wklej z arkusza</button>' +
      '<button class="btn" id="wklej-formularz">Odpowiedzi z formularza</button>' +
      '<input type="search" id="f-szukaj" placeholder="Szukaj klubu albo maila…" value="' + u.esc(szukaj) + '">' +
      '<select id="f-turniej"><option value="">Wszystkie roczniki</option>' +
      turnieje.map((t) => '<option value="' + t.id + '"' + (filtrTurnieju === t.id ? ' selected' : '') + '>' +
        u.esc(u.etykietaTurnieju(t)) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span>' +
      '<button class="btn" id="csv">Eksport CSV</button>' +
      '<button class="btn btn--maly" id="druk">Drukuj</button>' + PC.util.guzikPDF('druk', 'btn--maly') +
      '</div><div id="lista-zespolow"></div>';

    root.innerHTML = html;

    root.querySelector('#nowy-zespol').onclick = () => nowy();
    root.querySelector('#wklej').onclick = wklejZArkusza;
    root.querySelector('#wklej-formularz').onclick = wklejFormularz;
    const sz = root.querySelector('#f-szukaj');
    sz.oninput = () => { szukaj = sz.value; rysujListe(root); };
    const ft = root.querySelector('#f-turniej');
    ft.onchange = () => { filtrTurnieju = ft.value; rysujListe(root); };
    root.querySelector('#csv').onclick = () => eksportCSV(przefiltrowane(), nazwaFiltru());
    root.querySelector('#druk').onclick = () => PC.util.druk();

    rysujListe(root);
  }

  function nazwaFiltru() {
    if (!filtrTurnieju) return 'wszystkie';
    const t = S().znajdz('turnieje', filtrTurnieju);
    return t ? 'rocznik ' + t.rocznik : 'wszystkie';
  }

  function przefiltrowane() {
    const u = U(), s = S();
    const q = u.klucz(szukaj);
    return s.stan().zespoly.filter((z) => {
      if (filtrTurnieju && z.turniejId !== filtrTurnieju) return false;
      if (q && u.klucz([z.klub, z.email, z.trener, z.notatki].join(' ')).indexOf(q) === -1) return false;
      return true;
    });
  }

  function rysujListe(root) {
    const u = U(), s = S();
    const cel = root.querySelector('#lista-zespolow');
    const lista = przefiltrowane();
    const turnieje = s.turniejeChrono().filter((t) => !filtrTurnieju || t.id === filtrTurnieju);

    if (!s.stan().zespoly.length && !s.stan().turnieje.length) { cel.innerHTML = u.bezTurnieju(); return; }
    if (!s.stan().zespoly.length) {
      cel.innerHTML = '<div class="karta">' + u.pusto(
        'Nie ma jeszcze zespołów.',
        '<button class="btn btn--glowny" id="pusty-dodaj">+ Nowy zespół</button> ' +
        '<button class="btn" id="pusty-wklej">Wklej z arkusza</button>') + '</div>';
      cel.querySelector('#pusty-dodaj').onclick = () => nowy();
      cel.querySelector('#pusty-wklej').onclick = wklejZArkusza;
      return;
    }

    const bloki = turnieje.map((t) => {
      const zesp = lista.filter((z) => z.turniejId === t.id);
      if (!zesp.length && szukaj) return '';
      return blokRocznika(t, zesp);
    }).filter(Boolean);

    const bezTurnieju = lista.filter((z) => !turnieje.some((t) => t.id === z.turniejId));
    if (bezTurnieju.length && !filtrTurnieju) {
      bloki.push(blokRocznika(null, bezTurnieju));
    }

    cel.innerHTML = bloki.length ? bloki.join('')
      : '<div class="karta">' + u.pusto('Nic nie pasuje do wyszukiwania.') + '</div>';

    podepnij(cel, root);
  }

  function blokRocznika(t, zesp) {
    const u = PC.util;
    const zawodnicy = zesp.reduce((a, z) => a + Number(z.liczbaZawodnikow || 0), 0);
    const sztab = zesp.reduce((a, z) => a + Number(z.liczbaSztabu || 0), 0);
    const wplaty = zesp.reduce((a, z) => a + Number(z.wplacono || 0), 0);
    const kierowcy = zesp.filter((z) => z.kierowca).length;
    const dekl = zesp.filter((z) => z.deklaracjaKoncowa).length;

    return '<div class="karta">' +
      '<div class="karta__naglowek">' +
      '<div><h2>' + (t ? 'Rocznik ' + u.esc(t.rocznik) : 'Bez przypisanego turnieju') + '</h2>' +
      (t ? '<div class="male">' + u.fmtZakres(t.dataOd, t.dataDo) + ' &middot; ' + u.esc(t.miejsce || '') +
        ' &middot; ' + u.esc(t.format || '') + (t.limit ? ' &middot; limit ' + t.limit : '') + '</div>' : '') +
      '</div>' +
      '<span class="rozpychacz"></span>' +
      '<span class="male">' + zesp.length + ' ' + u.odmiana(zesp.length, 'zespół', 'zespoły', 'zespołów') +
      ' &middot; ' + zawodnicy + ' zaw. &middot; ' + sztab + ' sztab &middot; ' + kierowcy + ' kier. &middot; ' +
      u.zl(wplaty) + ' &middot; dekl. końc. ' + dekl + '/' + zesp.length + '</span>' +
      (t ? '<button class="btn btn--maly akcje" data-dodaj="' + t.id + '">+ Zespół</button>' : '') +
      '</div>' +
      (t ? grupyBloku(t, zesp) : '<div class="pusto"><p>Na ten termin nie ma jeszcze zgłoszeń.</p></div>') +
      '</div>';
  }

  /* Turniej dziewcząt ma dwie osobne kategorie, więc listę rozbijamy na grupy.
     Grupy biorą się z danych: jeśli żaden zespół nie ma grupy, zostaje jedna tabela. */
  function grupyBloku(t, zesp) {
    const u = PC.util;
    const nazwy = [];
    zesp.forEach((z) => {
      const g = String(z.grupa || '').trim();
      if (nazwy.indexOf(g) === -1) nazwy.push(g);
    });
    nazwy.sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b, 'pl')));
    const rozbite = nazwy.filter(Boolean).length > 0;

    if (!rozbite) return tabela(t, zesp, '');

    return nazwy.map((g) => {
      const wGrupie = zesp.filter((z) => String(z.grupa || '').trim() === g);
      return '<div class="grupa-bloku">' +
        '<div class="sekcja-ankiety">' + u.esc(g || 'Bez kategorii') +
        ' <span class="male przygaszone" style="text-transform:none;letter-spacing:0">' +
        wGrupie.length + ' ' + u.odmiana(wGrupie.length, 'zespół', 'zespoły', 'zespołów') + '</span></div>' +
        tabela(t, wGrupie, g) + '</div>';
    }).join('');
  }

  function tabela(t, lista, grupa) {
    return '<div class="tabela-otoczka"><table class="tabela tabela--zespoly"><thead><tr>' +
      naglowki() + '</tr></thead><tbody>' +
      posortuj(lista).map((z, i) => wiersz(z, i)).join('') +
      wierszNowy(t.id, lista.length, grupa) + '</tbody></table></div>';
  }

  /* pusty wiersz na dole tabeli: wpisujesz nazwę klubu i zespół zakłada się sam.
     `grupa` sprawia, że nowy zespół ląduje w tej samej kategorii, pod którą wiersz stoi */
  function wierszNowy(turniejId, ile, grupa) {
    const u = PC.util;
    const pole = (nazwa, typ, opis) => '<td><input type="' + typ + '" class="pole-inline pole-inline--szeroki" data-nowy="' + nazwa +
      '" data-turniej="' + turniejId + '" placeholder="' + opis + '"></td>';
    return '<tr class="wiersz-nowy" data-grupa="' + u.esc(grupa || '') + '"><td class="num przygaszone">' + (ile + 1) + '</td>' +
      pole('klub', 'text', 'nazwa klubu') + pole('email', 'email', 'mail trenera') + '<td colspan="' + (KOLUMNY.length - 2) + '"></td></tr>';
  }

  function wiersz(z, i) {
    const u = PC.util;
    const sel = (nazwa, opcje, wartosc) =>
      '<select class="pole-inline" data-pole="' + nazwa + '" data-id="' + z.id + '">' +
      opcje.map((o) => '<option' + (String(wartosc || '') === o ? ' selected' : '') + '>' + u.esc(o) + '</option>').join('') +
      '</select>';

    return '<tr>' +
      '<td class="num przygaszone">' + (i + 1) + '</td>' +
      '<td><input type="text" class="pole-inline pole-inline--szeroki" data-pole="klub" data-id="' + z.id +
      '" value="' + u.esc(z.klub || '') + '" placeholder="nazwa klubu"></td>' +
      '<td><input type="email" class="pole-inline pole-inline--szeroki" data-pole="email" data-id="' + z.id +
      '" value="' + u.esc(z.email || '') + '" placeholder="mail trenera"></td>' +
      '<td class="num"><input type="number" min="0" step="0.01" class="pole-inline pole-inline--waski" ' +
      'data-pole="wplacono" data-id="' + z.id + '" value="' + (z.wplacono || 0) + '"></td>' +
      '<td class="num"><input type="number" min="0" class="pole-inline pole-inline--waski" ' +
      'data-pole="liczbaZawodnikow" data-id="' + z.id + '" value="' + (z.liczbaZawodnikow || '') + '"></td>' +
      '<td class="num"><input type="number" min="0" class="pole-inline pole-inline--waski" ' +
      'data-pole="liczbaSztabu" data-id="' + z.id + '" value="' + (z.liczbaSztabu || '') + '"></td>' +
      '<td style="text-align:center"><input type="checkbox" class="zadanie-check" data-pole="kierowca" ' +
      'data-id="' + z.id + '"' + (z.kierowca ? ' checked' : '') + '></td>' +
      '<td style="text-align:center"><input type="checkbox" class="zadanie-check" ' +
      'data-pole="deklaracjaPoczatkowa" data-id="' + z.id + '"' +
      (z.deklaracjaPoczatkowa ? ' checked' : '') + '>' +
      (z.deklaracjaPoczatkowa ? '' : '<button class="btn btn--maly zs-formularz" data-formularz="' + z.id + '" title="Wyślij formularz rejestracyjny">' +
        (z.formularzWyslany ? 'wysłany ' + z.formularzWyslany.slice(8) + '.' + z.formularzWyslany.slice(5, 7) : 'Wyślij') + '</button>') + '</td>' +
      '<td style="text-align:center"><input type="checkbox" class="zadanie-check" ' +
      'data-pole="deklaracjaKoncowa" data-id="' + z.id + '"' +
      (z.deklaracjaKoncowa ? ' checked' : '') + '></td>' +
      '<td><input type="text" class="pole-inline pole-inline--szeroki" data-pole="notatki" data-id="' + z.id +
      '" value="' + u.esc(z.notatki || '') + '" placeholder="uwagi"></td>' +
      '<td class="akcje">' +
      '<button class="ikonka" data-plus="' + z.id + '" title="Dodaj wiersz pod spodem">+</button>' +
      '<button class="ikonka" data-minus="' + z.id + '" title="Usuń ten wiersz">−</button>' +
      '<button class="ikonka" data-edytuj="' + z.id + '" title="Wszystkie pola">✎</button>' +
      '</td></tr>';
  }

  function podepnij(cel, root) {
    cel.querySelectorAll('[data-pole]').forEach((el) => {
      const id = el.getAttribute('data-id');
      const pole = el.getAttribute('data-pole');
      el.setAttribute('data-kol', 'zespoly');
      el.onfocus = () => U().fokusNa('zespoly', id, pole);
      const zapisz = () => {
        let wartosc;
        if (el.type === 'checkbox') wartosc = el.checked;
        else if (el.type === 'number') wartosc = el.value === '' ? null : Number(el.value);
        else wartosc = el.value.trim();
        const zmiana = {}; zmiana[pole] = wartosc;
        /* Tekst i kwoty idą po cichu, żeby przeskok Tabem nie gubił kursora.
           Sumy w nagłówku dociągną się, gdy przestaniesz pisać. */
        if (el.tagName === 'SELECT' || el.type === 'checkbox') S().aktualizuj('zespoly', id, zmiana);
        else { S().aktualizujCicho('zespoly', id, zmiana); U().zaplanujOdswiezenie(); }
      };
      el.onchange = zapisz;
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    });

    U().przywrocFokus(cel);

    cel.querySelectorAll('[data-edytuj]').forEach((el) =>
      el.onclick = () => edytuj(el.getAttribute('data-edytuj')));
    cel.querySelectorAll('[data-formularz]').forEach((el) =>
      el.onclick = () => wyslijFormularz(el.getAttribute('data-formularz')));
    cel.querySelectorAll('[data-dodaj]').forEach((el) =>
      el.onclick = () => nowy(el.getAttribute('data-dodaj')));

    /* plus dokłada pusty wiersz w tej samej edycji i kategorii, minus kasuje wiersz */
    cel.querySelectorAll('[data-plus]').forEach((el) => {
      el.onclick = () => {
        const z = S().znajdz('zespoly', el.getAttribute('data-plus'));
        if (!z) return;
        S().dodaj('zespoly', {
          turniejId: z.turniejId, grupa: z.grupa || '', klub: '', email: '', trener: '', telefon: '',
          status: 'Zgłoszony', przyjazd: 'Do ustalenia', nocleg: 'Do ustalenia',
          wplacono: 0, dataWplaty: '', liczbaZawodnikow: null, liczbaSztabu: null,
          kierowca: false, notatki: ''
        });
      };
    });

    cel.querySelectorAll('[data-minus]').forEach((el) => {
      el.onclick = () => {
        const id = el.getAttribute('data-minus');
        const z = S().znajdz('zespoly', id);
        if (!z) return;
        const pusty = !String(z.klub || '').trim() && !String(z.email || '').trim() &&
          !Number(z.wplacono) && !Number(z.liczbaZawodnikow) && !Number(z.liczbaSztabu);
        if (pusty) { S().usun('zespoly', id); return; }
        U().potwierdz('Usunąć „' + z.klub + '”?',
          'Wiersz zniknie z listy razem z wpisaną wpłatą i uwagami.',
          () => { S().usun('zespoly', id); U().toast('Wiersz usunięty.'); });
      };
    });

    /* klik w nagłówek sortuje, drugi klik odwraca kolejność, trzeci wraca do kolejności dopisywania */
    cel.querySelectorAll('[data-sort]').forEach((el) => {
      el.onclick = () => {
        const pole = el.getAttribute('data-sort');
        if (sortowanie.pole !== pole) sortowanie = { pole: pole, kierunek: 1 };
        else if (sortowanie.kierunek === 1) sortowanie.kierunek = -1;
        else sortowanie = { pole: 'lp', kierunek: 1 };
        rysujListe(root);
      };
    });

    /* pusty wiersz: zapis po Enterze albo po wyjściu z wiersza, gdy jest nazwa klubu */
    cel.querySelectorAll('tr.wiersz-nowy').forEach((w) => {
      const grupa = w.getAttribute('data-grupa') || '';
      const klub = w.querySelector('[data-nowy="klub"]'), email = w.querySelector('[data-nowy="email"]');
      const turniejId = klub.getAttribute('data-turniej');
      let zapisany = false;
      const zapisz = (wroc) => {
        if (zapisany || !w.isConnected || !klub.value.trim()) return;
        zapisany = true;
        S().dodaj('zespoly', Object.assign({}, NOWY, { turniejId: turniejId, grupa: grupa, klub: klub.value.trim(), email: email.value.trim() }));
        if (!wroc) return;
        setTimeout(() => {
          const nastepny = Array.from(document.querySelectorAll('tr.wiersz-nowy')).find((x) => x.getAttribute('data-grupa') === grupa &&
            x.querySelector('[data-turniej="' + turniejId + '"]'));
          if (nastepny) nastepny.querySelector('[data-nowy="klub"]').focus();
        }, 0);
      };
      w.addEventListener('focusout', () => setTimeout(() => { if (!w.contains(document.activeElement)) zapisz(false); }, 200));
      w.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (e.target === klub && klub.value.trim()) email.focus(); else zapisz(true); } };
    });
  }

  return {
    tytul: 'Zapisy',
    podtytul: 'Formularze i zgłoszenia, rocznik po roczniku',
    render, nowy, edytuj, eksportCSV, statusZnacznik, wplataZnacznik, wklejFormularz, dopasuj, uzupelnij
  };
})();

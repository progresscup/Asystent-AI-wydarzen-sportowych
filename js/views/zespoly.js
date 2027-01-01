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

  /* ---------- odpowiedzi z formularzy (js/formularze.js) ---------- */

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

  /* Odpowiedzi trafiają do zespołów: pary to [{wiersz, zespol albo null}]. */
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
        '<button class="btn btn--glowny" id="pusty-dodaj">+ Nowy zespół</button>') + '</div>';
      cel.querySelector('#pusty-dodaj').onclick = () => nowy();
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
    render, nowy, edytuj, eksportCSV, statusZnacznik, wplataZnacznik, dopasuj, uzupelnij
  };
})();

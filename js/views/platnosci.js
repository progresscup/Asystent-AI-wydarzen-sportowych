/* Widok: Płatności - ten sam układ co Zapisy, tylko o pieniądzach.
   Karta na rocznik, wewnątrz podział na kategorie, wszystko edytowalne wprost w tabeli.

   Kwoty wpisujesz na górze: wpisowe za zespół i opłata rejestracyjna. Obie są znane klubom
   z korespondencji, ale nie są opublikowane - nie przenoś ich na stronę ani do postów. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.platnosci = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let filtrTurnieju = '', zMenu = null;
  let filtrStanu = '';
  let szukaj = '';
  let sortowanie = { pole: 'lp', kierunek: 1 };

  const KOLUMNY = [
    { pole: 'lp', etykieta: 'Lp.', klasa: 'num' },
    { pole: 'klub', etykieta: 'Nazwa klubu' },
    { pole: 'email', etykieta: 'Mail trenera' },
    { pole: 'wplacono', etykieta: 'Wpłacono', klasa: 'num', typ: 'liczba' },
    { pole: 'brakuje', etykieta: 'Brakuje', klasa: 'num', typ: 'liczba' },
    { pole: 'dataWplaty', etykieta: 'Data wpłaty' },
    { pole: 'stan', etykieta: 'Stan' },
    { pole: 'notatki', etykieta: 'Uwagi' }
  ];

  function stawki() {
    const ust = S().stan().ustawienia;
    return { pelna: Number(ust.wpisowe || 0), zaliczka: Number(ust.zaliczka || 0) };
  }

  function stanWplaty(z) {
    const pelna = stawki().pelna;
    const w = Number(z.wplacono || 0);
    if (w <= 0) return 'brak';
    if (pelna > 0 && w >= pelna) return 'oplacony';
    return 'czesciowa';
  }

  function brakuje(z) {
    return Math.max(0, stawki().pelna - Number(z.wplacono || 0));
  }

  function znacznikStanu(z) {
    const u = PC.util, s = stanWplaty(z);
    if (s === 'brak') return u.znacznik('brak wpłaty', 'czerwony');
    if (s === 'czesciowa') return u.znacznik('zaliczka', 'bursztyn');
    return u.znacznik('opłacone', 'zielony');
  }

  /* ---------- nagłówki i sortowanie ---------- */

  function naglowki() {
    const u = PC.util;
    return KOLUMNY.map((k) => {
      const aktywna = sortowanie.pole === k.pole;
      return '<th class="' + (k.klasa || '') + ' sortowalna' + (aktywna ? ' is-sort' : '') +
        '" data-sort="' + k.pole + '" title="Kliknij, żeby posortować">' + u.esc(k.etykieta) +
        (aktywna ? '<span class="strzalka">' + (sortowanie.kierunek > 0 ? '▲' : '▼') + '</span>' : '') +
        '</th>';
    }).join('') + '<th></th>';
  }

  function wartoscSortu(z, pole) {
    if (pole === 'brakuje') return brakuje(z);
    if (pole === 'stan') return { brak: 0, czesciowa: 1, oplacony: 2 }[stanWplaty(z)];
    return z[pole];
  }

  function posortuj(lista) {
    if (sortowanie.pole === 'lp') return lista;
    const kol = KOLUMNY.find((k) => k.pole === sortowanie.pole) || {};
    const kier = sortowanie.kierunek;
    const liczbowa = kol.typ === 'liczba' || sortowanie.pole === 'stan';
    return lista.slice().sort((a, b) => {
      const x = wartoscSortu(a, sortowanie.pole), y = wartoscSortu(b, sortowanie.pole);
      if (liczbowa) return (Number(x || 0) - Number(y || 0)) * kier;
      const sx = String(x || ''), sy = String(y || '');
      if (!sx && sy) return 1;
      if (sx && !sy) return -1;
      return sx.localeCompare(sy, 'pl') * kier;
    });
  }

  /* ---------- widok ---------- */

  function render(root, params) {
    /* lista idzie za turniejem wybranym w menu, dopóki tu nie wybierzesz inaczej */
    const wMenu = (S().aktywnyTurniej() || {}).id || '';
    if (wMenu !== zMenu) { zMenu = wMenu; filtrTurnieju = wMenu; }
    if (params && params.turniej) filtrTurnieju = params.turniej;
    rysuj(root);
  }

  function rysuj(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    const { pelna, zaliczka } = stawki();
    const tt = (filtrTurnieju && S().znajdz('turnieje', filtrTurnieju)) || S().aktywnyTurniej();     /* czyj termin wpłaty: z filtra albo turniej z menu */

    root.innerHTML = '<div class="filtry">' +
      '<input type="search" id="f-szukaj" placeholder="Szukaj klubu albo maila…" value="' + u.esc(szukaj) + '">' +
      '<select id="f-turniej"><option value="">Wszystkie roczniki</option>' +
      turnieje.map((t) => '<option value="' + t.id + '"' + (filtrTurnieju === t.id ? ' selected' : '') + '>' +
        u.esc(u.etykietaTurnieju(t)) + '</option>').join('') + '</select>' +
      '<select id="f-stan">' +
      [['', 'Wszyscy'], ['brak', 'Bez wpłaty'], ['czesciowa', 'Częściowa wpłata'], ['oplacony', 'Opłacone']]
        .map((o) => '<option value="' + o[0] + '"' + (filtrStanu === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
      '</select>' +
      '<span class="rozpychacz"></span>' +
      '<label class="pl-kwota">Wpisowe za zespół <input type="number" min="0" data-stawka="wpisowe" value="' + (pelna || '') + '"> zł</label>' +
      '<label class="pl-kwota">w tym opłata rejestracyjna <input type="number" min="0" data-stawka="zaliczka" value="' + (zaliczka || '') + '"> zł</label>' +
      (tt ? '<label class="pl-kwota" title="' + u.esc(u.etykietaTurnieju(tt)) + '">Termin wpłaty <input type="date" id="pl-termin" value="' + u.esc(tt.terminWpisowego || '') + '"></label>' : '') +
      '<button class="btn" id="csv">Eksport CSV</button>' +
      '<button class="btn btn--maly" id="druk">Drukuj</button>' + PC.util.guzikPDF('druk', 'btn--maly') +
      '</div><div id="lista-platnosci"></div>';

    const sz = root.querySelector('#f-szukaj');
    sz.oninput = () => { szukaj = sz.value; rysujListe(root); };
    const ft = root.querySelector('#f-turniej');
    ft.onchange = () => { filtrTurnieju = ft.value; render(root); };
    const fs = root.querySelector('#f-stan');
    fs.onchange = () => { filtrStanu = fs.value; rysujListe(root); };
    root.querySelectorAll('[data-stawka]').forEach((el) => {
      el.onchange = () => S().zmien((d) => { d.ustawienia[el.getAttribute('data-stawka')] = Number(el.value || 0); });
    });
    if (tt) root.querySelector('#pl-termin').onchange = (e) => S().aktualizuj('turnieje', tt.id, { terminWpisowego: e.target.value });
    root.querySelector('#csv').onclick = eksportCSV;
    root.querySelector('#druk').onclick = () => PC.util.druk();

    rysujListe(root);
  }

  function przefiltrowane() {
    const u = U(), s = S();
    const q = u.klucz(szukaj);
    return s.stan().zespoly.filter((z) => {
      if (z.status === 'Rezygnacja') return false;
      if (filtrTurnieju && z.turniejId !== filtrTurnieju) return false;
      if (filtrStanu && stanWplaty(z) !== filtrStanu) return false;
      if (q && u.klucz([z.klub, z.email, z.trener].join(' ')).indexOf(q) === -1) return false;
      return true;
    });
  }

  function rysujListe(root) {
    const u = U(), s = S();
    const cel = root.querySelector('#lista-platnosci');
    const lista = przefiltrowane();
    const turnieje = s.turniejeChrono().filter((t) => !filtrTurnieju || t.id === filtrTurnieju);
    const { pelna } = stawki();

    if (!s.stan().zespoly.length && !s.stan().turnieje.length) { cel.innerHTML = u.bezTurnieju(); return; }
    if (!s.stan().zespoly.length) {
      cel.innerHTML = '<div class="karta">' + u.pusto(
        'Nie ma jeszcze zespołów. Wpłaty pojawią się tu razem z listami zgłoszeń.',
        '<a class="btn btn--glowny" href="#/zespoly">Przejdź do zapisów</a>') + '</div>';
      return;
    }

    const wplacono = lista.reduce((a, z) => a + Number(z.wplacono || 0), 0);
    const naleznosc = lista.length * pelna;
    const brak = Math.max(0, naleznosc - wplacono);
    const bezWplaty = lista.filter((z) => stanWplaty(z) === 'brak').length;
    const oplaconych = lista.filter((z) => stanWplaty(z) === 'oplacony').length;

    let html = '<div class="kafelki">' +
      kaf('Należność', u.zl(naleznosc), lista.length + ' ' +
        u.odmiana(lista.length, 'zespół', 'zespoły', 'zespołów') + ' po ' + u.zl(pelna), 'zloty') +
      kaf('Wpłacono', u.zl(wplacono),
        naleznosc ? Math.round((wplacono / naleznosc) * 100) + ' procent należności' : '', 'zielony') +
      kaf('Brakuje', u.zl(brak), brak ? 'do zainkasowania' : pelna ? 'wpłaty domknięte' : 'wpisz wpisowe wyżej',
        brak ? 'bursztyn' : 'zielony') +
      kaf('Bez wpłaty', bezWplaty, oplaconych + ' opłaconych w całości',
        bezWplaty ? 'czerwony' : 'zielony') +
      '</div>';

    const bloki = turnieje.map((t) => {
      const zesp = lista.filter((z) => z.turniejId === t.id);
      if (!zesp.length && (szukaj || filtrStanu)) return '';
      return blokRocznika(t, zesp);
    }).filter(Boolean);

    const bezTurnieju = lista.filter((z) => !turnieje.some((t) => t.id === z.turniejId));
    if (bezTurnieju.length && !filtrTurnieju) bloki.push(blokRocznika(null, bezTurnieju));

    html += bloki.length ? bloki.join('')
      : '<div class="karta">' + u.pusto('Nic nie pasuje do filtrów.') + '</div>';

    cel.innerHTML = html;
    podepnij(cel, root);
  }

  function blokRocznika(t, zesp) {
    const u = PC.util;
    const { pelna } = stawki();
    const wplacono = zesp.reduce((a, z) => a + Number(z.wplacono || 0), 0);
    const naleznosc = zesp.length * pelna;
    const brak = Math.max(0, naleznosc - wplacono);
    const bezWplaty = zesp.filter((z) => stanWplaty(z) === 'brak').length;

    return '<div class="karta">' +
      '<div class="karta__naglowek">' +
      '<div><h2>' + (t ? 'Rocznik ' + u.esc(t.rocznik) : 'Bez przypisanego turnieju') + '</h2>' +
      (t ? '<div class="male">' + u.fmtZakres(t.dataOd, t.dataDo) + ' &middot; ' + u.esc(t.miejsce || '') + '</div>' : '') +
      '</div>' +
      '<span class="rozpychacz"></span>' +
      '<span class="male">' + zesp.length + ' ' + u.odmiana(zesp.length, 'zespół', 'zespoły', 'zespołów') +
      ' &middot; wpłacono ' + u.zl(wplacono) + ' z ' + u.zl(naleznosc) + '</span>' +
      (brak || stawki().pelna ? u.znacznik(brak ? 'brakuje ' + u.zl(brak) : 'domknięte', brak ? 'bursztyn' : 'zielony') : '') +
      (bezWplaty ? u.znacznik(bezWplaty + ' bez wpłaty', 'czerwony') : '') +
      '</div>' +
      (zesp.length ? grupyBloku(zesp) : '<div class="pusto"><p>Na ten termin nie ma jeszcze zgłoszeń.</p></div>') +
      '</div>';
  }

  /* Turniej dziewcząt ma dwie kategorie, więc rozliczenie też idzie osobno. */
  function grupyBloku(zesp) {
    const u = PC.util;
    const nazwy = [];
    zesp.forEach((z) => {
      const g = String(z.grupa || '').trim();
      if (nazwy.indexOf(g) === -1) nazwy.push(g);
    });
    nazwy.sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b, 'pl')));

    if (!nazwy.filter(Boolean).length) return tabela(zesp);

    const { pelna } = stawki();
    return nazwy.map((g) => {
      const wGrupie = zesp.filter((z) => String(z.grupa || '').trim() === g);
      const wpl = wGrupie.reduce((a, z) => a + Number(z.wplacono || 0), 0);
      return '<div class="grupa-bloku">' +
        '<div class="sekcja-ankiety">' + u.esc(g || 'Bez kategorii') +
        ' <span class="male przygaszone" style="text-transform:none;letter-spacing:0">' +
        wGrupie.length + ' ' + u.odmiana(wGrupie.length, 'zespół', 'zespoły', 'zespołów') +
        ' · ' + u.zl(wpl) + ' z ' + u.zl(wGrupie.length * pelna) + '</span></div>' +
        tabela(wGrupie) + '</div>';
    }).join('');
  }

  function tabela(lista) {
    return '<div class="tabela-otoczka"><table class="tabela tabela--zespoly"><thead><tr>' +
      naglowki() + '</tr></thead><tbody>' +
      posortuj(lista).map((z, i) => wiersz(z, i)).join('') + '</tbody></table></div>';
  }

  function wiersz(z, i) {
    const u = PC.util;
    const { pelna, zaliczka } = stawki();
    const brak = brakuje(z);

    return '<tr>' +
      '<td class="num przygaszone">' + (i + 1) + '</td>' +
      '<td class="mocne">' + u.esc(z.klub || '—') + '</td>' +
      '<td class="male przygaszone">' + u.esc(z.email || '—') + '</td>' +
      '<td class="num"><input type="number" min="0" step="0.01" class="pole-inline pole-inline--waski" ' +
      'data-pole="wplacono" data-id="' + z.id + '" value="' + (z.wplacono || 0) + '"></td>' +
      '<td class="num ' + (brak ? 'mocne' : 'przygaszone') + '"' +
      (brak ? ' style="color:var(--bursztyn)"' : '') + '>' + (brak ? u.zl(brak) : '—') + '</td>' +
      '<td><input type="date" class="pole-inline" data-pole="dataWplaty" data-id="' + z.id +
      '" value="' + u.esc(z.dataWplaty || '') + '"></td>' +
      '<td>' + znacznikStanu(z) + '</td>' +
      '<td><input type="text" class="pole-inline pole-inline--szeroki" data-pole="notatki" data-id="' + z.id +
      '" value="' + u.esc(z.notatki || '') + '" placeholder="uwagi"></td>' +
      '<td class="akcje">' +
      '<button class="btn btn--maly" data-kwota="' + zaliczka + '" data-cel="' + z.id +
      '" title="Wpisz zaliczkę">' + u.liczba(zaliczka) + '</button> ' +
      '<button class="btn btn--maly" data-kwota="' + pelna + '" data-cel="' + z.id +
      '" title="Wpisz pełne wpisowe">' + u.liczba(pelna) + '</button> ' +
      '<button class="ikonka" data-zeruj="' + z.id + '" title="Wyzeruj wpłatę">−</button>' +
      '</td></tr>';
  }

  function podepnij(cel, root) {
    cel.querySelectorAll('[data-pole]').forEach((el) => {
      const zapisz = () => {
        const id = el.getAttribute('data-id');
        const pole = el.getAttribute('data-pole');
        let wartosc;
        if (el.type === 'number') wartosc = el.value === '' ? 0 : Number(el.value);
        else wartosc = el.value.trim();
        const zmiany = { [pole]: wartosc };
        /* wpisanie kwoty bez daty datuje wpłatę na dziś, wyzerowanie kasuje datę */
        if (pole === 'wplacono') {
          const z = S().znajdz('zespoly', id);
          if (wartosc > 0 && z && !z.dataWplaty) zmiany.dataWplaty = U().iso(new Date());
          if (wartosc <= 0) zmiany.dataWplaty = '';
        }
        S().aktualizuj('zespoly', id, zmiany);
      };
      el.onchange = zapisz;
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    });

    cel.querySelectorAll('[data-kwota]').forEach((el) => {
      el.onclick = () => ustaw(el.getAttribute('data-cel'), Number(el.getAttribute('data-kwota')));
    });
    cel.querySelectorAll('[data-zeruj]').forEach((el) => {
      el.onclick = () => ustaw(el.getAttribute('data-zeruj'), 0);
    });

    cel.querySelectorAll('[data-sort]').forEach((el) => {
      el.onclick = () => {
        const pole = el.getAttribute('data-sort');
        if (sortowanie.pole !== pole) sortowanie = { pole: pole, kierunek: 1 };
        else if (sortowanie.kierunek === 1) sortowanie.kierunek = -1;
        else sortowanie = { pole: 'lp', kierunek: 1 };
        rysujListe(root);
      };
    });
  }

  function ustaw(id, kwota) {
    S().aktualizuj('zespoly', id, {
      wplacono: kwota,
      dataWplaty: kwota > 0 ? U().iso(new Date()) : ''
    });
  }

  function eksportCSV() {
    const u = U(), s = S();
    const lista = przefiltrowane();
    if (!lista.length) { u.toast('Nie ma czego eksportować.', 'blad'); return; }
    const wiersze = lista.map((z, i) => {
      const t = s.znajdz('turnieje', z.turniejId) || {};
      const stan = stanWplaty(z);
      return [i + 1, t.rocznik || '', z.grupa || '', u.fmtZakres(t.dataOd, t.dataDo), z.klub || '',
        z.email || '', String(z.wplacono || 0).replace('.', ','),
        String(brakuje(z)).replace('.', ','),
        z.dataWplaty ? u.fmtData(z.dataWplaty) : '',
        stan === 'brak' ? 'brak wpłaty' : stan === 'czesciowa' ? 'zaliczka' : 'opłacone',
        z.notatki || ''];
    });
    u.pobierz('platnosci-' + u.iso(new Date()) + '.csv',
      u.csv(['Lp.', 'Rocznik', 'Kategoria', 'Termin', 'Nazwa klubu', 'Mail trenera', 'Wpłacono',
        'Brakuje', 'Data wpłaty', 'Stan', 'Uwagi'], wiersze), 'text/csv');
    u.toast('Pobrane.');
  }

  function kaf(etykieta, wartosc, opis, kolor) {
    const u = PC.util;
    return '<div class="kafelek kafelek--' + kolor + '"><div class="kafelek__etykieta">' + u.esc(etykieta) + '</div>' +
      '<div class="kafelek__wartosc">' + wartosc + '</div>' +
      (opis ? '<div class="kafelek__opis">' + u.esc(opis) + '</div>' : '') + '</div>';
  }

  return {
    tytul: 'Płatności',
    podtytul: 'Wpisowe rocznik po roczniku',
    render, stanWplaty
  };
})();

/* Widok: Magazyn - jedna lista rzeczy na turniej, w grupach: ile jest i ile potrzeba.

   Wszystko poprawiasz w wierszu. Pozycje i całe grupy przeciągasz za uchwyt.
   Pusty magazyn dostaje raz listę startową. „Potrzeba” zostaje pusta, wpisuje ją organizator,
   a pole otwiera się dopiero wtedy, gdy pod nazwą stoi, ile i dla kogo. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.magazyn = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const INNE = 'Pozostałe';

  /* ---------- lista startowa ---------- */

  function zTurnieju() {
    const s = S(), t = s.aktywnyTurniej();
    const w = { druzyny: 16, zawodnicy: 12, dni: 2, boiska: 2 };
    if (!t) return w;
    const zesp = s.zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
    const mecze = s.stan().mecze.filter((m) => m.turniejId === t.id);
    const boiska = new Set(mecze.map((m) => String(m.boisko || '')).filter(Boolean));
    w.druzyny = zesp.length || PC.uklad.druzyny(mecze).length || Number(t.limit) || w.druzyny;
    const z = zesp.map((x) => Number(x.liczbaZawodnikow || 0)).filter(Boolean);
    w.zawodnicy = z.length ? Math.ceil(z.reduce((a, b) => a + b, 0) / z.length) : ({ '7v7': 12, '9v9': 15, '11v11': 18 }[t.format] || w.zawodnicy);
    /* dokładna liczba tylko wtedy, gdy podał ją każdy zespół */
    if (z.length && z.length === zesp.length) w.razem = z.reduce((a, b) => a + b, 0);
    if (t.dataOd) w.dni = Math.max(1, Math.round((new Date(t.dataDo || t.dataOd) - new Date(t.dataOd)) / 864e5) + 1);
    w.boiska = boiska.size || w.boiska;
    /* czego nie wiadomo, tego przycisk nie zgaduje */
    w.brak = [!(zesp.length || PC.uklad.druzyny(mecze).length || Number(t.limit)) && 'druzyny', !boiska.size && 'boiska', !t.dataOd && 'dni'].filter(Boolean);
    return w;
  }

  function listaStartowa(w) {
    const { druzyny: d, dni: n, boiska: b } = w, z = d * w.zawodnicy;
    const partnerzy = PC.widoki.partnerzy.wszyscy().length;
    return [
      ['Nagrody', [
        ['Puchary za miejsca 1-3', 3, 'szt.', '1 dla każdej drużyny z podium'],
        ['Medale', z, 'szt.', '1 dla każdego zawodnika'],
        ['Statuetki indywidualne', 3, 'szt.', '1 dla MVP, bramkarza i strzelca'],
        ['Wyróżnienie zawodnika', d, 'szt.', '1 dla każdej drużyny'],
        ['Dyplomy', d, 'szt.', '1 dla każdej drużyny']]],
      ['Boisko', [
        ['Piłki meczowe', 3 * b, 'szt.', '3 na każde boisko'],
        ['Znaczniki w dwóch kolorach', 2 * b, 'kpl.', '2 na każde boisko'],
        ['Pompka z igłami', 1, 'szt.', '1 dla obsługi boisk']]],
      ['Zdrowie', [
        ['Apteczki', b + 1, 'szt.', '1 na boisko, 1 dla biura'],
        ['Lód w sprayu', 2 * b, 'szt.', '2 na każde boisko']]],
      ['Druk', [
        ['Identyfikatory dla trenerów', 2 * d, 'szt.', '2 dla każdej drużyny'],
        ['Tabliczki na szatnie', d, 'szt.', '1 dla każdej drużyny'],
        ['Papier A4', 1, 'ryza', '1 dla biura']]],
      ['Biuro i strefa', [
        ['Namioty', 1 + Math.ceil(b / 2), 'szt.', '1 dla biura, 1 na dwa boiska'],
        ['Przedłużacze', 4, 'szt.', '4 dla biura i strefy'],
        ['Worki na śmieci', 2 * n, 'rolka', '2 dziennie dla ekipy']]],
      ['Partnerzy', [
        ['Banery partnerów', Math.max(partnerzy, 1), 'szt.', '1 dla każdego partnera']]]
    ].map((g) => ({ kategoria: g[0], pozycje: g[1].map((p) => ({ nazwa: p[0], ile: p[1], jednostka: p[2], skad: p[3] })) }));
  }

  function rekord(p, kategoria) {
    return Object.assign({ id: U().uid('mag'), nazwa: '', kategoria: kategoria, jednostka: 'szt.', stan: 0, stanMin: null, notatki: '' }, p);
  }

  function wstawStartowa() {
    const db = S().stan();
    if (db.magazyn.length || db.ustawienia.magazynStart) return;
    const l = listaStartowa(zTurnieju());
    db.ustawienia.magazynStart = true;
    db.ustawienia.magazynGrupy = l.map((g) => g.kategoria);
    S().zmien((d) => l.forEach((g) => g.pozycje.forEach((p) => d.magazyn.push(
      rekord({ nazwa: p.nazwa, jednostka: p.jednostka, notatki: p.skad }, g.kategoria)))));
  }

  /* pierwsze brzmienie listy startowej: nazwa, opis, dzisiejsza nazwa, jeśli inna */
  const DAWNE = [
    ['Puchary za miejsca 1-3', 'jeden komplet'],
    ['Medale', 'dla każdego zawodnika'],
    ['Statuetki: MVP, bramkarz, strzelec', 'po jednej', 'Statuetki indywidualne'],
    ['Wyróżnienie zawodnika drużyny', 'jedno na drużynę', 'Wyróżnienie zawodnika'],
    ['Dyplomy', 'jeden na drużynę'],
    ['Piłki meczowe', '3 na boisko'],
    ['Znaczniki w dwóch kolorach', '2 komplety na boisko'],
    ['Pompka z igłami', 'na turniej'],
    ['Apteczki', 'przy każdym boisku i w biurze'],
    ['Lód w sprayu', '2 na boisko'],
    ['Identyfikatory dla trenerów', '2 na drużynę'],
    ['Tabliczki na szatnie', 'z nazwą, jedna na drużynę'],
    ['Papier A4', 'kartki meczowe i listy'],
    ['Namioty', 'biuro i boiska'],
    ['Przedłużacze', 'na turniej'],
    ['Worki na śmieci', '2 rolki dziennie'],
    ['Banery partnerów', 'jeden na partnera']];

  /* Pozycje wycofane z listy startowej, każda znika raz; nowe dopisuje się na końcu. Zostaje ta, przy której wpisano już stan. */
  const WYCOFANE = ['Pachołki', 'Zapasowe siatki do bramek', 'Gwizdki i kartki sędziowskie', 'Tablice wyników', 'Terminarze A3', 'Ścianka do zdjęć', 'Stoły składane', 'Krzesła składane', 'Nagłośnienie z mikrofonem', 'Taśma, opaski, markery', 'Koszulki ekipy', 'Woda 0,5 l, zgrzewka 12 szt.'];
  function usunZbedne() {
    const db = S().stan();
    const f = db.ustawienia.magazynWycofane, byly = f === true ? 4 : Number(f || 0), teraz = WYCOFANE.slice(byly);
    if (!teraz.length) return;
    S().zmien((d) => {
      d.ustawienia.magazynWycofane = WYCOFANE.length;
      d.magazyn = d.magazyn.filter((p) => teraz.indexOf(p.nazwa) === -1 || Number(p.stan) > 0);
    });
  }

  /* Raz: pod nazwą stoi „ile i dla kogo”. Zmieniają się tylko wiersze, których nikt nie poprawiał. */
  function poprawOpisy() {
    const db = S().stan();
    if (db.ustawienia.magazynOpisy) return;
    const nowe = {};
    listaStartowa(zTurnieju()).forEach((g) => g.pozycje.forEach((p) => { nowe[p.nazwa] = p.skad; }));
    S().zmien((d) => {
      d.ustawienia.magazynOpisy = true;
      d.magazyn.forEach((p) => {
        const x = DAWNE.find((y) => y[0] === p.nazwa && y[1] === p.notatki);
        if (x) { p.nazwa = x[2] || x[0]; p.notatki = nowe[p.nazwa]; }
      });
    });
  }

  /* Raz: lista startowa wpisywała kiedyś ilości sama. Te liczby znikają, wpisane ręcznie zostają. */
  function wyczyscPotrzeby() {
    usunZbedne();
    poprawOpisy();
    const db = S().stan();
    if (db.ustawienia.magazynPotrzeby) return;
    /* wielkość turnieju, z której lista powstała: ta, do której pasuje najwięcej wierszy */
    const klucz = (n, u, ile) => [n, u, ile].join('|'), wiersze = db.magazyn.map((p) => klucz(p.nazwa, p.notatki, Number(p.stanMin)));
    let auto = new Set(), najwiecej = 0;
    if (wiersze.length) for (let boiska = 1; boiska <= 8; boiska++) for (let dni = 1; dni <= 4; dni++) for (let druzyny = 1; druzyny <= 64; druzyny++) [12, 15, 18].forEach((zawodnicy) => {
      const l = new Set();
      listaStartowa({ druzyny, zawodnicy, dni, boiska }).forEach((g) => g.pozycje.forEach((p) => l.add(klucz(p.nazwa, p.skad, p.ile))));
      const ile = wiersze.filter((x) => l.has(x)).length;
      if (ile > najwiecej) { najwiecej = ile; auto = l; }
    });
    S().zmien((d) => {
      d.ustawienia.magazynPotrzeby = true;
      d.magazyn.forEach((p) => { if (auto.has(klucz(p.nazwa, p.notatki, Number(p.stanMin)))) p.stanMin = null; });
    });
  }

  /* ---------- ile potrzeba (jev.py: liczy model z bloku Model AI, rachunek sprawdza JEV) ----------
     Guzik na górze sprawdza całą listę. Inna ilość pokazuje się pod nazwą pozycji
     razem z powodem i jednym kliknięciem wchodzi do „potrzeba”. */
  const oceny = {};             // id pozycji -> {ile, powod, klucz} albo {stan: 'liczy'}
  let blad = '';

  const opisPozycji = (p) => [p.nazwa, p.jednostka, p.notatki].join('|');
  const ocena = (p) => { const o = oceny[p.id]; return o && (o.stan || o.klucz === opisPozycji(p)) ? o : null; };
  const inne = () => S().stan().magazyn.filter((p) => { const o = ocena(p); return o && !o.stan && o.ile !== potrzeba(p); });
  const potrzeba = (p) => S().potrzeba(p), opisana = (p) => !!String(p.notatki || '').trim();
  const zgodne = (p) => oceny[p.id].jev >= 0.7;

  function sprawdz(lista) {
    const nazwane = lista.filter((p) => String(p.nazwa || '').trim()), l = nazwane.filter((p) => opisana(p) && !(oceny[p.id] || {}).stan), bez = nazwane.filter((p) => !opisana(p));
    const doOpisu = bez.length ? 'Dopisz, ile i dla kogo: ' + bez.slice(0, 3).map((p) => p.nazwa).join(', ') + (bez.length > 3 ? ' i ' + (bez.length - 3) + ' inne' : '') + '.' : '';
    if (!l.length) { if (bez.length) { blad = doOpisu; S().odswiez(); } return; }
    const t = S().aktywnyTurniej();
    if (!t) { U().toast('Najpierw dodaj turniej.'); return; }
    const w = zTurnieju(), wiem = (k) => w.brak.indexOf(k) === -1 ? w[k] : undefined;
    l.forEach((p) => { oceny[p.id] = { stan: 'liczy' }; });
    blad = ''; S().odswiez();
    fetch('/api/magazyn-ilosci', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      turniej: { nazwa: t.nazwa, rocznik: t.rocznik, format: t.format, miejsce: t.miejsce, druzyny: wiem('druzyny'), zawodnicyRazem: w.razem, zawodnikowWDruzynie: w.razem ? undefined : w.zawodnicy,
        dni: wiem('dni'), boiska: wiem('boiska'), partnerzy: PC.widoki.partnerzy.wszyscy(t.id).length || undefined, mecze: S().stan().mecze.filter((m) => m.turniejId === t.id).length || undefined },
      pozycje: l.map((p) => ({ id: p.id, nazwa: p.nazwa, potrzeba: potrzeba(p), jednostka: p.jednostka, uwagi: p.notatki })) }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Nie udało się sprawdzić ilości.');
        l.forEach((p) => { const o = d.pozycje[p.id]; if (o) oceny[p.id] = Object.assign({ klucz: opisPozycji(p) }, o); });
        blad = d.uwaga || (w.brak.length ? 'Do policzenia wszystkiego brakuje: ' + w.brak.map((k) => ({ druzyny: 'liczby drużyn', boiska: 'liczby boisk', dni: 'terminu' })[k]).join(', ') + '.' : '');
        blad = [blad, doOpisu].filter(Boolean).join(' ');
        if (!inne().length && !blad) U().toast('Wpisane ilości wystarczą.');
      })
      .catch((e) => { blad = e.message; })
      .then(() => {
        l.forEach((p) => { if ((oceny[p.id] || {}).stan) delete oceny[p.id]; });
        S().odswiez();
      });
  }

  function przyjmij(lista) {
    S().zmien((db) => db.magazyn.forEach((p) => { if (lista.some((x) => x.id === p.id)) p.stanMin = oceny[p.id].ile; }));
  }

  /* ---------- grupy i pozycje ---------- */

  function grupy() {
    const db = S().stan(), l = (db.ustawienia.magazynGrupy || []).slice();
    db.magazyn.forEach((p) => { const k = p.kategoria || INNE; if (l.indexOf(k) === -1) l.push(k); });
    return l;
  }

  const pozycje = (g) => S().stan().magazyn.filter((p) => (p.kategoria || INNE) === g);
  const brakuje = (p) => Math.max(0, potrzeba(p) - Number(p.stan || 0));

  function nowa() {
    const g = grupy();
    const rek = rekord({}, g[g.length - 1] || INNE);
    U().fokusNa('magazyn', rek.id, 'nazwa');
    S().zmien((db) => db.magazyn.push(rek));
  }

  function usunPozycje(id) {
    const db = S().stan(), i = db.magazyn.findIndex((p) => p.id === id);
    if (i === -1) return;
    const p = db.magazyn[i];
    if (!String(p.nazwa || '').trim()) { S().usun('magazyn', id); return; }
    U().potwierdz('Usunąć pozycję?', '„' + p.nazwa + '” zniknie z listy.', () => S().usun('magazyn', id), 'Usuń');
  }

  function zmienGrupe(stara, nazwa) {
    const n = String(nazwa || '').trim();
    if (!n || n === stara) { S().odswiez(); return; }
    const l = grupy().map((g) => g === stara ? n : g);
    S().zmien((db) => {
      db.ustawienia.magazynGrupy = l.filter((g, i) => l.indexOf(g) === i);
      db.magazyn.forEach((p) => { if ((p.kategoria || INNE) === stara) p.kategoria = n; });
    });
  }

  function usunGrupe(g) {
    const ile = pozycje(g).length, l = grupy().filter((x) => x !== g);
    const zrob = () => S().zmien((db) => {
      db.ustawienia.magazynGrupy = l;
      db.magazyn = db.magazyn.filter((p) => (p.kategoria || INNE) !== g);
    });
    if (!ile) zrob();
    else U().potwierdz('Usunąć grupę?', '„' + g + '” zniknie razem z pozycjami: ' + ile + '.', zrob, 'Usuń');
  }

  /* kolejność z ekranu po przeciągnięciu */
  function zapiszUklad(box) {
    const l = [], miejsce = {};
    let n = 0;
    box.querySelectorAll('[data-mg-grupa]').forEach((g) => {
      const nazwa = g.getAttribute('data-mg-grupa');
      l.push(nazwa);
      g.querySelectorAll('[data-mg-poz]').forEach((p) => { miejsce[p.getAttribute('data-mg-poz')] = { g: nazwa, n: n++ }; });
    });
    S().zmien((db) => {
      db.ustawienia.magazynGrupy = l;
      db.magazyn.forEach((p) => { if (miejsce[p.id]) p.kategoria = miejsce[p.id].g; });
      db.magazyn.sort((a, b) => (miejsce[a.id] || { n: 1e6 }).n - (miejsce[b.id] || { n: 1e6 }).n);
    });
  }

  function doZamowienia(p) {
    S().dodaj('zamowienia', {
      nazwa: p.nazwa,
      pozycjaId: p.id,
      ilosc: Math.max(1, potrzeba(p) - Number(p.stan || 0)),
      dostawca: p.dostawca || '',
      status: 'Do zamówienia',
      terminNa: '',
      koszt: p.cenaJedn ? Number(p.cenaJedn) * Math.max(1, potrzeba(p) - Number(p.stan || 0)) : null,
      notatki: 'Utworzone z magazynu (stan ' + (p.stan || 0) + (potrzeba(p) ? ', potrzeba ' + potrzeba(p) : '') + ')'
    });
    U().toast('Dodano do listy zamówień.');
  }

  /* ---------- widok ---------- */

  function render(root) {
    wyczyscPotrzeby();
    wstawStartowa();
    const u = U(), s = S(), poprawki = inne(), pewne = poprawki.filter(zgodne), liczy = Object.keys(oceny).some((k) => oceny[k].stan), wpisane = s.stan().magazyn.some((p) => potrzeba(p) > 0), braki = s.pozycjeDoZamowienia().length;
    const wZamowieniach = s.stan().zamowienia.filter((z) => z.status === 'Do zamówienia' || z.status === 'Zamówione').length;
    const zamawiane = new Set(s.stan().zamowienia.filter((z) => z.status === 'Do zamówienia' || z.status === 'Zamówione').map((z) => z.pozycjaId));
    const kom = (p, pole, opcje) => u.komorka(Object.assign({ kol: 'magazyn', id: p.id, pole: pole, wartosc: p[pole] }, opcje || {}));

    root.innerHTML = '<div class="filtry">' +
      (braki ? u.znacznik('Brakuje: ' + braki, 'bursztyn') : wpisane ? u.znacznik('Wszystko jest', 'zielony') : '') +
      '<span class="rozpychacz"></span>' +
      (blad ? '<span class="profil__blad">' + u.esc(blad) + '</span>' : '') +
      (pewne.length ? '<button class="btn" id="mg-przyjmij">Wpisz proponowane ilości (' + pewne.length + ')</button>' : '') +
      '<button class="btn" id="mg-sprawdz"' + (liczy ? ' disabled' : '') + '>' + (liczy ? 'Sprawdzam…' : 'Sprawdź zapotrzebowanie') + '</button>' +
      '<a class="btn" href="#/zamowienia">Lista zamówień' + (wZamowieniach ? ' (' + wZamowieniach + ')' : '') + '</a>' +
      '<button class="btn" id="csv">Eksport CSV</button>' +
      '<button class="btn btn--glowny" id="mg-grupa">+ Grupa</button></div>' +
      '<div class="mg">' + grupy().map((g) => '<section class="karta mg__grupa" data-mg-grupa="' + u.esc(g) + '">' +
        '<div class="mg__nag"><span class="mg__uchwyt" data-mg-chwyt="grupa" title="Przeciągnij grupę">⠿</span>' +
        '<input class="kom mg__tytul" data-mg-nazwa value="' + u.esc(g) + '" aria-label="Nazwa grupy">' +
        '<span class="mg__kol">jest</span><span class="mg__kol">potrzeba</span><span></span>' +
        '<button class="ikonka" data-mg-usun-grupe title="Usuń grupę">✕</button></div>' +
        '<div class="mg__lista">' + pozycje(g).map((p) => {
          const b = brakuje(p);
          return '<div class="mg__poz' + (b ? ' mg__poz--brak' : '') + '" data-mg-poz="' + p.id + '">' +
            '<span class="mg__uchwyt" data-mg-chwyt="poz" title="Przeciągnij">⠿</span>' +
            '<div class="mg__co">' + kom(p, 'nazwa', { placeholder: 'nazwa pozycji', klasa: 'mg__nazwa' }) + kom(p, 'notatki', { placeholder: 'ile i dla kogo', klasa: 'mg__uwagi' }) +
            (poprawki.indexOf(p) !== -1 ? '<span class="mg__powod"><button class="btn btn--maly" data-mg-wpisz="' + p.id + '">Wpisz ' + u.liczba(oceny[p.id].ile) + '</button> ' + u.esc(oceny[p.id].powod) + (oceny[p.id].jev === undefined ? '' : zgodne(p) ? ' <b class="mg__jev">JEV ✓</b>' : ' <b class="mg__jev mg__jev--nie">JEV: sprawdź</b>') + '</span>' : '') + '</div>' +
            kom(p, 'stan', { typ: 'number', min: 0, klasa: 'mg__ile' }) + (opisana(p) ? kom(p, 'stanMin', { typ: 'number', min: 0, klasa: 'mg__ile', wartosc: p.stanMin || '' }) : '<button class="mg__ile mg__ile--brak" data-mg-opisz="' + p.id + '" title="Najpierw wpisz, ile i dla kogo" aria-label="Najpierw wpisz, ile i dla kogo">?</button>') +
            kom(p, 'jednostka', { placeholder: 'szt.', klasa: 'mg__jedn' }) +
            '<span class="mg__akcje">' + ((b || !potrzeba(p)) && !zamawiane.has(p.id) ? '<button class="ikonka" data-mg-zam="' + p.id + '" title="Dodaj do zamówień">🛒</button>' : '') +
            '<button class="ikonka" data-mg-usun="' + p.id + '" title="Usuń pozycję">✕</button></span></div>';
        }).join('') + '</div>' +
        '<input class="mg__nowa" data-mg-dopisz placeholder="+ dopisz pozycję i naciśnij Enter" aria-label="Nowa pozycja w grupie ' + u.esc(g) + '"></section>').join('') + '</div>';

    const box = root.querySelector('.mg'), grupaOd = (el) => el.closest('[data-mg-grupa]').getAttribute('data-mg-grupa');
    u.podepnijKomorki(box);
    root.querySelector('#csv').onclick = eksportCSV;
    root.querySelector('#mg-sprawdz').onclick = () => sprawdz(s.stan().magazyn);
    if (pewne.length) root.querySelector('#mg-przyjmij').onclick = () => przyjmij(pewne);
    box.querySelectorAll('[data-mg-opisz]').forEach((el) => { el.onclick = () => el.closest('.mg__poz').querySelector('.mg__uwagi').focus(); });
    /* po wpisaniu opisu od razu otwiera się „potrzeba” */
    box.querySelectorAll('.mg__uwagi').forEach((el) => { const byl = !!el.value.trim(); el.addEventListener('change', () => { if (!!el.value.trim() !== byl) setTimeout(() => { const id = el.getAttribute('data-id'); s.odswiez(); const n = document.querySelector('[data-mg-poz="' + id + '"] [data-pole=stanMin]'); if (n) n.focus(); }, 0); }); });
    box.querySelectorAll('[data-mg-wpisz]').forEach((el) => { el.onclick = () => przyjmij([s.znajdz('magazyn', el.getAttribute('data-mg-wpisz'))]); });
    root.querySelector('#mg-grupa').onclick = () => {
      const l = grupy();
      let n = 'Nowa grupa', i = 2;
      while (l.indexOf(n) !== -1) n = 'Nowa grupa ' + i++;
      s.zmien((db) => { db.ustawienia.magazynGrupy = l.concat(n); });
      const pola = document.querySelectorAll('[data-mg-nazwa]'), el = pola[pola.length - 1];
      if (el) { el.focus(); el.select(); el.scrollIntoView({ block: 'center' }); }
    };
    box.querySelectorAll('[data-mg-nazwa]').forEach((el) => {
      el.onfocus = null;
      el.onchange = () => zmienGrupe(grupaOd(el), el.value);
    });
    box.querySelectorAll('[data-mg-usun-grupe]').forEach((el) => { el.onclick = () => usunGrupe(grupaOd(el)); });
    box.querySelectorAll('[data-mg-usun]').forEach((el) => { el.onclick = () => usunPozycje(el.getAttribute('data-mg-usun')); });
    box.querySelectorAll('[data-mg-zam]').forEach((el) => { el.onclick = () => doZamowienia(s.znajdz('magazyn', el.getAttribute('data-mg-zam'))); });
    box.querySelectorAll('[data-mg-dopisz]').forEach((el) => {
      const dopisz = (zostan) => {
        const nazwa = el.value.trim(), g = grupaOd(el);
        if (!nazwa) return;
        el.value = '';
        s.zmien((db) => db.magazyn.push(rekord({ nazwa: nazwa }, g)));
        if (!zostan) return;
        const pole = Array.from(document.querySelectorAll('[data-mg-dopisz]')).find((x) => grupaOd(x) === g);
        if (pole) pole.focus();
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); dopisz(true); } };
      el.onchange = () => dopisz(false);
    });
    podepnijPrzeciaganie(box);
  }

  /* Przeciąganie myszą albo palcem: element od razu staje w nowym miejscu, zapis po puszczeniu. */
  function podepnijPrzeciaganie(box) {
    box.querySelectorAll('[data-mg-chwyt]').forEach((uchwyt) => {
      uchwyt.onpointerdown = (e) => {
        if (e.button) return;
        e.preventDefault();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        const cala = uchwyt.getAttribute('data-mg-chwyt') === 'grupa';
        const co = uchwyt.closest(cala ? '[data-mg-grupa]' : '[data-mg-poz]');
        let ruszone = false;
        co.classList.add('mg--niesie');
        /* nasłuch na dokumencie: przestawiany element gubi przechwycony wskaźnik */
        const ruch = (m) => {
          if (m.pointerId !== e.pointerId) return;
          if (m.clientY < 70) window.scrollBy(0, -14); else if (m.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
          const pod = document.elementFromPoint(m.clientX, m.clientY);
          if (!pod || !box.contains(pod) || co.contains(pod)) return;
          const g = pod.closest('[data-mg-grupa]');
          if (!g) return;
          if (cala) {
            const przed = co.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_PRECEDING;
            box.insertBefore(co, przed ? g : g.nextSibling);
          } else {
            const p = pod.closest('[data-mg-poz]');
            if (p) { const r = p.getBoundingClientRect(); p.parentNode.insertBefore(co, m.clientY < r.top + r.height / 2 ? p : p.nextSibling); }
            else if (co.parentNode !== g.querySelector('.mg__lista')) g.querySelector('.mg__lista').appendChild(co);
          }
          ruszone = true;
        };
        const koniec = () => {
          document.removeEventListener('pointermove', ruch);
          document.removeEventListener('pointerup', koniec);
          document.removeEventListener('pointercancel', koniec);
          co.classList.remove('mg--niesie');
          if (ruszone) zapiszUklad(box);
        };
        document.addEventListener('pointermove', ruch);
        document.addEventListener('pointerup', koniec);
        document.addEventListener('pointercancel', koniec);
      };
    });
  }

  function eksportCSV() {
    const u = U(), wiersze = [];
    grupy().forEach((g) => pozycje(g).forEach((p) => wiersze.push([g, p.nazwa || '', p.jednostka || '', p.stan || 0, potrzeba(p) || '', potrzeba(p) ? brakuje(p) : '', p.notatki || ''])));
    u.pobierz('magazyn-' + u.iso(new Date()) + '.csv', u.csv(['Grupa', 'Pozycja', 'Jednostka', 'Jest', 'Potrzeba', 'Brakuje', 'Uwagi'], wiersze), 'text/csv');
    u.toast('Pobrano zestawienie magazynu.');
  }

  return { tytul: 'Magazyn', podtytul: 'Co jest, a czego brakuje na turniej', render, nowa, doZamowienia, wyczyscPotrzeby };
})();

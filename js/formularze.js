/* Formularze zgłoszeniowe: podzakładka w Zapisach. Układasz pytania, panel tworzy z nich formularz w Google (formularze.py),
   a odpowiedzi trenerów wpadają do listy zespołów. Formularz należy do turnieju:
   {id, turniejId, rodzaj, tytul, opis, pola: [{id, kod, etykieta, typ, wymagane, opcje, item}], google: {id, link, edycja},
    zmieniony, zamkniety, odpowiedzi: [{id, kiedy, dane, sprawdz}]}.
   `kod` mówi, dokąd trafia odpowiedź. Pytania dopisane przez organizatora kodu nie mają i zostają w tabeli odpowiedzi. */

window.PC = window.PC || {};

PC.formularze = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const TYPY = [['tekst', 'Krótka odpowiedź'], ['akapit', 'Dłuższa odpowiedź'], ['liczba', 'Liczba'], ['email', 'Adres e-mail'], ['telefon', 'Telefon'],
    ['wybor', 'Jedna z listy'], ['wiele', 'Kilka z listy'], ['lista', 'Lista rozwijana'], ['data', 'Data'], ['zgoda', 'Zgoda']];
  const RODZAJE = { rejestracyjny: 'Rejestracyjny', ilosciowy: 'Ilościowy', inny: 'Własny' };
  const LINK = { rejestracyjny: 'linkRejestracji', ilosciowy: 'linkFormularza' };
  const zOpcjami = (p) => ['wybor', 'wiele', 'lista'].indexOf(p.typ) > -1;

  let wybrany = '';           // id otwartego formularza
  let konto = null;           // {polaczone, konto}; null = jeszcze nie wiadomo
  let trwa = '';              // id formularza, który właśnie idzie do Google
  const sprawdzone = {};      // id formularza -> kiedy ostatnio pytaliśmy o odpowiedzi

  function zapytaj(tresc) {
    return fetch('/api/formularze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc || {}) })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Formularze Google nie odpowiadają.');
        if (d.polaczone !== undefined) konto = d;
        return d;
      });
  }

  const daj = (id) => (S().stan().formularze || []).find((f) => f.id === id);
  const turnieju = (id) => (S().stan().formularze || []).filter((f) => f.turniejId === id);

  /* ---------- wzory ---------- */

  function pytaniePobytu() { return { id: U().uid('pyt'), kod: 'przyjazd', etykieta: 'Forma uczestnictwa', typ: 'wybor', wymagane: true, opcje: ['Bez noclegu', 'Od piątku', 'Od soboty'], item: '' }; }

  function wzor(t, rodzaj) {
    const u = U();
    const p = (kod, etykieta, typ, wymagane, opcje) => ({ id: u.uid('pyt'), kod, etykieta, typ: typ || 'tekst', wymagane: !!wymagane, opcje: opcje || [], item: '' });
    const noce = PC.dni.nocuje(t);
    const pola = rodzaj === 'rejestracyjny' ? [p('klub', 'Nazwa zespołu', 'tekst', true), p('miejscowosc', 'Miejscowość klubu', 'tekst', true), p('trener', 'Imię i nazwisko trenera', 'tekst', true), p('email', 'Adres e-mail', 'email', true),
      p('telefon', 'Numer telefonu', 'telefon', true)].concat(noce ? [pytaniePobytu()] : [],
      [p('liczbaZawodnikow', 'Liczba zawodników', 'liczba', true), p('liczbaSztabu', 'Liczba osób ze sztabu', 'liczba', true), p('faktura', 'Czy wystawić fakturę?', 'wybor', true, ['Tak', 'Nie']),
        p('daneFaktury', 'Dane do faktury', 'akapit'), p('notatki', 'Uwagi', 'akapit')])
      : rodzaj === 'ilosciowy' ? [p('klub', 'Nazwa zespołu', 'tekst', true), p('email', 'Adres e-mail', 'email', true), p('liczbaZawodnikow', 'Liczba zawodników', 'liczba', true),
        p('liczbaSztabu', 'Liczba osób ze sztabu', 'liczba', true), p('kierowca', 'Czy przyjeżdża z Wami kierowca?', 'wybor', true, ['Tak', 'Nie']), p('zawodnicy', 'Lista zawodników: imię i nazwisko, numer na koszulce, każdy w osobnym wierszu', 'akapit'), p('notatki', 'Uwagi', 'akapit')]
        : [p('', 'Nazwa zespołu', 'tekst', true)];
    return { turniejId: t.id, rodzaj, tytul: { rejestracyjny: 'Zgłoszenie: ', ilosciowy: 'Liczba osób: ', inny: 'Ankieta: ' }[rodzaj] + (t.nazwa || 'turniej'),
      opis: [u.fmtZakres(t.dataOd, t.dataDo), t.miejsce].filter(Boolean).join(', '), pola, google: null, zmieniony: true, zamkniety: false, odpowiedzi: [] };
  }

  /* ---------- odpowiedzi ---------- */

  /* Odpowiedź z Google w układzie, który zna lista zespołów. Czego nie było w formularzu, zostaje puste i nic nie kasuje. */
  function wiersz(f, o) {
    const v = {};
    f.pola.forEach((p) => { if (p.kod && p.item) v[p.kod] = String(o.dane[p.item] || '').trim(); });
    const liczba = (x) => { const m = /\d+/.exec(x || ''); return m ? Number(m[0]) : null; };
    return { klub: v.klub || '', miejscowosc: v.miejscowosc || '', email: v.email || '', trener: v.trener || '', telefon: v.telefon || '', grupa: '', notatki: v.notatki || '',
      przyjazd: ['Bez noclegu', 'Od piątku', 'Od soboty'].indexOf(v.przyjazd) > -1 ? v.przyjazd : '',
      liczbaZawodnikow: liczba(v.liczbaZawodnikow), liczbaSztabu: liczba(v.liczbaSztabu), kierowca: v.kierowca ? /^tak/i.test(v.kierowca) : null,
      zawodnicy: PC.zawodnicy.parsuj(v.zawodnicy),
      daneFaktury: /^nie/i.test(v.faktura || '') ? '' : v.daneFaktury || '' };
  }

  /* Pewne zgłoszenia wchodzą same. Pytamy, gdy nazwa tylko przypomina zespół z listy, gdy ten sam trener zgłasza drugą drużynę
     i gdy formularz ilościowy przyszedł od kogoś, kogo na liście nie ma. */
  function przyjmij(f, nowe) {
    const s = S(), u = U(), z = PC.widoki.zespoly;
    let ile = 0;
    nowe.forEach((o) => {
      if (f.odpowiedzi.some((x) => x.id === o.id)) return;
      f.odpowiedzi.push(o); ile++;
      if (f.rodzaj === 'inny') return;
      const w = wiersz(f, o), d = z.dopasuj(w, s.zespolyTurnieju(f.turniejId)), il = f.rodzaj === 'ilosciowy';
      const inna = d.zespol && u.klucz(d.zespol.klub) !== u.klucz(w.klub);
      const pewne = !w.klub ? false : d.zespol ? d.pewne && !(inna && !il && d.zespol.deklaracjaPoczatkowa) : !il && !s.zespolyTurnieju(f.turniejId).some((x) => podobne(x.klub, w.klub));
      if (pewne) z.uzupelnij(s.stan(), [{ wiersz: w, zespol: d.zespol }], il, f.turniejId);
      else o.sprawdz = true;
    });
    return ile;
  }
  const podobne = (a, b) => { const x = U().klucz(a), y = U().klucz(b); return !!x && !!y && (x.indexOf(y) > -1 || y.indexOf(x) > -1); };

  function pobierz(id, cicho) {
    const f = daj(id);
    if (!f || !f.google) return Promise.resolve();
    sprawdzone[id] = Date.now();
    return zapytaj({ akcja: 'odpowiedzi', id: f.google.id, znane: f.odpowiedzi.map((o) => o.id) }).then((d) => {
      const teraz = daj(id);                 /* w międzyczasie formularz mógł zniknąć razem z turniejem */
      if (!teraz) return;
      const ile = przyjmij(teraz, d.odpowiedzi);
      if (ile) { S().zapisz(); odswiezGdyMozna(); }
      if (ile || !cicho) U().toast(ile ? 'Nowe zgłoszenia: ' + ile + '.' : 'Nie ma nowych zgłoszeń.');
    }).catch((e) => { if (!cicho) U().toast(e.message, 'blad'); });
  }

  /* Przerysowanie zabiera kursor, więc czeka, aż skończysz pisać. */
  function odswiezGdyMozna() {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || document.querySelector('.is-niesiony')) { setTimeout(odswiezGdyMozna, 700); return; }
    S().odswiez();
  }

  /* Po wejściu w Zapisy: odpowiedzi do turniejów, które jeszcze trwają, najwyżej raz na trzy minuty. */
  function pobierzWTle() {
    const s = S(), dzis = U().iso(U().dzis());
    const lista = (s.stan().formularze || []).filter((f) => {
      const t = f.google && !f.zamkniety && s.znajdz('turnieje', f.turniejId);
      return t && (t.dataDo || t.dataOd || dzis) >= dzis && Date.now() - (sprawdzone[f.id] || 0) > 180000;
    });
    if (!lista.length) return;
    lista.forEach((f) => { sprawdzone[f.id] = Date.now(); });
    (konto ? Promise.resolve(konto) : zapytaj()).then((k) => k.polaczone && lista.reduce((p, f) => p.then(() => pobierz(f.id, true)), Promise.resolve())).catch(() => {});
  }

  /* ---------- zapis w Google ---------- */

  function utworz(id, root, turniejId) {
    const f = daj(id), u = U();
    if (!f || trwa) return;
    const puste = f.pola.find((p) => !p.etykieta.trim()), bezOpcji = f.pola.find((p) => zOpcjami(p) && !p.opcje.some((o) => o.trim()));
    if (!f.tytul.trim()) { u.toast('Wpisz tytuł formularza.', 'blad'); return; }
    if (!f.pola.length) { u.toast('Dodaj co najmniej jedno pytanie.', 'blad'); return; }
    if (puste) { u.toast('Jedno z pytań nie ma treści.', 'blad'); return; }
    if (bezOpcji) { u.toast('Pytanie „' + bezOpcji.etykieta + '” nie ma odpowiedzi do wyboru.', 'blad'); return; }
    const wyslane = JSON.stringify([f.tytul, f.opis, f.pola]), nowy = !f.google;
    trwa = id; rysuj(root, turniejId);
    zapytaj({ akcja: 'zapisz', id: f.google ? f.google.id : '', tytul: f.tytul, opis: f.opis, pola: f.pola }).then((d) => {
      const x = daj(id);
      if (!x) return;
      const bezZmian = JSON.stringify([x.tytul, x.opis, x.pola]) === wyslane;
      x.pola.forEach((p) => { if (d.pola[p.id]) p.item = d.pola[p.id]; });
      x.google = { id: d.id, link: d.link, edycja: d.edycja };
      x.zmieniony = !bezZmian;
      const t = LINK[x.rodzaj] && S().znajdz('turnieje', x.turniejId);
      if (t) t[LINK[x.rodzaj]] = d.link;
      S().zapisz();
      u.toast(nowy ? 'Formularz gotowy.' : 'Zmiany zapisane w formularzu.');
    }).catch((e) => u.toast(e.message, 'blad')).then(() => { trwa = ''; if (root.isConnected) odswiezGdyMozna(); });
  }

  /* ---------- widok ---------- */

  function podgladHTML(f) {
    const u = U(), pole = (p) => {
      if (zOpcjami(p) && p.typ !== 'lista') return p.opcje.filter(Boolean).map((o) => '<span class="fz-op"><i class="' + (p.typ === 'wiele' ? 'kw' : '') + '"></i>' + u.esc(o) + '</span>').join('');
      if (p.typ === 'zgoda') return '<span class="fz-op"><i class="kw"></i>Tak</span>';
      return '<span class="fz-linia' + (p.typ === 'akapit' ? ' fz-linia--duza' : '') + '">' + (p.typ === 'lista' ? 'Wybierz ▾' : p.typ === 'data' ? 'dd.mm.rrrr' : '') + '</span>';
    };
    return '<div class="fz-kartka fz-kartka--gora"><h3>' + u.esc(f.tytul) + '</h3>' + (f.opis ? '<p>' + u.esc(f.opis) + '</p>' : '') + '</div>' +
      f.pola.map((p) => '<div class="fz-kartka"><strong>' + u.esc(p.etykieta || '…') + (p.wymagane ? ' <em>*</em>' : '') + '</strong>' + pole(p) + '</div>').join('');
  }

  function pytanieHTML(p) {
    const u = U();
    return '<div class="fz-pyt" data-fz-pyt="' + p.id + '"><span class="ng__uchwyt" data-fz-chwyt tabindex="0" role="button" aria-label="Zmień kolejność" title="Przeciągnij">⠿</span>' +
      '<input class="pole-inline fz-tresc" data-fz="etykieta" aria-label="Treść pytania" placeholder="Treść pytania" value="' + u.esc(p.etykieta) + '">' +
      '<select class="pole-inline" data-fz="typ" aria-label="Rodzaj odpowiedzi">' + TYPY.map((t) => '<option value="' + t[0] + '"' + (t[0] === p.typ ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select>' +
      '<label class="fz-wym"><input type="checkbox" data-fz="wymagane"' + (p.wymagane ? ' checked' : '') + '> Wymagane</label>' +
      '<button class="ikonka" data-fz-usun title="Usuń pytanie" aria-label="Usuń pytanie">✕</button>' +
      (zOpcjami(p) ? '<div class="fz-opcje">' + p.opcje.map((o, i) => '<span><input class="pole-inline" data-fz-op="' + i + '" aria-label="Odpowiedź" value="' + u.esc(o) + '">' +
        '<button class="ikonka" data-fz-op-usun="' + i + '" title="Usuń odpowiedź" aria-label="Usuń odpowiedź">✕</button></span>').join('') +
        '<button class="btn btn--maly" data-fz-op-nowa>+ Odpowiedź</button></div>' : '') + '</div>';
  }

  function odpowiedziHTML(f) {
    const u = U(), s = S();
    if (!f.google) return '';
    const czekaja = f.odpowiedzi.filter((o) => o.sprawdz), zesp = s.zespolyTurnieju(f.turniejId);
    let h = '<div class="karta"><div class="karta__naglowek"><h2>Odpowiedzi (' + f.odpowiedzi.length + ')</h2><button class="btn btn--maly" id="fz-pobierz">Pobierz odpowiedzi</button></div>';
    if (czekaja.length) h += '<div class="fz-spr">' + czekaja.map((o) => {
      const w = wiersz(f, o), x = PC.widoki.zespoly.dopasuj(w, zesp).zespol,
        d = x && w.klub && f.rodzaj !== 'ilosciowy' && x.deklaracjaPoczatkowa && u.klucz(x.klub) !== u.klucz(w.klub) ? null : x;   /* zgłoszony już zespół pod inną nazwą to raczej druga drużyna */
      return '<div data-fz-odp="' + u.esc(o.id) + '"><strong>' + u.esc(w.klub || w.email || 'Bez nazwy') + '</strong><select class="pole-inline" aria-label="Zespół">' + (w.klub ? '<option value="">Nowy zespół</option>' : '') +
        zesp.map((z) => '<option value="' + z.id + '"' + (d && d.id === z.id ? ' selected' : '') + '>To jest: ' + u.esc(z.klub) + '</option>').join('') +
        '</select><button class="btn btn--maly btn--glowny" data-fz-tak' + (!w.klub && !zesp.length ? ' disabled' : '') + '>Zatwierdź</button><button class="btn btn--maly btn--cichy" data-fz-nie>Pomiń</button></div>';
    }).join('') + '</div>';
    if (f.odpowiedzi.length) h += '<div class="tabela-otoczka"><table class="tabela"><thead><tr><th>Data</th>' + f.pola.map((p) => '<th>' + u.esc(p.etykieta) + '</th>').join('') + '</tr></thead><tbody>' +
      f.odpowiedzi.slice().sort((a, b) => String(b.kiedy).localeCompare(String(a.kiedy))).map((o) => '<tr><td>' + u.fmtData(u.iso(new Date(o.kiedy))) + '</td>' +
        f.pola.map((p) => '<td>' + u.esc(o.dane[p.item] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    else h += u.pusto('Nie ma jeszcze odpowiedzi.');
    return h + '</div>';
  }

  function rysuj(root, turniejId) {
    const u = U(), s = S(), t = s.znajdz('turnieje', turniejId);
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    if (!konto) zapytaj().then(() => { if (root.isConnected) rysuj(root, turniejId); }).catch(() => {});
    const lista = turnieju(t.id), f = lista.find((x) => x.id === wybrany) || lista[0];
    const dodaj = Object.keys(RODZAJE).filter((r) => r === 'inny' || !lista.some((x) => x.rodzaj === r));
    const dodajHTML = dodaj.map((r) => '<button class="btn' + (lista.length ? ' btn--maly' : r === 'rejestracyjny' ? ' btn--glowny' : '') + '" data-fz-nowy="' + r + '">+ ' + RODZAJE[r] + '</button>').join(' ');
    if (!f) root.innerHTML = '<div class="karta">' + u.pusto('Wybierz formularz dla trenerów.', dodajHTML) + '</div>';
    else {
      wybrany = f.id;
      const g = f.google, zajety = trwa === f.id;
      root.innerHTML = '<div class="fz-lista">' + lista.map((x) => '<button class="btn btn--maly' + (x === f ? ' is-wybrany' : '') + '" data-fz-otworz="' + x.id + '">' +
          u.esc(x.rodzaj === 'inny' ? x.tytul : RODZAJE[x.rodzaj]) + (x.odpowiedzi.some((o) => o.sprawdz) ? ' <i class="kropka kropka--pilne"></i>' : '') + '</button>').join('') + '<span class="rozpychacz"></span>' + dodajHTML + '</div>' +
        '<div class="karta fz-pas">' + (g ? '<input class="pole-inline" readonly aria-label="Link dla trenerów" value="' + u.esc(g.link) + '"><button class="btn" id="fz-kopiuj">Kopiuj link</button>' +
          '<a class="btn" href="' + u.esc(g.link) + '" target="_blank" rel="noopener">Otwórz</a><button class="btn" id="fz-przyjmuj">' + (f.zamkniety ? 'Wznów zapisy' : 'Zakończ zapisy') + '</button>' : '') +
          (konto && !konto.polaczone ? '<a class="btn btn--glowny" href="#/ustawienia?karta=formularze">Połącz Formularze Google</a>'
            : '<button class="btn btn--glowny" id="fz-utworz"' + (zajety || (g && !f.zmieniony) ? ' disabled' : '') + '>' + (zajety ? 'Zapisuję…' : g ? 'Zapisz zmiany' : 'Utwórz formularz') + '</button>') +
          '<button class="ikonka" id="fz-usun" title="Usuń formularz" aria-label="Usuń formularz">✕</button></div>' +
        '<div class="fz"><div class="karta"><label class="fz-pole">Tytuł<input class="pole-inline" data-fz-f="tytul" value="' + u.esc(f.tytul) + '"></label>' +
          '<label class="fz-pole">Opis<textarea class="pole-inline" rows="2" data-fz-f="opis">' + u.esc(f.opis) + '</textarea></label>' +
          '<div id="fz-pytania">' + f.pola.map(pytanieHTML).join('') + '</div><button class="btn" id="fz-dodaj">+ Pytanie</button></div>' +
        '<div class="fz-podglad" data-bez-tlumaczenia>' + podgladHTML(f) + '</div></div>' + odpowiedziHTML(f);
    }
    podepnij(root, t, f);
  }

  function podepnij(root, t, f) {
    const u = U(), s = S(), el = (id) => root.querySelector('#' + id), od = () => rysuj(root, t.id);
    root.querySelectorAll('[data-fz-nowy]').forEach((b) => b.onclick = () => {
      const r = Object.assign({ id: u.uid('for') }, wzor(t, b.getAttribute('data-fz-nowy')));
      s.stan().formularze.push(r); wybrany = r.id; s.zapisz(); od();
    });
    if (!f) return;
    root.querySelectorAll('[data-fz-otworz]').forEach((b) => b.onclick = () => { wybrany = b.getAttribute('data-fz-otworz'); od(); });

    const zmiana = (przerysuj) => {
      f.zmieniony = true; s.zapisz();
      if (przerysuj) { od(); return; }
      root.querySelector('.fz-podglad').innerHTML = podgladHTML(f);
      const b = el('fz-utworz'); if (b && trwa !== f.id) b.disabled = false;
    };
    root.querySelectorAll('[data-fz-f]').forEach((x) => x.oninput = () => { f[x.getAttribute('data-fz-f')] = x.value; zmiana(); });
    root.querySelectorAll('[data-fz-pyt]').forEach((w) => {
      const p = f.pola.find((x) => x.id === w.getAttribute('data-fz-pyt')), q = (x) => w.querySelector(x);
      q('[data-fz=etykieta]').oninput = (e) => { p.etykieta = e.target.value; zmiana(); };
      q('[data-fz=wymagane]').onchange = (e) => { p.wymagane = e.target.checked; zmiana(); };
      q('[data-fz=typ]').onchange = (e) => {
        p.typ = e.target.value; p.item = '';       /* Google nie zmienia rodzaju pytania, więc powstanie nowe */
        if (zOpcjami(p) && !p.opcje.length) p.opcje = [''];
        zmiana(true);
      };
      const usun = () => { f.pola = f.pola.filter((x) => x !== p); zmiana(true); };
      q('[data-fz-usun]').onclick = () => p.item && f.odpowiedzi.some((o) => o.dane[p.item])
        ? u.potwierdz('Usunąć pytanie „' + p.etykieta + '”?', 'Zebrane odpowiedzi na to pytanie też znikną.', usun) : usun();
      w.querySelectorAll('[data-fz-op]').forEach((x) => { x.oninput = () => { p.opcje[Number(x.getAttribute('data-fz-op'))] = x.value; zmiana(); }; x.onkeydown = (e) => { if (e.key === 'Enter') q('[data-fz-op-nowa]').click(); }; });
      w.querySelectorAll('[data-fz-op-usun]').forEach((x) => x.onclick = () => { p.opcje.splice(Number(x.getAttribute('data-fz-op-usun')), 1); zmiana(true); });
      const n = q('[data-fz-op-nowa]');
      if (n) n.onclick = () => { p.opcje.push(''); zmiana(true); const l = root.querySelectorAll('[data-fz-pyt="' + p.id + '"] [data-fz-op]'); l[l.length - 1].focus(); };
    });
    u.przeciagaj(el('fz-pytania'), '[data-fz-pyt]', '[data-fz-chwyt]', (karty) => {
      const k = karty.map((x) => x.getAttribute('data-fz-pyt'));
      if (k.join() === f.pola.map((p) => p.id).join()) return;
      f.pola.sort((a, b) => k.indexOf(a.id) - k.indexOf(b.id)); zmiana();
    });
    el('fz-dodaj').onclick = () => {
      const p = { id: u.uid('pyt'), kod: '', etykieta: '', typ: 'tekst', wymagane: false, opcje: [], item: '' };
      f.pola.push(p); zmiana(true); root.querySelector('[data-fz-pyt="' + p.id + '"] .fz-tresc').focus();
    };

    if (el('fz-utworz')) el('fz-utworz').onclick = () => utworz(f.id, root, t.id);
    if (el('fz-kopiuj')) el('fz-kopiuj').onclick = () => u.kopiuj(f.google.link, 'Link skopiowany.');
    if (el('fz-przyjmuj')) el('fz-przyjmuj').onclick = (e) => {
      e.target.disabled = true;
      zapytaj({ akcja: 'przyjmuj', id: f.google.id, tak: f.zamkniety }).then(() => { f.zamkniety = !f.zamkniety; s.zapisz(); u.toast(f.zamkniety ? 'Zapisy zakończone.' : 'Zapisy znowu otwarte.'); })
        .catch((x) => u.toast(x.message, 'blad')).then(() => { if (root.isConnected) od(); });
    };
    el('fz-usun').onclick = () => {
      const usun = () => {
        const link = f.google && f.google.link, k = LINK[f.rodzaj];
        s.stan().formularze = s.stan().formularze.filter((x) => x.id !== f.id);
        if (k && link && t[k] === link) t[k] = '';
        s.zapisz(); od();
      };
      u.potwierdz('Usunąć formularz „' + f.tytul + '”?', f.google ? 'Zniknie z panelu razem z tabelą odpowiedzi. Zespoły na liście zostają, a formularz w Google usuwasz na swoim Dysku.' : '', usun);
    };
    if (el('fz-pobierz')) el('fz-pobierz').onclick = (e) => { e.target.disabled = true; pobierz(f.id).then(() => { if (e.target.isConnected) e.target.disabled = false; }); };
    root.querySelectorAll('[data-fz-odp]').forEach((w) => {
      const o = f.odpowiedzi.find((x) => x.id === w.getAttribute('data-fz-odp'));
      w.querySelector('[data-fz-tak]').onclick = () => {
        PC.widoki.zespoly.uzupelnij(s.stan(), [{ wiersz: wiersz(f, o), zespol: s.znajdz('zespoly', w.querySelector('select').value) }], f.rodzaj === 'ilosciowy', f.turniejId);
        delete o.sprawdz; s.zapisz(); od();
      };
      w.querySelector('[data-fz-nie]').onclick = () => { delete o.sprawdz; s.zapisz(); od(); };
    });
  }

  return { pytaniePobytu, rysuj, zapytaj, pobierzWTle, doSprawdzenia: () => (S().stan().formularze || []).filter((f) => f.odpowiedzi.some((o) => o.sprawdz)).length };
})();

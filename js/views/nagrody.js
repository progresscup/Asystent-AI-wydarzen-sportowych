/* Widok: Nagrody - po lewej pola, po prawej arkusz ceremonii w takiej postaci, w jakiej się drukuje.

   Lista „Zawodnik zespołu" to te same dane co dyplomy, więc imię wpisane tutaj
   od razu ląduje na dyplomie i odwrotnie. Nazwiska pochodzą tylko z tego, co wpisze organizator. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.nagrody = (function () {
  const U = () => PC.util;
  const S = () => PC.store;


  /* Od tych kategorii zaczyna każdy. Organizator zmienia im nazwy, usuwa je i dopisuje własne. */
  const WYROZNIENIA = [
    { klucz: 'bramkarz', etykieta: 'Najlepszy bramkarz' },
    { klucz: 'strzelec', etykieta: 'Najlepszy strzelec' },
    { klucz: 'zawodnik', etykieta: 'Najlepszy zawodnik' }
  ];

  /* Event wybierasz raz, w menu bocznym. Ten ekran tylko go czyta,
     więc wszystkie zakładki realizacji pokazują ten sam weekend. */
  function aktywny() {
    const t = S().aktywnyTurniej();
    return t ? t.id : '';
  }

  function dane() {
    const s = S();
    const id = aktywny();
    const zapis = s.stan().nagrody[id];
    return zapis || { miejsca: {}, wyroznienia: {}, dodatkowe: {}, kategorie: szablon(), komplet: !!(s.stan().ustawienia || {}).nagrodyKomplet };
  }

  /* Kategorie dopisane przez organizatora. Należą do turnieju, a nowy turniej zaczyna
     z listą z ostatniego, żeby nie wpisywać ich co edycję od nowa. */
  const szablon = () => ((S().stan().ustawienia || {}).nagrodyKategorie || []).map((k) => Object.assign({}, k));
  /* `komplet` znaczy, że zapisana lista ma już w sobie kategorie startowe */
  const wlasne = () => { const d = dane(); return d.komplet ? d.kategorie || [] : WYROZNIENIA.concat(d.kategorie || []); };
  function zapiszKategorie(lista) {
    const db = S().stan();
    db.nagrody[aktywny()] = Object.assign({}, dane(), { kategorie: lista, komplet: true });
    db.ustawienia = Object.assign({}, db.ustawienia, { nagrodyKategorie: lista.map((k) => Object.assign({}, k)), nagrodyKomplet: true });
    S().zapisz();
  }

  /* podium i wyróżnienia: ile jest wpisanych */
  function gotowe(id) {
    const ust = S().stan().ustawienia || {}, d = S().stan().nagrody[id] || { miejsca: {}, wyroznienia: {}, kategorie: szablon(), komplet: !!ust.nagrodyKomplet };
    const kat = d.komplet ? d.kategorie || [] : WYROZNIENIA.concat(d.kategorie || []);
    const wpis = (x) => !!x && (typeof x === 'object' ? Object.keys(x).some((k) => String(x[k] || '').trim()) : !!String(x).trim());
    return { jest: [1, 2, 3].filter((m) => wpis((d.miejsca || {})[m])).length + kat.filter((k) => wpis((d.wyroznienia || {})[k.klucz])).length, z: 3 + kat.length };
  }

  /* Zapis w trakcie pisania: bez przerysowania pól, odświeża się tylko podgląd. */
  function zapisz(sciezka, wartosc) {
    const db = S().stan(), id = aktywny();
    const cel = db.nagrody[id] = Object.assign({}, dane());
    if (sciezka[0] === 'wyroznienia') cel.wyroznienia[sciezka[1]] = Object.assign({}, cel.wyroznienia[sciezka[1]], { [sciezka[2]]: wartosc });
    else cel[sciezka[0]][sciezka[1]] = wartosc;
    S().zapisz();
  }

  /* Kolejność bloków ustawia się przeciąganiem; ta sama obowiązuje na arkuszu i w CSV. */
  const BLOKI = ['miejsca', 'wyroznienia', 'zespol'];
  function kolejnosc() {
    const k = ((S().stan().ustawienia || {}).nagrodyBloki || []).filter((x) => BLOKI.indexOf(x) !== -1);
    return k.concat(BLOKI.filter((x) => k.indexOf(x) === -1));
  }
  const wKolejnosci = (b) => kolejnosc().map((k) => b[k]).join('');

  function przeciaganie(box, poZmianie) {
    U().przeciagaj(box, '[data-ng-blok]', '[data-ng-chwyt]', (karty) => {
      const k = karty.map((x) => x.getAttribute('data-ng-blok'));
      if (k.join() === kolejnosc().join()) return;
      S().stan().ustawienia = Object.assign({}, S().stan().ustawienia, { nagrodyBloki: k });
      S().zapisz(); poZmianie();
    });
  }

  /* lista klubów: z kartoteki zespołów, uzupełniona o dopisane ręcznie dyplomy */
  function wierszeKlubow() {
    const s = S();
    const id = aktywny();
    const dyplomy = s.stan().dyplomy.filter((d) => d.turniejId === id);
    return dyplomy.slice().sort((a, b) => String(a.klub).localeCompare(String(b.klub), 'pl', { numeric: true }));
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    if (!turnieje.length) {
      root.innerHTML = u.bezTurnieju();
      return;
    }

    PC.widoki.dyplomy.synchronizuj();
    const d = dane(), zesp = PC.widoki.dyplomy.zespoly(aktywny()), kluby = wierszeKlubow();
    const zKartoteki = new Set(zesp.map(u.klucz)), zeZespolami = turnieje.filter((x) => PC.widoki.dyplomy.zespoly(x.id).length);
    const pole = (atr, wartosc, opis, zespol) => '<input type="text" class="pole-inline" ' + atr + ' value="' + u.esc(wartosc || '') + '" placeholder="' + opis + '"' +
      (zespol ? ' list="ng-zespoly"' : '') + ' autocomplete="off">';

    const uchwyt = '<span class="ng__uchwyt" data-ng-chwyt tabindex="0" role="button" aria-label="Zmień kolejność" title="Przeciągnij">⠿</span>';
    const podp = PC.zawodnicy.podpowiedzi(aktywny());
    root.innerHTML = podp.html + '<div class="filtry">' +
      '<select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (aktywny() === x.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span>' +
      '<button class="btn" id="csv">Eksport CSV</button>' +
      '<button class="btn btn--glowny" id="druk">Drukuj arkusz</button>' + PC.util.guzikPDF('druk', '') + '</div>' +
      '<datalist id="ng-zespoly">' + Array.from(new Set(zesp.concat(kluby.map((k) => k.klub)))).map((k) => '<option value="' + u.esc(k) + '">').join('') + '</datalist>' +

      '<div class="wy"><div class="wy__lewa">' + wKolejnosci({
      miejsca: '<div class="karta" data-ng-blok="miejsca"><div class="karta__naglowek">' + uchwyt + '<h2>Miejsca 1-3</h2></div><div class="nagrody-miejsca">' +
      [1, 2, 3].map((m) => '<div class="miejsce miejsce--' + m + '"><div class="miejsce__numer">' + m + '</div>' +
        pole('data-miejsce="' + m + '" aria-label="Miejsce ' + m + '"', d.miejsca[m], 'zespół', true) + '</div>').join('') + '</div></div>',

      wyroznienia: '<div class="karta' + (wlasne().length ? ' ng--kat' : '') + '" data-ng-blok="wyroznienia"><div class="karta__naglowek">' + uchwyt + '<h2>Wyróżnienia indywidualne</h2></div>' +
      wlasne().map((w) => {
        const v = d.wyroznienia[w.klucz] || {};
        return '<div class="ng__wiersz ng__wiersz--kat">' + pole('data-kat="' + w.klucz + '" aria-label="Kategoria"', w.etykieta, 'kategoria') + pole('data-wyr="' + w.klucz + '" data-pole="imie"' + podp.atr(v.klub), v.imie, 'imię i nazwisko') +
          pole('data-wyr="' + w.klucz + '" data-pole="klub"', v.klub, 'zespół', true) + '<button class="ikonka" data-ng-usunkat="' + w.klucz + '" title="Usuń kategorię" aria-label="Usuń kategorię">✕</button></div>';
      }).join('') +
      '<div class="ng__dodaj"><form id="ng-kategoria"><input type="text" name="nazwa" class="pole-inline" placeholder="dopisz kategorię" aria-label="Dopisz kategorię" autocomplete="off"><button class="btn btn--maly">Dodaj</button></form></div></div>',

      zespol: '<div class="karta" data-ng-blok="zespol"><div class="karta__naglowek">' + uchwyt + '<h2>Zawodnik zespołu</h2><a class="btn btn--maly akcje" href="#/dyplomy">Dyplomy</a></div>' +
      kluby.map((k) => zKartoteki.has(u.klucz(k.klub))
        ? '<div class="ng__wiersz ng__wiersz--1"><strong>' + u.esc(k.klub) + '</strong>' + pole('data-dyplom="' + k.id + '"' + podp.atr(k.klub), k.imie, 'imię i nazwisko') + '</div>'
        : '<div class="ng__wiersz ng__wiersz--wlasny">' + pole('data-klub="' + k.id + '" aria-label="Zespół"', k.klub, 'zespół') + pole('data-dyplom="' + k.id + '"', k.imie, 'imię i nazwisko') +
          '<button class="ikonka" data-ng-usun="' + k.id + '" title="Usuń zespół z listy">✕</button></div>').join('') +
      '<div class="ng__dodaj"><form id="ng-dopisz"><input type="text" name="klub" class="pole-inline" placeholder="dopisz zespół" aria-label="Dopisz zespół" autocomplete="off"><button class="btn btn--maly">Dodaj</button></form>' +
      (zeZespolami.length ? '<select id="ng-wczytaj" aria-label="Wczytaj zespoły z turnieju"><option value="">Wczytaj zespoły z turnieju…</option>' + zeZespolami.map((x) =>
        '<option value="' + x.id + '">' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + ' (' + PC.widoki.dyplomy.zespoly(x.id).length + ')</option>').join('') + '</select>' : '') + '</div></div>' }) + '</div>' +

      '<div class="wy__prawa"><div class="wy__ramka"><div class="wy__pasek"><span>Podgląd arkusza</span></div><div class="pk__okno"><div id="ng-podglad"></div></div></div></div></div>';

    const podglad = () => u.podgladKartki(root.querySelector('#ng-podglad'), arkuszHTML());
    podglad();
    przeciaganie(root.querySelector('.wy__lewa'), podglad);
    root.querySelector('#f-turniej').onchange = (e) => { S().ustawAktywny(e.target.value); };
    root.querySelector('#druk').onclick = () => u.drukujArkusz(arkuszHTML());
    root.querySelector('#csv').onclick = eksportCSV;

    root.querySelector('#ng-dopisz').onsubmit = (e) => {
      e.preventDefault();
      const nazwa = e.target.elements.klub.value.trim();
      if (!nazwa) return;
      if (!PC.widoki.dyplomy.dopiszZespoly([nazwa])) { u.toast('Ten zespół jest już na liście.'); return; }
      const el = document.querySelector('#ng-dopisz input');
      if (el) el.focus();
    };
    root.querySelector('#ng-kategoria').onsubmit = (e) => {
      e.preventDefault();
      const nazwa = e.target.elements.nazwa.value.trim();
      if (!nazwa) return;
      if (wlasne().some((k) => u.klucz(k.etykieta) === u.klucz(nazwa))) { u.toast('Ta kategoria jest już na liście.'); return; }
      const klucz = 'k' + Date.now().toString(36);
      zapiszKategorie(wlasne().concat({ klucz, etykieta: nazwa }));
      render(root);
      root.querySelector('[data-wyr="' + klucz + '"]').focus();
    };
    root.querySelectorAll('[data-ng-usunkat]').forEach((b) => { b.onclick = () => {
      const klucz = b.getAttribute('data-ng-usunkat'), v = dane().wyroznienia[klucz] || {}, kat = wlasne().find((k) => k.klucz === klucz);
      const usun = () => { zapiszKategorie(wlasne().filter((k) => k.klucz !== klucz)); delete dane().wyroznienia[klucz]; S().zapisz(); render(root); };
      if (v.imie || v.klub) u.potwierdz('Usunąć kategorię?', '„' + kat.etykieta + '” zniknie razem z wpisanym zawodnikiem.', usun); else usun();
    }; });
    const wczytaj = root.querySelector('#ng-wczytaj');
    if (wczytaj) wczytaj.onchange = () => {
      const n = PC.widoki.dyplomy.dopiszZespoly(PC.widoki.dyplomy.zespoly(wczytaj.value));
      u.toast(n ? 'Dopisane zespoły: ' + n + '.' : 'Wszystkie zespoły z tego turnieju są już na liście.');
      wczytaj.value = '';
    };
    root.querySelectorAll('[data-ng-usun]').forEach((b) => { b.onclick = () => s.usun('dyplomy', b.getAttribute('data-ng-usun')); });

    const pola = Array.from(root.querySelectorAll('.wy__lewa .ng__wiersz input, .wy__lewa .nagrody-miejsca input'));
    pola.forEach((el, i) => {
      el.oninput = () => {
        const v = el.value.trim(), a = (x) => el.getAttribute(x);
        if (a('data-miejsce')) zapisz(['miejsca', a('data-miejsce')], v);
        else if (a('data-kat')) { if (!v) return; zapiszKategorie(wlasne().map((k) => k.klucz === a('data-kat') ? Object.assign({}, k, { etykieta: v }) : k)); }
        else if (a('data-wyr')) {
          zapisz(['wyroznienia', a('data-wyr'), a('data-pole')], v);
          /* zawodnik z listy zna swój zespół */
          const kl = a('data-pole') === 'imie' && PC.zawodnicy.klub(aktywny(), v), p = kl && root.querySelector('[data-wyr="' + a('data-wyr') + '"][data-pole="klub"]');
          if (p) { p.value = kl; zapisz(['wyroznienia', a('data-wyr'), 'klub'], kl); }
          /* wybrany zespół zawęża podpowiedzi do swoich zawodników */
          const im = root.querySelector('[data-wyr="' + a('data-wyr') + '"][data-pole="imie"]'), zesp1 = (dane().wyroznienia[a('data-wyr')] || {}).klub, l = podp.lista(zesp1);
          if (l) im.setAttribute('list', l); else im.removeAttribute('list');
          const jego = a('data-pole') === 'klub' && l !== 'zw-wszyscy' && PC.zawodnicy.klub(aktywny(), im.value);
          if (jego && u.klucz(jego) !== u.klucz(zesp1)) { im.value = ''; zapisz(['wyroznienia', a('data-wyr'), 'imie'], ''); }
        }
        else if (a('data-klub')) { if (!v) return; S().aktualizujCicho('dyplomy', a('data-klub'), { klub: v }); }
        else S().aktualizujCicho('dyplomy', a('data-dyplom'), { imie: v });
        podglad();
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); (pola[i + 1] || el).focus(); } };
    });
  }

  /* ---------- arkusz: ten sam na podglądzie i na wydruku ---------- */

  /* partnerzy turnieju na dole arkusza: znak, a bez niego nazwa */
  function partnerzyHTML(t) {
    const u = U(), g = PC.slajdy.podzialPartnerow({ t: t }).map((x) => [x[0], x[1].filter((p) => p.logo || String(p.nazwa || '').trim())]).filter((x) => x[1].length);
    return !g.length ? '' : '<div class="arkusz__partnerzy">' + g.map((x) => '<div class="arkusz__sekcja">' + u.esc(x[0].charAt(0) + x[0].slice(1).toLowerCase()) + '</div><div class="arkusz__znaki" data-bez-tlumaczenia>' +
      x[1].map((p) => p.logo ? '<img src="' + u.esc(p.logo) + '" alt="' + u.esc(p.nazwa || '') + '">' : '<strong>' + u.esc(p.nazwa) + '</strong>').join('') + '</div>').join('') + '</div>';
  }

  function arkuszHTML() {
    const u = U(), s = S();
    const t = s.znajdz('turnieje', aktywny());
    const d = dane();
    const kluby = wierszeKlubow();
    const puste = (v) => v ? u.esc(v) : '<span class="arkusz__kreska"></span>';
    return '<div class="arkusz" style="--dok:' + PC.slajdy.kolorStrony(t) + ';--dok-t:' + PC.slajdy.naBialym(PC.slajdy.kolorStrony(t)) + '">' +
      '<div class="arkusz__naglowek">' +
      ((PC.store.stan().profil || {}).logo ? '<img class="arkusz__logo" src="' + PC.store.stan().profil.logo + '" alt="">' : '') +
      '<div><div class="arkusz__tytul">Miejsca i nagrody</div>' +
      '<div class="arkusz__meta">' + u.esc(t.nazwa) + ' &middot; ' +
      u.fmtZakres(t.dataOd, t.dataDo) + (t.miejsce ? ' &middot; ' + u.esc(t.miejsce) : '') + '</div></div></div>' +

      wKolejnosci({ miejsca: '<div class="arkusz__sekcja">Miejsca 1-3</div>' +
      '<table class="arkusz__tab"><tbody>' +
      [1, 2, 3].map((m) => '<tr><td class="arkusz__lp">' + m + '</td><td>' +
        puste(d.miejsca[m]) + '</td></tr>').join('') +
      '</tbody></table>',

      wyroznienia: '<div class="arkusz__sekcja">Wyróżnienia indywidualne</div>' +
      '<table class="arkusz__tab"><tbody>' +
      wlasne().map((w) => {
        const v = d.wyroznienia[w.klucz] || {};
        return '<tr><td class="arkusz__etykieta">' + u.esc(w.etykieta) + '</td><td>' + puste(v.imie) + '</td><td>' + puste(v.klub) + '</td></tr>';
      }).join('') +
      '</tbody></table>',

      zespol: kluby.length ? '<div class="arkusz__sekcja">Zawodnik zespołu</div>' +
      '<table class="arkusz__tab arkusz__tab--kluby"><tbody>' +
      kluby.map((k, i) => '<tr><td class="arkusz__lp">' + (i + 1) + '</td>' +
          '<td class="arkusz__klub">' + u.esc(k.klub) + '</td>' +
          '<td>' + puste(k.imie) + '</td></tr>').join('') +
      '</tbody></table>' : '' }) + partnerzyHTML(t) + '</div>';
  }

  function eksportCSV() {
    const u = U(), s = S();
    const t = s.znajdz('turnieje', aktywny());
    const d = dane();
    const b = {
      miejsca: [1, 2, 3].map((m) => ['Miejsce ' + m, d.miejsca[m] || '', '']),
      wyroznienia: wlasne().map((w) => { const v = d.wyroznienia[w.klucz] || {}; return [w.etykieta, v.imie || '', v.klub || '']; }),
      zespol: wierszeKlubow().map((k) => ['Zawodnik zespołu', k.imie || '', k.klub])
    };
    const wiersze = kolejnosc().reduce((a, k) => a.concat(b[k]), []);
    u.pobierz('nagrody-' + t.dataOd + '.csv',
      u.csv(['Kategoria', 'Imię i nazwisko', 'Zespół'], wiersze), 'text/csv');
    u.toast('Pobrane.');
  }

  return {
    tytul: 'Nagrody',
    podtytul: 'Arkusz ceremonii',
    render, gotowe
  };
})();

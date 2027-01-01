/* Patronaty: wójt albo burmistrz, starosta, marszałek, minister sportu i PZPN dla obszaru z profilu.

   Serwer (patronaty.py) sam znajduje oficjalny formularz, regulamin i załączniki, pobiera je i rozkłada na punkty.
   Szukanie rusza po wpisaniu danych rejestrowych w profilu i przy wejściu w zakładkę; wynik jest ważny 30 dni. */

window.PC = window.PC || {};

PC.patronaty = (function () {
  const U = () => PC.util;
  let dane = null, blad = '', korzen = null, timer = null, otwieram = '', dla = '', zlozone = [];
  const rozwiniete = {};

  function obszar() {
    const p = PC.store.stan().profil || {};
    return { woj: p.wojewodztwo || '', powiat: p.powiat || '', gmina: p.gmina || '', krs: p.krs || '' };
  }

  /* Bez powiatu i numeru KRS nie wiadomo, czyj to teren. Obszar ustala js/siedziba.js. */
  function gotowe() { const o = obszar(); return !!((o.woj && o.powiat) || o.krs.replace(/\D/g, '').length >= 9); }

  function post(reszta) {
    return fetch('/api/patronaty', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign(obszar(), reszta)) })
      .then((r) => r.json());
  }

  function szukaj(odswiez) {
    if (!gotowe()) { dane = null; rysuj(); return; }
    const klucz = JSON.stringify(obszar());
    if (klucz !== dla) { dla = klucz; dane = null; }
    post(odswiez ? { odswiez: odswiez } : {}).then((d) => przyjmij(d, klucz)).catch(() => przyjmij({ blad: 'Serwer panelu nie odpowiada. Uruchom panel przez start.command.' }, klucz));
  }

  function przyjmij(d, klucz) {
    if (klucz !== dla) return;
    if (d.ok) { dane = d; blad = ''; } else blad = d.blad || 'Nie odczytałem patronatów.';
    rysuj();
    clearTimeout(timer);
    if (d.ok && d.trwa && korzen && korzen.isConnected) {
      timer = setTimeout(() => {
        fetch('/api/patronaty?' + new URLSearchParams(obszar()), { cache: 'no-store' }).then((r) => r.json()).then((x) => przyjmij(x, klucz)).catch(() => {});
      }, 4000);
    }
  }

  function otworzFormularz(klucz, nr) {
    otwieram = klucz + nr; blad = ''; rysuj();
    post({ klucz: klucz, nr: nr }).then((d) => {
      otwieram = '';
      if (!d.ok) { blad = d.blad || 'Nie otworzyłem formularza.'; return rysuj(); }
      if (!korzen || !korzen.isConnected) return;     /* ktoś przeszedł gdzie indziej; formularz jest zapisany i otworzy się od razu */
      PC.widoki.asystent.formularz(d);
    }).catch(() => { otwieram = ''; blad = 'Serwer panelu nie odpowiada.'; rysuj(); });
  }

  /* ---------- widok ---------- */

  const bezTypu = (n) => n.replace(/\.(pdf|docx?|odt|rtf)$/i, '');

  /* Ten sam dokument w dwóch formatach to jeden wiersz z dwoma odnośnikami. */
  function plikiHTML(i, pliki, nazwa) {
    const u = U(), wiersze = [];
    pliki.forEach((p) => {
      const n = bezTypu(p.nazwa), w = wiersze.find((x) => x.n === n);
      if (w) w.p.push(p); else wiersze.push({ n: n, p: [p] });
    });
    const adres = (p) => '/api/patronaty?' + new URLSearchParams({ klucz: i.klucz, nr: p.nr });
    return wiersze.map((w) => '<li><a href="' + adres(w.p[0]) + '" download>' + u.esc(nazwa || w.n) + '</a> ' + (w.p.length === 1
      ? '<span class="przygaszone">' + w.p[0].typ.toUpperCase() + '</span>'
      : w.p.map((p) => '<a class="male" href="' + adres(p) + '" download>' + p.typ.toUpperCase() + '</a>').join(' ')) + '</li>').join('');
  }

  function lista(tytul, punkty) {
    const u = U();
    return !punkty || !punkty.length ? '' : '<div class="pt-blok"><h4>' + tytul + '</h4><ul>' +
      punkty.map((x) => '<li title="' + u.esc('W źródle: ' + x.cytat) + '">' + u.esc(x.tekst) + '</li>').join('') + '</ul></div>';
  }

  /* Formularz rozkłada się na pola sam, zanim ktoś kliknie (przygotuj.py). */
  const rozklada = (i, nr) => otwieram === i.klucz + nr || (i.pola || {})[nr] === 'trwa';
  const przycisk = (i, nr, klasa, napis) => '<button class="btn ' + klasa + '" data-form="' + i.klucz + '" data-nr="' + nr + '"' + (otwieram || rozklada(i, nr) ? ' disabled' : '') + '>' + (rozklada(i, nr) ? 'Rozkładam na pola…' : napis) + '</button>';

  /* Do wysłania: wniosek i to, co się do niego dołącza. Program i regulamin robi panel, wzór instytucji pobiera się od razu.
     Po wydarzeniu: sprawozdanie i inne wzory, które panel rozkłada na pola tak jak wniosek. Załączniki: reszta plików. */
  function dokumentyHTML(i, form, reszta) {
    const u = U(), uzyte = [];
    let wyslij = plikiHTML(i, form) || (i.online ? '<li>Wniosek w internecie</li>' : '');
    ((i.zasady || {}).zalaczniki || []).forEach((x) => {
      const p = x.skad === 'plik' && reszta.find((y) => y.nazwa === x.zrodlo), t = u.esc(x.tekst);
      if (p) { if (uzyte.indexOf(p) < 0) { uzyte.push(p); wyslij += plikiHTML(i, [p], x.tekst); } return; }
      wyslij += '<li title="' + u.esc('W źródle: ' + x.cytat) + '">' + (x.skad === 'harmonogram' || x.skad === 'regulamin' ? '<a href="#/' + x.skad + '">' + t + '</a>' : t) + '</li>';
    });
    let po = '';
    ((i.zasady || {}).po_wydarzeniu || []).forEach((x) => {
      const wzor = reszta.concat(form).find((y) => y.nazwa === x.zrodlo && uzyte.indexOf(y) < 0);
      const pliki = wzor ? reszta.concat(form).filter((y) => bezTypu(y.nazwa) === bezTypu(wzor.nazwa)) : [];
      pliki.forEach((y) => uzyte.push(y));
      const pole = pliki.filter((y) => !y.skan).sort((a, b) => (b.typ === 'docx') - (a.typ === 'docx'))[0];
      po += (pliki.length ? plikiHTML(i, pliki, x.tekst).replace(/<\/li>$/, '') : '<li title="' + u.esc('W źródle: ' + x.cytat) + '">' + u.esc(x.tekst)) +
        (x.termin ? '<div class="male przygaszone">' + u.esc(x.termin) + '</div>' : '') +
        (pole ? '<div class="pt-wypelnij">' + przycisk(i, pole.nr, 'btn--maly', 'Wypełnij') + '</div>' : '') + '</li>';
    });
    const inne = plikiHTML(i, reszta.filter((p) => uzyte.indexOf(p) < 0));
    return (wyslij ? '<div class="pt-blok"><h4>Do wysłania</h4><ul>' + wyslij + '</ul></div>' : '') +
      (po ? '<div class="pt-blok"><h4>Po wydarzeniu</h4><ul>' + po + '</ul></div>' : '') +
      (inne ? '<div class="pt-blok"><h4>Załączniki</h4><ul>' + inne + '</ul></div>' : '');
  }

  function instytucjaHTML(i) {
    const u = U(), pliki = i.pliki || [], z = i.zasady || {};
    const form = pliki.filter((p) => p.rodzaj === 'formularz'), reszta = pliki.filter((p) => p.rodzaj !== 'formularz');
    const doWypelnienia = form.filter((p) => !p.skan)[0];
    const jest = form.length || i.online;
    const wie = i.sprawdzono && !(i.blad && !i.strona && !pliki.length);
    let h = '<div class="karta pt-karta"><div class="pt-gora"><div><h2>' + u.esc(i.nazwa) + '</h2><div class="male przygaszone">' + u.esc(i.gdzie) + '</div></div><span class="rozpychacz"></span>' +
      (i.trwa ? u.znacznik('szukam', 'bursztyn') : !wie ? u.znacznik('nie sprawdzono', 'neutralny')
        : jest ? u.znacznik('jest formularz', 'zielony') : u.znacznik('bez formularza', 'neutralny')) + '</div>';
    if (i.trwa && !wie) return h + '<p class="opis pt-szukam">Szukam formularza, regulaminu i załączników. To trwa kilka minut, możesz pracować dalej.</p></div>';
    if (i.blad && !i.trwa) h += '<p class="profil__blad">' + u.esc(i.blad) + '</p>';
    if (wie) {
      const fakty = [['Adresat', z.adresat], ['Termin', z.termin], ['Jak złożyć', z.jak_zlozyc]].filter((x) => x[1]);
      h += '<div class="pt-tresc">';
      if (fakty.length) h += '<dl class="pt-fakty">' + fakty.map((x) => '<dt>' + x[0] + '</dt><dd title="' + u.esc('W źródle: ' + x[1].cytat) + '">' + u.esc(x[1].tekst) + '</dd>').join('') + '</dl>';
      if (!jest) h += '<p class="opis pt-blok">Nie znalazłem formularza tej instytucji. Wniosek piszesz jako zwykłe pismo.</p>';
      h += dokumentyHTML(i, form, reszta) + '</div>';
      const wiecej = lista('Warunki', z.warunki) + lista('Po przyznaniu patronatu', z.obowiazki);
      if (wiecej) h += '<details class="pt-wiecej" data-klucz="' + i.klucz + '"' + (rozwiniete[i.klucz] ? ' open' : '') + '><summary>Warunki i obowiązki</summary><div class="pt-tresc">' + wiecej + '</div></details>';
    }
    h += '<div class="pt-przyciski">' +
      (doWypelnienia ? przycisk(i, doWypelnienia.nr, 'btn--glowny', 'Wypełnij formularz') : '') +
      (i.online && !doWypelnienia ? przycisk(i, 'online', 'btn--glowny', 'Wypełnij formularz') : '') +
      (i.online ? '<a class="btn" href="' + u.esc(i.online) + '" target="_blank" rel="noopener">Formularz w internecie</a>' : '') +
      (wie && !doWypelnienia && !i.online ? '<button class="btn btn--glowny" data-pismo="' + i.klucz + '">Napisz wniosek</button>' : '') +
      (i.strona ? '<a class="btn" href="' + u.esc(i.strona) + '" target="_blank" rel="noopener">Strona urzędu</a>' : '') +
      (i.trwa ? '' : '<button class="btn btn--cichy" data-odswiez="' + i.klucz + '">Sprawdź ponownie</button>') + '</div>';
    return h + '</div>';
  }

  /* Złożone wnioski ze wszystkich instytucji. Służą za szkic i wzór języka przy następnych. */
  function historiaHTML() {
    const u = U();
    return !zlozone.length ? '' : '<div class="karta hw"><h3>Historia wniosków</h3>' + zlozone.map((z) => '<div class="hw__w"><span class="hw__data">' + u.esc(z.kiedy) + '</span><span class="hw__co"><strong>' + u.esc(z.tytul) + '</strong><span>' + u.esc(z.turniej) + '</span></span>' +
      (z.pdf ? '<a class="btn btn--maly" href="/api/pismo?zlozony=' + encodeURIComponent(z.id) + '" download>Pobierz PDF</a>' : '') +
      '<button class="btn btn--maly btn--cichy" data-hw-usun="' + u.esc(z.id) + '" aria-label="Usuń z historii: ' + u.esc(z.tytul) + '">✕</button></div>').join('') + '</div>';
  }

  function historia(usun) {
    fetch('/api/pismo/zlozone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(usun ? { usun: usun } : {}) })
      .then((r) => r.json()).then((d) => { zlozone = d.zlozone || []; rysuj(); }).catch(() => {});
  }

  function rysuj() {
    if (!korzen || !korzen.isConnected) return;
    const u = U();
    let h = blad ? '<div class="notka">' + u.znacznik('uwaga', 'czerwony') + ' ' + u.esc(blad) + '</div>' : '';
    if (PC.siedziba.opcje().length) {
      h += '<div class="karta pusty"><p class="opis">Wybierz gminę w profilu organizatora.</p><a class="btn btn--glowny" href="#/profil?pole=gmina">Uzupełnij profil</a></div>';
    } else if (!gotowe() || (dane && !dane.instytucje.length)) {
      h += '<div class="karta pusty"><p class="opis">Formularze patronatów dobierają się po numerze KRS albo gminie.</p><a class="btn btn--glowny" href="#/profil?pole=krs">Uzupełnij profil</a></div>';
    } else if (dane) h += '<div class="pt-lista">' + dane.instytucje.map(instytucjaHTML).join('') + '</div>';
    else if (!blad) h += '<div class="karta"><p class="opis">Sprawdzam instytucje…</p></div>';
    korzen.innerHTML = h + historiaHTML();
    korzen.querySelectorAll('[data-hw-usun]').forEach((b) => { b.onclick = () => u.potwierdz('Usunąć wniosek z historii?', 'Zniknie zapis i jego PDF. Tego nie da się cofnąć.', () => historia(b.getAttribute('data-hw-usun'))); });
    korzen.querySelectorAll('[data-form]').forEach((b) => { b.onclick = () => otworzFormularz(b.getAttribute('data-form'), b.getAttribute('data-nr')); });
    korzen.querySelectorAll('[data-odswiez]').forEach((b) => { b.onclick = () => szukaj(b.getAttribute('data-odswiez')); });
    korzen.querySelectorAll('[data-pismo]').forEach((b) => {
      b.onclick = () => {
        const i = dane.instytucje.find((x) => x.klucz === b.getAttribute('data-pismo')), a = (i.zasady || {}).adresat;
        PC.widoki.asystent.pismoDo(a ? a.tekst.replace(/,\s+/g, '\n') : i.nazwa + (i.klucz.indexOf('gmina') === 0 ? ' Gminy ' + i.gdzie.replace(/^gmina /, '') : ''));
      };
    });
    korzen.querySelectorAll('details').forEach((d) => { d.ontoggle = () => { rozwiniete[d.getAttribute('data-klucz')] = d.open; }; });
  }

  function render(root) { korzen = root; PC.siedziba.ustal(); rysuj(); szukaj(); historia(); }

  return { render: render, szukaj: szukaj };
})();

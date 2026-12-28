/* Nabór rozłożony na części: termin, kwota, kto może, koszty, dokumenty i rozliczenie.
   Ten sam widok przy naborze z wklejonego linku i przy każdym z listy. Rozkłada serwer (nabor.py), wynik zostaje na dysku. */

window.PC = window.PC || {};

PC.nabor = (function () {
  const U = () => PC.util;
  const znane = {};            /* adres -> {id, trwa, strona, pliki, czesci, blad} */
  const zlecone = {};          /* adresy, dla których wzory już poszły do rozłożenia na pola */
  const rozkladaPola = (n) => Object.values(n.pola || {}).indexOf('trwa') !== -1;
  let timer = null, otwieram = '', poZmianie = () => {};

  const post = (dane) => fetch('/api/nabor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) }).then((r) => r.json());
  const NIE_ODPOWIADA = 'Serwer panelu nie odpowiada. Uruchom panel przez start.command.';

  function pilnuj() {
    clearTimeout(timer);
    const l = Object.keys(znane).filter((a) => znane[a].trwa || rozkladaPola(znane[a]));
    if (!l.length) return;
    timer = setTimeout(() => post({ stan: l }).then((d) => {
      const gotowe = l.filter((a) => d.nabory && d.nabory[a] && (d.nabory[a].trwa !== znane[a].trwa || JSON.stringify(d.nabory[a].pola) !== JSON.stringify(znane[a].pola)));
      Object.assign(znane, d.nabory || {});
      if (gotowe.length) poZmianie();
      pilnuj();
    }).catch(pilnuj), 4000);
  }

  /* Co już jest rozłożone. Niczego nie uruchamia. */
  function wczytaj(adresy) {
    const l = adresy.filter((a) => a && !znane[a]);
    if (!l.length) return;
    l.forEach((a) => { znane[a] = {}; });
    post({ stan: l }).then((d) => {
      l.forEach((a) => { const n = (d.nabory || {})[a]; if (n && !(znane[a] || {}).trwa) znane[a] = n; });
      if (l.some((a) => znane[a].czesci || znane[a].trwa)) poZmianie();
      pilnuj();
    }).catch(() => { l.forEach((a) => { delete znane[a]; }); });
  }

  function rozloz(adres, tytul, odswiez) {
    znane[adres] = Object.assign({}, znane[adres], { trwa: true, blad: '' });
    poZmianie();
    return post({ url: adres, tytul: tytul || '', odswiez: !!odswiez }).then((d) => {
      znane[adres] = d.ok ? d.nabor : Object.assign({}, znane[adres], { trwa: false, blad: d.blad || 'Nie rozłożyłem tego naboru.' });
    }).catch(() => { znane[adres] = Object.assign({}, znane[adres], { trwa: false, blad: NIE_ODPOWIADA }); }).then(() => { poZmianie(); pilnuj(); });
  }

  /* Otwarty nabór: jego wzory od razu rozkładają się w tle na pola (przygotuj.py). */
  function przygotuj(adres, n) {
    if (zlecone[adres] || !n.czesci || n.trwa || !Object.values(n.pola || {}).some((x) => !x)) return;
    zlecone[adres] = true;
    post({ url: adres }).then((d) => { if (d.ok) { znane[adres] = d.nabor; poZmianie(); pilnuj(); } }).catch(() => { delete zlecone[adres]; });
  }

  function wypelnij(n, nr) {
    otwieram = n.id + nr; poZmianie();
    post({ id: n.id, nr: nr }).then((d) => {
      otwieram = '';
      if (!d.ok) { U().toast(d.blad || 'Nie otworzyłem wzoru.', 'blad'); return poZmianie(); }
      if (location.hash.indexOf('#/konkursy') !== 0) return;      /* wzór jest zapisany, otworzy się od razu */
      PC.widoki.asystent.otworz(d, '#/konkursy');
    }).catch(() => { otwieram = ''; U().toast(NIE_ODPOWIADA, 'blad'); poZmianie(); });
  }

  /* ---------- widok ---------- */

  const zrodlo = (x) => ' title="' + U().esc('W źródle: ' + x.cytat) + '"';
  const bezTypu = (n) => n.replace(/\.(pdf|docx?|odt|rtf)$/i, '');
  const adresPliku = (n, p) => '/api/nabor?' + new URLSearchParams({ id: n.id, nr: p.nr });
  const lista = (tytul, l) => !l || !l.length ? '' : '<div class="pt-blok"><h4>' + tytul + '</h4><ul>' + l.map((x) => '<li' + zrodlo(x) + '>' + U().esc(x.tekst) + '</li>').join('') + '</ul></div>';

  function wzory(n, tytul, l, uzyte) {
    const u = U();
    return !l || !l.length ? '' : '<div class="pt-blok"><h4>' + tytul + '</h4><ul>' + l.map((x) => {
      const p = x.zrodlo && n.pliki.filter((y) => bezTypu(y.nazwa) === bezTypu(x.zrodlo)), w = p && p.slice().sort((a, b) => (b.typ === 'docx') - (a.typ === 'docx'))[0];
      if (!w || uzyte.indexOf(w) !== -1) return '<li' + zrodlo(x) + '>' + u.esc(x.tekst) + '</li>';
      p.forEach((y) => uzyte.push(y));
      return '<li' + zrodlo(x) + '><a href="' + adresPliku(n, w) + '" download>' + u.esc(x.tekst) + '</a> <span class="przygaszone">' + w.typ.toUpperCase() + '</span>' +
        (w.skan ? '' : '<div class="pt-wypelnij"><button class="btn btn--maly" data-nabor-wzor="' + n.id + '" data-nr="' + w.nr + '"' + (otwieram || (n.pola || {})[w.nr] === 'trwa' ? ' disabled' : '') + '>' +
          (otwieram === n.id + w.nr || (n.pola || {})[w.nr] === 'trwa' ? 'Rozkładam na pola…' : 'Wypełnij') + '</button></div>') + '</li>';
    }).join('') + '</ul></div>';
  }

  /* Wnętrze rozłożonego naboru; adres: klucz, pod którym panel go zna */
  function html(adres) {
    const u = U(), n = znane[adres] || {}, c = n.czesci;
    let h = n.trwa ? '<p class="opis pt-szukam">Czytam stronę i dokumenty naboru. To trwa do kilku minut, możesz pracować dalej.</p>' : '';
    if (n.blad && !n.trwa) h += '<p class="profil__blad">' + u.esc(n.blad) + '</p>';
    przygotuj(adres, n);
    if (c) {
      const uzyte = [], fakty = [['Termin', c.termin], ['Kwota', c.kwota], ['Wkład własny', c.wklad], ['Czas realizacji', c.realizacja], ['Jak złożyć', c.jak_zlozyc]].filter((x) => x[1]);
      h += '<div class="pt-tresc">' + (fakty.length ? '<dl class="pt-fakty">' + fakty.map((x) => '<dt>' + x[0] + '</dt><dd' + zrodlo(x[1]) + '>' + u.esc(x[1].tekst) + '</dd>').join('') + '</dl>' : '') +
        wzory(n, 'Do złożenia', c.dokumenty, uzyte) + lista('Na co można dostać', c.na_co) + lista('Kto może złożyć', c.kto) + lista('Koszty', c.koszty) + lista('Warunki', c.warunki) +
        lista('Za co są punkty', c.kryteria) + wzory(n, 'Rozliczenie', c.rozliczenie, uzyte);
      const inne = n.pliki.filter((p) => uzyte.indexOf(p) < 0);
      h += (inne.length ? '<div class="pt-blok"><h4>Dokumenty naboru</h4><ul>' + inne.map((p) => '<li><a href="' + adresPliku(n, p) + '" download>' + u.esc(bezTypu(p.nazwa)) + '</a> <span class="przygaszone">' + p.typ.toUpperCase() + '</span></li>').join('') + '</ul></div>' : '') + '</div>';
    }
    return h + (n.trwa ? '' : '<div class="pt-przyciski"><a class="btn" href="' + u.esc(n.strona || adres) + '" target="_blank" rel="noopener">Strona naboru</a>' +
      '<button class="btn btn--cichy" data-nabor-odswiez="' + u.esc(adres) + '">' + (c ? 'Rozłóż ponownie' : 'Spróbuj jeszcze raz') + '</button></div>');
  }

  function podepnij(root) {
    root.querySelectorAll('[data-nabor-wzor]').forEach((b) => { b.onclick = () => {
      const n = Object.keys(znane).map((a) => znane[a]).find((x) => x.id === b.getAttribute('data-nabor-wzor'));
      if (n) wypelnij(n, b.getAttribute('data-nr'));
    }; });
    root.querySelectorAll('[data-nabor-odswiez]').forEach((b) => { b.onclick = () => rozloz(b.getAttribute('data-nabor-odswiez'), b.getAttribute('data-tytul'), true); });
  }

  return { stan: (a) => znane[a] || {}, wczytaj, rozloz, html, podepnij, gdyZmiana: (f) => { poZmianie = f; } };
})();

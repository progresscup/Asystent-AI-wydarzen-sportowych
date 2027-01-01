/* Widok: Budżet. Układ z arkusza organizatora, zakładka po zakładce:

   Edycja (po jednej na turniej)   koszty stałe i zmienne, obok przychody, niżej lista klubów w grupach
                                   piątek-niedziela / sobota-niedziela / bez noclegu i sztab.
   Łączny budżet                   sezon (wiosna albo jesień): wynik każdej edycji, sponsoring, inwestycje,
                                   zamówienia całościowe, koszty ogólne i osobno sklep.

   Ilości liczą się z listy klubów (noclegi, posiłki, boiska), a wpis ręczny ma pierwszeństwo.
   Puste pole pokazuje szarym to, co policzył panel. W kwocie można pisać działanie: 1900+700.
   Panel nie zna żadnych cen i ich nie zgaduje. Kwoty nie idą na stronę ani do pism; zna je tylko model, którego organizator pyta przez bohatera (js/nadzis-dane.js). */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.budzet = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let zakladka = 'edycja', sezonWybrany = '';

  const POBYTY = ['Do ustalenia', 'Od piątku', 'Od soboty', 'Bez noclegu'];
  const DOKUMENTY = ['Paragon', 'Faktura gotówkowa', 'Faktura przelew'];
  const STALE = ['Sztab organizacyjny', 'Nagrody'];
  const GRUPY = [['pt', 'Kluby z noclegiem piątek - niedziela'], ['sob', 'Kluby z noclegiem sobota - niedziela'],
    ['bez', 'Kluby bez noclegu'], ['nie', 'Kluby bez ustalonego pobytu']];
  /* stawki edycji; `stare` to nazwy pozycji z poprzedniej wersji budżetu, z których stawka się przenosi */
  const STAWKI = [
    { k: 'bez', gr: 'bez', nazwa: 'Drużyny bez noclegu', stare: 'druzyny bez noclegu' },
    { k: 'jeden', gr: 'sob', nazwa: 'Drużyny z 1 noclegiem', stare: 'druzyny z jednym noclegiem' },
    { k: 'dwa', gr: 'pt', nazwa: 'Drużyny z 2 noclegami', stare: 'druzyny z dwoma noclegami' },
    { k: 'op1', gr: 'sob', nazwa: 'Kierowca lub 2. trener (1 doba)', stare: 'kierowca lub drugi trener jedna doba' },
    { k: 'op2', gr: 'pt', nazwa: 'Kierowca lub 2. trener (2 doby)', stare: 'kierowca lub drugi trener dwie doby' }
  ];
  const DZIALY_CYKLU = ['Sponsoring', 'Inwestycje', 'Zamówienia całościowe', 'Koszty ogólne'];
  const SKLEP = 'Asortyment sklepu';

  const n0 = (v) => Number(v) || 0;
  const jest = (v) => v !== null && v !== undefined && v !== '';
  const suma = (l, f) => l.reduce((a, x) => a + n0(f(x)), 0);
  const zl = (v) => U().zl(Math.round(n0(v) * 100) / 100);
  const kl = (v) => U().klucz(v);

  /* ---------- pole z kwotą ---------- */

  /* Działanie zamiast liczby: + - * / i nawiasy, przecinek jak kropka. Zwraca null dla pustego, NaN dla błędu. */
  function policz(tekst) {
    const s = String(tekst || '').replace(/^=/, '').replace(/zł/gi, '').replace(/[\s\u00a0\u202f]/g, '').replace(/,/g, '.');
    if (!s) return null;
    let i = 0;
    const czynnik = () => {
      if (s[i] === '-') { i++; return -czynnik(); }
      if (s[i] === '+') { i++; return czynnik(); }
      if (s[i] === '(') { i++; const w = skladnik(); if (s[i++] !== ')') return NaN; return w; }
      const m = /^\d*\.?\d+/.exec(s.slice(i)) || /^\d+\.?/.exec(s.slice(i));
      if (!m) return NaN;
      i += m[0].length;
      return Number(m[0]);
    };
    const iloczyn = () => { let w = czynnik(); while (s[i] === '*' || s[i] === '/') { const z = s[i++], x = czynnik(); w = z === '*' ? w * x : w / x; } return w; };
    const skladnik = () => { let w = iloczyn(); while (s[i] === '+' || s[i] === '-') { const z = s[i++], x = iloczyn(); w = z === '+' ? w + x : w - x; } return w; };
    const w = skladnik();
    return i === s.length && isFinite(w) ? Math.round(w * 100) / 100 : NaN;
  }

  const zPola = (o, pole) => pole.split('.').reduce((a, k) => (a ? a[k] : undefined), o);
  const liczbaTxt = (v) => jest(v) ? n0(v).toLocaleString('pl-PL', { maximumFractionDigits: 2, useGrouping: true }) : '';

  /* `auto` to wartość policzona przez panel, stoi szarym w pustym polu */
  function kw(kol, rek, pole, auto, etykieta) {
    const v = zPola(rek, pole), wzor = zPola(rek, pole + 'Wzor');
    return '<input type="text" inputmode="decimal" autocomplete="off" class="kom kw" data-cicho="1" data-kol="' + kol + '" data-id="' + U().esc(rek.id) + '" data-pole="' + pole + '"' +
      ' value="' + liczbaTxt(v) + '" data-wzor="' + U().esc(wzor || '') + '"' + (jest(auto) ? ' placeholder="' + liczbaTxt(auto) + '"' : '') +
      (etykieta ? ' aria-label="' + U().esc(etykieta) + '"' : '') + '>';
  }

  function podepnij(root) {
    const u = U();
    u.podepnijKomorki(root);
    root.querySelectorAll('.kw').forEach((el) => {
      const fokus = el.onfocus;
      const wzorem = () => { if (el.dataset.wzor) el.value = el.dataset.wzor; };
      el.onfocus = () => { fokus(); wzorem(); };
      if (document.activeElement === el) wzorem();
      el.onchange = () => {
        const v = policz(el.value);
        if (Number.isNaN(v)) { u.toast('Wpisz kwotę albo działanie, np. 1900+700.', 'blad'); el.classList.add('kw--zle'); return; }
        el.classList.remove('kw--zle');
        const wzor = v !== null && /[+*/()]|\d-/.test(el.value) ? el.value.trim().replace(/^=/, '') : '';
        const kol = el.dataset.kol, id = el.dataset.id, d = S().stan();
        const rek = S().znajdz(kol, id);
        if (!rek) return;
        const sciezka = el.dataset.pole.split('.'), ost = sciezka.pop();
        const cel = sciezka.reduce((a, k) => (a[k] = a[k] || {}), rek);
        cel[ost] = v;
        if (wzor) cel[ost + 'Wzor'] = wzor; else delete cel[ost + 'Wzor'];
        el.dataset.wzor = wzor;
        S().zapisz();
        u.zaplanujOdswiezenie();
      };
      el.addEventListener('blur', () => { if (!el.classList.contains('kw--zle')) { const v = policz(el.value); el.value = liczbaTxt(v); } });
    });
    root.querySelectorAll('[data-usun]').forEach((b) => { b.onclick = () => usunPozycje(b.dataset.usun, b.dataset.id); });
  }

  const krzyzyk = (kol, id) => '<button class="ikonka" data-usun="' + kol + '" data-id="' + id + '" title="Usuń" aria-label="Usuń">✕</button>';
  const tekst = (kol, x, pole, opcje) => U().komorka(Object.assign({ kol: kol, id: x.id, pole: pole, wartosc: x[pole] }, opcje || {}));

  function usunPozycje(kolekcja, id) {
    const p = S().znajdz(kolekcja, id);
    if (!p) return;
    const nazwa = String(p.nazwa || '').trim();
    if (!nazwa && !jest(p.cena) && !jest(p.kwota) && !jest(p.rzecz)) { S().usun(kolekcja, id); return; }
    U().potwierdz('Usunąć pozycję?', '„' + (nazwa || 'Bez nazwy') + '” zniknie z budżetu.', () => { S().usun(kolekcja, id); U().toast('Pozycja usunięta.'); });
  }

  function dodaj(kolekcja, rek, pole) {
    const r = S().dodaj(kolekcja, Object.assign({ nazwa: '' }, rek));
    U().fokusNa(kolekcja, r.id, pole || 'nazwa');
    S().odswiez();
  }

  /* ---------- edycja: liczenie ---------- */

  const grupaKlubu = (z) => z.przyjazd === 'Bez noclegu' || z.nocleg === 'Bez noclegu' ? 'bez' : z.przyjazd === 'Od piątku' ? 'pt' : z.przyjazd === 'Od soboty' ? 'sob' : 'nie';
  const osob = (z) => n0(z.liczbaZawodnikow) + n0(z.liczbaSztabu) + (z.kierowca ? 1 : 0);
  /* pierwszy trener jest w cenie, płacą kierowca i każdy następny */
  const dodatkowych = (z) => (z.kierowca ? 1 : 0) + Math.max(0, n0(z.liczbaSztabu) - 1);
  const nocuje = (o) => !!o && ['Do ustalenia', 'Bez noclegu'].indexOf(o) === -1;

  function edycja(t) {
    const d = S().stan(), zlecenie = t.typ === 'Zlecenie';
    const kluby = S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
    const sztab = d.sztabNoclegi.filter((x) => x.turniejId === t.id);
    const gr = {};
    GRUPY.forEach((g) => { gr[g[0]] = kluby.filter((z) => grupaKlubu(z) === g[0]); });
    const przychody = d.przychody.filter((p) => p.turniejId === t.id);

    /* stawka: z tej edycji, potem z pozycji ze starego układu, na końcu z ostatniej edycji, która ją ma */
    const inne = S().turniejeChrono().filter((x) => x.id !== t.id && x.budzetStawki).reverse();
    const stawki = {};
    STAWKI.forEach((s) => {
      const wlasna = zPola(t, 'budzetStawki.' + s.k + '.cena');
      const stara = przychody.find((p) => kl(p.nazwa) === s.stare) || {};
      const wzor = inne.find((x) => jest(zPola(x, 'budzetStawki.' + s.k + '.cena')));
      const autoCena = jest(stara.cena) ? stara.cena : wzor ? wzor.budzetStawki[s.k].cena : null;
      const autoIle = s.k === 'op1' || s.k === 'op2' ? suma(gr[s.gr], dodatkowych) : suma(gr[s.gr], (z) => z.liczbaZawodnikow) || n0(stara.ilosc);
      const ilosc = zPola(t, 'budzetStawki.' + s.k + '.ilosc');
      const cena = jest(wlasna) ? wlasna : autoCena;
      stawki[s.k] = { cena: cena, autoCena: autoCena, autoIle: autoIle, ile: jest(ilosc) ? ilosc : autoIle, razem: n0(cena) * n0(jest(ilosc) ? ilosc : autoIle) };
    });
    const wpisowe = n0(d.ustawienia.wpisowe);
    const doZaplaty = (z) => {
      if (zlecenie) return 0;
      const g = grupaKlubu(z), osoby = { pt: 'dwa', sob: 'jeden', bez: 'bez' }[g], op = { pt: 'op2', sob: 'op1' }[g];
      return (osoby ? n0(z.liczbaZawodnikow) * n0(stawki[osoby].cena) : 0) + (op ? dodatkowych(z) * n0(stawki[op].cena) : 0) + Math.max(0, wpisowe - n0(z.wplacono));
    };
    const zaplata = (z) => jest(z.doZaplaty) ? n0(z.doZaplaty) : doZaplaty(z);

    const autoNazwy = STAWKI.map((s) => s.stare);
    const reszta = przychody.filter((p) => autoNazwy.indexOf(kl(p.nazwa)) === -1);
    const sklep = reszta.filter((p) => p.kategoria === 'Sklep'), pozostale = reszta.filter((p) => p.kategoria !== 'Sklep');
    const wartosc = (p) => n0(p.cena) * (jest(p.ilosc) ? n0(p.ilosc) : 1);
    const bazowy = zlecenie ? n0(t.wynagrodzenie) : suma(STAWKI, (s) => stawki[s.k].razem) + kluby.length * wpisowe;
    const przychod = bazowy + suma(pozostale, wartosc);

    const osobPt = suma(gr.pt, osob), osobSob = suma(gr.sob, osob), sztabNocuje = sztab.filter((x) => nocuje(x.nocleg));
    /* ilość z nazwy pozycji; w dziale nazwanym jak obiekt liczą się tylko goście tego obiektu */
    const obiekty = Array.from(new Set(kluby.concat(sztab).map((z) => z.nocleg).filter(nocuje)));
    const iloscAuto = (p) => {
      const k = kl(p.nazwa), ob = obiekty.find((o) => kl(o) === kl(p.kategoria) || k.indexOf(kl(o)) === 0);
      const w = (l) => ob ? l.filter((z) => z.nocleg === ob) : l;
      if (/nocleg.*sztab/.test(k)) return suma(w(sztabNocuje), (x) => x.osoby);
      if (/boisko.*piatek/.test(k)) return suma(gr.pt, (z) => z.liczbaZawodnikow);
      if (/od piatku/.test(k)) return suma(w(gr.pt), osob);
      if (/od soboty/.test(k)) return suma(w(gr.sob), osob);
      if (/^obiad/.test(k)) return suma(kluby, osob) + suma(sztab, (x) => x.osoby);
      if (/^sniadanie.*sobota/.test(k)) return osobPt;
      if (/^(kolacja|sniadanie)/.test(k)) return osobPt + osobSob + suma(sztabNocuje, (x) => x.osoby);
      if (/^wynajem obiekt|^obiekty/.test(k)) return suma(kluby, (z) => z.liczbaZawodnikow);
      return null;
    };
    const kosztAuto = (p) => { const a = iloscAuto(p); return n0(p.cena) * (jest(p.ilosc) ? n0(p.ilosc) : a === null ? 1 : a); };
    const koszt = (p) => jest(p.rzecz) ? n0(p.rzecz) : kosztAuto(p);

    const umowy = d.zlecenia.filter((z) => z.turniejId === t.id);
    const kosztUmow = suma(umowy, (z) => z.kwota);
    const pozycje = d.budzet.filter((p) => p.turniejId === t.id);
    const kolejnosc = STALE.concat(obiekty, PC.seed.KATEGORIE_KOSZTU), wlasne = t.budzetDzialy || {}, nazwaSztabu = t.budzetSztab || 'Sztab organizacyjny';
    const dzialy = [true, false].map((staly) => {
      const l = pozycje.filter((p) => (p.typ === 'Stały') === staly), mapa = {};
      const widoczne = wlasne[staly ? 's' : 'z'] || (staly ? STALE : obiekty.concat(PC.seed.KATEGORIE_KOSZTU.filter((k) => STALE.indexOf(k) === -1)));
      widoczne.forEach((k) => { mapa[k] = []; });
      if (staly && kosztUmow) mapa[nazwaSztabu] = [];
      l.forEach((p) => { (mapa[p.kategoria || 'Inne'] = mapa[p.kategoria || 'Inne'] || []).push(p); });
      const porzadek = wlasne[staly ? 's' : 'z'] || kolejnosc, nr = (k) => { const i = porzadek.indexOf(k); return i === -1 ? 99 : i; };
      const grupy = Object.keys(mapa).sort((a, b) => nr(a) - nr(b)).map((k) => {
        const zUmow = staly && k === nazwaSztabu ? kosztUmow : 0;
        const wierszami = suma(mapa[k], koszt) + zUmow, faktura = zPola(t, 'budzetFaktury.' + kluczGrupy(staly, k));
        return { nazwa: k, pozycje: mapa[k], umowy: zUmow, auto: wierszami, razem: jest(faktura) ? n0(faktura) : wierszami };
      });
      return { staly: staly, grupy: grupy, razem: suma(grupy, (g) => g.razem) };
    });
    const koszty = dzialy[0].razem + dzialy[1].razem;
    const sklepRazem = jest(t.budzetSklep) ? n0(t.budzetSklep) : suma(sklep, wartosc);
    return { zlecenie: zlecenie, kluby: kluby, gr: gr, sztab: sztab, stawki: stawki, wpisowe: wpisowe, doZaplaty: doZaplaty, zaplata: zaplata,
      sklep: sklep, sklepAuto: suma(sklep, wartosc), sklepRazem: sklepRazem, pozostale: pozostale, wartosc: wartosc, przychod: przychod,
      obiekty: obiekty, iloscAuto: iloscAuto, kosztAuto: kosztAuto, umowy: umowy, dzialy: dzialy, koszty: koszty, ebit: przychod - koszty,
      zawodnicy: suma(kluby, (z) => z.liczbaZawodnikow), gotowka: suma(kluby, (z) => z.gotowka), naleznosc: suma(kluby, zaplata) };
  }

  /* kropka rozdziela ścieżkę w polu, więc w kluczu działu jej nie ma */
  function kluczGrupy(staly, nazwa) { return (staly ? 's ' : 'z ') + kl(nazwa); }

  /* Budżet nowej edycji zaczyna od poprzedniej: te same pozycje i ceny. Ilości wpisane ręcznie zostają,
     liczone z klubów policzą się od nowa, a kwoty z faktur się nie przenoszą. */
  function zPoprzedniej(t, wzor) {
    S().zmien((d) => {
      const doT = d.turnieje.find((x) => x.id === t.id);
      ['budzetDzialy', 'budzetSztab'].forEach((k) => { if (!doT[k] && wzor[k]) doT[k] = JSON.parse(JSON.stringify(wzor[k])); });
      ['budzet', 'przychody'].forEach((kol) => {
        const maja = d[kol].filter((p) => p.turniejId === t.id).map((p) => kl(p.kategoria + ' ' + p.nazwa));
        d[kol].filter((p) => p.turniejId === wzor.id && maja.indexOf(kl(p.kategoria + ' ' + p.nazwa)) === -1).forEach((p) => {
          const k = Object.assign({}, p, { id: U().uid(kol.slice(0, 3)), turniejId: t.id, rzecz: null });
          delete k.rzeczWzor;
          if (kol === 'przychody') { k.ilosc = null; delete k.iloscWzor; if (p.kategoria === 'Sklep') k.ilosc = 0; }
          d[kol].push(k);
        });
      });
      if (!d.sztabNoclegi.some((x) => x.turniejId === t.id)) {
        d.sztabNoclegi.filter((x) => x.turniejId === wzor.id).forEach((x) => d.sztabNoclegi.push(Object.assign({}, x, { id: U().uid('szt'), turniejId: t.id })));
      }
    });
    U().toast('Pozycje i ceny przeniesione.');
  }

  function szkielet(t) {
    const obiekty = edycja(t).obiekty.filter(nocuje);
    S().zmien((d) => {
      PC.seed.SZKIELET_KOSZTOW.forEach((p) => {
        const ob = p.kategoria === 'Zakwaterowanie' && !/sztab/i.test(p.nazwa) && obiekty.length ? obiekty : [p.kategoria];
        ob.forEach((k) => d.budzet.push(Object.assign({ id: U().uid('bud'), turniejId: t.id, ilosc: null, cena: null }, p, { kategoria: k })));
      });
      PC.seed.SZKIELET_PRZYCHODOW.forEach((p) => {
        if (STAWKI.some((s) => s.stare === kl(p.nazwa)) || d.przychody.some((x) => x.turniejId === t.id && kl(x.nazwa) === kl(p.nazwa))) return;
        d.przychody.push(Object.assign({ id: U().uid('prz'), turniejId: t.id, ilosc: null, cena: null }, p));
      });
    });
  }

  /* ---------- edycja: widok ---------- */

  const naglowki = (l) => '<thead><tr>' + l.map((x) => '<th' + (x[1] ? ' class="' + x[1] + '"' : '') + '>' + x[0] + '</th>').join('') + '</tr></thead>';

  /* Kategorie kosztów edycji: dodawanie, zmiana nazwy i usuwanie. Do pierwszej zmiany stoi lista domyślna. */
  let nowaKat = '';
  function podepnijKategorie(root, t, e) {
    const u = U(), nazwy = (k) => e.dzialy[k === 's' ? 0 : 1].grupy.map((g) => g.nazwa);
    const zapisz = (k, lista, popraw) => S().zmien((d) => {
      const x = d.turnieje.find((y) => y.id === t.id);
      x.budzetDzialy = Object.assign({}, x.budzetDzialy, { [k]: lista });
      const poz = (nazwa) => d.budzet.filter((p) => p.turniejId === t.id && (p.typ === 'Stały') === (k === 's') && (p.kategoria || 'Inne') === nazwa);
      if (popraw) popraw(d, x, poz);
    });
    root.querySelectorAll('[data-kat-nowa]').forEach((b) => { b.onclick = () => {
      const k = b.dataset.katNowa, l = nazwy(k); let n = 'Nowa kategoria', i = 2;
      while (l.some((x) => kl(x) === kl(n))) n = 'Nowa kategoria ' + i++;
      nowaKat = k + n; zapisz(k, [n].concat(l));
    }; });
    root.querySelectorAll('.bd-nazwa').forEach((el) => {
      const k = el.dataset.kat, stara = el.dataset.stara;
      el.onkeydown = (ev) => { if (ev.key === 'Enter') el.blur(); if (ev.key === 'Escape') { el.value = stara; el.blur(); } };
      el.onchange = () => {
        const n = el.value.trim().replace(/\s+/g, ' ');
        if (!n || n === stara) { el.value = stara; return; }
        if (nazwy(k).some((x) => x !== stara && kl(x) === kl(n))) { el.value = stara; u.toast('Taka kategoria już jest.', 'blad'); return; }
        zapisz(k, nazwy(k).map((x) => x === stara ? n : x), (d, x, poz) => {
          poz(stara).forEach((p) => { p.kategoria = n; });
          const f = x.budzetFaktury, a = kluczGrupy(k === 's', stara), b = kluczGrupy(k === 's', n);
          if (f && a !== b) ['', 'Wzor'].forEach((w) => { if (f[a + w] !== undefined) { f[b + w] = f[a + w]; delete f[a + w]; } });
          if (k === 's' && stara === (x.budzetSztab || 'Sztab organizacyjny')) x.budzetSztab = n;
        });
      };
      if (nowaKat === k + stara) { nowaKat = ''; el.focus(); el.select(); }
    });
    root.querySelectorAll('[data-kat-usun]').forEach((b) => { b.onclick = () => {
      const k = b.dataset.katUsun, n = b.dataset.nazwa, g = e.dzialy[k === 's' ? 0 : 1].grupy.find((x) => x.nazwa === n);
      const usun = () => zapisz(k, nazwy(k).filter((x) => x !== n), (d, x, poz) => {
        const l = poz(n); d.budzet = d.budzet.filter((p) => l.indexOf(p) === -1);
        const f = x.budzetFaktury, a = kluczGrupy(k === 's', n); if (f) { delete f[a]; delete f[a + 'Wzor']; }
      });
      if (!g.pozycje.length && !g.razem) { usun(); return; }
      u.potwierdz('Usunąć kategorię?', '„' + n + '” zniknie z budżetu' + (g.pozycje.length ? ' razem z pozycjami: ' + g.pozycje.length : '') + '.', usun);
    }; });
  }

  function rysujEdycje(root, t) {
    const u = U(), e = edycja(t);
    const zBudzetem = S().turniejeChrono().filter((x) => x.id !== t.id && S().stan().budzet.some((p) => p.turniejId === x.id));
    const wzor = zBudzetem.filter((x) => String(x.dataOd) < String(t.dataOd)).pop() || zBudzetem.pop();

    let h = kafelki([['Przychody', e.przychod, 'zloty'], ['Koszty', e.koszty, 'bursztyn'], ['EBIT', e.ebit, e.ebit >= 0 ? 'zielony' : 'czerwony'], ['Do zapłaty od klubów', e.naleznosc, ''], ['Zebrana gotówka', e.gotowka, '']]);

    /* koszty */
    h += '<div class="bd-dwie"><div class="karta"><div class="karta__naglowek"><h2>Koszty</h2></div>';
    if (!e.dzialy.some((d) => d.grupy.some((g) => g.pozycje.length))) {
      h += '<div class="bd-start">' + (wzor ? '<button class="btn btn--glowny" id="bd-wzor">Weź pozycje i ceny z: ' + u.esc(skrot(wzor)) + '</button>' : '') +
        '<button class="btn' + (wzor ? '' : ' btn--glowny') + '" id="bd-szkielet">Wstaw typowe pozycje</button></div>';
    }
    h += '<div class="tabela-otoczka"><table class="tabela tabela--edycja bd bd--koszty">' + naglowki([['Koszt'], ['Cena jed.', 'num'], ['Ilość', 'num'], ['Rzeczywiste dane', 'num'], ['']]) + '<tbody>';
    e.dzialy.forEach((d) => {
      h += '<tr class="bd-dzial"><td colspan="5">' + (d.staly ? 'Koszty stałe' : 'Koszty zmienne') + ' <button class="btn btn--maly" data-kat-nowa="' + (d.staly ? 's' : 'z') + '">+ Kategoria</button></td></tr>';
      d.grupy.forEach((g) => {
        h += '<tr class="budzet__kat"><td colspan="3"><input class="bd-nazwa" data-kat="' + (d.staly ? 's' : 'z') + '" data-stara="' + u.esc(g.nazwa) + '" value="' + u.esc(g.nazwa) + '" size="' + Math.max(8, g.nazwa.length + 2) + '" aria-label="Nazwa kategorii" autocomplete="off"> <button class="btn btn--maly" data-koszt="' + u.esc(g.nazwa) + '" data-staly="' + (d.staly ? 1 : '') + '" title="Dodaj pozycję: ' + u.esc(g.nazwa) + '">+</button></td>' +
          '<td class="num">' + kw('turnieje', t, 'budzetFaktury.' + kluczGrupy(d.staly, g.nazwa), g.auto, 'Razem ' + g.nazwa) + '</td><td class="akcje">' + (g.umowy ? '' : '<button class="ikonka" data-kat-usun="' + (d.staly ? 's' : 'z') + '" data-nazwa="' + u.esc(g.nazwa) + '" title="Usuń kategorię" aria-label="Usuń kategorię: ' + u.esc(g.nazwa) + '">✕</button>') + '</td></tr>';
        if (g.umowy) h += '<tr><td><a href="#/umowy">Umowy zlecenia</a></td><td></td><td class="num">' + e.umowy.length + '</td><td class="num bd-licz">' + liczbaTxt(g.umowy) + '</td><td></td></tr>';
        g.pozycje.forEach((p) => {
          const a = e.iloscAuto(p);
          h += '<tr><td>' + tekst('budzet', p, 'nazwa', { placeholder: 'nazwa pozycji' }) + '</td><td>' + kw('budzet', p, 'cena') + '</td><td>' + kw('budzet', p, 'ilosc', a === null ? 1 : a) +
            '</td><td>' + kw('budzet', p, 'rzecz', e.kosztAuto(p)) + '</td><td class="akcje">' + krzyzyk('budzet', p.id) + '</td></tr>';
        });
      });
      h += '<tr class="budzet__suma"><td colspan="3">' + (d.staly ? 'Koszty stałe' : 'Koszty zmienne') + ' razem' +
        '</td><td class="num">' + liczbaTxt(d.razem) + '</td><td></td></tr>';
    });
    h += '<tr class="budzet__suma bd-razem"><td colspan="3">Suma kosztów</td><td class="num">' + liczbaTxt(e.koszty) + '</td><td></td></tr></tbody></table></div></div>';

    /* przychody */
    h += '<div class="karta"><div class="karta__naglowek"><h2>Przychody</h2></div><div class="tabela-otoczka"><table class="tabela tabela--edycja bd bd--przychody">' +
      naglowki([['Przychód'], ['Cena jed.', 'num'], ['Szt.', 'num'], ['Razem', 'num'], ['']]) + '<tbody>';
    if (e.zlecenie) {
      h += '<tr class="bd-dzial"><td colspan="5">Zlecenie</td></tr><tr><td>Wynagrodzenie z umowy</td><td>' + kw('turnieje', t, 'wynagrodzenie') + '</td><td></td><td class="num">' + liczbaTxt(n0(t.wynagrodzenie)) + '</td><td></td></tr>';
    } else {
      h += '<tr class="bd-dzial"><td colspan="5">Wpisowe</td></tr>';
      STAWKI.forEach((s) => {
        const x = e.stawki[s.k];
        h += '<tr><td>' + s.nazwa + '</td><td>' + kw('turnieje', t, 'budzetStawki.' + s.k + '.cena', x.autoCena, 'Cena: ' + s.nazwa) + '</td><td>' + kw('turnieje', t, 'budzetStawki.' + s.k + '.ilosc', x.autoIle, 'Ilość: ' + s.nazwa) +
          '</td><td class="num">' + liczbaTxt(x.razem) + '</td><td></td></tr>';
        if (s.k === 'dwa') h += '<tr class="bd-cichy"><td colspan="2">Łączna ilość zawodników</td><td class="num">' + liczbaTxt(e.zawodnicy) + '</td><td></td><td></td></tr>';
      });
      h += '<tr><td>Wpisowe - zespoły</td><td class="num"><a href="#/platnosci?turniej=' + t.id + '" title="Kwotę wpisowego ustawiasz w Płatnościach">' + (e.wpisowe ? liczbaTxt(e.wpisowe) : 'ustaw') + '</a></td><td class="num">' + e.kluby.length + '</td><td class="num">' + liczbaTxt(e.wpisowe * e.kluby.length) + '</td><td></td></tr>';
    }
    const wiersz = (p) => '<tr><td>' + tekst('przychody', p, 'nazwa', { placeholder: 'nazwa pozycji' }) + '</td><td>' + kw('przychody', p, 'cena') + '</td><td>' + kw('przychody', p, 'ilosc', 1) + '</td><td class="num">' + liczbaTxt(e.wartosc(p)) +
      '</td><td class="akcje">' + krzyzyk('przychody', p.id) + '</td></tr>';
    h += '<tr class="budzet__kat"><td colspan="5">Pozostałe przychody <button class="btn btn--maly" data-przychod="Inne" title="Dodaj przychód">+</button></td></tr>' + e.pozostale.map(wiersz).join('') +
      '<tr class="budzet__suma bd-razem"><td colspan="3">Suma przychodów</td><td class="num">' + liczbaTxt(e.przychod) + '</td><td></td></tr>' +
      '<tr class="budzet__kat"><td colspan="3">Sprzedaż sklepowa <button class="btn btn--maly" data-przychod="Sklep" title="Dodaj towar">+</button></td><td>' + kw('turnieje', t, 'budzetSklep', e.sklepAuto, 'Sprzedaż sklepowa razem') + '</td><td></td></tr>' + e.sklep.map(wiersz).join('') +
      '</tbody></table></div><table class="bd-podsum"><tr><td>Suma przychodów</td><td>' + zl(e.przychod) + '</td></tr><tr><td>Suma kosztów</td><td>' + zl(e.koszty) + '</td></tr><tr><td>EBIT</td><td>' + zl(e.ebit) + '</td></tr></table></div></div>';

    /* kluby i sztab */
    const listaOb = Array.from(new Set(PC.seed.OBIEKTY.filter(nocuje).concat(e.obiekty)));
    const KOL = 15;
    h += '<datalist id="bd-obiekty">' + listaOb.map((o) => '<option value="' + u.esc(o) + '">').join('') + '</datalist>' +
      '<div class="karta"><div class="karta__naglowek"><h2>Kluby</h2><a class="btn btn--maly" href="#/zespoly?turniej=' + t.id + '">+ Klub</a></div><div class="tabela-otoczka"><table class="tabela tabela--edycja bd bd--kluby">' +
      naglowki([['L.p.', 'num'], ['Klub / osoba'], ['Pobyt'], ['Zakwaterowanie'], ['Zaw.', 'num'], ['Sztab', 'num'], ['Kier.'], ['Wpisowe', 'num'], ['Do zapłaty', 'num'], ['Obiad I', 'num'], ['Kolacja', 'num'], ['Śniad.', 'num'], ['Obiad II', 'num'], ['Dokument'], ['Gotówka', 'num']]) + '<tbody>';
    GRUPY.forEach((g) => {
      const l = e.gr[g[0]];
      if (!l.length && g[0] === 'nie') return;
      h += '<tr class="budzet__kat"><td colspan="' + KOL + '">' + g[1] + '</td></tr>';
      const spi = g[0] === 'pt' || g[0] === 'sob';
      l.forEach((z, i) => {
        const o = osob(z);
        h += '<tr><td class="num">' + (i + 1) + '</td><td class="mocne">' + u.esc(z.klub || 'Bez nazwy') + '</td><td>' + tekst('zespoly', z, 'przyjazd', { typ: 'select', opcje: POBYTY, puste: false, wartosc: z.przyjazd || 'Do ustalenia' }) + '</td><td>' +
          (g[0] === 'bez' ? '' : tekst('zespoly', Object.assign({}, z, { nocleg: nocuje(z.nocleg) ? z.nocleg : '' }), 'nocleg', { lista: 'bd-obiekty', placeholder: 'obiekt' })) + '</td><td>' +
          kw('zespoly', z, 'liczbaZawodnikow') + '</td><td>' + kw('zespoly', z, 'liczbaSztabu') + '</td><td class="bd-srodek">' + tekst('zespoly', z, 'kierowca', { typ: 'checkbox' }) + '</td><td>' + kw('zespoly', z, 'wplacono') + '</td><td>' + kw('zespoly', z, 'doZaplaty', e.doZaplaty(z)) +
          '</td><td class="num">' + o + '</td><td class="num">' + (spi ? o : '') + '</td><td class="num">' + (spi ? o : '') + '</td><td class="num">' + o + '</td><td>' + tekst('zespoly', z, 'dokument', { typ: 'select', opcje: DOKUMENTY }) + '</td><td>' + kw('zespoly', z, 'gotowka') + '</td></tr>';
      });
      const o = suma(l, osob);
      h += '<tr class="budzet__suma"><td></td><td colspan="3">Suma</td><td class="num">' + suma(l, (z) => z.liczbaZawodnikow) + '</td><td class="num">' + suma(l, (z) => z.liczbaSztabu) + '</td><td class="num">' + l.filter((z) => z.kierowca).length + '</td><td class="num">' + liczbaTxt(suma(l, (z) => z.wplacono)) + '</td><td class="num">' + liczbaTxt(suma(l, e.zaplata)) +
        '</td><td class="num">' + o + '</td><td class="num">' + (spi ? o : '') + '</td><td class="num">' + (spi ? o : '') + '</td><td class="num">' + o + '</td><td></td><td class="num">' + liczbaTxt(suma(l, (z) => z.gotowka)) + '</td></tr>';
    });
    h += '<tr class="budzet__kat"><td colspan="' + KOL + '">Sztab <button class="btn btn--maly" id="bd-sztab" title="Dodaj osobę ze sztabu">+</button></td></tr>';
    e.sztab.forEach((x, i) => {
      const o = n0(x.osoby), s = nocuje(x.nocleg) ? o : 0;
      h += '<tr><td class="num">' + (i + 1) + '</td><td>' + tekst('sztabNoclegi', x, 'nazwa', { placeholder: 'imię albo rola' }) + '</td><td></td><td>' + tekst('sztabNoclegi', x, 'nocleg', { lista: 'bd-obiekty', placeholder: 'bez noclegu' }) + '</td><td>' + kw('sztabNoclegi', x, 'osoby') +
        '</td><td colspan="4"></td><td class="num">' + o + '</td><td class="num">' + s + '</td><td class="num">' + s + '</td><td class="num">' + o + '</td><td></td><td class="akcje">' + krzyzyk('sztabNoclegi', x.id) + '</td></tr>';
    });
    const os = suma(e.sztab, (x) => x.osoby), sp = suma(e.sztab.filter((x) => nocuje(x.nocleg)), (x) => x.osoby);
    h += '<tr class="budzet__suma"><td></td><td colspan="3">Suma</td><td class="num">' + os + '</td><td colspan="4"></td><td class="num">' + os + '</td><td class="num">' + sp + '</td><td class="num">' + sp + '</td><td class="num">' + os + '</td><td colspan="2"></td></tr></tbody></table></div></div>';

    root.innerHTML = h;
    const klik = (sel, fn) => { const b = root.querySelector(sel); if (b) b.onclick = fn; };
    klik('#bd-wzor', () => zPoprzedniej(t, wzor));
    klik('#bd-szkielet', () => szkielet(t));
    klik('#bd-sztab', () => dodaj('sztabNoclegi', { turniejId: t.id, nocleg: '', osoby: 1 }));
    const nowyKoszt = (kategoria, staly) => dodaj('budzet', { turniejId: t.id, kategoria: kategoria, typ: staly ? 'Stały' : 'Zmienny', cena: null, ilosc: null });
    root.querySelectorAll('[data-koszt]').forEach((b) => { b.onclick = () => nowyKoszt(b.dataset.koszt, b.dataset.staly); });
    podepnijKategorie(root, t, e);
    root.querySelectorAll('[data-przychod]').forEach((b) => { b.onclick = () => dodaj('przychody', { turniejId: t.id, kategoria: b.dataset.przychod, cena: null, ilosc: null }); });
    podepnij(root);
  }

  /* ---------- łączny budżet sezonu ---------- */

  const rokT = (t) => Number(String(t.dataOd || '').slice(0, 4)) || new Date().getFullYear();
  /* „2026-1” to wiosna, „2026-2” jesień */
  const sezonT = (t) => rokT(t) + '-' + (Number(String(t.dataOd || '').slice(5, 7)) >= 8 ? 2 : 1);
  const nazwaSezonu = (s) => (s.slice(-1) === '2' ? 'jesień ' : 'wiosna ') + s.slice(0, 4);
  const skrot = (t) => t.typ !== 'Zlecenie' && t.rocznik ? t.rocznik + ' · ' + U().fmtData(t.dataOd).slice(0, 5) : t.nazwa || 'Turniej';

  function rysujSezon(root, sezony, akt) {
    const u = U(), d = S().stan();
    const najnowszy = sezony[sezony.length - 1];
    if (sezony.indexOf(sezonWybrany) === -1) sezonWybrany = akt ? sezonT(akt) : najnowszy;
    const sez = sezonWybrany;
    const dzial = (x) => x.grupa || (x.typ === 'Przychód' ? 'Sponsoring' : 'Koszty ogólne');
    /* tylko działy, które widać: pozycja z działu usuniętego z budżetu nie zmienia zysku */
    const wSezonie = (s) => d.cykl.filter((x) => (x.sezon || najnowszy) === s && DZIALY_CYKLU.concat(SKLEP).indexOf(dzial(x)) !== -1);
    const cykl = wSezonie(sez), g = (nazwa) => cykl.filter((x) => dzial(x) === nazwa), razem = (nazwa) => suma(g(nazwa), (x) => x.kwota);
    const edycje = S().turniejeChrono().filter((t) => sezonT(t) === sez).map((t) => ({ t: t, e: edycja(t) }));
    const ebit = suma(edycje, (x) => x.e.ebit), udzial = edycje.length ? (razem('Sponsoring') - razem('Zamówienia całościowe')) / edycje.length : 0;
    const turniejowa = ebit + razem('Sponsoring') - razem('Zamówienia całościowe');
    const zysk = turniejowa - razem('Inwestycje') - razem('Koszty ogólne');
    const sklep = suma(edycje, (x) => x.e.sklepRazem), zyskSklepu = sklep - razem(SKLEP);
    const starsze = sezony.filter((s) => s < sez && wSezonie(s).length).pop();
    const STATUSY = PC.seed.STATUSY_KWOTY;

    let h = '<div class="bd-wybor">' + sezony.map((s) => '<button class="btn btn--maly' + (s === sez ? ' is-wybrany' : '') + '" data-sezon="' + s + '">' + nazwaSezonu(s) + '</button>').join('') + '</div>' +
      kafelki([['Zysk z turniejów', turniejowa, turniejowa >= 0 ? 'zloty' : 'czerwony'], ['Zysk', zysk, zysk >= 0 ? 'zielony' : 'czerwony'], ['Zysk ze sklepu', zyskSklepu, zyskSklepu >= 0 ? 'zielony' : 'czerwony']]);
    const pozycje = (l) => l.map((x) => '<tr><td>' + tekst('cykl', x, 'nazwa', { placeholder: 'nazwa pozycji' }) + '</td><td>' + kw('cykl', x, 'kwota') + '</td><td>' + tekst('cykl', x, 'status', { typ: 'select', opcje: STATUSY, puste: false, wartosc: x.status || 'Prognoza' }) + '</td><td class="akcje">' + krzyzyk('cykl', x.id) + '</td></tr>').join('');
    const naglowekDzialu = (k) => '<tr class="budzet__kat"><td>' + k + ' <button class="btn btn--maly" data-cykl="' + k + '" title="Dodaj pozycję: ' + k + '">+</button></td><td class="num">' + liczbaTxt(razem(k)) + '</td><td colspan="2"></td></tr>';

    h += '<div class="bd-dwie"><div class="karta"><div class="karta__naglowek"><h2>Działalność turniejowa</h2></div>';
    if (!cykl.length) h += '<div class="bd-start">' + (starsze ? '<button class="btn btn--glowny" id="bd-wzor">Weź pozycje z: ' + nazwaSezonu(starsze) + '</button>' : '') + '<button class="btn' + (starsze ? '' : ' btn--glowny') + '" id="bd-szkielet">Wstaw typowe pozycje</button></div>';
    h += '<div class="tabela-otoczka"><table class="tabela tabela--edycja bd bd--sezon">' + naglowki([['Pozycja'], ['Kwota', 'num'], ['Status'], ['']]) + '<tbody><tr class="budzet__kat"><td>Zysk z działalności turniejowej</td><td class="num">' + liczbaTxt(turniejowa) + '</td><td colspan="2"></td></tr>' +
      edycje.map((x) => '<tr><td><a href="#" data-edycja="' + x.t.id + '">' + u.esc(skrot(x.t)) + '</a></td><td class="num" title="EBIT edycji plus jej część sponsoringu, minus część zamówień całościowych">' + liczbaTxt(x.e.ebit + udzial) + '</td><td>' + tekst('turnieje', x.t, 'budzetStatus', { typ: 'select', opcje: STATUSY, puste: false, wartosc: x.t.budzetStatus || 'Prognoza' }) + '</td><td></td></tr>').join('') +
      DZIALY_CYKLU.map((k) => naglowekDzialu(k) + pozycje(g(k))).join('') + '<tr class="budzet__suma bd-razem"><td>Zysk</td><td class="num">' + liczbaTxt(zysk) + '</td><td colspan="2"></td></tr></tbody></table></div></div>';

    h += '<div><div class="karta"><div class="karta__naglowek"><h2>Sklep</h2></div><div class="tabela-otoczka"><table class="tabela tabela--edycja bd bd--sezon">' + naglowki([['Pozycja'], ['Kwota', 'num'], ['Status'], ['']]) +
      '<tbody><tr class="budzet__kat"><td>Przychód z działalności sklepu</td><td class="num">' + liczbaTxt(sklep) + '</td><td colspan="2"></td></tr>' +
      edycje.map((x) => '<tr><td>' + u.esc(skrot(x.t)) + '</td><td>' + kw('turnieje', x.t, 'budzetSklep', x.e.sklepAuto, 'Sklep ' + skrot(x.t)) + '</td><td colspan="2"></td></tr>').join('') + naglowekDzialu(SKLEP) + pozycje(g(SKLEP)) +
      '<tr class="budzet__suma bd-razem"><td>Zysk</td><td class="num">' + liczbaTxt(zyskSklepu) + '</td><td colspan="2"></td></tr></tbody></table></div></div>';
    const zaw = suma(edycje, (x) => x.e.zawodnicy), zesp = suma(edycje, (x) => x.e.kluby.length);
    h += '<div class="karta"><div class="karta__naglowek"><h2>Zamówienia</h2></div><div class="tabela-otoczka"><table class="tabela bd"><thead><tr><th>Edycja</th><th class="num">Zespoły</th><th class="num">Zawodnicy</th><th class="num">Worki i dyplomy</th></tr></thead><tbody>' +
      edycje.map((x) => '<tr><td>' + u.esc(skrot(x.t)) + '</td><td class="num">' + x.e.kluby.length + '</td><td class="num">' + x.e.zawodnicy + '</td><td class="num">' + (x.e.zawodnicy + x.e.kluby.length) + '</td></tr>').join('') +
      '<tr class="budzet__suma"><td>Razem</td><td class="num">' + zesp + '</td><td class="num">' + zaw + '</td><td class="num">' + (zaw + zesp) + '</td></tr></tbody></table></div></div></div></div>';

    root.innerHTML = h;
    root.querySelectorAll('[data-sezon]').forEach((b) => { b.onclick = () => { sezonWybrany = b.dataset.sezon; S().odswiez(); }; });
    root.querySelectorAll('[data-edycja]').forEach((b) => { b.onclick = (ev) => { ev.preventDefault(); zakladka = 'edycja'; S().ustawAktywny(b.dataset.edycja); S().odswiez(); }; });
    root.querySelectorAll('[data-cykl]').forEach((b) => { b.onclick = () => dodaj('cykl', { sezon: sez, grupa: b.dataset.cykl, typ: b.dataset.cykl === 'Sponsoring' ? 'Przychód' : 'Koszt', kwota: null, status: 'Prognoza' }); });
    const wz = root.querySelector('#bd-wzor'), sz = root.querySelector('#bd-szkielet');
    if (wz) wz.onclick = () => S().zmien((b) => { wSezonie(starsze).forEach((x) => b.cykl.push(Object.assign({}, x, { id: u.uid('cyk'), sezon: sez, grupa: dzial(x), status: 'Prognoza' }))); });
    if (sz) sz.onclick = () => S().zmien((b) => { PC.seed.SZKIELET_CYKLU.forEach((x) => b.cykl.push(Object.assign({ id: u.uid('cyk'), sezon: sez, kwota: null }, x))); });
    podepnij(root);
  }

  /* ---------- całość ---------- */

  const kafelki = (l) => '<div class="kafelki">' + l.map((x) => '<div class="kafelek' + (x[2] ? ' kafelek--' + x[2] : '') + '"><div class="kafelek__etykieta">' + x[0] + '</div><div class="kafelek__wartosc" style="font-size:22px">' + zl(x[1]) + '</div></div>').join('') + '</div>';

  function render(root, params) {
    if (params && params.turniej) { zakladka = 'edycja'; if (params.turniej !== (S().aktywnyTurniej() || {}).id) S().ustawAktywny(params.turniej); }
    const u = U(), turnieje = S().turniejeChrono(), akt = S().aktywnyTurniej();
    if (!turnieje.length) { root.innerHTML = u.bezTurnieju(); return; }
    /* jak w arkuszu: zakładki edycji z sezonu turnieju wybranego w menu, a za nimi zestawienia */
    const sezony = Array.from(new Set(turnieje.map(sezonT))).sort();
    const edycje = turnieje.filter((t) => sezonT(t) === sezonT(akt));
    root.innerHTML = '<div class="bd-gora"><div class="zakladki bd-zakladki">' +
      edycje.map((t) => '<button data-zak="edycja" data-t="' + t.id + '" class="' + (zakladka === 'edycja' && t.id === akt.id ? 'is-aktywna' : '') + '" title="' + u.esc(u.etykietaTurnieju(t)) + '">' + u.esc(skrot(t)) + '</button>').join('') +
      '<button data-zak="sezon" class="' + (zakladka === 'sezon' ? 'is-aktywna' : '') + '">Łączny budżet</button></div>' +
      '<div class="bd-akcje"><button class="btn btn--maly" id="csv">CSV</button><button class="btn btn--maly" id="druk">Drukuj</button>' + PC.util.guzikPDF('druk', 'btn--maly') + '</div></div><div id="tresc-budzet"></div>';
    root.querySelectorAll('[data-zak]').forEach((b) => {
      b.onclick = () => {
        zakladka = b.dataset.zak;
        if (zakladka === 'sezon') sezonWybrany = sezonT(akt);
        if (b.dataset.t && b.dataset.t !== akt.id) S().ustawAktywny(b.dataset.t); else render(root, {});
      };
    });
    const cel = root.querySelector('#tresc-budzet');
    root.querySelector('#csv').onclick = () => eksport(cel);
    root.querySelector('#druk').onclick = () => PC.util.druk();
    if (zakladka === 'sezon') rysujSezon(cel, sezony, akt); else rysujEdycje(cel, akt);
  }

  /* CSV z tego, co widać: wartość pola, a w pustym to, co policzył panel */
  function eksport(cel) {
    const u = U(), wartosc = (td) => {
      const kat = td.querySelector('.bd-nazwa'); if (kat) return kat.value;
      const p = td.querySelector('.kom');
      if (p) return p.type === 'checkbox' ? (p.checked ? 'tak' : '') : (p.value || (p.classList.contains('kw') ? p.placeholder : '')).replace(/[\u00a0\u202f]/g, '');
      const k = td.cloneNode(true);
      k.querySelectorAll('button, select').forEach((x) => x.remove());
      return k.textContent.trim().replace(/(\d)[\u00a0\u202f](?=\d)/g, '$1').replace(/[\u00a0\u202f]/g, ' ');
    };
    const wiersze = [];
    cel.querySelectorAll('table').forEach((tab) => {
      if (tab.classList.contains('bd-podsum')) return;
      const h = tab.closest('.karta').querySelector('h2');
      if (h) wiersze.push([h.textContent]);
      tab.querySelectorAll('tr').forEach((tr) => {
        const w = [];
        Array.from(tr.cells).forEach((c) => { w.push(wartosc(c)); for (let i = 1; i < c.colSpan; i++) w.push(''); });
        wiersze.push(w);
      });
      wiersze.push([]);
    });
    const nazwa = zakladka === 'sezon' ? nazwaSezonu(sezonWybrany) : skrot(S().aktywnyTurniej());
    u.pobierz('budzet-' + kl(nazwa).replace(/ /g, '-') + '.csv', u.csv(wiersze[0] || [], wiersze.slice(1)), 'text/csv');
  }

  return { tytul: 'Budżet', podtytul: 'Edycje i cały sezon', render: render, policz: policz, edycja: edycja, sezonT: sezonT, nazwaSezonu: nazwaSezonu };
})();

/* Widok: Noclegi - zespoły rozdzielone na obiekty i pokoje oraz plik Excel dla ośrodka.
   Organizator podaje pulę obiektu, czyli ile jest pokoi jakiej wielkości: ustawienia.pulaPokoi[obiekt] = { 2: 10, 3: 4 }.
   Numery nadaje ośrodek. Obiekt bez puli dostaje spis potrzebnych pokoi. Przydział: turniej.noclegi.pokoje, wielkość pokoju
   w polu miejsca, obiekt i termin zespołu: zespol.nocleg i zespol.przyjazd.
   Dane ośrodka z linku (osrodek.py): ustawienia.osrodki[obiekt] = { url, adres, odleglosc, zameldowanie, wyzywienie, pokoje, miejsce, foto }.
   Dopóki mają czeka, czekają na akceptację i nie wchodzą do zaproszenia; przed to dane sprzed odczytu. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.noclegi = (function () {
  const U = () => PC.util, S = () => PC.store;
  const DO = 'Do ustalenia', BEZ = 'Bez noclegu', ROLE = ['zawodnicy', 'sztab', 'kierowca'], PRZED = { zawodnicy: '', sztab: 'Sztab ', kierowca: 'Kierowca ' };
  const otwarte = {}, wieksze = {}, dane = {};
  let czyta = '';
  /* wybrana zakładka obiektu, osobno dla turnieju; zostaje po odświeżeniu strony */
  const KZ = 'noclegi-zakladka';
  const zakladki = () => { try { return JSON.parse(sessionStorage.getItem(KZ)) || {}; } catch (e) { return {}; } };
  const wybierz = (t, o) => { try { sessionStorage.setItem(KZ, JSON.stringify(Object.assign(zakladki(), { [t.id]: o }))); } catch (e) { /* bez pamięci przeglądarki zostaje pierwsza zakładka */ } };

  /* ---------- dane ---------- */

  const potrzeba = (z) => ({ zawodnicy: Number(z.liczbaZawodnikow) || 0, sztab: Number(z.liczbaSztabu) || 0, kierowca: z.kierowca ? 1 : 0 });
  const razem = (z) => { const p = potrzeba(z); return p.zawodnicy + p.sztab + p.kierowca; };
  const obiekty = () => PC.seed.OBIEKTY.filter((o) => o !== DO && o !== BEZ);
  const gdzie = (z) => z.przyjazd === BEZ || z.nocleg === BEZ ? BEZ : obiekty().indexOf(z.nocleg) !== -1 ? z.nocleg : DO;
  const zespoly = (t) => S().zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
  const kolejnosc = (z) => ({ 'Od piątku': 0, 'Od soboty': 1 }[z.przyjazd] === undefined ? 2 : { 'Od piątku': 0, 'Od soboty': 1 }[z.przyjazd]);
  const wObiekcie = (t, o) => zespoly(t).filter((z) => gdzie(z) === o).sort((a, b) => kolejnosc(a) - kolejnosc(b) || String(a.klub).localeCompare(String(b.klub), 'pl'));
  /* Dawniej obiekt miał pokoje wpisane po numerach (pokojeObiektow, w przydziale pokojId): liczą się do puli według miejsc. */
  const zNumerami = (o) => ((S().stan().ustawienia || {}).pokojeObiektow || {})[o] || [];
  function pula(o) {
    const p = ((S().stan().ustawienia || {}).pulaPokoi || {})[o];
    if (p) return p;
    return zNumerami(o).reduce((a, x) => { const m = Number(x.miejsca) || 0; if (m) a[m] = (a[m] || 0) + 1; return a; }, {});
  }
  const wielkosci = (o) => Object.keys(pula(o)).map(Number).filter((m) => pula(o)[m] > 0).sort((a, b) => a - b);
  const miejsca = (p) => p.miejsca !== undefined ? Number(p.miejsca) || 0 : Number((zNumerami(p.obiekt).find((x) => x.id === p.pokojId) || {}).miejsca) || 0;
  const wolnych = (o, ps, m) => (pula(o)[m] || 0) - ps.filter((p) => p.obiekt === o && miejsca(p) === m).length;
  /* najmniejszy wolny pokój, w którym zmieszczą się wszyscy, a gdy takiego nie ma, największy */
  const dobierz = (o, ps, ile) => { const w = wielkosci(o).filter((m) => wolnych(o, ps, m) > 0); return w.find((m) => m >= ile) || w[w.length - 1] || 0; };
  const wPokoju = (o) => Number(((S().stan().ustawienia || {}).osobWPokoju || {})[o]) || 2;
  const suma = (l) => l.reduce((a, p) => a + (Number(p.osob) || 0), 0);

  /* przydział obiektu: najpierw zespoły w swojej kolejności, potem pozostali goście (sędziowie, obsługa) */
  function pokoje(t, o) {
    const zs = wObiekcie(t, o), l = ((t.noclegi || {}).pokoje || []).filter((p) => p.obiekt === o), nr = (p) => p.zespolId ? zs.findIndex((z) => z.id === p.zespolId) : zs.length;
    return l.filter((p) => nr(p) !== -1).map((p, i) => ({ p, i })).sort((a, b) => nr(a.p) - nr(b.p) || ROLE.indexOf(a.p.rola) - ROLE.indexOf(b.p.rola) || a.i - b.i).map((x) => x.p);
  }
  const zesp = (p) => p.zespolId ? S().znajdz('zespoly', p.zespolId) : null;
  const nazwa = (p) => { const z = zesp(p); return p.nazwa || (z ? PRZED[p.rola] + (z.klub || '') : ''); };
  const od = (p) => { const z = zesp(p); return z ? z.przyjazd || DO : p.od || DO; };
  const przydzielone = (t, z) => suma(((t.noclegi || {}).pokoje || []).filter((p) => p.zespolId === z.id && p.obiekt === z.nocleg));

  function zapisz(t, fn) {
    const n = t.noclegi || { pokoje: [] };
    if (!Array.isArray(n.pokoje)) n.pokoje = [];
    fn(n);
    S().aktualizujCicho('turnieje', t.id, { noclegi: n });
  }
  function ustaw(klucz, o, wartosc) {
    const u = S().stan().ustawienia;
    u[klucz] = Object.assign({}, u[klucz], { [o]: wartosc });
    S().zapisz();
  }

  /* po tyle samo osób; jedna osoba nie zostaje sama, tylko dochodzi do innych */
  function rozmiary(n, ile) {
    if (n <= 0) return [];
    let k = Math.ceil(n / ile);
    if (k > 1 && ile > 1 && Math.floor(n / k) < 2) k--;
    return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
  }

  /* Dzieli zespoły, którym nie zgadza się liczba osób w pokojach. Zgodne przydziały zostają, także ułożone ręcznie,
     chyba że ich pokoje nie mieszczą się w puli. */
  function podziel(t, o) {
    const zPuli = wielkosci(o).length > 0;
    let zabraklo = 0;
    zapisz(t, (n) => {
      const zs = wObiekcie(t, o), ids = zs.map((z) => z.id), braki = [];
      let ps = n.pokoje.filter((p) => p.obiekt === o && (!p.zespolId || ids.indexOf(p.zespolId) !== -1));
      const reszta = n.pokoje.filter((p) => p.obiekt !== o), zostaja = [];
      const wPuli = (l) => !zPuli || l.every((p, i) => { const m = miejsca(p); return m >= (Number(p.osob) || 0) && wolnych(o, zostaja, m) > l.slice(0, i).filter((x) => miejsca(x) === m).length; });
      ps.filter((p) => !p.zespolId).forEach((p) => {
        if (zPuli && !wPuli([p])) p.miejsca = dobierz(o, zostaja, Number(p.osob) || 1);
        zostaja.push(p);
      });
      zs.forEach((z) => { const p = potrzeba(z); ROLE.forEach((r) => {
        const ma = ps.filter((x) => x.zespolId === z.id && x.rola === r);
        if (suma(ma) === p[r] && wPuli(ma)) zostaja.push(...ma); else braki.push({ z, r, ile: p[r] });
      }); });
      const nowy = (b, osob, m) => ({ id: U().uid('pok'), obiekt: o, zespolId: b.z.id, rola: b.r, osob, miejsca: m || '', nazwa: '', uwagi: '' });
      /* Z puli: układ, w którym nikt nie śpi sam, a gdy brakuje w nim miejsc, układ ciaśniejszy. */
      const uloz = (ciasno) => {
        const w = zostaja.slice(); let bez = 0;
        braki.forEach((b) => {
          let zostalo = b.ile;
          while (zostalo > 0) {
            const m = dobierz(o, w, zostalo);
            if (!m) { bez += zostalo; break; }
            const ile = m >= zostalo ? zostalo : !ciasno && m > 2 && zostalo - m === 1 ? m - 1 : m;
            w.push(nowy(b, ile, m)); zostalo -= ile;
          }
        });
        return { w, bez };
      };
      if (zPuli) {
        const a = uloz(false), c = a.bez ? uloz(true) : a, x = c.bez < a.bez ? c : a;
        ps = x.w; zabraklo = x.bez;
      } else {
        braki.forEach((b) => (b.r === 'zawodnicy' ? rozmiary(b.ile, wPokoju(o)) : b.r === 'sztab' ? Array.from({ length: Math.ceil(b.ile / 2) }, (_, i) => Math.min(2, b.ile - 2 * i)) : b.ile ? [1] : []).forEach((x) => zostaja.push(nowy(b, x))));
        ps = zostaja;
      }
      n.pokoje = reszta.concat(ps);
    });
    if (zabraklo) U().toast('Zabrakło miejsc dla ' + zabraklo + ' ' + U().odmiana(zabraklo, 'osoby', 'osób', 'osób') + '.', 'blad');
  }

  /* ---------- dane ośrodka ---------- */

  const POLA_OS = [['adres', 'Adres', ''], ['odleglosc', 'Odległość od boiska', 'np. 3 km'], ['zameldowanie', 'Zameldowanie i wymeldowanie', ''], ['wyzywienie', 'Wyżywienie', ''], ['pokoje', 'Pokoje', ''], ['miejsce', 'Na miejscu', '']];
  const osrodek = (o) => ((S().stan().ustawienia || {}).osrodki || {})[o] || {};
  /* to, co organizator zaakceptował */
  const przyjety = (o) => osrodek(o).czeka ? osrodek(o).przed || {} : osrodek(o);
  const jestLink = (x) => /^(https?:\/\/|www\.)\S+$|^[^\s@\/]+\.[a-z]{2,}(\/\S*)?$/i.test(x);

  /* treść strony noclegu w zaproszeniu */
  function opis(o) {
    const d = przyjety(o), w = (k) => String(d[k] || '').trim(), l = [];
    if (w('adres')) l.push(w('adres'));
    if (w('odleglosc')) l.push('- Odległość od boiska: ' + w('odleglosc'));
    [['zameldowanie', 'Zameldowanie'], ['wyzywienie', 'Wyżywienie'], ['pokoje', 'Pokoje']].forEach((x) => { if (w(x[0])) l.push('- ' + x[1] + ': ' + w(x[0])); });
    if (w('miejsce')) l.push('- Na miejscu: ' + w('miejsce').split('\n').map((x) => x.trim()).filter(Boolean).join(', '));
    return l.join('\n');
  }

  /* nazwa obiektu jest też kluczem, więc zmienia się wszędzie, gdzie obiekt stoi */
  function zmienNazwe(o, n) {
    const d = S().stan(), u = d.ustawienia;
    if (!n || n === o || PC.seed.OBIEKTY.some((x) => x !== o && x.toLowerCase() === n.toLowerCase())) return o;
    d.profil.obiektyNoclegowe = obiekty().map((x) => x === o ? n : x).join('\n');
    ['osrodki', 'pulaPokoi', 'osobWPokoju', 'pokojeObiektow'].forEach((k) => { if (u[k] && u[k][o] !== undefined) { u[k][n] = u[k][o]; delete u[k][o]; } });
    if (u.kolejnoscNoclegow) u.kolejnoscNoclegow = u.kolejnoscNoclegow.map((x) => x === o ? n : x);
    d.zespoly.forEach((z) => { if (z.nocleg === o) z.nocleg = n; });
    d.turnieje.forEach((t) => {
      ((t.noclegi || {}).pokoje || []).forEach((p) => { if (p.obiekt === o) p.obiekt = n; });
      ((t.zaproszenie || {}).strony || []).forEach((x) => { if (x.id === 'nocleg-' + U().klucz(o)) x.id = 'nocleg-' + U().klucz(n); });
    });
    [otwarte, wieksze, dane].forEach((x) => { x[n] = x[o]; delete x[o]; });
    return n;
  }

  /* Panel czyta stronę ośrodka i pokazuje dane do akceptacji. Bez linku sam szuka jej po nazwie. o puste zakłada nowy obiekt.
     Nowy link podmienia dane, w pozostałych przypadkach wchodzą tylko puste pola. */
  function rozloz(root, t, url, o) {
    if (czyta) return;
    czyta = o || url; render(root);
    fetch('/api/osrodek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url, nazwa: o || '', adres: o ? osrodek(o).adres || '' : '', boisko: t.miejsce || '', odleglosc: o ? osrodek(o).odleglosc || '' : '' }) }).then((r) => r.json()).then((d) => {
      if (!d.ok) throw new Error(d.blad || 'Strona się nie odczytała.');
      czyta = '';
      const p = S().stan().profil, nazwa = String(d.nazwa).trim(), jest = o || obiekty().find((x) => x.toLowerCase() === nazwa.toLowerCase()), k = jest || nazwa, stare = przyjety(k), teraz = osrodek(k), podmien = !!url && url !== teraz.url, nowe = { url: d.url, czeka: true, nowy: !jest, przed: Object.keys(stare).length ? stare : null, zdjecia: d.zdjecia || [], foto: teraz.foto || '' };
      ['adres', 'zameldowanie', 'wyzywienie', 'pokoje', 'miejsce', 'odleglosc'].forEach((x) => { nowe[x] = (podmien && x !== 'odleglosc' ? d[x] || teraz[x] : teraz[x] || d[x]) || ''; });
      if (!jest) p.obiektyNoclegowe = obiekty().concat(k).join('\n');
      dane[k] = true; ustaw('osrodki', k, nowe); wybierz(t, k);
    }).catch((e) => { czyta = ''; U().toast(e.message, 'blad'); }).then(() => { if (root.isConnected && root.querySelector('.nc')) render(root); });
  }

  function daneHTML(o) {
    const u = U(), d = osrodek(o), trwa = czyta === o;
    return '<div class="nc__lista nc__dane"><form class="nc__link" data-nc-link novalidate><input class="pole-inline" name="url" aria-label="Link do strony ośrodka" placeholder="Wklej link do strony ośrodka" value="' + u.esc(d.url || '') + '"' + (trwa ? ' disabled' : '') + '><button class="btn"' + (czyta ? ' disabled' : '') + '>' + (trwa ? 'Szukam danych…' : 'Wypełnij z AI') + '</button></form>' +
      '<div class="nc__pola"><label>Nazwa<input class="pole-inline" data-nc-os="nazwa" value="' + u.esc(o) + '"></label>' + POLA_OS.map((x) => '<label' + (x[0] === 'miejsce' ? ' class="nc__szerokie"' : '') + '>' + x[1] + (x[0] === 'miejsce' ? '<textarea class="pole-inline" rows="' + Math.max(3, String(d.miejsce || '').split('\n').length) + '" data-nc-os="miejsce">' + u.esc(d.miejsce || '') + '</textarea>'
        : '<input class="pole-inline" data-nc-os="' + x[0] + '" placeholder="' + x[2] + '" value="' + u.esc(d[x[0]] || '') + '">') + '</label>').join('') + '</div>' +
      '<div class="nc__foto">' + (d.foto ? '<span class="is-wybrane"><img src="' + u.esc(d.foto) + '" alt="Zdjęcie ośrodka"><button class="ikonka" data-nc-bezfoto title="Usuń zdjęcie" aria-label="Usuń zdjęcie">✕</button></span>'
        : (d.czeka ? d.zdjecia || [] : []).map((x) => '<button type="button" data-nc-foto="' + u.esc(x) + '" aria-label="Wybierz to zdjęcie" hidden><img src="' + u.esc(x) + '" alt="" referrerpolicy="no-referrer"></button>').join('')) +
        '<button type="button" class="btn btn--maly" data-nc-wgraj>' + (d.foto ? 'Zmień zdjęcie' : 'Wgraj zdjęcie') + '</button></div>' +
      (d.czeka ? '<div class="nc__zgoda"><button class="btn btn--glowny" data-nc-akceptuj>Akceptuj</button><button class="btn" data-nc-odrzuc>Odrzuć</button></div>' : '') + '</div>';
  }

  function podepnijDane(root, k, t, o) {
    const s = S(), d = osrodek(o), pisz = (x) => ustaw('osrodki', o, Object.assign({}, osrodek(o), x)), q = (x) => k.querySelector(x);
    q('[data-nc-link]').onsubmit = (e) => { e.preventDefault(); rozloz(root, t, e.target.elements.url.value.trim(), o); };
    k.querySelectorAll('[data-nc-os]').forEach((el) => { el.onchange = () => {
      const p = el.getAttribute('data-nc-os'), v = el.value.trim();
      if (p !== 'nazwa') { pisz({ [p]: v }); return; }
      const n = zmienNazwe(o, v);
      if (n === o) { el.value = o; if (v && v !== o) U().toast('Taki obiekt już jest.', 'blad'); return; }
      s.zapisz(); wybierz(t, n);
      setTimeout(() => { if (root.isConnected && root.querySelector('.nc')) render(root); }, 0);
    }; });
    /* ze strony ośrodka zostają tylko duże zdjęcia, najwyżej osiem */
    let ile = 0;
    k.querySelectorAll('[data-nc-foto]').forEach((b) => {
      const i = b.querySelector('img'), adres = b.getAttribute('data-nc-foto'), sprawdz = () => { if (i.naturalWidth >= 600 && i.naturalHeight >= 350 && i.naturalWidth < i.naturalHeight * 3 && ile < 8) { ile++; b.hidden = false; } };
      if (i.complete) sprawdz(); else i.onload = sprawdz;
      b.onclick = () => {
        b.disabled = true;
        fetch('/api/osrodek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zdjecie: adres }) }).then((r) => r.json())
          .then((w) => { if (!w.ok) throw new Error(w.blad || 'Zdjęcie się nie pobrało.'); pisz({ foto: w.adres }); if (root.isConnected && root.querySelector('.nc')) render(root); })
          .catch((e) => { b.disabled = false; U().toast(e.message, 'blad'); });
      };
    });
    q('[data-nc-wgraj]').onclick = () => PC.obrazy.wybierz({ maks: 1800 }, (a) => { pisz({ foto: a[0] }); render(root); });
    if (q('[data-nc-bezfoto]')) q('[data-nc-bezfoto]').onclick = () => { pisz({ foto: '' }); render(root); };
    if (!d.czeka) return;
    q('[data-nc-akceptuj]').onclick = () => {
      const x = Object.assign({}, osrodek(o)); ['czeka', 'przed', 'nowy', 'zdjecia'].forEach((y) => { delete x[y]; });
      dane[o] = false; ustaw('osrodki', o, x); PC.widoki.zaproszenie.dodajNocleg(t, o); render(root);
      U().toast(PC.widoki.zaproszenie.dokument(t).strony.some((y) => y.dok === 'nocleg-' + U().klucz(o)) ? 'Dane ośrodka są w zaproszeniu.' : 'Zapisano.');
    };
    q('[data-nc-odrzuc]').onclick = () => {
      const x = osrodek(o), pusty = x.nowy && !s.stan().zespoly.some((z) => z.nocleg === o) && !s.stan().turnieje.some((y) => pokoje(y, o).length);
      dane[o] = false;
      if (pusty) { usun(o); wybierz(t, DO); } else ustaw('osrodki', o, x.przed || {});
      render(root);
    };
  }

  function usun(o) {
    const d = S().stan();
    d.profil.obiektyNoclegowe = obiekty().filter((x) => x !== o).join('\n');
    if (d.ustawienia.osrodki) delete d.ustawienia.osrodki[o];
    S().zapisz();
  }

  /* ---------- widok ---------- */

  function render(root, params) {
    if (params && params.turniej) S().ustawAktywny(params.turniej);
    const u = U(), t = S().aktywnyTurniej();
    if (!t) { root.innerHTML = u.bezTurnieju(); return; }
    const zs = zespoly(t), ob = obiekty();
    if (!zs.length) { root.innerHTML = '<div class="karta">' + u.pusto('Na ten turniej nie ma jeszcze zgłoszeń.', '<a class="btn btn--glowny" href="#/zespoly">Przejdź do zapisów</a>') + '</div>'; return; }
    const bez = wObiekcie(t, BEZ);
    const zak = [[DO, 'Zespoły']].concat(ob.map((o) => [o, o]), bez.length ? [[BEZ, BEZ]] : []);
    /* kolejność ułożona przeciąganiem; nowy obiekt staje na końcu */
    const kol = S().stan().ustawienia.kolejnoscNoclegow || [], miejsce = (x) => kol.indexOf(x[0]) === -1 ? kol.length : kol.indexOf(x[0]);
    zak.sort((a, b) => miejsce(a) - miejsce(b));
    const w = zak.find((x) => x[0] === zakladki()[t.id]) || zak[0], osob = (o) => wObiekcie(t, o).reduce((a, z) => a + razem(z), 0);
    const stary = root.querySelector('.nc__zak'), x0 = stary ? stary.scrollLeft : 0;
    root.innerHTML = '<div class="nc"><div class="nc__zak"><div class="nc__rzad" role="tablist">' +
      zak.map((x) => '<button role="tab" draggable="true" data-nc-zak="' + u.esc(x[0]) + '" aria-selected="' + (x === w) + '">' + u.esc(x[1]) + '<b>' + (x[0] === DO ? zs.length : osob(x[0]) + ' os.') + '</b></button>').join('') + '</div>' +
      '<form class="nc__nowy" id="nc-nowy" novalidate><input class="pole-inline" name="o" aria-label="Nazwa obiektu albo link do jego strony" placeholder="Nazwa albo link do strony" hidden><button class="btn"' + (czyta && !ob.some((x) => x === czyta) ? ' disabled>Czytam stronę…' : '>+ Obiekt') + '</button></form></div>' +
      (w[0] === DO ? listaZespolow(t, zs) : karta(t, w[0], w[1], wObiekcie(t, w[0]))) + '</div>';
    /* na telefonie wybrana zakładka ma być widoczna w całości */
    const pasek = root.querySelector('.nc__zak'), b = root.querySelector('[data-nc-zak][aria-selected=true]');
    pasek.scrollLeft = x0;
    const p = pasek.getBoundingClientRect(), r = b.getBoundingClientRect();
    if (r.left < p.left) pasek.scrollLeft -= p.left - r.left + 12; else if (r.right > p.right) pasek.scrollLeft += r.right - p.right + 12;
    podepnij(root, t);
  }

  function karta(t, o, tytul, zs) {
    const u = U(), obiekt = o !== DO && o !== BEZ, ps = obiekt ? pokoje(t, o) : [], l = obiekt ? wielkosci(o) : [], osob = zs.reduce((a, z) => a + razem(z), 0);
    const miejsc = l.reduce((a, m) => a + m * pula(o)[m], 0);
    return '<section class="karta nc__obiekt" data-nc-obiekt="' + u.esc(o) + '"><div class="karta__naglowek"><h2>' + u.esc(tytul) + '</h2>' +
      (obiekt ? u.znacznik(osob + (miejsc ? ' z ' + miejsc + ' miejsc' : ' os.'), miejsc && osob > miejsc ? 'czerwony' : 'neutralny') +
        (osrodek(o).czeka ? u.znacznik('Do akceptacji', 'czerwony') : '<button class="btn btn--maly" data-nc-dane aria-expanded="' + !!dane[o] + '">Dane ośrodka</button>') +
        '<button class="btn btn--maly" data-nc-lista aria-expanded="' + !!otwarte[o] + '">Pokoje obiektu</button>' +
        (zs.length ? '<button class="btn btn--maly" data-nc-podziel>Podziel na pokoje</button>' : '') + (ps.length ? '<button class="btn btn--glowny btn--maly" data-nc-excel>Pobierz Excel</button>' : '') +
        (!zs.length && !ps.length ? '<button class="wb__ik" data-nc-usun title="Usuń obiekt">✕</button>' : '') : '') + '</div>' +
      (obiekt && (dane[o] || osrodek(o).czeka) ? daneHTML(o) : '') + (obiekt && otwarte[o] ? pulaHTML(o, ps) : '') +
      (zs.length ? '<div class="tabela-otoczka"><table class="tabela tabela--edycja nc__zespoly"><thead><tr><th>Zespół</th><th>Pobyt</th><th class="num">Zawodnicy</th><th class="num">Sztab</th><th>Kierowca</th><th>Obiekt</th>' + (obiekt ? '<th>W pokojach</th>' : '') + '</tr></thead><tbody>' +
        zs.map((z, i) => wierszZespolu(t, z, i, obiekt)).join('') + '</tbody></table></div>' : obiekt ? '<div class="nc__pusty">Przeciągnij tu zespół</div>' : '') +
      (obiekt && (ps.length || zs.length) ? tabelaPokoi(o, ps, l, zs) : '') + '</section>';
  }

  const opcje = (l, w) => l.map((x) => '<option' + (x === w ? ' selected' : '') + '>' + U().esc(x) + '</option>').join('');

  /* wszystkie zespoły z obiektem i pobytem: najpierw nieprzydzielone, potem obiektami */
  function listaZespolow(t, zs) {
    const u = U(), kol = [DO].concat(obiekty(), BEZ), l = zs.slice().sort((a, b) => kol.indexOf(gdzie(a)) - kol.indexOf(gdzie(b)) || kolejnosc(a) - kolejnosc(b) || String(a.klub).localeCompare(String(b.klub), 'pl'));
    const pole = (z, p, e, opcjeL, w) => '<select class="pole-inline' + (w === DO ? ' nc__za' : '') + '" data-nc-z="' + p + '" data-f="z-' + z.id + '-' + p + '" aria-label="' + e + '">' + opcje(opcjeL, w) + '</select>';
    return '<section class="karta nc__obiekt" data-nc-obiekt="' + DO + '"><div class="karta__naglowek"><h2>Zespoły</h2></div>' +
      '<div class="tabela-otoczka"><table class="tabela tabela--edycja nc__wszystkie"><thead><tr><th>Zespół</th><th>Obiekt</th><th>Pobyt</th></tr></thead><tbody>' +
      l.map((z) => '<tr draggable="true" data-nc-zespol="' + z.id + '"><td class="mocne" data-bez-tlumaczenia>' + u.esc(z.klub || 'Bez nazwy') + '</td><td>' + pole(z, 'nocleg', 'Obiekt', PC.seed.OBIEKTY, gdzie(z)) + '</td><td>' +
        (gdzie(z) === BEZ ? '' : pole(z, 'przyjazd', 'Pobyt', PC.seed.PRZYJAZD, z.przyjazd || DO)) + '</td></tr>').join('') + '</tbody></table></div></section>';
  }

  function wierszZespolu(t, z, i, obiekt) {
    const u = U(), k = (p) => 'data-nc-z="' + p + '" data-f="z-' + z.id + '-' + p + '"', jest = przydzielone(t, z), trzeba = razem(z);
    return '<tr draggable="true" data-nc-zespol="' + z.id + '" class="nc__k' + (obiekt ? i % 2 : 'x') + '"><td class="mocne" data-bez-tlumaczenia>' + u.esc(z.klub || 'Bez nazwy') + '</td>' +
      '<td><select class="pole-inline" ' + k('przyjazd') + ' aria-label="Pobyt">' + opcje(PC.seed.PRZYJAZD, z.przyjazd || DO) + '</select></td>' +
      ['liczbaZawodnikow', 'liczbaSztabu'].map((p, j) => '<td class="num" data-e="' + (j ? 'Sztab' : 'Zawodnicy') + '"><input class="pole-inline pole-inline--waski" type="number" min="0" ' + k(p) + ' aria-label="' + (j ? 'Sztab' : 'Zawodnicy') + '" value="' + (Number(z[p]) || '') + '"></td>').join('') +
      '<td class="wybor" data-e="Kierowca"><input type="checkbox" class="zadanie-check" ' + k('kierowca') + ' aria-label="Pokój dla kierowcy"' + (z.kierowca ? ' checked' : '') + '></td>' +
      '<td><select class="pole-inline" ' + k('nocleg') + ' aria-label="Obiekt">' + opcje(PC.seed.OBIEKTY, gdzie(z)) + '</select></td>' +
      (obiekt ? '<td>' + u.znacznik(jest + ' z ' + trzeba, trzeba && jest === trzeba ? 'zielony' : 'czerwony') + '</td>' : '') + '</tr>';
  }

  function tabelaPokoi(o, ps, l, zs) {
    const u = U(), wolne = l.filter((m) => wolnych(o, ps, m) > 0);
    const f = (p, k) => 'data-nc-p="' + k + '" data-f="p-' + p.id + '-' + k + '"';
    const w = ps.map((p) => {
      const i = zs.findIndex((z) => z.id === p.zespolId), ma = miejsca(p), za = l.length && ma && Number(p.osob) > ma;
      return '<tr data-nc-pokoj="' + p.id + '" class="nc__k' + (i === -1 ? 'g' : i % 2) + '">' +
        '<td>' + (p.zespolId ? '<span class="male">' + u.esc(od(p)) + '</span>' : '<select class="pole-inline" ' + f(p, 'od') + ' aria-label="Pobyt">' + opcje(PC.seed.PRZYJAZD.filter((y) => y !== BEZ), od(p)) + '</select>') + '</td>' +
        '<td><input class="pole-inline nc__nazwa" ' + f(p, 'nazwa') + ' aria-label="Kto śpi w pokoju" value="' + u.esc(nazwa(p)) + '" placeholder="np. Sędziowie"></td>' +
        (l.length ? '<td class="nc__num"><select class="pole-inline" ' + f(p, 'miejsca') + ' aria-label="Wielkość pokoju"><option value="">wybierz</option>' + l.concat(ma && l.indexOf(ma) === -1 ? [ma] : [])
          .map((m) => '<option value="' + m + '"' + (m === ma ? ' selected' : m && wolne.indexOf(m) === -1 ? ' disabled' : '') + '>' + m + '-osobowy</option>').join('') + '</select></td>' : '') +
        '<td class="num"><input class="pole-inline pole-inline--waski' + (za ? ' nc__za' : '') + '" type="number" min="0" ' + f(p, 'osob') + ' aria-label="Liczba osób" value="' + (Number(p.osob) || '') + '"></td>' +
        '<td><input class="pole-inline nc__uwagi" ' + f(p, 'uwagi') + ' aria-label="Uwagi" placeholder="Uwagi" value="' + u.esc(p.uwagi || '') + '"></td><td><button class="wb__ik" data-nc-wyrzuc title="Usuń pokój">✕</button></td></tr>';
    }).join('');
    return (ps.length ? '<h3 class="nc__tytul">Pokoje</h3><div class="tabela-otoczka"><table class="tabela tabela--edycja nc__pokoje"><thead><tr><th>Pobyt</th><th>Kto</th>' + (l.length ? '<th>Pokój</th>' : '') + '<th class="num">Osób</th><th>Uwagi</th><th></th></tr></thead><tbody>' + w + '</tbody></table></div>' : '') +
      (wolne.length && ps.length ? '<div class="nc__wolne"><b>Wolne pokoje</b>' + wolne.map((m) => '<span>' + m + '-osobowe<b>' + wolnych(o, ps, m) + '</b></span>').join('') + '</div>' : '') +
      '<div class="wb__dodaj nc__dodaj">' + zs.map((z) => '<button class="btn btn--maly" data-nc-dodaj="' + z.id + '" data-bez-tlumaczenia>+ ' + u.esc(z.klub || 'Bez nazwy') + '</button>').join('') + '<button class="btn btn--maly" data-nc-dodaj="">+ Inni goście</button></div>';
  }

  function pulaHTML(o, ps) {
    const u = U(), p = pula(o), do_ = Math.max(4, wieksze[o] || 0, ...wielkosci(o));
    return '<div class="nc__lista"><div class="nc__pula">' + Array.from({ length: do_ }, (_, i) => i + 1).map((m) => {
      const brak = p[m] ? -wolnych(o, ps, m) : 0;
      return '<label><span>' + m + '-osobowe</span><input class="pole-inline" type="number" min="0" max="999" inputmode="numeric" data-nc-pula="' + m + '" data-f="w-' + u.esc(o) + '-' + m + '" placeholder="0" aria-label="Liczba pokoi ' + m + '-osobowych" value="' + (p[m] || '') + '">' +
        (brak > 0 ? '<small class="nc__za">brakuje ' + brak + '</small>' : '') + '</label>';
    }).join('') + '<button class="btn btn--maly" data-nc-wieksze="' + (do_ + 1) + '">+ ' + (do_ + 1) + '-osobowe</button></div></div>';
  }

  function podepnij(root, t) {
    const s = S(), $$ = (q, r) => Array.from((r || root).querySelectorAll(q));
    /* odświeżenie po zmianie pola nie zabiera kursora z następnego */
    const odrysuj = () => setTimeout(() => {
      const f = document.activeElement && document.activeElement.getAttribute('data-f');
      if (!root.isConnected || !root.querySelector('.nc')) return;
      render(root);
      const x = f && root.querySelector('[data-f="' + CSS.escape(f) + '"]');
      if (x) x.focus();
    }, 0);
    const przenies = (id, o) => {
      const z = s.znajdz('zespoly', id);
      if (!z || gdzie(z) === o) return;
      wybierz(t, root.querySelector('[data-nc-obiekt]').getAttribute('data-nc-obiekt'));
      s.aktualizujCicho('zespoly', id, Object.assign({ nocleg: o }, o !== BEZ && z.przyjazd === BEZ ? { przyjazd: DO } : {}));
      zapisz(t, (n) => { n.pokoje = n.pokoje.filter((p) => p.zespolId !== id); });
      odrysuj();
    };
    const pokoj = (id, fn) => { zapisz(t, (n) => fn(n.pokoje.find((p) => p.id === id), n)); odrysuj(); };

    root.querySelector('#nc-nowy').onsubmit = (e) => {
      e.preventDefault();
      const pole = e.target.elements.o, o = pole.value.trim(), p = s.stan().profil;
      if (pole.hidden) { pole.hidden = false; pole.focus(); return; }
      if (jestLink(o)) { rozloz(root, t, o, ''); return; }
      if (!o || PC.seed.OBIEKTY.some((x) => x.toLowerCase() === o.toLowerCase())) return;
      p.obiektyNoclegowe = obiekty().concat(o).join('\n'); s.zapisz(); wybierz(t, o); render(root);
    };
    /* puste pole nazwy samo się zamyka */
    root.querySelector('#nc-nowy input').onblur = (e) => { const x = e.target; if (!x.value.trim() && !(e.relatedTarget && x.form.contains(e.relatedTarget))) x.hidden = true; };

    let ciag = null;
    const czysc = () => $$('.is-cel, .is-przed, .is-po').forEach((x) => x.classList.remove('is-cel', 'is-przed', 'is-po'));
    const ciagnij = (el, co) => { el.ondragstart = (e) => { ciag = co; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', co.id); }; el.ondragend = () => { ciag = null; czysc(); }; };
    const cel = (el, typ, fn) => {
      el.addEventListener('dragover', (e) => { if (!ciag || ciag.typ !== typ) return; e.preventDefault(); czysc(); el.classList.add('is-cel'); });
      el.addEventListener('drop', (e) => { if (!ciag || ciag.typ !== typ) return; e.preventDefault(); const c = ciag; ciag = null; czysc(); fn(c); });
    };

    $$('[data-nc-zespol]').forEach((w) => {
      const id = w.getAttribute('data-nc-zespol');
      ciagnij(w, { typ: 'zespol', id });
      $$('[data-nc-z]', w).forEach((el) => { el.onchange = () => {
        const k = el.getAttribute('data-nc-z');
        if (k === 'nocleg') return przenies(id, el.value);
        s.aktualizujCicho('zespoly', id, { [k]: el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : Math.max(0, Math.round(+el.value))) : el.value });
        odrysuj();
      }; });
    });

    $$('[data-nc-zak]').forEach((b) => {
      const o = b.getAttribute('data-nc-zak');
      b.onclick = () => { wybierz(t, o); render(root); const x = root.querySelector('[data-nc-zak][aria-selected=true]'); if (x) x.focus({ preventScroll: true }); };
      /* zespół upuszczony na zakładkę przechodzi do obiektu, a na ekranie zostaje ten, w którym układasz */
      if (o !== DO) cel(b, 'zespol', (c) => przenies(c.id, o));
      ciagnij(b, { typ: 'zakladka', id: o });
      /* zakładka staje przed tą, nad której lewą połową ją puścisz, a za tą, nad której prawą */
      const po = (e) => { const r = b.getBoundingClientRect(); return e.clientX > r.left + r.width / 2; };
      b.addEventListener('dragover', (e) => { if (!ciag || ciag.typ !== 'zakladka') return; e.preventDefault(); czysc(); if (ciag.id !== o) b.classList.add(po(e) ? 'is-po' : 'is-przed'); });
      b.addEventListener('drop', (e) => {
        if (!ciag || ciag.typ !== 'zakladka') return;
        e.preventDefault();
        const id = ciag.id, za = po(e); ciag = null; czysc();
        if (id === o) return;
        const l = $$('[data-nc-zak]').map((x) => x.getAttribute('data-nc-zak')).filter((x) => x !== id);
        l.splice(l.indexOf(o) + (za ? 1 : 0), 0, id);
        /* zakładki, których teraz nie widać (np. pusta „Bez noclegu”), trzymają swoje miejsce na końcu */
        s.stan().ustawienia.kolejnoscNoclegow = l.concat((s.stan().ustawienia.kolejnoscNoclegow || []).filter((x) => x !== id && l.indexOf(x) === -1));
        wybierz(t, root.querySelector('[data-nc-obiekt]').getAttribute('data-nc-obiekt'));
        s.zapisz(); render(root);
      });
    });

    $$('[data-nc-obiekt]').forEach((k) => {
      const o = k.getAttribute('data-nc-obiekt'), klik = (q, fn) => { const b = k.querySelector(q); if (b) b.onclick = fn; };
      if (o !== DO) cel(k, 'zespol', (c) => przenies(c.id, o));
      if (k.querySelector('.nc__dane')) podepnijDane(root, k, t, o);
      klik('[data-nc-dane]', () => { dane[o] = !dane[o]; render(root); });
      klik('[data-nc-lista]', () => { otwarte[o] = !otwarte[o]; render(root); });
      klik('[data-nc-podziel]', () => { podziel(t, o); render(root); });
      klik('[data-nc-excel]', () => excel(t, o));
      klik('[data-nc-usun]', () => { usun(o); render(root); });
      klik('[data-nc-wieksze]', (e) => { wieksze[o] = +e.currentTarget.getAttribute('data-nc-wieksze'); render(root); $$('[data-nc-pula="' + wieksze[o] + '"]').forEach((x) => { if (x.closest('[data-nc-obiekt]').getAttribute('data-nc-obiekt') === o) x.focus(); }); });
      $$('[data-nc-pula]', k).forEach((x) => { x.onchange = () => {
        ustaw('pulaPokoi', o, Object.assign({}, pula(o), { [x.getAttribute('data-nc-pula')]: Math.max(0, Math.round(+x.value) || 0) }));
        odrysuj();
      }; });
      $$('[data-nc-dodaj]', k).forEach((b) => { b.onclick = () => {
        const zid = b.getAttribute('data-nc-dodaj'), z = zid && s.znajdz('zespoly', zid), id = U().uid('pok');
        const p = z ? potrzeba(z) : null, ile = (r) => suma(pokoje(t, o).filter((x) => x.zespolId === zid && x.rola === r)), rola = z ? ROLE.find((r) => ile(r) < p[r]) || 'zawodnicy' : 'gosc';
        const trzeba = z ? Math.max(1, p[rola] - ile(rola)) : 2, m = dobierz(o, pokoje(t, o), trzeba);
        zapisz(t, (n) => n.pokoje.push({ id, obiekt: o, zespolId: zid, rola, osob: Math.min(trzeba, m || (z ? wPokoju(o) : 2)), miejsca: m || '', nazwa: '', uwagi: '', od: z ? '' : 'Od piątku' }));
        render(root);
        const x = root.querySelector('[data-f="p-' + id + '-' + (z ? 'osob' : 'nazwa') + '"]'); if (x) x.focus();
      }; });
    });

    $$('[data-nc-pokoj]').forEach((w) => {
      const id = w.getAttribute('data-nc-pokoj');
      $$('[data-nc-p]', w).forEach((el) => { el.onchange = () => pokoj(id, (p) => {
        const k = el.getAttribute('data-nc-p'), v = el.type === 'number' || k === 'miejsca' ? Math.max(0, Math.round(+el.value) || 0) : el.value.trim();
        p[k] = v;
        if (k === 'nazwa' && p.zespolId && v === PRZED[p.rola] + (zesp(p).klub || '')) p.nazwa = '';
      }); });
      w.querySelector('[data-nc-wyrzuc]').onclick = () => pokoj(id, (p, n) => { n.pokoje = n.pokoje.filter((x) => x !== p); });
    });
  }

  /* ---------- plik dla ośrodka ---------- */

  const KOL = ['E2F0D9', 'FFF2CC'], SZARY = 'E7E6E6', OS = '0" os."';
  const data = (t) => { const a = String(t.dataOd || '').split('-'), b = String(t.dataDo || t.dataOd || '').split('-'); return !a[2] ? t.nazwa || 'Turniej' : a.join() === b.join() ? a[2] + '.' + a[1] : a[1] === b[1] ? a[2] + '-' + b[2] + '.' + b[1] : a[2] + '.' + a[1] + '-' + b[2] + '.' + b[1]; };

  function arkusz(t, o) {
    const l = wielkosci(o), zs = wObiekcie(t, o), ps = pokoje(t, o), nag = (w) => ({ w, tlo: SZARY, gruby: true, srodek: true });
    const lewa = [[nag('Pobyt'), nag('Zespół')].concat(l.length ? [nag('Pokój')] : [], [nag('Ilość osób'), nag('Uwagi')])], scal = [], n = lewa[0].length, K = PC.excel.kol;
    const barwa = (p) => { const i = zs.findIndex((z) => z.id === p.zespolId); return i === -1 ? 'FCE4D6' : KOL[i % 2]; };
    const wiersz = (p) => { const c = barwa(p), m = miejsca(p); return [{ w: od(p), tlo: c }, { w: nazwa(p), tlo: c }].concat(l.length ? [{ w: m ? m + '-osobowy' : '', tlo: c, srodek: true }] : [], [{ w: Number(p.osob) || 0, tlo: c, srodek: true, format: OS }, { w: p.uwagi || '', tlo: c }]); };
    ps.forEach((p) => lewa.push(wiersz(p)));
    const ko = K(n - 2), ost = lewa.length;
    lewa.push(Array.from({ length: n }, (_, i) => i === n - 2 ? { w: suma(ps), formula: 'SUM(' + ko + '2:' + ko + ost + ')', tlo: SZARY, gruby: true, srodek: true, format: OS } : { w: i === 1 ? 'Razem' : '', tlo: SZARY, gruby: true }));

    const d = new Date(), prawa = [[nag('Aktualizacja'), nag(String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear()), nag(''), nag('')]], m = prawa[0].length, p0 = n + 1;
    const pas = (tekst) => { prawa.push(Array.from({ length: m }, (_, i) => nag(i ? '' : tekst))); scal.push(K(p0) + prawa.length + ':' + K(p0 + m - 1) + prawa.length); };
    scal.push(K(p0 + 1) + '1:' + K(p0 + m - 1) + '1');
    prawa.push([nag('Nazwa zespołu'), nag('Ilość zawodników'), nag('Ilość w sztabie'), nag('Telefon do trenera')]);
    PC.seed.PRZYJAZD.filter((x) => x !== BEZ && x !== DO).concat(DO).forEach((kiedy) => {
      const g = zs.filter((z) => (z.przyjazd || DO) === kiedy);
      if (!g.length) return;
      pas(kiedy === DO ? 'Pobyt do ustalenia' : 'Zespoły nocujące ' + kiedy.toLowerCase());
      g.forEach((z) => { const c = KOL[zs.indexOf(z) % 2], q = potrzeba(z); prawa.push([{ w: z.klub || '', tlo: c }, { w: q.zawodnicy, tlo: c, srodek: true }, { w: q.kierowca ? q.sztab + '+1' : q.sztab, tlo: c, srodek: true }, { w: String(z.telefon || ''), tlo: c, srodek: true }]); });
    });
    if (l.length) {
      pas('Pokoje');
      l.forEach((m) => prawa.push([{ w: m + '-osobowe' }, { w: ps.filter((p) => miejsca(p) === m).length, srodek: true }, { w: 'z ' + pula(o)[m], srodek: true }, { w: '' }]));
    }
    const wiersze = Array.from({ length: Math.max(lewa.length, prawa.length) }, (_, i) => (lewa[i] || Array(n).fill('')).concat([''], prawa[i] || []));
    return { nazwa: data(t), wiersze, scal, szer: [14, 34].concat(l.length ? [14] : [], [12, 24, 4, 34, 18, 18, 20]) };
  }

  /* jeden plik na obiekt, karta na każdy turniej z tego roku, który ma w nim pokoje */
  function excel(t, o) {
    const rok = String(t.dataOd || '').slice(0, 4), l = S().turniejeChrono().filter((x) => x.id === t.id || (rok && String(x.dataOd || '').slice(0, 4) === rok && pokoje(x, o).length));
    const url = URL.createObjectURL(PC.excel.plik(l.map((x) => arkusz(x, o)), l.findIndex((x) => x.id === t.id))), a = document.createElement('a');
    a.href = url; a.download = 'Noclegi - ' + o.replace(/[\\/:*?"<>|]/g, ' ').trim() + (rok ? ' ' + rok : '') + '.xlsx';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  /* zespoły, którym zgadza się liczba osób w pokojach, z wszystkich nocujących */
  function gotowe(t) {
    if (!PC.dni.nocuje(t)) return { jest: 1, z: 1 };
    const l = zespoly(t).filter((z) => gdzie(z) !== BEZ);
    return { jest: l.filter((z) => gdzie(z) !== DO && razem(z) && przydzielone(t, z) === razem(z)).length, z: l.length };
  }

  return { tytul: 'Noclegi', podtytul: '', render, gotowe, rozmiary, arkusz, opis, foto: (o) => przyjety(o).foto || '', nowy: (o) => !!(osrodek(o).czeka && osrodek(o).nowy) };
})();

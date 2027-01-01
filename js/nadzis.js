/* „Na dziś”: bohater marki w rogu ekranu mówi, co jest dziś ważne. Raz dziennie odzywa się sam, potem czeka zwinięty.
   Wszystko liczy się z danych panelu (terminy, wpłaty, maile, posty, świadczenia, nabory), bez modelu AI i bez wysyłania czegokolwiek.
   Pod listą jest rozmowa z bohaterem (pytanie_ai.py, dane z nadzis-dane.js). Widać ją tylko przy podpiętym modelu.
   Przypomnienie z rozmowy to zadanie ze `zrodlo: 'przypomnienie'`: w swoim dniu, a z godziną o tej godzinie, bohater otwiera się z nim sam.
   Nowy powód do odezwania się dopisuje się w punkty(). */

window.PC = window.PC || {};

PC.nadzis = (function () {
  const KLUCZ = 'panel-turniejowy.nadzis';
  const ILE = 3;
  const U = () => PC.util, S = () => PC.store;
  let otwarty = false, wszystko = false, model = null;
  let pyt = '', bladP = '', mysli = 0;      // pole pytania, błąd i numer pytania, na które czekamy
  let rozmowa = [], ostatnio = 0;           // [{p, o, gdzie, nastepne, przyp: [{co, termin, godzina, odwolane}], cofnij}]; znika po pół godzinie ciszy i po odświeżeniu

  const doDni = (d) => U().doDni(d);
  const blisko = (d, ile) => { const n = doDni(d); return n !== null && n <= ile; };

  /* czy przypomnienie ma się już pokazać: od rana swojego dnia, a z godziną od tej godziny */
  function pora(z) {
    const n = z.zrodlo === 'przypomnienie' && z.tytul ? doDni(z.termin) : null, t = new Date();
    return n !== null && (n < 0 || (n === 0 && (!z.godzina || z.godzina <= String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'))));
  }

  /* { co, ile, czego, nazwa, termin, gdzie, turniej }: co mówi bohater, liczba z rzeczownikiem, dane organizatora, data, zakładka */
  function punkty() {
    const u = U(), s = S(), db = s.stan(), l = [];
    const dodaj = (p) => l.push(p);
    const trwaj = s.turniejeChrono().filter((t) => t.dataOd && doDni(t.dataDo || t.dataOd) >= 0);
    const zyje = {}; trwaj.forEach((t) => { zyje[t.id] = t; });

    const puste = PC.widoki.profil.kompletnosc(db.profil || {}).pole;
    if (puste) dodaj({ co: 'Uzupełnij profil organizatora', gdzie: 'profil?pole=' + puste, waga: 8 });
    if (!trwaj.length) dodaj({ co: db.turnieje.length ? 'Zaplanuj następny turniej' : 'Dodaj pierwszy turniej', gdzie: 'turnieje?id=nowy', waga: 9 });

    trwaj.forEach((t) => {
      const dni = doDni(t.dataOd), zesp = s.zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja');
      if (dni <= 0) dodaj({ co: 'Dziś gramy, wpisuj wyniki', nazwa: t.nazwa, gdzie: 'wyniki', turniej: t.id, waga: -1 });

      const bez = zesp.filter((z) => PC.widoki.platnosci.stanWplaty(z) !== 'oplacony').length;
      if (bez && Number(db.ustawienia.wpisowe) > 0 && (t.terminWpisowego ? blisko(t.terminWpisowego, 7) : dni <= 21)) {
        dodaj({ co: 'Przypomnij o wpłacie', ile: bez, czego: u.odmiana(bez, 'zespół', 'zespoły', 'zespołów'), termin: t.terminWpisowego, gdzie: 'platnosci?turniej=' + t.id, turniej: t.id, waga: 1 });
      }
      const spanie = zesp.filter((z) => z.status === 'Potwierdzony' && z.nocleg === 'Do ustalenia').length;
      if (spanie && PC.dni.nocuje(t) && dni > 0 && dni <= 21) {
        dodaj({ co: 'Przydziel noclegi', ile: spanie, czego: u.odmiana(spanie, 'zespół', 'zespoły', 'zespołów'), gdzie: 'noclegi', turniej: t.id, waga: 4 });
      }
    });

    /* maile ze ścieżki: dzisiejsze i zaległe przed turniejem; automat wysyła się sam, dopóki nie minie jego dzień */
    db.kroki.forEach((k) => {
      const t = k.wyslano ? null : s.znajdz('turnieje', k.turniejId), m = t && PC.maile.mail(k), d = m && PC.maile.dataKroku(t, k), n = d ? doDni(d) : null;
      if (n === null || n > 0 || (n < 0 && !zyje[t.id]) || (n === 0 && k.auto)) return;
      dodaj({ co: 'Wyślij mail', nazwa: m.nazwa, termin: d, gdzie: 'mailing', turniej: t.id, waga: 2 });
    });

    db.komunikacja.forEach((x) => {
      const t = !x.zrobione && s.znajdz('turnieje', x.turniejId), d = t && PC.komunikacja.data(x, t);
      if (d && doDni(d) === 0) dodaj({ co: 'Opublikuj post', nazwa: x.tytul, termin: d, gdzie: 'social', turniej: t.id, waga: 5 });
    });

    /* świadczenia sponsorów, także z całej współpracy; te przypisane do dawnego turnieju już nie wracają */
    db.partnerzy.forEach((p) => (Array.isArray(p.swiadczenia) ? p.swiadczenia : []).forEach((x) => {
      if (x.stan === 'Wykonane' || !String(x.tytul || '').trim() || !blisko(x.termin, 3) || (x.turniejId && !zyje[x.turniejId])) return;
      dodaj({ co: x.strona === 'partner' ? 'Dopilnuj partnera' : 'Dotrzymaj słowa partnerowi', nazwa: [p.nazwa, x.tytul].filter(Boolean).join(': '), termin: x.termin, gdzie: 'partnerzy', turniej: x.turniejId, waga: 3 });
    }));

    db.nabory.forEach((r) => {
      const c = (r.link && PC.nabor.stan(r.link).czesci) || {}, d = c.data || r.termin, n = d ? doDni(d) : null, st = r.status || db.konkursyStatusy[r.link];
      if (n === null || n < 0 || n > 14 || st === 'złożone' || st === 'nie dotyczy') return;
      dodaj({ co: 'Złóż wniosek o dotację', nazwa: c.nazwa || r.nazwa, termin: d, gdzie: 'konkursy', waga: 2 });
    });

    s.zadaniaOtwarte().filter(pora).forEach((z) => dodaj({ co: 'Przypomnienie', nazwa: z.tytul, termin: z.termin, godzina: z.godzina, gdzie: 'zadania', zad: z.id, waga: -.5 }));

    s.zadaniaOtwarte().forEach((z) => {
      if (z.zrodlo !== 'przypomnienie' && z.tytul && blisko(z.termin, 1)) dodaj({ co: 'Zrób zadanie', nazwa: z.tytul, termin: z.termin, gdzie: z.turniejId ? 'turnieje?id=' + encodeURIComponent(z.turniejId) : 'zadania', turniej: z.turniejId, waga: 6 });
    });

    if (PC.aktualizacja.nowa()) dodaj({ co: 'Zaktualizuj panel', nazwa: PC.aktualizacja.nowa(), gdzie: 'ustawienia', waga: 0 });

    const braki = trwaj.length && doDni(trwaj[0].dataOd) <= 21 ? s.pozycjeDoZamowienia().length : 0;
    if (braki) dodaj({ co: 'Zamów to, czego brakuje w magazynie', ile: braki, czego: u.odmiana(braki, 'pozycja', 'pozycje', 'pozycji'), gdzie: 'magazyn', waga: 7 });

    return ulozone(zebrane(l));
  }

  /* Kilka spraw tego samego rodzaju i turnieju to jedna linia z liczbą; zaległe osobno, żeby „po terminie” się zgadzało. */
  const RAZEM = {
    'Zrób zadanie': ['Zrób zadania', 'zadanie', 'zadania', 'zadań'],
    'Wyślij mail': ['Wyślij maile', 'mail', 'maile', 'maili'],
    'Opublikuj post': ['Opublikuj posty', 'post', 'posty', 'postów'],
    'Dotrzymaj słowa partnerowi': ['Dotrzymaj słowa partnerom', 'świadczenie', 'świadczenia', 'świadczeń'],
    'Dopilnuj partnera': ['Dopilnuj partnerów', 'świadczenie', 'świadczenia', 'świadczeń']
  };
  function zebrane(l) {
    const grupy = {}, wynik = [];
    l.forEach((p) => {
      const r = RAZEM[p.co];
      if (!r) { wynik.push(p); return; }
      const k = p.co + '|' + (p.turniej || '') + '|' + (doDni(p.termin) < 0);
      if (!grupy[k]) wynik.push(grupy[k] = { lista: [], r: r });
      grupy[k].lista.push(p);
    });
    return wynik.map((g) => {
      if (!g.lista) return g;
      if (g.lista.length < 2) return g.lista[0];
      const n = g.lista.length, p = g.lista.slice().sort((a, b) => String(a.termin).localeCompare(String(b.termin)))[0];
      return Object.assign({}, p, { co: g.r[0], nazwa: '', ile: n, czego: U().odmiana(n, g.r[1], g.r[2], g.r[3]) });
    });
  }

  /* najpierw dzień gry, potem po terminie, na dziś, na później i sprawy bez daty */
  function ulozone(l) {
    const kiedy = (p) => { if (p.waga < 0) return -1; const n = p.termin ? doDni(p.termin) : null; return n === null ? 3 : n < 0 ? 0 : n === 0 ? 1 : 2; };
    return l.map((p, i) => ({ p: p, k: kiedy(p), i: i })).sort((a, b) => a.k - b.k || a.p.waga - b.p.waga || a.i - b.i).map((x) => x.p);
  }

  function terminHTML(d) {
    const n = d ? doDni(d) : null;
    if (n === null) return '';
    return n < 0 ? '<i class="is-po">po terminie</i>' : n === 0 ? '<i>dziś</i>' : n === 1 ? '<i>jutro</i>' : '<i>' + U().fmtData(d) + '</i>';
  }

  function punktHTML(p, i) {
    if (p.zad) return '<li class="nd__przyp"><button data-nd="' + i + '"><b data-bez-tlumaczenia>' + U().esc(p.nazwa).replace(/(^|\s)([aiouwz]) /gi, '$1$2\u00a0') + '</b>' + (p.godzina && doDni(p.termin) === 0 ? '<i>' + p.godzina + '</i>' : terminHTML(p.termin)) + '<small>' + p.co + '</small></button>' +
      '<div><button class="btn btn--maly" data-nd-zrobione="' + p.zad + '">Zrobione</button><button class="btn btn--maly" data-nd-jutro="' + p.zad + '">Jutro</button></div></li>';
    const opis = (p.ile ? '<span>' + p.ile + '</span> <span>' + p.czego + '</span>' : '') + (p.nazwa ? '<span data-bez-tlumaczenia>' + U().esc(p.nazwa) + '</span>' : '');
    return '<li><button data-nd="' + i + '"><b>' + p.co + '</b>' + terminHTML(p.termin) + (opis ? '<small>' + opis + '</small>' : '') + '</button></li>';
  }

  const klucz = () => KLUCZ + '.' + S().stan().idBazy;
  const dzisiaj = () => U().iso(U().dzis());
  function zapamietaj() { try { localStorage.setItem(klucz(), dzisiaj()); } catch (e) { /* bez pamięci odezwie się przy następnym otwarciu */ } }

  /* nazwa zakładki z menu, w języku panelu; pusta, gdy takiej zakładki nie ma */
  const etykieta = (k) => { const a = k && document.querySelector('nav a[href="#/' + k + '"] .etykieta'); return a ? a.textContent.trim() : ''; };

  function pytanieHTML() {
    /* false: serwer odpowiedział, że wybrany model nie jest zalogowany; null: jeszcze nie wiadomo (albo okno na stronie) */
    if (!model) return model === false && !window.PC_OKNO ? '<div class="nd__pas"><button class="btn btn--maly" id="nd-model">Zaloguj model AI, żeby zadać pytanie</button></div>' : '';
    const u = U(), ost = rozmowa[rozmowa.length - 1], start = !rozmowa.length && !mysli;
    return (rozmowa.length || mysli ? '<div class="nd__rozmowa" id="nd-rozmowa" tabindex="-1">' + rozmowa.map((r) => '<p class="nd__pyt" data-bez-tlumaczenia dir="auto">' + u.esc(r.p) + '</p><div class="nd__odp" data-bez-tlumaczenia dir="auto">' + u.esc(r.o) + '</div>' + r.przyp.map(przypHTML).join('')).join('') +
      (mysli ? '<p class="nd__pyt" data-bez-tlumaczenia dir="auto">' + u.esc(pyt) + '</p>' : '') + '</div>' : '') +
      (ost && !mysli ? '<div class="nd__dalej">' + (ost.cofnij ? '<button class="btn btn--maly" id="nd-cofnij">Cofnij</button>' : '') +
        (etykieta(ost.gdzie) ? '<button class="btn btn--maly" id="nd-gdzie"><span>Otwórz</span> <span>' + u.esc(etykieta(ost.gdzie)) + '</span></button>' : '') +
        (ost.nastepne ? '<button class="btn btn--maly" id="nd-nastepne" data-bez-tlumaczenia dir="auto">' + u.esc(ost.nastepne) + '</button>' : '') + '</div>' : '') +
      '<div class="nd__pas">' + (bladP ? '<p class="profil__blad">' + u.esc(bladP) + '</p>' : '') +
      (start ? '<label class="nd__etykieta" for="nd-pole">O co chcesz zapytać?</label>' : '') +
      '<form class="nd__pytanie" id="nd-pytanie"><input type="text" id="nd-pole" maxlength="400" autocomplete="off" dir="auto" aria-label="Zapytaj albo poproś o przypomnienie" placeholder="' + (start ? 'Zapytaj o turniej albo markę' : 'Napisz…') + '" value="' + (mysli ? '' : u.esc(pyt)) + '"' + (mysli ? ' readonly' : '') + '>' +
      '<button title="' + (mysli ? 'Sprawdzam…' : 'Wyślij') + '" aria-label="' + (mysli ? 'Sprawdzam…' : 'Wyślij') + '"' + (mysli ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg></button></form>' +
      (start ? '<div class="nd__skroty"' + (pyt ? ' hidden' : '') + '><button type="button" id="nd-braki">Czego brakuje w panelu?</button><button type="button" id="nd-wzor">Przypomnij mi…</button></div>' : '<div class="nd__skroty"><button type="button" id="nd-koniec">Zamknij rozmowę</button></div>') + '</div>';
  }

  /* potwierdzenie bierze się z zapisanego zadania, a nie ze słów modelu */
  function przypHTML(x) {
    const n = doDni(x.termin), d = n === 0 ? 'dziś' : n === 1 ? 'jutro' : U().fmtData(x.termin);
    return '<div class="nd__zapis"><span>' + (x.odwolane ? 'Odwołane' : 'Przypomnę') + '</span>' + (x.odwolane ? '' : ' <span>' + d + '</span>' + (x.godzina ? ' <span>' + x.godzina + '</span>' : '')) + '<b data-bez-tlumaczenia dir="auto">' + U().esc(x.co) + '</b></div>';
  }

  /* Zapisuje przypomnienia z odpowiedzi i zwraca, co zapisano, razem z cofnięciem. */
  function zapiszPrzypomnienia(lista) {
    const s = S(), przyp = [], wstecz = [];
    (lista || []).forEach((x) => {
      if (x.akcja === 'dodaj') {
        const z = s.dodaj('zadania', { tytul: x.co, notatki: '', zrobione: false, status: 'Do zrobienia', termin: x.termin, godzina: x.godzina, priorytet: 'Zwykły', kategoria: '', turniejId: '', zrodlo: 'przypomnienie' });
        przyp.push({ co: x.co, termin: x.termin, godzina: x.godzina }); wstecz.push(() => s.usun('zadania', z.id));
        return;
      }
      const z = s.znajdz('zadania', x.id);
      if (!z || z.zrodlo !== 'przypomnienie' || z.zrobione) return;
      const bylo = Object.assign({}, z);
      if (x.akcja === 'przesun') { s.aktualizuj('zadania', z.id, { termin: x.termin, godzina: x.godzina }); przyp.push({ co: z.tytul, termin: x.termin, godzina: x.godzina }); wstecz.push(() => s.aktualizuj('zadania', bylo.id, { termin: bylo.termin, godzina: bylo.godzina })); }
      else { s.usun('zadania', z.id); przyp.push({ co: bylo.tytul, odwolane: true }); wstecz.push(() => s.dodaj('zadania', bylo)); }
    });
    return { przyp: przyp, cofnij: wstecz.length ? () => wstecz.reverse().forEach((f) => f()) : null };
  }

  let numer = 0;
  function zapytaj(tekst) {
    if (mysli) return;
    pyt = String(tekst || U().$('#nd-pole').value).trim();
    if (!pyt) return;
    const tresc = pyt, nr = mysli = ++numer, baza = S().stan().idBazy;
    bladP = '';
    rysuj(); naKoniec();
    PC.nadzisDane.naPytanie(pyt).then((fakty) => fetch('/api/pytanie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pytanie: pyt, fakty: fakty, rozmowa: rozmowa.map((r) => ({ p: r.p, o: r.o })), marka: [S().stan().profil.skrot, S().stan().profil.nazwa] }) }))
      .then((r) => (r.status === 404 ? { blad: 'Panel nie odpowiada. Uruchom go ponownie.' } : r.json())).catch(() => ({ blad: 'Panel nie odpowiada. Uruchom go ponownie.' }))
      .then((d) => {
        if (mysli !== nr || S().stan().idBazy !== baza) return;       // bohater został w tym czasie zamknięty
        mysli = 0;
        if (d.odpowiedz) {
          const z = zapiszPrzypomnienia(d.przypomnienia);
          rozmowa = rozmowa.concat({ p: tresc, o: d.odpowiedz, gdzie: z.cofnij ? '' : d.zakladka, nastepne: d.nastepne, przyp: z.przyp, cofnij: z.cofnij }).slice(-6);
          pyt = ''; ostatnio = Date.now();
        } else { pyt = tresc; bladP = d.blad || 'Nie udało się odpowiedzieć. Spróbuj jeszcze raz.'; }
        const pole = U().$('#nd-pole'); if (pole) pole.value = pyt;
        rysuj(); naKoniec();
        const el = U().$('#nd-pole'); if (el) el.focus({ preventScroll: true });
      });
  }
  /* widać ostatnie pytanie i początek odpowiedzi */
  function naKoniec() { const r = U().$('#nd-rozmowa'), p = r && r.querySelectorAll('.nd__pyt'); if (p && p.length) r.scrollTop = p[p.length - 1].offsetTop - r.offsetTop; }

  /* pole pytania jest tylko wtedy, gdy wybrany model jest podpięty */
  function sprawdzModel() {
    fetch('/api/ai', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      const k = d.konto && d.konto[d.ustawienia.dostawca], jest = !!(k && k.jest && k.zalogowany);
      if (jest !== model) { model = jest; rysuj(); }
    }).catch(() => {});
  }

  function rysuj() {
    let box = U().$('#na-dzis');
    if (!box) {
      box = document.createElement('aside');
      box.id = 'na-dzis'; box.className = 'nd'; box.setAttribute('aria-label', 'Na dziś');
      document.body.appendChild(box);
    }
    const pole = U().$('#nd-pole'), wPolu = pole && document.activeElement === pole ? pole.selectionStart : -1;
    if (pole && !mysli) pyt = pole.value;
    if (rozmowa.length && !mysli && Date.now() - ostatnio > 18e5) rozmowa = [];
    const przewiniete = (U().$('#nd-rozmowa') || {}).scrollTop || 0, l = punkty(), widac = wszystko ? l : l.slice(0, ILE);
    box.classList.toggle('is-otwarty', otwarty);
    box.innerHTML = (otwarty ? '<div class="nd__dymek' + (rozmowa.length || mysli ? ' is-rozmowa' : '') + '"><div class="nd__gora"><h2>Na dziś</h2><button class="ikonka" id="nd-zamknij" title="Zamknij" aria-label="Zamknij">✕</button></div>' +
      (l.length ? '<ul>' + widac.map(punktHTML).join('') + '</ul>' + (l.length > widac.length ? '<button class="btn btn--maly" id="nd-wszystko">Pokaż wszystkie</button>' : '')
        : '<p>Wszystko zrobione. Możesz odpocząć.</p>') + pytanieHTML() + '</div>' : '') +
      '<button class="nd__bohater" id="nd-bohater" title="Na dziś" aria-label="Na dziś" aria-expanded="' + otwarty + '"><span' + (mysli ? ' class="is-pisze"' : '') + '><img src="img/bohater' + (mysli ? '-skupiony' : '') + '.png" alt="">' + (otwarty ? '<img class="nd__reka" src="img/bohater-skupiony-pisze.png" alt=""><img class="nd__reka" src="img/bohater-skupiony.png" alt="" hidden>' : '') + '</span>' +
      (l.length && !otwarty ? '<em>' + l.length + '</em>' : '') + '</button>';

    const zamknij = () => { otwarty = wszystko = false; mysli = 0; if (U().$('#nd-pole')) U().$('#nd-pole').value = ''; pyt = bladP = ''; zapamietaj(); rysuj(); };
    U().$('#nd-bohater').onclick = () => { if (otwarty) { zamknij(); return; } otwarty = true; rysuj(); sprawdzModel(); };
    if (!otwarty) return;
    if (U().$('#nd-rozmowa')) U().$('#nd-rozmowa').scrollTop = przewiniete;
    ogloszone(l);
    if (U().$('#nd-pytanie')) U().$('#nd-pytanie').onsubmit = (e) => { e.preventDefault(); zapytaj(); };
    if (wPolu >= 0 && U().$('#nd-pole')) { U().$('#nd-pole').focus({ preventScroll: true }); U().$('#nd-pole').setSelectionRange(wPolu, wPolu); }
    if (U().$('#nd-model')) U().$('#nd-model').onclick = () => { zamknij(); idz('#/ustawienia'); let razy = 0; const t = setInterval(() => {   /* podpięcia wczytują się chwilę */
      const k = document.querySelector('#view .pd__programy');
      if (k) k.closest('.karta').scrollIntoView({ block: 'center' });
      if (k || ++razy > 40) clearInterval(t);
    }, 200); };
    const ost = rozmowa[rozmowa.length - 1], klik = (id, fn) => { const b = U().$(id); if (b) b.onclick = fn; };
    klik('#nd-gdzie', () => { zamknij(); idz('#/' + ost.gdzie); });
    klik('#nd-wzor', () => { const f = U().$('#nd-pole'); f.value = U().$('#nd-wzor').textContent.replace(/…+$/, ' '); f.focus(); f.setSelectionRange(f.value.length, f.value.length); U().$('.nd__skroty').hidden = true; });
    klik('#nd-braki', (e) => zapytaj(e.target.textContent));
    if (U().$('#nd-wzor')) U().$('#nd-pole').oninput = (e) => { U().$('.nd__skroty').hidden = !!e.target.value; };
    klik('#nd-koniec', () => { rozmowa = []; mysli = 0; pyt = bladP = ''; U().$('#nd-pole').value = ''; rysuj(); U().$('#nd-pole').focus({ preventScroll: true }); });
    klik('#nd-nastepne', () => zapytaj(ost.nastepne));
    klik('#nd-cofnij', () => { const c = ost.cofnij; rozmowa.pop(); c(); rysuj(); });
    box.querySelectorAll('[data-nd-zrobione]').forEach((b) => { b.onclick = () => { S().aktualizuj('zadania', b.getAttribute('data-nd-zrobione'), { zrobione: true, status: 'Zrobione' }); rysuj(); }; });
    box.querySelectorAll('[data-nd-jutro]').forEach((b) => { b.onclick = () => { S().aktualizuj('zadania', b.getAttribute('data-nd-jutro'), { termin: U().przesun(dzisiaj(), 1) }); rysuj(); }; });
    U().$('#nd-zamknij').onclick = zamknij;
    if (U().$('#nd-wszystko')) U().$('#nd-wszystko').onclick = () => { wszystko = true; rysuj(); };
    box.querySelectorAll('[data-nd]').forEach((b) => { b.onclick = () => {
      const p = widac[Number(b.getAttribute('data-nd'))];
      zamknij();
      if (p.turniej && S().znajdz('turnieje', p.turniej)) S().ustawAktywny(p.turniej);
      idz('#/' + p.gdzie);
    }; });
  }

  /* Gdy ta zakładka jest już otwarta, adres się nie zmienia, więc rysujemy ją od nowa i wracamy na górę. Nowy turniej zaczyna się od nazwy, a zadania od pierwszego niezrobionego. */
  function idz(adres) {
    if (location.hash === adres) window.dispatchEvent(new Event('hashchange')); else location.hash = adres;
    if (adres === '#/turnieje?id=nowy') setTimeout(() => { const n = document.querySelector('#view #f_nazwa'); if (n) n.focus(); }, 150);
    else if (/^#\/turnieje\?id=/.test(adres)) setTimeout(() => { const n = document.querySelector('#tz-zadania .tz-zad li:not(.zadanie--zrobione)'); if (n) n.scrollIntoView({ block: 'center' }); }, 150);
  }

  /* Przypomnienia, z którymi bohater już wyszedł; przełożone wraca jeszcze raz. */
  const kluczP = () => klucz() + '.przypomniane', znak = (p) => [p.zad, p.termin, p.godzina || ''].join('|');
  const byly = () => { try { return JSON.parse(localStorage.getItem(kluczP())) || []; } catch (e) { return []; } };
  function ogloszone(l) {
    const b = byly(), n = l.filter((p) => p.zad && b.indexOf(znak(p)) === -1).map(znak);
    if (n.length) try { localStorage.setItem(kluczP(), JSON.stringify(b.concat(n).slice(-100))); } catch (e) { /* bez pamięci przypomni jeszcze raz */ }
  }
  function pilnuj() {
    if (mysli || document.body.classList.contains('modal-open')) return;
    const b = byly();
    if (!punkty().some((p) => p.zad && b.indexOf(znak(p)) === -1)) return;
    otwarty = true; rysuj();
  }

  function start() {
    try { otwarty = !window.PC_OKNO && localStorage.getItem(klucz()) !== dzisiaj();   /* w oknie na stronie czeka zwinięty */ } catch (e) { otwarty = false; }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && otwarty && !document.body.classList.contains('modal-open')) U().$('#nd-zamknij').click(); });
    rysuj();
    sprawdzModel();
    if (!window.PC_OKNO) { pilnuj(); setInterval(pilnuj, 20000); }
  }

  window.addEventListener('pc-model', sprawdzModel);

  return { start: start, odswiez: () => { if (U().$('#na-dzis')) rysuj(); }, punkty: punkty };
})();

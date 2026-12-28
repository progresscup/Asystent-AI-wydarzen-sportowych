/* Asystent pism: edytor, w którym pismo jest rozłożone na okna, a obok stoi jego podgląd.

   Dwa tryby w tych samych oknach:
   - nowe: pismo od zera. Fragmenty danego rodzaju (asystent.py) są gotowe od wejścia, a to, co
     wynika z profilu i turnieju, stoi w nich od razu. Podgląd rysuje przeglądarka przy każdej literze.
   - wgrane: wniosek albo formularz z pliku (PDF, DOCX, TXT), rozłożony przez serwer (pismo.py).
   - patronat: to samo dla formularza pobranego ze strony urzędu, otwieranego w zakładce Patronaty.
   Formularz z internetu (pismo.typ „www”) nie ma dokumentu do podglądu: odpowiedzi kopiuje się pole po polu na stronę urzędu.
   Każdy wniosek ma ocenę (wniosek_ocena.py): szybką z JEV i pogłębioną z modelu, z poprawkami do wstawienia.

   Treść leży na tym komputerze w stan/pisma/. Do modelu idzie pismo oraz profil (bez logo i numeru
   konta) i turniej. Fragment prywatny, czyli dane do wpłaty, nie idzie ani do modelu, ani na dysk. */

window.PC = window.PC || {};

PC.pismoEdytor = function (tryb) {
  const NOWE = tryb === 'nowe';
  const U = () => PC.util;
  const S = () => PC.store;

  const OD_NOWA = 'Napisz tę odpowiedź od nowa, z wszystkich danych, które do niej pasują.';   // puste polecenie

  let lista = null;         /* wcześniej wgrane pisma */
  let pismo = null;         /* {id, nazwa, typ, rodzaj, tytul, pola, wartosci} */
  let wartosci = {};
  let widoczne = {};        /* tabela -> ile wierszy widać */
  let pomoc = {};           /* id pola -> {stan, polecenie, wartosc, blad} */
  let wgrywa = false, wypelnia = false, blad = '';
  let dopiski = {};         /* id pola -> [uwagi AI do niego]; pod '' to, co dotyczy całego pisma */
  let odpowiedzi = {};      /* pytanie AI -> odpowiedź organizatora; idą do modelu jako fakty przy każdym polu */
  let turniejId = '';
  let podgladTimer = null, zapisTimer = null, nrPodgladu = 0;
  let aktywne = '';
  let korzen = null;

  /* tylko pismo od zera */
  let rodzaje = null, rodzaj = 'patronat', uwagi = '', partnerId = '';
  let poczatkowe = {};      /* wartości złożone z danych; nieruszone zmieniają się razem z turniejem */
  let zakladanie = null;
  let ocena = null, ocenia = 0, ocenaBlad = '', czesci = null, nrOceny = 0;
  let adresat = '';         /* instytucja wybrana w Patronatach */

  /* ---------- dane do modelu ---------- */

  function dane() {
    const A = PC.widoki.asystent;
    const t = S().turniejeChrono().find((x) => x.id === turniejId);
    const p = NOWE && partnerId ? PC.widoki.partnerzy.doPisma(partnerId) : null;
    return Object.assign({ profil: A.profilDoModelu(), turniej: A.daneTurnieju(t) }, p ? { partner: p } : {});
  }

  function prywatne() {
    const w = {};
    if (NOWE && pismo) pismo.pola.filter((p) => p.prywatny).forEach((p) => { w[p.id] = PC.maile.DANE_DO_WPLATY; });
    return w;
  }

  /* To, co wolno wysłać do modelu i zapisać: wartości bez fragmentów prywatnych. */
  function jawne() {
    const w = Object.assign({}, wartosci);
    if (pismo) pismo.pola.filter((p) => p.prywatny).forEach((p) => { delete w[p.id]; });
    return w;
  }

  function doModelu(reszta) {
    const kto = NOWE ? { rodzaj: pismo.rodzaj, uwagi: uwagi } : { id: pismo.id };
    return Object.assign(kto, { wartosci: jawne(), odpowiedzi: odpowiedzi }, dane(), reszta);
  }

  function post(akcja, body) {
    return fetch('/api/pismo/' + akcja, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => r.json());
  }

  /* ---------- wgranie ---------- */

  function wczytajListe() {
    fetch('/api/pismo?typ=' + tryb, { cache: 'no-store' }).then((r) => r.json())
      .then((d) => { lista = d.pisma || []; if (NOWE) rysujListe(); else rysuj(); })
      .catch(() => { lista = []; blad = 'Serwer panelu nie odpowiada. Uruchom panel przez start.command.'; rysuj(); });
  }

  function wgraj(plik, gotowe) {
    if (!plik) return;
    if (plik.size > 15 * 1024 * 1024) { blad = 'Plik ma ponad 15 MB.'; return rysuj(); }
    wgrywa = true; blad = ''; rysuj();
    const r = new FileReader();
    r.onload = () => {
      post('wgraj', { nazwa: plik.name, tresc: r.result, gotowe: gotowe || '' }).then((d) => {
        wgrywa = false;
        if (!d.ok) { blad = d.blad || 'Nie odczytałem pliku.'; return rysuj(); }
        otworzDane(d);
        lista = null;
      }).catch((e) => { wgrywa = false; blad = 'Serwer panelu nie odpowiada: ' + e.message; rysuj(); });
    };
    r.readAsDataURL(plik);
  }

  /* Wejście z „Napisz od zera”: turniej i napisana już treść idą razem z szablonem, model bierze z niej opisy. */
  function zPliku(plik, turniej, gotowe) {
    pismo = null; turniejId = turniej || turniejId;
    wgraj(plik, gotowe);
  }

  function zAdresu(adres) {
    if (!adres.trim() || wgrywa) return;
    wgrywa = true; blad = ''; rysuj();
    post('www', { adres: adres }).then((d) => {
      wgrywa = false;
      if (!d.ok) { blad = d.blad || 'Nie odczytałem formularza.'; return rysuj(); }
      lista = null; otworzDane(d);
    }).catch(() => { wgrywa = false; blad = 'Serwer panelu nie odpowiada.'; rysuj(); });
  }

  /* Wgrany szablon zostaje na liście, a zakładka wraca do pisma od zera. */
  function zamknij() {
    clearTimeout(zapisTimer);
    if (pismo && pismo.id) post('wartosci', { id: pismo.id, wartosci: wartosci, dopiski: dopiski, odpowiedzi: odpowiedzi });
    pismo = null; lista = null; blad = ''; dopiski = {}; odpowiedzi = {};
  }

  function zSerwera(d) { lista = null; korzen = null; otworzDane(d); }

  /* Nowy wniosek o patronat do wskazanej instytucji. Zaczęte pismo zostaje na liście. */
  function dla(kto) { clearTimeout(zapisTimer); if (pismo && pismo.id) zapiszNowe(); adresat = kto; pismo = null; rodzaj = 'patronat'; uwagi = ''; partnerId = ''; korzen = null; }

  function otworz(id) {
    fetch('/api/pismo?id=' + encodeURIComponent(id), { cache: 'no-store' }).then((r) => r.json())
      .then((d) => { if (!d.ok) { blad = d.blad; return rysuj(); } otworzDane(d); });
  }

  function otworzDane(d) {
    pismo = d; wartosci = Object.assign({}, d.wartosci || {}); pomoc = {}; widoczne = {}; dopiski = Object.assign({}, d.dopiski || {}); odpowiedzi = Object.assign({}, d.odpowiedzi || {}); aktywne = ''; blad = '';
    ocena = d.ocena || null; ocenia = 0; ocenaBlad = ''; czesci = null; nrOceny++;
    if (NOWE) {
      rodzaj = d.rodzaj; zakladanie = null;
      if (d.id) { uwagi = d.uwagi || ''; partnerId = d.partnerId || ''; if (d.turniejId !== undefined && d.turniejId !== null) turniejId = d.turniejId; }
      poczatkowe = d.id ? {} : Object.assign({}, wartosci);
      if (adresat && !d.id && d.rodzaj === 'patronat') { wartosci.adresat = adresat; adresat = ''; }
      Object.assign(wartosci, prywatne());
    }
    rysuj();
    odswiezPodglad(true);
  }

  /* ---------- pismo od zera: układ fragmentów, zapis ---------- */

  function zacznij(ktory) {
    rodzaj = ktory || rodzaj;
    return post('nowe', Object.assign({ rodzaj: rodzaj }, dane())).then((d) => {
      if (!d.ok) { blad = d.blad || 'Nie ułożyłem pisma.'; return rysuj(); }
      otworzDane(d);
    }).catch(() => { blad = 'Serwer panelu nie odpowiada. Uruchom panel przez start.command.'; rysuj(); });
  }

  /* Zmiana turnieju albo partnera podmienia tylko to, co panel sam wpisał i czego nikt nie poprawił. */
  function zmienTurniej(id) {
    turniejId = id;
    if (NOWE) zDanych(); else rysuj();
  }

  function zDanych() {
    post('nowe', Object.assign({ rodzaj: rodzaj }, dane())).then((d) => {
      if (!d.ok) return;
      pismo.pola.forEach((p) => {
        const stara = poczatkowe[p.id] || '', obecna = wartosci[p.id] || '';
        if (!p.prywatny && obecna === stara) wartosci[p.id] = (d.wartosci || {})[p.id] || '';
      });
      poczatkowe = Object.assign({}, d.wartosci || {});
      rysuj(); odswiezPodglad(true);
      if (pismo.id) zapiszNowe();
    });
  }

  /* Pismo zakłada się na dysku dopiero przy pierwszej zmianie, żeby samo wejście w zakładkę nie robiło śladu. */
  function zapiszNowe() {
    const co = { rodzaj: rodzaj, wartosci: jawne(), dopiski: dopiski, odpowiedzi: odpowiedzi, uwagi: uwagi, turniejId: turniejId, partnerId: partnerId };
    if (pismo.id) return post('wartosci', Object.assign({ id: pismo.id }, co)).then(() => { lista = null; });
    if (zakladanie) return zakladanie.then(zapiszNowe);
    const to = pismo;
    zakladanie = post('nowe', Object.assign({ zapisz: true }, co)).then((d) => { zakladanie = null; if (d.ok) { to.id = d.id; lista = null; } });
    return zakladanie;
  }

  function calosc(ukryjPrywatne) {
    return pismo.pola.map((p) => {
      const v = String(wartosci[p.id] || '').trim();
      if (!v) return '';
      if (p.prywatny && ukryjPrywatne) return p.etykieta + ': odbiorca i numer konta podane w tym miejscu.';
      return v;
    }).filter(Boolean).join('\n\n');
  }

  function doSkopiowania() {
    const mail = pismo.postac === 'mail';
    const tresc = pismo.pola.filter((p) => !(mail && (p.uklad === 'do' || p.uklad === 'temat')))
      .map((p) => String(wartosci[p.id] || '').trim()).filter(Boolean).join('\n\n');
    return (mail && wartosci.temat ? 'Temat: ' + wartosci.temat + '\n\n' : '') + tresc;
  }

  /* ---------- ocena wniosku ---------- */

  const WYNIK = { supported: ['jest', 'zielony'], partial: ['częściowo', 'bursztyn'], missing: ['brak', 'czerwony'], contradicted: ['sprzeczność', 'czerwony'],
    not_applicable: ['nie dotyczy', 'neutralny'], external: ['dopilnuj', 'neutralny'] };
  const PRIORYTET = { 'krytyczny': 'czerwony', 'wysoki': 'czerwony', 'średni': 'bursztyn', 'niski': 'neutralny' };

  /* Szybka analiza i pogłębiona ruszają razem; ta, która skończy, od razu wchodzi na ekran. */
  function ocen() {
    if (ocenia) return;
    const nr = ++nrOceny, to = pismo, migawka = jawne();
    ocenia = 2; ocenaBlad = ''; czesci = null; rysujOcene();
    const bledy = [];
    ['jev', 'model'].forEach((etap) => {
      const co = Object.assign(doModelu({ etap: etap }), { wartosci: migawka });
      if (pismo.id) co.id = pismo.id;
      /* pismo bez numeru żyje tylko w przeglądarce, więc druga część dostaje wynik pierwszej */
      const start = !pismo.id && etap === 'model' ? pierwsza : Promise.resolve();
      const praca = start.then(() => post('ocena', Object.assign(co, czesci ? { czesci: czesci } : {}))).then((d) => {
        if (nr !== nrOceny || to !== pismo) return;
        if (!d.ok) throw new Error(d.blad || 'Ocena nie powstała.');
        if (d.ocena) { ocena = d.ocena; czesci = d.czesci || null; ocena.stara = JSON.stringify(jawne()) !== JSON.stringify(migawka); }
      }).catch((e) => { bledy.push(e.message); }).then(() => {
        if (nr !== nrOceny || to !== pismo) return;
        ocenia--; ocenaBlad = bledy.filter((x, i) => bledy.indexOf(x) === i).join(' '); rysujOcene();
      });
      if (etap === 'jev') pierwsza = praca;
    });
  }
  let pierwsza = Promise.resolve();

  function nazwaPola(id) {
    const p = pismo.pola.find((x) => x.id === id);
    return p ? p.tytul || p.pytanie || p.etykieta : '';
  }

  function ocenaHTML() {
    const u = U(), o = ocena;
    if (!o && !ocenia && !ocenaBlad) return '';
    const doPola = (id, tekst) => nazwaPola(id) ? '<button type="button" class="ocena__pole" data-ocena-pole="' + id + '">' + u.esc(zDuzej(tekst || nazwaPola(id))) + '</button>' : '';
    let h = '<div class="karta wo"><div class="karta__naglowek"><h2>Ocena wniosku</h2>' + (o && o.stara && !ocenia ? u.znacznik('tekst zmieniony po ocenie', 'bursztyn') : '') +
      '<span class="rozpychacz"></span>' + (ocenia ? '<span class="male przygaszone">Oceniam…</span>' : '<button type="button" class="btn btn--maly" id="wo-ocen">Oceń ponownie</button>') + '</div>';
    if (ocenaBlad) h += '<p class="profil__blad">' + u.esc(ocenaBlad) + '</p>';
    if (!o) return h + '</div>';
    h += '<div class="wo__gora"><div class="ocena__pierscienie">' + o.pierscienie.map((x) => PC.ocenaProfilu.pierscien(x.nazwa, x.ok, x.z)).join('') + '</div>' +
      (o.wymiary.length ? '<div class="wo__wymiary">' + o.wymiary.map((x) => '<div title="' + u.esc(x.opis) + '"><span>' + u.esc(x.nazwa) + '</span><b>' + x.procent + '%</b><i><i style="width:' + x.procent + '%"></i></i></div>').join('') + '</div>' : '') + '</div>';
    if (o.werdykt) h += '<p class="wo__werdykt">' + u.esc(o.werdykt) + '</p>';
    if (o.uwagi.length) {
      h += '<h3>Co poprawić</h3><div class="wo__uwagi">' + o.uwagi.map((x, i) => '<div class="wo__uwaga"><div>' + u.znacznik(x.priorytet, PRIORYTET[x.priorytet]) + ' ' + doPola(x.pole) + '</div>' +
        '<p>' + u.esc(x.problem) + ' ' + u.esc(x.poprawka) + '</p>' + (x.propozycja && String(wartosci[x.pole] || '') !== x.propozycja ? '<details><summary>Nowa treść</summary><p class="wo__tresc">' + u.esc(x.propozycja) + '</p>' +
        '<button type="button" class="btn btn--maly btn--glowny" data-wo-wstaw="' + i + '">Wstaw do pola</button></details>' : '') + '</div>').join('') + '</div>';
    }
    const zle = o.sprawdzenia.filter((x) => ['partial', 'missing', 'contradicted'].indexOf(x.wynik) >= 0), reszta = o.sprawdzenia.filter((x) => zle.indexOf(x) < 0);
    const wiersz = (x) => '<div title="' + u.esc(x.cytat ? 'W źródle: ' + x.cytat : '') + '">' + u.znacznik(WYNIK[x.wynik][0], WYNIK[x.wynik][1]) + ' ' + (doPola(x.pole) ? doPola(x.pole) + ': ' : '') + u.esc(x.tekst) + '</div>';
    if (o.puste.length || zle.length || o.slabe.length) {
      h += '<h3>Braki</h3><div class="ocena__lista">' + (o.puste.length ? '<div>' + u.znacznik('uzupełnij', 'bursztyn') + ' ' + o.puste.map((x) => doPola(x.pole, x.tekst)).join(', ') + '</div>' : '') +
        zle.map(wiersz).join('') + o.slabe.map((x) => '<div>' + u.znacznik('za ogólnie', 'bursztyn') + ' ' + doPola(x.pole) + ': ' + u.esc(x.tekst) + '</div>').join('') + '</div>';
    }
    if (reszta.length) h += '<details class="wo__reszta"><summary>Pozostałe sprawdzenia: ' + reszta.length + '</summary><div class="ocena__lista">' + reszta.map(wiersz).join('') + '</div></details>';
    return h + '</div>';
  }

  function rysujOcene() {
    const el = korzen && korzen.querySelector('#wo');
    if (!el || !pismo) return;
    el.innerHTML = ocenaHTML();
    const b = korzen.querySelector('#pw-ocen');
    if (b) { b.disabled = !!ocenia; b.textContent = ocenia ? 'Oceniam…' : 'Oceń wniosek'; b.hidden = !!ocena && !ocenia; }
    const p = el.querySelector('#wo-ocen');
    if (p) p.onclick = ocen;
    el.querySelectorAll('[data-ocena-pole]').forEach((x) => { x.onclick = () => skupPole(x.getAttribute('data-ocena-pole')); });
    el.querySelectorAll('[data-wo-wstaw]').forEach((x) => { x.onclick = () => {
      const w = ocena.uwagi[+x.getAttribute('data-wo-wstaw')];
      wartosci[w.pole] = w.propozycja;
      const pole = korzen.querySelector('[data-wartosc="' + w.pole + '"]');
      if (pole) pole.value = w.propozycja;
      zmieniono(w.pole); rysujOcene(); skupPole(w.pole);
    }; });
  }

  /* ---------- kopiowanie odpowiedzi do formularza na stronie urzędu ---------- */

  const WWW = () => pismo && pismo.typ === 'www';
  const kopiujHTML = (id) => !WWW() ? '' : '<button type="button" class="pw-kopiuj" data-kopiuj="' + id + '" title="Kopiuj odpowiedź" aria-label="Kopiuj odpowiedź">' +
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"/></svg></button>';

  /* Cały formularz jako tekst: część, pytanie, odpowiedź. */
  function calyFormularz() {
    let sekcja = '';
    return bloki().filter(maTresc).map((b) => {
      const p = b.pola[0], v = (x) => String(wartosci[x.id] || '').trim();
      const odp = b.rodzaj === 'grupa' ? b.pola.filter((x) => zaznaczone(v(x))).map((x) => x.odpowiedz).join(', ')
        : b.rodzaj === 'tabela' ? wierszeTabeli(b).filter((w) => w.some(v)).map((w, i) => (i + 1) + '. ' + w.filter(v).map((x) => x.kolumna + ': ' + v(x)).join(', ')).join('\n')
        : p.typ === 'wybor' ? 'tak' : v(p);
      const nag = p.sekcja && p.sekcja !== sekcja ? p.sekcja.toUpperCase() + '\n\n' : '';
      sekcja = p.sekcja || sekcja;
      return nag + (p.tytul || p.pytanie || p.etykieta) + ':\n' + odp;
    }).join('\n\n');
  }

  /* Podgląd pisma od zera: rysowany w przeglądarce, więc zmienia się z każdą literą. Wymiary są w punktach
     strony A4, tych samych, z których pismo.py składa PDF. */
  function podgladNowe() {
    const el = korzen && korzen.querySelector('#pw-podglad');
    if (!el || !pismo) return;
    const u = U(), profil = S().stan().profil || {};
    const tekst = (v) => u.esc(v).replace(/\[uzupełnij[^\]]*\]/g, (x) => '<mark>' + x + '</mark>').replace(/\n/g, '<br>');
    const pole = (p) => {
      const v = String(wartosci[p.id] || '').trim();
      let srodek = v ? tekst(v) : u.esc(p.etykieta);
      if (v && p.uklad === 'zalaczniki') {
        srodek = 'Załączniki:<br>' + v.split('\n').map((x) => x.replace(/^[\s\-•]+/, '').trim()).filter(Boolean)
          .map((x, i) => (i + 1) + '. ' + tekst(x)).join('<br>');
      }
      if (p.uklad === 'do') srodek = '<span class="pn-do">Do:</span> ' + srodek;
      if (p.uklad === 'nadawca' && profil.logo) srodek = '<div class="pn-logo"><img src="' + profil.logo + '" alt=""></div>' + srodek;
      return '<div class="pn-f pn-f--' + p.uklad + (v ? '' : ' pn-f--puste') + '" data-pole="' + p.id + '">' + srodek + '</div>';
    };
    const gora = pismo.postac === 'post'
      ? '<div class="pn-profil">' + (profil.logo ? '<img src="' + profil.logo + '" alt="">' : '') + '<strong>' + u.esc(profil.skrot || profil.nazwa || '') + '</strong></div>' : '';
    const przewin = el.scrollTop;
    el.innerHTML = '<div class="pn-kartka pn-kartka--' + pismo.postac + '"><div class="pn-tresc">' + gora + pismo.pola.map(pole).join('') + '</div></div>';
    el.scrollTop = przewin;
    el.querySelectorAll('[data-pole]').forEach((x) => { x.onclick = () => skupPole(numerPola(x)); });
    podswietl();
  }

  /* ---------- zapis i podgląd ---------- */

  function zmieniono(id) {
    const b = id && pismo.pola.find((p) => p.id === id);
    if (b && dopiski[id] && !b.wielolinijkowe && b.typ !== 'komorka' && String(wartosci[id] || '').trim() && String(wartosci[id]).indexOf('[uzupełnij') === -1) { delete dopiski[id]; rysujUwagi(id); }
    clearTimeout(zapisTimer);
    if (ocena && !ocena.stara) { ocena.stara = true; rysujOcene(); }
    if (NOWE) {
      zapisTimer = setTimeout(zapiszNowe, 600);
    } else zapisTimer = setTimeout(() => post('wartosci', { id: pismo.id, wartosci: wartosci, dopiski: dopiski, odpowiedzi: odpowiedzi }), 600);
    odswiezPodglad(false);
    licznik();
    odswiezZlozony();
  }

  function odswiezPodglad(odRazu) {
    clearTimeout(podgladTimer);
    if (WWW()) return;
    if (NOWE) return podgladNowe();
    podgladTimer = setTimeout(() => {
      const nr = ++nrPodgladu;
      post('podglad', { id: pismo.id, wartosci: wartosci }).then((d) => {
        if (nr !== nrPodgladu || !korzen) return;
        const el = korzen.querySelector('#pw-podglad');
        if (!el) return;
        if (!d.ok) { el.innerHTML = '<p class="profil__blad">' + U().esc(d.blad || 'Podgląd nie powstał.') + '</p>'; return; }
        const przewin = el.scrollTop;
        el.innerHTML = d.strony ? stronyHTML(d) : '<div class="' + (d.uklad ? 'dx-uklad' : 'pw-tekst') + '">' + d.html + '</div>';
        el.scrollTop = przewin;
        podswietl();
        el.querySelectorAll('[data-pole]').forEach((x) => { x.onclick = () => skupPole(numerPola(x)); });
      });
    }, odRazu ? 0 : 450);
  }

  function stronyHTML(d) {
    return d.strony.map((src, i) => {
      const [w, h] = d.rozmiary[i];
      return '<div class="pw-strona"><img src="' + src + '" alt="strona ' + (i + 1) + '">' +
        d.pola.filter((p) => p.strona === i).map((p) => {
          const r = p.rect;
          return '<span class="pw-ramka" data-pole="' + p.id + '" style="left:' + (r[0] / w * 100) + '%;top:' + (r[1] / h * 100) + '%;width:' +
            ((r[2] - r[0]) / w * 100) + '%;height:' + ((r[3] - r[1]) / h * 100) + '%"></span>';
        }).join('') + '</div>';
    }).join('');
  }

  function podswietl() {
    if (!korzen) return;
    korzen.querySelectorAll('#pw-podglad [data-pole]').forEach((x) => x.classList.toggle('pw-aktywne', numerPola(x) === aktywne));
    const cel = korzen.querySelector('#pw-podglad [data-pole="' + aktywne + '"]');
    const okno = korzen.querySelector('#pw-podglad');
    if (cel && okno) {
      const a = cel.getBoundingClientRect(), b = okno.getBoundingClientRect();
      if (a.top < b.top || a.bottom > b.bottom) okno.scrollTop += a.top - b.top - b.height / 3;
    }
  }

  /* druga linia tej samej rubryki ma w podglądzie numer f1~1 */
  function numerPola(x) { return x.getAttribute('data-pole').split('~')[0]; }

  function skupPole(id) {
    const q = pismo.pola.find((x) => x.id === id) || {};
    const el = korzen && korzen.querySelector('[data-wartosc="' + id + '"], [data-lista-grupy="' + (q.grupa || id) + '"]');
    if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  function zaznaczone(v) { return /^(x|tak|1|true)$/i.test(String(v || '').trim()); }

  function licznik() {
    const el = korzen && korzen.querySelector('#pw-licznik');
    if (!el || !pismo) return;
    /* pytanie z odpowiedziami i cała tabela liczą się jako jedno pole, pojedyncza kratka wcale */
    const pola = bloki().filter((b) => b.rodzaj !== 'pole' || b.pola[0].typ !== 'wybor');
    const ok = pola.filter(maTresc).length;
    el.textContent = ok + ' z ' + pola.length + (NOWE ? ' fragmentów gotowych' : ' pól wypełnionych');
    pismo.pola.filter((p) => p.limit).forEach((p) => {
      const l = korzen.querySelector('[data-limit="' + p.id + '"]');
      const n = Array.from(String(wartosci[p.id] || '')).length;
      if (l) { l.textContent = n + ' / ' + p.limit; l.classList.toggle('pn-limit--ponad', n > p.limit); }
    });
  }

  /* ---------- AI ---------- */

  function wypelnijWszystko() {
    const puste = [].concat.apply([], bloki().filter((b) => !maTresc(b)).map((b) => b.pola)).filter((p) => !p.prywatny).map((p) => p.id);
    if (!puste.length) { U().toast('Wszystkie pola mają już treść. Użyj pomocy AI przy konkretnym polu.'); return; }
    wypelnia = true; blad = ''; rysuj();
    const to = pismo;
    post('wypelnij', doModelu({ pola: puste })).then((d) => {
      if (to !== pismo) { wypelnia = false; return; }
      wypelnia = false;
      if (!d.ok) { blad = d.blad || 'Model nie odpowiedział.'; return rysuj(); }
      Object.assign(wartosci, d.wartosci || {});
      puste.concat('').forEach((id) => { delete dopiski[id]; });
      dopisz(d.braki);
      rysuj(); zmieniono();
    }).catch((e) => { wypelnia = false; blad = 'Serwer panelu nie odpowiada: ' + e.message; rysuj(); });
  }

  /* Uwagi AI stoją pod polem, którego dotyczą. Znikają po „✕”, a przy krótkim polu także po wpisaniu odpowiedzi. */
  function dopisz(l) {
    (l || []).forEach((b) => { const x = dopiski[b.id] = dopiski[b.id] || []; if (x.indexOf(b.tekst) === -1) x.push(b.tekst); });
  }

  function uwagiHTML(b) {
    const u = U();
    return b.pola.map((p) => {
      const l = dopiski[p.id] || [], pisz = p.wielolinijkowe && p.typ !== 'komorka' && p.typ !== 'wybor';
      return l.map((t, i) => '<p><span>' + u.esc(t) + '</span><button type="button" data-dopisek="' + p.id + '" data-i="' + i + '" title="Usuń uwagę" aria-label="Usuń uwagę">✕</button></p>' + (pisz ? odpowiedzHTML(t) : '')).join('') +
        (pisz && l.length ? guzikDopisz(p.id, l, 'data-dopisz') : '');
    }).join('');
  }

  /* Odpowiedź na pytanie AI wpisuje się tuż pod nim. „Dopisz do tekstu” pokazuje się, gdy jest co dopisać. */
  const odpowiedzHTML = (t) => '<input type="text" class="pw-odp" data-odp="' + U().esc(t) + '" aria-label="' + U().esc(t) + '" placeholder="Odpowiedź" value="' + U().esc(odpowiedzi[t] || '') + '">';
  const maOdpowiedz = (l) => l.some((t) => String(odpowiedzi[t] || '').trim());
  const guzikDopisz = (id, l, co) => '<button type="button" class="btn btn--maly btn--glowny pw-dopisz" ' + co + '="' + id + '"' + (maOdpowiedz(l) ? '' : ' hidden') + '>Dopisz do tekstu</button>';

  function podepnijOdpowiedzi(el, co, pytania, wyslij) {
    el.querySelectorAll('[' + co + ']').forEach((g) => { g.onclick = () => wyslij(g.getAttribute(co)); });
    el.querySelectorAll('[data-odp]').forEach((x) => {
      const g = () => Array.from(el.querySelectorAll('[' + co + ']')).find((y) => pytania(y.getAttribute(co)).indexOf(x.getAttribute('data-odp')) !== -1);
      x.oninput = () => {
        const t = x.getAttribute('data-odp');
        if (x.value.trim()) odpowiedzi[t] = x.value; else delete odpowiedzi[t];
        const y = g();
        if (y) y.hidden = !maOdpowiedz(pytania(y.getAttribute(co)));
        zapiszOdpowiedzi();
      };
      x.onkeydown = (e) => { const y = g(); if (e.key === 'Enter' && y && !y.hidden && !y.disabled) { e.preventDefault(); y.click(); } };
    });
  }

  function zapiszOdpowiedzi() {
    clearTimeout(zapisTimer);
    zapisTimer = setTimeout(NOWE ? zapiszNowe : () => post('wartosci', { id: pismo.id, wartosci: wartosci, dopiski: dopiski, odpowiedzi: odpowiedzi }), 600);
  }

  /* Model wplata odpowiedzi w tekst. Wraca propozycja, a z pytań zostają tylko te bez odpowiedzi. */
  function dopiszOdpowiedzi(id, tekst, pytania) {
    const zostaje = pytania.filter((t) => !String(odpowiedzi[t] || '').trim()).map((t) => ({ id: id, tekst: t })), to = pismo;
    const przed = pomoc[id] && pomoc[id].wartosc !== undefined ? pomoc[id] : null, w = {};
    w[id] = tekst;
    pomoc[id] = Object.assign({}, przed, { stan: przed ? 'gotowe' : 'pisze', dopisuje: true, blad: '' });
    pokazPomoc(id);
    const nie = (b) => { pomoc[id] = przed ? Object.assign({}, przed, { blad: b }) : { stan: 'blad', blad: b }; rysujPomoc(id); };
    post('wypelnij', doModelu({ pola: [id], wartosci: Object.assign(jawne(), w), polecenie: 'Wpleć w obecną odpowiedź fakty z odpowiedzi organizatora na pytania: ' + pytania.filter((t) => odpowiedzi[t]).join(' ').slice(0, 560) + ' Pozostałą treść zostaw bez zmian.' })).then((d) => {
      if (to !== pismo) return;
      if (!d.ok) return nie(d.blad || 'Model nie odpowiedział.');
      pomoc[id] = { stan: 'gotowe', wartosc: (d.wartosci || {})[id] || tekst, braki: zostaje };
      rysujPomoc(id);
    }).catch((e) => { if (to === pismo) nie(e.message); });
  }

  function pokazPomoc(id) {
    const el = korzen && korzen.querySelector('[data-pomoc-pola="' + id + '"]'), g = korzen && korzen.querySelector('[data-ai="' + id + '"]');
    if (el) el.hidden = false;
    if (g) g.setAttribute('aria-expanded', true);
    rysujPomoc(id);
  }
  const podPolem = (b) => '<div class="pw-dopiski" data-dopiski="' + b.klucz + '">' + uwagiHTML(b) + '</div>';

  function rysujUwagi(id) {
    const b = bloki().find((x) => x.pola.some((p) => p.id === id)), el = b && korzen && korzen.querySelector('[data-dopiski="' + b.klucz + '"]');
    if (el) { el.innerHTML = uwagiHTML(b); podepnijUwagi(el); }
  }

  function podepnijUwagi(el) {
    el.querySelectorAll('[data-dopisek]').forEach((x) => { x.onclick = () => {
      const id = x.getAttribute('data-dopisek');
      dopiski[id] = dopiski[id].filter((t, i) => i !== +x.getAttribute('data-i'));
      if (!dopiski[id].length) delete dopiski[id];
      if (id) rysujUwagi(id); else rysuj();
      zmieniono(id);
    }; });
    podepnijOdpowiedzi(el, 'data-dopisz', (id) => dopiski[id] || [], (id) => dopiszOdpowiedzi(id, wartosci[id] || '', dopiski[id]));
  }

  function pomocAI(id, polecenie) {
    pomoc[id] = { stan: 'pisze', polecenie: polecenie };
    rysujPomoc(id);
    post('wypelnij', doModelu({ pola: [id], polecenie: polecenie })).then((d) => {
      if (!d.ok) { pomoc[id] = { stan: 'blad', polecenie: polecenie, blad: d.blad || 'Model nie odpowiedział.' }; return rysujPomoc(id); }
      pomoc[id] = { stan: 'gotowe', polecenie: polecenie, wartosc: (d.wartosci || {})[id] || '', braki: d.braki || [] };
      rysujPomoc(id);
    }).catch((e) => { pomoc[id] = { stan: 'blad', polecenie: polecenie, blad: e.message }; rysujPomoc(id); });
  }

  function pomocHTML(id) {
    const u = U(), w = pomoc[id] || {};
    let h = '<div class="pomoc-ai__wiersz"><span class="pomoc-ai__znak">✦ Pomoc AI</span>' +
      '<input type="text" class="pomoc-ai__polecenie" data-polecenie="' + id + '" placeholder="Napisz, co zmienić" value="' + u.esc(w.polecenie === OD_NOWA ? '' : w.polecenie || '') + '">' +
      '<button class="btn btn--maly btn--glowny" data-wyslij="' + id + '"' + (w.stan === 'pisze' ? ' disabled' : '') + '>' + (w.stan === 'pisze' ? 'Piszę…' : 'Wyślij') + '</button></div>';
    if (w.blad) h += '<p class="profil__blad">' + u.esc(w.blad) + '</p>';
    if (w.stan === 'gotowe') {
      h += '<div class="pomoc-ai__wynik"><div class="pomoc-ai__tekst">' + (u.esc(w.wartosc).replace(/\n/g, '<br>') || '<span class="przygaszone">model zostawił pole puste</span>') + '</div>' +
        (w.braki && w.braki.length ? '<div class="pw-dopiski pomoc-ai__braki"><strong>Warto dopisać</strong>' + w.braki.map((b) => '<p><span>' + u.esc(b.tekst) + '</span></p>' + odpowiedzHTML(b.tekst)).join('') + (w.dopisuje ? '' : guzikDopisz(id, w.braki.map((b) => b.tekst), 'data-dopisz-wynik')) + '</div>' : '') +
        '<div class="pomoc-ai__przyciski"><button class="btn btn--maly btn--glowny" data-zastosuj="' + id + '"' + (w.dopisuje ? ' disabled' : '') + '>' + (w.dopisuje ? 'Dopisuję…' : 'Zastosuj') + '</button>' +
        '<button class="btn btn--maly" data-odrzuc="' + id + '">Odrzuć</button></div></div>';
    }
    return h;
  }

  function rysujPomoc(id) {
    const el = korzen && korzen.querySelector('[data-pomoc-pola="' + id + '"]');
    if (!el) return;
    el.innerHTML = pomocHTML(id);
    podepnijPomoc(el);
  }

  function podepnijPomoc(el) {
    podepnijOdpowiedzi(el, 'data-dopisz-wynik', (id) => ((pomoc[id] || {}).braki || []).map((b) => b.tekst), (id) => dopiszOdpowiedzi(id, pomoc[id].wartosc, pomoc[id].braki.map((b) => b.tekst)));
    el.querySelectorAll('[data-wyslij]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-wyslij');
        const pol = el.querySelector('[data-polecenie="' + id + '"]').value.trim();
        pomocAI(id, pol || OD_NOWA);
      };
    });
    el.querySelectorAll('[data-polecenie]').forEach((i) => {
      i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); pomocAI(i.getAttribute('data-polecenie'), i.value.trim() || OD_NOWA); } };
    });
    el.querySelectorAll('[data-zastosuj]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-zastosuj');
        wartosci[id] = pomoc[id].wartosc;
        const pole = korzen.querySelector('[data-wartosc="' + id + '"]');
        if (pole) pole.value = wartosci[id];
        delete dopiski[id]; dopisz((pomoc[id].braki || []).map((b) => ({ id: id, tekst: b.tekst }))); rysujUwagi(id);
        delete pomoc[id]; rysujPomoc(id); zmieniono(id);
      };
    });
    el.querySelectorAll('[data-odrzuc]').forEach((b) => { b.onclick = () => { delete pomoc[b.getAttribute('data-odrzuc')]; rysujPomoc(b.getAttribute('data-odrzuc')); }; });
  }

  /* ---------- widok ---------- */

  /* Pole, pytanie z odpowiedziami albo tabela: każde to jedna karta z jednym numerem. */
  function bloki() {
    const wynik = [];
    pismo.pola.forEach((p) => {
      const klucz = p.tabela || p.grupa, o = klucz && wynik.find((b) => b.klucz === klucz);
      if (o) o.pola.push(p);
      else wynik.push({ klucz: klucz || p.id, rodzaj: p.tabela ? 'tabela' : p.grupa ? 'grupa' : 'pole', pola: [p] });
    });
    return wynik;
  }

  function maTresc(b) { return b.pola.some((p) => String(wartosci[p.id] || '').trim()); }
  const zDuzej = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const numer = (i) => '<span class="pw-nr">' + (i + 1) + '</span> ';

  /* Lista rozwijana jak na stronie urzędu. Wpis spoza listy zostaje widoczny, dopóki ktoś nie wybierze odpowiedzi. */
  function listaHTML(p, atrybuty) {
    const u = U(), v = String(wartosci[p.id] || '').trim(), jest = p.opcje.find((o) => o.toLowerCase() === v.toLowerCase());
    return '<select data-wartosc="' + p.id + '"' + (v ? '' : ' class="is-puste"') + (atrybuty || '') + '><option value="">Wybierz</option>' + (v && !jest ? '<option selected value="' + u.esc(v) + '">' + u.esc(v) + '</option>' : '') +
      p.opcje.map((o) => '<option value="' + u.esc(o) + '"' + (o === jest ? ' selected' : '') + '>' + u.esc(o) + '</option>').join('') + '</select>';
  }

  function wierszeTabeli(b) {
    const w = [];
    b.pola.forEach((p) => { (w[p.wiersz - 1] = w[p.wiersz - 1] || []).push(p); });
    return w;
  }

  /* Tabela z pisma ma te same kolumny i wiersze co w dokumencie. Bardzo długa pokazuje dziesięć, kolejne dochodzą plusem. */
  function tabelaHTML(b, sekcja) {
    const u = U(), w = wierszeTabeli(b), stale = w.some((x) => x[0].nazwa_wiersza);
    let ile = 0;
    w.forEach((x, n) => { if (x.some((p) => String(wartosci[p.id] || '').trim())) ile = n + 1; });
    ile = stale || w.length <= 12 ? w.length : Math.min(w.length, Math.max(ile, widoczne[b.klucz] || 10));
    const kol = [];
    w.forEach((x) => x.forEach((p) => { if (kol.indexOf(p.kolumna) < 0) kol.push(p.kolumna); }));
    const tytul = b.pola[0].tytul || '', sam = bloki().filter((x) => x.rodzaj === 'tabela' && (x.pola[0].sekcja || '') === sekcja).length < 2;
    const ilosc = (k) => /^(ilo|liczb|szt|lp|kwot|warto|cena|nr)/i.test(k);
    return '<div class="pw-rubryka pw-rubryka--cala">' + (tytul && !(sekcja && sam) ? '<div class="pw-tytul">' + u.esc(tytul) + '</div>' : '') +
      '<div class="pw-tab"><table><thead><tr><th></th>' + kol.map((k) => '<th' + (ilosc(k) ? ' class="pw-tab__waska"' : '') + '>' + u.esc(k) + '</th>').join('') + '</tr></thead><tbody>' +
      w.slice(0, ile).map((x, n) => '<tr><th scope="row"' + (stale ? ' class="pw-tab__nazwa"' : '') + '>' + u.esc(x[0].nazwa_wiersza || (n + 1) + '.') + '</th>' + kol.map((k) => {
        const p = x.find((y) => y.kolumna === k);
        const nazwa = ' aria-label="' + u.esc((x[0].nazwa_wiersza || 'Wiersz ' + (n + 1)) + ': ' + k) + '"';
        return '<td>' + (p && p.opcje && p.opcje.length ? listaHTML(p, nazwa) : p ? '<input type="text" data-wartosc="' + p.id + '" value="' + u.esc(wartosci[p.id] || '') + '" aria-label="' + u.esc((x[0].nazwa_wiersza || 'Wiersz ' + (n + 1)) + ': ' + k) + '"' + (p.opis ? ' title="' + u.esc(p.opis) + '"' : '') + '>' + kopiujHTML(p.id) : '') + '</td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div>' +
      (ile < w.length ? '<button type="button" class="btn btn--maly pw-wiersz__dodaj" data-wiersz-dodaj="' + b.klucz + '" data-ile="' + ile + '">+ Dodaj wiersz</button>' : '') + podPolem(b) + '</div>';
  }

  /* Pismo z pliku: części jak w dokumencie, w nich krótkie rubryki obok siebie, opisy na całą szerokość, tabela jak tabela. */
  function czesciHTML() {
    const u = U(), czesci = [];
    bloki().forEach((b) => {
      const t = b.pola[0].sekcja || '', o = czesci[czesci.length - 1];
      if (o && o.tytul === t) o.bloki.push(b); else czesci.push({ tytul: t, bloki: [b] });
    });
    return czesci.map((c, i) => '<section class="pw-czesc">' + (c.tytul ? '<h3>' + numer(i) + u.esc(c.tytul) + '</h3>' : '') + '<div class="pw-siatka">' +
      c.bloki.map((b) => rubrykaHTML(b, c.tytul)).join('') + '</div></section>').join('') + naStronieHTML();
  }

  /* Zgody i pliki: tego panel nie robi za człowieka. */
  function naStronieHTML() {
    const u = U(), l = (t, x) => !x || !x.length ? '' : '<div class="pw-rubryka pw-rubryka--cala"><div class="pw-tytul">' + t + '</div><ul class="pw-lista">' + x.map((y) => '<li>' + u.esc(y) + '</li>').join('') + '</ul></div>';
    const h = l('Zaznacz sam', pismo.zgody) + l('Dołącz pliki', pismo.pliki);
    return !WWW() || !h ? '' : '<section class="pw-czesc"><h3>Na stronie urzędu</h3><div class="pw-siatka">' + h + '</div></section>';
  }

  function rubrykaHTML(b, sekcja) {
    const u = U(), p = b.pola[0], opis = (t) => t ? '<span class="podpowiedz">' + u.esc(t) + '</span>' : '';
    if (b.rodzaj === 'tabela') return tabelaHTML(b, sekcja);
    if (b.rodzaj === 'grupa') {
      const pyt = p.pytanie;
      if (p.rozwijane) {
        const wybrane = b.pola.find((x) => zaznaczone(wartosci[x.id]));
        return '<div class="pw-rubryka"><div class="pw-glowa"><div class="pw-etykieta"><label for="pw-' + p.grupa + '">' + u.esc(zDuzej(pyt)) + '</label></div>' + opis(p.opis) + '</div>' +
          '<select id="pw-' + p.grupa + '" data-lista-grupy="' + p.grupa + '"' + (wybrane ? '' : ' class="is-puste"') + '><option value="">Wybierz</option>' +
          b.pola.map((x) => '<option value="' + x.id + '"' + (x === wybrane ? ' selected' : '') + '>' + u.esc(x.odpowiedz) + '</option>').join('') + '</select>' + podPolem(b) + '</div>';
      }
      return '<div class="pw-rubryka pw-rubryka--cala" role="group" aria-label="' + u.esc(pyt) + '">' + (pyt.toLowerCase() === sekcja.toLowerCase() ? '' : '<div class="pw-tytul">' + u.esc(zDuzej(pyt)) + '</div>') +
        opis(/skreśl|podkreśl|zaznacz/i.test(p.opis || '') ? '' : p.opis) + '<div class="pw-odpowiedzi' + (b.pola.some((x) => x.odpowiedz.length > 34) ? ' pw-odpowiedzi--pion' : '') + '">' + b.pola.map((x) =>
          '<label class="pw-wybor"><input type="' + (x.wiele ? 'checkbox' : 'radio') + '" name="gr-' + x.grupa + '" data-grupa="' + x.grupa + '" data-wartosc="' + x.id + '"' +
          (zaznaczone(wartosci[x.id]) ? ' checked' : '') + '> <span>' + u.esc(zDuzej(x.odpowiedz)) + '</span></label>').join('') + '</div>' + podPolem(b) + '</div>';
    }
    const v = wartosci[p.id] || '';
    if (p.typ === 'wybor') {
      return '<div class="pw-rubryka pw-rubryka--cala"><label class="pw-wybor"><input type="checkbox" data-wartosc="' + p.id + '"' + (zaznaczone(v) ? ' checked' : '') + '> <span>' + u.esc(zDuzej(p.etykieta)) + '</span></label>' + podPolem(b) + '</div>';
    }
    if (p.opcje && p.opcje.length) return '<div class="pw-rubryka"><div class="pw-glowa"><div class="pw-etykieta"><label for="pw-' + p.id + '">' + u.esc(p.etykieta) + '</label></div></div>' + listaHTML(p, ' id="pw-' + p.id + '"') + podPolem(b) + '</div>';
    const dlugie = p.wielolinijkowe, dwie = (p.dalsze || []).length;
    if (p.warunek && !zaznaczone(wartosci[p.warunek]) && !v) return '';      /* szczegóły do odpowiedzi, której nie zaznaczono */
    return '<div class="pw-rubryka' + (dlugie ? ' pw-rubryka--cala' : '') + '"><div class="pw-glowa"><div class="pw-etykieta"><label for="pw-' + p.id + '">' + u.esc(p.etykieta) + '</label>' + (p.limit ? '<span class="pn-limit" data-limit="' + p.id + '"></span>' : '') +
      (dlugie ? '<button type="button" class="pw-ai" data-ai="' + p.id + '" aria-expanded="' + !!pomoc[p.id] + '">✦ Pomoc AI</button>' : '') + kopiujHTML(p.id) + '</div>' + opis(dlugie ? p.opis : '') + '</div>' +
      (dlugie || dwie ? '<textarea id="pw-' + p.id + '" data-wartosc="' + p.id + '" rows="' + (dlugie ? Math.min(12, Math.max(3, Math.ceil(v.length / 70) + v.split('\n').length - 1)) : dwie + 1) + '">' + u.esc(v) + '</textarea>'
        : '<input type="text" id="pw-' + p.id + '" data-wartosc="' + p.id + '" value="' + u.esc(v) + '"' + (p.opis ? ' title="' + u.esc(p.opis) + '"' : '') + '>') + podPolem(b) +
      (dlugie ? '<div class="pomoc-ai" data-pomoc-pola="' + p.id + '"' + (pomoc[p.id] ? '' : ' hidden') + '>' + pomocHTML(p.id) + '</div>' : '') + '</div>';
  }

  function podepnijTabele(kontener) {
    const blok = (k) => bloki().find((b) => b.klucz === k);
    kontener.querySelectorAll('[data-wiersz-dodaj]').forEach((x) => {
      x.onclick = () => {
        const k = x.getAttribute('data-wiersz-dodaj'), n = +x.getAttribute('data-ile');
        widoczne[k] = n + 1; rysuj(); skupPole(wierszeTabeli(blok(k))[n][0].id);
      };
    });
  }

  function wgranieHTML() {
    const u = U();
    let h = '<div class="karta"><div class="karta__naglowek"><h2>Wgraj szablon gminy albo instytucji</h2></div>' +
      '<label class="pw-upuszcz' + (wgrywa ? ' pw-upuszcz--praca' : '') + '" id="pw-upuszcz">' +
      '<input type="file" id="pw-plik" accept=".pdf,.docx,.txt" hidden>' +
      (wgrywa ? '<strong>Rozkładam szablon na pola…</strong><span>to zwykle trwa kilkanaście sekund</span>'
        : '<strong>Przeciągnij tu ich wniosek albo formularz</strong><span>PDF, DOCX albo TXT, do 15 MB · albo kliknij, żeby wybrać plik</span>') +
      '</label><form class="pw-link" id="pw-link"><input type="text" inputmode="url" id="pw-adres" placeholder="albo wklej link do formularza w internecie" aria-label="Link do formularza w internecie"' + (wgrywa ? ' disabled' : '') + '>' +
      '<button class="btn"' + (wgrywa ? ' disabled' : '') + '>Rozłóż na pola</button></form>' + (blad ? '<p class="profil__blad">' + u.esc(blad) + '</p>' : '');
    if (lista && lista.length) {
      h += '<h3 class="pw-lista__tytul">Wgrane wcześniej</h3><table class="tabela"><tbody>' + lista.map((p) =>
        '<tr><td><a href="#" data-otworz="' + p.id + '">' + u.esc(p.tytul || p.nazwa) + '</a><div class="male przygaszone">' + u.esc(p.nazwa) + '</div></td>' +
        '<td class="male">' + u.esc(p.wgrano) + '</td><td class="male">' + p.wypelnione + ' z ' + p.pola + ' pól</td>' +
        '<td style="text-align:right"><button class="btn btn--maly btn--cichy" data-usun="' + p.id + '">Usuń</button></td></tr>').join('') + '</tbody></table>';
    }
    return h + '</div>';
  }

  function wybierzTurniejHTML() {
    const u = U();
    return '<select id="pw-turniej"><option value="">bez turnieju</option>' + S().turniejeChrono().map((t) =>
      '<option value="' + t.id + '"' + (t.id === turniejId ? ' selected' : '') + '>' + u.esc(u.fmtData(t.dataOd) + ' · ' + t.nazwa) + '</option>').join('') + '</select>';
  }

  function listaNowychHTML() {
    const u = U();
    if (!lista || !lista.length) return '';
    return '<div class="karta"><h3 class="pw-lista__tytul">Zaczęte pisma</h3><table class="tabela"><tbody>' + lista.map((p) =>
      '<tr><td><a href="#" data-otworz="' + p.id + '">' + u.esc(p.temat || p.nazwa) + '</a><div class="male przygaszone">' + u.esc(p.nazwa) + '</div></td>' +
      '<td class="male">' + u.esc(p.wgrano) + '</td><td class="male">' + p.wypelnione + ' z ' + p.pola + ' fragmentów</td>' +
      '<td style="text-align:right"><button class="btn btn--maly btn--cichy" data-usun="' + p.id + '">Usuń</button></td></tr>').join('') + '</tbody></table></div>';
  }

  function pasekNowe() {
    const u = U(), k = PC.widoki.profil.kompletnosc(S().stan().profil || {});
    return (k.ok < k.z ? '<div class="notka"><strong>Profil organizatora nie jest kompletny</strong> (' + k.ok + ' z ' + k.z +
        ' pól obowiązkowych). Asystent zostawi brakujące dane jako [uzupełnij: …]. <a href="#/profil">Uzupełnij profil</a></div>' : '') +
      '<div class="karta pw-pasek"><label class="male pn-wybor">Rodzaj pisma <select id="pn-rodzaj">' +
      (rodzaje || []).map((x) => '<option value="' + x.id + '"' + (x.id === rodzaj ? ' selected' : '') + '>' + u.esc(x.nazwa) + '</option>').join('') + '</select></label>' +
      '<label class="male pn-wybor">Turniej ' + wybierzTurniejHTML() + '</label>' +
      (S().stan().partnerzy.length ? '<label class="male pn-wybor">Do partnera <select id="pn-partner"><option value="">inny adresat</option>' +
        S().stan().partnerzy.filter((p) => p.nazwa).map((p) => '<option value="' + p.id + '"' + (p.id === partnerId ? ' selected' : '') + '>' + u.esc(p.nazwa) + '</option>').join('') + '</select></label>' : '') +
      '<div class="male przygaszone pn-stan"><span id="pw-licznik"></span></div><span class="rozpychacz"></span>' +
      '<button class="btn" id="pw-wszystko"' + (wypelnia ? ' disabled' : '') + '>' + (wypelnia ? 'Model pisze…' : '✦ Napisz puste fragmenty') + '</button>' +
      '<button class="btn" id="pw-ocen">Oceń wniosek</button>' +
      /* pismo wychodzi jako PDF; mail i post wkleja się gdzie indziej, więc tylko one mają kopiowanie */
      (pismo.postac === 'pismo' ? '' : '<button class="btn btn--glowny" id="pn-kopiuj">Kopiuj tekst</button>') +
      (pismo.postac === 'post' ? '' : '<button class="btn' + (pismo.postac === 'pismo' ? ' btn--glowny' : '') + '" id="pw-pdf">Pobierz PDF</button>') +
      '<span id="pw-zlozony">' + zlozonyHTML() + '</span>' + (pismo.id ? '<button class="btn btn--cichy" id="pw-zamknij">Nowe pismo</button>' : '') + '</div>';
  }

  /* ---------- historia złożonych wniosków ---------- */

  const doZlozenia = () => !NOWE || pismo.rodzaj === 'patronat';
  const zlozonyTeraz = () => (pismo.historia || []).find((z) => z.turniejId === turniejId);
  const rozniSie = (z) => pismo.pola.some((p) => !p.prywatny && String(wartosci[p.id] || '').trim() !== String((z.wartosci || {})[p.id] || '').trim());

  /* Obok „Pobierz PDF”: stan wniosku dla wybranego turnieju. */
  function zlozonyHTML() {
    if (!doZlozenia()) return '';
    const z = zlozonyTeraz();
    return z && !rozniSie(z) ? '<span class="hw__stan">✓ Złożony ' + U().esc(z.kiedy) + '</span>' : '<button class="btn" id="pw-zloz">Oznacz jako złożony</button>';
  }

  function historiaHTML() {
    const u = U(), l = doZlozenia() && pismo.historia || [];
    return !l.length ? '' : '<div class="karta hw"><h3>Historia wniosków</h3>' + l.map((z) => '<div class="hw__w"><span class="hw__data">' + u.esc(z.kiedy) + '</span><span class="hw__co"><strong>' + u.esc(z.turniej || z.tytul) + '</strong></span>' +
      (z.pdf ? '<a class="btn btn--maly" href="/api/pismo?zlozony=' + encodeURIComponent(z.id) + '" download>Pobierz PDF</a>' : '') +
      (z.turniejId === turniejId ? '' : '<button class="btn btn--maly btn--glowny" data-szkic="' + u.esc(z.id) + '"' + (wypelnia ? ' disabled' : '') + '>Przygotuj z niego nowy</button>') + '</div>').join('') + '</div>';
  }

  function podepnijHistorie(el) {
    const b = el.querySelector('#pw-zloz');
    if (b) b.onclick = zloz;
    el.querySelectorAll('[data-szkic]').forEach((x) => { x.onclick = () => {
      const z = pismo.historia.find((y) => y.id === x.getAttribute('data-szkic')), znane = pismo.historia.some((y) => !rozniSie(y));
      const nic = NOWE ? !pismo.id : !Object.keys(wartosci).some((k) => String(wartosci[k] || '').trim());
      if (nic || znane) zeSzkicu(z);
      else U().potwierdz('Zastąpić obecną treść?', 'Wniosek powstanie z tego złożonego dla: ' + z.turniej + '. To, co jest w polach teraz, zniknie.', () => zeSzkicu(z), 'Zastąp');
    }; });
  }

  function odswiezZlozony() {
    const el = korzen && korzen.querySelector('#pw-zlozony');
    if (el) { el.innerHTML = zlozonyHTML(); const b = el.querySelector('#pw-zloz'); if (b) b.onclick = zloz; }
  }

  function zloz() {
    const t = S().turniejeChrono().find((x) => x.id === turniejId) || {}, to = pismo;
    clearTimeout(zapisTimer);
    (NOWE ? zapiszNowe() : Promise.resolve()).then(() => post('zloz', { id: to.id, wartosci: jawne(), dopiski: dopiski, odpowiedzi: odpowiedzi, uwagi: uwagi, turniejId: turniejId, partnerId: partnerId,
      logo: NOWE ? (S().stan().profil || {}).logo || '' : '', turniej: { id: t.id, nazwa: t.nazwa ? t.nazwa + ' ' + String(t.dataOd || '').slice(0, 4) : '', dataOd: t.dataOd } })).then((d) => {
      if (to !== pismo) return;
      if (!d.ok) return U().toast(d.blad || 'Nie zapisałem wniosku.', 'blad');
      pismo.historia = d.historia; rysuj(); U().toast('Wniosek jest w historii.');
    }).catch(() => U().toast('Serwer panelu nie odpowiada.', 'blad'));
  }

  /* Złożony wniosek jako szkic: AI zostawia to, co stałe, i podmienia wszystko, co dotyczy edycji. */
  function zeSzkicu(z) {
    const stare = {}, to = pismo;
    pismo.pola.forEach((p) => { if (!p.prywatny) stare[p.id] = NOWE && poczatkowe[p.id] && p.id !== 'adresat' ? poczatkowe[p.id] : (z.wartosci || {})[p.id] || ''; });
    wartosci = Object.assign(stare, prywatne()); dopiski = {}; odpowiedzi = {}; pomoc = {};
    wypelnia = true; blad = ''; rysuj();
    const pola = pismo.pola.filter((p) => !p.prywatny && !(NOWE && poczatkowe[p.id])).map((p) => p.id);
    post('wypelnij', doModelu({ pola: pola, polecenie: 'Obecna treść to wniosek złożony na: ' + z.turniej + '. Zrób z niego wniosek na turniej z DANE. Zachowaj język, układ i to, co stałe. Wszystko, co dotyczyło tamtej edycji (daty, dni tygodnia, godziny, numer edycji, liczby, miejsce, rocznik), zastąp danymi z DANE. Gdy nowej danej nie ma, usuń to zdanie i zapytaj o nią w braki. Pola krótkie oddaj wszystkie.' })).then((d) => {
      wypelnia = false;
      if (to !== pismo) return;
      if (!d.ok) { blad = d.blad || 'Model nie odpowiedział.'; rysuj(); return zmieniono(); }
      Object.keys(d.wartosci || {}).forEach((k) => { if (String(d.wartosci[k]).trim() || (pismo.pola.find((p) => p.id === k) || {}).typ === 'wybor') wartosci[k] = d.wartosci[k]; });
      dopisz(d.braki); rysuj(); zmieniono();
    }).catch((e) => { wypelnia = false; blad = 'Serwer panelu nie odpowiada: ' + e.message; rysuj(); });
  }

  function edytorHTML() {
    const u = U();
    if (!NOWE && !turniejId) turniejId = (S().aktywnyTurniej() || {}).id || '';
    let h = NOWE ? pasekNowe() : '<div class="karta pw-pasek">' +
      '<div><strong>' + u.esc(pismo.tytul || pismo.nazwa) + '</strong><div class="male przygaszone">' + u.esc(pismo.nazwa) +
      ' · <span id="pw-licznik"></span></div></div>' +
      '<span class="rozpychacz"></span>' +
      '<label class="male">Dane z turnieju ' + wybierzTurniejHTML() + '</label>' +
      '<button class="btn" id="pw-wszystko"' + (wypelnia ? ' disabled' : '') + '>' + (wypelnia ? 'Model wypełnia…' : '✦ Wypełnij puste pola z danych') + '</button>' +
      '<button class="btn" id="pw-ocen">Oceń wniosek</button>' +
      (WWW() ? '<a class="btn" href="' + u.esc(pismo.adres) + '" target="_blank" rel="noopener">Otwórz formularz</a><button class="btn btn--glowny" id="pw-kopiuj">Kopiuj wszystko</button>' : '') +
      (pismo.typ === 'docx' ? '<button class="btn" id="pw-docx" title="Ten sam plik, który przysłał urząd, z wpisanymi polami">Pobierz DOCX</button>' : '') +
      (WWW() ? '' : '<button class="btn btn--glowny" id="pw-pdf">Pobierz PDF</button>') + '<span id="pw-zlozony">' + zlozonyHTML() + '</span>' +
      '<button class="btn btn--cichy" id="pw-zamknij">' + (tryb === 'patronat' ? (PC.widoki.asystent.skad() ? 'Wróć do naborów' : 'Wróć do patronatów') : 'Inne pismo') + '</button></div>';
    if (blad) h += '<div class="notka">' + u.znacznik('uwaga', 'czerwony') + ' ' + u.esc(blad) + '</div>';
    if ((dopiski[''] || []).length) h += '<div class="notka pw-dopiski">' + uwagiHTML({ pola: [{ id: '' }] }) + '</div>';

    h += '<div id="wo"></div>' + historiaHTML() + '<div class="pw-uklad' + (WWW() ? ' pw-uklad--jeden' : '') + '"><div class="pw-pola">' +
      (NOWE ? '<div class="pw-pole"><label for="pn-uwagi">Uwagi do całego pisma</label>' +
        '<textarea id="pn-uwagi" rows="2" placeholder="Co musi się znaleźć w tekście, czego unikać">' + u.esc(uwagi) + '</textarea></div>' : '') +
      (!NOWE ? czesciHTML() : bloki().map((b, i) => {
      const p = b.pola[0];
      const v = wartosci[p.id] || '';
      if (p.prywatny) {
        return '<div class="pw-pole" data-okno="' + p.id + '"><label><span class="pw-nr">' + (i + 1) + '</span> ' + u.esc(p.etykieta) + '</label>' +
          '<span class="podpowiedz">' + u.esc(p.opis) + ' <a href="#/profil">Zmień w profilu</a></span></div>';
      }
      const pole = p.opcje && p.opcje.length ? listaHTML(p) : p.typ === 'wybor'
        ? '<label class="pw-wybor"><input type="checkbox" data-wartosc="' + p.id + '"' + (zaznaczone(v) ? ' checked' : '') + '> zaznacz tę odpowiedź</label>'
        : p.wielolinijkowe
        ? '<textarea data-wartosc="' + p.id + '" rows="' + (NOWE ? Math.min(12, Math.max(p.limit ? 4 : 3, Math.ceil(v.length / 62) + v.split('\n').length)) : 5) + '">' + u.esc(v) + '</textarea>'
        : '<input type="text" data-wartosc="' + p.id + '" value="' + u.esc(v) + '">';
      return '<div class="pw-pole" data-okno="' + p.id + '"><label><span class="pw-nr">' + (i + 1) + '</span> ' + u.esc(p.etykieta) +
        (p.limit ? '<span class="pn-limit" data-limit="' + p.id + '"></span>' : '') + '</label>' +
        (p.opis ? '<span class="podpowiedz">' + u.esc(p.opis) + '</span>' : '') + pole + podPolem(b) +
        (p.typ === 'wybor' ? '' : '<div class="pomoc-ai" data-pomoc-pola="' + p.id + '">' + pomocHTML(p.id) + '</div>') + '</div>';
    }).join('')) + '</div>' +
      (WWW() ? '' : '<div class="pw-prawa"><div class="pw-podglad" id="pw-podglad"><p class="opis">Rysuję podgląd…</p></div></div>') + '</div>' + (NOWE ? '<div id="pn-lista"></div>' : '');
    return h;
  }

  function podepnijListe(el) {
    el.querySelectorAll('[data-otworz]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); otworz(a.getAttribute('data-otworz')); window.scrollTo(0, 0); }; });
    el.querySelectorAll('[data-usun]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-usun');
        post('usun', { id: id }).then(() => {
          lista = null;
          if (NOWE && pismo && pismo.id === id) { clearTimeout(zapisTimer); uwagi = ''; zacznij(); } else if (NOWE) wczytajListe(); else rysuj();
        });
      };
    });
  }

  function podepnijPlik(pole, naPlik) {
    const pl = pole.querySelector('input[type=file]');
    const wez = (f) => { if (f && !wgrywa) naPlik(f); };
    pl.onchange = () => wez(pl.files[0]);
    pole.ondragover = (e) => { e.preventDefault(); pole.classList.add('pw-upuszcz--nad'); };
    pole.ondragleave = () => pole.classList.remove('pw-upuszcz--nad');
    pole.ondrop = (e) => { e.preventDefault(); pole.classList.remove('pw-upuszcz--nad'); wez(e.dataTransfer.files[0]); };
  }

  function rysujListe() {
    const el = korzen && korzen.querySelector('#pn-lista');
    if (!el) return;
    el.innerHTML = listaNowychHTML();
    podepnijListe(el);
  }

  function rysuj() {
    if (!korzen) return;
    const kontener = korzen.querySelector('#pw-korzen');
    if (!kontener) return;
    if (tryb === 'wgrane') korzen.classList.toggle('pw-otwarty', !!pismo);     /* otwarty szablon chowa pismo od zera */
    if (NOWE && !pismo) {
      kontener.innerHTML = '<div class="karta">' + (blad ? '<p class="profil__blad">' + U().esc(blad) + '</p>' : '<p class="opis">Układam pismo…</p>') + '</div>';
      return;
    }
    if (!pismo) {
      if (lista === null) { kontener.innerHTML = wgranieHTML(); wczytajListe(); }
      else kontener.innerHTML = wgranieHTML();
      podepnijPlik(kontener.querySelector('#pw-upuszcz'), wgraj);
      kontener.querySelector('#pw-link').onsubmit = (e) => { e.preventDefault(); zAdresu(kontener.querySelector('#pw-adres').value); };
      podepnijListe(kontener);
      return;
    }
    const stary = kontener.querySelector('#pw-podglad');
    const staryHTML = stary ? stary.innerHTML : '';
    kontener.innerHTML = edytorHTML();
    if (staryHTML && !WWW()) kontener.querySelector('#pw-podglad').innerHTML = staryHTML;
    licznik();
    kontener.querySelectorAll('[data-lista-grupy]').forEach((el) => { el.onchange = () => {
      const g = el.getAttribute('data-lista-grupy');
      pismo.pola.forEach((p) => { if (p.grupa === g) wartosci[p.id] = p.id === el.value ? 'X' : ''; });
      el.classList.toggle('is-puste', !el.value); zmieniono(el.value || g);
      if (pismo.pola.some((p) => p.warunek && pismo.pola.find((q) => q.id === p.warunek).grupa === g)) { rysuj(); korzen.querySelector('[data-lista-grupy="' + g + '"]').focus({ preventScroll: true }); }
    }; });
    kontener.querySelectorAll('[data-wartosc]').forEach((el) => {
      const id = el.getAttribute('data-wartosc');
      el.oninput = () => { wartosci[id] = el.type === 'checkbox' ? (el.checked ? 'X' : '') : el.value; if (el.tagName === 'SELECT') el.classList.toggle('is-puste', !el.value); zmieniono(id); };
      el.onfocus = () => { aktywne = id; podswietl(); };
      if (el.type === 'radio') {          /* ponowne kliknięcie cofa wybór */
        el.oninput = null;
        el.onclick = () => {
          const byla = zaznaczone(wartosci[id]);
          pismo.pola.forEach((p) => { if (p.grupa === el.getAttribute('data-grupa')) wartosci[p.id] = ''; });
          el.checked = !byla; wartosci[id] = byla ? '' : 'X'; zmieniono(id);
          if (pismo.pola.some((p) => p.warunek && pismo.pola.find((q) => q.id === p.warunek).grupa === el.getAttribute('data-grupa'))) { rysuj(); korzen.querySelector('[data-wartosc="' + id + '"]').focus({ preventScroll: true }); }
        };
      }
    });
    podepnijTabele(kontener);
    podepnijUwagi(kontener);
    podepnijHistorie(kontener);
    rysujOcene();
    kontener.querySelector('#pw-ocen').onclick = ocen;
    kontener.querySelectorAll('[data-kopiuj]').forEach((b) => { b.onclick = () => {
      const v = String(wartosci[b.getAttribute('data-kopiuj')] || '').trim();
      if (!v) return U().toast('To pole jest puste.');
      U().kopiuj(v); b.classList.add('pw-kopiuj--byl');
    }; });
    const wszystkoWWW = kontener.querySelector('#pw-kopiuj');
    if (wszystkoWWW) wszystkoWWW.onclick = () => { const t = calyFormularz(); if (t) U().kopiuj(t); else U().toast('Formularz jest pusty.'); };
    kontener.querySelectorAll('[data-ai]').forEach((b) => { b.onclick = () => {
      const p = kontener.querySelector('[data-pomoc-pola="' + b.getAttribute('data-ai') + '"]');
      p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden);
      if (!p.hidden) p.querySelector('input').focus();
    }; });
    kontener.querySelectorAll('[data-pomoc-pola]').forEach(podepnijPomoc);
    kontener.querySelector('#pw-turniej').onchange = (e) => zmienTurniej(e.target.value);
    kontener.querySelector('#pw-wszystko').onclick = wypelnijWszystko;
    const zamknij = kontener.querySelector('#pw-zamknij');
    if (zamknij) zamknij.onclick = () => {
      if (tryb === 'patronat') { clearTimeout(zapisTimer); post('wartosci', { id: pismo.id, wartosci: wartosci, dopiski: dopiski, odpowiedzi: odpowiedzi }).then(PC.widoki.asystent.patronaty, PC.widoki.asystent.patronaty); return; }
      lista = null; blad = ''; dopiski = {}; odpowiedzi = {};
      if (NOWE) { uwagi = ''; zacznij(); } else { pismo = null; rysuj(); }
    };
    const doPdf = kontener.querySelector('#pw-pdf');
    if (doPdf) doPdf.onclick = () => pobierz(false);
    const doDocx = kontener.querySelector('#pw-docx');
    if (doDocx) doDocx.onclick = () => pobierz(true);
    if (NOWE) {
      kontener.querySelector('#pn-rodzaj').onchange = (e) => { uwagi = ''; lista = null; zacznij(e.target.value); };
      const pa = kontener.querySelector('#pn-partner');
      if (pa) pa.onchange = () => { partnerId = pa.value; zDanych(); };
      const uw = kontener.querySelector('#pn-uwagi');
      uw.oninput = () => { uwagi = uw.value; clearTimeout(zapisTimer); zapisTimer = setTimeout(zapiszNowe, 600); };
      const kop = kontener.querySelector('#pn-kopiuj');
      if (kop) kop.onclick = () => U().kopiuj(doSkopiowania());
      podgladNowe();
      if (lista === null) wczytajListe(); else rysujListe();
    }
    kontener.querySelectorAll('#pw-podglad [data-pole]').forEach((x) => { x.onclick = () => skupPole(numerPola(x)); });
  }

  function pobierz(docx) {
    let co = { id: pismo.id, wartosci: wartosci, docx: docx };
    if (NOWE) {
      /* logo i dane do wpłaty idą tylko do serwera na tym komputerze, na czas składania PDF */
      co = { rodzaj: pismo.rodzaj, wartosci: wartosci, logo: (S().stan().profil || {}).logo || '' };
      const luki = (calosc(true).match(/\[uzupełnij[^\]]*\]/g) || []).length;
      if (luki) U().toast('W piśmie zostały miejsca do uzupełnienia: ' + luki + '. Są zaznaczone w podglądzie.');
    } else post('wartosci', co);
    fetch('/api/pismo/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(co) })
      .then((r) => {
        if (!r.ok || (r.headers.get('Content-Type') || '').indexOf('json') !== -1) return r.json().then((d) => { throw new Error(d.blad || 'Plik nie powstał'); });
        return r.blob();
      })
      .then((b) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = NOWE ? (wartosci.temat || pismo.nazwa).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 90) + '.pdf' : (pismo.nazwa || 'pismo').replace(/\.[^.]+$/, '') + '-wypelnione.' + (docx ? 'docx' : 'pdf');
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      })
      .catch((e) => U().toast(e.message, 'blad'));
  }

  function render(root) {
    korzen = root;
    root.innerHTML = '<div id="pw-korzen"></div>';
    if (NOWE && !pismo) {
      if (!turniejId) turniejId = (S().aktywnyTurniej() || {}).id || '';
      rysuj();
      return fetch('/api/asystent', { cache: 'no-store' }).then((r) => r.json())
        .then((d) => { rodzaje = d.rodzaje || []; return zacznij(); })
        .catch(() => { blad = 'Serwer panelu nie odpowiada. Uruchom panel przez start.command.'; rysuj(); });
    }
    if (NOWE) Object.assign(wartosci, prywatne());     /* numer konta mógł się zmienić w profilu */
    rysuj();
    if (pismo) odswiezPodglad(true);
  }

  return { render: render, zPliku: zPliku, zSerwera: zSerwera, zamknij: zamknij, dla: dla };
};

PC.pismoNowe = PC.pismoEdytor('nowe');
PC.pismoWgrane = PC.pismoEdytor('wgrane');
PC.pismoPatronat = PC.pismoEdytor('patronat');

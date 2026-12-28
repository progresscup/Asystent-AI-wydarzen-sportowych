/* Widok: Profil organizatora.

   Organizator turnieju wypełnia tu dane o sobie raz, a panel bierze je wszędzie tam, gdzie
   dotąd stały dane jednego organizatora wpisane w kod: dane do wpłaty i podpis w mailach,
   zleceniodawca w umowach, kontekst dla asystenta pism.

   Zapis po wyjściu z pola, po cichu, tak jak w reszcie panelu. Nazwa, osoba, e-mail i telefon
   przepisują się też do ustawień, z których korzystają starsze widoki. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.profil = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const FORMY = ['', 'Fundacja', 'Stowarzyszenie', 'Klub sportowy (KS, UKS, LKS)', 'Akademia piłkarska (spółka)',
    'Jednoosobowa działalność', 'Spółka', 'Samorząd albo jego jednostka', 'Szkoła', 'Inna'];

  /* Pola w sekcjach. Bez opisów na ekranie: etykieta ma wystarczyć. */
  const SEKCJE = [
    {
      tytul: 'Podmiot',
      pola: [
        { k: 'nazwa', e: 'Pełna nazwa podmiotu', wym: true },
        { k: 'skrot', e: 'Nazwa turnieju albo marka' },
        { k: 'forma', e: 'Forma prawna', typ: 'select', opcje: FORMY, wym: true },
        { k: 'nip', e: 'NIP', wym: true },
        { k: 'regon', e: 'REGON' },
        { k: 'krs', e: 'KRS' },
        { k: 'ulica', e: 'Ulica i numer', wym: true },
        { k: 'kod', e: 'Kod pocztowy', wym: true },
        { k: 'miejscowosc', e: 'Miejscowość', wym: true },
        { k: 'wojewodztwo', e: 'Województwo', typ: 'select', opcje: ['', 'dolnośląskie', 'kujawsko-pomorskie', 'lubelskie',
          'lubuskie', 'łódzkie', 'małopolskie', 'mazowieckie', 'opolskie', 'podkarpackie', 'podlaskie', 'pomorskie',
          'śląskie', 'świętokrzyskie', 'warmińsko-mazurskie', 'wielkopolskie', 'zachodniopomorskie'] },
        { k: 'powiat', e: 'Powiat', typ: 'select', opcje: [''], obszar: 'powiaty' },
        { k: 'gmina', e: 'Gmina', typ: 'select', opcje: [''], obszar: 'gminy' }
      ]
    },
    {
      tytul: 'Osoba kontaktowa',
      pola: [
        { k: 'osoba', e: 'Imię i nazwisko', wym: true },
        { k: 'email', e: 'E-mail', typ: 'email', wym: true },
        { k: 'telefon', e: 'Telefon', wym: true },
        { k: 'strona', e: 'Strona internetowa', placeholder: 'https://' }
      ]
    },
    {
      tytul: 'Media społecznościowe',
      pola: [
        { k: 'facebook', e: 'Facebook', placeholder: 'https://facebook.com/...' },
        { k: 'instagram', e: 'Instagram', placeholder: '@' },
        { k: 'tiktok', e: 'TikTok', placeholder: '@' },
        { k: 'linkedin', e: 'LinkedIn', placeholder: 'https://linkedin.com/...' },
        { k: 'youtube', e: 'YouTube', placeholder: 'https://youtube.com/@...' }
      ]
    },
    {
      tytul: 'Numer konta bankowego',
      pola: [
        { k: 'konto', e: 'Numer konta' },
        { k: 'bank', e: 'Nazwa banku' }
      ]
    },
    {
      tytul: 'O nas',
      pola: [
        { k: 'opis', e: 'Kim jesteście i co robicie', typ: 'textarea', pelna: true, wym: true }
      ]
    },
    {
      tytul: 'Dotychczasowi partnerzy i sponsorzy',
      pola: [
        { k: 'partnerzy', e: 'Dotychczasowi partnerzy i sponsorzy', typ: 'lista', pelna: true, placeholder: 'Nazwa partnera albo sponsora', dodaj: 'Dodaj partnera', ranga: 'Ranga, np. sponsor główny' }
      ]
    },
    {
      tytul: 'Dotychczasowe patronaty',
      pola: [
        { k: 'patronaty', e: 'Dotychczasowe patronaty', typ: 'lista', pelna: true, placeholder: 'Instytucja', dodaj: 'Dodaj patronat', ranga: 'Lata, np. 2024, 2025' }
      ]
    },
    {
      tytul: 'Historia działań',
      pola: [{ k: 'doswiadczenie', e: 'Historia działań', typ: 'textarea', wierszy: 9, pelna: true, wym: true }]
    }
  ];

  const WSZYSTKIE = SEKCJE.reduce((a, s) => a.concat(s.pola), []);
  const LIMIT_LOGO = 400 * 1024;

  function profil() { return S().stan().profil || {}; }

  function kompletnosc(p) {
    const wym = WSZYSTKIE.filter((f) => f.wym);
    const ok = wym.filter((f) => String(p[f.k] || '').trim());
    return { ok: ok.length, z: wym.length, brak: wym.filter((f) => !String(p[f.k] || '').trim()).map((f) => f.e) };
  }

  /* ---------- dorobek, który rośnie sam ----------
     Organizator wpisuje raz stan wyjściowy (edycje, zespoły, zawodnicy) z datą „na dzień”.
     Każdy turniej z panelu rozegrany po tej dacie dolicza się sam: edycja, zespoły bez
     rezygnacji, suma zawodników z kartoteki i obiekt, na którym grał. Asystent pism bierze
     liczby stąd, więc wniosek o patronat zawsze ma aktualny dorobek. */
  const LICZBY = ['dzialaOd', 'podopieczni', 'odRoku', 'edycje', 'zespolyLacznie', 'zawodnicyLacznie'];

  function turniejeDoliczone(p) {
    const dzis = U().iso(U().dzis());
    const od = p.stanNa || '';
    return S().stan().turnieje.filter((t) => {
      const koniec = t.dataDo || t.dataOd;
      if (!koniec || koniec >= dzis) return false;
      if (od && koniec <= od) return false;
      return t.statusZapisow !== 'Odwołany' && t.status !== 'Odwołany';
    });
  }

  function dorobek(pp) {
    const p = pp || profil();
    const lista = turniejeDoliczone(p);
    let zespoly = 0, zawodnicy = 0;
    lista.forEach((t) => {
      const z = S().zespolyTurnieju(t.id).filter((x) => x.status !== 'Rezygnacja');
      zespoly += z.length;
      zawodnicy += z.reduce((a, x) => a + Number(x.liczbaZawodnikow || 0), 0);
    });
    const obiekty = String(p.obiektySportowe || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const k = (x) => U().klucz(x);
    const nowe = [];
    lista.forEach((t) => {
      const m = String(t.miejsce || '').trim();
      if (!m) return;
      const km = k(m);
      if (obiekty.concat(nowe).some((o) => k(o).indexOf(km) !== -1 || km.indexOf(k(o)) !== -1)) return;
      nowe.push(m);
    });
    const lata = lista.map((t) => +String(t.dataOd || t.dataDo).slice(0, 4)).filter(Boolean);
    /* bez liczb łącznych dorobek składa się z wierszy historii */
    /* szkółka czy obóz to działalność, a nie rozegrany turniej, więc nie wchodzą do liczby edycji */
    const h = (p.historia || []).filter((x) => /turniej|puchar|\bcup\b|\blig[ai]|memoriał|edycj|mistrzostw|zawody/i.test(x.nazwa || '')), suma = (k) => h.reduce((a, x) => a + (Number(String(x[k] || '').replace(/\s/g, '')) || 0), 0);
    const odRoku = [Number(p.odRoku) || 0].concat(lata, h.map((x) => Number(x.rok) || 0)).filter(Boolean);
    return {
      turnieje: lista.length,
      edycje: (Number(p.edycje) || h.length) + lista.length,
      zespolyLacznie: (Number(p.zespolyLacznie) || suma('zespoly')) + zespoly,
      zawodnicyLacznie: (Number(p.zawodnicyLacznie) || suma('zawodnicy')) + zawodnicy,
      odRoku: odRoku.length ? Math.min.apply(null, odRoku) : '',
      obiektySportowe: obiekty.concat(nowe).join('\n'),
      noweObiekty: nowe
    };
  }

  /* ---------- historia działań ----------
     Wiersze wpisane dawniej ręcznie leżą w profil.historia. Turnieje rozegrane w panelu dochodzą same, bez wpisywania.
     Całość idzie do pism i pomocy AI jako doświadczenie wnioskodawcy. */
  function zPanelu() {
    const dzis = U().iso(U().dzis());
    return S().stan().turnieje.filter((t) => { const k = t.dataDo || t.dataOd; return k && k < dzis && t.statusZapisow !== 'Odwołany' && t.status !== 'Odwołany'; })
      .map((t) => {
        const z = S().zespolyTurnieju(t.id).filter((x) => x.status !== 'Rezygnacja');
        return { id: t.id, data: t.dataOd, rok: String(t.dataOd || t.dataDo).slice(0, 4), nazwa: t.nazwa, miejsce: t.miejsce || '',
          zespoly: z.length || '', zawodnicy: z.reduce((a, x) => a + Number(x.liczbaZawodnikow || 0), 0) || '' };
      }).sort((a, b) => a.data < b.data ? 1 : -1);
  }

  /* Do modelu: od najnowszych, wpisane i z panelu razem. */
  function historia(p) {
    return zPanelu().map((x) => { const w = Object.assign({}, x); delete w.id; delete w.data; return w; })
      .concat((p || profil()).historia || []).sort((a, b) => Number(b.rok || 0) - Number(a.rok || 0));
  }

  /* ---------- podpowiedzi przy opisach ----------
     Lista pod „Kim jesteście” i pod „Historią działań” mówi, czego w tekście jeszcze nie ma: JEV sprawdza wymagania pola po każdej
     zmianie, a „Sprawdź opis” oddaje pytania do konkretnych fragmentów i odczytuje z tekstu lata, liczby i obiekty dla pism. */
  let podpowiedzi = {};
  const sprawdzone = {}, PUSTE = { stan: '', dopisz: [], blad: '' };

  /* pytania, na które odpowiada już reszta profilu, nie wracają jako podpowiedzi */
  function wiadomo(p, k, pytanie) {
    /* oba opisy idą do zakładek razem, więc historia nie pyta o to, co stoi już w „Kim jesteście” */
    if (k === 'doswiadczenie') {
      const o = PC.ocenaProfilu.pole('opis').ocena, i = (podpowiedzi.opis || []).indexOf(pytanie);
      if (i !== -1 && String(p.opis || '').trim() && o && !o.puste && o.wyniki[i] && o.wyniki[i].jest) return true;
    }
    const d = dorobek(p), skala = p.podopieczni || d.zespolyLacznie || d.zawodnicyLacznie;
    const jest = { 'kim jesteście': p.nazwa && p.forma, 'od którego roku': p.dzialaOd || d.odRoku, 'ile osób': skala, 'w jakim wieku': p.kategorie, 'dla kogo': p.kategorie, 'w jakiej miejscowości': p.miejscowosc,
      'w jakich miejscowościach': d.obiektySportowe, 'kto was wspiera': p.partnerzy || p.patronaty, 'jakie wydarzenia': d.edycje };
    return Object.keys(jest).some((k) => pytanie.toLowerCase().indexOf(k) === 0 && String(jest[k] || '').trim());
  }
  /* Baza o organizacji dla konkursów, pism, sponsorów, maili i strony: oba opisy i to, co z nich odczytane. */
  function oNas() {
    const p = profil(), d = dorobek(p), w = {};
    ['nazwa', 'forma', 'miejscowosc', 'dyscyplina', 'kategorie', 'opis', 'doswiadczenie', 'dzialaOd', 'podopieczni', 'partnerzy', 'patronaty'].forEach((k) => { if (p[k]) w[k] = p[k]; });
    ['odRoku', 'edycje', 'zespolyLacznie', 'zawodnicyLacznie', 'obiektySportowe'].forEach((k) => { if (d[k]) w[k] = d[k]; });
    return w;
  }

  const znane = (p, k, i) => !!(podpowiedzi[k] || [])[i] && wiadomo(p, k, podpowiedzi[k][i]);

  /* ---------- pojedyncze pytania ----------
     Każde pytanie ma swoje pole. Odpowiedź od razu dopisuje się na końcu opisu, więc nie przepada, a potem model
     wplata ją we właściwe miejsce. Odpowiedziane i pominięte pytania nie wracają. */
  const NARAZ = 4;
  const szkice = {}, wPracy = {}, naniesione = {}, rozwiniete = {};
  const klucz = (k, t) => k + '|' + t;
  const zamkniete = () => S().stan().ustawienia.zamknietePytania || [];
  const zamknij = (k, pytania, otworz) => cichoZmien((db) => {
    const x = pytania.map((t) => klucz(k, t)), l = (db.ustawienia.zamknietePytania || []).filter((y) => x.indexOf(y) === -1);
    db.ustawienia.zamknietePytania = otworz ? l : l.concat(x);
  });

  function stanOpisu(p, k) {
    const j = PC.ocenaProfilu.pole(k), tekst = String(p[k] || '').trim(), z = zamkniete();
    const wyniki = tekst && j.ocena && !j.ocena.puste ? j.ocena.wyniki : [];
    const l = (podpowiedzi[k] || []).map((t, i) => ({ t: t, ok: !!(wyniki[i] && wyniki[i].jest) })).filter((x) => x.ok || !wiadomo(p, k, x.t));
    const pyt = (sprawdzone[k] || PUSTE).dopisz.concat(l.filter((x) => !x.ok).map((x) => ({ fragment: '', pytanie: x.t }))).filter((x) => z.indexOf(klucz(k, x.pytanie)) === -1);
    return { j: j, tekst: tekst, wyniki: wyniki, l: l, pyt: pyt };
  }

  function opisHTML(p, k) {
    const u = U(), spr = sprawdzone[k] || PUSTE, x = stanOpisu(p, k), n = naniesione[k], w = wPracy[k];
    if (!x.l.length && !x.tekst) return '<div class="opis-ocena" data-opis="' + k + '" hidden></div>';
    let h = '<div class="opis-ocena" data-opis="' + k + '"><div class="opis-ocena__gora"><strong>' + (x.pyt.length ? 'Co warto dopisać' : x.wyniki.length && x.l.every((y) => y.ok) ? 'Opis jest szczegółowy' : zamkniete().some((y) => y.indexOf(k + '|') === 0) ? 'Wszystkie pytania za Tobą' : 'Co warto dopisać') + '</strong>' +
      (x.pyt.length ? '<span>' + x.pyt.length + '</span>' : '') +
      (x.tekst ? '<button type="button" class="btn btn--maly" data-opis-sprawdz="' + k + '"' + (spr.stan === 'czyta' || w ? ' disabled' : '') + '>' + (spr.stan === 'czyta' ? 'Czytam…' : 'Sprawdź opis') + '</button>' : '') + '</div>';
    if (spr.blad) h += '<p class="profil__blad">' + u.esc(spr.blad) + '</p>';
    if (w) h += '<p class="opis-ocena__stan">Nanoszę na opis…</p>';
    else if (n) h += '<div class="opis-ocena__stan"><p>' + u.esc(n.zmiana || 'W odpowiedzi nie było nic do dopisania.') + '</p>' + (n.zmiana ? '<button type="button" class="btn btn--maly" data-opis-cofnij="' + k + '">Cofnij</button>' : '') + '</div>';
    h += x.pyt.slice(0, rozwiniete[k] ? x.pyt.length : NARAZ).map((y) => '<div class="opis-pyt" data-opis-pyt="' + u.esc(y.pytanie) + '" data-fragment="' + u.esc(y.fragment) + '">' +
      '<label>' + (y.fragment ? '<em>„' + u.esc(y.fragment) + '”</em>' : '') + '<span>' + u.esc(y.pytanie) + '</span>' +
      '<textarea rows="1" placeholder="Twoja odpowiedź">' + u.esc(szkice[klucz(k, y.pytanie)] || '') + '</textarea></label>' +
      '<div class="opis-pyt__przyciski"><button type="button" class="btn btn--maly btn--glowny" data-opis-zapisz>Zapisz</button><button type="button" class="btn btn--maly btn--cichy" data-opis-pomin>Pomiń</button></div></div>').join('');
    if (x.pyt.length > NARAZ && !rozwiniete[k]) h += '<button type="button" class="btn btn--maly" data-opis-reszta="' + k + '">Pozostałe pytania (' + (x.pyt.length - NARAZ) + ')</button>';
    return h + '</div>';
  }

  /* blok przerysowuje się także w trakcie pisania odpowiedzi, więc kursor wraca tam, gdzie był */
  function odswiezOpis() {
    const a = document.activeElement, w = a && a.closest && a.closest('[data-opis-pyt]'), gdzie = w && a.tagName === 'TEXTAREA' &&
      { k: w.closest('[data-opis]').getAttribute('data-opis'), t: w.getAttribute('data-opis-pyt'), od: a.selectionStart, do: a.selectionEnd };
    document.querySelectorAll('[data-opis]').forEach((el) => { el.outerHTML = opisHTML(profil(), el.getAttribute('data-opis')); });
    podepnijOpis();
    if (!gdzie) return;
    const n = [...document.querySelectorAll('[data-opis="' + gdzie.k + '"] [data-opis-pyt]')].find((x) => x.getAttribute('data-opis-pyt') === gdzie.t);
    if (n) { const pole = n.querySelector('textarea'); pole.focus({ preventScroll: true }); pole.setSelectionRange(gdzie.od, gdzie.do); }
  }

  const zlozony = (baza, l) => [baza].concat(l.map((x) => x.odpowiedz)).filter(Boolean).join('\n');
  function wpiszOpis(k, tekst) {
    const pole = document.querySelector('#pr-' + k);
    if (pole) pole.value = tekst;
    zapiszPole(k, tekst);
  }

  function odpowiedz(k, x) {
    const pole = document.querySelector('#pr-' + k);
    if (pole) zapiszPole(k, pole.value);
    const baza = String(profil()[k] || '').trim(), w = wPracy[k];
    delete szkice[klucz(k, x.pytanie)];
    zamknij(k, [x.pytanie]);
    if (w && baza === zlozony(w.baza, w.kolejka)) w.kolejka.push(x);
    else wPracy[k] = { baza: baza, kolejka: [x], byl: baza, zadane: [] };
    naniesione[k] = null;
    wpiszOpis(k, zlozony(baza, [x]));
    odswiezOpis();
    if (!w) nanies(k);
  }

  function nanies(k) {
    const w = wPracy[k], porcja = w.kolejka.slice();
    const koniec = (tekst, zmiana, dane) => {
      if (wPracy[k] !== w) return nanies(k);                       /* opis zmienił się ręcznie i doszły nowe odpowiedzi */
      const pole = document.querySelector('#pr-' + k), teraz = String((pole ? pole.value : profil()[k]) || '').trim();
      if (teraz !== zlozony(w.baza, w.kolejka)) { delete wPracy[k]; odswiezOpis(); return; }   /* piszesz w opisie: odpowiedź została na końcu */
      w.kolejka = w.kolejka.slice(porcja.length); w.baza = tekst; w.zadane = w.zadane.concat(porcja);
      w.zmiana = [w.zmiana, zmiana].filter(Boolean).join(' ');
      if (dane) wpiszDane(dane);
      const nowy = zlozony(w.baza, w.kolejka), dalej = w.kolejka.length;
      if (!dalej) { delete wPracy[k]; naniesione[k] = { zmiana: w.zmiana, przed: w.byl, po: nowy, pytania: w.zadane.map((x) => x.pytanie) }; }
      wpiszOpis(k, nowy);
      odswiezOpis();
      if (dalej) nanies(k);
    };
    fetch('/api/historia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tekst: w.baza, odpowiedzi: porcja }) })
      .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad); return d; })
      .then((d) => koniec(d.tekst, d.zmiana, d.dane), () => koniec(zlozony(w.baza, porcja), porcja.map((x) => x.odpowiedz).join(' ')));
  }

  function cofnijOpis(k) {
    const n = naniesione[k], pole = document.querySelector('#pr-' + k);
    if (String((pole ? pole.value : profil()[k]) || '').trim() !== n.po) return U().toast('Opis zmienił się po dopisaniu, popraw go ręcznie.');
    naniesione[k] = null;
    zamknij(k, n.pytania, true);
    wpiszOpis(k, n.przed);
    odswiezOpis();
  }

  function podepnijOpis() {
    document.querySelectorAll('[data-opis-sprawdz]').forEach((b) => { b.onclick = () => sprawdzOpis(b.getAttribute('data-opis-sprawdz')); });
    document.querySelectorAll('[data-opis-cofnij]').forEach((b) => { b.onclick = () => cofnijOpis(b.getAttribute('data-opis-cofnij')); });
    document.querySelectorAll('[data-opis-reszta]').forEach((b) => { b.onclick = () => { rozwiniete[b.getAttribute('data-opis-reszta')] = true; odswiezOpis(); }; });
    document.querySelectorAll('[data-opis-pyt]').forEach((w) => {
      const k = w.closest('[data-opis]').getAttribute('data-opis'), t = w.getAttribute('data-opis-pyt'), pole = w.querySelector('textarea');
      const rosnij = () => { pole.style.height = 'auto'; pole.style.height = pole.scrollHeight + 2 + 'px'; w.classList.toggle('opis-pyt--pisze', !!pole.value.trim()); };
      const zapisz = () => { const v = pole.value.trim(); if (v) odpowiedz(k, { pytanie: t, fragment: w.getAttribute('data-fragment'), odpowiedz: v }); else pole.focus(); };
      pole.oninput = () => { szkice[klucz(k, t)] = pole.value; rosnij(); };
      pole.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const i = [...w.parentNode.querySelectorAll('[data-opis-pyt]')].indexOf(w); zapisz();
        const n = document.querySelectorAll('[data-opis="' + k + '"] [data-opis-pyt] textarea')[i]; if (n) n.focus({ preventScroll: true }); } };
      w.querySelector('[data-opis-zapisz]').onclick = zapisz;
      w.querySelector('[data-opis-pomin]').onclick = () => { delete szkice[klucz(k, t)]; zamknij(k, [t]); odswiezOpis(); };
      rosnij();
    });
  }

  /* liczb nie wpisuje się osobno, więc obowiązuje ta z opisu; roczniki i obiekty tylko uzupełniają puste */
  function wpiszDane(dane) {
    Object.keys(dane).forEach((x) => {
      const stara = String(profil()[x] || '').trim();
      if (stara === dane[x] || (stara && LICZBY.indexOf(x) === -1)) return;
      if (stara && ['edycje', 'zespolyLacznie', 'zawodnicyLacznie'].indexOf(x) !== -1) zapiszPole('stanNa', U().iso(U().dzis()));
      zapiszPole(x, dane[x]);
    });
  }

  function sprawdzOpis(k) {
    const tekst = String(profil()[k] || '').trim();
    naniesione[k] = null;
    sprawdzone[k] = { stan: 'czyta', dopisz: [], blad: '' };
    odswiezOpis();
    fetch('/api/historia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tekst: tekst, pomin: zamkniete().filter((x) => x.indexOf(k + '|') === 0).map((x) => x.slice(k.length + 1)).slice(-20).concat(podpowiedzi[k] || []) }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Model nie odpowiedział.');
        sprawdzone[k] = { stan: '', dopisz: d.dopisz, blad: '' };
        wpiszDane(d.dane);
        odswiezOpis();
      })
      .catch((e) => { sprawdzone[k] = { stan: '', dopisz: [], blad: e.message }; odswiezOpis(); });
  }

  /* ---------- pomoc AI przy polu ----------
     Pod polem polecenie dla modelu; puste znaczy: napisz z danych panelu. Model pisze z profilu, dorobku i turniejów
     z panelu; propozycja czeka na „Zastosuj”, a JEV od razu pokazuje, czy spełnia wymagania pola. */
  let polaAI = null;            // lista pól z serwera: [{id, nazwa, wymagania}]
  const propozycje = {};         // klucz pola -> {stan, tekst, braki, uwaga, jev, wymagania, blad}

  function wczytajPolaAI() {
    if (polaAI) return Promise.resolve(polaAI);
    return fetch('/api/pola', { cache: 'no-store' }).then((r) => r.json())
      .then((d) => { polaAI = (d.pola || []).map((x) => x.id); podpowiedzi = {}; (d.pola || []).forEach((x) => { podpowiedzi[x.id] = x.podpowiedzi || []; }); return polaAI; })
      .catch(() => { polaAI = []; return polaAI; });
  }

  function turniejeDoModelu() {
    return S().turniejeChrono().map((t) => {
      const z = S().zespolyTurnieju(t.id).filter((x) => x.status !== 'Rezygnacja');
      return { nazwa: t.nazwa, dataOd: t.dataOd, dataDo: t.dataDo, miejsce: t.miejsce, rocznik: t.rocznik,
        kategoria: t.kategoria, zespoly: z.length || '', zawodnicy: z.reduce((a, x) => a + Number(x.liczbaZawodnikow || 0), 0) || '' };
    });
  }

  /* To, co model wie o organizatorze: bez logo, numeru konta i danych osób z KRS. */
  function doModelu() {
    const p = Object.assign({}, profil());
    delete p.logo; delete p.misja; delete p.konto; delete p.bank; delete p.krsPodpis;
    p.historia = historia(p);
    return { profil: p, dorobek: dorobek(p), turnieje: turniejeDoModelu() };
  }

  function pomocHTML(k) {
    const u = U();
    const w = propozycje[k] || {};
    let h = '<div class="pomoc-ai" data-pomoc="' + k + '">' +
      '<div class="pomoc-ai__wiersz"><span class="pomoc-ai__znak">✦ Pomoc AI</span>' +
      '<input type="text" class="pomoc-ai__polecenie" placeholder="Napisz, co zmienić" value="' + u.esc(w.polecenie || '') + '">' +
      '<button class="btn btn--maly btn--glowny" data-ai-wyslij="' + k + '"' + (w.stan === 'pisze' ? ' disabled' : '') + '>' +
      (w.stan === 'pisze' ? 'Piszę…' : 'Wyślij') + '</button></div>';
    if (w.blad) h += '<p class="profil__blad">' + u.esc(w.blad) + '</p>';
    if (w.stan === 'gotowe') {
      h += '<div class="pomoc-ai__wynik"><div class="pomoc-ai__tekst">' + u.esc(w.tekst).replace(/\n/g, '<br>') + '</div>' +
        (w.uwaga ? '<p class="male przygaszone">' + u.esc(w.uwaga) + '</p>' : '') +
        (w.braki && w.braki.length ? '<p class="male">Do uzupełnienia: ' + u.esc(w.braki.join(', ')) + '</p>' : '') +
        u.jevHTML(w) +
        '<div class="pomoc-ai__przyciski"><button class="btn btn--maly btn--glowny" data-ai-zastosuj="' + k + '">Zastosuj</button>' +
        '<button class="btn btn--maly" data-ai-odrzuc="' + k + '">Odrzuć</button></div></div>';
    }
    return h + '</div>';
  }

  function odswiezPomoc(k) {
    const el = document.querySelector('[data-pomoc="' + k + '"]');
    if (el) { el.outerHTML = pomocHTML(k); podepnijPomoc(document.querySelector('[data-pomoc="' + k + '"]')); }
  }

  function wyslijAI(k, polecenie) {
    const pole = document.querySelector('#pr-' + k);
    if (pole) zapiszPole(k, pole.value);
    propozycje[k] = { stan: 'pisze', polecenie: polecenie };
    odswiezPomoc(k);
    fetch('/api/pola', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ pole: k, polecenie: polecenie, obecna: pole ? pole.value : '' }, doModelu())) })
      .then((r) => r.json())
      .then((d) => {
        propozycje[k] = d.ok ? Object.assign({ stan: 'gotowe', polecenie: polecenie }, d) : { blad: d.blad || 'Model nie odpowiedział.', polecenie: polecenie };
        odswiezPomoc(k);
      })
      .catch(() => { propozycje[k] = { blad: 'Serwer panelu nie odpowiada.', polecenie: polecenie }; odswiezPomoc(k); });
  }

  function podepnijPomoc(el) {
    if (!el) return;
    const k = el.getAttribute('data-pomoc');
    const pol = el.querySelector('.pomoc-ai__polecenie');
    const wyslij = () => wyslijAI(k, pol.value.trim());
    el.querySelector('[data-ai-wyslij]').onclick = wyslij;
    pol.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); wyslij(); } };
    const zast = el.querySelector('[data-ai-zastosuj]');
    if (zast) zast.onclick = () => {
      const pole = document.querySelector('#pr-' + k);
      if (pole) pole.value = propozycje[k].tekst;
      zapiszPole(k, propozycje[k].tekst);
      delete propozycje[k];
      odswiezPomoc(k);
      U().toast('Treść wpisana do pola.');
    };
    const odrz = el.querySelector('[data-ai-odrzuc]');
    if (odrz) odrz.onclick = () => { delete propozycje[k]; odswiezPomoc(k); };
  }

  /* ---------- kto podpisuje: z KRS, nie z ręcznie wpisanego pola ----------
     Serwer czyta publiczny odpis KRS (krs.py) i dopasowuje osobę kontaktową do składu organu.
     Wynik trzymamy w profilu jako krsPodpis, żeby szablony maili miały stanowisko bez czekania. */
  let krsProba = '', krsCzytam = '';

  function odczytajKRS(odswiez) {
    const p = profil();
    const nr = String(p.krs || '').replace(/\D/g, '');
    const klucz = nr + '|' + (p.osoba || '');
    if (!nr) { if (p.krsPodpis) S().zmien((db) => { delete db.profil.krsPodpis; }); return; }
    if (!odswiez && p.krsPodpis && p.krsPodpis.klucz === klucz && (p.krsPodpis.ok ? p.krsPodpis.adres : p.krsPodpis.nieznany || krsProba === klucz)) return;
    if (krsCzytam === klucz) return;
    krsCzytam = krsProba = klucz;
    fetch('/api/krs?nr=' + encodeURIComponent(nr) + '&osoba=' + encodeURIComponent(p.osoba || '') + (odswiez ? '&odswiez=1' : ''), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        krsCzytam = '';
        S().zmien((db) => {
          const n = Object.assign({}, db.profil, { krsPodpis: Object.assign({ klucz: klucz, obszar: {} }, d) });
          /* siedziba z odpisu uzupełnia puste pola obszaru, wpisanych ręcznie nie rusza */
          const o = n.krsPodpis.obszar;
          if (o.wojewodztwo && (!n.wojewodztwo || n.wojewodztwo === o.wojewodztwo)) {
            n.wojewodztwo = o.wojewodztwo;
            if (!n.powiat || n.powiat === o.powiat) { n.powiat = o.powiat; n.gmina = n.gmina || o.gmina; }
          }
          db.profil = n;
        });
        PC.patronaty.szukaj();
      })
      .catch(() => { krsCzytam = ''; });
  }

  /* ---------- powiat i gmina ----------
     Listy zależą od województwa i powiatu. Przy wpisanym KRS panel sam wstawia siedzibę z odpisu. */
  let obszary = { powiaty: [], gminy: [] };
  let obszaryKlucz = '';

  function wczytajObszary(gotowe) {
    const p = profil();
    const klucz = (p.wojewodztwo || '') + '|' + (p.powiat || '');
    if (klucz === obszaryKlucz) return;
    obszaryKlucz = klucz;
    if (!p.wojewodztwo) { obszary = { powiaty: [], gminy: [] }; return; }
    fetch('/api/obszary?' + new URLSearchParams({ woj: p.wojewodztwo, powiat: p.powiat || '' }))
      .then((r) => r.json())
      .then((d) => { if (d.ok && klucz === obszaryKlucz) { obszary = { powiaty: d.powiaty, gminy: d.gminy }; gotowe(); } })
      .catch(() => { obszaryKlucz = ''; });
  }

  /* ---------- lista: jedna pozycja w wierszu ----------
     W profilu zostaje tekst z pozycją w linii, bo tak czytają go pisma i model. Trzyma go ukryte pole #pr-klucz. */
  /* Ranga partnera albo lata patronatu stoją w zapisie w nawiasie za nazwą: „Firma (sponsor główny)”. Tak czytają ją pisma i pomoc AI. */
  function zRanga(w) {
    const m = String(w || '').match(/^(.*\S)\s*\(([^()]*)\)$/);
    return m ? [m[1], m[2]] : [String(w || ''), ''];
  }

  function wierszHTML(f, w) {
    const u = U(), x = f.ranga ? zRanga(w) : [w];
    return '<div class="lista-pol__wiersz"><input type="text" aria-label="' + u.esc(f.e) + '" placeholder="' + u.esc(f.placeholder || '') + '" value="' + u.esc(x[0]) + '">' +
      (f.ranga ? '<input type="text" class="lista-pol__ranga" data-ranga' + ' aria-label="' + f.ranga.split(',')[0] + '" placeholder="' + f.ranga + '" value="' + u.esc(x[1]) + '">' : '') +
      '<button type="button" class="lista-pol__usun" aria-label="Usuń" title="Usuń">×</button></div>';
  }

  function pozycje(tekst) { return String(tekst || '').split('\n').map((x) => x.replace(/^\s*[-•]\s+/, '').trim()).filter(Boolean); }

  function listaHTML(f, w) {
    return '<div class="lista-pol" data-lista="' + f.k + '"><textarea id="pr-' + f.k + '" hidden>' + U().esc(w) + '</textarea>' +
      '<div class="lista-pol__wiersze">' + (pozycje(w).length ? pozycje(w) : ['']).map((x) => wierszHTML(f, x)).join('') + '</div>' +
      '<button type="button" class="btn lista-pol__dodaj">+ ' + U().esc(f.dodaj) + '</button></div>';
  }

  function podepnijListe(el) {
    const k = el.getAttribute('data-lista');
    const f = WSZYSTKIE.find((x) => x.k === k);
    const wiersze = el.querySelector('.lista-pol__wiersze');
    const ukryte = el.querySelector('textarea');
    const zbierz = () => { ukryte.value = Array.from(wiersze.children).map((w) => {
      const n = w.querySelector('input').value.trim(), r = w.querySelector('[data-ranga]');
      const ranga = r ? r.value.replace(/[()]/g, '').trim() : '';
      return n && ranga ? n + ' (' + ranga + ')' : n;
    }).filter(Boolean).join('\n'); };
    const zapisz = () => { zbierz(); zapiszPole(k, ukryte.value); };
    const dodaj = (po, tekst) => {
      const t = document.createElement('div');
      t.innerHTML = wierszHTML(f, tekst || '');
      const w = t.firstChild;
      if (po) po.after(w); else wiersze.appendChild(w);
      podepnij(w);
      return w;
    };
    const podepnij = (w) => {
      const i = w.querySelector('input'), ranga = w.querySelector('[data-ranga]');
      if (ranga) { ranga.oninput = zbierz; ranga.onblur = zapisz; }
      i.oninput = zbierz;
      i.onblur = zapisz;
      i.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (i.value.trim()) dodaj(w).querySelector('input').focus(); } };
      /* wklejona lista rozkłada się na wiersze */
      i.onpaste = (e) => {
        const p = pozycje(e.clipboardData.getData('text'));
        if (p.length < 2) return;
        e.preventDefault();
        if (!i.value.trim()) {
          const x = ranga ? zRanga(p.shift()) : [p.shift()];
          i.value = x[0]; if (ranga) ranga.value = x[1];
        }
        let po = w;
        p.forEach((x) => { po = dodaj(po, x); });
        zapisz();
        po.querySelector('input').focus();
      };
      w.querySelector('.lista-pol__usun').onclick = () => {
        if (wiersze.children.length > 1) w.remove(); else w.querySelectorAll('input').forEach((x) => { x.value = ''; });
        zapisz();
      };
    };
    Array.from(wiersze.children).forEach(podepnij);
    el.querySelector('.lista-pol__dodaj').onclick = () => {
      const pusty = Array.from(wiersze.children).map((w) => w.querySelector('input')).find((i) => !i.value.trim());
      (pusty || dodaj().querySelector('input')).focus();
    };
  }

  function poleHTML(f, p, bezNazwy) {
    const u = U();
    const w = p[f.k] == null ? '' : String(p[f.k]);
    const id = 'pr-' + f.k;
    let wejscie;
    if (f.typ === 'lista') {
      wejscie = listaHTML(f, w);
    } else if (f.typ === 'textarea') {
      wejscie = '<textarea id="' + id + '" data-k="' + f.k + '" rows="' + (f.wierszy || 3) + '" aria-label="' + u.esc(f.e) + '" placeholder="' + u.esc(f.placeholder || '') + '">' + u.esc(w) + '</textarea>';
    } else if (f.typ === 'select') {
      /* powiaty i gminy przychodzą z serwera; wybrana wartość stoi na liście także przed ich wczytaniem */
      const opcje = f.obszar ? [''].concat(obszary[f.obszar].indexOf(w) === -1 && w ? [w] : [], obszary[f.obszar]) : f.opcje;
      wejscie = '<select id="' + id + '" data-k="' + f.k + '">' +
        opcje.map((o) => '<option value="' + u.esc(o) + '"' + (o === w ? ' selected' : '') + '>' + u.esc(o || 'wybierz') + '</option>').join('') +
        '</select>';
    } else {
      wejscie = '<input id="' + id + '" data-k="' + f.k + '" type="' + (f.typ || 'text') + '" value="' + u.esc(w) +
        '" placeholder="' + u.esc(f.placeholder || '') + '">';
    }
    return '<div class="pole' + (f.pelna ? ' pole--pelna' : '') + '">' +
      (bezNazwy ? '' : '<label' + (f.typ === 'lista' ? '' : ' for="' + id + '"') + '>' + u.esc(f.e) + (f.wym ? ' <span class="profil__wym">*</span>' : '') + '</label>') + wejscie +
      (f.typ === 'lista' ? '' : '<div data-blad="' + f.k + '">' + PC.ocenaProfilu.blad(p, f.k) + '</div>') +
      (f.k === 'opis' || f.k === 'doswiadczenie' ? opisHTML(p, f.k) : '') +
      (f.typ !== 'lista' && polaAI && polaAI.indexOf(f.k) !== -1 ? pomocHTML(f.k) : '') + '</div>';
  }

  /* Wejście z innej zakładki pod konkretne pole: #/profil?pole=krs.
     Profil rysuje się kilka razy, zanim dojdą listy, więc kursor wraca do pola przez chwilę. */
  let cel = null;
  function ustawKursor(root) {
    const m = /^#\/profil\?pole=(\w+)$/.exec(location.hash);
    if (m) { cel = { pole: m[1], doKiedy: Date.now() + 3000 }; history.replaceState(null, '', '#/profil'); }
    if (!cel || Date.now() > cel.doKiedy) return;
    const el = root.querySelector('[data-k="' + cel.pole + '"]');
    if (el) { el.focus({ preventScroll: true }); setTimeout(() => el.scrollIntoView({ block: 'center' }), 0); }   /* po rysowaniu panel wraca na górę strony */
  }

  function render(root) {
    const u = U();
    if (!polaAI) { wczytajPolaAI().then(() => { if (location.hash.indexOf('#/profil') === 0) render(root); }); }
    const p = profil();

    let html = '<div class="karta profil__gora">' +
      '<div class="profil__logo">' + (p.logo ? '<img src="' + p.logo + '" alt="Logo organizatora">' : '<span>Logo</span>') + '</div>' +
      '<div class="profil__stan"><h2>' + u.esc(p.nazwa || 'Uzupełnij profil organizatora') + '</h2>' +
      '<div class="profil__przyciski">' +
      '<button class="btn" id="pr-logo">' + (p.logo ? 'Zmień logo' : 'Dodaj logo') + '</button>' +
      (p.logo ? '<button class="btn" id="pr-logo-usun">Usuń logo</button>' : '') +
      '</div></div></div>' +
      '<div class="karta">' + PC.ocenaProfilu.html(p, etykieta) + '</div>';

    SEKCJE.forEach((s) => {
      html += '<div class="karta"><div class="karta__naglowek"><h2>' + u.esc(s.tytul) + '</h2></div>' +
        '<div class="siatka-pol">' + s.pola.map((f) => poleHTML(f, p, f.e === s.tytul)).join('') + '</div></div>';
    });

    root.innerHTML = html;

    root.querySelectorAll('[data-k]').forEach((el) => {
      const zapisz = () => zapiszPole(el.getAttribute('data-k'), el.value, el.tagName === 'SELECT');
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'blur', zapisz);
    });
    root.querySelectorAll('[data-lista]').forEach(podepnijListe);
    podepnijOpis();
    root.querySelectorAll('[data-pomoc]').forEach(podepnijPomoc);
    podepnijOcene();
    ustawKursor(root);
    ocenJEV();
    odczytajKRS(false);
    wczytajObszary(() => { if (location.hash.indexOf('#/profil') === 0) render(root); });
    root.querySelector('#pr-logo').onclick = wybierzLogo;
    const usun = root.querySelector('#pr-logo-usun');
    if (usun) usun.onclick = () => S().zmien((db) => { db.profil = Object.assign({}, db.profil, { logo: '' }); });
  }

  function etykieta(k) { return k === 'logo' ? 'Logo' : (WSZYSTKIE.find((f) => f.k === k) || { e: k }).e; }

  function podepnijOcene() {
    const box = document.querySelector('#pr-ocena');
    if (!box) return;
    box.querySelectorAll('[data-ocena-pole]').forEach((b) => { b.onclick = () => {
      const k = b.getAttribute('data-ocena-pole');
      const bezRangi = [...document.querySelectorAll('[data-lista="' + k + '"] [data-ranga]')].find((x) => !x.value.trim() && x.previousElementSibling.value.trim());
      const el = bezRangi || (k === 'logo' ? document.querySelector('#pr-logo') : document.querySelector('[data-lista="' + k + '"] input') || document.querySelector('#pr-' + k));
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    }; });
    const od = box.querySelector('#pr-ocen');
    if (od) od.onclick = () => PC.ocenaProfilu.ocen(doModelu(), odswiezOcene, true);
  }

  function odswiezOcene() {
    const box = document.querySelector('#pr-ocena');
    if (!box) return;
    box.outerHTML = PC.ocenaProfilu.html(profil(), etykieta);
    podepnijOcene();
    document.querySelectorAll('[data-blad]').forEach((x) => { x.innerHTML = PC.ocenaProfilu.blad(profil(), x.getAttribute('data-blad')); });
    odswiezOpis();
  }

  function ocenJEV(poZmianie) { PC.ocenaProfilu.sprawdzAdres(profil(), odswiezOcene); PC.ocenaProfilu.ocen(doModelu(), odswiezOcene, poZmianie ? false : undefined); }

  /* Pole tekstowe zapisuje się po cichu, bez przerysowania, żeby Tab przeskakiwał dalej.
     Lista wyboru przerysowuje widok, bo zmienia licznik kompletności. */
  function zapiszPole(klucz, wartosc, przerysuj) {
    const p = profil();
    const nowa = String(wartosc == null ? '' : wartosc).trim();
    if (String(p[klucz] || '') === nowa) return;
    const zmiana = (db) => {
      db.profil = Object.assign({}, db.profil, { [klucz]: nowa });
      if (klucz === 'wojewodztwo') db.profil.powiat = '';
      if (klucz === 'wojewodztwo' || klucz === 'powiat') db.profil.gmina = '';
      /* pierwszy wpis liczb ustala datę stanu wyjściowego, żeby nie liczyć turniejów podwójnie */
      if (['edycje', 'zespolyLacznie', 'zawodnicyLacznie'].indexOf(klucz) !== -1 && nowa && !db.profil.stanNa) {
        db.profil.stanNa = U().iso(U().dzis());
      }
      const ust = db.ustawienia;
      if (klucz === 'nazwa') ust.organizator = nowa;
      if (klucz === 'osoba') ust.osoba = nowa;
      if (klucz === 'email') ust.email = nowa;
      if (klucz === 'telefon') ust.telefon = nowa;
    };
    if (przerysuj || !S().aktualizujCicho) S().zmien(zmiana);
    else cichoZmien(zmiana);
    PC.marka && PC.marka.odswiez();
    if (klucz === 'krs' || klucz === 'osoba') odczytajKRS(false);
    if (klucz === 'powiat' || klucz === 'gmina') PC.patronaty.szukaj();
    odswiezOcene();
    ocenJEV(true);
  }

  function cichoZmien(fn) {
    const db = S().stan();
    fn(db);
    try { localStorage.setItem(S().KLUCZ, JSON.stringify(db)); } catch (e) { U().toast('Nie zapisano profilu: ' + e.message, 'blad'); }
  }

  function wybierzLogo() {
    const wej = document.createElement('input');
    wej.type = 'file';
    wej.accept = 'image/png,image/jpeg,image/svg+xml,image/webp';
    wej.onchange = () => {
      const plik = wej.files && wej.files[0];
      if (!plik) return;
      if (plik.size > LIMIT_LOGO) return U().toast('Logo ma ' + Math.round(plik.size / 1024) + ' kB. Limit to 400 kB.', 'blad');
      const r = new FileReader();
      r.onload = () => S().zmien((db) => { db.profil = Object.assign({}, db.profil, { logo: r.result }); });
      r.readAsDataURL(plik);
    };
    wej.click();
  }

  return { tytul: 'Profil organizatora', podtytul: 'Dane o Tobie, z których korzysta cały panel', render, profil, kompletnosc, dorobek, historia, doModelu, znane, oNas };
})();

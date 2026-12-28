/* Widok: Mailing - adresy do UDW i gotowe treści maili.

   Maile wychodzą przez Gmaila (js/poczta.js): z guzika albo same, gdy krok ma zaznaczone „Wyślij automatycznie”.
   Każda wiadomość jest przypięta do wydarzenia, a edycję wybiera się raz, w menu bocznym.
   Reguła kanału: w mailu nie ma emoji. Przy wysyłce do wielu klubów adresy idą w UDW. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.mailing = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let otwarty = '';              /* krok z rozwiniętą treścią */
  let niesiony = '';
  let typWybrany = '';           /* pusty = wszystkie; Trenerzy, Sponsorzy i typy dodane przez organizatora mają osobne ścieżki i adresy */
  let ai = {};                   /* „Napisz z AI”: {id kroku: {polecenie, trwa, przed: treść sprzed AI}} */
  let wydOtwarte = false;
  let listaOtwarta = false;      /* lista odbiorców rozwiniętego kroku */

  /* Event wybierasz raz, w menu bocznym. Ten ekran tylko go czyta,
     więc wszystkie zakładki realizacji pokazują ten sam weekend. */
  function aktywny() {
    const t = S().aktywnyTurniej();
    return t ? t.id : '';
  }

  function zespoly(turniejId) {
    return S().zespolyTurnieju(turniejId || aktywny())
      .filter((z) => z.status !== 'Rezygnacja')
      .sort((a, b) => String(a.klub).localeCompare(String(b.klub), 'pl'));
  }

  const maMail = (z) => String(z.email || '').indexOf('@') > -1;

  /* ---------- podstawianie ---------- */

  /* „13-14 czerwca” - tak jak w realnych mailach, bez roku i bez kropek */
  function terminSlownie(t) {
    const u = U();
    const a = u.dataObj(t.dataOd), b = u.dataObj(t.dataDo || t.dataOd);
    if (!a) return '';
    if (!b || u.iso(a) === u.iso(b)) return a.getDate() + ' ' + u.MIESIACE[a.getMonth()];
    if (a.getMonth() === b.getMonth()) {
      return a.getDate() + '-' + b.getDate() + ' ' + u.MIESIACE[a.getMonth()];
    }
    return a.getDate() + ' ' + u.MIESIACE[a.getMonth()] + ' - ' + b.getDate() + ' ' + u.MIESIACE[b.getMonth()];
  }

  function dzienIMiesiac(iso) {
    const u = U();
    const d = u.dataObj(iso);
    return d ? d.getDate() + ' ' + u.MIESIACE[d.getMonth()] : '';
  }

  /* Linki, które w każdej edycji są inne. Siedzą przy turnieju, uzupełniasz je
     w zakładce Turnieje. Puste pole zostawia nawias do ręcznego wklejenia. */
  function zTurnieju(t, pole, opis) {
    const v = t ? String(t[pole] || '').trim() : '';
    return v || '[uzupełnij: ' + opis + ']';
  }

  /* „NAZWA - rocznik 2016”: skrót z profilu, gdy nazwa turnieju się od niego zaczyna,
     bez powtarzania rocznika, gdy stoi już w nazwie */
  function pelnaNazwa(t) {
    const r = String(t.rocznik || ''), skrot = String((S().stan().profil || {}).skrot || '').trim();
    const n = skrot && r && String(t.nazwa || '').toLowerCase().indexOf(skrot.toLowerCase()) === 0 ? skrot : String(t.nazwa || '');
    return n + (r && n.indexOf(r) < 0 ? ' - rocznik ' + r : '');
  }

  function wypelnij(tekst, turniejId) {
    const u = U(), s = S();
    const t = s.znajdz('turnieje', turniejId || aktywny());
    const m = PC.maile, ust = s.stan().ustawienia;
    const wpisowe = Number(ust.wpisowe || 0), zaliczka = Number(ust.zaliczka || 0);

    const lista = zespoly(turniejId).map((z, i) => (i + 1) + ' ' + z.klub).join('\n');
    /* czwartek przed turniejem to dwa dni przed sobotą, niedziela wcześniej to sześć */
    const odprawa = t ? dzienIMiesiac(u.przesun(t.dataOd, -2)) : '';
    const ilosciDo = t ? dzienIMiesiac(u.przesun(t.dataOd, -17)) : '';   /* środa po wysłaniu formularza */
    const niedziela = t ? dzienIMiesiac(u.przesun(t.dataOd, -6)) : '';

    return String(tekst || '')
      .replace(/\{\{nazwa\}\}/g, t ? t.nazwa : '[uzupełnij: nazwa turnieju]')
      .replace(/\{\{turniej\}\}/g, t ? pelnaNazwa(t) : '[uzupełnij: nazwa turnieju]')
      .replace(/\{\{format\}\}/g, (t && t.format) || '[uzupełnij: format gry]')
      .replace(/\{\{terminWpisowego\}\}/g, t && t.terminWpisowego ? u.fmtData(t.terminWpisowego) : '[uzupełnij: termin wpłaty]')
      .replace(/\{\{ilosciDo\}\}/g, ilosciDo || '[uzupełnij: data]')
      .replace(/\{\{linkZapisow\}\}/g, (t && t.linkRejestracji) || ust.linkZapisow || '[uzupełnij: link do formularza]')
      .replace(/\{\{wpisowe\}\}/g, wpisowe ? u.zl(wpisowe) : '[uzupełnij: wpisowe]')
      .replace(/\{\{zaliczka\}\}/g, zaliczka ? u.zl(zaliczka) : '[uzupełnij: opłata rejestracyjna]')
      .replace(/\{\{reszta\}\}/g, wpisowe ? u.zl(wpisowe - zaliczka) : '[uzupełnij: reszta wpisowego]')
      .replace(/\{\{daneDoWplaty\}\}/g, m.DANE_DO_WPLATY)
      .replace(/\{\{podpis\}\}/g, m.PODPIS)
      .replace(/\{\{listaZespolow\}\}/g, lista || '[uzupełnij: lista zespołów]')
      /* dane wybranej edycji */
      .replace(/\{\{rocznik\}\}/g, (t && t.rocznik) || '[uzupełnij: rocznik]')
      .replace(/\{\{zakres\}\}/g, t ? u.fmtZakres(t.dataOd, t.dataDo) : '[uzupełnij: termin]')
      .replace(/\{\{terminSlownie\}\}/g, t ? terminSlownie(t) : '[uzupełnij: termin]')
      .replace(/\{\{ileDni\}\}/g, t ? PC.dni.przymiotnik(t) : '[uzupełnij: ile dni]')
      .replace(/\{\{miejsce\}\}/g, t ? (t.miejsce || '[uzupełnij: miejsce]') : '[uzupełnij: miejsce]')
      .replace(/\{\{odprawaData\}\}/g, odprawa || '[uzupełnij: data odprawy]')
      .replace(/\{\{niedzielaPrzed\}\}/g, niedziela || '[uzupełnij: data niedzieli]')
      /* linki i kod zmieniane co edycję */
      .replace(/\{\{linkWynikow\}\}/g, zTurnieju(t, 'linkWynikow', 'link do strony turnieju'))
      .replace(/\{\{linkZaproszenia\}\}/g, zTurnieju(t, 'linkZaproszenia', 'link do zaproszenia'))
      .replace(/\{\{linkFormularza\}\}/g, zTurnieju(t, 'linkFormularza', 'link do formularza ilościowego'))
      .replace(/\{\{linkInformatora\}\}/g, zTurnieju(t, 'linkInformatora', 'link do informatora'))
      .replace(/\{\{linkZgod\}\}/g, zTurnieju(t, 'linkZgod', 'link do zgód dla rodziców'))
      .replace(/\{\{linkOdprawy\}\}/g, zTurnieju(t, 'linkOdprawy', 'link do spotkania online'));
  }

  /* ---------- zapis bez gubienia kliknięć i fokusu ----------
     Zmiana w polu zapisuje się od razu, a ekran rysuje się dopiero po puszczeniu myszy.
     Bez tego kliknięcie w guzik tuż po wpisaniu liczby trafiałoby w stary, podmieniony ekran. */
  let wcisniety = false, czeka = false, fokus = '';
  document.addEventListener('pointerdown', () => { wcisniety = true; }, true);
  ['pointerup', 'pointercancel', 'dragend'].forEach((z) => document.addEventListener(z, () => {
    wcisniety = false;
    if (czeka) setTimeout(() => { if (czeka) odrysuj(); }, 0);
  }, true));

  function odrysuj() {
    const a = document.activeElement;
    /* w trakcie pisania maila ekran się nie rysuje, bo uciekłby kursor; nadrabia to po wyjściu z pola */
    if (wcisniety || (a && a.closest && a.closest('.sc__pisz'))) { czeka = true; return; }
    czeka = false;
    if (!fokus && a && a.closest && a.closest('.sc')) fokus = a.getAttribute('data-f') || '';
    const y = window.scrollY;
    S().odswiez();
    window.scrollTo(0, y);
  }

  function zmienKrok(id, zmiany) { S().aktualizujCicho('kroki', id, zmiany); odrysuj(); }

  /* ---------- układanie ścieżki ---------- */

  const typKroku = (k) => k.typ || 'Trenerzy';
  const wTypie = (k) => !typWybrany || typKroku(k) === typWybrany;
  const wlasneTypy = () => S().stan().typyMaili || [];
  const typy = () => PC.maile.TYPY.concat(wlasneTypy().map((x) => x.nazwa));
  const krokiTypu = () => S().stan().kroki.filter((k) => k.turniejId === aktywny() && wTypie(k) && PC.maile.mail(k));

  /* Własny typ odbiorców, np. sędziowie albo rodzice: nazwa i lista adresów. */
  function typFormularz(nazwa) {
    const u = U(), s = S(), stary = nazwa && wlasneTypy().find((x) => x.nazwa === nazwa);
    u.formularz({
      tytul: stary ? 'Typ odbiorców' : 'Nowy typ odbiorców',
      pola: [
        { nazwa: 'nazwa', etykieta: 'Nazwa', wymagane: true, szer: 'pelna', placeholder: 'np. Sędziowie' },
        { nazwa: 'adresy', etykieta: 'Adresy e-mail', typ: 'textarea', wiersze: 7, szer: 'pelna' }
      ],
      wartosci: stary ? { nazwa: stary.nazwa, adresy: stary.adresy.join('\n') } : {},
      onZapisz(dane) {
        const nowy = dane.nazwa.slice(0, 40), zajete = typy().concat('Wszystkie').some((x) => x !== nazwa && u.klucz(x) === u.klucz(nowy));
        if (!nowy || zajete) { u.toast('Taki typ już jest.', 'blad'); return; }
        const adresy = Array.from(new Set(dane.adresy.split(/[\s,;<>]+/).filter((a) => a.indexOf('@') > 0)));
        typWybrany = nowy;
        s.zmien((d) => {
          d.typyMaili = (d.typyMaili || []).filter((x) => x.nazwa !== nazwa).concat({ nazwa: nowy, adresy: adresy });
          if (stary) d.kroki.forEach((k) => { if (k.typ === nazwa) k.typ = nowy; });
        });
      },
      usunOpis: 'Znikną też maile do tego typu, we wszystkich edycjach.',
      usun: stary ? () => {
        typWybrany = ''; otwarty = '';
        s.zmien((d) => { d.typyMaili = d.typyMaili.filter((x) => x.nazwa !== nazwa); d.kroki = d.kroki.filter((k) => k.typ !== nazwa); });
      } : null
    });
  }

  function dodajMail(kotwica, dni) {
    const powitanie = typWybrany === 'Sponsorzy' ? 'Dzień dobry,' : 'Cześć,';
    const k = S().dodaj('kroki', {
      turniejId: aktywny(), typ: typWybrany || 'Trenerzy', szablonId: PC.maile.WLASNY, nazwa: '', temat: '',
      tresc: powitanie + '\n\n\nDobrego dnia,\n\n{{podpis}}',
      dni: dni, pora: '', kotwica: kotwica, wyslano: false, dataWyslania: ''
    });
    otwarty = k.id; fokus = 'temat-' + k.id;
    S().odswiez();
  }

  function dodajWydarzenie() {
    const id = U().uid('wyd'), t = S().znajdz('turnieje', aktywny());
    fokus = 'wyd-nazwa-' + id;
    S().aktualizuj('turnieje', t.id, { wydarzenia: (t.wydarzenia || []).concat({ id: id, nazwa: '', data: '' }) });
  }

  function zmienWydarzenie(id, zmiany) {
    const t = S().znajdz('turnieje', aktywny());
    S().aktualizujCicho('turnieje', t.id, { wydarzenia: t.wydarzenia.map((w) => w.id === id ? Object.assign({}, w, zmiany) : w) });
    odrysuj();
  }

  /* Maile po usuniętym wydarzeniu zostają w tych samych dniach, liczone od pierwszego dnia gry. */
  function usunWydarzenie(id) {
    S().zmien((d) => {
      const t = d.turnieje.find((x) => x.id === aktywny());
      d.kroki.filter((k) => k.turniejId === t.id && k.kotwica === id).forEach((k) => {
        const data = PC.maile.dataKroku(t, k);
        if (data && t.dataOd) k.dni = U().doDni(t.dataOd) - U().doDni(data);
        k.kotwica = 'turniej';
      });
      t.wydarzenia = (t.wydarzenia || []).filter((w) => w.id !== id);
    });
  }

  /* skad: 'pusta', 'gotowa' albo id innego turnieju */
  function zacznijOd(skad) {
    const u = U(), s = S(), t = s.znajdz('turnieje', aktywny());
    const wykonaj = () => {
      otwarty = '';
      s.zmien((d) => {
        const cel = d.turnieje.find((x) => x.id === t.id), nowe = [];
        const krok = (k) => nowe.push(Object.assign({}, k, {
          id: u.uid('krok'), turniejId: t.id, pora: k.pora || '', kotwica: k.kotwica || 'turniej', wyslano: false, dataWyslania: '', auto: false, bez: [], wybrani: []
        }));
        if (skad === 'gotowa') PC.maile.TYPY.filter((typ) => !typWybrany || typ === typWybrany).forEach((typ) =>
          PC.maile.krokiStartowe(cel, typ, u.iso(u.dzis())).forEach((k) => krok(Object.assign({}, k, { typ: typ }))));
        else if (skad !== 'pusta') {
          const zr = d.turnieje.find((x) => x.id === skad), mapa = {};
          const kroki = d.kroki.filter((k) => k.turniejId === skad && wTypie(k) && PC.maile.mail(k));
          /* własne wydarzenia idą razem z mailami, w tym samym odstępie od turnieju */
          (zr.wydarzenia || []).filter((w) => kroki.some((k) => k.kotwica === w.id)).forEach((w) => {
            const jest = (cel.wydarzenia || []).find((x) => x.nazwa === w.nazwa);
            if (jest) { mapa[w.id] = jest.id; return; }
            const id = u.uid('wyd');
            mapa[w.id] = id;
            cel.wydarzenia = (cel.wydarzenia || []).concat({
              id: id, nazwa: w.nazwa,
              data: w.data && zr.dataOd && cel.dataOd ? u.przesun(cel.dataOd, u.doDni(w.data) - u.doDni(zr.dataOd)) : ''
            });
          });
          kroki.forEach((k) => krok(Object.assign({}, k, { kotwica: mapa[k.kotwica] || k.kotwica })));
        }
        d.kroki = d.kroki.filter((k) => !(k.turniejId === t.id && wTypie(k))).concat(nowe);
        cel.sciezka = PC.maile.WERSJA_SCIEZKI;
      });
    };
    if (krokiTypu().length) {
      u.potwierdz('Zastąpić obecną ścieżkę?', 'Maile w tej ścieżce znikną razem z Twoimi zmianami.', wykonaj, 'Zastąp');
    } else wykonaj();
  }

  /* ---------- widok ---------- */

  const WSTAWKI = [
    ['Turniej', [['turniej', 'Nazwa'], ['terminSlownie', 'Termin'], ['ileDni', 'Ile dni'], ['miejsce', 'Miejsce'], ['format', 'Format gry'], ['rocznik', 'Rocznik'], ['listaZespolow', 'Lista zespołów']]],
    ['Opłaty', [['wpisowe', 'Wpisowe'], ['zaliczka', 'Opłata rejestracyjna'], ['reszta', 'Reszta wpisowego'], ['terminWpisowego', 'Termin wpłaty'], ['daneDoWplaty', 'Dane do wpłaty']]],
    ['Linki', [['linkZaproszenia', 'Zaproszenie'], ['linkZapisow', 'Zapisy'], ['linkFormularza', 'Formularz ilościowy'], ['linkZgod', 'Zgody'], ['linkOdprawy', 'Odprawa'], ['linkWynikow', 'Wyniki']]],
    ['Nadawca', [['podpis', 'Podpis']]]
  ];

  /* ---------- „Napisz z AI” ----------
     Styl model bierze z maili organizatora: najpierw pisanych i poprawianych ręcznie, potem z szablonów. Nazwiska i adresy odbiorców nie idą do modelu. */
  function wzorceStylu(k) {
    const M = PC.maile, wzorce = [];
    const dodaj = (typ, m) => {
      if (m && m.temat && String(m.tresc).length > 60 && !wzorce.some((w) => w.tresc === m.tresc)) wzorce.push({ typ: typ, temat: m.temat, tresc: m.tresc });
    };
    const swoje = S().stan().kroki.filter((x) => x.id !== k.id).map((x) => ({ typ: typKroku(x), wyslano: x.wyslano, m: M.mail(x) })).filter((x) => x.m && (x.m.wlasny || x.m.zmieniony));
    const waga = (x) => (x.typ === typKroku(k) ? 2 : 0) + (x.wyslano ? 1 : 0);
    swoje.sort((a, b) => waga(b) - waga(a)).slice(0, 6).forEach((x) => dodaj(x.typ, x.m));
    M.SZABLONY.filter((x) => x.typ === typKroku(k)).concat(M.SZABLONY.filter((x) => x.typ !== typKroku(k))).forEach((x) => { if (wzorce.length < 9) dodaj(x.typ, { temat: x.temat, tresc: M.poDniach(x.tresc, S().znajdz('turnieje', k.turniejId)) }); });
    return wzorce;
  }

  function napiszAi(k) {
    const u = U(), a = ai[k.id] || {}, m = PC.maile.mail(k), zmienne = {};
    if (a.trwa) return;
    if (!String(a.polecenie || '').trim()) { u.toast('Napisz, co ma być w mailu.', 'blad'); return; }
    WSTAWKI.forEach((g) => g[1].forEach((x) => { if (x[0] !== 'daneDoWplaty') zmienne[x[0]] = wypelnij('{{' + x[0] + '}}', k.turniejId); }));
    zmienne.listaZespolow = 'lista zgłoszonych zespołów'; zmienne.podpis = 'podpis nadawcy'; zmienne.daneDoWplaty = 'numer konta i dane do przelewu';
    ai[k.id] = Object.assign({}, a, { trwa: true }); odrysuj();
    const przed = { temat: k.temat == null ? null : k.temat, tresc: k.tresc == null ? null : k.tresc };
    fetch('/api/mail', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ polecenie: a.polecenie, typ: typKroku(k), temat: m.temat, tresc: m.tresc, zmienne: zmienne, wzorce: wzorceStylu(k), organizator: PC.widoki.profil.oNas() }) })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad || 'AI nie odpowiada.');
        ai[k.id] = { przed: przed };
        S().aktualizujCicho('kroki', k.id, { temat: d.temat, tresc: d.tresc });
      }).catch((e) => { ai[k.id] = a; u.toast(e.message, 'blad'); })
      .then(() => { if (location.hash.indexOf('#/mailing') === 0) odrysuj(); });
  }

  /* ---------- pisanie maila ----------
     W szablonie dane turnieju stoją jako {{zmienna}}. W oknie widać od razu ich wartość, a pod spodem zostaje zmienna,
     więc po zmianie turnieju mail sam bierze nowe dane. Wartość poprawiona ręcznie staje się zwykłym tekstem. */
  function poleHTML(zmienna, turniejId) {
    const w = wypelnij('{{' + zmienna + '}}', turniejId);
    return '<span class="sc__pole' + (w.indexOf('[uzupełnij') > -1 ? ' is-brak' : '') + '" data-pole="' + zmienna + '" data-wartosc="' + U().esc(w) + '">' + U().esc(w) + '</span>';
  }
  const doPisania = (tekst, turniejId) => String(tekst || '').split(/\{\{(\w+)\}\}/).map((x, i) => i % 2 ? poleHTML(x, turniejId) : U().esc(x)).join('');
  function zPisania(el) {
    let w = '';
    el.childNodes.forEach((n) => {
      if (n.nodeType === 3) w += n.data;
      else if (n.nodeName === 'BR') w += '\n';
      else if (n.dataset && n.dataset.pole) {
        const t = n.innerText, v = n.dataset.wartosc;
        w += v && t.indexOf(v) > -1 ? t.replace(v, () => '{{' + n.dataset.pole + '}}') : t;
      } else w += (n.nodeName === 'DIV' && w ? '\n' : '') + zPisania(n);
    });
    return w;
  }

  const opcja = (w, tekst, wybrane) =>
    '<option value="' + U().esc(w) + '"' + (w === wybrane ? ' selected' : '') + '>' + U().esc(tekst) + '</option>';

  /* Linki turnieju, które wchodzą do maili. Otwiera je guzik „Linki”. Formularze z „Zapisów” wpisują się tu same. */
  const LINKI = [['linkZaproszenia', 'Zaproszenie', 'https://drive.google.com/…'], ['linkRejestracji', 'Formularz rejestracyjny', 'https://forms.gle/…'],
    ['linkFormularza', 'Formularz ilościowy', 'https://forms.gle/…'], ['linkZgod', 'Zgody dla rodziców', 'https://forms.gle/…'], ['linkOdprawy', 'Odprawa online', 'https://meet.google.com/…']];
  let linkiOtwarte = false;
  function linkiHTML(t) {
    const u = U();
    return '<div class="sc__wydarzenia sc__linki">' + LINKI.map((l) => '<label><span>' + l[1] + '</span><input type="url" class="pole-inline" data-link="' + l[0] + '" data-f="link-' + l[0] + '" value="' + u.esc(t[l[0]] || '') + '" placeholder="' + l[2] + '"></label>').join('') + '</div>';
  }

  /* Własne wydarzenia (nazwa i data) otwiera guzik „Wydarzenia”. Na ścieżce stoją wyłącznie maile. */
  function wydarzeniaHTML(t) {
    const u = U(), lista = t.wydarzenia || [];
    return '<div class="sc__wydarzenia">' + lista.map((w) => '<div class="sc__wyd">' +
      '<input type="text" class="pole-inline" data-wyd-nazwa="' + w.id + '" data-f="wyd-nazwa-' + w.id + '" value="' + u.esc(w.nazwa) + '" placeholder="np. Otwarcie zapisów" aria-label="Nazwa wydarzenia">' +
      '<input type="date" class="pole-inline" data-wyd-data="' + w.id + '" data-f="wyd-data-' + w.id + '" value="' + u.esc(w.data) + '" aria-label="Data wydarzenia">' +
      '<button class="ikonka" data-wyd-usun="' + w.id + '" title="Usuń wydarzenie">✕</button></div>').join('') +
      '<button class="btn btn--maly" id="sc-wyd-dodaj">+ Wydarzenie</button></div>';
  }

  /* Wydarzenia wszystkich edycji: wiadomość można przypiąć do każdego z nich. */
  function wydarzeniaDoWyboru(t, wybrane) {
    const u = U();
    return S().turniejeChrono().map((x) => '<optgroup label="' + u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' ' + x.nazwa) + '">' +
      PC.maile.wydarzenia(x).filter((w) => w.id !== 'wpisowe' || w.data || (x.id === t.id && wybrane.id === 'wpisowe')).concat(x.id === t.id && wybrane.id === 'koniec' && x.dataDo === x.dataOd ? [wybrane] : []).map((w) =>
        opcja(x.id + '|' + w.id, w.nazwa || 'Nowe wydarzenie', t.id + '|' + wybrane.id)).join('') + '</optgroup>').join('');
  }

  function maileDoWyboru(k, m) {
    const grupa = (typ) => PC.maile.SZABLONY.filter((sz) => sz.typ === typ).map((sz) => opcja(sz.id, sz.nazwa, k.szablonId)).join('');
    const swoj = PC.maile.SZABLONY.find((sz) => sz.id === k.szablonId), typ = typKroku(k);
    return opcja(PC.maile.WLASNY, m.wlasny ? m.nazwa : 'Własny mail', k.szablonId) +
      (PC.maile.TYPY.indexOf(typ) > -1 && (!swoj || swoj.typ === typ) ? grupa(typ)
        : PC.maile.TYPY.map((x) => '<optgroup label="' + x + '">' + grupa(x) + '</optgroup>').join(''));
  }

  function krokHTML(t, k, poTurnieju) {
    const u = U(), m = PC.maile.mail(k), data = PC.maile.dataKroku(t, k), n = Number(k.dni || 0);
    const spozniony = !k.wyslano && data && !poTurnieju && u.doDni(data) < 0;
    const jest = otwarty === k.id, kotwica = PC.maile.wydarzenieKroku(t, k), st = PC.poczta.stanKroku(k);
    const pole = (p) => ' data-sc="' + p + '" data-id="' + k.id + '" data-f="' + p + '-' + k.id + '"';

    return '<div class="sc__krok' + (k.wyslano ? ' is-wyslany' : '') + (spozniony ? ' is-spozniony' : '') + (jest ? ' is-otwarty' : '') +
      '" data-krok-id="' + k.id + '" data-sc-cel="' + kotwica.id + '|' + n + '">' +
      '<div class="sc__wiersz' + (n === 0 ? ' is-wdniu' : '')+ '">' +
      '<input type="checkbox" class="zadanie-check" data-krok="' + k.id + '" title="Wysłane" aria-label="Wysłane"' + (k.wyslano ? ' checked' : '') + '>' +
      (data || kotwica.id !== 'wpisowe' ? '<span class="sc__data' + (data ? '' : ' is-brak') + '">' + (data ? u.fmtData(data) : 'bez daty') + '</span>'
        : '<a class="sc__data is-brak" href="#/platnosci" title="Termin wpłaty ustawiasz w Płatnościach">bez daty</a>') +
      '<input type="number" min="0" max="730" step="1" aria-label="Ile dni"' + pole('dni') + ' value="' + Math.abs(n) + '">' +
      '<select aria-label="Przed czy po"' + pole('kiedy') + '>' + opcja('przed', 'dni przed', n > 0 ? 'przed' : '') + opcja('po', 'dni po', n < 0 ? 'po' : '') +
      opcja('wdniu', 'w dniu', n === 0 ? 'wdniu' : '') + '</select>' +
      '<select aria-label="Wydarzenie"' + pole('kotwica') + '>' + wydarzeniaDoWyboru(t, kotwica) + '</select>' +
      '<select aria-label="Mail"' + pole('szablonId') + '>' + maileDoWyboru(k, m) + '</select>' +
      '<button class="btn btn--maly" data-sc-otworz="' + k.id + '">' + (jest ? 'Zwiń' : 'Treść') + '</button>' +
      '<button class="ikonka" data-sc-usun="' + k.id + '" title="Usuń mail">✕</button>' +
      '<span class="sc__uchwyt" draggable="true" data-sc-uchwyt="' + k.id + '" title="Przeciągnij">⠿</span>' +
      '</div>' + (st.tekst ? '<div class="sc__stan is-' + st.typ + '">' + u.esc(st.tekst) + '</div>' : '') + (jest ? mailHTML(k, m) : '') + '</div>';
  }

  function odbiorcyHTML(k) {
    const u = U(), P = PC.poczta, lista = P.odbiorcy(k), ile = lista.filter((x) => x.jest).length;
    const w = (P.stan() && P.stan().wyslane[k.id]) || { adresy: {}, bledy: {} };
    return '<div class="sc__guziki"><select class="sc__grupa" aria-label="Typ odbiorców" data-sc="typ" data-id="' + k.id + '" data-f="typ-' + k.id + '">' + typy().map((x) => opcja(x, x, typKroku(k))).join('') + '</select>' +
      '<select class="sc__grupa" id="sc-grupa" aria-label="Do kogo">' + P.grupyKroku(k).map((g) => opcja(g[0], g[1], P.grupa(k))).join('') + '</select>' +
      '<button class="btn" id="sc-lista">' + ile + ' ' + u.odmiana(ile, 'odbiorca', 'odbiorców', 'odbiorców') + (listaOtwarta ? ' ▴' : ' ▾') + '</button>' +
      (ile ? '<button class="btn" id="kopiuj-adresy">Kopiuj adresy</button>' : '') + '</div>' +
      (listaOtwarta ? '<div class="sc__lista" data-bez-tlumaczenia>' + (lista.map((x) => '<label' + (x.zly ? ' class="is-blad"' : '') + '><input type="checkbox" data-odb="' + u.esc(x.adres) + '"' + (x.jest ? ' checked' : '') + (x.zly ? ' disabled' : '') + '>' +
        '<span>' + (x.nazwa ? '<b>' + u.esc(x.nazwa) + '</b> ' : '') + u.esc(x.adres) + '</span>' +
        (w.bledy[x.adres] ? '<em class="is-blad">' + u.esc(w.bledy[x.adres]) + '</em>' : w.adresy[x.adres] ? '<em>dostał</em>' : '') + '</label>').join('') || '<span class="male">Brak adresów.</span>') + '</div>' : '');
  }

  /* Zaproszenie z zakładki „Zaproszenie” jako PDF w mailu. Gdy zmieni się po dołączeniu, guzik daje świeże. */
  function zaproszenieHTML(k) {
    const t = S().znajdz('turnieje', k.turniejId), z = (k.zalaczniki || []).find((x) => x.zaproszenie);
    if (!t || typKroku(k) !== 'Trenerzy' && !z) return '';
    if (z && z.zaproszenie === PC.widoki.zaproszenie.odcisk(t)) return '';
    return '<button class="btn btn--maly" id="sc-zaproszenie">' + (z ? 'Odśwież zaproszenie' : '+ Zaproszenie PDF') + '</button>';
  }
  /* pusta lista zawodników dla trenera */
  function listaHTML(k) {
    return S().znajdz('turnieje', k.turniejId) && typKroku(k) === 'Trenerzy' && !(k.zalaczniki || []).some((x) => x.listaZawodnikow) ? '<button class="btn btn--maly" id="sc-lista">+ Lista zawodników PDF</button>' : '';
  }
  function dolaczListe(k, guzik) {
    const t = S().znajdz('turnieje', k.turniejId), Z = PC.zawodnicy;
    guzik.disabled = true; guzik.textContent = 'Składam PDF…';
    PC.dokument.zloz(Z.dokument(t), 'pdf').then((b) => PC.poczta.dodajPlik(k, new File([b], 'lista-zawodnikow.pdf', { type: 'application/pdf' }), { listaZawodnikow: true }))
      .then(() => U().toast('Lista zawodników dołączona.')).catch((e) => U().toast(e.message || 'Nie złożyłem listy.', 'blad')).then(() => odrysuj());
  }
  function dolaczZaproszenie(k, guzik) {
    const u = U(), t = S().znajdz('turnieje', k.turniejId), Z = PC.widoki.zaproszenie, slad = Z.odcisk(t), luk = Z.ileLuk(t);
    guzik.disabled = true; guzik.textContent = 'Składam PDF…';
    PC.dokument.zloz(Z.dokument(t), 'pdf').then((b) => PC.poczta.dodajPlik(k, new File([b], PC.dokument.plik(Z.nazwa(t)) + '.pdf', { type: 'application/pdf' }), { zaproszenie: slad })).then(() => {
      const po = S().znajdz('kroki', k.id);
      po.zalaczniki.filter((x) => x.zaproszenie && x.zaproszenie !== slad).forEach((x) => PC.poczta.usunPlik(S().znajdz('kroki', k.id), x.id));
      /* bez linku do pliku mail odsyła do załącznika */
      const m = PC.maile.mail(S().znajdz('kroki', k.id)), tresc = String(m.tresc).replace(/Link do zaproszenia:?\s*\n\{\{linkZaproszenia\}\}/, 'Zaproszenie w załączniku.');
      if (!t.linkZaproszenia && tresc !== m.tresc) S().aktualizuj('kroki', k.id, { tresc: tresc });
      u.toast(luk ? 'Zaproszenie dołączone. Zostały w nim miejsca do uzupełnienia: ' + luk + '.' : 'Zaproszenie dołączone.', luk ? 'blad' : '');
    }).catch((e) => u.toast(e.message || 'Nie złożyłem zaproszenia.', 'blad')).then(() => odrysuj());
  }

  function mailHTML(k, m) {
    const u = U(), konto = PC.poczta.stan();
    const trwa = konto && konto.kolejka[k.id] && konto.kolejka[k.id].reczny;
    const a = ai[k.id] || {};
    return '<div class="sc__mail">' + odbiorcyHTML(k) +
      '<div class="sc__ai"><textarea id="sc-ai" rows="1" data-f="ai-' + k.id + '" aria-label="Co chcesz napisać" placeholder="Co chcesz napisać?"' + (a.trwa ? ' disabled' : '') + '>' + u.esc(a.polecenie || '') + '</textarea>' +
      '<button class="btn btn--glowny" id="sc-ai-pisz"' + (a.trwa ? ' disabled' : '') + '>' + (a.trwa ? 'Piszę…' : 'Napisz z AI') + '</button>' +
      (a.przed && !a.trwa ? '<button class="btn" id="sc-ai-cofnij">Cofnij</button>' : '') + '</div>' +
      '<div class="sc__tresc" data-bez-tlumaczenia>' +
      '<div class="sc__pisz sc__temat" contenteditable="plaintext-only" role="textbox" aria-label="Temat" data-placeholder="Temat" data-tr="temat" data-f="temat-' + k.id + '">' + doPisania(m.temat, k.turniejId) + '</div>' +
      '<div class="sc__pisz" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Treść" data-placeholder="Treść" data-tr="tresc" data-f="tresc-' + k.id + '">' + doPisania(m.tresc, k.turniejId) + '</div>' +
      '<div class="sc__guziki sc__pliki">' + (k.zalaczniki || []).map((z) => '<span class="znacznik znacznik--neutralny">' + u.esc(z.nazwa) +
        ' <button class="ikonka" data-plik-usun="' + z.id + '" title="Usuń załącznik">✕</button></span>').join('') +
      zaproszenieHTML(k) + listaHTML(k) + '<label class="btn btn--maly">+ Załącznik<input type="file" id="sc-plik" multiple hidden></label>' +
      '<select class="sc__wstaw" id="sc-wstaw" aria-label="Wstaw dane turnieju"><option value="">+ Dane turnieju</option>' + WSTAWKI.map((g) =>
        '<optgroup label="' + g[0] + '">' + g[1].map((x) => opcja(x[0], x[1], '')).join('') + '</optgroup>').join('') + '</select>' +
      (m.zmieniony ? '<button class="btn btn--maly" id="sc-wzor">Przywróć szablon</button>' : '') + '</div></div>' +
      '<div class="sc__guziki">' +
      (konto && konto.polaczone
        ? '<button class="btn btn--glowny" id="sc-wyslij"' + (trwa ? ' disabled' : '') + '>Wyślij</button><button class="btn" id="sc-domnie">Wyślij do mnie</button>' +
          (k.wyslano ? '' : '<label class="btn sc__auto"><input type="checkbox" class="zadanie-check" data-sc-auto="' + k.id + '"' + (k.auto ? ' checked' : '') + '>Wyślij automatycznie</label>' +
          '<input type="time" class="sc__godzina" aria-label="Godzina wysyłki" data-sc="pora" data-id="' + k.id + '" data-f="pora-' + k.id + '" value="' + (PC.poczta.godzina(k) || '09:00') + '">')
        : '<a class="btn btn--glowny" href="#/ustawienia?karta=gmail">Połącz Gmaila</a>') +
      '<button class="btn" id="kopiuj-tresc">Kopiuj treść</button><button class="btn" id="kopiuj-temat">Kopiuj temat</button></div></div>';
  }

  function render(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    if (!turnieje.length) {
      root.innerHTML = u.bezTurnieju();
      return;
    }

    const t = s.znajdz('turnieje', aktywny());
    /* turniej dodany przed chwilą dostaje gotową ścieżkę na start; zapis sam odrysuje ekran */
    if (t && !t.sciezka && s.wgrajSciezki()) return;

    const bezMaila = zespoly().filter((z) => !maMail(z));
    const poTurnieju = !!t.dataOd && u.doDni(t.dataDo || t.dataOd) < 0;
    const kroki = krokiTypu(), wydarzenia = PC.maile.wydarzenia(t);
    const inne = turnieje.filter((x) => x.id !== t.id && s.stan().kroki.some((k) =>
      k.turniejId === x.id && wTypie(k) && PC.maile.mail(k)));

    /* same maile według daty; bez daty na końcu, w kolejności swoich wydarzeń */
    const nrWyd = (id) => wydarzenia.findIndex((w) => w.id === id);
    const os = kroki.map((k) => ({
        data: PC.maile.dataKroku(t, k), wyd: nrWyd(PC.maile.wydarzenieKroku(t, k).id), pora: PC.poczta.godzina(k), dni: Number(k.dni || 0),
        html: () => krokHTML(t, k, poTurnieju)
      }))
      .sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999') ||
        (a.data ? a.pora.localeCompare(b.pora)
          : a.wyd - b.wyd || b.dni - a.dni));

    root.innerHTML = (typWybrany !== 'Sponsorzy' && bezMaila.length
        ? '<div class="male przygaszone" style="margin:0 0 12px">' + bezMaila.length + ' ' +
          u.odmiana(bezMaila.length, 'zespół nie ma', 'zespoły nie mają', 'zespołów nie ma') + ' adresu e-mail.</div>'
        : '') +
      '<div class="karta"><div class="karta__naglowek"><h2>Ścieżka mailowa</h2>' +
      '<div class="przelacznik">' + [''].concat(typy()).map((x) =>
        '<button data-typ="' + u.esc(x) + '" class="' + (typWybrany === x ? 'is-aktywny' : '') + '">' + u.esc(x || 'Wszystkie') + '</button>').join('') + '</div>' +
      '<button class="btn btn--maly" id="sc-typ">+ Typ</button>' +
      (wlasneTypy().some((x) => x.nazwa === typWybrany) ? '<button class="ikonka" id="sc-typ-zmien" title="Adresy i nazwa typu">✎</button>' : '') +
      (kroki.length ? u.znacznik(kroki.filter((k) => k.wyslano).length + ' / ' + kroki.length,
        kroki.every((k) => k.wyslano) ? 'zielony' : 'neutralny') : '') +
      '<span class="rozpychacz"></span>' +
      '<select class="sc-start" id="sc-start" aria-label="Zacznij od"><option value="">Zacznij od…</option>' +
      opcja('pusta', 'Pusta ścieżka') + opcja('gotowa', 'Gotowa ścieżka') +
      inne.map((x) => opcja(x.id, 'Ścieżka z: ' + u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa)).join('') + '</select>' +
      '<button class="btn' + (linkiOtwarte ? ' is-aktywny' : '') + '" id="sc-linki" aria-expanded="' + linkiOtwarte + '">Linki</button>' +
      '<button class="btn' + (wydOtwarte ? ' is-aktywny' : '') + '" id="sc-wydarzenie" aria-expanded="' + wydOtwarte + '">Wydarzenia</button>' +
      '<button class="btn btn--glowny" id="sc-mail">+ Mail</button>' +
      '</div>' + (linkiOtwarte ? linkiHTML(t) : '') + (wydOtwarte ? wydarzeniaHTML(t) : '') + '<div class="sc">' + os.map((x) => x.html()).join('') + '</div></div>';

    podepnij(root);
    if (fokus) {
      const el = root.querySelector('[data-f="' + fokus + '"]');
      fokus = '';
      if (el) { el.focus(); if (el.select && el.type !== 'date' && el.type !== 'time') el.select(); }
    }
  }

  function podepnij(root) {
    const u = U(), s = S();
    const kazdy = (sel, fn) => root.querySelectorAll('[' + sel + ']').forEach((el) => fn(el, el.getAttribute(sel)));
    const jeden = (sel, fn) => { const el = root.querySelector(sel); if (el) el.onclick = fn; };

    kazdy('data-typ', (el, typ) => { el.onclick = () => { typWybrany = typ; otwarty = ''; render(root); }; });
    jeden('#sc-typ', () => typFormularz(''));
    jeden('#sc-typ-zmien', () => typFormularz(typWybrany));
    root.querySelector('#sc-start').onchange = (e) => { const v = e.target.value; e.target.value = ''; if (v) zacznijOd(v); };
    jeden('#sc-lista', (e) => dolaczListe(s.znajdz('kroki', otwarty), e.currentTarget));
    jeden('#sc-zaproszenie', (e) => dolaczZaproszenie(s.znajdz('kroki', otwarty), e.currentTarget));
    jeden('#sc-linki', () => { linkiOtwarte = !linkiOtwarte; render(root); });
    kazdy('data-link', (el, pole) => { el.onchange = () => s.aktualizuj('turnieje', aktywny(), { [pole]: el.value.trim() }); });
    jeden('#sc-wydarzenie', () => { wydOtwarte = !wydOtwarte; if (wydOtwarte && !(s.znajdz('turnieje', aktywny()).wydarzenia || []).length) dodajWydarzenie(); else render(root); });
    jeden('#sc-wyd-dodaj', dodajWydarzenie);
    jeden('#sc-mail', () => dodajMail('turniej', 7));

    kazdy('data-wyd-nazwa', (el, id) => { el.onchange = () => zmienWydarzenie(id, { nazwa: el.value.trim() }); });
    kazdy('data-wyd-data', (el, id) => {
      /* przy wpisywaniu roku z klawiatury pole przechodzi przez 0002, 0020... */
      el.onchange = () => { if (!el.value || el.value >= '2000') zmienWydarzenie(id, { data: el.value }); };
    });
    kazdy('data-wyd-usun', (el, id) => { el.onclick = () => usunWydarzenie(id); });

    kazdy('data-krok', (el, id) => {
      el.onchange = () => {
        const konto = PC.poczta.stan();
        if (el.checked || !konto || !konto.wyslane[id]) { zmienKrok(id, { wyslano: el.checked, dataWyslania: el.checked ? u.iso(new Date()) : '' }); return; }
        el.checked = true;
        u.potwierdz('Wysłać tego maila jeszcze raz?', 'Po odznaczeniu mail może pójść ponownie do wszystkich odbiorców.', () =>
          PC.poczta.zapomnij(id).then(() => s.aktualizuj('kroki', id, { wyslano: false, dataWyslania: '', auto: false })).catch((e) => u.toast(e.message, 'blad')), 'Odznacz');
      };
    });

    kazdy('data-sc', (el, pole) => {
      const id = el.getAttribute('data-id'), k = s.znajdz('kroki', id);
      el.onchange = () => {
        const n = Number(k.dni || 0);
        if (pole === 'dni') {
          const ile = Math.max(0, Math.min(730, Math.round(Number(el.value) || 0)));
          zmienKrok(id, { dni: n < 0 ? -ile : ile });
        } else if (pole === 'kiedy') {
          const ile = Math.abs(n) || 1;
          if (n === 0 && el.value !== 'wdniu') fokus = 'dni-' + id;
          zmienKrok(id, { dni: el.value === 'wdniu' ? 0 : (el.value === 'po' ? -ile : ile) });
        } else if (pole === 'kotwica') {
          const i = el.value.indexOf('|'), dokad = el.value.slice(0, i), inny = dokad !== k.turniejId;
          if (inny) { otwarty = ''; u.toast('Mail przypięty do: ' + s.znajdz('turnieje', dokad).nazwa + '.'); }
          /* w innej edycji są inne zespoły, więc automat i ręczny wybór odbiorców zaczynają się od nowa */
          zmienKrok(id, Object.assign({ turniejId: dokad, kotwica: el.value.slice(i + 1) }, inny ? { auto: false, bez: [], wybrani: [] } : {}));
        } else if (pole === 'typ') {
          zmienKrok(id, { typ: el.value, grupa: '', bez: [], wybrani: [], auto: false });
        } else if (pole === 'szablonId') {
          const m = PC.maile.mail(s.znajdz('kroki', id)), nowy = el.value;
          const wstaw = () => {
            otwarty = id;
            /* własny mail startuje od treści, która już tu była */
            zmienKrok(id, nowy === PC.maile.WLASNY ? { szablonId: nowy, nazwa: '', temat: m.temat, tresc: m.tresc } : { szablonId: nowy, nazwa: '', temat: null, tresc: null, grupa: '' });
          };
          const napisany = m.wlasny ? !!(k.nazwa || k.temat) : m.zmieniony;
          if (napisany && nowy !== PC.maile.WLASNY) {
            el.value = k.szablonId;
            u.potwierdz('Zmienić mail?', 'Twoja treść w tym kroku zniknie.', wstaw, 'Zmień');
          } else wstaw();
        } else zmienKrok(id, { [pole]: el.value });
      };
    });

    kazdy('data-sc-otworz', (el, id) => { el.onclick = () => { otwarty = otwarty === id ? '' : id; listaOtwarta = false; render(root); }; });
    kazdy('data-sc-auto', (el, id) => {
      el.onchange = () => {
        const k = s.znajdz('kroki', id), konto = PC.poczta.stan(), P = PC.poczta;
        if (k.auto) { zmienKrok(id, { auto: false }); return; }
        if (!konto || !konto.polaczone) { el.checked = false; u.toast('Najpierw połącz Gmaila w Ustawieniach.', 'blad'); return; }
        if (k.wyslano) { el.checked = false; u.toast('Ten mail jest już wysłany.', 'blad'); return; }
        if (!P.kiedy(k)) { el.checked = false; u.toast('Najpierw ustaw datę wydarzenia.', 'blad'); return; }
        if (P.kiedy(k) * 1000 <= Date.now()) { el.checked = false; u.toast('Ten termin już minął. Wyślij maila guzikiem albo zmień dzień.', 'blad'); return; }
        zmienKrok(id, { auto: true, pora: P.godzina(k) || '09:00' });
      };
    });
    kazdy('data-sc-usun', (el, id) => {
      el.onclick = () => {
        const k = s.znajdz('kroki', id), m = PC.maile.mail(k);
        const usun = () => { s.usun('kroki', id); u.toast('Mail usunięty ze ścieżki.'); };
        if (m.zmieniony || k.nazwa || (m.wlasny && k.temat)) u.potwierdz('Usunąć ten mail?', 'Zniknie razem z treścią, którą tu wpisałeś.', usun);
        else usun();
      };
    });

    /* przeciągnięcie na inny mail: krok przejmuje jego dzień */
    kazdy('data-sc-uchwyt', (el, id) => {
      const wiersz = el.closest('.sc__krok');
      el.ondragstart = (e) => {
        niesiony = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id);
        e.dataTransfer.setDragImage(wiersz, 20, 20); wiersz.classList.add('is-ciagniete');
      };
      el.ondragend = () => { niesiony = ''; wiersz.classList.remove('is-ciagniete'); };
    });
    kazdy('data-sc-cel', (el, cel) => {
      el.ondragover = (e) => { if (niesiony && el.getAttribute('data-krok-id') !== niesiony) { e.preventDefault(); el.classList.add('is-cel'); } };
      el.ondragleave = (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('is-cel'); };
      el.ondrop = (e) => {
        if (!niesiony) return;
        e.preventDefault();
        const id = niesiony, i = cel.lastIndexOf('|');
        niesiony = ''; wcisniety = false;
        zmienKrok(id, { kotwica: cel.slice(0, i), dni: Number(cel.slice(i + 1)) });
      };
    });

    /* treść otwartego maila */
    const k = otwarty && s.znajdz('kroki', otwarty);
    if (!k) return;
    const teraz = () => s.znajdz('kroki', k.id);     /* tekst mógł się zmienić od narysowania ekranu */
    jeden('#kopiuj-temat', () => u.kopiuj(wypelnij(PC.maile.mail(teraz()).temat, k.turniejId), 'Temat w schowku.'));
    jeden('#kopiuj-tresc', () => u.kopiuj(wypelnij(PC.maile.mail(teraz()).tresc, k.turniejId), 'Treść w schowku.'));
    jeden('#sc-lista', () => { listaOtwarta = !listaOtwarta; render(root); });
    jeden('#kopiuj-adresy', () => u.kopiuj(PC.poczta.odbiorcy(k).filter((x) => x.jest).map((x) => x.adres).join(', '), 'Adresy w schowku. Wklej w pole UDW, nie w DO.'));
    jeden('#sc-wyslij', () => PC.poczta.wyslij(teraz()));
    jeden('#sc-domnie', (e) => { const b = e.target; b.disabled = true; PC.poczta.doMnie(teraz()).then(() => { b.disabled = false; }); });
    const grupa = root.querySelector('#sc-grupa');
    if (grupa) grupa.onchange = () => { listaOtwarta = listaOtwarta || grupa.value === 'wybrani'; zmienKrok(k.id, { grupa: grupa.value, bez: [], wybrani: [] }); };
    kazdy('data-odb', (el, adres) => {
      el.onchange = () => {
        const wybrani = PC.poczta.grupa(k) === 'wybrani', pole = wybrani ? 'wybrani' : 'bez', reszta = (k[pole] || []).filter((a) => a !== adres);
        zmienKrok(k.id, { [pole]: el.checked === wybrani ? reszta.concat(adres) : reszta });
      };
    });
    const plik = root.querySelector('#sc-plik');
    if (plik) plik.onchange = () => Array.from(plik.files).reduce((a, p) => a.then(() => PC.poczta.dodajPlik(k, p)), Promise.resolve()).catch((e) => u.toast(e.message, 'blad'));
    kazdy('data-plik-usun', (el, id) => { el.onclick = () => PC.poczta.usunPlik(k, id); });
    jeden('#sc-wzor', () => s.aktualizuj('kroki', k.id, { temat: null, tresc: null }));

    const poleAi = root.querySelector('#sc-ai');
    poleAi.oninput = () => { ai[k.id] = Object.assign({}, ai[k.id], { polecenie: poleAi.value }); };
    poleAi.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); napiszAi(teraz()); } };
    jeden('#sc-ai-pisz', () => napiszAi(teraz()));
    jeden('#sc-ai-cofnij', () => { const przed = ai[k.id].przed; ai[k.id].przed = null; zmienKrok(k.id, przed); });

    let miejsce = null;       /* ostatnie miejsce kursora: tam wchodzą wstawiane dane */
    const zapamietaj = (el) => {
      const w = window.getSelection();
      if (w.rangeCount && el.contains(w.getRangeAt(0).commonAncestorContainer)) miejsce = { el: el, zakres: w.getRangeAt(0).cloneRange() };
    };
    kazdy('data-tr', (el, pole) => {
      el.oninput = () => {
        const tekst = zPisania(el).replace(/\u00a0/g, ' ').replace(/\s+$/, '');
        if (!tekst && el.childNodes.length) el.innerHTML = '';
        el.querySelectorAll('.sc__pole').forEach((x) => { if (x.innerText.indexOf(x.dataset.wartosc) < 0) x.classList.add('is-tekst'); });
        s.aktualizujCicho('kroki', k.id, { [pole]: pole === 'temat' ? tekst.replace(/\s*\n\s*/g, ' ') : tekst });
        czeka = true;      /* po wyjściu z pola odświeża się reszta ekranu */
        zapamietaj(el);
      };
      if (pole === 'temat') el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); root.querySelector('[data-tr="tresc"]').focus(); } };
      el.onkeyup = el.onmouseup = () => zapamietaj(el);
      el.onblur = () => { zapamietaj(el); setTimeout(() => { if (czeka) odrysuj(); }, 0); };
    });
    const wstaw = root.querySelector('#sc-wstaw');
    wstaw.onchange = () => {
      const tresc = root.querySelector('[data-tr="tresc"]'), gdzie = miejsce ? miejsce.el : tresc;
      let zakres = miejsce && miejsce.zakres;
      if (!zakres) { zakres = document.createRange(); zakres.selectNodeContents(gdzie); zakres.collapse(false); }
      const p = document.createElement('div');
      p.innerHTML = poleHTML(wstaw.value, k.turniejId);
      const pole = p.firstChild, w = window.getSelection();
      zakres.deleteContents(); zakres.insertNode(pole);
      /* kursor stoi za wstawką; w środku innej wstawki nowa staje obok */
      const w2 = pole.parentElement.closest('.sc__pole');
      if (w2) w2.after(pole);
      gdzie.focus(); zakres.setStartAfter(pole); zakres.collapse(true); w.removeAllRanges(); w.addRange(zakres);
      wstaw.value = ''; gdzie.oninput();
    };
  }

  return {
    tytul: 'Mailing',
    podtytul: 'Maile w dniach, które ustawiasz',
    render, wypelnij, odrysuj, zPisania
  };
})();

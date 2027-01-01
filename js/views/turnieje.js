/* Widok: Turnieje - kalendarz cyklu, obsada, checklista każdej edycji. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.turnieje = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  /* ---------- turniej jako strona ----------
     Układ: js/wniosek.js: po lewej spis części z postępem, po prawej pola.
     Każde pole zapisuje się po wyjściu z niego. Z tych danych korzystają zakładki przygotowania i obsługi. */

  const NOWY = 'nowy';
  let miejscePodgladu = 0;
  let szkic = null;      // nowy turniej, dopóki nie ma nazwy i pierwszego dnia

  function pola(t) {
    return {
      termin: [
        { nazwa: 'nazwa', etykieta: 'Nazwa turnieju', wymagane: true, szer: 'pelna' },
        { nazwa: 'dataOd', etykieta: 'Pierwszy dzień', typ: 'date', wymagane: true },
        { nazwa: 'dni', etykieta: 'Ile dni trwa turniej', typ: 'select', wymagane: true, opcje: (t.dataOd || t.dni ? [] : [{ wartosc: '', tekst: 'wybierz' }]).concat(PC.dni.opcje(t.dataOd ? PC.dni.ile(t) : 0)) },
        { nazwa: 'miejsce', etykieta: 'Miejsce', placeholder: 'obiekt, miejscowość' },
        { nazwa: 'edycjaNr', etykieta: 'Numer edycji', placeholder: 'np. 58' }
      ],
      zapisy: [
        { nazwa: 'rocznik', etykieta: 'Rocznik', placeholder: 'np. 2016' },
        { nazwa: 'kategoria', etykieta: 'Kategoria', typ: 'select', opcje: ['Chłopcy', 'Dziewczęta', 'Mieszany'] },
        { nazwa: 'format', etykieta: 'Format gry', typ: 'select', opcje: ['6v6', '7v7', '9v9', '11v11', 'inny'] },
        { nazwa: 'limit', etykieta: 'Limit zespołów', typ: 'number', min: 0 },
        { nazwa: 'statusZapisow', etykieta: 'Status zapisów', typ: 'select', opcje: PC.seed.STATUSY_ZAPISOW }
      ]
    };
  }

  function szczegoly(id) { location.hash = '#/turnieje?id=' + encodeURIComponent(id); }
  function nowy() { szkic = null; miejscePodgladu = 0; szczegoly(NOWY); }

  function sekcje(t, id) {
    const pl = pola(t);
    if (t.dataOd && id !== NOWY) t = Object.assign({}, t, { dni: PC.dni.ile(t) });      /* liczba dni wynika z zapisanych dat */
    const pelne = (f) => !(t[f.nazwa] === undefined || t[f.nazwa] === null || String(t[f.nazwa]).trim() === '');
    const zPol = (klucz, tytul) => ({ id: klucz, tytul: tytul, jest: pl[klucz].filter(pelne).length, z: pl[klucz].length,
      html: () => '<div class="siatka-pol">' + pl[klucz].map((f) => U().poleHTML(f, t)).join('') + '</div>' });
    const l = [zPol('termin', 'Termin i miejsce'), zPol('zapisy', 'Kategoria i zapisy')];
    l.push(
      Object.assign({ id: 'strony', tytul: 'Zaproszenie' }, PC.widoki.zaproszenie.gotowe(id === NOWY ? t : S().znajdz('turnieje', id)), { html: () => '<div id="tz-strony"></div>' }),
      { id: 'zaproszenie', tytul: 'Podgląd zaproszenia', bezSpisu: true, html: () => '<div class="wn__przyciski"><button class="btn btn--maly" id="zaproszenie-canva">Otwórz w Canvie</button><button class="btn btn--maly" id="zaproszenie-pdf">Pobierz PDF</button><span class="male" id="tz-luki" style="align-self:center"></span></div><div class="pk__okno tz-podglad" id="tz-podglad"></div>' });
    if (id !== NOWY) {
      const zesp = zespoly(id), zad = zadania(id);
      l.push({ id: 'zespoly', tytul: 'Zespoły', bezSpisu: true, jest: zesp.length, z: Number(t.limit) || 0, html: () => zespolyHTML(t, id, zesp) },
        { id: 'zadania', tytul: 'Zadania', jest: zad.filter((z) => z.zrobione).length, z: zad.length, html: () => '<div id="tz-zadania">' + zadaniaHTML(zad) + '</div>' });
    }
    return l;
  }

  function zespoly(id) { return S().zespolyTurnieju(id).filter((z) => z.status !== 'Rezygnacja'); }
  function zadania(id) { return S().poKolei(S().stan().zadania.filter((z) => z.turniejId === id)); }

  function zespolyHTML(t, id, zesp) {
    const u = U(), b = S().bilansTurnieju(id);
    if (!zesp.length) return '<button class="btn btn--glowny" id="dodaj-zespol">+ Dodaj zespół</button>';
    const rezygnacje = S().zespolyTurnieju(id).length - zesp.length;
    const suma = (pole) => zesp.reduce((a, z) => a + Number(z[pole] || 0), 0);
    const zawodnicy = suma('liczbaZawodnikow'), sztab = suma('liczbaSztabu'), kierowcy = zesp.filter((z) => z.kierowca).length;
    const grupuj = (pole) => {
      const mapa = {};
      zesp.forEach((z) => { const k = z[pole] || 'Do ustalenia'; mapa[k] = (mapa[k] || 0) + 1; });
      return Object.keys(mapa).sort((a, x) => mapa[x] - mapa[a])
        .map((k) => '<span class="podsumowanie__poz">' + u.esc(k) + ' <strong>' + mapa[k] + '</strong></span>').join('');
    };
    return '<div class="kafelki">' +
      kaf('Zespoły', zesp.length + (t.limit ? ' / ' + t.limit : ''), zesp.filter((z) => z.status === 'Potwierdzony').length + ' potwierdzonych' +
        (rezygnacje ? ', ' + rezygnacje + ' rezygnacji' : ''), 'zloty') +
      kaf('Ludzie', zawodnicy + sztab, zawodnicy + ' zawodników, ' + sztab + ' sztabu, ' + kierowcy + ' kierowców', 'zloty') +
      kaf('Wpłacono', u.zl(b.wplacono), b.brakuje > 0 ? 'brakuje ' + u.zl(b.brakuje) : 'wpłaty domknięte', b.brakuje > 0 ? 'bursztyn' : 'zielony') + '</div>' +
      '<div class="podsumowanie">' +
      '<div><div class="para__etykieta">Zakwaterowanie</div><div class="podsumowanie__lista">' + grupuj('nocleg') + '</div></div>' +
      '<div><div class="para__etykieta">Udział</div><div class="podsumowanie__lista">' + grupuj('przyjazd') + '</div></div></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr><th>Klub</th><th>Udział</th><th class="num">Zaliczka</th><th>Zakwaterowanie</th>' +
      '<th class="num">Zaw.</th><th class="num">Sztab</th><th>Kier.</th></tr></thead><tbody>' +
      zesp.slice().sort((x, y) => String(x.klub).localeCompare(String(y.klub), 'pl')).map((z) =>
        '<tr><td class="mocne">' + u.esc(z.klub) + '</td><td class="male">' + u.esc(z.przyjazd || '—') + '</td>' +
        '<td class="num">' + PC.widoki.zespoly.wplataZnacznik(z) + '</td><td class="male">' + u.esc(z.nocleg || '—') + '</td>' +
        '<td class="num">' + (z.liczbaZawodnikow || '—') + '</td><td class="num">' + (z.liczbaSztabu || '—') + '</td>' +
        '<td>' + (z.kierowca ? '✓' : '') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="wn__przyciski"><button class="btn btn--maly" id="dodaj-zespol">+ Dodaj zespół</button>' +
      '<button class="btn btn--maly" id="csv-zespoly">Pobierz listę CSV</button></div>';
  }

  function zadaniaHTML(lista) {
    const u = U();
    return '<ul class="lista-prosta tz-zad">' + lista.map((z) => {
      const d = u.doDni(z.termin), nazwa = u.esc(z.tytul || 'nowe zadanie');
      const kolor = z.zrobione || S().poTurnieju(z) || d === null ? 'neutralny' : d < 0 ? 'czerwony' : d <= 3 ? 'bursztyn' : 'neutralny';
      return '<li data-zad="' + z.id + '" class="' + (z.zrobione ? 'zadanie--zrobione' : S().poTerminie(z) && !S().poTurnieju(z) ? 'zadanie--zalegle' : '') + '">' +
        '<input type="checkbox" class="zadanie-check"' + (z.zrobione ? ' checked' : '') + ' aria-label="Zrobione: ' + nazwa + '">' +
        '<textarea class="tz-zad__tytul" rows="1" placeholder="co do zrobienia" aria-label="Treść zadania">' + u.esc(z.tytul) + '</textarea>' +
        '<span class="tz-zad__data" title="Zmień termin"><span>' + (z.termin ? u.fmtData(z.termin) : 'bez terminu') + '</span><input type="date" value="' + u.esc(z.termin || '') + '" aria-label="Termin: ' + nazwa + '"></span>' +
        '<span class="tz-zad__ile">' + (z.termin ? u.znacznik(u.wzglednie(z.termin), kolor) : '') + '</span>' +
        '<button class="ikonka" data-zad-usun title="Usuń zadanie" aria-label="Usuń zadanie: ' + nazwa + '">✕</button></li>';
    }).join('') + '</ul><div class="wn__przyciski"><button class="btn btn--maly" id="tz-zad-nowe">+ Zadanie</button></div>';
  }

  /* Zadanie poprawia się w wierszu: treść, termin i ✕. Po zmianie rysuje się sama lista, reszta strony zostaje. */
  function podepnijZadania(root, id) {
    const u = U(), s = S(), box = root.querySelector('#tz-zadania');
    if (!box) return;
    const po = () => { box.innerHTML = zadaniaHTML(zadania(id)); podepnijZadania(root, id); PC.wniosek.odswiez(root); PC.odswiezMenu(); };
    const usun = (zid) => { s.usunCicho('zadania', zid); po(); };
    box.querySelectorAll('li[data-zad]').forEach((li) => {
      const zid = li.getAttribute('data-zad'), z = s.znajdz('zadania', zid), tytul = li.querySelector('textarea'), data = li.querySelector('[type=date]');
      const wys = () => { tytul.style.height = 'auto'; tytul.style.height = tytul.scrollHeight + 'px'; };
      wys(); tytul.oninput = wys;
      tytul.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); tytul.blur(); } };
      tytul.onblur = () => {
        const w = tytul.value.replace(/\s+/g, ' ').trim();
        if (w) { if (w !== z.tytul) s.aktualizujCicho('zadania', zid, { tytul: w }); } else if (z.tytul) { tytul.value = z.tytul; wys(); } else setTimeout(() => { if (s.znajdz('zadania', zid) && !z.tytul && !li.contains(document.activeElement)) usun(zid); }, 200);
      };
      li.querySelector('.zadanie-check').onchange = (e) => { s.aktualizujCicho('zadania', zid, { zrobione: e.target.checked, status: e.target.checked ? 'Zrobione' : 'Do zrobienia' }); po(); };
      data.onclick = () => { try { data.showPicker(); } catch (e) { /* starsza przeglądarka: zostaje wpisanie z klawiatury */ } };
      /* data wpisywana z klawiatury zmienia się po każdej cyfrze, więc lista układa się dopiero po wyjściu z pola */
      let stara = data.value;
      data.onchange = () => { const w = data.value; if (w && w < '2000') return; s.aktualizujCicho('zadania', zid, { termin: w }); li.querySelector('.tz-zad__data > span').textContent = w ? u.fmtData(w) : 'bez terminu'; };
      data.onblur = () => { if (data.value !== stara && (!data.value || data.value >= '2000')) { stara = data.value; setTimeout(() => { if (document.body.contains(li)) po(); }, 200); } };
      li.querySelector('[data-zad-usun]').onclick = () => { if (!z.tytul) { usun(zid); return; } u.potwierdz('Usunąć zadanie?', '„' + z.tytul + '” zniknie z tego turnieju.', () => usun(zid)); };
    });
    box.querySelector('#tz-zad-nowe').onclick = () => {
      const n = { id: u.uid('zad'), tytul: '', termin: '', turniejId: id, kategoria: '', priorytet: 'Zwykły', status: 'Do zrobienia', zrobione: false, notatki: '' };
      s.dodajCicho('zadania', n); po();
      const el = root.querySelector('li[data-zad="' + n.id + '"] textarea'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    };
  }

  function strona(root, id) {
    const u = U(), s = S();
    if (id === NOWY && !szkic) szkic = { typ: 'Nasz cykl', kategoria: 'Chłopcy', format: '7v7', statusZapisow: 'Zapisy otwarte', zaproszenie: {},
      miejsce: String((s.stan().profil || {}).obiektySportowe || '').split('\n')[0].trim() };
    const t = id === NOWY ? szkic : s.znajdz('turnieje', id);
    if (!t) { location.replace('#/turnieje'); return; }

    const dni = t.dataOd ? u.doDni(t.dataOd) : -1;
    PC.wniosek.rysuj(root, {
      powrot: { adres: '#/turnieje', nazwa: 'Turnieje' },
      tytul: () => t.nazwa || 'Nowy turniej',
      dopisek: t.dataOd ? u.esc(u.fmtZakres(t.dataOd, t.dataDo)) + (dni >= 0 ? ' · ' + u.wzglednie(t.dataOd) : '') : '',
      akcje: id === NOWY ? '' : '<button class="btn btn--maly" id="plakat-turniej">Plakat na zapisy</button><button class="btn btn--maly" id="druk-turniej">Drukuj</button>' + PC.util.guzikPDF('druk-turniej', 'btn--maly') + '<button class="btn btn--maly btn--gro" id="usun-turniej">Usuń</button>',
      obok: 'zaproszenie',
      dzialy: () => { const g = PC.gotowosc.dla(id === NOWY ? Object.assign({}, t, { id: '' }) : s.znajdz('turnieje', id));
        return PC.dzialyTurnieju.map((d) => ({ tytul: d.tytul, dopisek: PC.gotowosc.procent(d.pozycje.map((p) => g[p.klucz])) + '%',
          pozycje: d.pozycje.filter((p) => p.klucz !== 'zaproszenie').map((p) => Object.assign({ id: p.klucz, tytul: p.etykieta }, g[p.klucz])) })); },
      /* zakładki pokazują aktywny turniej, więc przejście stąd ustawia właśnie ten */
      idz: (k) => { if (brakuje()) return; s.ustawAktywny(id); location.hash = '#/' + k; },
      sekcje: () => sekcje(t, id)
    });
    const $ = (x) => root.querySelector(x);

    /* przerysowanie nie gubi miejsca na stronie ani tego, co jest właśnie wpisywane */
    const zachowaj = (fn) => {
      const y = window.scrollY, el = document.activeElement, idEl = el && root.contains(el) ? el.id : '', w = el && el.value;
      fn();
      window.scrollTo(0, y);
      const n = idEl && document.getElementById(idEl);
      if (n) { n.focus({ preventScroll: true }); if (w !== undefined && n.type !== 'checkbox') n.value = w; }
    };

    /* zaproszenie rysuje się z tego, co stoi w polach, także przed zapisem, i pokazuje stronę, na której widać zmianę */
    const Z = PC.widoki.zaproszenie;
    const zPol = () => {
      const tt = Object.assign({}, id === NOWY ? t : s.znajdz('turnieje', id));
      root.querySelectorAll('.siatka-pol [name]').forEach((el) => { tt[el.name] = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value.trim(); });
      tt.dni = Number(tt.dni) || null; tt.dataDo = tt.dataOd ? u.przesun(tt.dataOd, (tt.dni || 1) - 1) : '';
      return tt;
    };
    const listaStron = () => { const box = $('#tz-strony'); if (box && Z.lista) Z.lista(box, zPol, (przewin) => { podglad(null, przewin); PC.wniosek.odswiez(root); }); };
    const podglad = (pole, doStrony) => {
      const okno = $('#tz-podglad'), tt = zPol();
      if (!okno || !Z.lista) return;
      const y = okno.scrollTop, n = Z.ileLuk(tt);
      $('#tz-luki').textContent = n ? 'Do uzupełnienia: ' + n : '';
      okno.innerHTML = PC.dokument.html(Z.dokument(tt));
      const wybrana = Z.otwarta(), strony = Array.from(okno.querySelectorAll('.sl[data-dok]'));
      const str = doStrony ? strony.find((h) => h.getAttribute('data-dok') === wybrana) : pole && strony.find((h) => h.getAttribute('data-dok') === (pole === 'nazwa' ? 'okladka' : 'info'));
      okno.scrollTop = str ? str.offsetTop - 14 : pole === undefined ? miejscePodgladu : y;
      strony.forEach((h) => { const dok = h.getAttribute('data-dok');
        h.classList.toggle('is-wybrany', dok === wybrana);
        h.onclick = () => { Z.otworz(dok); listaStron(); podglad(null);
          const b = $('#tz-strony .wb__blok--otwarty'); if (b) b.scrollIntoView({ block: 'center' }); }; });
      okno.onscroll = () => { miejscePodgladu = okno.scrollTop; };
    };
    let czeka = 0;
    root.querySelectorAll('.siatka-pol [name]').forEach((el) => el.addEventListener('input', () => { clearTimeout(czeka); czeka = setTimeout(() => { listaStron(); podglad(el.name); }, 120); }));

    const poleDef = {};
    Object.values(pola(t)).forEach((l) => l.forEach((f) => { poleDef[f.nazwa] = f; }));
    root.querySelectorAll('.siatka-pol [name]').forEach((el) => {
      const k = el.name, f = poleDef[k];
      el.onchange = () => {
        if (f.typ === 'number' && !el.checkValidity()) { el.reportValidity(); return; }
        const w = k === 'dni' ? Number(el.value) || null : f.typ === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
        if (f.wymagane && !w && t[k]) { if (f.typ !== 'date') el.value = t[k]; return; }
        if (id === NOWY) {
          t[k] = w;
          if (t.nazwa && t.dataOd && t.dni) {
            const dane = Object.assign(szkic, { dataDo: u.przesun(t.dataOd, t.dni - 1) });
            szkic = null;
            const n = s.dodaj('turnieje', dane);
            s.ustawAktywny(n.id);
            u.toast('Turniej dodany.');
            location.replace('#/turnieje?id=' + n.id);
            return;
          }
          if (k === 'typ') { zachowaj(() => strona(root, id)); return; }
        } else if (k === 'typ') {
          zachowaj(() => s.aktualizuj('turnieje', id, { typ: w }));
          return;
        } else if (k === 'dni' || k === 'dataOd') {
          /* ostatni dzień idzie za pierwszym, a maile, posty i zadania za liczbą dni */
          const stary = Object.assign({}, t), n = k === 'dni' ? w : PC.dni.ile(t), od = k === 'dataOd' ? w : t.dataOd;
          const zmien = () => s.zmien((db) => {
            const x = db.turnieje.find((y) => y.id === id);
            Object.assign(x, { dataOd: od, dataDo: u.przesun(od, n - 1), dni: n });
            PC.dni.przestaw(db, stary, x);
          });
          if (k === 'dni') { zachowaj(zmien); return; }
          s.aktualizujCicho('turnieje', id, { dataOd: od, dataDo: u.przesun(od, n - 1), dni: n });
          PC.odswiezMenu();
        } else {
          s.aktualizujCicho('turnieje', id, { [k]: w });
          PC.odswiezMenu();
        }
        PC.wniosek.odswiez(root);
      };
      /* data przesuwa zadania, więc po wyjściu z pola strona liczy się od nowa; zwłoka daje dokończyć kliknięcie obok */
      if (f.typ === 'date') el.onblur = () => {
        if (id === NOWY) return;
        if (f.wymagane && !el.value) el.value = t[k];
        if (t.checklistaZalozona !== t.dataOd) setTimeout(() => { if (document.body.contains(el)) zachowaj(() => s.zmien(() => {})); }, 250);
      };
    });

    /* zaproszenie powstaje z zapisanego turnieju, a ten zapisuje się po wpisaniu nazwy i pierwszego dnia */
    const brakuje = () => {
      if (id !== NOWY) return false;
      const f = pola(t).termin.find((x) => x.wymagane && !t[x.nazwa]);
      if (!f) return false;
      u.toast('Najpierw wpisz: ' + f.etykieta.toLowerCase() + '.', 'blad');
      const el = $('[name="' + f.nazwa + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
      return true;
    };
    const klik = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
    klik('#plakat-turniej', () => { if (brakuje()) return; s.ustawAktywny(id); location.hash = '#/social?plakat=1'; });
    klik('#druk-turniej', () => PC.util.druk());
    klik('#usun-turniej', () => u.potwierdz('Usunąć na stałe?', 'Usunięte zostaną też zespoły i zadania przypisane do tego turnieju.', () => {
      location.hash = '#/turnieje';
      s.usun('turnieje', id);
      u.toast('Turniej usunięty razem z jego zespołami i zadaniami.');
    }));
    listaStron(); podglad();
    const wydaj = (co) => (e) => {
      if (brakuje()) return;
      const tt = s.znajdz('turnieje', id), n = Z.ileLuk(tt), luki = () => { if (n) u.toast('W zaproszeniu zostały miejsca do uzupełnienia: ' + n + '.'); };
      if (co === 'canva') { luki(); PC.dokument.doCanvy(Z.dokument(tt), Z.nazwa(tt), e.currentTarget, Z.szablon(tt)); } else PC.dokument.pobierz(Z.dokument(tt), Z.nazwa(tt)).then(luki);
    };
    klik('#zaproszenie-pdf', wydaj('pdf'));
    klik('#zaproszenie-canva', wydaj('canva'));
    klik('#dodaj-zespol', () => PC.widoki.zespoly.nowy(id));
    klik('#csv-zespoly', () => PC.widoki.zespoly.eksportCSV(zespoly(id), t.nazwa));
    podepnijZadania(root, id);
  }

  function kaf(etykieta, wartosc, opis, kolor) {
    return '<div class="kafelek kafelek--' + kolor + '"><div class="kafelek__etykieta">' + PC.util.esc(etykieta) + '</div>' +
      '<div class="kafelek__wartosc">' + wartosc + '</div>' +
      (opis ? '<div class="kafelek__opis">' + PC.util.esc(opis) + '</div>' : '') + '</div>';
  }

  /* ---------- lista ---------- */

  function render(root, params) {
    if (params && params.id) { strona(root, params.id); return; }
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();

    let html = '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowy-turniej">+ Nowy turniej</button>' +
      '<label class="male" style="display:flex;align-items:center;gap:6px;margin-left:8px">' +
      '<input type="checkbox" id="pokaz-minione"> pokaż zakończone</label>' +
      '<span class="rozpychacz"></span>' +
      '<span class="male">' + turnieje.length + ' ' + u.odmiana(turnieje.length, 'edycja', 'edycje', 'edycji') + ' w bazie</span>' +
      '</div>';

    html += '<div class="siatka-turniejow" id="lista-turniejow"></div>';
    root.innerHTML = html;

    const lista = root.querySelector('#lista-turniejow');
    const chk = root.querySelector('#pokaz-minione');

    function rysuj() {
      const pokazMinione = chk.checked;
      const widoczne = turnieje.filter((t) => pokazMinione || u.doDni(t.dataDo || t.dataOd) >= 0);
      if (!widoczne.length) {
        lista.innerHTML = u.pusto('Brak turniejów do pokazania.');
        return;
      }
      const aktywnyId = (s.aktywnyTurniej() || {}).id;
      lista.innerHTML = widoczne.map((t) => {
        const b = Object.assign({}, s.bilansTurnieju(t.id));
        if (t.rozegrany) b.zespolow = t.rozegrany;   /* edycja z historii: znamy liczbę drużyn, listy nie ma */
        const minal = u.doDni(t.dataDo || t.dataOd) < 0;
        const zadania = s.stan().zadania.filter((z) => z.turniejId === t.id);
        const zrobione = zadania.filter((z) => z.zrobione).length;
        return '<div class="turniej' + (minal ? ' is-minal' : '') + '" data-turniej="' + t.id + '">' +
          '<div class="turniej__data">' + u.fmtZakres(t.dataOd, t.dataDo).toUpperCase() +
          (minal ? '' : ' &middot; ' + u.wzglednie(t.dataOd)) + '</div>' +
          '<div class="turniej__nazwa">' + u.esc(t.nazwa) + '</div>' +
          '<div class="turniej__meta">' + u.esc(t.miejsce || '') + (t.format ? ' &middot; ' + u.esc(t.format) : '') +
          ' &middot; ' + u.esc(t.kategoria || '') + '</div>' +
          '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">' +
          (t.typ === 'Zlecenie' ? u.znacznik('Zlecenie' + (t.klient ? ': ' + t.klient : ''), 'niebieski') : '') +
          (aktywnyId === t.id ? u.znacznik('Aktywny event', 'zloty') : '') + '</div>' +
          '<div style="margin-top:12px;display:flex;align-items:center;gap:8px">' +
          (t.limit
            ? u.pasek(b.zespolow, t.limit, b.zespolow >= t.limit ? 'zielony' : 'zloty') +
              '<span class="male mocne">' + b.zespolow + '/' + t.limit + '</span>'
            : '<span class="male">' + b.zespolow + ' ' + u.odmiana(b.zespolow, 'zespół', 'zespoły', 'zespołów') + '</span>') +
          '</div>' +
          '<div class="turniej__stopka">' +
          PC.widoki.pulpit.statusZnacznik(t.statusZapisow) +
          '<span class="rozpychacz"></span>' +
          (t.typ === 'Zlecenie'
            ? (Number(t.wynagrodzenie || 0)
              ? '<span class="male">wynagrodzenie ' + u.zl(t.wynagrodzenie) + '</span>'
              : '<span class="male przygaszone">wynagrodzenie do wpisania</span>')
            : b.brakuje > 0
              ? '<span style="color:var(--bursztyn)">brak ' + u.zl(b.brakuje) + '</span>'
              : '<span style="color:var(--zielony)">wpłaty domknięte</span>') +
          '</div>' +
          '<div class="male" style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px"><span>Zadania: ' + zrobione + '/' + zadania.length + '</span>' +
          '<button class="btn btn--maly" data-plakat="' + t.id + '">Plakat na zapisy</button></div>' +
          '</div>';
      }).join('');
      lista.querySelectorAll('[data-plakat]').forEach((el) => {
        el.onclick = (x) => { x.stopPropagation(); s.ustawAktywny(el.getAttribute('data-plakat')); location.hash = '#/social?plakat=1'; };
      });
      lista.querySelectorAll('[data-turniej]').forEach((el) => {
        el.onclick = () => szczegoly(el.getAttribute('data-turniej'));
      });
    }

    /* same zakończone: pokazujemy je od razu, zamiast pustej listy */
    if (turnieje.length && !turnieje.some((t) => u.doDni(t.dataDo || t.dataOd) >= 0)) chk.checked = true;
    chk.onchange = rysuj;
    root.querySelector('#nowy-turniej').onclick = nowy;
    rysuj();
  }

  return {
    tytul: 'Turnieje',
    podtytul: 'Kalendarz cyklu, obsada i zadania',
    render, szczegoly, nowy
  };
})();

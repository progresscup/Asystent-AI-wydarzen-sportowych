/* Widok: Turniej - obsada weekendu i zadania przypisane do konkretnych osób.

   Zadania trafiają do tej samej kolekcji co reszta, więc widać je też w Kalendarzu
   i w Zadaniach. Różnica jest jedna: mają przypisaną osobę. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.turniej = (function () {
  const U = () => PC.util;
  const S = () => PC.store;


  /* ---------- kolejność osób ----------
     Osoby stoją w kolejności, którą sam ustawisz przeciąganiem, a nie alfabetycznie.
     Siatka układa je obok siebie, więc kolejność decyduje też o tym, kto z kim sąsiaduje. */

  function obsadaUlozona() {
    const db = S().stan();
    const bezKolejnosci = db.obsada.filter((o) => o.kolejnosc === undefined);
    if (bezKolejnosci.length) {
      /* pierwszy raz: numerujemy według dotychczasowego układu alfabetycznego */
      S().zmien((baza) => {
        baza.obsada.slice()
          .sort((a, b) => String(a.imie).localeCompare(String(b.imie), 'pl'))
          .forEach((o, i) => {
            const r = baza.obsada.find((x) => x.id === o.id);
            if (r && r.kolejnosc === undefined) r.kolejnosc = (i + 1) * 10;
          });
      });
    }
    return S().stan().obsada.slice()
      .sort((a, b) => Number(a.kolejnosc || 0) - Number(b.kolejnosc || 0));
  }

  function przeniesOsobe(idZrodla, idCelu, zaCelem) {
    if (idZrodla === idCelu) return;
    const kolejka = obsadaUlozona().map((o) => o.id);
    const zi = kolejka.indexOf(idZrodla);
    if (zi === -1) return;
    kolejka.splice(zi, 1);
    let ci = kolejka.indexOf(idCelu);
    if (ci === -1) ci = kolejka.length - 1;
    kolejka.splice(ci + (zaCelem ? 1 : 0), 0, idZrodla);
    S().zmien((db) => {
      kolejka.forEach((id, i) => {
        const o = db.obsada.find((x) => x.id === id);
        if (o) o.kolejnosc = (i + 1) * 10;
      });
    });
  }

  /* Event wybierasz raz, w menu bocznym. Ten ekran tylko go czyta,
     więc wszystkie zakładki realizacji pokazują ten sam weekend. */
  function aktywnyTurniej() {
    const t = S().aktywnyTurniej();
    return t ? t.id : '';
  }

  /* ---------- osoby ---------- */

  /* Imię, rolę i telefon wpisujesz wprost w karcie osoby. Bez okna. */
  function nowaOsoba() {
    const rek = S().dodaj('obsada', { imie: '', rola: '', telefon: '', dostepnosc: '', notatki: '' });
    U().fokusNa('obsada', rek.id, 'imie');
    S().odswiez();
  }

  function usunOsobe(id) {
    const o = S().znajdz('obsada', id);
    if (!o) return;
    const skasuj = () => {
      S().zmien((db) => {
        db.obsada = db.obsada.filter((x) => x.id !== id);
        db.zadania.forEach((z) => { if (z.osobaId === id) z.osobaId = ''; });
        db.zalozenia = db.zalozenia.filter((z) => z.osobaId !== id);
      });
    };
    if (!String(o.imie || '').trim()) { skasuj(); return; }
    U().potwierdz('Usunąć „' + o.imie + '” z obsady?',
      'Zadania tej osoby zostaną w panelu, ale stracą przypisanie. Jej założenia znikną.',
      () => { skasuj(); U().toast('Osoba usunięta. Jej zadania zostały bez przypisania.'); });
  }

  /* ---------- założenia osoby ----------
     Ustalenia, na których ta osoba pracuje: godziny, sprzęt, kto ją zastępuje, co ma
     ze sobą przywieźć. Bez odhaczania - to warunki, nie zadania. Osobne dla każdej edycji,
     bo między weekendami się zmieniają. */

  function zalozeniaOsoby(osobaId) {
    return S().stan().zalozenia
      .filter((z) => z.osobaId === osobaId && z.turniejId === aktywnyTurniej())
      .sort((a, b) => Number(a.kolejnosc || 0) - Number(b.kolejnosc || 0));
  }

  function dopiszZalozenie(osobaId, tekst) {
    const t = String(tekst || '').trim();
    if (!t) return;
    const ost = zalozeniaOsoby(osobaId).slice(-1)[0];
    S().dodaj('zalozenia', {
      osobaId: osobaId, turniejId: aktywnyTurniej(), tekst: t,
      kolejnosc: ost ? Number(ost.kolejnosc || 0) + 10 : 10
    });
  }

  function usunZalozenie(id) {
    const z = S().znajdz('zalozenia', id);
    if (!z) return;
    if (!String(z.tekst || '').trim()) { S().usun('zalozenia', id); return; }
    U().potwierdz('Usunąć to założenie?', '„' + z.tekst + '” zniknie z karty tej osoby.',
      () => { S().usun('zalozenia', id); U().toast('Usunięte.'); });
  }

  /* ---------- zadania osoby ---------- */

  /* Zadanie dopisuje się pustym wierszem w karcie osoby. Godzinę, treść i termin
     wpisujesz na miejscu, przypisanie zmieniasz listą „kto robi". */
  function noweZadanie(osobaId) {
    const u = U(), s = S();
    const t = s.znajdz('turnieje', aktywnyTurniej());
    const rek = s.dodaj('zadania', {
      tytul: '', godzina: '', notatki: '', priorytet: 'Zwykły',
      termin: t ? t.dataOd : u.iso(new Date()),
      turniejId: aktywnyTurniej(), osobaId: osobaId || '',
      kategoria: 'Turniej', zrobione: false, zrodlo: 'obsada'
    });
    u.fokusNa('zadania', rek.id, 'tytul');
    s.odswiez();
  }

  function usunZadanie(id) {
    const z = S().znajdz('zadania', id);
    if (!z) return;
    const tytul = String(z.tytul || '').trim();
    if (!tytul) { S().usun('zadania', id); return; }
    U().potwierdz('Usunąć zadanie?', '„' + tytul + '” zniknie z obsady weekendu.',
      () => { S().usun('zadania', id); U().toast('Zadanie usunięte.'); });
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S();
    const db = s.stan();
    const turnieje = s.turniejeChrono();
    const idT = aktywnyTurniej();
    const t = idT ? s.znajdz('turnieje', idT) : null;

    if (!turnieje.length) {
      root.innerHTML = u.bezTurnieju();
      return;
    }

    /* na tablicy obsady pokazujemy tylko to, co dotyczy ludzi na miejscu:
       zadania przypisane do osoby albo założone z tego ekranu.
       Rytm tygodniowy zostaje w Kalendarzu, żeby nie zaśmiecać weekendu. */
    const zadaniaT = db.zadania.filter((z) =>
      z.turniejId === idT && (z.osobaId || z.zrodlo === 'obsada'));
    const bezPrzypisania = zadaniaT.filter((z) => !z.osobaId);

    let html = '<div class="filtry">' +
      '<select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (idT === x.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<button class="btn btn--glowny" id="nowa-osoba">+ Osoba</button>' +
      '<button class="btn" id="nowe-zadanie">+ Zadanie</button>' +
      '<span class="rozpychacz"></span>' +
      '<button class="btn btn--maly" id="druk">Drukuj obsadę</button>' + PC.util.guzikPDF('druk', 'btn--maly') +
      '</div>';

    if (!db.obsada.length) {
      html += '<div class="karta">' + u.pusto(
        'Obsada jest pusta. Dodaj osoby, które pracują na turnieju, a potem rozdaj im zadania.',
        '<button class="btn btn--glowny" id="pusta-osoba">+ Pierwsza osoba</button>') + '</div>';
    } else {
      html += '<div class="obsada">' + obsadaUlozona()
        .map((o) => kartaOsoby(o, zadaniaT.filter((z) => z.osobaId === o.id), zalozeniaOsoby(o.id)))
        .join('') + '</div>';
    }

    if (bezPrzypisania.length) {
      html += '<div class="karta"><div class="karta__naglowek"><h2>Bez przypisania</h2>' +
        u.znacznik(bezPrzypisania.length, 'bursztyn') + '</div>' +
        '<ul class="lista-prosta">' + bezPrzypisania.map((z) => wierszZadania(z)).join('') + '</ul></div>';
    }

    root.innerHTML = html;

    const sel = root.querySelector('#f-turniej');
    sel.onchange = () => { S().ustawAktywny(sel.value); };
    root.querySelector('#nowa-osoba').onclick = nowaOsoba;
    root.querySelector('#nowe-zadanie').onclick = () => noweZadanie('');
    root.querySelector('#druk').onclick = () => PC.util.druk();
    const pusta = root.querySelector('#pusta-osoba');
    if (pusta) pusta.onclick = nowaOsoba;

    root.querySelectorAll('[data-usun-osoba]').forEach((el) =>
      el.onclick = () => usunOsobe(el.getAttribute('data-usun-osoba')));
    U().podepnijKomorki(root);
    root.querySelectorAll('[data-dodaj-zad]').forEach((el) =>
      el.onclick = () => noweZadanie(el.getAttribute('data-dodaj-zad')));
    root.querySelectorAll('[data-zad-usun]').forEach((el) =>
      el.onclick = () => usunZadanie(el.getAttribute('data-zad-usun')));
    root.querySelectorAll('[data-zad-check]').forEach((el) =>
      el.onchange = () => S().aktualizuj('zadania', el.getAttribute('data-zad-check'), { zrobione: el.checked }));

    /* przeciąganie kart osób: chwyt tylko za uchwyt, żeby pola tekstowe działały normalnie */
    root.querySelectorAll('[data-uchwyt]').forEach((el) => {
      const karta = el.closest('[data-karta]');
      el.onmousedown = () => karta.setAttribute('draggable', 'true');
      el.onmouseup = () => karta.removeAttribute('draggable');
    });

    root.querySelectorAll('[data-karta]').forEach((karta) => {
      karta.ondragstart = (e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', karta.getAttribute('data-karta'));
        karta.classList.add('is-ciagniete');
      };
      karta.ondragend = () => {
        karta.removeAttribute('draggable');
        karta.classList.remove('is-ciagniete');
        root.querySelectorAll('.is-nad-lewo, .is-nad-prawo')
          .forEach((x) => x.classList.remove('is-nad-lewo', 'is-nad-prawo'));
      };
      karta.ondragover = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const prost = karta.getBoundingClientRect();
        const zaCelem = e.clientX > prost.left + prost.width / 2;
        karta.classList.toggle('is-nad-prawo', zaCelem);
        karta.classList.toggle('is-nad-lewo', !zaCelem);
      };
      karta.ondragleave = () => karta.classList.remove('is-nad-lewo', 'is-nad-prawo');
      karta.ondrop = (e) => {
        e.preventDefault();
        const prost = karta.getBoundingClientRect();
        const zaCelem = e.clientX > prost.left + prost.width / 2;
        karta.classList.remove('is-nad-lewo', 'is-nad-prawo');
        const zrodlo = e.dataTransfer.getData('text/plain');
        if (zrodlo) przeniesOsobe(zrodlo, karta.getAttribute('data-karta'), zaCelem);
      };
    });

    root.querySelectorAll('[data-zal]').forEach((el) => {
      el.onchange = () => S().aktualizuj('zalozenia', el.getAttribute('data-zal'), { tekst: el.value.trim() });
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    });
    root.querySelectorAll('[data-zal-usun]').forEach((el) =>
      el.onclick = () => usunZalozenie(el.getAttribute('data-zal-usun')));

    /* pusty wiersz założeń: Enter dopisuje i wraca kursorem na to samo miejsce */
    root.querySelectorAll('[data-zal-nowy]').forEach((el) => {
      const osobaId = el.getAttribute('data-zal-nowy');
      const zapisz = () => {
        if (!el.value.trim()) return;
        dopiszZalozenie(osobaId, el.value);
        el.value = '';
        setTimeout(() => {
          const p = document.querySelector('[data-zal-nowy="' + osobaId + '"]');
          if (p) p.focus();
        }, 0);
      };
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); zapisz(); } };
      el.onblur = zapisz;
    });
  }

  function kartaOsoby(o, zadania, zalozenia) {
    const u = PC.util;
    const zrobione = zadania.filter((z) => z.zrobione).length;
    return '<div class="karta osoba" data-karta="' + o.id + '">' +
      '<div class="karta__naglowek">' +
      '<span class="osoba__uchwyt akcje" data-uchwyt="' + o.id + '" ' +
      'title="Przeciągnij, żeby przestawić osobę">\u283F</span>' +
      '<div style="flex:1;min-width:0">' +
      u.komorka({ kol: 'obsada', id: o.id, pole: 'imie', wartosc: o.imie, placeholder: 'imię i nazwisko',
        klasa: 'kom--tytul' }) +
      '<div class="osoba__meta">' +
      u.komorka({ kol: 'obsada', id: o.id, pole: 'rola', wartosc: o.rola, placeholder: 'rola' }) +
      u.komorka({ kol: 'obsada', id: o.id, pole: 'telefon', wartosc: o.telefon, placeholder: 'telefon' }) +
      u.komorka({ kol: 'obsada', id: o.id, pole: 'dostepnosc', wartosc: o.dostepnosc, placeholder: 'kiedy jest' }) +
      '</div></div>' +
      '<span class="rozpychacz"></span>' +
      (zadania.length ? u.znacznik(zrobione + ' / ' + zadania.length,
        zrobione === zadania.length ? 'zielony' : 'neutralny') : '') +
      '<button class="ikonka akcje" data-usun-osoba="' + o.id + '" title="Usuń osobę">🗑</button>' +
      '</div>' +

      /* założenia nad zadaniami: najpierw warunki, potem robota */
      '<div class="sekcja-ankiety">Założenia' +
      (zalozenia.length ? ' <span class="male przygaszone" style="text-transform:none;letter-spacing:0">' +
        zalozenia.length + '</span>' : '') + '</div>' +
      '<ul class="zalozenia">' +
      zalozenia.map((z) =>
        '<li class="zalozenie"><span class="zalozenie__kropka">•</span>' +
        '<input type="text" class="pole-inline zalozenie__tekst" data-zal="' + z.id + '" value="' +
        u.esc(z.tekst || '') + '" placeholder="treść założenia">' +
        '<button class="ikonka akcje" data-zal-usun="' + z.id + '" title="Usuń">−</button></li>').join('') +
      '<li class="zalozenie zalozenie--nowy akcje"><span class="zalozenie__kropka is-pusty">+</span>' +
      '<input type="text" class="pole-inline zalozenie__tekst" data-zal-nowy="' + o.id + '" ' +
      'placeholder="dopisz założenie i zatwierdź Enterem"><span style="width:26px"></span></li>' +
      '</ul>' +

      '<div class="sekcja-ankiety">Zadania' +
      (zadania.length ? ' <span class="male przygaszone" style="text-transform:none;letter-spacing:0">' +
        zrobione + ' z ' + zadania.length + '</span>' : '') + '</div>' +
      (zadania.length
        ? '<ul class="lista-prosta">' + zadania
          .slice()
          .sort((a, b) => String(a.termin || '').localeCompare(String(b.termin || '')) ||
            String(a.godzina || '').localeCompare(String(b.godzina || '')))
          .map((z) => wierszZadania(z)).join('') + '</ul>'
        : '<div class="male przygaszone">Brak zadań.</div>') +
      '<div style="margin-top:10px" class="akcje">' +
      '<button class="btn btn--maly" data-dodaj-zad="' + o.id + '">+ Zadanie dla tej osoby</button></div>' +
      '</div>';
  }

  function wierszZadania(z) {
    const u = PC.util;
    const kom = (pole, opcje) => u.komorka(Object.assign({ kol: 'zadania', id: z.id, pole: pole, wartosc: z[pole] }, opcje || {}));
    const osoby = [{ wartosc: '', tekst: 'bez przypisania' }]
      .concat(PC.store.stan().obsada.map((o) => ({ wartosc: o.id, tekst: o.imie || 'bez nazwiska' })));
    return '<li><input type="checkbox" class="zadanie-check" data-zad-check="' + z.id + '"' +
      (z.zrobione ? ' checked' : '') + '>' +
      '<span style="width:52px">' + kom('godzina', { placeholder: '8:10' }) + '</span>' +
      '<div style="min-width:120px;flex:1" class="' + (z.zrobione ? 'zadanie--zrobione' : PC.store.poTerminie(z) ? 'zadanie--zalegle' : '') + '">' +
      kom('tytul', { placeholder: 'co ma zrobić' }) +
      '</div>' +
      '<span style="width:96px">' + kom('osobaId', { typ: 'select', opcje: osoby, puste: false }) + '</span>' +
      '<span style="width:126px">' + kom('termin', { typ: 'date' }) + '</span>' +
      '<button class="ikonka akcje" data-zad-usun="' + z.id + '" title="Usuń">🗑</button></li>';
  }


  return {
    tytul: 'Osoby',
    podtytul: 'Obsada weekendu i zadania dla ludzi',
    render, nowa: nowaOsoba
  };
})();

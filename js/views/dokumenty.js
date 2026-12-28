/* Widok: Dokumenty - generator kartek meczowych dla sędziów.

   Układ jeden do jednego ze wzorem: sześć kartek na stronie,
   w kartce dwie nazwy zespołów, wynik końcowy i kratki na zapis bramek.
   Do wzoru doszły godzina i boisko w nagłówku kartki. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.dokumenty = (function () {
  const U = () => PC.util;
  const S = () => PC.store;


  /* Event wybierasz raz, w menu bocznym. Ten ekran tylko go czyta,
     więc wszystkie zakładki realizacji pokazują ten sam weekend. */
  function aktywny() {
    const t = S().aktywnyTurniej();
    return t ? t.id : '';
  }

  function mecze() {
    const t = S().aktywnyTurniej();
    return t ? PC.uklad.sortuj(t, S().stan().mecze.filter((m) => m.turniejId === t.id)) : [];
  }

  function kluby() {
    return S().zespolyTurnieju(aktywny())
      .filter((z) => z.status !== 'Rezygnacja' && String(z.klub || '').trim())
      .map((z) => z.klub)
      .sort((a, b) => a.localeCompare(b, 'pl'));
  }

  /* ---------- widok ---------- */

  function render(root) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    if (!turnieje.length) {
      root.innerHTML = u.bezTurnieju();
      return;
    }

    const t = s.znajdz('turnieje', aktywny());
    const lista = mecze();

    let html = '';

    html += '<div class="filtry">' +
      '<select id="f-turniej">' + turnieje.map((x) =>
        '<option value="' + x.id + '"' + (aktywny() === x.id ? ' selected' : '') + '>' +
        u.esc(u.fmtZakres(x.dataOd, x.dataDo) + ' - ' + x.nazwa) + '</option>').join('') + '</select>' +
      '<span class="rozpychacz"></span>' +
      (lista.length ? '<span class="male">' + lista.length + ' ' + u.odmiana(lista.length, 'mecz', 'mecze', 'meczów') +
        ' · ' + Math.ceil(lista.length / 6) + ' ' + u.odmiana(Math.ceil(lista.length / 6), 'strona', 'strony', 'stron') + '</span>' +
        '<a class="btn" href="#/harmonogram">Popraw w harmonogramie</a>' +
        '<button class="btn" id="puste">Wydrukuj puste kartki</button>' +
        '<button class="btn btn--glowny" id="druk">Drukuj kartki</button>' + PC.util.guzikPDF('druk', '') + '' : '') + '</div>';

    /* bez harmonogramu nie ma czego drukować, więc stoi sam guzik */
    if (!lista.length) {
      root.innerHTML = html + PC.widoki.harmonogram.brakHTML(t);
      root.querySelector('#f-turniej').onchange = (e) => { S().ustawAktywny(e.target.value); };
      PC.widoki.harmonogram.podepnijBrak(root, t);
      return;
    }

    /* mecze wchodzą z harmonogramu i tam się je poprawia */
    const dni = lista.some((m) => m.dzien);
    html += '<div class="karta"><div class="karta__naglowek"><h2>Mecze</h2></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th class="num">Lp.</th>' + (dni ? '<th>Dzień</th>' : '') + '<th>Godzina</th><th>Boisko</th><th>Zespół A</th><th>Zespół B</th></tr></thead><tbody>' +
      lista.map((m, i) => '<tr><td class="num przygaszone">' + (i + 1) + '</td>' + (dni ? '<td>' + u.esc(m.dzien || '') + '</td>' : '') + ['godzina', 'boisko', 'zespolA', 'zespolB'].map((k) => '<td>' + u.esc(m[k] || '') + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div></div>';

    html += '<div class="karta"><div class="karta__naglowek"><h2>Podgląd wydruku</h2>' +
      '<span class="male przygaszone" id="ks-podglad-info"></span></div>' +
      '<button class="btn btn--maly" id="ks-wstecz" aria-label="Poprzednia strona">‹</button>' +
      '<button class="btn btn--maly" id="ks-dalej" aria-label="Następna strona">›</button>' +
      '<div class="ks-podglad" id="ks-podglad"><div class="ks-podglad__skala" id="ks-podglad-skala"></div></div></div>';

    root.innerHTML = html;
    odswiezPodglad(root);
    const ramka = root.querySelector('#ks-podglad');
    const przewin = (kierunek) => ramka.scrollBy({ left: kierunek * ramka.clientWidth, behavior: 'smooth' });
    root.querySelector('#ks-wstecz').onclick = () => przewin(-1);
    root.querySelector('#ks-dalej').onclick = () => przewin(1);
    ramka.addEventListener('scroll', () => numerStrony(root), { passive: true });
    if (window.ResizeObserver) {
      const ob = new ResizeObserver(() => skaluj(root));
      ob.observe(root.querySelector('#ks-podglad'));
    }

    root.querySelector('#f-turniej').onchange = (e) => { S().ustawAktywny(e.target.value); };
    root.querySelector('#druk').onclick = () => drukuj(mecze());
    root.querySelector('#puste').onclick = () => drukuj(pusteKartki());
  }

  /* ---------- gotowy harmonogram z pliku, otwierany z zakładki Harmonogram ---------- */

  function wgrajPlik(po) {
    const u = U(), s = S();
    let znalezione = [];

    u.modal({
      tytul: 'Wgraj harmonogram',
      szeroki: true,
      tresc:
        '<p class="opis">Wskaż plik PDF z harmonogramem albo wklej jego treść. Panel rozpozna godziny, ' +
        'boiska i pary zespołów, a nazwy klubów dopasuje do kartoteki tej edycji.</p>' +
        '<div class="filtry"><input type="file" id="plik" accept=".pdf,.txt"></div>' +
        '<div class="pole pole--pelna"><label>Albo wklej treść harmonogramu</label>' +
        '<textarea id="wklejka-h" rows="8" placeholder="otwórz PDF w Podglądzie, Cmd+A, Cmd+C i wklej tutaj"></textarea>' +
        '<span class="podpowiedz">Wklejanie jest pewniejsze niż odczyt pliku, bo część PDF-ów ' +
        'trzyma tekst w postaci, której przeglądarka nie odczyta.</span></div>' +
        '<div id="podglad-h"></div>',
      stopka:
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="wczytaj-h" disabled>Wczytaj mecze</button>',
      poOtwarciu(root) {
        const podglad = root.querySelector('#podglad-h');
        const przycisk = root.querySelector('#wczytaj-h');
        const pole = root.querySelector('#wklejka-h');

        const przelicz = (tekst) => {
          const wynik = PC.harmonogram.parsuj(tekst, kluby());
          znalezione = wynik.mecze;
          if (!znalezione.length) {
            podglad.innerHTML = '<div class="alert alert--pilne"><span>Nie znalazłem w tym tekście ' +
              'żadnego meczu. Sprawdź, czy są w nim wiersze zaczynające się od godziny.</span></div>';
            przycisk.disabled = true;
            return;
          }
          const dni = [];
          znalezione.forEach((m) => { if (m.dzien && dni.indexOf(m.dzien) === -1) dni.push(m.dzien); });
          podglad.innerHTML = '<div class="notka">Rozpoznane: <strong>' + znalezione.length + ' ' +
            u.odmiana(znalezione.length, 'mecz', 'mecze', 'meczów') + '</strong>' +
            (wynik.boiska.length ? ', boiska: ' + u.esc(wynik.boiska.join(', ')) : '') +
            (dni.length ? ', dzień: ' + u.esc(dni.join(', ')) : '') +
            (wynik.nierozpoznane.length ? '. Do sprawdzenia po wczytaniu godziny: ' +
              u.esc(wynik.nierozpoznane.join(', ')) : '') + '</div>' +
            '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
            '<th>Godzina</th><th>Boisko</th><th>Zespół A</th><th>Zespół B</th></tr></thead><tbody>' +
            znalezione.slice(0, 12).map((m) => '<tr><td class="mocne">' + u.esc(m.godzina) + '</td>' +
              '<td class="male">' + u.esc(m.boisko) + '</td><td>' + u.esc(m.zespolA) + '</td>' +
              '<td>' + u.esc(m.zespolB) + '</td></tr>').join('') +
            '</tbody></table></div>' +
            (znalezione.length > 12 ? '<div class="male przygaszone">i ' + (znalezione.length - 12) +
              ' dalszych</div>' : '');
          przycisk.disabled = false;
        };

        pole.oninput = () => przelicz(pole.value);

        root.querySelector('#plik').onchange = (e) => {
          const f = e.target.files[0];
          if (!f) return;
          podglad.innerHTML = '<div class="male przygaszone">Czytam plik…</div>';
          const czytnik = new FileReader();
          if (/\.txt$/i.test(f.name)) {
            czytnik.onload = () => { pole.value = czytnik.result; przelicz(czytnik.result); };
            czytnik.readAsText(f, 'utf-8');
            return;
          }
          czytnik.onload = () => {
            PC.harmonogram.tekstZPdf(czytnik.result).then((tekst) => {
              if (!tekst || !/\d{1,2}:\d{2}/.test(tekst)) {
                podglad.innerHTML = '<div class="alert alert--uwaga"><span>Nie udało się odczytać ' +
                  'tekstu z tego PDF. Otwórz go w Podglądzie, zaznacz wszystko, skopiuj i wklej ' +
                  'w pole powyżej.</span></div>';
                przycisk.disabled = true;
                return;
              }
              pole.value = tekst;
              przelicz(tekst);
            });
          };
          czytnik.readAsArrayBuffer(f);
        };

        przycisk.onclick = () => {
          const idT = aktywny(), sa = mecze().length;
          const wczytaj = () => { if (po) po(); s.zmien((db) => {
            db.mecze = db.mecze.filter((m) => m.turniejId !== idT);
            znalezione.forEach((m) => {
              db.mecze.push(Object.assign({ id: PC.util.uid('mec'), turniejId: idT }, m));
            });
          }); u.toast('Wczytano ' + znalezione.length + ' ' + u.odmiana(znalezione.length, 'mecz', 'mecze', 'meczów') + '.'); };
          u.zamknijModal();
          if (sa) u.potwierdz('Zastąpić zapisany harmonogram?', 'Zniknie ' + sa + ' ' + u.odmiana(sa, 'mecz', 'mecze', 'meczów') + ' razem z wpisanymi wynikami.', wczytaj, 'Zastąp');
          else wczytaj();
        };
      }
    });
  }

  function pusteKartki() {
    const out = [];
    for (let i = 0; i < 6; i++) out.push({ godzina: '', boisko: '', zespolA: '', zespolB: '' });
    return out;
  }

  /* ---------- podgląd: te same strony co w druku, pomniejszone do szerokości karty ---------- */

  function odswiezPodglad(root) {
    const miejsce = root.querySelector('#ks-podglad-skala');
    if (!miejsce) return;
    const lista = mecze();
    miejsce.innerHTML = stronyHTML(lista);
    skaluj(root);
    numerStrony(root);
  }

  /* Strona dopasowana do szerokości karty; kolejne strony leżą obok, przewijane w bok.
     zoom zamiast transform, bo zmienia też rozmiar w układzie i pasek przewijania liczy się dobrze. */
  function skaluj(root) {
    const ramka = root.querySelector('#ks-podglad');
    const skala = root.querySelector('#ks-podglad-skala');
    const strona = skala && skala.querySelector('.ks__strona');
    if (!ramka || !strona) return;
    skala.style.zoom = 1;
    const k = Math.min(1, ramka.clientWidth / strona.offsetWidth);
    skala.style.zoom = k;
  }

  function numerStrony(root) {
    const ramka = root.querySelector('#ks-podglad');
    const skala = root.querySelector('#ks-podglad-skala');
    const info = root.querySelector('#ks-podglad-info');
    if (!ramka || !skala || !info) return;
    const ile = skala.querySelectorAll('.ks__strona').length;
    const nr = Math.min(ile, Math.round(ramka.scrollLeft / Math.max(1, ramka.clientWidth)) + 1);
    info.textContent = 'strona ' + nr + ' z ' + ile + ' · A4 w poziomie';
    const w = root.querySelector('#ks-wstecz'), d = root.querySelector('#ks-dalej');
    if (w) w.disabled = nr <= 1;
    if (d) d.disabled = nr >= ile;
  }

  function stronyHTML(lista) {
    const u = U();
    const kratki = new Array(5).fill(0)
      .map(() => '<div class="ks__kratka"></div><div class="ks__kratka"></div>').join('');

    /* na dole kartki znak organizatora z profilu, bez logo sama nazwa */
    const profil = S().stan().profil || {};
    const znak = profil.skrot || profil.nazwa || '';
    const stopka = profil.logo ? '<div class="ks__stopka"><img src="' + u.esc(profil.logo) + '" alt="' + u.esc(znak) + '"></div>'
      : znak ? '<div class="ks__stopka">' + u.esc(znak) + '</div>' : '';

    const kartka = (m) =>
      '<div class="karta-sedziego">' +
      '<div class="ks__naglowek">' +
      '<span>' + (m.dzien ? u.esc(m.dzien) + ', ' : '') +
      (m.godzina ? u.esc(m.godzina) : 'Godzina:') + '</span>' +
      '<span>' + (m.boisko ? (/boisko/i.test(m.boisko) ? u.esc(m.boisko) : 'Boisko ' + u.esc(m.boisko)) : 'Boisko:') + '</span>' +
      '</div>' +
      '<div class="ks__zespoly">' +
      '<div class="ks__zespol"><div class="ks__etykieta">Nazwa zespołu:</div>' +
      '<div class="ks__nazwa">' + u.esc(m.zespolA || '') + '</div></div>' +
      '<div class="ks__zespol"><div class="ks__etykieta">Nazwa zespołu:</div>' +
      '<div class="ks__nazwa">' + u.esc(m.zespolB || '') + '</div></div>' +
      '</div>' +
      '<div class="ks__wynik">Wynik końcowy:</div>' +
      '<div class="ks__kratki">' + kratki + '</div>' +
      stopka +
      '</div>';

    /* sześć kartek na stronę */
    let strony = '';
    for (let i = 0; i < lista.length; i += 6) {
      strony += '<div class="ks__strona">' + lista.slice(i, i + 6).map(kartka).join('') + '</div>';
    }
    return strony;
  }

  /* ---------- druk ---------- */

  function drukuj(lista) {
    const u = U();
    if (!lista.length) { u.toast('Nie ma czego drukować.', 'blad'); return; }
    const strony = stronyHTML(lista);

    let kontener = document.getElementById('kartki-druk');
    if (!kontener) {
      kontener = document.createElement('div');
      kontener.id = 'kartki-druk';
      document.body.appendChild(kontener);
    }
    kontener.innerHTML = strony;
    document.body.classList.add('druk-kartki');

    /* Orientacja wymuszana przy samym druku, nie tylko globalną regułą w arkuszu stylów.
       Kartka jest szeroka na 297 mm i w pionie zwyczajnie się nie mieści. */
    const style = document.createElement('style');
    style.id = 'kartki-page';
    style.textContent = '@page { size: A4 landscape; margin: 0; }';
    document.head.appendChild(style);

    const posprzataj = () => {
      document.body.classList.remove('druk-kartki');
      const st = document.getElementById('kartki-page');
      if (st) st.remove();
      window.removeEventListener('afterprint', posprzataj);
    };
    window.addEventListener('afterprint', posprzataj);
    setTimeout(() => { PC.util.druk(); setTimeout(posprzataj, 1000); }, 150);
  }

  return {
    tytul: 'Kartki sędziowskie',
    podtytul: 'Sześć kartek meczowych na stronę A4',
    render, wgrajPlik
  };
})();

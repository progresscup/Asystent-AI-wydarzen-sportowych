/* Widok: Umowy - generator umów zlecenia, kartoteka zleceniobiorców i faktury.

   Umowy zlecenia idą według wzoru z js/umowa-wzor.js.
   Dane zleceniobiorców (PESEL, adres, data urodzenia) siedzą wyłącznie w pamięci
   tej przeglądarki. Nie ma ich w żadnym pliku w bazie wiedzy i nie wolno ich tam kopiować. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.umowy = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const W = () => PC.umowaWzor;

  let zakladka = 'zlecenia';
  let zaznaczone = {};

  /* ================= wspólne ================= */

  function render(root, params) {
    const u = U();
    if (params && params.zakladka) zakladka = params.zakladka;

    root.innerHTML = '<div class="zakladki">' +
      '<button data-zak="zlecenia" class="' + (zakladka === 'zlecenia' ? 'is-aktywna' : '') + '">Umowy zlecenia</button>' +
      '<button data-zak="osoby" class="' + (zakladka === 'osoby' ? 'is-aktywna' : '') + '">Zleceniobiorcy</button>' +
      '<button data-zak="faktury" class="' + (zakladka === 'faktury' ? 'is-aktywna' : '') + '">Faktury</button>' +
      '</div><div id="tresc-umow"></div>';
    root.querySelectorAll('[data-zak]').forEach((b) => {
      b.onclick = () => { zakladka = b.getAttribute('data-zak'); render(root); };
    });

    const cel = root.querySelector('#tresc-umow');
    if (zakladka === 'osoby') rysujOsoby(cel);
    else if (zakladka === 'faktury') PC.widoki.faktury.render(cel);
    else rysujZlecenia(cel);
  }

  /* ================= zleceniobiorcy ================= */

  function polaOsoby() {
    return [
      { nazwa: 'imie', etykieta: 'Imię i nazwisko', wymagane: true, szer: 'pelna' },
      { nazwa: 'pesel', etykieta: 'PESEL' },
      {
        nazwa: 'funkcja', etykieta: 'Domyślny przedmiot zlecenia', szer: 'pelna',
        placeholder: 'podpowie się przy wystawianiu pierwszej umowy'
      },
      { nazwa: 'adres', etykieta: 'Adres', szer: 'pelna', placeholder: '00-000 Miejscowość, ul. Przykładowa 1' },
      { nazwa: 'wojewodztwo', etykieta: 'Województwo' },
      { nazwa: 'powiat', etykieta: 'Powiat' },
      { nazwa: 'miejsceUr', etykieta: 'Miejsce urodzenia' },
      { nazwa: 'dataUr', etykieta: 'Data urodzenia', placeholder: '30.04.2005' },
      { nazwa: 'urzadSkarbowy', etykieta: 'Urząd skarbowy', szer: 'pelna' },
      { nazwa: 'uwagi', etykieta: 'Uwagi', typ: 'textarea', szer: 'pelna' }
    ];
  }

  function nowaOsoba(wartosci) {
    U().formularz({
      tytul: 'Nowy zleceniobiorca',
      szeroki: true,
      pola: polaOsoby(),
      wartosci: wartosci || {},
      onZapisz(dane) { S().dodaj('wykonawcy', dane); U().toast('Dopisany do kartoteki.'); }
    });
  }

  function edytujOsobe(id) {
    const o = S().znajdz('wykonawcy', id);
    if (!o) return;
    U().formularz({
      tytul: o.imie,
      szeroki: true,
      pola: polaOsoby(),
      wartosci: o,
      onZapisz(dane) { S().aktualizuj('wykonawcy', id, dane); U().toast('Zapisano.'); },
      usun() { S().usun('wykonawcy', id); U().toast('Usunięty z kartoteki.'); },
      usunOpis: 'Zniknie z kartoteki. Wystawione mu umowy zostaną, ale bez danych osobowych.'
    });
  }

  /* Wklejenie nagłówka poprzedniej umowy - najszybsza droga do wypełnienia kartoteki. */
  function wklejOsobe() {
    const u = U();
    u.modal({
      tytul: 'Wklej dane z poprzedniej umowy',
      szeroki: true,
      tresc:
        '<p class="opis">Otwórz starą umowę tej osoby, zaznacz blok od „Zleceniobiorca:” ' +
        'do „urząd skarbowy:”, skopiuj i wklej poniżej. Panel rozpozna pola sam.</p>' +
        '<div class="notka">Te dane zostają w pamięci tej przeglądarki. Nie zapisuję ich ' +
        'w żadnym pliku w bazie wiedzy i nie wysyłam nigdzie dalej.</div>' +
        '<div class="pole pole--pelna"><label>Wklejony fragment</label>' +
        '<textarea id="wklejka-osoba" rows="9" placeholder="wklej tutaj (Cmd+V)"></textarea></div>' +
        '<div id="podglad-osoby"></div>',
      stopka:
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="wczytaj-osobe" disabled>Wczytaj</button>',
      poOtwarciu(root) {
        const pole = root.querySelector('#wklejka-osoba');
        const podglad = root.querySelector('#podglad-osoby');
        const przycisk = root.querySelector('#wczytaj-osobe');
        let dane = null;

        const przelicz = () => {
          dane = W().parsujOsobe(pole.value);
          const opisy = [['imie', 'Imię i nazwisko'], ['pesel', 'PESEL'], ['adres', 'Adres'],
            ['wojewodztwo', 'Województwo'], ['powiat', 'Powiat'], ['miejsceUr', 'Miejsce ur.'],
            ['dataUr', 'Data ur.'], ['urzadSkarbowy', 'Urząd skarbowy']];
          podglad.innerHTML = '<ul class="lista-prosta">' + opisy.map((o) =>
            '<li><i class="kropka kropka--' + (dane[o[0]] ? 'zamowienie' : 'pilne') + '"></i>' +
            '<div><div class="male przygaszone">' + o[1] + '</div><div class="mocne">' +
            (dane[o[0]] ? u.esc(dane[o[0]]) : '<span style="color:var(--czerwony)">nie znalazłem</span>') +
            '</div></div></li>').join('') + '</ul>';
          przycisk.disabled = !dane.imie;
        };

        pole.oninput = przelicz;
        pole.onpaste = () => setTimeout(przelicz, 0);
        przycisk.onclick = () => {
          u.zamknijModal();
          nowaOsoba(dane);
        };
      }
    });
  }

  function rysujOsoby(cel) {
    const u = U(), s = S();
    const osoby = s.stan().wykonawcy.slice()
      .sort((a, b) => String(a.imie).localeCompare(String(b.imie), 'pl'));

    let html = '<div class="notka"><strong>PESEL, adres i data urodzenia to dane wrażliwe.</strong> ' +
      'Trzymam je wyłącznie w pamięci tej przeglądarki, tak jak resztę panelu. Nie ma ich ' +
      'w żadnym pliku w bazie wiedzy i nie wchodzą do eksportu CSV.</div>';

    html += '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowa-osoba">+ Nowy zleceniobiorca</button>' +
      '<button class="btn" id="wklej-osobe">Wklej z poprzedniej umowy</button>' +
      '<span class="rozpychacz"></span>' +
      '<span class="male przygaszone">' + osoby.length + ' w kartotece</span>' +
      '</div>';

    if (!osoby.length) {
      html += '<div class="karta">' + u.pusto(
        'Kartoteka jest pusta. Najszybciej wypełnisz ją, wklejając nagłówek starej umowy.',
        '<button class="btn btn--glowny" id="pusta-wklej">Wklej z poprzedniej umowy</button>') + '</div>';
    } else {
      html += '<div class="karta"><div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
        '<th>Imię i nazwisko</th><th>Przedmiot zlecenia</th><th>PESEL</th><th>Miejscowość</th>' +
        '<th>Urząd skarbowy</th><th class="num">Ostatnia kwota</th><th class="num">Umów</th><th></th>' +
        '</tr></thead><tbody>' + osoby.map((o) => {
          const jego = zleceniaOsoby(o.id);
          const braki = ['pesel', 'adres', 'urzadSkarbowy'].filter((k) => !String(o[k] || '').trim());
          return '<tr>' +
            '<td class="mocne">' + u.esc(o.imie) +
            (braki.length ? ' ' + u.znacznik('brakuje ' + braki.length + ' pól', 'bursztyn') : '') + '</td>' +
            '<td class="male">' + u.esc(o.funkcja || '—') + '</td>' +
            '<td class="male przygaszone">' + u.esc(o.pesel || '—') + '</td>' +
            '<td class="male">' + u.esc((String(o.adres || '').split(',')[0] || '—').trim()) + '</td>' +
            '<td class="male przygaszone">' + u.esc(o.urzadSkarbowy || '—') + '</td>' +
            '<td class="num">' + (jego.length ? u.zl(jego[0].kwota) : '—') + '</td>' +
            '<td class="num">' + jego.length + '</td>' +
            '<td class="akcje"><button class="ikonka" data-osoba="' + o.id + '" title="Edytuj">✎</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    cel.innerHTML = html;
    const dodaj = cel.querySelector('#nowa-osoba');
    if (dodaj) dodaj.onclick = () => nowaOsoba();
    ['#wklej-osobe', '#pusta-wklej'].forEach((sel) => {
      const b = cel.querySelector(sel);
      if (b) b.onclick = wklejOsobe;
    });
    cel.querySelectorAll('[data-osoba]').forEach((el) =>
      el.onclick = () => edytujOsobe(el.getAttribute('data-osoba')));
  }

  /* ================= umowy zlecenia ================= */

  /* Umowy tej osoby, najnowsza na początku. Zastępuje pole „zwykła kwota” - stawka
     bierze się z tego, co realnie dostała ostatnio, a nie z wpisu, który się starzeje. */
  function zleceniaOsoby(wykonawcaId) {
    return S().stan().zlecenia
      .filter((z) => z.wykonawcaId === wykonawcaId)
      .sort((a, b) => String(b.dataUmowy || '').localeCompare(String(a.dataUmowy || '')));
  }

  function osobaUmowy(z) {
    return S().znajdz('wykonawcy', z.wykonawcaId) ||
      { imie: '[usunięty z kartoteki]', pesel: '', adres: '', urzadSkarbowy: '' };
  }

  function polaZlecenia() {
    const s = S();
    const osoby = s.stan().wykonawcy.slice()
      .sort((a, b) => String(a.imie).localeCompare(String(b.imie), 'pl'))
      .map((o) => ({ wartosc: o.id, tekst: o.imie }));
    /* Edycji nie ma w formularzu - przypisanie robi „Wystaw umowy na edycję”,
       a w samym dokumencie i tak liczy się termin pracy, nie rocznik. */
    return [
      { nazwa: 'numer', etykieta: 'Numer umowy', wymagane: true, placeholder: '01/09/26' },
      { nazwa: 'wykonawcaId', etykieta: 'Zleceniobiorca', typ: 'select', opcje: osoby, wymagane: true },
      {
        nazwa: 'przedmiot', etykieta: 'Przedmiot zlecenia', szer: 'pelna',
        placeholder: 'wpisz, co obejmuje zlecenie',
        podpowiedz: 'Wchodzi do umowy i do rachunku słowo w słowo. Dotąd używane: ' +
          W().PRZEDMIOTY.join(' · ')
      },
      { nazwa: 'dataOd', etykieta: 'Praca od', typ: 'date', wymagane: true },
      { nazwa: 'dataDo', etykieta: 'Praca do', typ: 'date', wymagane: true },
      { nazwa: 'kwota', etykieta: 'Kwota brutto (zł)', typ: 'number', min: 0, krok: '0.01', wymagane: true },
      { nazwa: 'dataUmowy', etykieta: 'Data umowy', typ: 'date', wymagane: true },
      { nazwa: 'miejscowosc', etykieta: 'Miejscowość zawarcia', placeholder: 'zostaw puste jak dotąd' },
      {
        nazwa: 'ubezpieczenie', etykieta: 'Dobrowolne ubezpieczenie', typ: 'select',
        opcje: ['', 'TAK', 'NIE'],
        podpowiedz: 'Puste zostawia w umowie kropki do wypełnienia ręcznie, tak jak w Twoich wzorach.'
      },
      { nazwa: 'dataRachunku', etykieta: 'Data rachunku', typ: 'date', podpowiedz: 'Puste = ostatni dzień pracy.' },
      { nazwa: 'dopisek', etykieta: 'Dopisek przy kwocie na rachunku', placeholder: 'np. za miesiąc' },
      /* Stawki rozliczenia. We wszystkich 61 rachunkach z 2025 roku wszystko poza
         kosztami uzyskania stoi na zerze - zmieniasz tylko wtedy, gdy zleceniobiorca
         wypada ze zwolnienia dla osób do 26 roku życia. */
      { nazwa: 'r_koszty', etykieta: 'Koszty uzyskania (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'r_podatek', etykieta: 'Podatek (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'r_emerytalna', etykieta: 'Składka emerytalna (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'r_rentowa', etykieta: 'Składka rentowa (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'r_chorobowa', etykieta: 'Składka chorobowa (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'r_zdrowotne', etykieta: 'Ubezpieczenie zdrowotne (%)', typ: 'number', min: 0, krok: '0.01' },
      { nazwa: 'notatki', etykieta: 'Uwagi', typ: 'textarea', szer: 'pelna' }
    ];
  }

  /* Stawki rozliczenia leżą w zagnieżdżonym obiekcie, a formularz pracuje na płaskich
     polach - stąd rozpakowanie w jedną i drugą stronę. */
  const STAWKI = ['koszty', 'podatek', 'emerytalna', 'rentowa', 'chorobowa', 'zdrowotne'];

  function doFormularza(z) {
    const r = Object.assign({}, W().ROZLICZENIE_DOMYSLNE, z.rozliczenie || {});
    const out = Object.assign({}, z);
    STAWKI.forEach((k) => { out['r_' + k] = Number(r[k] || 0); });
    return out;
  }

  function zFormularza(dane, poprzednie) {
    const out = Object.assign({}, dane);
    const r = Object.assign({}, W().ROZLICZENIE_DOMYSLNE, (poprzednie || {}).rozliczenie || {});
    STAWKI.forEach((k) => {
      r[k] = Number(dane['r_' + k] || 0);
      delete out['r_' + k];
    });
    out.rozliczenie = r;
    return out;
  }

  function edytujZlecenie(id) {
    const z = S().znajdz('zlecenia', id);
    if (!z) return;
    U().formularz({
      tytul: 'Umowa nr ' + z.numer,
      szeroki: true,
      pola: polaZlecenia(),
      wartosci: doFormularza(z),
      onZapisz(dane) { S().aktualizuj('zlecenia', id, zFormularza(dane, z)); U().toast('Zapisano.'); },
      usun() { S().usun('zlecenia', id); U().toast('Umowa usunięta.'); },
      usunOpis: 'Umowa nr ' + z.numer + ' zniknie z rejestru. Numer zwolni się dla kolejnej.'
    });
  }

  /* Wystawianie hurtem: wybierasz edycję, zaznaczasz osoby, każda dostaje kolejny numer. */
  function wystawHurtem(turniejId) {
    const u = U(), s = S();
    const t = turniejId ? s.znajdz('turnieje', turniejId) : null;
    const osoby = s.stan().wykonawcy.slice()
      .sort((a, b) => String(a.imie).localeCompare(String(b.imie), 'pl'));
    if (!osoby.length) { u.toast('Najpierw uzupełnij kartotekę zleceniobiorców.', 'blad'); return; }

    const dzis = u.iso(u.dzis());
    u.modal({
      tytul: t ? 'Umowy na rocznik ' + t.rocznik : 'Nowe umowy zlecenia',
      szeroki: true,
      tresc:
        '<div class="pola">' +
        '<div class="pole"><label>Praca od</label><input type="date" id="h-od" value="' +
        u.esc(t ? t.dataOd : dzis) + '"></div>' +
        '<div class="pole"><label>Praca do</label><input type="date" id="h-do" value="' +
        u.esc(t ? (t.dataDo || t.dataOd) : dzis) + '"></div>' +
        '<div class="pole"><label>Data umowy</label><input type="date" id="h-data" value="' +
        u.esc(t ? t.dataOd : dzis) + '"></div>' +
        '<div class="pole"><label>Miejscowość</label><input type="text" id="h-miejsce" placeholder="zostaw puste jak dotąd"></div>' +
        '</div>' +
        '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
        '<th style="width:34px"></th><th>Zleceniobiorca</th><th>Przedmiot</th>' +
        '<th class="num">Kwota brutto</th><th>Ostatnia umowa</th>' +
        '</tr></thead><tbody>' + osoby.map((o) => {
          const ost = zleceniaOsoby(o.id)[0];
          return '<tr><td style="text-align:center"><input type="checkbox" class="zadanie-check" data-h="' + o.id + '"></td>' +
            '<td class="mocne">' + u.esc(o.imie) + '</td>' +
            '<td><input type="text" class="pole-inline pole-inline--szeroki" data-h-przedmiot="' + o.id +
            '" value="' + u.esc(ost ? ost.przedmiot : (o.funkcja || '')) + '" ' +
            'placeholder="przedmiot zlecenia"></td>' +
            '<td class="num"><input type="number" min="0" step="0.01" class="pole-inline pole-inline--waski" ' +
            'data-h-kwota="' + o.id + '" value="' + (ost ? ost.kwota : '') + '"></td>' +
            '<td class="male przygaszone">' + (ost
              ? u.esc(ost.numer) + ' · ' + u.zl(ost.kwota) + ' · ' + u.fmtData(ost.dataUmowy)
              : 'pierwsza umowa') + '</td></tr>';
        }).join('') +
        '</tbody></table></div>',
      stopka:
        '<span class="male przygaszone" id="h-podsumowanie">nic nie zaznaczone</span>' +
        '<span class="rozpychacz"></span>' +
        '<button class="btn btn--cichy" data-zamknij>Anuluj</button>' +
        '<button class="btn btn--glowny" id="h-wystaw" disabled>Wystaw umowy</button>',
      poOtwarciu(root) {
        const przycisk = root.querySelector('#h-wystaw');
        const podsum = root.querySelector('#h-podsumowanie');
        const wybrane = () => Array.from(root.querySelectorAll('[data-h]:checked'))
          .map((el) => el.getAttribute('data-h'));

        const przelicz = () => {
          const ids = wybrane();
          const suma = ids.reduce((a, id) =>
            a + Number((root.querySelector('[data-h-kwota="' + id + '"]') || {}).value || 0), 0);
          podsum.textContent = ids.length
            ? ids.length + ' ' + u.odmiana(ids.length, 'umowa', 'umowy', 'umów') + ' na ' + u.zl(suma)
            : 'nic nie zaznaczone';
          przycisk.disabled = !ids.length;
        };

        root.querySelectorAll('[data-h], [data-h-kwota]').forEach((el) => {
          el.onchange = przelicz;
          el.oninput = przelicz;
        });

        przycisk.onclick = () => {
          const dataUmowy = root.querySelector('#h-data').value;
          const od = root.querySelector('#h-od').value;
          const doo = root.querySelector('#h-do').value;
          const miejsce = root.querySelector('#h-miejsce').value.trim();
          const ids = wybrane();
          let utworzone = 0;

          s.zmien((db) => {
            ids.forEach((oid) => {
              const numer = W().numerKolejny(db.zlecenia, dataUmowy);
              db.zlecenia.push({
                id: PC.util.uid('zle'),
                numer: numer,
                wykonawcaId: oid,
                turniejId: turniejId || '',
                przedmiot: (root.querySelector('[data-h-przedmiot="' + oid + '"]') || {}).value || '',
                dataOd: od, dataDo: doo, dataUmowy: dataUmowy, dataRachunku: doo,
                kwota: Number((root.querySelector('[data-h-kwota="' + oid + '"]') || {}).value || 0),
                miejscowosc: miejsce, ubezpieczenie: '', dopisek: '', notatki: '',
                rozliczenie: Object.assign({}, W().ROZLICZENIE_DOMYSLNE)
              });
              utworzone++;
            });
          });

          u.zamknijModal();
          u.toast('Wystawione: ' + utworzone + ' ' + u.odmiana(utworzone, 'umowa', 'umowy', 'umów') + '.');
        };
      }
    });
  }

  function rysujZlecenia(cel) {
    const u = U(), s = S();
    const turnieje = s.turniejeChrono();
    const lista = s.stan().zlecenia.slice().sort((a, b) =>
      String(b.dataUmowy || '').localeCompare(String(a.dataUmowy || '')) ||
      String(a.numer).localeCompare(String(b.numer)));

    let html = '<div class="filtry">' +
      '<button class="btn btn--glowny" id="wystaw">+ Wystaw umowy na edycję</button>' +
      '<select id="z-turniej"><option value="">Bez przypisania do edycji</option>' +
      turnieje.map((t) => '<option value="' + t.id + '">' +
        u.esc(u.etykietaTurnieju(t)) + '</option>').join('') +
      '</select>' +
      '<span class="rozpychacz"></span>' +
      (lista.length
        ? '<button class="btn" id="druk-umowy">Drukuj umowy</button>' + PC.util.guzikPDF('druk-umowy', '', 'Umowy PDF') +
          '<button class="btn" id="druk-rachunki">Drukuj rachunki</button>' + PC.util.guzikPDF('druk-rachunki', '', 'Rachunki PDF') +
          '<button class="btn btn--maly" id="druk-komplet">Umowa + rachunek</button>'
        : '') +
      '</div>';

    if (!lista.length) {
      html += '<div class="karta">' + u.pusto('Nie ma jeszcze żadnej umowy. Wybierz edycję obok i wystaw komplet za jednym razem.') + '</div>';
      cel.innerHTML = html;
      podepnijZlecenia(cel);
      return;
    }

    html += '<div class="karta"><div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th style="width:34px"><input type="checkbox" class="zadanie-check" id="z-wszystkie"></th>' +
      '<th>Numer</th><th>Zleceniobiorca</th><th>Przedmiot</th><th>Termin pracy</th>' +
      '<th>Data umowy</th><th class="num">Brutto</th><th class="num">Do wypłaty</th><th>Słownie</th><th></th>' +
      '</tr></thead><tbody>' + lista.map((z) => {
        const o = osobaUmowy(z);
        const brakDanych = !String(o.pesel || '').trim() || !String(o.adres || '').trim();
        const r = W().rozliczenie(z);
        const potracenia = Math.abs(r.brutto - r.doWyplaty) > 0.004;
        return '<tr>' +
          '<td style="text-align:center"><input type="checkbox" class="zadanie-check" data-z="' + z.id + '"' +
          (zaznaczone[z.id] ? ' checked' : '') + '></td>' +
          '<td class="mocne">' + u.esc(z.numer || '—') + '</td>' +
          '<td>' + u.esc(o.imie) +
          (brakDanych ? ' ' + u.znacznik('braki w kartotece', 'bursztyn') : '') + '</td>' +
          '<td class="male">' + u.esc(z.przedmiot || '—') + '</td>' +
          '<td class="male">' + u.fmtData(z.dataOd) + ' - ' + u.fmtData(z.dataDo) + '</td>' +
          '<td class="male">' + u.fmtData(z.dataUmowy) + '</td>' +
          '<td class="num">' + u.zl(r.brutto) + '</td>' +
          '<td class="num mocne">' + u.zl(r.doWyplaty) +
          (potracenia ? '<div class="male przygaszone">po potrąceniach</div>' : '') + '</td>' +
          '<td class="male przygaszone">' + u.esc(W().kwotaSlownie(r.doWyplaty)) + '</td>' +
          '<td class="akcje">' +
          '<button class="btn btn--maly" data-druk="' + z.id + '">Umowa</button> ' +
          '<button class="btn btn--maly" data-rach="' + z.id + '">Rachunek</button> ' +
          '<button class="ikonka" data-edyt-z="' + z.id + '" title="Edytuj">✎</button>' +
          '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    cel.innerHTML = html;
    podepnijZlecenia(cel);
  }

  function podepnijZlecenia(cel) {
    const s = S();
    const wystaw = cel.querySelector('#wystaw');
    if (wystaw) wystaw.onclick = () => wystawHurtem(cel.querySelector('#z-turniej').value);

    cel.querySelectorAll('[data-z]').forEach((el) => {
      el.onchange = () => {
        zaznaczone[el.getAttribute('data-z')] = el.checked;
        S().odswiez();
      };
    });
    const wszystkie = cel.querySelector('#z-wszystkie');
    if (wszystkie) {
      wszystkie.onchange = () => {
        s.stan().zlecenia.forEach((z) => { zaznaczone[z.id] = wszystkie.checked; });
        S().odswiez();
      };
    }
    cel.querySelectorAll('[data-edyt-z]').forEach((el) =>
      el.onclick = () => edytujZlecenie(el.getAttribute('data-edyt-z')));
    cel.querySelectorAll('[data-druk]').forEach((el) =>
      el.onclick = () => drukuj([el.getAttribute('data-druk')], 'umowa'));
    cel.querySelectorAll('[data-rach]').forEach((el) =>
      el.onclick = () => drukuj([el.getAttribute('data-rach')], 'rachunek'));

    const hurt = (przycisk, rodzaj) => {
      const b = cel.querySelector(przycisk);
      if (!b) return;
      b.onclick = () => {
        const ids = Object.keys(zaznaczone).filter((k) => zaznaczone[k]);
        if (!ids.length) { U().toast('Nic nie zaznaczone.', 'blad'); return; }
        drukuj(ids, rodzaj);
      };
    };
    hurt('#druk-umowy', 'umowa');
    hurt('#druk-rachunki', 'rachunek');
    hurt('#druk-komplet', 'komplet');
  }

  /* Wydruk: każdy dokument na osobnej stronie A4 w pionie.
     Reszta panelu drukuje się poziomo, więc rozmiar strony podmieniamy na czas wydruku.
     `komplet` daje umowę i rachunek jeden po drugim, w kolejności do wpięcia w segregator. */
  function drukuj(ids, rodzaj) {
    const s = S();
    const umowy = ids.map((id) => s.znajdz('zlecenia', id)).filter(Boolean);
    if (!umowy.length) return;

    let cel = document.getElementById('umowy-druk');
    if (!cel) {
      cel = document.createElement('div');
      cel.id = 'umowy-druk';
      document.body.appendChild(cel);
    }
    cel.innerHTML = umowy.map((z) => {
      const o = osobaUmowy(z);
      if (rodzaj === 'rachunek') return W().htmlRachunek(z, o);
      if (rodzaj === 'komplet') return W().html(z, o) + W().htmlRachunek(z, o);
      return W().html(z, o);
    }).join('');

    const style = document.createElement('style');
    style.id = 'umowy-page';
    style.textContent = '@page { size: A4 portrait; margin: 16mm 18mm; }';
    document.head.appendChild(style);
    document.body.classList.add('druk-umowy');

    const sprzataj = () => {
      document.body.classList.remove('druk-umowy');
      const st = document.getElementById('umowy-page');
      if (st) st.remove();
      window.removeEventListener('afterprint', sprzataj);
    };
    window.addEventListener('afterprint', sprzataj);
    PC.util.druk();
    setTimeout(sprzataj, 1500);
  }

  return {
    tytul: 'Umowy i faktury',
    podtytul: 'Zlecenia i Fakturownia',
    render, nowa: nowaOsoba, edytuj: edytujZlecenie
  };
})();

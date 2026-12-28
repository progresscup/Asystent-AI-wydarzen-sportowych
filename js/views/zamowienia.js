/* Widok: Zamówienia - co trzeba kupić, u kogo i na kiedy.

   Wiersze uzupełniasz wprost na liście. Okno zostaje przy przyjęciu dostawy,
   bo tam decydujesz, ile faktycznie przyszło i czy dopisać to do magazynu. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.zamowienia = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  let pokazZamkniete = false;

  function opcjeMagazynu() {
    return [{ wartosc: '', tekst: 'bez powiązania' }].concat(PC.store.stan().magazyn
      .slice()
      .sort((a, b) => String(a.nazwa).localeCompare(String(b.nazwa), 'pl'))
      .map((p) => ({ wartosc: p.id, tekst: p.nazwa })));
  }

  function opcjeTurniejow() {
    return [{ wartosc: '', tekst: 'bez eventu' }].concat(
      PC.store.turniejeChrono().map((t) => ({ wartosc: t.id, tekst: PC.util.etykietaTurnieju(t) })));
  }

  function nowe() {
    const rek = S().dodaj('zamowienia', {
      nazwa: '', pozycjaId: '', ilosc: 1, dostawca: '', koszt: null,
      terminNa: '', turniejId: '', status: 'Do zamówienia', notatki: ''
    });
    U().fokusNa('zamowienia', rek.id, 'nazwa');
    S().odswiez();
  }

  function usunZamowienie(id) {
    const z = S().znajdz('zamowienia', id);
    if (!z) return;
    const nazwa = String(z.nazwa || '').trim();
    if (!nazwa) { S().usun('zamowienia', id); return; }
    U().potwierdz('Usunąć zamówienie?', '„' + nazwa + '” zniknie z listy.',
      () => { S().usun('zamowienia', id); U().toast('Zamówienie usunięte.'); });
  }

  function przyjmij(id) {
    const u = U(), s = S();
    const z = s.znajdz('zamowienia', id);
    if (!z) return;
    const poz = z.pozycjaId ? s.znajdz('magazyn', z.pozycjaId) : null;

    u.formularz({
      tytul: 'Przyjęcie dostawy: ' + z.nazwa,
      pola: [
        { nazwa: 'ilosc', etykieta: 'Ile faktycznie przyszło', typ: 'number', min: 0, wymagane: true },
        {
          nazwa: 'doMagazynu', etykieta: poz ? 'Dopisz do stanu pozycji „' + poz.nazwa + '”' : 'Brak powiązanej pozycji magazynowej',
          typ: 'checkbox', szer: 'pelna'
        }
      ],
      wartosci: { ilosc: z.ilosc || 0, doMagazynu: !!poz },
      etykietaZapisz: 'Przyjmij dostawę',
      onZapisz(dane) {
        if (dane.doMagazynu && poz) {
          s.ruchMagazynowy(poz.id, Math.abs(Number(dane.ilosc || 0)), 'Dostawa: ' + z.nazwa, z.turniejId);
        }
        s.aktualizuj('zamowienia', id, { status: 'Dostarczone', dataDostawy: u.iso(new Date()) });
        u.toast('Zamówienie oznaczone jako dostarczone.');
      }
    });
  }

  function render(root) {
    const u = U(), s = S();
    const db = s.stan();
    const braki = s.pozycjeDoZamowienia();
    const juzNaLiscie = new Set(db.zamowienia
      .filter((z) => z.status === 'Do zamówienia' || z.status === 'Zamówione')
      .map((z) => z.pozycjaId).filter(Boolean));
    const sugestie = braki.filter((p) => !juzNaLiscie.has(p.id));

    const otwarte = db.zamowienia.filter((z) => z.status === 'Do zamówienia' || z.status === 'Zamówione');
    const kosztOtwartych = otwarte.reduce((a, z) => a + Number(z.koszt || 0), 0);

    let html = '<div class="filtry"><a class="btn" href="#/magazyn">← Magazyn</a></div><div class="kafelki">' +
      kaf('Otwartych zamówień', otwarte.length, '', 'zloty') +
      kaf('Szacowany koszt', u.zl(kosztOtwartych), 'tylko pozycje z wpisaną kwotą', 'zloty') +
      kaf('Sugestie z magazynu', sugestie.length, 'pozycje poniżej minimum', sugestie.length ? 'bursztyn' : 'zielony') +
      '</div>';

    if (sugestie.length) {
      html += '<div class="karta"><div class="karta__naglowek"><h2>Magazyn podpowiada</h2>' +
        '<button class="btn btn--maly" id="dodaj-wszystkie">Dodaj wszystkie do listy</button></div>' +
        '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
        '<th>Pozycja</th><th class="num">Stan</th><th class="num">Minimum</th><th class="num">Brakuje</th><th></th>' +
        '</tr></thead><tbody>' + sugestie.map((p) =>
          '<tr><td class="mocne">' + u.esc(p.nazwa) + '</td>' +
          '<td class="num">' + u.liczba(p.stan || 0) + '</td>' +
          '<td class="num przygaszone">' + u.liczba(p.stanMin || 0) + '</td>' +
          '<td class="num mocne" style="color:var(--bursztyn)">' + u.liczba(p.brakuje) + '</td>' +
          '<td class="akcje"><button class="btn btn--maly" data-sug="' + p.id + '">Dodaj</button></td></tr>'
        ).join('') + '</tbody></table></div></div>';
    }

    html += '<div class="filtry">' +
      '<button class="btn btn--glowny" id="nowe">+ Nowe zamówienie</button>' +
      '<label class="male" style="display:flex;align-items:center;gap:6px;margin-left:8px">' +
      '<input type="checkbox" id="f-zamkniete"' + (pokazZamkniete ? ' checked' : '') + '> pokaż dostarczone i anulowane</label>' +
      '</div>';

    const lista = db.zamowienia
      .filter((z) => pokazZamkniete || (z.status !== 'Dostarczone' && z.status !== 'Anulowane'))
      .sort((a, b) => String(a.terminNa || '9999').localeCompare(String(b.terminNa || '9999')));

    if (!lista.length) {
      html += '<div class="karta">' + u.pusto(
        db.zamowienia.length ? 'Nic otwartego. Zaznacz „pokaż dostarczone”, żeby zobaczyć historię.'
          : 'Lista zamówień jest pusta.') + '</div>';
    } else {
      const kom = (z, pole, opcje) => u.komorka(Object.assign({ kol: 'zamowienia', id: z.id, pole: pole, wartosc: z[pole] }, opcje || {}));
      html += '<div class="karta"><div class="tabela-otoczka"><table class="tabela tabela--edycja"><thead><tr>' +
        '<th style="min-width:180px">Co</th><th style="min-width:70px">Ilość</th>' +
        '<th style="min-width:140px">Dostawca</th><th style="min-width:100px">Koszt</th>' +
        '<th style="min-width:130px">Na kiedy</th><th style="min-width:150px">Event</th>' +
        '<th style="min-width:140px">Status</th><th style="min-width:150px">Pozycja magazynu</th>' +
        '<th style="min-width:160px">Notatki</th><th></th></tr></thead><tbody>' +
        lista.map((z) => {
          const dni = z.terminNa ? u.doDni(z.terminNa) : null;
          const pilne = dni !== null && dni <= 7 && z.status !== 'Dostarczone';
          return '<tr>' +
            '<td>' + kom(z, 'nazwa', { placeholder: 'co zamawiamy' }) + '</td>' +
            '<td>' + kom(z, 'ilosc', { typ: 'number', min: 0 }) + '</td>' +
            '<td>' + kom(z, 'dostawca') + '</td>' +
            '<td>' + kom(z, 'koszt', { typ: 'number', min: 0, krok: '0.01' }) + '</td>' +
            '<td>' + kom(z, 'terminNa', { typ: 'date' }) +
            (z.terminNa ? '<div class="male ' + (pilne ? '' : 'przygaszone') + '" style="padding-left:6px;' +
              (pilne ? 'color:var(--bursztyn)' : '') + '">' + u.wzglednie(z.terminNa) + '</div>' : '') + '</td>' +
            '<td>' + kom(z, 'turniejId', { typ: 'select', opcje: opcjeTurniejow(), puste: false }) + '</td>' +
            '<td>' + kom(z, 'status', { typ: 'select', opcje: PC.seed.STATUSY_ZAMOWIENIA, puste: false }) + '</td>' +
            '<td>' + kom(z, 'pozycjaId', { typ: 'select', opcje: opcjeMagazynu(), puste: false }) + '</td>' +
            '<td>' + kom(z, 'notatki') + '</td>' +
            '<td class="akcje" style="white-space:nowrap">' +
            (z.status !== 'Dostarczone' && z.status !== 'Anulowane'
              ? '<button class="btn btn--maly" data-przyjmij="' + z.id + '">Przyjmij</button> ' : '') +
            '<button class="ikonka" data-usun="' + z.id + '" title="Usuń">🗑</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    root.innerHTML = html;

    root.querySelector('#nowe').onclick = nowe;
    const chk = root.querySelector('#f-zamkniete');
    chk.onchange = () => { pokazZamkniete = chk.checked; render(root); };
    root.querySelectorAll('[data-usun]').forEach((el) => el.onclick = () => usunZamowienie(el.getAttribute('data-usun')));
    root.querySelectorAll('[data-przyjmij]').forEach((el) => el.onclick = () => przyjmij(el.getAttribute('data-przyjmij')));
    u.podepnijKomorki(root);
    root.querySelectorAll('[data-sug]').forEach((el) =>
      el.onclick = () => PC.widoki.magazyn.doZamowienia(s.znajdz('magazyn', el.getAttribute('data-sug'))));
    const wsz = root.querySelector('#dodaj-wszystkie');
    if (wsz) wsz.onclick = () => {
      sugestie.forEach((p) => PC.widoki.magazyn.doZamowienia(p));
      U().toast('Dodano ' + sugestie.length + ' pozycji do zamówień.');
    };
  }

  function kaf(etykieta, wartosc, opis, kolor) {
    return '<div class="kafelek kafelek--' + kolor + '"><div class="kafelek__etykieta">' + PC.util.esc(etykieta) + '</div>' +
      '<div class="kafelek__wartosc">' + wartosc + '</div>' +
      (opis ? '<div class="kafelek__opis">' + PC.util.esc(opis) + '</div>' : '') + '</div>';
  }

  return { tytul: 'Zamówienia', podtytul: 'Co kupić i na kiedy', render, nowe };
})();

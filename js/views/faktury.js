/* Faktury z Fakturowni: lista, PDF, wystawienie i oznaczenie wpłaty (fakturownia.py).
   Widok rysuje się w zakładce „Faktury” w Umowach i fakturach. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.faktury = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  const RODZAJE = { vat: 'Faktura', proforma: 'Proforma', bill: 'Rachunek' };
  const OKRESY = [['this_month', 'Ten miesiąc'], ['last_month', 'Poprzedni miesiąc'], ['this_year', 'Ten rok'], ['last_year', 'Poprzedni rok'], ['all', 'Wszystkie']];
  const STAWKI = [['', 'VAT'], ['23', '23%'], ['8', '8%'], ['5', '5%'], ['0', '0%'], ['zw', 'zw'], ['np', 'np']];
  let okres = 'this_year';
  let koszty = false;
  let szukaj = '';
  let stan = null;      /* {podpiete, konto} */
  let dane = null;      /* {faktury, wiecej} */
  let blad = '';
  let wczytuje = false;

  function zapytaj(sciezka, tresc) {
    return fetch('/api/fakturownia' + sciezka, tresc === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) })
      .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Fakturownia nie odpowiada.'); return d; });
  }

  function kwota(x, waluta) {
    return Number(x || 0).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (waluta === 'PLN' || !waluta ? 'zł' : waluta);
  }

  function wczytaj(cel) {
    wczytuje = true; blad = '';
    zapytaj('').then((s) => {
      stan = s;
      return s.podpiete ? zapytaj('?lista=1&okres=' + okres + (koszty ? '&koszty=1' : '')) : null;
    }).then((d) => { dane = d; }).catch((e) => { dane = null; blad = e.message; stan = stan || { podpiete: true }; })
      .then(() => { wczytuje = false; if (document.body.contains(cel)) rysuj(cel); });
  }

  function render(cel) { stan = null; dane = null; blad = ''; rysuj(cel); }

  function rysuj(cel) {
    const u = U();
    if (!stan) { cel.innerHTML = '<div class="karta"><p class="opis">Wczytuję faktury…</p></div>'; if (!wczytuje) wczytaj(cel); return; }
    if (!stan.podpiete) {
      cel.innerHTML = '<div class="karta">' + u.pusto('Podepnij konto w Fakturowni, a zobaczysz tu faktury i wystawisz nową bez wychodzenia z panelu.',
        '<a class="btn btn--glowny" href="#/ustawienia?karta=fakturownia">Podepnij Fakturownię</a>') + '</div>';
      return;
    }
    cel.innerHTML = '<div class="filtry"><button class="btn btn--glowny" id="fv-nowa">+ Wystaw</button>' +
      '<select id="fv-koszty" aria-label="Rodzaj"><option value="">Sprzedaż</option><option value="1"' + (koszty ? ' selected' : '') + '>Koszty</option></select>' +
      '<select id="fv-okres" aria-label="Okres">' + OKRESY.map((o) => '<option value="' + o[0] + '"' + (okres === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
      '<input type="search" id="fv-szukaj" placeholder="Numer albo kontrahent" value="' + u.esc(szukaj) + '">' +
      '<span class="rozpychacz"></span><button class="btn" id="fv-odswiez">Odśwież</button></div><div id="fv-lista"></div>';
    cel.querySelector('#fv-nowa').onclick = () => nowa(cel);
    cel.querySelector('#fv-odswiez').onclick = () => render(cel);
    cel.querySelector('#fv-koszty').onchange = (e) => { koszty = !!e.target.value; render(cel); };
    cel.querySelector('#fv-okres').onchange = (e) => { okres = e.target.value; render(cel); };
    cel.querySelector('#fv-szukaj').oninput = (e) => { szukaj = e.target.value; rysujListe(cel); };
    rysujListe(cel);
  }

  function rysujListe(cel) {
    const u = U(), box = cel.querySelector('#fv-lista');
    if (blad) { box.innerHTML = '<div class="karta"><p class="profil__blad">' + u.esc(blad) + '</p></div>'; return; }
    const q = u.klucz(szukaj), dzis = u.iso(u.dzis());
    const l = ((dane || {}).faktury || []).filter((f) => !q || u.klucz(f.numer + ' ' + f.nabywca + ' ' + f.sprzedawca).indexOf(q) !== -1);
    if (!l.length) { box.innerHTML = '<div class="karta">' + u.pusto(q ? 'Nic nie pasuje do wyszukiwania.' : 'W tym okresie nie ma faktur.') + '</div>'; return; }
    const zaplacona = (f) => f.status === 'paid';
    box.innerHTML = '<div class="karta"><div class="tabela-otoczka"><table class="tabela"><thead><tr><th>Numer</th><th>Data</th><th>' +
      (koszty ? 'Sprzedawca' : 'Nabywca') + '</th><th class="num">Brutto</th><th>Termin</th><th>Stan</th><th></th></tr></thead><tbody>' +
      l.map((f) => '<tr><td class="mocne">' + u.esc(f.numer) + (f.rodzaj === 'proforma' ? ' ' + u.znacznik('proforma', 'neutralny') : '') + '</td>' +
        '<td>' + u.esc(u.fmtData(f.data)) + '</td><td>' + u.esc(koszty ? f.sprzedawca : f.nabywca) + '</td>' +
        '<td class="num">' + u.esc(kwota(f.brutto, f.waluta)) + '</td><td>' + u.esc(f.termin ? u.fmtData(f.termin) : '') + '</td><td>' +
        (zaplacona(f) ? u.znacznik('zapłacona', 'zielony') : (f.termin && f.termin < dzis && f.rodzaj !== 'proforma' ? u.znacznik('po terminie', 'czerwony') : u.znacznik('czeka na wpłatę', 'bursztyn'))) +
        '</td><td class="akcje">' + (zaplacona(f) ? '' : '<button class="btn btn--maly" data-fv-zaplata="' + f.id + '">Zapłacona</button> ') +
        '<a class="btn btn--maly" href="/api/fakturownia?pdf=' + f.id + '" target="_blank" rel="noopener">PDF</a></td></tr>').join('') +
      '</tbody></table></div>' + (dane.wiecej ? '<p class="male przygaszone">Pokazuję 100 najnowszych. Zawęź okres, żeby zobaczyć starsze.</p>' : '') + '</div>';
    box.querySelectorAll('[data-fv-zaplata]').forEach((b) => { b.onclick = () => {
      const f = l.find((x) => String(x.id) === b.getAttribute('data-fv-zaplata'));
      u.potwierdz('Oznaczyć jako zapłaconą?', f.numer + ', ' + kwota(f.brutto, f.waluta) + '. Zmiana zapisze się w Fakturowni.',
        () => zapytaj('', { akcja: 'zaplata', id: f.id }).then(() => { f.status = 'paid'; rysujListe(cel); u.toast('Zapisane w Fakturowni.'); }).catch((e) => u.toast(e.message, 'blad')), 'Zapłacona');
    }; });
  }

  /* ---------- nowy dokument ---------- */

  function kontrahenci() {
    const w = new Map();
    S().stan().zespoly.forEach((z) => { if (z.klub) w.set(z.klub, { nip: '', email: z.email || '' }); });
    S().stan().partnerzy.forEach((p) => { if (p.nazwa) w.set(p.nazwa, { nip: p.nip || '', email: p.email || '' }); });
    ((dane || {}).faktury || []).forEach((f) => { if (!koszty && f.nabywca && !w.has(f.nabywca)) w.set(f.nabywca, {}); });
    return w;
  }

  function nowa(cel) {
    const u = U(), dzis = u.iso(u.dzis()), klucz = u.uid('panel'), znani = kontrahenci();
    const pole = (id, etykieta, atr, szer) => '<div class="pole' + (szer ? ' pole--pelna' : '') + '"><label for="nf-' + id + '">' + etykieta + '</label><input id="nf-' + id + '" ' + (atr || 'type="text"') + '></div>';
    const wiersz = () => '<div class="nf__poz"><input type="text" data-n="nazwa" placeholder="Za co, np. wpisowe, rocznik 2016" aria-label="Nazwa pozycji">' +
      '<input type="number" data-n="ilosc" value="1" min="0.01" step="0.01" aria-label="Ilość"><input type="number" data-n="brutto" min="0.01" step="0.01" placeholder="brutto zł" aria-label="Cena brutto">' +
      '<select data-n="vat" aria-label="Stawka VAT">' + STAWKI.map((s) => '<option value="' + s[0] + '">' + s[1] + '</option>').join('') + '</select>' +
      '<button class="ikonka" data-n-usun title="Usuń">✕</button></div>';
    u.modal({
      tytul: 'Nowy dokument', szeroki: true,
      tresc: '<div class="siatka-pol"><div class="pole"><label for="nf-rodzaj">Rodzaj</label><select id="nf-rodzaj">' +
        Object.keys(RODZAJE).map((k) => '<option value="' + k + '">' + RODZAJE[k] + '</option>').join('') + '</select></div>' +
        pole('nabywca', 'Nabywca', 'type="text" list="nf-znani" autocomplete="off"') +
        '<datalist id="nf-znani">' + Array.from(znani.keys()).map((n) => '<option value="' + u.esc(n) + '">').join('') + '</datalist>' +
        pole('nip', 'NIP') + pole('email', 'E-mail', 'type="email"') + pole('ulica', 'Ulica i numer') + pole('kod', 'Kod pocztowy') + pole('miejscowosc', 'Miejscowość') +
        pole('data', 'Data wystawienia', 'type="date" value="' + dzis + '"') + pole('sprzedaz', 'Data sprzedaży', 'type="date" value="' + dzis + '"') +
        pole('termin', 'Termin płatności', 'type="date" value="' + u.przesun(dzis, 7) + '"') +
        '<div class="pole pole--pelna"><label>Pozycje</label><div id="nf-pozycje">' + wiersz() + '</div><button class="btn btn--maly" id="nf-dodaj">+ Pozycja</button></div>' +
        '<div id="nf-zw" class="pole--pelna" hidden>' + pole('zwolnienie', 'Podstawa zwolnienia z VAT', 'type="text" placeholder="np. art. 113 ust. 1 ustawy o VAT"', true) + '</div>' +
        pole('uwagi', 'Uwagi na dokumencie', 'type="text" maxlength="256"', true) + '</div><p class="nf__suma">Razem brutto: <strong id="nf-suma">0,00 zł</strong></p><p class="profil__blad" id="nf-blad" hidden></p>',
      stopka: '<span class="rozpychacz"></span><button class="btn btn--cichy" data-zamknij>Anuluj</button><button class="btn btn--glowny" id="nf-wystaw">Wystaw</button>',
      poOtwarciu(root) {
        const $ = (s) => root.querySelector(s);
        const pozycje = () => [].map.call(root.querySelectorAll('.nf__poz'), (w) => { const p = {}; w.querySelectorAll('[data-n]').forEach((el) => { p[el.getAttribute('data-n')] = el.value.trim(); }); return p; });
        const suma = () => pozycje().reduce((a, p) => a + Math.round((+p.ilosc || 0) * (+p.brutto || 0) * 100) / 100, 0);
        const przelicz = () => { $('#nf-suma').textContent = kwota(suma()); $('#nf-zw').hidden = !pozycje().some((p) => p.vat === 'zw'); };
        $('#nf-pozycje').oninput = przelicz;
        $('#nf-pozycje').onclick = (e) => { if (e.target.hasAttribute('data-n-usun')) { e.preventDefault(); if (root.querySelectorAll('.nf__poz').length > 1) e.target.parentNode.remove(); przelicz(); } };
        $('#nf-dodaj').onclick = (e) => { e.preventDefault(); $('#nf-pozycje').insertAdjacentHTML('beforeend', wiersz()); };
        $('#nf-nabywca').onchange = (e) => { const k = znani.get(e.target.value.trim()); if (k) ['nip', 'email'].forEach((x) => { if (k[x] && !$('#nf-' + x).value) $('#nf-' + x).value = k[x]; }); };
        const zle = (t) => { $('#nf-blad').textContent = t; $('#nf-blad').hidden = !t; };
        /* Drugie kliknięcie wysyła: najpierw przycisk pokazuje kwotę i nabywcę do potwierdzenia. */
        const guzik = $('#nf-wystaw');
        let gotowe = '';
        guzik.onclick = () => {
          const d = { akcja: 'wystaw', klucz: klucz, rodzaj: $('#nf-rodzaj').value, pozycje: pozycje() };
          ['nabywca', 'nip', 'email', 'ulica', 'kod', 'miejscowosc', 'data', 'sprzedaz', 'termin', 'uwagi', 'zwolnienie'].forEach((k) => { d[k] = $('#nf-' + k).value.trim(); });
          if (!d.nabywca) return zle('Wpisz nabywcę.');
          if (d.pozycje.some((p) => !p.nazwa || !(+p.ilosc > 0) || !(+p.brutto > 0))) return zle('Uzupełnij nazwę, ilość i cenę każdej pozycji.');
          if (d.pozycje.some((p) => !p.vat)) return zle('Wybierz stawkę VAT przy każdej pozycji.');
          zle('');
          const odcisk = JSON.stringify(d);
          if (gotowe !== odcisk) {
            gotowe = odcisk;
            guzik.textContent = 'Potwierdź: ' + kwota(suma()) + ', ' + d.nabywca;
            return;
          }
          guzik.disabled = true; guzik.textContent = 'Wystawiam…';
          zapytaj('', d).then((r) => { u.zamknijModal(); u.toast('Wystawione: ' + r.faktura.numer + '.'); koszty = false; render(cel); })
            .catch((e) => { guzik.disabled = false; guzik.textContent = 'Wystaw'; gotowe = ''; zle(e.message); });
        };
        root.addEventListener('input', () => { if (gotowe) { gotowe = ''; guzik.textContent = 'Wystaw'; } });
      }
    });
  }

  return { render, zapytaj };
})();

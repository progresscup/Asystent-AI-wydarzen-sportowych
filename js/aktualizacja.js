/* Nowa wersja panelu (aktualizacja.py): karta w Ustawieniach i sprawa u bohatera „Na dziś”. */

window.PC = window.PC || {};

PC.aktualizacja = (function () {
  let stan = { wersja: '', nowa: '' }, trwa = false, blad = '';

  const pytaj = (dane) => fetch('/api/aktualizacja', dane ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) } : { cache: 'no-store' }).then((r) => r.json());

  function przyjmij(d) { if (d && d.ok) stan = { wersja: d.wersja || '', nowa: d.nowa || '' }; }

  function rysuj() {
    const el = document.querySelector('#us-wersja');
    if (!el) return;
    el.hidden = !stan.wersja;
    if (!stan.wersja) return;
    el.innerHTML = '<div><h2>' + (stan.nowa ? 'Jest nowa wersja panelu' : 'Wersja panelu') + '</h2><p class="opis">' +
      (blad ? '<span class="profil__blad">' + PC.util.esc(blad) + '</span>' : trwa ? 'Wgrywam nową wersję. Nie zamykaj panelu.' : stan.nowa ? 'Twoje dane zostają.' : 'Masz najnowszą.') +
      ' <span data-bez-tlumaczenia>' + PC.util.esc(stan.nowa ? stan.wersja + ' → ' + stan.nowa : stan.wersja) + '</span></p></div>' +
      (stan.nowa ? '<button class="btn btn--glowny" id="us-aktualizuj"' + (trwa ? ' disabled' : '') + '>Zaktualizuj</button>' : '<button class="btn" id="us-sprawdz"' + (trwa ? ' disabled' : '') + '>Sprawdź teraz</button>');
    const a = el.querySelector('#us-aktualizuj'), s = el.querySelector('#us-sprawdz');
    if (a) a.onclick = instaluj;
    if (s) s.onclick = () => { s.disabled = true; akcja({ akcja: 'sprawdz' }); };
  }

  function akcja(dane) {
    return pytaj(dane).then((d) => { blad = d.ok ? '' : d.blad || 'Nie udało się. Spróbuj jeszcze raz.'; if (d.ok && dane.akcja === 'sprawdz') przyjmij(d); return d; })
      .catch(() => { blad = 'Panel nie odpowiada. Uruchom go ponownie.'; return {}; })
      .then((d) => { rysuj(); PC.nadzis.odswiez(); return d; });
  }

  function instaluj() {
    if (trwa) return;
    trwa = true; blad = ''; rysuj();
    PC.kopia.teraz().then(() => akcja({ akcja: 'zainstaluj' })).then((d) => {
      if (!d.ok) { trwa = false; rysuj(); return; }
      czekaj(d.wersja, 40);
    });
  }

  /* serwer uruchamia się z nowym kodem, wtedy strona wczytuje się od nowa */
  function czekaj(wersja, razy) {
    setTimeout(() => pytaj().catch(() => ({})).then((d) => {
      if (d.wersja === wersja) { location.reload(); return; }
      if (razy > 1) { czekaj(wersja, razy - 1); return; }
      trwa = false; blad = 'Nowa wersja jest wgrana. Uruchom panel ponownie.'; rysuj();
    }), 1000);
  }

  function start() { pytaj().then((d) => { przyjmij(d); rysuj(); PC.nadzis.odswiez(); }).catch(() => { /* bez sieci panel działa dalej */ }); }

  return { start, rysuj, nowa: () => stan.nowa };
})();

/* Oferta autora panelu: dopasowanie panelu i turnieju do potrzeb organizatora. Jeden blok pod wybranymi zakładkami.
   Przycisk otwiera zapytanie na stronie autora, bez danych turnieju w adresie. Kto przerabia panel, zmienia ADRES albo usuwa ten plik. */

window.PC = window.PC || {};

PC.uslugi = (function () {
  const ADRES = 'https://progresscup.pl/oferta?usluga=panel-dopasowany', ZAKLADKI = ['turnieje', 'usprawnienia', 'ustawienia'];

  /* okno panelu z nazwą, kolorem i logo organizatora */
  function panel(t) {
    const u = PC.util, p = PC.store.stan().profil || {}, nazwa = (t && t.nazwa) || p.skrot || p.nazwa || 'Twój turniej';
    return '<div class="us-panel" style="--k:' + (t ? PC.slajdy.kolorStrony(t) : '#d4b36b') + '" data-bez-tlumaczenia><div>' + (p.logo ? '<img src="' + u.esc(p.logo) + '" alt="">' : '<b>' + u.esc(nazwa) + '</b>') + '<i></i><i></i><i></i><i></i></div><p><b>' + u.esc(nazwa) + '</b><i></i><i></i></p></div>';
  }

  function rysuj(box, widok) {
    box.innerHTML = ZAKLADKI.indexOf(widok) < 0 || /\?/.test(location.hash) ? '' : '<section class="karta us-karta">' + panel(PC.store.aktywnyTurniej()) + '<div class="us-tresc"><h2>Dopasujemy panel i turniej do Twoich potrzeb</h2>' +
      '<a class="btn btn--glowny" target="_blank" rel="noopener" href="' + ADRES + '">Napisz, czego potrzebujesz</a></div></section>';
  }

  return { rysuj };
})();

/* Widok: Marketing - rytm cyklu.

   Jeden ekran ze schematem pracy: co robisz w którym tygodniu przed turniejem,
   jakie są zadania jednorazowe sezonu i jak wygląda plan produkcji materiałów. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.marketing = (function () {
  const U = () => PC.util;
  const S = () => PC.store;


  /* ---------- widok ---------- */

  function render(root) { rysuj(root); }

  function rysuj(root) {
    root.innerHTML = '<div id="tresc-mkt"></div>';
    rysujRytm(root.querySelector('#tresc-mkt'));
  }


  /* ---------- rytm cyklu ---------- */

  function rysujRytm(cel) {
    const u = U();
    let html = '<div class="notka">To jest rytm przepisany z Twojej rozpiski. ' +
      '<strong>Pozycje oznaczone jako „do potwierdzenia" odczytałem z małego druku</strong> i wymagają ' +
      'Twojego sprawdzenia. Rytm wgrywa się przy rozpisywaniu turnieju, a same zadania edytujesz ' +
      'w zakładce Zadania.</div>';

    html += '<div class="karta"><div class="karta__naglowek"><h2>Tydzień po tygodniu przy każdym turnieju</h2></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th>Tydzień</th><th>Zadania</th></tr></thead><tbody>' +
      PC.seed.RYTM_TURNIEJOWY.map((t) => {
        const etykieta = t.tydzien === 0 ? 'tydzień turnieju' :
          Math.abs(t.tydzien) + ' ' + u.odmiana(Math.abs(t.tydzien), 'tydzień', 'tygodnie', 'tygodni') + ' przed';
        return '<tr><td class="mocne">' + etykieta + '</td><td>' +
          t.zadania.map((z) => '<div>' + u.esc(z.tytul) + ' ' + u.znacznik(z.kategoria, 'neutralny') + '</div>').join('') +
          '</td></tr>';
      }).join('') +
      '<tr><td class="mocne">każdy tydzień</td><td>' + u.esc(PC.seed.ZADANIE_COTYGODNIOWE.tytul) + ' ' +
      u.znacznik(PC.seed.ZADANIE_COTYGODNIOWE.kategoria, 'neutralny') + '</td></tr>' +
      '</tbody></table></div></div>';

    html += '<div class="karta"><div class="karta__naglowek"><h2>Zadania jednorazowe sezonu</h2></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th>Tydzień od</th><th>Zadanie</th><th>Kategoria</th><th></th></tr></thead><tbody>' +
      PC.seed.PLAN_SEZONU.map((p) =>
        '<tr><td class="male">' + u.fmtData(p.data) + '</td>' +
        '<td class="mocne">' + u.esc(p.tytul) + '</td>' +
        '<td>' + u.znacznik(p.kategoria, 'neutralny') + '</td>' +
        '<td>' + (p.doPotwierdzenia ? u.znacznik('do potwierdzenia', 'bursztyn') : '') + '</td></tr>'
      ).join('') + '</tbody></table></div>' +
      '<div style="margin-top:12px"><button class="btn btn--maly" id="wgraj-sezon">Wgraj plan sezonu do zadań</button></div>' +
      '</div>';

    html += '<div class="karta"><div class="karta__naglowek"><h2>Plan produkcji materiałów</h2></div>' +
      '<div class="tabela-otoczka"><table class="tabela"><thead><tr>' +
      '<th>Kiedy</th><th>Typ</th><th>Materiał</th><th>Co zawiera</th></tr></thead><tbody>' +
      PC.seed.PLAN_PRODUKCJI.map((p) => {
        const kiedy = p.dni > 0 ? p.dni + ' dni przed' : p.dni === 0 ? 'w dniu turnieju' : Math.abs(p.dni) + ' dni po';
        return '<tr><td class="male mocne">' + kiedy + '</td>' +
          '<td>' + u.znacznik(p.typ, 'niebieski') + '</td>' +
          '<td class="mocne">' + u.esc(p.tytul) + '</td>' +
          '<td class="male przygaszone">' + u.esc(p.opis) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    cel.innerHTML = html;
    cel.querySelector('#wgraj-sezon').onclick = () => {
      let n = 0;
      S().zmien((db) => { n = PC.seed.planSezonu(db); });
      U().toast(n ? 'Dodano ' + n + ' zadań sezonowych.' : 'Wszystkie zadania sezonowe już są.');
    };
  }

  function kaf(etykieta, wartosc, opis, kolor) {
    return '<div class="kafelek kafelek--' + kolor + '"><div class="kafelek__etykieta">' + PC.util.esc(etykieta) + '</div>' +
      '<div class="kafelek__wartosc">' + wartosc + '</div>' +
      (opis ? '<div class="kafelek__opis">' + PC.util.esc(opis) + '</div>' : '') + '</div>';
  }

  return {
    tytul: 'Marketing',
    podtytul: 'Rytm cyklu i plan produkcji',
    render
  };
})();

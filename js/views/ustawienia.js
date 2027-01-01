/* Widok: Ustawienia - podpięcia (podpiecia.js) i kopia danych (kopia.js). Dane organizatora są w Profilu,
   wpisowe w Płatnościach, link do zapisów w zakładce Strona internetowa. */

window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

PC.widoki.ustawienia = (function () {
  const U = () => PC.util;
  const S = () => PC.store;

  function kopiaHTML(k) {
    return k.blad ? '<span class="profil__blad">Kopia się nie zapisała: ' + U().esc(k.blad) + '.</span>'
      : 'Kopia zapisuje się sama w folderze panelu.' + (k.kiedy ? ' Ostatnia: ' + U().esc(k.kiedy) + '.' : '');
  }

  function render(root, params) {
    const u = U(), s = S();
    root.innerHTML = '<div id="podpiecia"></div>' +
      '<div class="karta us-dane"><div><h2>Dane panelu</h2><p class="opis" id="us-kopia">' + kopiaHTML(PC.kopia.stan()) + '</p></div>' +
      '<button class="btn" id="eksport">Pobierz kopię</button>' +
      '<button class="btn" id="import">Wczytaj kopię</button>' +
      '<button class="btn btn--gro" id="wyczysc">Wyczyść wszystko</button></div>' +
      '<div class="karta us-dane" id="us-wersja" hidden></div>';
    PC.aktualizacja.rysuj();
    PC.podpiecia.render(root.querySelector('#podpiecia'), (params || {}).karta);
    PC.kopia.nasluchuj((k) => { const el = document.querySelector('#us-kopia'); if (el) el.innerHTML = kopiaHTML(k); });

    root.querySelector('#eksport').onclick = () => u.toast('Zapisano ' + s.eksportJSON());
    root.querySelector('#import').onclick = () => u.potwierdz('Wczytać kopię z pliku?', 'Plik zastąpi to, co jest teraz w panelu.',
      () => u.wczytajPlik('.json,application/json', (tresc) => {
        try { s.importJSON(tresc); u.toast('Dane wczytane.'); } catch (e) { u.toast('Nie udało się wczytać: ' + e.message, 'blad'); }
      }), 'Wczytaj');
    root.querySelector('#wyczysc').onclick = () => u.potwierdz('Wyczyścić wszystkie dane?',
      'Znikną turnieje, zespoły, magazyn, partnerzy i profil. Ostatnia kopia zostaje w folderze panelu.',
      () => { s.wyczysc(); u.toast('Panel wyczyszczony.'); }, 'Tak, wyczyść');
  }

  return { tytul: 'Ustawienia', podtytul: 'Podpięcia i kopia danych', render };
})();

/* Układ „wniosku”, wspólny dla zakładek z dużą liczbą pól.

   Po lewej spis części z numerem i postępem, po prawej części jedna pod drugą. Kliknięcie w spisie przewija do części,
   a spis podświetla tę, która jest na ekranie.

   rysuj(root, { powrot: {adres, nazwa}, tytul: () => '', dopisek: html, akcje: html,
                 dzialy: () => [{ tytul, dopisek, pozycje: [{ id, tytul, jest, z }] }], idz: (id) => {},
                 sekcje: () => [{ id, tytul, jest, z, html: () => '' }] })
   `obok`: id części, która na szerokim ekranie stoi w prawej kolumnie i nie przewija się z polami.
   `dzialy`: dalsza część spisu, zakładki z postępem; kliknięcie woła idz(id) albo przewija do części o tym samym id.
   sekcja z `bezSpisu` nie ma pozycji w spisie ani numeru.
   `z` puste albo 0: część bez licznika. odswiez(root) po cichym zapisie przelicza tylko nagłówek i postęp. */

window.PC = window.PC || {};

PC.wniosek = (function () {
  let widok = null, przewijanie = null;

  function ile(x) {
    if (!x.z) return x.jest && x.z !== undefined ? '<span class="wn__ile">' + x.jest + '</span>' : '';
    return '<span class="wn__ile' + (x.jest >= x.z ? ' wn__ile--ok' : '') + '">' + (x.jest >= x.z ? '✓' : x.jest + ' z ' + x.z) + '</span>';
  }

  const gotowe = (x) => x.z ? ile(x) : '<span class="wn__ile">brak</span>';

  function rysuj(root, opcje) {
    const u = PC.util, l = opcje.sekcje(), numer = l.filter((x) => !x.bezSpisu), dzialy = opcje.dzialy ? opcje.dzialy() : [];
    root.innerHTML = '<div class="wn__gora">' + (opcje.powrot ? '<a class="wn__powrot" href="' + opcje.powrot.adres + '">← ' + u.esc(opcje.powrot.nazwa) + '</a>' : '') +
      '<h2 data-wn-tytul>' + u.esc(opcje.tytul()) + '</h2><span class="male przygaszone">' + (opcje.dopisek || '') + '</span><span class="rozpychacz"></span>' + (opcje.akcje || '') + '</div>' +
      '<div class="wn' + (opcje.obok ? ' wn--obok' : '') + '"><nav class="wn__spis" aria-label="Części">' + numer.map((x, i) =>
        '<button type="button" data-wn="' + x.id + '"><span class="wn__nr">' + (i + 1) + '</span><span>' + u.esc(x.tytul) + '</span><span data-wn-ile="' + x.id + '">' + ile(x) + '</span></button>').join('') +
      dzialy.map((d, i) => '<div class="wn__dzial"><span>' + u.esc(d.tytul) + '</span><span data-wn-dzial="' + i + '">' + d.dopisek + '</span></div>' + d.pozycje.map((x) =>
        '<button type="button" class="wn__zakladka" data-wn-idz="' + x.id + '"><img src="img/ikony/' + x.id + '.png" alt=""><span>' + u.esc(x.tytul) + '</span><span data-wn-gotowe="' + x.id + '">' + gotowe(x) + '</span></button>').join('')).join('') +
      '</nav><div class="wn__czesci" style="--wierszy:' + (l.length - 1) + '">' + l.map((x, i) => '<section class="karta wn__sekcja' + (x.id === opcje.obok ? ' wn__sekcja--obok' : '') + '" id="wn-' + x.id + '"><div class="karta__naglowek"><h2>' + (x.bezSpisu ? '' : '<span class="wn__nr">' + (numer.indexOf(x) + 1) + '</span>') + u.esc(x.tytul) + '</h2></div>' + x.html() + '</section>').join('') + '</div></div>';
    widok = { root: root, opcje: opcje };
    root.querySelectorAll('[data-wn]').forEach((b) => { b.onclick = () => {
      document.getElementById('wn-' + b.getAttribute('data-wn')).scrollIntoView({ block: 'start' });
    }; });
    root.querySelectorAll('[data-wn-idz]').forEach((b) => { b.onclick = () => opcje.idz(b.getAttribute('data-wn-idz')); });
    if (przewijanie) window.removeEventListener('scroll', przewijanie);
    przewijanie = () => {
      if (!document.body.contains(root.querySelector('.wn'))) { window.removeEventListener('scroll', przewijanie); przewijanie = null; return; }
      const s = Array.from(root.querySelectorAll('.wn__sekcja')).filter((x) => getComputedStyle(x).position !== 'sticky');
      const naDole = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const teraz = naDole ? s[s.length - 1] : s.filter((x) => x.getBoundingClientRect().top < 200).pop() || s[0];
      root.querySelectorAll('[data-wn]').forEach((b) => {
        const on = 'wn-' + b.getAttribute('data-wn') === teraz.id;
        if (on === b.classList.contains('is-aktywna')) return;
        b.classList.toggle('is-aktywna', on);
        const spis = b.parentNode;      /* na telefonie spis przewija się w bok razem ze stroną */
        if (on && spis.scrollWidth > spis.clientWidth) spis.scrollLeft = b.offsetLeft - 14;
      });
    };
    window.addEventListener('scroll', przewijanie, { passive: true });
    przewijanie();
  }

  function odswiez(root) {
    if (!widok || widok.root !== root) return;
    root.querySelector('[data-wn-tytul]').textContent = widok.opcje.tytul();
    widok.opcje.sekcje().forEach((x) => { const el = root.querySelector('[data-wn-ile="' + x.id + '"]'); if (el) el.innerHTML = ile(x); });
    if (widok.opcje.dzialy) widok.opcje.dzialy().forEach((d, i) => { root.querySelector('[data-wn-dzial="' + i + '"]').innerHTML = d.dopisek;
      d.pozycje.forEach((x) => { root.querySelector('[data-wn-gotowe="' + x.id + '"]').innerHTML = gotowe(x); }); });
  }

  return { rysuj: rysuj, odswiez: odswiez };
})();

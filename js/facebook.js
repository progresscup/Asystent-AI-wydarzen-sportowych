/* Facebook: posty z kalendarza komunikacji idą na stronę turnieju (facebook.py).
   Pozycja kalendarza dostaje pole `fb`: {id, kiedy, tresc, adres}. `kiedy` i `tresc` to stan wysłany na Facebooka,
   więc po każdej zmianie w panelu widać, że tam czeka jeszcze stara wersja. */

window.PC = window.PC || {};

PC.facebook = (function () {
  const U = () => PC.util;
  let polaczone = null;     // null = jeszcze nie wiadomo

  function zapytaj(tresc) {
    return fetch('/api/facebook', tresc ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) } : { cache: 'no-store' })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Facebook nie odpowiada.');
        if (d.polaczone !== undefined) polaczone = d.polaczone;
        return d;
      });
  }

  /* Czas posta w sekundach, według strefy tego komputera. */
  function kiedy(dzien, godz) { return Math.round(new Date(dzien + 'T' + (godz || '18:00') + ':00').getTime() / 1000); }

  /* Posty zaplanowane przed zapisem zdjęć w panelu nie mają listy: wtedy zdjęć nie porównujemy. */
  const inneZdjecia = (p) => !!p.fb && p.fb.zdjecia !== undefined && p.fb.zdjecia !== (p.zdjecia || []).join(' ');

  function stan(p, dzien, tresc) {
    const f = p.fb;
    if (!f || !f.id) return '';
    if (f.adres !== undefined) return 'opublikowany';
    return f.kiedy === kiedy(dzien, p.godz) && f.tresc === tresc && !inneZdjecia(p) ? 'zaplanowany' : 'zmieniony';
  }

  /* Zdjęcia idą po kolei, bo strona dużych plików naraz zapycha łącze. Zaplanowany post nie przyjmuje nowych zdjęć,
     więc po ich zmianie najpierw powstaje nowy, a potem znika stary. */
  function wyslij(p, dzien, tresc, postep) {
    const czas = kiedy(dzien, p.godz), lista = p.zdjecia || [], stary = p.fb && p.fb.id, nowy = !stary || inneZdjecia(p);
    return (nowy ? lista : []).reduce((a, src, i) => a.then((l) => {
      postep('Wysyłam zdjęcie ' + (i + 1) + ' z ' + lista.length + '…');
      return fetch(src).then((r) => { if (!r.ok) throw new Error('Nie odczytałem zdjęcia ' + (i + 1) + '.'); return r.blob(); })
        .then((b) => PC.obrazy.zmniejsz(b, { maks: 2048 })).then((d) => zapytaj({ akcja: 'zdjecie', dane: d })).then((d) => l.concat(d.zdjecie));
    }), Promise.resolve([])).then((zdjecia) => {
      postep('Planuję post…');
      return zapytaj({ akcja: 'zaplanuj', id: nowy ? '' : stary, tresc: tresc, kiedy: czas, zdjecia: zdjecia });
    }).then((d) => {
      PC.store.aktualizuj('komunikacja', p.id, { fb: { id: d.id, kiedy: czas, tresc: tresc, zdjecia: nowy ? lista.join(' ') : p.fb.zdjecia } });
      if (stary && nowy) return zapytaj({ akcja: 'cofnij', id: stary }).catch(() => { throw new Error('Nowa wersja czeka na Facebooku, ale stara też tam została. Usuń ją w Planerze Facebooka.'); });
    });
  }

  function cofnij(p) {
    return zapytaj({ akcja: 'cofnij', id: p.fb.id }).then(() => PC.store.aktualizuj('komunikacja', p.id, { fb: null }));
  }

  /* Posty, których godzina minęła: gdy Facebook potwierdzi publikację, pozycja odhacza się sama. */
  let pytane = 0;
  function sprawdzWyslane(lista) {
    const teraz = Date.now() / 1000, czekaja = lista.filter((p) => p.fb && p.fb.id && p.fb.adres === undefined && p.fb.kiedy < teraz);
    if (!czekaja.length || Date.now() - pytane < 60000) return;
    pytane = Date.now();
    zapytaj({ akcja: 'opublikowane', id: czekaja.map((p) => p.fb.id) }).then((d) => {
      const gotowe = czekaja.filter((p) => d.opublikowane[p.fb.id] !== undefined);
      if (gotowe.length) PC.store.zmien((db) => gotowe.forEach((p) => {
        const x = db.komunikacja.find((y) => y.id === p.id);
        if (x) { x.fb = Object.assign({}, x.fb, { adres: d.opublikowane[p.fb.id] }); x.zrobione = true; }
      }));
    }).catch(() => {});
  }

  /* Pasek w oknie publikacji. odswiez() rysuje okno od nowa po zmianie. */
  function pasek(root, p, dzien, tresc, odswiez) {
    const u = U(), rysuj = () => {
      const st = stan(p, dzien, tresc), adres = (p.fb || {}).adres;
      root.innerHTML = '<div class="fb-pasek"><strong>Facebook</strong>' +
        (st === 'opublikowany' ? u.znacznik('opublikowany', 'zielony') + (adres ? ' <a href="' + u.esc(adres) + '" target="_blank" rel="noopener">Zobacz post</a>' : '')
          : st === 'zaplanowany' ? u.znacznik('zaplanowany', 'zielony') + ' <button class="btn btn--maly" data-fb="cofnij">Cofnij</button>'
            : st === 'zmieniony' ? u.znacznik('na Facebooku jest starsza wersja', 'bursztyn') + ' <button class="btn btn--maly btn--glowny" data-fb="wyslij">Zaktualizuj</button> <button class="btn btn--maly" data-fb="cofnij">Cofnij</button>'
              : polaczone ? '<button class="btn btn--maly btn--glowny" data-fb="wyslij">Zaplanuj na Facebooku</button>'
                : '<a class="btn btn--maly" href="#/ustawienia?karta=facebook" data-fb="polacz">Połącz z Facebookiem</a>') + '</div>';
      const el = (n) => root.querySelector('[data-fb="' + n + '"]');
      const zajmij = (co) => { root.querySelectorAll('button').forEach((b) => { b.disabled = true; }); return co; };
      if (el('wyslij')) el('wyslij').onclick = (e) => {
        zajmij();
        wyslij(p, dzien, tresc, (t) => { e.target.textContent = t; })
          .then(() => { u.toast('Post czeka na Facebooku.'); odswiez(); }).catch((x) => { u.toast(x.message, 'blad'); if (root.isConnected) rysuj(); });
      };
      if (el('cofnij')) el('cofnij').onclick = () => { zajmij(); cofnij(p).then(() => { u.toast('Post zdjęty z Facebooka.'); odswiez(); }).catch((x) => { u.toast(x.message, 'blad'); if (root.isConnected) rysuj(); }); };
    };
    if (polaczone === null || !polaczone) zapytaj().catch(() => { polaczone = false; }).then(() => { if (root.isConnected) rysuj(); });
    else rysuj();
  }

  return { zapytaj, stan, pasek, cofnij, sprawdzWyslane };
})();

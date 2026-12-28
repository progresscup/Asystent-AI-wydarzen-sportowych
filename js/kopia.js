/* Panel turniejowy
   kopia.js - kopia danych robi się sama.

   Dane panelu żyją w pamięci jednej przeglądarki, więc po każdej zmianie odkładamy całą bazę do
   stan/kopie/ na tym komputerze: jeden plik na dzień, dwa tygodnie wstecz. Gdy panel startuje pusty
   (inna przeglądarka, wyczyszczona historia), proponuje wczytanie ostatniej kopii.

   Druga rzecz: gdy baza zmieni się w innej karcie tej samej przeglądarki, ta karta wczytuje
   ją od nowa. Bez tego karta otwarta wcześniej nadpisałaby nowsze dane przy pierwszym kliknięciu. */

window.PC = window.PC || {};

PC.kopia = (function () {
  const PO_MS = 4000;
  let czeka = null;
  let stan = { kiedy: '', blad: '' };
  let gdyZmiana = null;         // Ustawienia pokazują godzinę ostatniej kopii

  const pusta = (d) => !d.turnieje.length && !d.zespoly.length && !d.partnerzy.length && !Object.keys(d.profil || {}).length;

  function ustaw(s) { stan = s; if (gdyZmiana) gdyZmiana(stan); }

  function odloz() {
    clearTimeout(czeka); czeka = null;
    const baza = PC.store.stan();
    if (pusta(baza)) return Promise.resolve();
    return fetch('/api/kopia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baza: baza }) })
      .then((r) => r.json())
      .then((j) => ustaw(j.ok ? { kiedy: j.kiedy, blad: '' } : { kiedy: stan.kiedy, blad: j.blad || 'serwer nie przyjął kopii' }))
      .catch(() => ustaw({ kiedy: stan.kiedy, blad: 'serwer panelu nie odpowiada' }));
  }

  function planuj() { clearTimeout(czeka); czeka = setTimeout(odloz, PO_MS); }

  window.addEventListener('storage', (e) => {
    if (e.key !== PC.store.KLUCZ || !e.newValue) return;
    const byla = PC.store.stan().idBazy;
    PC.store.wczytaj();
    if (PC.store.stan().idBazy !== byla) { location.reload(); return; }      /* w innej karcie zmieniono organizację */
    PC.store.odswiez();
  });

  window.addEventListener('load', () => {
    const nowa = PC.store.czyNowa();
    fetch('/api/kopia' + (nowa ? '?baza=1' : ''), { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (j.kiedy) ustaw({ kiedy: j.kiedy, blad: '' });
      if (!nowa || !j.baza) { if (!nowa) planuj(); return; }
      PC.util.potwierdz('Wczytać Twoje dane?', 'Na tym komputerze jest kopia panelu z ' + j.kiedy + '. Ta przeglądarka jest jeszcze pusta.',
        () => { PC.store.importJSON(JSON.stringify(j.baza)); (j.inne || []).forEach(PC.store.odlozOrg); PC.store.odswiez(); PC.util.toast('Dane wczytane.'); }, 'Wczytaj');
    }).catch(() => {});
  });

  return { planuj, teraz: odloz, stan: () => stan, nasluchuj: (fn) => { gdyZmiana = fn; } };
})();

/* Poczta: maile ze ścieżki idą przez Gmaila (poczta.py), z guzika albo same w dniu i o godzinie kroku.
   Krok ścieżki dostaje pola: `auto` (wyślij sam), `grupa` (do kogo), `bez` i `wybrani` (adresy odznaczone i zaznaczone
   ręcznie), `zalaczniki` [{id, nazwa, rozmiar}]. Panel przysyła serwerowi gotowe maile po każdej zmianie danych,
   więc automat działa także przy zamkniętej przeglądarce. */

window.PC = window.PC || {};

PC.poczta = (function () {
  const U = () => PC.util;
  const S = () => PC.store;
  const M = () => PC.maile;

  let konto = null;          // stan z serwera; null = jeszcze nie wiadomo
  let ostatnia = '';         // co ostatnio poszło do kolejki
  let odrzucone = {};
  let czasomierz = null;

  function zapytaj(tresc) {
    return fetch('/api/gmail', tresc ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tresc) } : { cache: 'no-store' })
      .then((r) => r.json()).then((d) => {
        if (!d.ok) throw new Error(d.blad || 'Gmail nie odpowiada.');
        if (d.polaczone !== undefined) { konto = d; if (d.odrzucone) odrzucone = d.odrzucone; }
        return d;
      });
  }

  /* ---------- odbiorcy ---------- */

  const GRUPY = [
    ['wszyscy', 'Wszystkie zespoły'], ['bez-wplaty', 'Bez opłaty rejestracyjnej'], ['zaliczka', 'Po opłacie rejestracyjnej'],
    ['niepelne', 'Bez pełnego wpisowego'], ['bez-ilosci', 'Bez podanej liczby zawodników'], ['dawni', 'Kluby z poprzednich edycji'], ['wybrani', 'Tylko zaznaczeni']
  ];
  const GRUPA_MAILA = {
    pierwszenstwo: 'dawni', zaproszenie: 'dawni', rejestracyjna: 'bez-wplaty', wpisowe: 'zaliczka', doplata: 'niepelne',
    'ilosciowy-2': 'bez-ilosci', 'ilosciowy-3': 'bez-ilosci', noclegi: 'wybrani', nagroda: 'wybrani'
  };
  const typ = (k) => k.typ || 'Trenerzy';
  const grupyKroku = (k) => typ(k) === 'Trenerzy' ? GRUPY : [['wszyscy', 'Wszyscy'], ['wybrani', 'Tylko zaznaczeni']];
  function grupa(k) {
    const id = k.grupa || (typ(k) === 'Trenerzy' && GRUPA_MAILA[k.szablonId]) || 'wszyscy';
    return grupyKroku(k).some((g) => g[0] === id) ? id : 'wszyscy';
  }

  const czysty = (a) => String(a || '').trim().toLowerCase();
  const poprawny = (a) => /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a);

  /* [{adres, nazwa, jest}] - cała grupa kroku, `jest` mówi, czy mail do niej idzie. Jeden adres to jeden mail. */
  function odbiorcy(k) {
    const s = S(), d = s.stan(), g = grupa(k), lista = [];
    const dodaj = (adres, nazwa) => {
      const a = czysty(adres);
      if (!a) return;
      const jest = lista.find((x) => x.adres === a);
      if (jest) { if (nazwa && jest.nazwa.split(', ').indexOf(nazwa) < 0) jest.nazwa += ', ' + nazwa; } else lista.push({ adres: a, nazwa: nazwa || '' });
    };
    if (typ(k) === 'Trenerzy') {
      const zespoly = s.zespolyTurnieju(k.turniejId).filter((z) => z.status !== 'Rezygnacja');
      const pelna = Number(d.ustawienia.wpisowe || 0), wplata = (z) => Number(z.wplacono || 0);
      if (g === 'dawni') {
        const obecne = zespoly.map((z) => czysty(z.email));
        d.zespoly.filter((z) => z.turniejId !== k.turniejId && obecne.indexOf(czysty(z.email)) < 0).forEach((z) => dodaj(z.email, z.klub));
      } else {
        zespoly.filter((z) => g === 'bez-wplaty' ? wplata(z) <= 0
          : g === 'zaliczka' ? wplata(z) > 0 && wplata(z) < pelna
            : g === 'niepelne' ? wplata(z) < pelna || !pelna
              : g === 'bez-ilosci' ? !Number(z.liczbaZawodnikow) : true).forEach((z) => dodaj(z.email, z.klub));
      }
    } else if (typ(k) === 'Sponsorzy') {
      PC.widoki.partnerzy.turniejowi(k.turniejId).forEach((p) => dodaj(p.email, p.nazwa));
    } else {
      const t = (d.typyMaili || []).find((x) => x.nazwa === typ(k));
      (t ? t.adresy : []).forEach((a) => dodaj(a, ''));
    }
    const bez = k.bez || [], wybrani = k.wybrani || [];
    lista.forEach((x) => { x.zly = !poprawny(x.adres); x.jest = !x.zly && (g === 'wybrani' ? wybrani.indexOf(x.adres) > -1 : bez.indexOf(x.adres) < 0); });
    return lista.sort((a, b) => (a.nazwa || a.adres).localeCompare(b.nazwa || b.adres, 'pl'));
  }

  /* ---------- gotowy mail ---------- */

  function gotowy(k) {
    const m = M().mail(k), w = (x) => PC.widoki.mailing.wypelnij(x, k.turniejId);
    return { id: k.id, temat: w(m.temat), tresc: w(m.tresc), zalaczniki: (k.zalaczniki || []).map((z) => ({ id: z.id, nazwa: z.nazwa })),
      adresaci: odbiorcy(k).filter((x) => x.jest).map((x) => x.adres) };
  }

  /* Czego brakuje, żeby mail mógł wyjść. */
  function brak(k) {
    const g = gotowy(k), calosc = g.temat + '\n' + g.tresc;
    if (!g.temat.trim() || !g.tresc.trim()) return 'wpisz temat i treść';
    if (/\[uzupełnij|\{\{/.test(calosc)) return 'uzupełnij treść';
    if (/w załączniku|dołączam/i.test(calosc) && !g.zalaczniki.length) return 'dodaj załącznik';
    if (!g.adresaci.length) return 'brak odbiorców';
    return '';
  }

  function godzina(k) { const x = /(\d{1,2}):(\d\d)/.exec(k.pora || ''); return x ? x[1].padStart(2, '0') + ':' + x[2] : ''; }
  function kiedy(k) {
    const data = M().dataKroku(S().znajdz('turnieje', k.turniejId), k);
    return data ? Math.round(new Date(data + 'T' + (godzina(k) || '09:00') + ':00').getTime() / 1000) : 0;
  }

  /* {typ: 'ok'|'blad'|'trwa'|'czeka'|'', tekst} */
  function stanKroku(k) {
    const w = konto && konto.wyslane[k.id], q = konto && konto.kolejka[k.id], ile = w ? Object.keys(w.adresy).length : 0;
    if (q && q.reczny) return { typ: 'trwa', tekst: 'wysyłam… ' + ile };
    if (w && w.blad) return { typ: 'blad', tekst: w.blad };
    if (w && w.koniec) {
      const zle = Object.keys(w.bledy || {}).length;
      return { typ: zle ? 'blad' : 'ok', tekst: 'wysłany do ' + ile + (zle ? ', nie doszedł do ' + zle : '') };
    }
    if (!k.auto || k.wyslano) return { typ: '', tekst: '' };
    if (konto && !konto.polaczone) return { typ: 'blad', tekst: 'nie wyjdzie: Gmail niepołączony' };
    const b = !M().dataKroku(S().znajdz('turnieje', k.turniejId), k) ? 'brak daty' : (w && w.przepadl) || (kiedy(k) * 1000 < Date.now() && !q ? 'termin już minął' : '') || brak(k) || (!q && odrzucone[k.id]);
    if (b) return { typ: 'blad', tekst: 'nie wyjdzie: ' + b };
    if (q && q.blad) return { typ: 'blad', tekst: q.blad };
    return { typ: 'czeka', tekst: 'wyjdzie sam' };
  }

  /* ---------- kolejka automatu ---------- */

  function naKolejke() {
    return S().stan().kroki.filter((k) => k.auto && !k.wyslano && M().mail(k) && kiedy(k) && !brak(k)).map((k) => Object.assign(gotowy(k), { kiedy: kiedy(k) }));
  }

  function synchronizuj() {
    if (!konto || !konto.polaczone) return;
    const pozycje = naKolejke(), slad = JSON.stringify(pozycje);
    if (slad === ostatnia) return;
    zapytaj({ akcja: 'kolejka', baza: S().stan().idBazy || 'panel', pozycje: pozycje }).then(() => { ostatnia = slad; odswiezWidok(); }).catch(() => {});
  }

  function odswiezWidok() {
    if (location.hash.indexOf('#/mailing') === 0) PC.widoki.mailing.odrysuj();
  }

  /* Maile wysłane przez serwer odhaczają się w ścieżce same. */
  function odbierz() {
    const gotowe = S().stan().kroki.filter((k) => !k.wyslano && konto.wyslane[k.id] && konto.wyslane[k.id].koniec && Object.keys(konto.wyslane[k.id].adresy).length);
    gotowe.forEach((k) => S().aktualizujCicho('kroki', k.id, { wyslano: true, dataWyslania: U().iso(new Date(konto.wyslane[k.id].koniec * 1000)) }));
    return gotowe.length;
  }

  function sprawdz() {
    const przed = JSON.stringify(konto);
    return zapytaj().then(() => {
      const nowe = odbierz();
      synchronizuj();
      if (nowe || JSON.stringify(konto) !== przed) odswiezWidok();
      const trwa = Object.keys(konto.kolejka).some((i) => konto.kolejka[i].reczny);
      clearTimeout(czasomierz);
      czasomierz = setTimeout(sprawdz, trwa ? 1200 : 30000);
    }).catch(() => { clearTimeout(czasomierz); czasomierz = setTimeout(sprawdz, 30000); });
  }

  let czasZmian = null;
  function start() {
    sprawdz();
    S().nasluchuj(() => { clearTimeout(czasZmian); czasZmian = setTimeout(synchronizuj, 1500); });
  }

  /* ---------- czynności ---------- */

  function wyslij(k) {
    const g = gotowy(k), w = (konto.wyslane[k.id] || {}).adresy || {}, zostalo = g.adresaci.filter((a) => !w[a]).length, b = brak(k), u = U();
    if (b) { u.toast('Mail nie wyjdzie: ' + b + '.', 'blad'); return; }
    if (!zostalo) { u.toast('Wszyscy z listy już dostali tego maila.', 'blad'); return; }
    u.potwierdz('Wysłać do ' + zostalo + ' ' + u.odmiana(zostalo, 'osoby', 'osób', 'osób') + '?', '„' + g.temat + (konto.adres ? '”, z adresu ' + konto.adres : '”, z Twojego Gmaila') + '. Każdy dostanie osobnego maila.',
      () => zapytaj(Object.assign(g, { akcja: 'wyslij', baza: S().stan().idBazy || 'panel' })).then(() => { odswiezWidok(); setTimeout(sprawdz, 700); }).catch((e) => u.toast(e.message, 'blad')), 'Wyślij');
  }

  function doMnie(k) {
    const g = gotowy(k);
    return zapytaj(Object.assign(g, { akcja: 'do-mnie', adres: (S().stan().profil || {}).email || '' })).then((d) => U().toast('Mail wysłany na ' + d.adres + '.')).catch((e) => U().toast(e.message, 'blad'));
  }

  function dodajPlik(k, plik, wiecej) {
    if (plik.size > 18 * 1024 * 1024) return Promise.reject(new Error('Plik jest za duży. Gmail przyjmuje razem do 18 MB.'));
    return new Promise((ok, zle) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => zle(new Error('Nie udało się odczytać pliku.')); r.readAsDataURL(plik); })
      .then((dane) => zapytaj({ akcja: 'zalacznik', dane: dane }))
      .then((d) => S().aktualizuj('kroki', k.id, { zalaczniki: (S().znajdz('kroki', k.id).zalaczniki || []).concat(Object.assign({ id: d.id, nazwa: plik.name, rozmiar: d.rozmiar }, wiecej)) }));
  }

  function usunPlik(k, id) {
    S().aktualizuj('kroki', k.id, { zalaczniki: (k.zalaczniki || []).filter((z) => z.id !== id) });
    /* ten sam plik może wisieć przy kroku skopiowanym do innej edycji */
    if (!S().stan().kroki.some((x) => (x.zalaczniki || []).some((z) => z.id === id))) zapytaj({ akcja: 'usun-zalacznik', id: id }).catch(() => {});
  }

  return { zapytaj, sprawdz, start, stan: () => konto, grupa, grupyKroku, odbiorcy, brak, godzina, kiedy, stanKroku, wyslij, doMnie, dodajPlik, usunPlik,
    zapomnij: (id) => zapytaj({ akcja: 'zapomnij', id: id }) };
})();

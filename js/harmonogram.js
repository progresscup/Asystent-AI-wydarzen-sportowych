/* Panel turniejowy
   harmonogram.js - czytanie harmonogramu meczów z pliku PDF albo z wklejonego tekstu.

   Typowy układ harmonogramu:
     Sobota - grupa A i B
     Godzina | Boisko I | Boisko II | Boisko III
     08:10   Klub Alfa – Klub Beta   Klub Gama – ...   ...

   Dwie rzeczy są trudne i obie są tu rozwiązane:
   1. Przy odczycie PDF komórki jednego wiersza sklejają się w jedną linię, więc nie wiadomo,
      gdzie kończy się jedna nazwa, a zaczyna druga. Rozstrzyga to słownik klubów z kartoteki:
      dopasowujemy najdłuższą pasującą nazwę, dzięki czemu „Klub Gama II" wygrywa z „Klub Gama".
   2. Część plików rozbija komórki na osobne linie. Oba układy wchodzą tym samym parserem. */

window.PC = window.PC || {};

PC.harmonogram = (function () {

  const klucz = (s) => PC.util.klucz(s);

  function parsuj(tekst, kluby) {
    const linie = String(tekst).replace(/\r/g, '').split('\n');
    const wzorzecGodziny = /^\s*(\d{1,2}:\d{2})\s*(.*)$/;
    const boiska = [];
    const mecze = [];
    const nierozpoznane = [];
    let dzien = '';

    const slownik = (kluby || [])
      .filter(Boolean)
      .slice()
      .sort((a, b) => b.length - a.length)
      .map((k) => ({ nazwa: k, k: klucz(k) }))
      .filter((s) => s.k);

    /* dzieli sklejony wiersz na kolejne kluby, korzystając ze słownika */
    function poKlubach(fragment) {
      let reszta = klucz(fragment);
      const out = [];
      let bezpiecznik = 0;
      while (reszta.length && bezpiecznik++ < 60) {
        const trafienie = slownik.find((s) => reszta.indexOf(s.k) === 0);
        if (!trafienie) { reszta = reszta.slice(1).trim(); continue; }
        out.push(trafienie.nazwa);
        reszta = reszta.slice(trafienie.k.length).trim();
      }
      return out;
    }

    const poMysliniku = (fragment) =>
      fragment.split(/\s+[–—-]\s+/).map((x) => x.trim()).filter(Boolean);

    let godzina = '';
    let kolejka = [];

    function domknij() {
      if (!godzina || !kolejka.length) { kolejka = []; return; }
      if (kolejka.length % 2 === 1) nierozpoznane.push(godzina);
      for (let i = 0; i + 1 < kolejka.length; i += 2) {
        mecze.push({
          godzina: godzina,
          boisko: boiska[Math.floor(i / 2)] || String(Math.floor(i / 2) + 1),
          zespolA: kolejka[i],
          zespolB: kolejka[i + 1],
          dzien: dzien
        });
      }
      kolejka = [];
    }

    linie.forEach((linia) => {
      const l = linia.trim();
      if (!l) return;

      if (/^(sobota|niedziela|piątek|piatek)/i.test(l)) {
        domknij();
        dzien = l.split(/\s+[-–]\s+/)[0].trim();
        return;
      }

      const naglowkiBoisk = l.match(/Boisko\s+[IVX0-9]+/gi);
      if (naglowkiBoisk && !wzorzecGodziny.test(l)) {
        naglowkiBoisk.forEach((b) => { if (boiska.indexOf(b) === -1) boiska.push(b); });
        return;
      }

      const m = wzorzecGodziny.exec(linia.replace(/^\s+/, ''));
      if (m) {
        domknij();
        godzina = m[1];
        const reszta = m[2];
        if (reszta && reszta.trim()) {
          /* najpewniejszy podział to tabulator albo dwie spacje: jedna komórka na boisko */
          const komorki = reszta.split(/\t+|\s{2,}/).map((x) => x.trim()).filter(Boolean);
          if (komorki.length > 1) {
            komorki.forEach((k) => {
              const para = poMysliniku(k);
              if (para.length === 2) kolejka = kolejka.concat(para);
              else kolejka = kolejka.concat(poKlubach(k));
            });
          } else {
            const zeSlownika = poKlubach(reszta);
            kolejka = zeSlownika.length >= 2 ? zeSlownika : poMysliniku(reszta);
          }
        }
        return;
      }

      /* osobna linia z jedną parą, gdy PDF rozbił komórki */
      if (godzina && /[–—-]/.test(l)) {
        const para = poMysliniku(l);
        if (para.length === 2) kolejka = kolejka.concat(para);
      }
    });
    domknij();

    return { mecze: mecze, boiska: boiska, dzien: dzien, nierozpoznane: nierozpoznane };
  }

  /* ---------- odczyt tekstu z pliku PDF ----------
     Działa na plikach, w których tekst jest tekstem, a nie obrazkiem. Strumienie spakowane
     rozpakowuje wbudowany DecompressionStream. Gdy plik okaże się skanem albo użyje
     nietypowego kodowania, funkcja zwróci pustkę i widok poprosi o wklejenie tekstu. */

  async function rozpakuj(bajty) {
    if (typeof DecompressionStream === 'undefined') throw new Error('brak DecompressionStream');
    const strumien = new Blob([bajty]).stream().pipeThrough(new DecompressionStream('deflate'));
    const bufor = await new Response(strumien).arrayBuffer();
    return new TextDecoder('latin1').decode(bufor);
  }

  function odkoduj(napis) {
    return napis
      .replace(/\\(\d{1,3})/g, (c, o) => String.fromCharCode(parseInt(o, 8)))
      .replace(/\\n/g, '\n').replace(/\\r/g, '')
      .replace(/\\t/g, ' ').replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')').replace(/\\\\/g, '\\');
  }

  /* wyciąga tekst z operatorów Tj i TJ, nowa linia przy Td, TD, T* i ET */
  function zeStrumienia(tresc) {
    let out = '';
    const re = /\((?:\\.|[^\\()])*\)|\bTd\b|\bTD\b|\bT\*\b|\bET\b|\bTJ\b|\bTj\b/g;
    let m;
    let ostatnioTekst = false;
    while ((m = re.exec(tresc))) {
      const t = m[0];
      if (t[0] === '(') {
        out += odkoduj(t.slice(1, -1));
        ostatnioTekst = true;
      } else if (t === 'Td' || t === 'TD' || t === 'T*' || t === 'ET') {
        if (ostatnioTekst) { out += '\n'; ostatnioTekst = false; }
      }
    }
    return out;
  }

  async function tekstZPdf(arrayBuffer) {
    const bajty = new Uint8Array(arrayBuffer);
    const surowy = new TextDecoder('latin1').decode(bajty);
    const kawalki = [];
    const re = /stream\r?\n?/g;
    let m;
    let bezpiecznik = 0;
    while ((m = re.exec(surowy)) && bezpiecznik++ < 2000) {
      const start = m.index + m[0].length;
      const koniec = surowy.indexOf('endstream', start);
      if (koniec === -1) continue;
      const wycinek = bajty.slice(start, koniec);
      let tresc = '';
      try {
        tresc = await rozpakuj(wycinek);
      } catch (e) {
        tresc = new TextDecoder('latin1').decode(wycinek);
      }
      if (tresc.indexOf('Tj') > -1 || tresc.indexOf('TJ') > -1) kawalki.push(zeStrumienia(tresc));
    }
    return kawalki.join('\n');
  }

  return { parsuj, tekstZPdf };
})();

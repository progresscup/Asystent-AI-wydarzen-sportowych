/* Ile dni trwa turniej i co od tego zależy.

   Turniej jednodniowy nie ma noclegów, przyjazdu dzień wcześniej ani „planu na jutro”. Z tego pliku korzystają maile,
   posty, checklista, formularz zgłoszeniowy i zaproszenie. przestaw() po zmianie liczby dni wymienia tylko to,
   czego nikt nie ruszał: wysłane, odhaczone i poprawione ręcznie zostaje. */

window.PC = window.PC || {};

PC.dni = (function () {
  const NAZWY = ['', 'jednodniowy', 'dwudniowy', 'trzydniowy', 'czterodniowy', 'pięciodniowy', 'sześciodniowy', 'siedmiodniowy'];

  function ile(t) {
    if (!t) return 1;
    if (!t.dataOd) return Number(t.dni) || 1;
    return Math.max(1, Math.round((new Date(t.dataDo || t.dataOd) - new Date(t.dataOd)) / 864e5) + 1 || 1);
  }
  const przymiotnik = (t) => NAZWY[ile(t)] || ile(t) + '-dniowy';
  const nocuje = (t) => ile(t) > 1;
  /* przyjazd i sparingi dzień wcześniej: przy dwóch dniach; dłuższy turniej ma pobyt od pierwszego dnia gry */
  const dzienPrzed = (t) => ile(t) === 2;
  /* sobota i niedziela są dniami gry */
  function weekend(t) { const d = PC.util.dataObj(t.dataOd); return !!d && ile(t) > 1 && ile(t) < 4 && d.getDay() + ile(t) === 8; }
  const opcje = (n) => { const w = []; for (let i = 1; i <= Math.max(3, n || 0); i++) w.push({ wartosc: i, tekst: i + (i === 1 ? ' dzień' : ' dni') }); return w; };

  const klucz = (p) => [p.baza, p.dni, p.godz, p.kanal, p.tytul, p.wzor || p.tresc].join('|');
  const tresc = (p) => [p.kanal, p.tytul, p.wzor || p.tresc].join('|');

  function przestaw(db, stary, t) {
    const dzis = PC.util.iso(PC.util.dzis()), byl = nocuje(stary), jest = nocuje(t), K = PC.komunikacja;
    if (ile(stary) === ile(t) || (t.dataDo || t.dataOd) < dzis) return;

    if (t.planKomunikacji) {
      const przed = K.plan(stary), po = K.plan(t), bylo = new Set(przed.map(klucz)), bedzie = new Set(po.map(klucz)), znane = new Set(przed.map(tresc));
      const nietkniety = (p) => p.turniejId === t.id && !p.zrobione && znane.has(tresc(p)) && bylo.has(klucz(p));
      db.komunikacja = db.komunikacja.filter((p) => !(nietkniety(p) && !bedzie.has(klucz(p))));
      po.filter((p) => !bylo.has(klucz(p)) && K.data(p, t) >= dzis).forEach((p) => db.komunikacja.push(Object.assign({ id: PC.util.uid('kom') }, p)));
    }
    if (byl === jest) return;

    const wzor = PC.seed.pozycjeChecklisty().filter((p) => p.nocleg);
    if (!jest) {
      db.kroki = db.kroki.filter((k) => !(k.turniejId === t.id && k.szablonId === 'noclegi' && !k.wyslano && k.temat == null && k.tresc == null && !(k.zalaczniki || []).length));
      db.zadania = db.zadania.filter((z) => !(z.turniejId === t.id && !z.zrobione && !z.notatki && !z.osobaId && wzor.some((p) => p.id === z.poz && p.tytul === z.tytul)));
    } else {
      PC.maile.krokiStartowe(t, 'Trenerzy', dzis).filter((k) => k.szablonId === 'noclegi' && t.sciezka && !db.kroki.some((x) => x.turniejId === t.id && x.szablonId === 'noclegi'))
        .forEach((k) => db.kroki.push(PC.maile.krok(t.id, 'Trenerzy', k)));
      if (t.checklistaZalozona) wzor.filter((p) => !db.zadania.some((z) => z.turniejId === t.id && z.poz === p.id)).forEach((p) => db.zadania.push(PC.seed.zadanieChecklisty(t, p, false)));
    }
    /* formularz zgłoszeniowy, którego nikt jeszcze nie dostał */
    (db.formularze || []).filter((f) => f.turniejId === t.id && f.rodzaj === 'rejestracyjny' && !f.google && !(f.odpowiedzi || []).length).forEach((f) => {
      if (!jest) f.pola = f.pola.filter((p) => p.kod !== 'przyjazd');
      else if (!f.pola.some((p) => p.kod === 'przyjazd')) { const i = f.pola.findIndex((p) => p.kod === 'telefon'); f.pola.splice(i + 1, 0, PC.formularze.pytaniePobytu()); }
    });
  }

  return { ile, przymiotnik, nocuje, dzienPrzed, weekend, opcje, przestaw };
})();

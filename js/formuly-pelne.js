/* Pełny zestaw formuł: grupy z rewanżem, drabinki, GOLD, SILVER, BRONZE i turnieje do 32 drużyn.
    */

(function () {
  const { L, x, l, poRowno, grupa, oMiejsce, parami, drabinka } = PC.formuly.klocki;
  const NA_KRZYZ = [l('1A 4B'), l('2B 3A'), l('1B 4A'), l('2A 3B')];

  /* drużyny z miejsc od-do ze wszystkich grup */
  const zMiejsc = (r, od, dop) => { const w = []; for (let m = od; m <= dop; m++) L.forEach((g) => { if (r[g] >= m) w.push({ g: g, m: m }); }); return w; };
  /* dwie grupy z sąsiednich miejsc: A i C z wyższego z B i D z niższego, i odwrotnie */
  const polowki = (r, od, dop) => {
    const w = [[], []];
    zMiejsc(r, od, dop).forEach((z) => w[((z.m - od) % 2 + ('AC'.indexOf(z.g) === -1 ? 1 : 0)) % 2].push(z));
    return w;
  };
  const dwie = (nazwa, r, od, dop, miejsce) => {
    const p = polowki(r, od, dop);
    return grupa(nazwa + ' A', p[0]).concat(grupa(nazwa + ' B', p[1]), miejsce ? parami(nazwa + ' A', nazwa + ' B', Math.min(p[0].length, p[1].length), miejsce) : []);
  };
  const maks = (r) => Math.max.apply(null, Object.keys(r).map((g) => r[g]));

  PC.formuly.dodaj({
    3: { nazwa: '2 grupy z rewanżem i drabinka', mozna: (n) => n >= 8 && n <= 10, grupy: (n) => poRowno(n, 2), rewanz: 'AB', fazy: (r) => drabinka(NA_KRZYZ, 1).concat(r.B > 4 ? [oMiejsce(9, x('5A'), x('5B'))] : []) },
    4: { nazwa: '2 grupy z rewanżem, GOLD i SILVER', mozna: (n) => n === 8, grupy: (n) => poRowno(n, 2), rewanz: 'AB', fazy: () => grupa('GOLD', l('1A 1B 2B 2A')).concat(grupa('SILVER', l('3A 3B 4B 4A'))) },
    5: { nazwa: 'Grupy 4 i 6, potem drabinka', mozna: (n) => n === 10, grupy: () => [4, 6], rewanz: 'A', fazy: () => drabinka(NA_KRZYZ, 1).concat(oMiejsce(9, x('5B'), x('6B'))) },
    6: { nazwa: '2 grupy, potem nowe grupy', mozna: (n) => n === 10, grupy: (n) => poRowno(n, 2), fazy: () => grupa('GRUPA I', l('1A 5B 2A 4B 3A')).concat(grupa('GRUPA II', l('1B 5A 2B 4A 3B')), parami('GRUPA I', 'GRUPA II', 5, 1)) },
    7: { nazwa: '2 grupy, potem GOLD, SILVER, BRONZE', mozna: (n) => n >= 10 && n <= 12, grupy: (n) => poRowno(n, 2), fazy: (r) => grupa('GOLD', zMiejsc(r, 1, 2)).concat(grupa('SILVER', zMiejsc(r, 3, 4)), grupa('BRONZE', zMiejsc(r, 5, 6))) },
    8: { nazwa: '2 grupy, potem drabinka i BRONZE', mozna: (n) => n >= 11 && n <= 16, grupy: (n) => poRowno(n, 2), fazy: (r) => drabinka(NA_KRZYZ, 1).concat(grupa('BRONZE', zMiejsc(r, 5, 9))) },
    10: { nazwa: '4 grupy z rewanżem i drabinka od 1/8', mozna: (n) => n === 16, grupy: (n) => poRowno(n, 4), rewanz: 'ABCD', fazy: () => drabinka([l('1A 4C'), l('2C 3A'), l('1C 4A'), l('2A 3C'), l('1B 4D'), l('2D 3B'), l('1D 4B'), l('2B 3D')], 1) },
    11: { nazwa: '3 grupy, potem GOLD, SILVER, BRONZE', mozna: (n) => n >= 15 && n <= 18, grupy: (n) => poRowno(n, 3), fazy: (r) => grupa('GOLD', zMiejsc(r, 1, 2)).concat(grupa('SILVER', zMiejsc(r, 3, 4)), grupa('BRONZE', zMiejsc(r, 5, 6))) },
    12: { nazwa: '4 grupy, potem GOLD, SILVER, BRONZE', mozna: (n) => n === 16 || (n >= 18 && n <= 32), grupy: (n) => poRowno(n, 4), fazy: (r) => {
      const fair = zMiejsc(r, 7, 8), br = zMiejsc(r, 5, fair.length > 2 ? 6 : 8), jest = fair.length > 2;
      return dwie('GOLD', r, 1, 2, 1).concat(dwie('SILVER', r, 3, 4, 9),
        br.length > 6 ? dwie('BRONZE', r, 5, jest ? 6 : 8, 17) : grupa('BRONZE', br), !jest ? [] : fair.length > 6 ? dwie('FAIR', r, 7, 8) : grupa('FAIR', fair));
    } },
    13: { nazwa: '4 grupy, potem drabinka 16 drużyn i BRONZE', mozna: (n) => n === 16 || (n >= 20 && n <= 24), grupy: (n) => poRowno(n, 4), fazy: (r) => drabinka([l('1A 4C'), l('2B 3D'), l('1C 4A'), l('2D 3B'), l('1B 4D'), l('2A 3C'), l('1D 4B'), l('2C 3A')], 1).concat(dwie('BRONZE', r, 5, 6, 17)) },
    14: { nazwa: '4 grupy, potem GOLD i grupy o miejsca', mozna: (n) => n >= 16 && n <= 32, grupy: (n) => poRowno(n, 4), fazy: (r) => {
      let w = dwie('GOLD', r, 1, 2, 1), od = 9;
      for (let m = 3; m <= maks(r); m++) {
        const dalej = zMiejsc(r, m + 1, m + 1).length, kto = zMiejsc(r, m, dalej === 1 ? m + 1 : m);      /* samotna drużyna z ostatniego miejsca dołącza do poprzedniej grupy */
        w = w.concat(grupa('O MIEJSCA ' + od + '-' + (od + kto.length - 1), kto)); od += kto.length;
        if (dalej === 1) m++;
      }
      return w;
    } }
  }, [
    ['3', 3, 8, 8, 8, 2, 22, 3, 2],
    ['4', 4, 8, 8, 8, 3, 18, 2, 2],
    ['5', 5, 10, 10, 10, 3, 22, 3, 2],
    ['6', 6, 10, 10, 10, 2, 26, 4, 2],
    ['7', 7, 11, 12, 12, 2, 26, 4, 2],
    ['7j', 7, 11, 12, 12, 3, 22, 3, 1],
    ['8', 8, 13, 14, 14, 2, 22, 3, 2],
    ['10', 10, 16, 16, 16, 3, 22, 3, 2],
    ['11', 11, 17, 18, 18, 3, 18, 2, 2],
    ['12', 12, 21, 27, 24, 3, 22, 3, 2],
    ['12f', 12, 28, 32, 32, 3, 18, 2, 2],
    ['12d', 12, 20, 20, 20, 2, 22, 3, 2],
    ['13', 13, 24, 24, 24, 3, 22, 3, 2],
    ['14', 14, 28, 32, 32, 3, 18, 2, 2]
  ]);

  /* Grupy drugiego dnia: [{nazwa, od, do, kto: [{g, m}]}].
     Cztery grupy: GOLD A i GOLD B z miejsc 1-2, dalej osobna grupa z każdego kolejnego miejsca.
     Dwie grupy: GOLD o miejsca 1-4, SILVER o miejsca 5-8, dalej po dwa miejsca. */
  function drugaFaza(rozmiary, oMiejsca) {
    const grupy = Object.keys(rozmiary).sort(), k = grupy.length, w = [];
    const maks = Math.max.apply(null, grupy.map((g) => rozmiary[g]).concat(0));
    const miejsca = (r) => grupy.filter((g) => rozmiary[g] >= r).map((g) => ({ g: g, m: r }));
    let r = 3, zajete = 4;
    if (k === 4) {
      const [a, b, c, d] = grupy, x = (g, m) => ({ g: g, m: m });
      w.push({ nazwa: 'GOLD A', od: 1, do: 8, kto: [x(a, 1), x(c, 1), x(d, 2), x(b, 2)] }, { nazwa: 'GOLD B', od: 1, do: 8, kto: [x(a, 2), x(c, 2), x(d, 1), x(b, 1)] });
      zajete = 8;
    } else w.push({ nazwa: 'GOLD', od: 1, do: 4, kto: miejsca(1).concat(miejsca(2).reverse()) });
    while (oMiejsca && r <= maks) {
      const kto = k === 4 ? miejsca(r) : miejsca(r).concat(miejsca(r + 1).reverse()), od = zajete + 1;
      zajete += kto.length; r += k === 4 ? 1 : 2;
      if (kto.length > 1) w.push({ nazwa: k === 2 && od === 5 ? 'SILVER' : 'O MIEJSCA ' + od + '-' + zajete, od: od, do: zajete, kto: kto });
    }
    return w;
  }

  function mistrzowskie(rozmiary, oMiejsca, kazdyZKazdym) {
    const grupy = drugaFaza(rozmiary, oMiejsca), mecze = [];
    grupy.forEach((g) => kazdyZKazdym(g.kto).forEach((x) => mecze.push({ kod: '', faza: 'Grupa finałowa', grupa: g.nazwa, a: x.a, b: x.b, runda: x.runda, etap: 0 })));
    if (grupy[1] && grupy[1].nazwa === 'GOLD B') {
      [[4, 'O 7. miejsce', 1], [3, 'O 5. miejsce', 1], [2, 'O 3. miejsce', 2], [1, 'Finał', 3]].forEach((x) =>
        mecze.push({ kod: '', faza: x[1], a: { g: 'GOLD A', m: x[0] }, b: { g: 'GOLD B', m: x[0] }, etap: x[2] }));
    }
    return mecze;
  }

  Object.assign(PC.formuly, { mistrzowskie, drugaFaza });
})();

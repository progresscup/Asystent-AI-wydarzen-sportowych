/* Gotowość turnieju: dla każdej zakładki z „Przygotowanie turnieju” i „Obsługa turnieju” ile jest zrobione z ilu.
   Liczy się z danych, które zakładka już ma, nic nie trzeba odhaczać. z: 0 znaczy, że zakładka jest jeszcze pusta. */

window.PC = window.PC || {};

PC.gotowosc = (function () {
  const luki = (x) => /\[uzupełnij/.test(String(x || ''));
  const w = (l, fn) => ({ jest: l.filter(fn).length, z: l.length });
  const pelne = (x) => String(x === undefined || x === null ? '' : x).trim() !== '';

  const MIARY = {
    zespoly: (t, d) => ({ jest: d.zespoly.length, z: Number(t.limit) || d.zespoly.length }),
    partnerzy: (t, d) => {
      const l = PC.widoki.partnerzy.wszyscy(t.id), sw = l.reduce((a, p) => a.concat((Array.isArray(p.swiadczenia) ? p.swiadczenia : [])
        .filter((x) => (!x.turniejId || x.turniejId === t.id) && pelne(x.tytul))), []);
      return sw.length ? w(sw, (x) => x.stan === 'Wykonane') : { jest: l.length, z: l.length };
    },
    noclegi: (t) => PC.widoki.noclegi.gotowe(t),
    platnosci: (t, d) => w(d.zespoly, (z) => PC.widoki.platnosci.stanWplaty(z) === 'oplacony'),
    regulamin: (t) => w(PC.widoki.regulamin.sekcje(t), (x) => pelne(x.tekst) && !luki(x.tekst)),
    harmonogram: (t, d) => w(d.mecze, (m) => pelne(m.godzina)),
    zaproszenie: (t) => PC.widoki.zaproszenie.gotowe(t),
    mailing: (t, d) => w(d.db.kroki.filter((k) => k.turniejId === t.id && PC.maile.mail(k)), (k) => k.wyslano),
    social: (t, d) => w(d.db.komunikacja.filter((x) => x.turniejId === t.id), (x) => x.zrobione),
    strona: (t) => PC.widoki.wyniki.gotowaStrona(t),
    budzet: (t, d) => w(d.db.budzet.filter((x) => x.turniejId === t.id), (x) => pelne(x.cena)),
    umowy: (t, d) => w(d.db.zlecenia.filter((x) => x.turniejId === t.id), (x) => pelne(x.wykonawcaId) && pelne(x.kwota) && pelne(x.dataUmowy)),
    magazyn: (t, d) => w(d.db.magazyn.filter((x) => PC.store.potrzeba(x) > 0), (x) => Number(x.stan || 0) >= Number(x.stanMin)),
    organizer: (t, d) => d.mecze.some((m) => m.godzina) ? w(PC.widoki.organizer.stan(t).lista, (s) => (s.kolumny || []).some((k) => (k.d || []).length)) : { jest: 0, z: 0 },
    dokumenty: (t, d) => w(d.mecze, (m) => pelne(m.godzina) && pelne(m.zespolA) && pelne(m.zespolB)),
    wyniki: (t, d) => w(d.mecze, (m) => PC.widoki.wyniki.rozegrany(m)),
    nagrody: (t) => PC.widoki.nagrody.gotowe(t.id),
    dyplomy: (t, d) => w(d.db.dyplomy.filter((x) => x.turniejId === t.id), (x) => pelne(x.imie)),
    usprawnienia: (t, d) => w(d.db.usprawnienia.filter((x) => x.turniejId === t.id && (pelne(x.problem))), (x) => !!PC.widoki.usprawnienia.zmiana(x))
  };

  /* { zespoly: { jest, z }, … }; turniej bez id dopiero powstaje i ma tylko zaproszenie */
  function dla(t) {
    const db = PC.store.stan(), wynik = {};
    const d = { db: db, zespoly: t.id ? PC.store.zespolyTurnieju(t.id).filter((z) => z.status !== 'Rezygnacja') : [], mecze: t.id ? db.mecze.filter((m) => m.turniejId === t.id) : [] };
    Object.keys(MIARY).forEach((k) => { wynik[k] = t.id || k === 'zaproszenie' ? MIARY[k](t, d) : { jest: 0, z: 0 }; });
    return wynik;
  }

  /* średnia z zakładek działu; pusta zakładka to zero */
  function procent(l) {
    return l.length ? Math.round(l.reduce((a, x) => a + (x.z ? Math.min(1, x.jest / x.z) : 0), 0) / l.length * 100) : 0;
  }

  return { dla: dla, procent: procent };
})();

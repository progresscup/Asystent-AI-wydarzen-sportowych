window.PC = window.PC || {};
PC.widoki = PC.widoki || {};

/* Dane do wpłaty i podpis biorą się z profilu organizatora. Panel nie trzyma w kodzie żadnego numeru konta ani nazwiska. */
PC.daneOrganizatora = (function () {
  const profil = () => (PC.store && PC.store.stan().profil) || {}, brak = (co) => '[uzupełnij profil: ' + co + ']';
  return {
    wplata() {
      const p = profil();
      return 'Dane do wpłaty\n' + (p.nazwa || brak('nazwa')).toUpperCase() + '\n' + (p.ulica || brak('ulica')) + '\n' +
        ([p.kod, p.miejscowosc].filter(Boolean).join(' ') || brak('kod i miejscowość')) + '\nNIP: ' + (p.nip || brak('NIP')) + '\n\n' +
        'NUMER KONTA\n' + (p.konto || brak('numer konta')) + (p.bank ? '\n\nBANK\n' + p.bank : '');
    },
    podpis() {
      const p = profil();
      return [p.osoba || brak('osoba kontaktowa'), 'Organizator Turniejów' + (p.skrot ? ' ' + p.skrot : ''), p.telefon || brak('telefon')].join('\n');
    }
  };
})();

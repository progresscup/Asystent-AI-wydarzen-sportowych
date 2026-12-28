/* Obrazy: wybór pliku z dysku, zmniejszenie i zapis przez serwer panelu (obrazy.py).
   Panel trzyma adres /api/obraz?id=..., a `wstaw` zamienia adresy na treść obrazu, gdy strona
   ma pójść w świat jako jeden plik. */

window.PC = window.PC || {};

PC.obrazy = (function () {

  function zmniejsz(plik, opcje) {
    return new Promise((ok, zle) => {
      const r = new FileReader();
      r.onerror = () => zle(new Error('Nie odczytałem tego pliku.'));
      r.onload = () => {
        if (plik.type === 'image/svg+xml') return ok(r.result);
        const img = new Image();
        img.onerror = () => zle(new Error('Nie odczytałem tego obrazu.'));
        img.onload = () => {
          const skala = Math.min(1, opcje.maks / Math.max(img.width, img.height));
          const pl = document.createElement('canvas');
          pl.width = Math.max(1, Math.round(img.width * skala)); pl.height = Math.max(1, Math.round(img.height * skala));
          pl.getContext('2d').drawImage(img, 0, 0, pl.width, pl.height);
          ok(opcje.logo ? pl.toDataURL('image/png') : pl.toDataURL('image/jpeg', 0.84));
        };
        img.src = r.result;
      };
      r.readAsDataURL(plik);
    });
  }

  function wyslij(dane) {
    return fetch('/api/obraz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dane: dane }) })
      .then((r) => r.json()).then((d) => { if (!d.ok) throw new Error(d.blad || 'Obraz się nie zapisał.'); return d.adres; });
  }

  function wgraj(pliki, opcje, gotowe) {
    const l = Array.from(pliki || []).filter((p) => /^image\//.test(p.type));
    if (!l.length) { PC.util.toast('To nie jest zdjęcie.', 'blad'); return; }
    Promise.all(l.map((p) => zmniejsz(p, opcje).then(wyslij))).then(gotowe).catch((e) => PC.util.toast(e.message || 'Obraz się nie zapisał.', 'blad'));
  }

  /* opcje: maks (px dłuższego boku), logo (zachowaj przezroczystość), wiele. Woła gotowe([adresy]). */
  function wybierz(opcje, gotowe) {
    const wej = document.createElement('input');
    wej.type = 'file';
    wej.multiple = !!opcje.wiele;
    wej.accept = 'image/png,image/jpeg,image/webp' + (opcje.logo ? ',image/svg+xml' : '');
    wej.onchange = () => {
      if (wej.files.length) wgraj(wej.files, opcje, gotowe);
    };
    wej.click();
  }

  /* Adresy panelu (obrazy i krój) zamienione na treść, żeby plik działał sam. */
  function wstaw(html) {
    const adresy = Array.from(new Set(html.match(/\/api\/obraz\?id=[0-9a-f]{16}\.[a-z]+|\/fonty\/[a-z]+\.woff2|\/img\/strona\/[a-z]+\.jpg|\/img\/ikony\/[a-z]+\.png/g) || []));
    return Promise.all(adresy.map((a) => fetch(a).then((r) => { if (!r.ok) throw new Error('Brakuje pliku ' + a); return r.blob(); })
      .then((b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok([a, r.result]); r.readAsDataURL(b); }))))
      .then((pary) => pary.reduce((h, p) => h.split(p[0]).join(p[1]), html));
  }

  /* Logo do menu strony: bez jednolitego tła i bez pustych marginesów. `ciemne` mówi, że znak
     potrzebuje jasnego menu. Woła gotowe({src, ciemne}); wynik zostaje w pamięci karty. */
  const loga = {};
  function logoMenu(adres, gotowe) {
    if (!adres) return null;
    if (loga[adres]) return loga[adres];
    const img = new Image();
    img.onload = () => {
      let wynik = { src: adres, ciemne: false };
      try {
        const skala = Math.min(1, 900 / Math.max(img.width, img.height)) || 1, c = document.createElement('canvas');
        c.width = Math.max(1, Math.round((img.width || 600) * skala)); c.height = Math.max(1, Math.round((img.height || 300) * skala));
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
        const o = g.getImageData(0, 0, c.width, c.height), p = o.data, W = c.width, H = c.height;
        /* plik bywa obcięty z przezroczystym paskiem na brzegu, więc rogi czytamy odrobinę w środku */
        const m = Math.min(12, Math.floor(Math.min(W, H) / 20));
        const rogi = [m * W + m, m * W + W - 1 - m, (H - 1 - m) * W + m, (H - 1 - m) * W + W - 1 - m].map((i) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3]]);
        const tlo = rogi[0], jednolite = rogi.every((r) => r[3] > 250 && Math.abs(r[0] - tlo[0]) + Math.abs(r[1] - tlo[1]) + Math.abs(r[2] - tlo[2]) < 24);
        const jasneTlo = jednolite && tlo[0] + tlo[1] + tlo[2] > 700;
        let x0 = W, y0 = H, x1 = 0, y1 = 0, suma = 0, waga = 0;
        for (let i = 0; i < W * H; i++) {
          const k = i * 4;
          if (jednolite) {     /* im bliżej tła, tym bardziej przezroczysto; krawędzie odzyskują własny kolor */
            const a = Math.min(1, Math.max(Math.abs(p[k] - tlo[0]), Math.abs(p[k + 1] - tlo[1]), Math.abs(p[k + 2] - tlo[2])) / 110);
            if (a > 0 && a < 1) for (let n = 0; n < 3; n++) p[k + n] = Math.max(0, Math.min(255, (p[k + n] - tlo[n] * (1 - a)) / a));
            p[k + 3] = a < 0.06 ? 0 : Math.round(a * p[k + 3]);
          }
          if (p[k + 3] > 24) {
            const x = i % W, y = (i - x) / W;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            suma += (0.2126 * p[k] + 0.7152 * p[k + 1] + 0.0722 * p[k + 2]) * p[k + 3]; waga += p[k + 3];
          }
        }
        if (waga) {
          /* znak z wyciętym w środku białym elementem na jasnym menu wygląda jak w oryginale */
          g.putImageData(o, 0, 0);
          const w = document.createElement('canvas'); w.width = x1 - x0 + 1; w.height = y1 - y0 + 1;
          w.getContext('2d').drawImage(c, x0, y0, w.width, w.height, 0, 0, w.width, w.height);
          wynik = { src: w.toDataURL('image/png'), ciemne: suma / waga < (jasneTlo ? 110 : 70), biale: suma / waga > 215, proporcje: w.width / w.height };
        }
      } catch (e) { /* obraz spoza panelu: zostaje bez zmian */ }
      loga[adres] = wynik; gotowe(wynik);
    };
    img.src = adres;
    return null;
  }

  /* Herb z internetu: jednolite tło znika tylko od brzegu, więc biel w środku herbu zostaje.
     Obietnica daje obraz PNG albo '', gdy to nie wygląda na herb. */
  function herb(src) {
    return new Promise((gotowe) => {
      const img = new Image();
      img.onerror = () => gotowe('');
      img.onload = () => {
        const w0 = img.naturalWidth || 400, h0 = img.naturalHeight || 400, svg = /^data:image\/svg/.test(src);
        if ((!svg && Math.min(w0, h0) < 48) || w0 / h0 > 2.2 || h0 / w0 > 2.2) return gotowe('');
        const skala = svg ? 400 / Math.max(w0, h0) : Math.min(1, 400 / Math.max(w0, h0)), W = Math.max(1, Math.round(w0 * skala)), H = Math.max(1, Math.round(h0 * skala));
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
        const o = g.getImageData(0, 0, W, H), p = o.data, brzeg = [];
        for (let x = 0; x < W; x++) brzeg.push(x, (H - 1) * W + x);
        for (let y = 1; y < H - 1; y++) brzeg.push(y * W, y * W + W - 1);
        /* w starych plikach GIF biel bywa zapisana jako przezroczystość: dziury w środku znaku są białe */
        const poza = new Uint8Array(W * H), st = brzeg.filter((i) => p[i * 4 + 3] < 128); st.forEach((i) => { poza[i] = 1; });
        const dodaj = (j) => { if (!poza[j] && p[j * 4 + 3] < 128) { poza[j] = 1; st.push(j); } };
        while (st.length) { const i = st.pop(), x = i % W; if (x) dodaj(i - 1); if (x < W - 1) dodaj(i + 1); if (i >= W) dodaj(i - W); if (i < W * (H - 1)) dodaj(i + W); }
        if (/^data:image\/gif/.test(src)) for (let i = 0; i < W * H; i++) if (!poza[i] && p[i * 4 + 3] < 128) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = p[i * 4 + 3] = 255; }
        /* najczęstszy kolor nieprzezroczystego brzegu; tło jest, gdy zajmuje jego większość */
        const licz = {};
        brzeg.forEach((i) => { const k = i * 4; if (p[k + 3] > 200) { const n = (p[k] >> 4) + ',' + (p[k + 1] >> 4) + ',' + (p[k + 2] >> 4); (licz[n] = licz[n] || []).push(k); } });
        const naj = Object.values(licz).sort((a, b) => b.length - a.length)[0] || [];
        const tlo = [0, 1, 2].map((n) => naj.length ? naj.reduce((s, k) => s + p[k + n], 0) / naj.length : 0);
        const roznica = (k) => Math.max(Math.abs(p[k] - tlo[0]), Math.abs(p[k + 1] - tlo[1]), Math.abs(p[k + 2] - tlo[2]));
        const ztla = brzeg.filter((i) => p[i * 4 + 3] > 200 && roznica(i * 4) < 28);
        if (ztla.length > brzeg.length * 0.5) {
          const byl = new Uint8Array(W * H), stos = ztla.slice(); stos.forEach((i) => { byl[i] = 1; });
          const sasiedzi = (i) => { const x = i % W, l = []; if (x) l.push(i - 1); if (x < W - 1) l.push(i + 1); if (i >= W) l.push(i - W); if (i < W * (H - 1)) l.push(i + W); return l; };
          while (stos.length) sasiedzi(stos.pop()).forEach((j) => { if (!byl[j] && (p[j * 4 + 3] < 10 || roznica(j * 4) < 28)) { byl[j] = 1; stos.push(j); } });
          for (let i = 0; i < W * H; i++) {
            if (byl[i]) continue;
            const k = i * 4;     /* piksele na styku z tłem odzyskują własny kolor */
            if (sasiedzi(i).some((j) => byl[j])) { const a = Math.min(1, roznica(k) / 120); for (let n = 0; n < 3; n++) p[k + n] = Math.max(0, Math.min(255, (p[k + n] - tlo[n] * (1 - a)) / a)); p[k + 3] = Math.round(a * p[k + 3]); }
          }
          for (let i = 0; i < W * H; i++) if (byl[i]) p[i * 4 + 3] = 0;
        }
        let x0 = W, y0 = H, x1 = -1, y1 = -1, ile = 0, jasne = 0;
        for (let i = 0; i < W * H; i++) if (p[i * 4 + 3] > 24) { const x = i % W, y = (i - x) / W; ile++; if (Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) > 235) jasne++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        /* pusty, za mały, cały biały albo podłużny napis to nie herb */
        if (ile < W * H * 0.05 || Math.min(w, h) < 40 || jasne > ile * 0.92 || w / h > 1.7 || h / w > 1.9) return gotowe('');
        g.putImageData(o, 0, 0);
        const d = document.createElement('canvas'); d.width = w; d.height = h;
        d.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
        gotowe(d.toDataURL('image/png'));
      };
      img.src = src;
    });
  }

  return { wybierz, wgraj, zmniejsz, wstaw, logoMenu, herb, wyslij };
})();

/* Szablon strony turnieju: jeden plik HTML bez zależności.

   Układ: pływające menu, hasło na środku pełnego ekranu, okno z terminem i miejscem, potem bloki
   na zmianę na czarnym tle i na białych, zaokrąglonych płaszczyznach. Kolor marki z ustawień strony, nagłówki krojem Anton (fonty/anton.woff2,
   licencja OFL). Kolejność i treść bloków układa widok „Strona internetowa” (js/views/wyniki.js),
   wyniki i tabele liczy panel. Blok bez treści nie pojawia się na stronie.

   Strona główna i zakładki (STRONY) stoją w jednym pliku: każda to osobny <main data-str>, a skrypt pokazuje tę z adresu
   (#o-turnieju, #wyniki, #kontakt). Bez skryptu widać wszystkie, jedna pod drugą.

   Napisy w tym pliku widzi odbiorca strony, nie użytkownik panelu, więc nie wchodzą do słowników
   interfejsu (jezyki.py je pomija). */

window.PC = window.PC || {};

PC.strona = (function () {
  const e = (t) => PC.util.esc(t);

  /* k: znacznik w bloku, id: adres zakładki, nazwa: w menu i w nagłówku zakładki */
  const STRONY = [{ k: 'start', id: 'start', nazwa: 'Strona główna' }, { k: 'opis', id: 'o-turnieju', nazwa: 'O turnieju' },
    { k: 'wyniki', id: 'wyniki', nazwa: 'Wyniki Live' }, { k: 'zapisy', id: 'zapisy', nazwa: 'Zapisy' }, { k: 'kontakt', id: 'kontakt', nazwa: 'Kontakt' }];

  /* *słowo* w tytule = kolor marki */
  const tytul = (t) => e(t).replace(/\*([^*]+)\*/g, '<em>$1</em>');

  /* akapity po pustej linii, punkty od „- ” */
  function tekst(t) {
    return String(t || '').trim().split(/\n\s*\n/).filter(Boolean).map((akapit) => {
      const linie = akapit.split('\n');
      if (linie.every((l) => /^\s*[-•]\s+/.test(l))) return '<ul>' + linie.map((l) => '<li>' + e(l.replace(/^\s*[-•]\s+/, '')) + '</li>').join('') + '</ul>';
      return '<p>' + linie.map(e).join('<br>') + '</p>';
    }).join('');
  }

  const adresWWW = (a) => /^(https?:|mailto:|tel:|#)/.test(a || '') ? a : 'https://' + a;
  const bezHttp = (a) => String(a || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const linie = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean);

  function jasnosc(hex) {
    const k = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
  }

  /* Kadry, które stoją tam, gdzie organizator nie dał jeszcze swojego zdjęcia: puchar i murawa, bez twarzy i napisów. */
  const FOTO = { puchar: '/img/strona/puchar.jpg', murawa: '/img/strona/murawa.jpg' };
  /* Ikony z menu panelu. Obrazek siedzi raz w stylach strony, więc powtórzona ikona nic nie waży. */
  const ikona = (n) => '<i class="ik ik--' + n + '" aria-hidden="true"></i>';
  const IKONY = { 'Termin': 'kalendarz', 'Miejsce': 'turnieje', 'Rocznik': 'profil', 'Format': 'magazyn', 'Kategoria': 'zespoly', 'E-mail': 'mailing', 'Telefon': 'social', 'Kalendarz': 'kalendarz', 'Wyslij': 'social',
    'Zywo': 'wyniki', 'Tarcza': 'zespoly', 'Medal': 'dyplomy', 'Gwizdek': 'regulamin', 'Puchar': 'nagrody', 'Czas': 'harmonogram', 'Kartki': 'dokumenty', 'Lista': 'organizer', 'Partner': 'partnerzy' };
  Object.keys(IKONY).forEach((k) => { IKONY[k] = ikona(IKONY[k]); });
  const PUCHAR = IKONY.Puchar;
  const styleIkon = (h) => Array.from(new Set((h.match(/ik--[a-z]+/g) || []))).map((k) => '.' + k + '{background-image:url(/img/ikony/' + k.slice(4) + '.png)}').join('');

  function styl(kolor) {
    const ink = jasnosc(kolor) > 0.32 ? '#000' : '#fff';
    const naCzarnym = jasnosc(kolor) < 0.16 ? 'color-mix(in srgb,' + kolor + ' 45%,#fff)' : kolor;
    return `
@font-face{font-family:Anton;src:url(/fonty/anton.woff2) format("woff2");font-display:swap}
:root{--k:${kolor};--ink:${ink};--kt:color-mix(in srgb,${kolor} 66%,#000);--kd:${naCzarnym};--r:clamp(20px,2.4vw,32px);--R:clamp(30px,4.4vw,56px)}
*{box-sizing:border-box;margin:0}[hidden]{display:none!important}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;background:#000}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;font-size:17px;line-height:1.6;color:#333;background:#000;overflow-x:clip}
img{max-width:100%;display:block}a{color:inherit}
h1,h2,h3,.nag{font-family:Anton,Impact,"Arial Narrow",sans-serif;font-weight:400;text-transform:uppercase;letter-spacing:.012em;line-height:1.14;text-wrap:balance}
h1 em,h2 em{font-style:normal;color:var(--akc,var(--kd))}
.w{max-width:1240px;margin:0 auto;padding:0 clamp(18px,4vw,48px)}
.s{padding:clamp(64px,8.5vw,116px) 0;scroll-margin-top:60px;background:#fff;border-radius:var(--R);--karta:#f3f1ec;--linia:#e2ded4;--cichy:#66625a;--akc:var(--kt);--pole:#fff;--tyt:#111}
.s h2{font-size:clamp(2.1rem,4.6vw,3.7rem);color:#111;margin-bottom:.7em}
.s--c,.s--k{background:none;border-radius:0;color:#d6d6d6;--karta:#121212;--linia:#2a2a2a;--cichy:#9d9d9d;--akc:var(--kd);--pole:#1f1f1f;--tyt:#fff}.s--c h2,.s--c h3,.s--c strong{color:#fff}
.s--k{padding:clamp(20px,3vw,40px) 0;color:var(--ink)}.s--k>.w>div,.s--k>.w>.pas{background:var(--k);border-radius:var(--R);padding:clamp(40px,6vw,84px) clamp(24px,5vw,72px)}.pas{text-align:center}.pas .tresc p{margin-inline:auto}.pas .wstep{margin:0 auto 1.6em;font-size:1.15rem}.s--k h2{color:inherit;margin-bottom:.35em;font-size:clamp(2.6rem,6.4vw,5rem)}.s--k h2 em{color:inherit}
.wstep{max-width:44em;margin-bottom:1.8em}.tresc p{margin-bottom:1em;max-width:40em}.tresc p:last-child{margin-bottom:0}.tresc ul{margin:0 0 1em;padding:0;list-style:none}
.tresc li{padding:.35em 0 .35em 1.7em;position:relative}.tresc li:before{content:"";position:absolute;left:0;top:.88em;width:.55em;height:.55em;border-radius:50%;background:var(--k)}.tresc+.btn{margin-top:28px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:10px 32px;border-radius:99px;font-family:Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.04em;font-size:1.02rem;text-decoration:none;text-align:center;border:2px solid var(--k);background:var(--k);color:var(--ink);transition:background .2s,color .2s,transform .2s}
.btn:hover{transform:translateY(-2px)}.btn--o{background:rgba(0,0,0,.35);border-color:var(--kd);color:#fff}.btn--o:hover{background:var(--k);border-color:var(--k);color:var(--ink)}
.s--k .btn{background:var(--ink);border-color:var(--ink);color:var(--k)}
:focus-visible{outline:3px solid var(--k);outline-offset:3px}
.menu{position:fixed;top:14px;left:0;right:0;z-index:20;padding:0 clamp(10px,2vw,28px);color:#fff}
.menu>.w{display:flex;align-items:center;gap:26px;min-height:68px;max-width:1380px;padding:0 10px 0 26px;border-radius:40px;background:rgba(10,10,10,.82);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);position:relative}
.marka{display:flex;align-items:center;text-decoration:none;font-size:1.25rem;margin-right:auto;min-width:0}.marka img{height:42px;width:auto;max-width:min(260px,44vw);object-fit:contain;object-position:left}
.menu ul{display:flex;gap:24px;list-style:none;padding:0 16px 0 0}.menu li a{font-family:Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.035em;font-size:.92rem;text-decoration:none;white-space:nowrap;transition:color .2s}.menu li a:hover{color:var(--kd)}
.menu .btn{min-height:48px;padding:6px 24px;font-size:.92rem;white-space:nowrap}
.menu input{position:absolute;opacity:0;pointer-events:none}.menu label{display:none;width:48px;height:48px;flex:none;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);place-items:center;font-size:1.15rem;cursor:pointer}.menu input:focus-visible~label{outline:3px solid var(--k)}
.menu--j{color:#111}.menu--j>.w{background:rgba(255,255,255,.94);box-shadow:0 10px 40px rgba(0,0,0,.28)}.menu--j li a:hover{color:var(--kt)}.menu--j label{box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}
.hero{position:relative;min-height:min(94vh,900px);display:grid;align-items:end;background:#000;color:#fff;overflow:hidden}
.hero__foto{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:12% 40%}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.84),rgba(0,0,0,.58) 38%,rgba(0,0,0,.08) 72%),linear-gradient(0deg,#000 2%,rgba(0,0,0,.62) 22%,transparent 52%),linear-gradient(180deg,rgba(0,0,0,.5),transparent 24%)}
.hero .w{position:relative;z-index:1;width:100%;padding-top:150px;padding-bottom:138px}.hero h1,.hero__pod{max-width:min(100%,860px)}
.hero h1{font-size:clamp(3.2rem,9.4vw,8.2rem);line-height:1.04;overflow-wrap:break-word;text-wrap:pretty}
.hero--dlugi h1{font-size:clamp(2.3rem,6.4vw,5.6rem);line-height:1.18}
.hero__pod{font-size:clamp(1.08rem,1.6vw,1.35rem);color:#f0f0f0;margin-top:20px}.hero__pod p{max-width:34em}.hero__pod p{margin-bottom:.5em}
.cta{display:flex;flex-wrap:wrap;gap:14px;margin-top:32px}
.fakty{position:relative;z-index:2;margin-top:-84px;padding-bottom:clamp(48px,6vw,84px)}.fakty+.s--c{padding-top:0}
.fakty dl{display:flex;flex-wrap:wrap;background:#fff;border-radius:var(--r);box-shadow:0 30px 80px rgba(0,0,0,.55);overflow:hidden}
.fakty dl div{flex:1 1 170px;min-width:0;padding:26px clamp(20px,2.4vw,32px);box-shadow:-1px -1px 0 #e6e2d9}.fakty dt{display:flex;align-items:center;gap:8px;font-size:.95rem;color:#66625a}.fakty dt .ik{width:44px;height:44px;margin-left:-4px}.fakty dd{margin:2px 0 0;font-family:Anton,Impact,sans-serif;font-size:clamp(1.25rem,1.9vw,1.65rem);line-height:1.3;letter-spacing:.012em;color:#111;overflow-wrap:break-word}
.fakty dl .odl{flex:1 1 100%;background:var(--k);color:var(--ink);padding:14px 20px;box-shadow:none}.odl{background:var(--k);color:var(--ink);padding:14px 20px;text-align:center;font-size:1.15rem}
.liczby{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}.liczby>div{background:var(--karta);border-radius:var(--r);padding:30px 24px 26px;font-size:1.05rem}.liczby b{display:block;font-family:Anton,Impact,sans-serif;font-weight:400;font-size:clamp(3.2rem,6.4vw,5.4rem);line-height:1.12;color:var(--kd)}
.dwie{display:grid;grid-template-columns:1.1fr 1fr;gap:clamp(30px,5vw,76px);align-items:center}.dwie img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.boczny{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:10px clamp(30px,6vw,90px)}.boczny .tresc{font-size:1.12rem}
.mistrz{text-align:center}.mistrz .nag{font-size:clamp(2.8rem,9vw,7rem);overflow-wrap:break-word}.mistrz .ik{width:128px;height:128px;margin:0 auto 14px}.mistrz>p:not(.nag){font-size:1.2rem}.mistrz .tresc p{margin:12px auto 0}
.karta{background:var(--karta);border-radius:var(--r);padding:clamp(18px,2.2vw,30px);min-width:0}.siatka{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:18px;align-items:start}
.karta h3{font-size:1.5rem;margin-bottom:14px;color:var(--akc)!important}
table{width:100%;border-collapse:collapse;font-size:1rem;font-variant-numeric:tabular-nums}th{font-size:.84rem;font-weight:500;color:var(--cichy);padding:6px 4px 10px}
th:nth-child(n+3){width:36px}th:nth-child(7){width:76px}th:nth-child(8){width:52px}
td{padding:12px 4px;text-align:center;border-top:1px solid var(--linia)}td:first-child{width:44px}td:first-child i{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;font-style:normal;font-weight:700;font-size:.92rem;background:var(--pole)}tr.aw td:first-child i{background:var(--k);color:var(--ink)}
.zesp{text-align:left;overflow-wrap:anywhere}td.zesp{font-weight:650;padding-left:10px}th.zesp{padding-left:10px}td.pkt{font:400 1.35rem/1.2 Anton,Impact,sans-serif;color:var(--akc)}
.filtr{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:22px}.filtr:empty{display:none}.filtr button,.filtr select{font:inherit;font-weight:600;min-height:48px;padding:8px 22px;border:0;border-radius:99px;background-color:var(--karta);color:inherit;cursor:pointer;max-width:100%}.filtr select{appearance:none;-webkit-appearance:none;padding-right:46px;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(-45deg,transparent 50%,currentColor 50%);background-size:7px 7px;background-position:calc(100% - 25px) 52%,calc(100% - 18px) 52%;background-repeat:no-repeat}.filtr option{color:#111;background:#fff}.filtr button[aria-pressed=true]{background-color:var(--k);color:var(--ink)}
.mecz{display:grid;grid-template-columns:70px minmax(0,1fr) 84px minmax(0,1fr);gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--linia)}.karta>.mecz:first-child{border-top:0}
.mecz span{min-width:0;overflow-wrap:break-word}.kiedy{font-weight:700;font-variant-numeric:tabular-nums}.kiedy small{display:block;white-space:nowrap;font-weight:400;color:var(--cichy);font-size:.84rem}.a{text-align:right}.wygr{font-weight:800}
.wynik{text-align:center;font-family:Anton,Impact,sans-serif;font-size:1.35rem;line-height:1.2;background:var(--pole);border-radius:14px;padding:8px 4px}.wynik small{display:block;font:400 .78rem/1.3 -apple-system,"Segoe UI",sans-serif;color:var(--cichy)}.nie{color:var(--cichy)}
.siatka--f{display:flex;flex-wrap:wrap}.siatka--f>.final{flex:1 1 min(100%,310px)}.siatka--f>.final--wielki{flex-basis:100%}.siatka--d{grid-template-columns:minmax(0,1fr)}
.final .p{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;font-size:1.12rem}.final .p b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:1.5rem;line-height:1.2;min-width:52px;text-align:center;background:var(--pole);border-radius:12px;padding:5px 8px}.final .wygr b{background:var(--k);color:var(--ink)}.final small{display:block;color:var(--cichy);font-size:.92rem;margin-top:10px}
.final--wielki{background:var(--k);color:var(--ink);padding:clamp(28px,4vw,56px);text-align:center;--pole:transparent}.final--wielki h3{color:inherit!important;font-size:1.7rem;margin-bottom:18px}.final--wielki .duel{display:grid;grid-template-columns:1fr auto 1fr;gap:clamp(14px,3vw,44px);align-items:center;font:400 clamp(1.5rem,3.6vw,3rem)/1.2 Anton,Impact,sans-serif;text-transform:uppercase}.duel>*{min-width:0;overflow-wrap:break-word}.duel>:first-child{text-align:right}.duel>:last-child{text-align:left}.duel b{font-weight:400;font-size:clamp(2.8rem,7vw,5.6rem);line-height:1.1;white-space:nowrap}.final--wielki small,.final--wielki .nie{color:inherit}.final--wielki small{margin-top:16px;font-size:1rem}
.os{list-style:none;padding:0}.os li{display:grid;grid-template-columns:120px 1fr;gap:24px;padding:18px 0;border-top:1px solid var(--linia)}.os .g{font-family:Anton,Impact,sans-serif;font-size:1.6rem;line-height:1.2;color:var(--akc)}.os .o strong{display:block;font-size:1.12rem}.os .dzien{display:block;border:0;font-family:Anton,Impact,sans-serif;text-transform:uppercase;font-size:1.5rem;padding:30px 0 12px}.os .dzien:first-child{padding-top:0}
.zespoly{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:12px;list-style:none;padding:0}.zespoly li{display:flex;align-items:center;gap:16px;background:var(--karta);border-radius:22px;padding:14px 18px;font-weight:650;line-height:1.3}.zespoly li>span{min-width:0;overflow-wrap:break-word}.zespoly i{flex:none;display:grid;place-items:center;width:50px;height:50px;border-radius:50%;background:var(--k);color:var(--ink);font:400 1.15rem/1 Anton,Impact,sans-serif}.zespoly small{display:block;font-weight:400;color:var(--cichy)}
.galeria{display:grid;grid-template-columns:repeat(6,1fr);gap:14px}.galeria img{width:100%;height:100%;aspect-ratio:4/3;object-fit:cover;border-radius:22px;grid-column:span 2}.galeria img:nth-child(5n+1),.galeria img:nth-child(5n+2){grid-column:span 3}.galeria img:only-child{grid-column:1/-1;aspect-ratio:16/9}

.partnerzy{display:flex;flex-wrap:wrap;gap:16px}.partnerzy>*{flex:1 1 230px;min-width:0;display:grid;place-items:center;align-content:center;gap:12px;background:var(--karta);border-radius:var(--r);min-height:190px;padding:28px;text-align:center;text-decoration:none;color:#111;transition:transform .2s,box-shadow .2s}.partnerzy a:hover{transform:translateY(-4px);box-shadow:0 18px 44px rgba(0,0,0,.14)}.s--c .partnerzy>*{background:#fff}.partnerzy .znak{display:grid;place-items:center;width:100%;height:104px}.partnerzy img{max-height:104px;max-width:100%;width:auto;object-fit:contain;mix-blend-mode:multiply}.partnerzy .nag{font-size:clamp(1.6rem,2.8vw,2.4rem);overflow-wrap:anywhere}.partnerzy small{font-size:.95rem;color:#66625a}
.partnerzy .glowny{flex-basis:100%;min-height:260px;background:var(--k);color:var(--ink)}.partnerzy .glowny .logo{background:#fff;border-radius:22px;padding:18px 34px}.partnerzy .glowny small{color:inherit;font-weight:600}.partnerzy .glowny .nag{font-size:clamp(2.2rem,5vw,4.2rem)}
.malo{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:20px clamp(30px,6vw,90px);align-items:center}.malo h2{margin:0}.malo .wstep{margin:18px 0 0}
.napisz{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px;margin-top:16px}.list,.org{background:var(--karta);border-radius:var(--r);padding:clamp(24px,3vw,42px)}.list h3,.org h3{font:400 clamp(1.7rem,3vw,2.6rem)/1.2 Anton,Impact,sans-serif;text-transform:uppercase;margin:0 0 20px}
.list label{display:block;font-weight:650;margin-bottom:14px}.list input,.list textarea{display:block;box-sizing:border-box;width:100%;margin-top:6px;font:inherit;font-weight:400;color:var(--ink);background:#fff;border:1px solid var(--linia);border-radius:14px;padding:13px 16px;resize:vertical}.list input:focus,.list textarea:focus{outline:3px solid var(--k);outline-offset:1px}.list .btn{margin-top:6px}
.org small{color:var(--cichy);font-size:1rem}.org h3{margin:6px 0 14px}.org p{margin:0 0 20px}.org dl{margin:0}.org dl>div{display:grid;grid-template-columns:minmax(90px,150px) minmax(0,1fr);gap:4px 16px;padding:13px 0;border-top:1px solid var(--linia)}.org dt{color:var(--cichy)}.org dd{margin:0;font-weight:650;overflow-wrap:anywhere}.org__media{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}.org__media a{background:#fff;border-radius:99px;padding:10px 20px;font-weight:650;text-decoration:none;color:var(--ink)}
.kontakt{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}.kontakt>div{background:var(--karta);border-radius:var(--r);padding:clamp(22px,2.6vw,34px)}.kontakt dt{display:flex;align-items:center;gap:12px;color:var(--cichy);margin-bottom:18px}.kontakt dt .ik{width:64px;height:64px}.kontakt dd{margin:0;font:400 clamp(1.3rem,2.2vw,1.9rem)/1.3 Anton,Impact,sans-serif;color:#111;overflow-wrap:anywhere}.s--c .kontakt dd{color:#fff}.kontakt a{text-decoration:none}.kontakt a:hover{color:var(--akc)}
.koniec{position:relative;display:grid;align-items:end;min-height:min(78vh,680px);overflow:hidden;color:#fff;background:#000;scroll-margin-top:0}.koniec:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#000,rgba(0,0,0,.2) 34%,rgba(0,0,0,.42) 60%,#000)}.koniec .hero__foto{object-position:50% 60%}.koniec .w{position:relative;z-index:1;width:100%;text-align:center;padding-top:200px;padding-bottom:clamp(50px,7vw,96px)}.koniec h2{font-size:clamp(3rem,9vw,7.4rem);line-height:1.06}.koniec .wstep{margin:16px auto 0}.koniec .cta{justify-content:center}.koniec .btn{gap:12px;font-size:clamp(1.05rem,1.7vw,1.3rem);min-height:64px;letter-spacing:.02em}.s+.koniec{margin-top:calc(var(--R)*-1);padding-top:var(--R)}.s:not(.s--c):not(.s--k){position:relative;z-index:1}
.js .str:not(.is-on){display:none}.str{scroll-margin-top:0}.pod{position:relative;overflow:hidden;background:#000;color:#fff;padding:clamp(170px,20vw,270px) 0 clamp(40px,5vw,68px)}.pod .w{position:relative;z-index:1}.pod .hero__foto{object-position:50% 38%}.pod:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.8),rgba(0,0,0,.25) 75%),linear-gradient(0deg,#000,transparent 60%)}.pod+.s{border-top-left-radius:var(--R)}.pod h1{font-size:clamp(2.8rem,8vw,6.4rem)}.pod p{color:#c9c9c9;font-size:1.1rem;margin-top:10px}
.menu li a[aria-current]{color:var(--kd)}.menu--j li a[aria-current]{color:var(--kt)}.zywo{display:inline-block;width:9px;height:9px;border-radius:50%;background:#e5322d;margin-left:8px;vertical-align:middle;animation:zywo 1.6s infinite}@keyframes zywo{50%{opacity:.25}}
.nast{text-align:center}.nast h2{margin-bottom:.5em}.zegar{display:flex;justify-content:center;gap:clamp(8px,1.4vw,18px)}.zegar div{background:var(--karta);border-radius:var(--r);padding:clamp(14px,2vw,26px) 6px;flex:0 1 170px;min-width:0;color:var(--cichy)}.zegar b{display:block;font:400 clamp(2.3rem,7vw,5.4rem)/1.12 Anton,Impact,sans-serif;color:var(--akc);font-variant-numeric:tabular-nums}
.nast__kto{font:400 clamp(1.4rem,3.2vw,2.5rem)/1.25 Anton,Impact,sans-serif;text-transform:uppercase;margin-top:28px;overflow-wrap:break-word}.nast__kto i{font-style:normal;color:var(--akc);margin:0 .35em}.nast__gdzie{color:var(--cichy);font-size:1.08rem;margin-top:6px}.nast .btn,.ostatnie .btn{margin-top:26px}.ostatnie{text-align:center}.ostatnie .karta{text-align:left}

.stan{display:inline-flex;align-items:center;gap:10px;background:var(--k);color:var(--ink);border-radius:99px;padding:8px 20px;font:400 1.05rem/1.4 Anton,Impact,sans-serif;text-transform:uppercase;letter-spacing:.035em;margin-bottom:20px}.stan i{width:10px;height:10px;border-radius:50%;background:#e5322d;animation:zywo 1.6s infinite}
.dzialania{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}.dzialania .btn{margin-top:32px!important;gap:10px}.s .btn--o{background:none;color:inherit;border-color:var(--akc)}.s .btn--o:hover{background:var(--k);color:var(--ink)}
.miejsca{max-width:640px;margin:0 auto 30px}.miejsca b{display:block;font:400 clamp(4.6rem,15vw,10rem)/1.08 Anton,Impact,sans-serif}.miejsca>span{font-size:1.2rem;font-weight:650}.miejsca div{height:16px;border-radius:99px;background:color-mix(in srgb,var(--ink) 18%,transparent);overflow:hidden;margin-top:20px}.miejsca div i{display:block;height:100%;background:var(--ink);border-radius:99px}

.atuty{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px}.atuty>div{background:var(--karta);border-radius:var(--r);padding:clamp(24px,2.8vw,38px)}.atuty .ik{width:92px;height:92px;margin-bottom:20px}.atuty h3{font-size:clamp(1.5rem,2.4vw,2.1rem);margin-bottom:10px;color:var(--tyt)}
.skala{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:30px 40px}.skala b{display:block;font:400 clamp(3.6rem,9vw,7.6rem)/1.06 Anton,Impact,sans-serif;color:var(--akc);white-space:nowrap}.skala span{font-size:1.2rem;font-weight:650}
.os--k li{grid-template-columns:44px minmax(0,1fr)!important}.skala{margin-top:10px}.s:has(.skala) .wstep{font-size:clamp(1.2rem,2vw,1.6rem)}
.moja select{font:400 clamp(1.3rem,2.6vw,2rem)/1.3 Anton,Impact,sans-serif;width:100%;max-width:620px;min-height:72px;border:0;border-radius:var(--r);padding:12px 62px 12px 26px;color:var(--ink);background-color:var(--k);cursor:pointer;appearance:none;-webkit-appearance:none;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(-45deg,transparent 50%,currentColor 50%);background-size:10px 10px;background-position:calc(100% - 36px) 52%,calc(100% - 26px) 52%;background-repeat:no-repeat}.moja option{font:16px sans-serif;color:#111;background:#fff}
.moja__dane{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin-top:20px}.moja__dane .duze{font:400 clamp(1.9rem,3.6vw,3rem)/1.18 Anton,Impact,sans-serif;color:var(--tyt);overflow-wrap:break-word}.moja__dane p{color:var(--cichy)}.forma{display:flex;gap:8px;margin-top:14px}.forma i{font-style:normal;font-weight:800;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--pole)}.forma .w{padding:0;margin:0;background:var(--k);color:var(--ink)}.moja__gry{grid-column:1/-1}.moja .btn{margin-top:22px;gap:10px}
.podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(8px,1.6vw,20px);align-items:end;margin-top:44px;text-align:center}.podium div{background:var(--ink);color:var(--k);border-radius:var(--r) var(--r) 0 0;padding:20px 12px;font:400 clamp(2.4rem,6vw,5rem)/1 Anton,Impact,sans-serif}.podium div:before{content:none}.podium p{font:400 clamp(1rem,2.4vw,2rem)/1.2 Anton,Impact,sans-serif;text-transform:uppercase;margin-bottom:12px;overflow-wrap:break-word}.podium li{list-style:none;min-width:0}.podium .p1 div{padding-block:clamp(56px,9vw,120px)}.podium .p2 div{padding-block:clamp(36px,5.5vw,74px)}ol.podium{padding:0}.s--k .na-podium{padding-bottom:0!important}
.staty{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px}.staty>div{background:var(--karta);border-radius:var(--r);padding:28px 26px}.staty b{display:block;font:400 clamp(2.6rem,5vw,4.2rem)/1.12 Anton,Impact,sans-serif;color:var(--akc)}.staty small{display:block;color:var(--cichy);font-size:1rem}.staty strong{display:block;font-size:1.2rem;color:var(--tyt)}
.inne{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px}.inne>div{background:var(--karta);border-radius:var(--r);padding:30px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}.inne b{font:400 1.3rem/1.3 Anton,Impact,sans-serif;color:var(--akc)}.inne h3{font-size:1.9rem;color:var(--tyt)}.inne .btn{margin-top:auto}
.ik{display:inline-block;flex:none;width:30px;height:30px;background:center/contain no-repeat;vertical-align:middle}.btn .ik{margin:-6px 0 -6px -6px}
/* ikony stoją na jasnym polu, bo na ciemnym tle ginie ich czarny obrys, a na kolorze widać białą krawędź */
.atuty .ik,.staty .ik,.kontakt dt .ik,.mistrz .ik{box-sizing:border-box;padding:13px;background-origin:content-box;background-color:#fff;border-radius:24px}.mistrz .ik{padding:18px}.koniec .btn--o .ik{filter:drop-shadow(0 0 1px #fff)}
.pod:has(+.fakty){padding-bottom:130px}.staty .ik{width:76px;height:76px;margin-bottom:16px}.zas{grid-template-columns:repeat(3,minmax(0,1fr))}.zas b{font-size:clamp(1.9rem,3.8vw,3.4rem);overflow-wrap:break-word}
.nag1{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.nag1>div:first-child{grid-column:1/-1;background:var(--k);color:var(--ink);display:flex;align-items:center;gap:clamp(18px,4vw,56px);padding:clamp(24px,3.4vw,48px)}.nag1>div:first-child .ik{width:clamp(110px,17vw,210px);height:clamp(110px,17vw,210px);margin:0;padding:clamp(16px,2.4vw,30px);border-radius:var(--r)}.nag1>div:first-child h3{color:inherit;font-size:clamp(2.6rem,7vw,5.6rem);line-height:1.06}.nag1>div:first-child p{font-size:1.2rem}.nag1 h3{font-size:clamp(1.35rem,1.9vw,1.75rem)}
.pas .cta{justify-content:center}.s--k .pas h2{line-height:1.24}.dwie .wstep p:first-child{font-size:clamp(1.25rem,1.9vw,1.55rem);line-height:1.45}
.wstecz{display:inline-block;color:#fff;font-weight:650;text-decoration:none;margin-bottom:14px}.wstecz:hover{text-decoration:underline}.zapis{padding-top:0;padding-bottom:clamp(48px,6vw,84px)}.bieg__pas{background:#161616;border-radius:var(--r);padding:clamp(22px,3vw,40px)}.bieg__link{position:absolute;inset:0;z-index:2;border-radius:var(--r)}.bieg__link:focus-visible{outline:3px solid var(--kd);outline-offset:-3px}.bieg .btn{position:relative;z-index:3}.bieg__foto img{transition:transform .5s}.bieg:hover .bieg__foto img{transform:scale(1.04)}.biegi{display:grid;gap:clamp(16px,2.4vw,28px)}.bieg{position:relative;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);background:#161616;border-radius:var(--r);overflow:hidden;min-height:330px}.bieg__foto{position:relative;overflow:hidden;display:flex;align-items:flex-end;padding:clamp(22px,2.6vw,34px);min-height:290px;color:#fff}.bieg__foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% 50%}.bieg__foto:after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 15%,rgba(0,0,0,.86))}.bieg__foto>div{position:relative;z-index:1;min-width:0}.bieg__foto b{font:400 1.25rem/1.3 Anton,Impact,sans-serif;color:var(--kd)}.bieg__foto h2{font-size:clamp(1.8rem,2.8vw,2.5rem);margin:4px 0 8px;line-height:1.2;overflow-wrap:break-word}.bieg__foto p{font-weight:600;line-height:1.4}
.bieg__dane{display:flex;flex-direction:column;justify-content:space-between;gap:34px;padding:clamp(22px,3vw,40px)}.bieg__dane ul{display:flex;flex-wrap:wrap;gap:10px;list-style:none;padding:0}.bieg__dane li{border:1px solid #4a4a4a;border-radius:99px;padding:9px 20px;color:#fff;font-weight:650;line-height:1.3}.bieg__dol{display:flex;align-items:flex-end;justify-content:space-between;gap:24px 32px;flex-wrap:wrap}.bieg__stan{flex:1 1 220px;max-width:340px}.bieg__stan b,.bieg__za b{font:400 1.7rem/1.25 Anton,Impact,sans-serif;text-transform:uppercase;color:#fff}.bieg__stan b:has(+span){font-size:clamp(3.2rem,5vw,4.4rem);line-height:1.1;color:var(--kd);margin-right:12px}.bieg__stan span{font-weight:650;color:#fff}.bieg__stan div{height:10px;border-radius:99px;background:#333;overflow:hidden;margin-top:12px}.bieg__stan i{display:block;height:100%;background:var(--kd);border-radius:99px}.bieg__za,.is-za .bieg__stan,.is-za .btn{display:none}.is-za .bieg__za{display:block}
@media(max-width:860px){.bieg{grid-template-columns:minmax(0,1fr)}.bieg__dol .btn{width:100%}.bieg__dane ul{gap:8px}.bieg__dane li{padding:7px 13px;font-size:.95rem}.bieg__stan{max-width:none;flex-basis:100%}}
@media(max-width:1000px){.nag1{grid-template-columns:repeat(2,minmax(0,1fr))}}
.puste{border:2px dashed var(--k);border-radius:22px;padding:22px;margin:16px;font-size:.95rem;color:#ddd}.zazn{box-shadow:inset 0 0 0 4px var(--k)}
@media(min-width:900px){.siatka--d>.karta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:64px}.siatka--d h3{grid-column:1/-1}}
@media(min-width:1101px){.menu .tel{display:none}.menu li:nth-child(n+8){display:none}}
@media(max-width:1100px){.menu label{display:grid}.menu>.w{gap:10px}.menu ul{position:absolute;top:calc(100% + 8px);left:0;right:0;max-height:calc(100vh - 120px);overflow:auto;background:inherit;background:#0b0b0b;border-radius:28px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);padding:10px 26px;flex-direction:column;gap:0;display:none}.menu--j ul{background:#fff}.menu input:checked~ul{display:flex}.menu li+li{border-top:1px solid rgba(128,128,128,.25)}.menu li a{display:block;padding:15px 0;font-size:1.1rem}}
@media(max-width:860px){.dwie,.boczny,.malo{grid-template-columns:minmax(0,1fr)}.galeria{grid-template-columns:1fr 1fr}.galeria img,.galeria img:nth-child(5n+2){grid-column:auto}.galeria img:nth-child(5n+1){grid-column:1/-1}}
@media(max-width:560px){body{font-size:16px}.zas{grid-template-columns:1fr 1fr;gap:10px}.zas>div{padding:18px}.staty .ik{width:58px;height:58px}.nag1{grid-template-columns:minmax(0,1fr);gap:10px}.nag1>div:not(:first-child){display:grid;grid-template-columns:74px minmax(0,1fr);gap:0 16px;padding:20px;align-items:center}.nag1>div:not(:first-child) .ik{width:74px;height:74px;margin:0;grid-row:1/3}.nag1 h3{margin-bottom:4px}.dzialania .btn{width:100%;margin-top:0!important}.dzialania{margin-top:26px}.skala{grid-template-columns:1fr 1fr;gap:26px 18px}.skala b{font-size:clamp(2.6rem,14vw,4rem)}.skala span{font-size:1rem}.stan{font-size:.92rem;padding:7px 16px}.menu{top:10px}.menu>.w{min-height:62px;padding:0 7px 0 20px}.menu .btn{display:none}.hero{min-height:92vh}.hero__foto{object-position:67% 40%}.hero:after{background:linear-gradient(0deg,#000 4%,rgba(0,0,0,.72) 36%,rgba(0,0,0,.08) 66%),linear-gradient(180deg,rgba(0,0,0,.45),transparent 22%)}.hero .w{padding-top:110px;padding-bottom:112px}.hero h1{font-size:clamp(2.7rem,14vw,4.4rem)}.hero--dlugi h1{font-size:clamp(1.9rem,10.4vw,3.4rem)}.cta .btn{flex:1 1 100%}.fakty dl div{padding:16px 18px;flex-basis:40%}.fakty dl div:nth-of-type(-n+2){flex-basis:100%}.liczby{grid-template-columns:1fr 1fr;gap:10px}.liczby>div{padding:20px 18px}.karta{padding:20px 16px}.x{display:none}.mecz{grid-template-columns:minmax(0,1fr) 72px minmax(0,1fr);gap:8px 12px;padding:14px 0;font-size:.95rem;hyphens:auto}.kiedy{grid-column:1/-1;text-align:center;line-height:1.3}.kiedy small{display:inline;margin-left:8px}table{table-layout:fixed}td,th{hyphens:auto}td:first-child,th:first-child{width:36px}th:nth-child(3){width:26px}th:nth-child(7){width:62px}th:nth-child(8){width:38px}.wynik{font-size:1.15rem}.filtr select{width:100%}.final--wielki .duel{grid-template-columns:1fr;gap:4px}.duel>*{text-align:center!important}.os li{grid-template-columns:72px 1fr;gap:14px}.os .g{font-size:1.3rem}.koniec .btn{font-size:1.05rem;padding:10px 20px}.partnerzy>*{min-height:150px}.partnerzy .glowny{min-height:200px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important;animation:none!important}}`;
  }

  /* Skrypt strony: odliczanie, filtr terminarza, odświeżanie wyników bez przeładowania. */
  const SKRYPT = `
document.documentElement.className='js';
window.pcIdz=function(h,cicho){var d=document,id=decodeURIComponent(String(h||'').replace('#',''))||'start',el=d.getElementById(id),s=el&&el.closest('[data-str]');if(!s){el=s=d.querySelector('[data-str]')}if(!s)return;
window.pcStr=s.id;[].forEach.call(d.querySelectorAll('[data-str]'),function(x){x.classList.toggle('is-on',x===s)});
[].forEach.call(d.querySelectorAll('.menu li a'),function(a){if(a.getAttribute('href')==='#'+(s.getAttribute('data-menu')||s.id))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
if(!cicho){if(el===s)window.scrollTo({top:0,behavior:'instant'});else el.scrollIntoView()}};
/* przed pierwszym meczem odliczanie, od pierwszego gwizdka trzy ostatnie wyniki */
window.pcZegar=function(){var t=Date.now();[].forEach.call(document.querySelectorAll('[data-mecze]'),function(x){
var l=x.pcM||(x.pcM=JSON.parse(x.getAttribute('data-mecze')).map(function(m){return{t:new Date(m[0]).getTime(),m:m}})),n=l.filter(function(y){return y.t>t})[0],trwa=l.length&&l[0].t<=t,o=x.querySelector('.ostatnie'),z=x.querySelector('.nast'),wyn=trwa&&o;
if(o)o.hidden=!wyn;z.hidden=!!wyn||!n;x.closest('section').hidden=!wyn&&!n;
if(z.hidden)return;var s=Math.max(0,Math.floor((n.t-t)/1000)),w=[Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60];
[].forEach.call(z.querySelectorAll('.zegar b'),function(b,i){b.textContent=i&&w[i]<10?'0'+w[i]:w[i]});
if(z.pcN===n)return;z.pcN=n;var k=z.querySelector('.nast__kto'),g=z.querySelector('.nast__gdzie');k.textContent='';if(n.m[1]){k.appendChild(document.createTextNode(n.m[1]));var i=document.createElement('i');i.textContent='-';k.appendChild(i);k.appendChild(document.createTextNode(n.m[2]))}g.textContent=n.m[3]});
[].forEach.call(document.querySelectorAll('.zywo'),function(x){x.hidden=!(+x.getAttribute('data-od')<=t&&t<=+x.getAttribute('data-do'))})};
/* przed turniejem, w trakcie i po nim strona mówi co innego */
window.pcBiegi=function(){var q=[].slice.call(document.querySelectorAll('.bieg')),n=new Date(),d=n.getFullYear()+'-'+('0'+(n.getMonth()+1)).slice(-2)+'-'+('0'+n.getDate()).slice(-2),z=0;q.forEach(function(y){var k=y.getAttribute('data-dzien');y.hidden=k<d;if(k<=d)y.classList.add('is-za');if(!y.hidden)z++});
var l=document.querySelector('[data-biegi]'),b=document.querySelector('[data-bez-biegow]');if(l)l.hidden=!z;if(b)b.hidden=!!z;[].forEach.call(document.querySelectorAll('.bieg__pas'),function(y){if(y.getAttribute('data-dzien')<=d)y.classList.add('is-za')})};
window.pcFaza=function(){window.pcBiegi();var x=document.body,o=x.getAttribute('data-od'),k=x.getAttribute('data-do'),t=new Date(),f=!o||t<new Date(o+'T00:00')?'przed':t<=new Date(k+'T23:59')?'trwa':'po';if(x.pcF===f)return;x.pcF=f;[].forEach.call(document.querySelectorAll('[data-faza]'),function(y){y.hidden=y.getAttribute('data-faza').split(' ').indexOf(f)<0})};
/* wybrana drużyna: następny mecz, miejsce w tabeli i wszystkie jej gry */
window.pcMoja=function(x){var d=document,gry=JSON.parse(x.getAttribute('data-gry')),tab=JSON.parse(x.getAttribute('data-tab')),s=x.querySelector('select'),w=x.querySelector('.moja__dane'),b=x.querySelector('.btn'),www=location.protocol.indexOf('http')===0&&window.top===window;
function el(n,k,t){var y=d.createElement(n);if(k)y.className=k;if(t!==undefined)y.textContent=t;return y}
if(window.pcDruzyna===undefined){window.pcDruzyna='';if(www)try{window.pcDruzyna=new URLSearchParams(location.search).get('druzyna')||localStorage.getItem('druzyna')||''}catch(e){}}
function rysuj(){var z=s.value,moje=gry.filter(function(g){return g[2]===z||g[3]===z}),t=tab[z],teraz=Date.now(),n=moje.filter(function(g){return !g[4]&&(!g[0]||new Date(g[0]).getTime()>teraz-18e5)})[0],k;w.textContent='';b.hidden=w.hidden=!z;if(!z)return;
if(n){k=el('div','karta');k.appendChild(el('p','','Następny mecz'));k.appendChild(el('div','duze',(n[2]===z?n[3]:n[2])||'Rywal do ustalenia'));k.appendChild(el('p','',n[1]));w.appendChild(k)}
if(t){k=el('div','karta');k.appendChild(el('p','',t[0]));k.appendChild(el('div','duze',t[3]?t[1]+'. miejsce':'Start już wkrótce'));if(t[3])k.appendChild(el('p','','Punkty: '+t[2]+' · bramki '+t[4]));w.appendChild(k)}
var f=moje.filter(function(g){return g[4]});if(f.length){k=el('div','karta');k.appendChild(el('p','','Forma'));var r=el('div','forma');f.forEach(function(g){var c=g[5]===''?'R':g[5]===z?'W':'P',i=el('i',c==='W'?'w':'',c);i.title=g[2]+' - '+g[3]+' '+g[4];r.appendChild(i)});k.appendChild(r);w.appendChild(k)}
k=el('div','karta moja__gry');moje.forEach(function(g){var m=el('div','mecz'),q=g[1].split(' · '),a=el('span','kiedy',q[1]||q[0]||'');a.appendChild(el('small','',q.length>1?[q[0]].concat(q.slice(2)).join(' · '):''));m.appendChild(a);m.appendChild(el('span','a'+(g[5]===g[2]&&g[5]?' wygr':''),g[2]||'do ustalenia'));m.appendChild(el('span','wynik',g[4]||'–:–'));m.appendChild(el('span',g[5]===g[3]&&g[5]?'wygr':'',g[3]||'do ustalenia'));k.appendChild(m)});w.appendChild(k)}
if([].some.call(s.options,function(o){return o.value===window.pcDruzyna}))s.value=window.pcDruzyna;
s.onchange=function(){window.pcDruzyna=s.value;if(www)try{localStorage.setItem('druzyna',s.value)}catch(e){}rysuj()};rysuj()};
window.pcWyslij=function(b){var u=location.href.split('#')[0].split('?')[0],m=b.closest('.moja'),z=m&&window.pcDruzyna,t=document.title+(z?': '+z:'');if(z)u+='?druzyna='+encodeURIComponent(z)+'#wyniki';
if(navigator.share)return navigator.share({title:t,url:u}).catch(function(){});
var s=b.querySelector('span'),n=s.textContent;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){s.textContent='Link skopiowany'},function(){s.textContent='Skopiuj adres z przeglądarki'}).then(function(){setTimeout(function(){s.textContent=n},2500)})};
window.addEventListener('hashchange',function(){window.pcIdz(location.hash)});document.addEventListener('click',function(z){var a=z.target.closest&&z.target.closest('a[href^="#"]');if(a&&a.getAttribute('href')===location.hash)window.pcIdz(location.hash)});setInterval(function(){window.pcZegar();window.pcFaza()},1000);
window.pcStart=function(){
var d=document,q=function(s){return[].slice.call(d.querySelectorAll(s))};window.pcIdz(window.pcStr||location.hash,window.pcStr||!location.hash);window.pcZegar();document.body.pcF='';window.pcFaza();q('.moja').forEach(window.pcMoja);
q('[data-start]').forEach(function(x){var s=new Date(x.getAttribute('data-start')+'T00:00'),k=new Date(x.getAttribute('data-koniec')+'T23:59'),t=new Date(),p=new Date(t.getFullYear(),t.getMonth(),t.getDate()),n=Math.round((s-p)/864e5);
if(t>k||n<1){x.hidden=true;return}x.hidden=false;x.textContent=n>1?'Do turnieju: '+n+' dni':'Gramy jutro'});
q('[data-terminarz]').forEach(function(b){var f=b.pcF||(b.pcF={dzien:'',zespol:''});
function pokaz(){q('[data-dzien-karta]').forEach(function(k){var ile=0;[].forEach.call(k.querySelectorAll('.mecz'),function(m){var ok=(!f.dzien||k.getAttribute('data-dzien-karta')===f.dzien)&&(!f.zespol||m.getAttribute('data-z').split('|').indexOf(f.zespol)>-1);m.hidden=!ok;if(ok)ile++});k.hidden=!ile});
[].forEach.call(b.querySelectorAll('button'),function(x){x.setAttribute('aria-pressed',x.value===f.dzien)});var s=b.querySelector('select');if(s)s.value=f.zespol}
b.onclick=function(z){if(z.target.tagName==='BUTTON'){f.dzien=z.target.value;pokaz()}};b.onchange=function(z){if(z.target.tagName==='SELECT'){f.zespol=z.target.value;pokaz()}};pokaz()})};
document.addEventListener('DOMContentLoaded',window.pcStart);
document.addEventListener('submit',function(z){var f=z.target;if(!f.hasAttribute('data-list'))return;z.preventDefault();var w=[].filter.call(f.elements,function(x){return x.name&&x.value.trim()}),m=w.pop();
window.pcList=f.getAttribute('action')+'?subject='+encodeURIComponent(document.title)+'&body='+encodeURIComponent(m.value.trim()+String.fromCharCode(13,10,13,10)+w.map(function(x){return x.name+': '+x.value.trim()}).join(String.fromCharCode(13,10)));location.href=window.pcList});
document.addEventListener('click',function(z){var y=z.target.closest('[data-wyslij]');if(y)window.pcWyslij(y);var a=z.target.closest('.menu li a');if(a)document.getElementById('menu').checked=false});`;

  const ODSWIEZANIE = `
if(location.protocol.indexOf('http')===0){var pcZnak='';setInterval(function(){fetch(location.href,{method:'HEAD',cache:'no-store'}).then(function(r){var z=(r.headers.get('etag')||'')+(r.headers.get('last-modified')||'')+(r.headers.get('content-length')||'');
if(!pcZnak||z===pcZnak){pcZnak=z;return}return fetch(location.href,{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){pcZnak=z;var n=new DOMParser().parseFromString(t,'text/html');
[].forEach.call(document.querySelectorAll('[data-zywe]'),function(x){var y=n.getElementById(x.id);if(!y)return;var s=x.querySelector('[data-terminarz]'),f=s&&s.pcF;x.innerHTML=y.innerHTML;var g=x.querySelector('[data-terminarz]');if(g&&f)g.pcF=f});window.pcStart()})}).catch(function(){})},60000)}`;

  /* dane: {turniej, profil, ust, bloki, mecze, tabele, mistrz, zwyciezca(m), rozegrany(m), grupowy(m),
     zespoly:[{nazwa,miasto}], partnerzy, linkZapisow, logo: {src, ciemne}}; opcje: {podglad, otwarty} */
  function html(d, opcje) {
    const o = opcje || {}, t = d.turniej, p = d.profil || {}, ust = d.ust, u = PC.util;
    const kolor = /^#[0-9a-f]{6}$/i.test(ust.kolor) ? ust.kolor : '#D4B36B';
    const nazwa = t.nazwa || 'Turniej';
    const termin = t.dataOd ? u.fmtZakres(t.dataOd, t.dataDo) : '';
    /* „14 czerwca 2026”, „13-14 czerwca 2026”, „31 maja - 1 czerwca 2026” */
    const terminSlownie = (x) => {
      if (!x.dataOd) return '';
      const f = (y, opcje) => new Date(y + 'T12:00').toLocaleDateString('pl-PL', opcje), dlugo = { day: 'numeric', month: 'long', year: 'numeric' };
      if (!x.dataDo || x.dataDo === x.dataOd) return f(x.dataOd, dlugo);
      return (x.dataOd.slice(0, 7) === x.dataDo.slice(0, 7) ? +x.dataOd.slice(8) + '-' : f(x.dataOd, { day: 'numeric', month: 'long' }) + ' - ') + f(x.dataDo, dlugo);
    };
    const mecze = d.mecze.filter((m) => m.zespolA || m.zespolB);
    const grupowe = mecze.filter(d.grupowy), finalowe = mecze.filter((m) => !d.grupowy(m));
    const zesp = (n) => n ? e(n) : '<span class="nie">do ustalenia</span>';
    const ma = (v) => v !== '' && v !== undefined && v !== null && !isNaN(+v);
    const karne = (m) => d.rozegrany(m) && +m.golA === +m.golB && ma(m.karneA) && ma(m.karneB) ? (+m.karneA) + ':' + (+m.karneB) : '';
    const naglowek = (x, domyslny) => { const n = x.tytul || domyslny; return n ? '<h2>' + tytul(n) + '</h2>' : ''; };
    const wstep = (x) => x.tekst ? '<div class="tresc wstep">' + tekst(x.tekst) + '</div>' : '';
    /* nagłówek z lewej, treść z prawej */
    /* Strona to jeden plik bez serwera, więc formularz składa gotowego maila do organizatora i otwiera go w poczcie piszącego. */
    const formularz = () => '<form class="list" data-list action="mailto:' + e(p.email) + '" method="post" enctype="text/plain"><h3>Napisz do nas</h3>' +
      [['Imię i nazwisko', 'name', ' required'], ['Klub', 'organization', ''], ['Telefon', 'tel', '']].map((y) => '<label>' + y[0] + '<input name="' + y[0] + '" autocomplete="' + y[1] + '"' + (y[1] === 'tel' ? ' type="tel"' : '') + y[2] + '></label>').join('') +
      '<label>Wiadomość<textarea name="Wiadomość" rows="5" required></textarea></label><button class="btn">Napisz wiadomość</button></form>';
    const MEDIA = [['facebook', 'Facebook', 'facebook.com/'], ['instagram', 'Instagram', 'instagram.com/'], ['tiktok', 'TikTok', 'tiktok.com/@'], ['linkedin', 'LinkedIn', 'linkedin.com/company/'], ['youtube', 'YouTube', 'youtube.com/@']];
    const organizator = () => {
      if (!p.nazwa) return '';
      const media = MEDIA.filter((m) => String(p[m[0]] || '').trim()).map((m) => { const v = String(p[m[0]]).trim(); return '<a href="' + e(/[./]/.test(v.replace(/^@[\w.]+$/, '')) ? adresWWW(v) : 'https://www.' + m[2] + v.replace(/^@/, '')) + '" target="_blank" rel="noopener">' + m[1] + '</a>'; }).join('');
      const w = [['Adres', e([p.ulica, [p.kod, p.miejscowosc].filter(Boolean).join(' ')].filter(Boolean).join(', '))], ['NIP', e(p.nip)], ['KRS', e(p.krs)], ['Osoba do kontaktu', e(p.osoba)], ['Strona', p.strona ? '<a href="' + e(adresWWW(p.strona)) + '" target="_blank" rel="noopener">' + e(bezHttp(p.strona)) + '</a>' : '']].filter((y) => y[1]);
      return '<div class="org"><small>Organizator</small><h3>' + e(p.nazwa) + '</h3>' + (p.opis || p.misja ? '<p>' + e(p.opis || p.misja) + '</p>' : '') + '<dl>' + w.map((y) => '<div><dt>' + y[0] + '</dt><dd>' + y[1] + '</dd></div>').join('') + '</dl>' + (media ? '<div class="org__media">' + media + '</div>' : '') + '</div>';
    };
    const boczny = (nag, tresc) => nag ? '<div class="boczny"><div>' + nag + '</div><div>' + tresc + '</div></div>' : tresc;
    const inicjaly = (n) => { const w = String(n).replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter(Boolean); return (w.length > 1 ? w.slice(0, 2).map((y) => y[0]).join('') : String(w[0] || '').slice(0, 2)).toUpperCase(); };
    /* „Zgłoś drużynę” prowadzi na zakładkę „Zapisy”, a dopiero stamtąd do formularza */
    const doZapisow = (l) => l ? '#zapisy' : '';
    const guzik = (x, domyslnyTekst, domyslnyLink) => { const l = x.link || domyslnyLink; return l ? '<a class="btn" href="' + e(adresWWW(l)) + '">' + e(x.przycisk || domyslnyTekst) + '</a>' : ''; };

    const boisko = (m) => /^\d+$/.test(m.boisko || '') ? 'boisko ' + m.boisko : m.boisko || '';
    const mecz = (m) => {
      const w = d.zwyciezca(m), k = karne(m);
      return '<div class="mecz" data-z="' + e([m.zespolA, m.zespolB].filter(Boolean).join('|')) + '"><span class="kiedy">' + e(m.godzina || '') +
        (m.boisko ? '<small>' + e(boisko(m)) + '</small>' : '') + '</span>' +
        '<span class="a' + (w && w === m.zespolA ? ' wygr' : '') + '">' + zesp(m.zespolA) + '</span><span class="wynik">' +
        (d.rozegrany(m) ? (+m.golA) + ':' + (+m.golB) + (k ? '<small>karne ' + k + '</small>' : '') : '<span class="nie">–:–</span>') + '</span>' +
        '<span class="' + (w && w === m.zespolB ? 'wygr' : '') + '">' + zesp(m.zespolB) + '</span></div>';
    };

    const druzyny = d.zespoly.length ? d.zespoly
      : PC.uklad.druzyny(mecze).sort((a, b) => a.localeCompare(b, 'pl')).map((n) => ({ nazwa: n }));

    const dniT = PC.uklad.dni(t);
    const kiedy = (m) => {
      const y = m.dzien ? dniT.find((z) => u.klucz(z.dzien) === u.klucz(m.dzien)) : dniT.length === 1 ? dniT[0] : null, g = PC.uklad.minuty(m.godzina);
      return y && y.data && g !== null ? y.data + 'T' + String(Math.floor(g / 60)).padStart(2, '0') + ':' + String(g % 60).padStart(2, '0') : '';
    };

    /* wpis do kalendarza w telefonie; bez godzin z harmonogramu to wydarzenie na cały dzień */
    const kalendarz = () => {
      const nap = (y) => String(y || '').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), kon = new Date((t.dataDo || t.dataOd || u.iso(u.dzis())) + 'T12:00');
      kon.setDate(kon.getDate() + 1);
      const od = String(t.dataOd || '').replace(/-/g, '');
      return !od ? '' : 'data:text/calendar;charset=utf-8,' + encodeURIComponent(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Panel turniejowy//PL', 'BEGIN:VEVENT', 'UID:' + (t.id || od) + '@turniej', 'DTSTAMP:' + od + 'T000000Z',
        'DTSTART;VALUE=DATE:' + od, 'DTEND;VALUE=DATE:' + u.iso(kon).replace(/-/g, ''), 'SUMMARY:' + nap(nazwa), 'LOCATION:' + nap(t.miejsce), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
    };
    /* „nagłówek | opis” w linii */
    const pary = (y) => linie(y).map((l) => l.replace(/^[-•]\s+/, '').split('|').map((q) => q.trim())).filter((q) => q[0]);
    const rozegrane = mecze.filter(d.rozegrany);

    const ikonaZasady = (n) => /czas/i.test(n) ? IKONY.Czas : /boisku/i.test(n) ? IKONY.Tarcza : /bramk/i.test(n) ? IKONY.Miejsce : /piłk/i.test(n) ? IKONY.Format : /karn|kartk/i.test(n) ? IKONY.Gwizdek : IKONY.Lista;
    const faktyZ = (y) => [['Termin', terminSlownie(y)], ['Miejsce', y.miejsce], ['Rocznik', y.rocznik], ['Format', y.format], ['Kategoria', y.kategoria]].filter((f) => f[1]), fakty = faktyZ(t);
    const faktyHTML = (dalej, y) => { const l = y ? faktyZ(y) : fakty; return !l.length ? '' : '<div class="fakty"><div class="w"><dl>' + l.map((f) => '<div><dt>' + IKONY[f[0]] + f[0] + '</dt><dd>' + e(f[1]) + '</dd></div>').join('') + (dalej || '') + '</dl></div></div>'; };
    const zespolyHTML = (x, l) => !l.length ? '' : { tresc: naglowek(x, 'Oni wychodzą *na boisko*') + wstep(x) + '<ul class="zespoly">' + l.map((z) => '<li><i aria-hidden="true">' + e(inicjaly(z.nazwa)) + '</i><span>' + e(z.nazwa) + (z.miasto ? '<small>' + e(z.miasto) + '</small>' : '') + '</span></li>').join('') + '</ul>' };

    /* każdy blok zwraca {tresc, tlo?, zywe?} albo pusty napis */
    const blok = {
      hero: (x) => {
        const h = x.tytul || nazwa;
        const maMecze = mecze.length && d.bloki.some((b) => ['terminarz', 'finaly', 'tabele'].indexOf(b.typ) !== -1 && b.wl !== false);
        const wolne = +t.limit > 0 && d.zgloszone > 0 ? Math.max(0, +t.limit - d.zgloszone) : 0;
        const stan = d.komplet ? 'Komplet drużyn' : !d.linkZapisow ? '' : wolne ? u.odmiana(wolne, 'Zostało', 'Zostały', 'Zostało') + ' ' + wolne + ' ' + u.odmiana(wolne, 'miejsce', 'miejsca', 'miejsc') : 'Zapisy otwarte';
        const ileD = d.komplet && +t.limit ? +t.limit : druzyny.length, jeden = !t.dataDo || t.dataDo === t.dataOd;
        /* zdanie pod hasłem składa się z danych; organizator może wpisać własne */
        const zdanie = '<p data-faza="przed">' + (ileD > 5 ? ileD + ' ' + u.odmiana(ileD, 'drużyna', 'drużyny', 'drużyn') + '. Jeden puchar. ' : 'Jeden puchar. ') + (jeden ? 'Dzień, na który pracuje się cały sezon.' : 'Dni, na które pracuje się cały sezon.') + '</p>' +
          '<p data-faza="trwa" hidden>Piłka w grze! Każdy gol i każda zmiana w tabeli od razu trafia na tę stronę.</p><p data-faza="po" hidden>Ostatni gwizdek za nami. ' + (d.mistrz ? 'Puchar podnosi ' + e(d.mistrz) + '.' : 'Dziękujemy wszystkim drużynom i kibicom.') + '</p>';
        const b1 = guzik(x, 'Zgłoś drużynę', t.dataOd && t.dataOd > u.iso(u.dzis()) ? doZapisow(d.linkZapisow) : '').replace('<a ', '<a data-faza="przed" ');
        const b2 = maMecze ? '<a class="btn' + (b1 ? ' btn--o' : '') + '" href="#wyniki"><span data-faza="przed">Zobacz terminarz</span><span data-faza="trwa" hidden>Wyniki na żywo</span><span data-faza="po" hidden>Zobacz wyniki</span></a>' : '';
        return { surowe: '<header class="hero' + (h.length > 28 || h.split(/\s+/).some((y) => y.length > 11) ? ' hero--dlugi' : '') + '">' + '<img class="hero__foto" src="' + e(x.foto || FOTO.puchar) + '" alt="">' +
          '<div class="w">' + (stan ? '<p class="stan" data-faza="przed">' + stan + '</p>' : '') + '<p class="stan" data-faza="trwa" hidden><i></i>Gramy teraz</p><p class="stan" data-faza="po" hidden>Turniej rozegrany</p>' +
          '<h1>' + tytul(h).replace(/ [-–] /, '<br>') + '</h1><div class="hero__pod">' + (x.tytul ? '<p>' + e(nazwa) + '</p>' : '') + (x.tekst ? tekst(x.tekst) : zdanie) + '</div>' +
          (b1 || b2 ? '<div class="cta">' + b1 + b2 + '</div>' : '') +
          '</div></header>' + faktyHTML(
          (t.dataOd && !d.bloki.some((b) => b.typ === 'mecze' && b.wl !== false) ? '<div class="odl nag" data-start="' + e(t.dataOd) + '" data-koniec="' + e(t.dataDo || t.dataOd) + '" hidden></div>' : '')) };
      },
      /* data-mecze: [kiedy, drużyna, drużyna, gdzie]; bez harmonogramu odlicza do pierwszego dnia turnieju */
      mecze: (x) => {
        const l = mecze.filter((m) => kiedy(m)).map((m) => [kiedy(m), m.zespolA && m.zespolB ? m.zespolA : '', m.zespolB || '', [m.dzien, m.godzina, boisko(m)].filter(Boolean).join(' · ')]);
        if (!l.length && t.dataOd) l.push([t.dataOd + 'T00:00', '', '', terminSlownie(t)]);
        const ostatnie = mecze.filter(d.rozegrany).slice(-3).reverse(), trwa = l.length && new Date(l[0][0]) <= new Date();
        if (!l.length || (trwa && !ostatnie.length && !l.some((y) => new Date(y[0]) > new Date()))) return '';
        const dalej = '<a class="btn" href="#wyniki">Wszystkie wyniki</a>';
        return { zywe: true, tresc: '<div data-mecze="' + e(JSON.stringify(l)) + '"><div class="nast" hidden><h2>' + tytul(x.tytul || 'Odliczamy do pierwszego gwizdka') + '</h2><div class="zegar">' +
          ['dni', 'godz.', 'min', 'sek.'].map((y) => '<div><b>0</b>' + y + '</div>').join('') + '</div><p class="nast__kto"></p><p class="nast__gdzie"></p>' + (x.tekst ? '<div class="tresc">' + tekst(x.tekst) + '</div>' : '') +
          '<div class="dzialania"><a class="btn btn--o" download="' + e(u.klucz(nazwa).replace(/[^a-z0-9]+/g, '-')) + '.ics" href="' + e(kalendarz()) + '">' + IKONY.Kalendarz + 'Dodaj do kalendarza</a><button type="button" class="btn btn--o" data-wyslij>' + IKONY.Wyslij + '<span>Wyślij drużynie</span></button></div></div>' +
          (ostatnie.length ? '<div class="ostatnie" hidden><h2>Prosto z boiska</h2><div class="karta">' + ostatnie.map(mecz).join('') + '</div>' + dalej + '</div>' : '') + '</div>' };
      },
      atuty: (x) => {
        const jeden = !t.dataDo || t.dataDo === t.dataOd, ik = ['Zywo', 'Tarcza', 'Gwizdek', 'Termin', 'Rocznik', 'Format'];
        const l = x.tekst ? pary(x.tekst) : [['Każdy gol na żywo', 'Tabela zmienia się po każdym wyniku. Dziadek w domu wie tyle, co trener przy linii.'],
          ['Twoja drużyna pod ręką', 'Wybierasz klub i widzisz następnego rywala, godzinę, boisko i miejsce w tabeli.'],
          [jeden ? 'Puchar w jeden dzień' : 'Gra o puchar', 'Pierwszy gwizdek, emocje w grupie i walka o każde miejsce. Szatnia, trybuny i drużyna, która gra razem do końca.']];
        return !l.length ? '' : { faza: x.tekst ? '' : 'przed trwa', tresc: naglowek(x, 'Tu gra się *na serio*') + '<div class="atuty">' + l.map((y, i) => '<div>' + IKONY[ik[i % ik.length]] + '<h3>' + e(y[0]) + '</h3>' + (y[1] ? '<p>' + e(y.slice(1).join(' ')) + '</p>' : '') + '</div>').join('') + '</div>' };
      },
      /* dorobek z profilu organizatora */
      skala: (x) => {
        const n = (y) => parseInt(String(y || '').replace(/\s/g, ''), 10) || 0, tys = (y) => String(y).replace(/\B(?=(\d{3})+(?!\d))/g, y > 9999 ? '\u00a0' : '');
        const l = [[n(p.edycje), 'edycja', 'edycje', 'edycji'], [n(p.zespolyLacznie), 'drużyna na boisku', 'drużyny na boisku', 'drużyn na boisku'], [n(p.zawodnicyLacznie), 'młody zawodnik', 'młodych zawodników', 'młodych zawodników']].filter((y) => y[0] > 1);
        return l.length < 2 ? '' : { tresc: naglowek(x, p.odRoku ? 'Gramy od *' + p.odRoku + '* roku' : 'Tyle już *zagraliśmy*') + wstep(x) +
          '<div class="skala">' + l.map((y) => '<div><b>' + tys(y[0]) + '</b><span>' + u.odmiana(y[0], y[1], y[2], y[3]) + '</span></div>').join('') + '</div>' };
      },
      moja: (x) => {
        const kto = PC.uklad.druzyny(mecze).sort((a, b) => a.localeCompare(b, 'pl')), tab = {};
        if (kto.length < 3) return '';
        d.tabele.forEach((g) => g.wiersze.forEach((w, i) => { if (!tab[w.zespol] || w.m) tab[w.zespol] = [PC.uklad.nazwaGrupy(g.grupa), i + 1, w.pkt, w.m, w.zd + ':' + w.st]; }));
        const gry = mecze.map((m) => [kiedy(m), [m.dzien, m.godzina, boisko(m)].filter(Boolean).join(' · '), m.zespolA || '', m.zespolB || '', d.rozegrany(m) ? (+m.golA) + ':' + (+m.golB) + (karne(m) ? ' k. ' + karne(m) : '') : '', d.rozegrany(m) ? d.zwyciezca(m) || '' : '']);
        return { zywe: true, tresc: naglowek(x, 'Znajdź *swoją* drużynę') + wstep(x) + '<div class="moja" data-gry="' + e(JSON.stringify(gry)) + '" data-tab="' + e(JSON.stringify(tab)) + '"><select aria-label="Twoja drużyna"><option value="">Wybierz drużynę</option>' + kto.map((k) => '<option>' + e(k) + '</option>').join('') +
          '</select><div class="moja__dane" hidden></div><button type="button" class="btn" data-wyslij hidden>' + IKONY.Wyslij + '<span>Wyślij rodzicom</span></button></div>' };
      },
      inne: (x) => !(d.inne || []).length ? '' : { tresc: naglowek(x, 'Następny *gwizdek*') + wstep(x) + '<div class="inne">' + d.inne.map((y) => '<div><b>' + e(u.fmtZakres(y.dataOd, y.dataDo)) + '</b><h3>' + e(y.nazwa) + '</h3><p>' + e([y.rocznik ? 'rocznik ' + y.rocznik : '', y.miejsce].filter(Boolean).join(' · ')) + '</p>' +
        (y.link ? '<a class="btn" href="#zapisy">Zgłoś drużynę</a>' : '') + '</div>').join('') + '</div>' },
      liczby: (x) => {
        let l = linie(x.tekst).map((w) => w.split('|').map((y) => y.trim())).filter((w) => w[0] && w[1]);
        if (!l.length) {
          const ile = (n, a, b, c) => [n, u.odmiana(n, a, b, c)];
          l = [ile(druzyny.length, 'drużyna', 'drużyny', 'drużyn'), ile(mecze.length, 'mecz', 'mecze', 'meczów'),
            ile(new Set(mecze.map((m) => m.boisko).filter(Boolean)).size, 'boisko', 'boiska', 'boisk'),
            ile(t.dataOd && t.dataDo && t.dataDo !== t.dataOd ? Math.round((new Date(t.dataDo || t.dataOd) - new Date(t.dataOd)) / 864e5) + 1 : 0, 'dzień gry', 'dni gry', 'dni gry')].filter((w) => w[0] > 1);
          /* przy kilku wpisanych drużynach liczby nic nie mówią, więc blok czeka na resztę danych */
          if (l.length < 2 || druzyny.length < 6) return '';
        }
        return { tlo: 'c', tresc: (x.tytul ? naglowek(x) : '') + '<div class="liczby">' + l.map((w) => '<div><b>' + e(w[0]) + '</b>' + e(w[1]) + '</div>').join('') + '</div>' };
      },
      opis: (x) => !x.tekst && !x.foto ? '' : { tresc: '<div class="dwie"><div class="tresc wstep">' + naglowek(x, 'Po to się *trenuje*') + tekst(x.tekst) + '</div><img src="' + e(x.foto || FOTO.murawa) + '" alt="" loading="lazy"></div>' },
      /* „co | ile” z części technicznej regulaminu */
      zasady: (x) => { const l = pary(x.tekst).filter((y) => y[1]); return !l.length ? '' : { tresc: naglowek(x, 'Tak *gramy*') + '<div class="staty zas">' + l.map((y) => '<div>' + ikonaZasady(y[0]) + '<b>' + e(y[1]) + '</b><small>' + e(y[0]) + '</small></div>').join('') + '</div>' }; },
      nagrody: (x) => { const l = pary(x.tekst); return !l.length ? '' : { tresc: naglowek(x, 'Jest *o co* grać') + '<div class="atuty nag1">' + l.map((y, i) => '<div>' + (i ? IKONY.Medal : PUCHAR) + '<div><h3>' + e(y[0]) + '</h3>' + (y[1] ? '<p>' + e(y.slice(1).join(' ')) + '</p>' : '') + '</div></div>').join('') + '</div>' }; },
      tekst: (x) => !x.tekst && !x.foto ? '' : { tresc: x.foto
        ? '<div class="dwie"><img src="' + e(x.foto) + '" alt="" loading="lazy"><div class="tresc">' + naglowek(x) + tekst(x.tekst) + guzik(x, 'Zobacz') + '</div></div>'
        : boczny(naglowek(x), '<div class="tresc">' + tekst(x.tekst) + '</div>' + guzik(x, 'Zobacz')) },
      zwyciezca: (x) => {
        if (!d.mistrz) return '';
        const inny = (m) => { const w = m && d.zwyciezca(m); return w ? (w === m.zespolA ? m.zespolB : m.zespolA) : ''; };
        const fin = finalowe.filter((m) => m.faza === 'Finał').pop(), o3 = finalowe.filter((m) => m.faza === 'O 3. miejsce').pop(), gold = d.tabele.find((g) => String(g.grupa).trim().toUpperCase() === 'GOLD');
        const drugi = fin ? inny(fin) : gold && (gold.wiersze[1] || {}).zespol, trzeci = fin ? o3 && d.zwyciezca(o3) : gold && (gold.wiersze[2] || {}).zespol, pod = drugi && trzeci;
        return { tlo: 'k', zywe: true, tresc: '<div class="mistrz' + (pod ? ' na-podium' : '') + '">' + PUCHAR + '<p>' + e(x.tytul || 'Puchar podnosi') + '</p><p class="nag">' + e(d.mistrz) + '</p>' + (x.tekst ? '<div class="tresc">' + tekst(x.tekst) + '</div>' : '') +
          (pod ? '<ol class="podium">' + [[2, drugi], [1, d.mistrz], [3, trzeci]].map((y) => '<li class="p' + y[0] + '"><p>' + e(y[1]) + '</p><div>' + y[0] + '</div></li>').join('') + '</ol>' : '') + '</div>' };
      },
      finaly: (x) => !finalowe.length ? '' : { zywe: true, tresc: naglowek(x, 'Droga *po puchar*') + wstep(x) + '<div class="siatka siatka--f">' + finalowe.slice().reverse().sort((a, b) => (b.faza === 'Finał') - (a.faza === 'Finał')).map((m) => {
        const w = d.zwyciezca(m), k = karne(m), gol = (g) => d.rozegrany(m) ? +g : '–';
        const opisMeczu = e([m.dzien, m.godzina, boisko(m), k ? 'karne ' + k : ''].filter(Boolean).join(' · '));
        if (m.faza === 'Finał') return '<div class="karta final final--wielki"><h3>Finał</h3><div class="duel"><span>' + zesp(m.zespolA) + '</span><b>' + gol(m.golA) + ':' + gol(m.golB) + '</b><span>' + zesp(m.zespolB) + '</span></div><small>' + opisMeczu + '</small></div>';
        return '<div class="karta final"><h3>' + e(m.faza) + '</h3><div class="p' + (w && w === m.zespolA ? ' wygr' : '') + '"><span>' + zesp(m.zespolA) + '</span><b>' + gol(m.golA) + '</b></div>' +
          '<div class="p' + (w && w === m.zespolB ? ' wygr' : '') + '"><span>' + zesp(m.zespolB) + '</span><b>' + gol(m.golB) + '</b></div><small>' +
          opisMeczu + '</small></div>'; }).join('') + '</div>' },
      tabele: (x) => !d.tabele.length ? '' : { zywe: true, tresc: naglowek(x, 'Walka *w grupach*') + wstep(x) + '<div class="siatka">' + d.tabele.map((g) =>
        '<div class="karta"><h3>' + e(PC.uklad.nazwaGrupy(g.grupa)) + '</h3><table><thead><tr><th>#</th><th class="zesp">Zespół</th><th title="Mecze">M</th><th class="x" title="Zwycięstwa">Z</th><th class="x" title="Remisy">R</th><th class="x" title="Porażki">P</th><th>Bramki</th><th>Pkt</th></tr></thead><tbody>' +
        g.wiersze.map((w, i) => '<tr' + (i < (parseInt(d.awans(g.grupa), 10) || 0) ? ' class="aw"' : '') + '><td><i>' + (i + 1) + '</i></td><td class="zesp">' + e(w.zespol) + '</td><td>' + w.m + '</td><td class="x">' + w.w + '</td><td class="x">' + w.r + '</td><td class="x">' + w.p +
          '</td><td>' + w.zd + ':' + w.st + '</td><td class="pkt">' + w.pkt + '</td></tr>').join('') + '</tbody></table></div>').join('') + '</div>' },
      terminarz: (x) => {
        const l = grupowe.length ? grupowe : mecze;
        if (!l.length) return '';
        const dni = [];
        l.forEach((m) => { const n = m.dzien || ''; let y = dni.find((z) => z.n === n); if (!y) dni.push(y = { n: n, m: [] }); y.m.push(m); });
        const kluby = PC.uklad.druzyny(l).sort((a, b) => a.localeCompare(b, 'pl'));
        return { zywe: true, tresc: naglowek(x, 'Mecz *po meczu*') + wstep(x) + '<div class="filtr" data-terminarz>' +
          (dni.length > 1 ? '<button type="button" value="" aria-pressed="true">Wszystkie dni</button>' + dni.map((y) => '<button type="button" value="' + e(y.n) + '" aria-pressed="false">' + e(y.n || 'Bez dnia') + '</button>').join('') : '') +
          (kluby.length > 2 ? '<select aria-label="Pokaż mecze drużyny"><option value="">Wszystkie drużyny</option>' + kluby.map((k) => '<option>' + e(k) + '</option>').join('') + '</select>' : '') + '</div>' +
          '<div class="siatka siatka--d">' + dni.map((y) => '<div class="karta" data-dzien-karta="' + e(y.n) + '">' + (y.n ? '<h3>' + e(y.n) + '</h3>' : '') + y.m.map(mecz).join('') + '</div>').join('') + '</div>' };
      },
      program: (x) => !linie(x.tekst).length ? '' : { tresc: boczny(naglowek(x, 'Plan dnia'), '<ol class="os">' + linie(x.tekst).map((l) => {
        const c = l.split('|').map((y) => y.trim());
        return c.length < 2 ? '<li class="dzien">' + e(c[0]) + '</li>' : '<li><span class="g">' + e(c[0]) + '</span><div class="o"><strong>' + e(c[1]) + '</strong>' + e(c.slice(2).join(' ')) + '</div></li>'; }).join('') + '</ol>') },
      zespoly: (x) => zespolyHTML(x, druzyny),
      zapisy: (x) => {
        const b = d.komplet ? '' : guzik(Object.assign({}, x, { link: doZapisow(x.link || d.linkZapisow) }), 'Zgłoś drużynę'), lim = +t.limit || 0, zaj = d.komplet ? lim : Math.min(lim, d.zgloszone || 0), wolne = lim - zaj;
        if (!b && !(d.komplet && lim)) return '';
        const licz = !lim ? '' : '<div class="miejsca"><b>' + (d.komplet ? lim : wolne) + '</b><span>' + (d.komplet ? u.odmiana(lim, 'drużyna', 'drużyny', 'drużyn') + ' na liście startowej' : u.odmiana(wolne, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc') + ' z ' + lim) + '</span>' + (zaj ? '<div><i style="width:' + Math.round(zaj / lim * 100) + '%"></i></div>' : '') + '</div>';
        return { tlo: 'k', faza: 'przed', guzik: !!b, tresc: '<div class="pas">' + naglowek(x, d.komplet ? 'Komplet! Lista zamknięta' : 'Zbierz drużynę. Zajmij miejsce') + licz + wstep(x) + b + '</div>' };
      },
      galeria: (x) => !(x.zdjecia || []).length ? '' : { tresc: naglowek(x, 'Tak to *wygląda*') + wstep(x) + '<div class="galeria">' + x.zdjecia.map((z) => '<img src="' + e(z) + '" alt="" loading="lazy">').join('') + '</div>' },
      partnerzy: (x) => {
        const l = d.partnerzy.length ? d.partnerzy.slice().sort((a, b) => (/główn/i.test(b.zakres || '') ? 1 : 0) - (/główn/i.test(a.zakres || '') ? 1 : 0)) : linie(p.partnerzy).map((n) => ({ nazwa: n.replace(/^[-•]\s+/, '') }));
        const nag = naglowek(x, 'Grają *z nami*') + wstep(x), malo = l.length < 3;
        return !l.length ? '' : { tresc: (malo ? '<div class="malo"><div>' + nag + '</div>' : nag) + '<div class="partnerzy">' + l.map((y) => {
          const s = (y.logo ? '<span class="znak logo"><img src="' + e(y.logo) + '" alt="' + e(y.nazwa) + '" loading="lazy"></span>' : '<span class="nag">' + e(y.nazwa) + '</span>') + (y.zakres ? '<small>' + e(y.zakres) + '</small>' : ''), k = /główn/i.test(y.zakres || '') ? ' class="glowny"' : '';
          return y.strona ? '<a' + k + ' href="' + e(adresWWW(y.strona)) + '" target="_blank" rel="noopener">' + s + '</a>' : '<div' + k + '>' + s + '</div>'; }).join('') + '</div>' + (malo ? '</div>' : '') };
      },
      kontakt: (x) => {
        const tel = String(p.telefon || '').replace(/[^\d+]/g, '');
        /* na stronie głównej kontakt zamyka stronę: duże zdjęcie i dwa przyciski */
        if (x.typ === 'kontaktStart') {
          const g = (p.telefon ? '<a class="btn" href="tel:' + e(tel) + '">' + IKONY.Telefon + e(p.telefon) + '</a>' : '') + (p.email ? '<a class="btn btn--o" href="mailto:' + e(p.email) + '">' + IKONY['E-mail'] + e(p.email) + '</a>' : '');
          return !g ? '' : { surowe: '<section class="koniec" id="blok-kontakt"><img class="hero__foto" src="' + FOTO.murawa + '" alt="" loading="lazy"><div class="w">' + naglowek(x, 'Do zobaczenia na boisku') + wstep(x) + '<div class="cta">' + g + '</div></div></section>' };
        }
        const l = [p.telefon ? ['Telefon', '<a href="tel:' + e(tel) + '">' + e(p.telefon) + '</a>'] : 0, p.email ? ['E-mail', '<a href="mailto:' + e(p.email) + '">' + e(p.email) + '</a>'] : 0].filter(Boolean);
        const dane = l.length ? '<dl class="kontakt">' + l.map((y) => '<div><dt>' + IKONY[y[0]] + y[0] + '</dt><dd>' + y[1] + '</dd></div>').join('') + '</dl>' : '', org = organizator(), form = p.email ? formularz() : '';
        return !dane && !org ? '' : { tresc: naglowek(x) + wstep(x) + dane + (org || form ? '<div class="napisz">' + form + org + '</div>' : '') };
      }
    };

    blok.kontaktStart = blok.kontakt;
    const logo = d.logo && d.logo.src;
    let zapisy = '';
    const wielokrotne = {}, znak = (x) => ' data-blok="' + e(x.id) + '"';
    const wlaczone = d.bloki.filter((x) => x.wl !== false && blok[x.typ]).map((x) => x.tekst || !(d.auto || {})[x.typ] ? x : Object.assign({}, x, { tekst: d.auto[x.typ], sam: true }));
    /* „O turnieju” kończy się tak jak strony dużych imprez: jednym krokiem dalej */
    const zakonczenie = () => {
      const b = t.dataOd && t.dataOd > u.iso(u.dzis()) && !d.komplet && d.linkZapisow ? '<a class="btn" href="' + e(adresWWW(doZapisow(d.linkZapisow))) + '">Zgłoś drużynę</a>' : '';
      return !b ? '' : '<section class="s s--k"><div class="w"><div class="pas"><h2 class="nag">' + 'Zabierz drużynę na boisko' + '</h2><div class="cta">' + b + '</div></div></div></section>';
    };
    /* zakładka „Zapisy”: każdy turniej osobno, ze zdjęciem, terminem, wolnymi miejscami i własnym przyciskiem */
    const wydarzenia = d.wydarzenia || [], blokZapisow = d.bloki.find((y) => y.typ === 'zapisy') || {};
    const idTurnieju = (w) => 'turniej-' + String(w.id).replace(/[^\w-]/g, ''), fotoTurnieju = (w, i) => w.foto || (i % 2 ? FOTO.murawa : FOTO.puchar), nazwaTurnieju = (w) => e(w.nazwa || 'Turniej').replace(/ [-–] /, '<br>');
    const stanZapisow = (w) => {
      const wolne = Math.max(0, (+w.limit || 0) - (w.zgloszone || 0)), komplet = w.stan === 'komplet' || (+w.limit > 0 && !wolne);
      const link = w.biezacy ? blokZapisow.link || w.link : w.link, otwarte = !komplet && w.stan === 'otwarte' && link;
      const ile = komplet ? 100 : Math.round((w.zgloszone || 0) / (+w.limit || 1) * 100);
      return '<div class="bieg__dol"><div class="bieg__stan">' +
        (komplet ? '<b>Komplet drużyn</b>' : otwarte && +w.limit ? '<b>' + wolne + '</b><span>' + u.odmiana(wolne, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc') + ' z ' + (+w.limit) + '</span>' : otwarte ? '<b>Zapisy otwarte</b>' : w.stan === 'zamkniete' ? '<b>Zapisy zamknięte</b>' : '<b>Zapisy ruszą wkrótce</b>') +
        (+w.limit && (komplet || otwarte) ? '<div><i style="width:' + ile + '%"></i></div>' : '') + '</div><div class="bieg__za"><b>Zapisy zamknięte</b></div>' +
        (otwarte ? '<a class="btn" href="' + e(adresWWW(link)) + '">' + e((w.biezacy && blokZapisow.przycisk) || 'Zgłoś drużynę') + '</a>' : '') + '</div>';
    };
    const bieg = (w, i) => '<article class="bieg" data-dzien="' + e(w.dataOd) + '"><a class="bieg__link" href="#' + idTurnieju(w) + '" aria-label="' + e(w.nazwa || 'Turniej') + '"></a><div class="bieg__foto"><img src="' + e(fotoTurnieju(w, i)) + '" alt="" loading="lazy"><div><b>' + e(u.fmtZakres(w.dataOd, w.dataDo)) + '</b><h2>' + nazwaTurnieju(w) + '</h2>' + (w.miejsce ? '<p>' + e(w.miejsce) + '</p>' : '') + '</div></div>' +
      '<div class="bieg__dane"><ul>' + [terminSlownie(w), w.rocznik ? 'Rocznik ' + w.rocznik : '', w.kategoria, w.format].filter(Boolean).map((y) => '<li>' + e(y) + '</li>').join('') + '</ul>' + stanZapisow(w) + '</div></article>';
    const stronaZapisow = () => (wydarzenia.length ? '<section class="s s--c" data-biegi><div class="w"><div class="biegi">' + wydarzenia.map(bieg).join('') + '</div></div></section>' : '') +
      '<section class="s s--k" data-bez-biegow' + (wydarzenia.length ? ' hidden' : '') + '><div class="w"><div class="pas"><h2 class="nag">Zapisy zamknięte</h2><div class="cta"><a class="btn" href="#kontakt">Napisz do nas</a></div></div></div></section>';
    /* podstrona turnieju: fakty, zapisy i te same bloki co w „O turnieju”, tylko z danymi tego turnieju */
    const stronaTurnieju = (w, i) => {
      let ciemny = true;
      const srodek = (w.bloki || []).map((x) => {
        const b = x.typ === 'zespoly' ? zespolyHTML(x, w.zespoly || []) : blok[x.typ] && blok[x.typ](x);
        if (!b || !b.tresc) return '';
        const tlo = b.tlo || (ciemny ? '' : 'c'); ciemny = tlo !== '';
        return '<section class="s' + (tlo ? ' s--' + tlo : '') + '"' + (b.faza ? ' data-faza="' + b.faza + '"' : '') + '><div class="w">' + b.tresc + '</div></section>';
      }).join('');
      return '<main class="str" id="' + idTurnieju(w) + '" data-str="turniej" data-menu="zapisy"><header class="pod"><img class="hero__foto" src="' + e(fotoTurnieju(w, i)) + '" alt=""><div class="w"><a class="wstecz" href="#zapisy">← Wszystkie turnieje</a><h1>' + nazwaTurnieju(w) + '</h1></div></header>' + faktyHTML('', w) +
        '<section class="s s--c zapis"><div class="w"><div class="bieg__pas" data-dzien="' + e(w.dataOd) + '">' + stanZapisow(w) + '</div></div></section>' + srodek + '</main>';
    };
    const strony = STRONY.map((st) => {
      const start = st.k === 'start', podtytul = st.k === 'zapisy' ? (wydarzenia.length > 1 ? 'Wybierz turniej i zgłoś drużynę' : t.nazwa || '') : [t.nazwa, termin].filter(Boolean).join(' · ');
      let ciemny = true, cialo = '', jest = false;
      wlaczone.filter((x) => (x.str || 'opis') === st.k).forEach((x) => {
        const w = blok[x.typ](x);
        if (!w) { if (o.podglad && o.otwarty === x.id) cialo += '<div class="puste"' + znak(x) + '>Ten blok jest jeszcze pusty i nie pojawi się na stronie.</div>'; return; }
        jest = true;
        if (w.surowe) { cialo += w.surowe.replace(/^<(\w+)/, '<$1' + znak(x)); ciemny = true; return; }
        const id = 'blok-' + (wielokrotne[x.typ] ? x.typ + '-' + (++wielokrotne[x.typ]) : (wielokrotne[x.typ] = 1, x.typ));
        const tlo = w.tlo || (ciemny ? '' : 'c');
        ciemny = tlo !== '';
        /* zakładka z wynikami odświeża się cała, więc na stronie głównej znacznik ma tylko blok z odliczaniem */
        cialo += '<section class="s' + (tlo ? ' s--' + tlo : '') + '" id="' + id + '"' + znak(x) + (w.faza ? ' data-faza="' + w.faza + '"' : '') + (w.zywe && st.k !== 'wyniki' ? ' data-zywe' : '') + '><div class="w">' + w.tresc + '</div></section>';
      });
      if (st.k === 'zapisy') { cialo = stronaZapisow() + cialo; }
      else if (!start && !jest) {
        if (st.k === 'wyniki') cialo = '<section class="s"><div class="w"><div class="tresc"><p>Terminarz i wyniki pojawią się tutaj.</p></div></div></section>' + cialo;
        else if (!cialo && !(st.k === 'opis' && fakty.length)) return null;
      }
      return { st: st, html: '<main class="str' + (start ? ' is-on' : '') + '" id="' + st.id + '" data-str="' + st.k + '"' + (st.k === 'wyniki' ? ' data-zywe' : '') + '>' +
        (start ? '' : '<header class="pod"><img class="hero__foto" src="' + (st.k === 'opis' ? FOTO.puchar : FOTO.murawa) + '" alt=""><div class="w"><h1>' + st.nazwa + '</h1><p>' + e(podtytul) + '</p></div></header>' + (st.k === 'opis' ? faktyHTML() : '')) + cialo + (st.k === 'opis' ? zakonczenie() : '') + '</main>' };
    }).filter(Boolean);
    const czasy = mecze.map(kiedy).filter(Boolean).map((x) => new Date(x).getTime());
    let menu = strony.filter((x) => x.st.k !== 'start').map((x) => '<li><a href="#' + x.st.id + '">' + x.st.nazwa +
      (x.st.k === 'wyniki' && czasy.length ? '<i class="zywo" hidden data-od="' + Math.min.apply(null, czasy) + '" data-do="' + (Math.max.apply(null, czasy) + 36e5) + '"></i>' : '') + '</a></li>').join('');
    if (wydarzenia.some((w) => w.stan === 'otwarte' && (w.link || (w.biezacy && blokZapisow.link)))) zapisy = '<a class="btn" href="#zapisy">' + e(blokZapisow.przycisk || 'Zgłoś drużynę') + '</a>';
    const naGorze = '<nav class="menu' + (logo && d.logo.ciemne ? ' menu--j' : '') + '"><div class="w"><a class="marka nag" href="#start">' + (logo ? '<img src="' + e(logo) + '" alt="' + e(nazwa) + '">' : e(p.skrot || nazwa)) + '</a>' +
      (menu ? '<input type="checkbox" id="menu" aria-label="Menu"><ul>' + menu + '</ul>' + zapisy + '<label for="menu">☰</label>' : zapisy) + '</div></nav>';
    const opis = [nazwa, termin, t.miejsce, t.rocznik ? 'rocznik ' + t.rocznik : ''].filter(Boolean).join(', ');
    const ld = JSON.stringify(Object.assign({ '@context': 'https://schema.org', '@type': 'SportsEvent', name: nazwa, sport: p.dyscyplina || undefined }, t.dataOd ? { startDate: t.dataOd, endDate: t.dataDo || t.dataOd } : {},
      t.miejsce ? { location: { '@type': 'Place', name: t.miejsce, address: t.miejsce } } : {}, p.nazwa ? { organizer: { '@type': 'Organization', name: p.nazwa, url: p.strona ? adresWWW(p.strona) : undefined } } : {})).replace(/</g, '\\u003c');

    const cale = naGorze + strony.map((x) => x.html).join('') + wydarzenia.map(stronaTurnieju).join('');
    return '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + e(nazwa) + '</title><meta name="description" content="' + e(opis) + '"><meta property="og:title" content="' + e(nazwa) + '"><meta property="og:description" content="' + e(opis) + '"><meta name="theme-color" content="#000000">' +
      '<style>' + styl(kolor) + styleIkon(cale) + '</style><script type="application/ld+json">' + ld + '</' + 'script><script>' + SKRYPT + (!o.podglad ? ODSWIEZANIE : '') + '</' + 'script></head><body' + (t.dataOd ? ' data-od="' + e(t.dataOd) + '" data-do="' + e(t.dataDo || t.dataOd) + '"' : '') + '>' + cale + '</body></html>';
  }

  return { html, STRONY };
})();

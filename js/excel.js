/* Plik .xlsx składany w przeglądarce, bez bibliotek. Komórka: wartość albo { w, tlo, gruby, srodek, format, formula }. */

window.PC = window.PC || {};

PC.excel = (function () {
  const xml = (x) => String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const NAGL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const kol = (i) => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

  /* zip bez kompresji */
  function zip(pliki) {
    const cz = [], spis = [], kod = new TextEncoder();
    let poz = 0;
    const lb = (l) => { const b = new Uint8Array(l.reduce((a, x) => a + x[1], 0)), d = new DataView(b.buffer); let i = 0; l.forEach(([v, n]) => { if (n === 2) d.setUint16(i, v, true); else d.setUint32(i, v, true); i += n; }); return b; };
    pliki.forEach(([nazwa, tresc]) => {
      const n = kod.encode(nazwa), b = kod.encode(tresc), wsp = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      const g = lb([[0x04034b50, 4]].concat(wsp));
      cz.push(g, n, b);
      spis.push(lb([[0x02014b50, 4], [20, 2]].concat(wsp, [[0, 2], [0, 2], [0, 2], [0, 4], [poz, 4]])), n);
      poz += g.length + n.length + b.length;
    });
    const dl = spis.reduce((a, x) => a + x.length, 0);
    return new Blob(cz.concat(spis, [lb([[0x06054b50, 4], [0, 2], [0, 2], [pliki.length, 2], [pliki.length, 2], [dl, 4], [poz, 4], [0, 2]])]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* arkusze: [{ nazwa, wiersze: [[komórka]], scal: ['A1:C1'], szer: [liczba] }], aktywny = numer karty otwieranej na start */
  function plik(arkusze, aktywny) {
    const style = [''], tla = [], formaty = [], nazwy = [];
    const styl = (k) => {
      const s = JSON.stringify([k.tlo || '', !!k.gruby, !!k.srodek, k.format || '']);
      if (style.indexOf(s) === -1) style.push(s);
      if (k.tlo && tla.indexOf(k.tlo) === -1) tla.push(k.tlo);
      if (k.format && formaty.indexOf(k.format) === -1) formaty.push(k.format);
      return style.indexOf(s);
    };
    const karty = arkusze.map((a, nr) => {
      let n = String(a.nazwa).replace(/[\\/?*[\]:]/g, '-').slice(0, 28), i = 2;
      const baza = n;
      while (nazwy.indexOf(n.toLowerCase()) !== -1) n = baza + ' ' + i++;
      nazwy.push(n.toLowerCase());
      const wiersze = a.wiersze.map((w, y) => '<row r="' + (y + 1) + '">' + w.map((k, x) => {
        if (k === null || k === undefined || k === '') return '';
        const o = typeof k === 'object' ? k : { w: k }, r = ' r="' + kol(x) + (y + 1) + '" s="' + styl(o) + '"';
        if (o.formula) return '<c' + r + '><f>' + xml(o.formula) + '</f><v>' + Number(o.w || 0) + '</v></c>';
        if (typeof o.w === 'number') return '<c' + r + '><v>' + o.w + '</v></c>';
        return o.w === '' || o.w === undefined || o.w === null ? '<c' + r + '/>' : '<c' + r + ' t="inlineStr"><is><t xml:space="preserve">' + xml(o.w) + '</t></is></c>';
      }).join('') + '</row>').join('');
      return { nazwa: n, tresc: NAGL + '<worksheet ' + NS + '><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"' + (nr === (aktywny || 0) ? ' tabSelected="1"' : '') + '/></sheetViews>' +
        '<cols>' + a.szer.map((s, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + s + '" customWidth="1"/>').join('') + '</cols><sheetData>' + wiersze + '</sheetData>' +
        ((a.scal || []).length ? '<mergeCells count="' + a.scal.length + '">' + a.scal.map((s) => '<mergeCell ref="' + s + '"/>').join('') + '</mergeCells>' : '') +
        '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>' };
    });
    const xf = style.map((s) => {
      if (!s) return '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>';
      const [tlo, gruby, srodek, format] = JSON.parse(s);
      return '<xf numFmtId="' + (format ? 164 + formaty.indexOf(format) : 0) + '" fontId="' + (gruby ? 1 : 0) + '" fillId="' + (tlo ? 2 + tla.indexOf(tlo) : 0) + '" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' + (srodek ? ' horizontal="center"' : '') + '/></xf>';
    }).join('');
    const kr = (n) => '<' + n + ' style="thin"><color rgb="FFBFBFBF"/></' + n + '>', cz = '<sz val="11"/><name val="Calibri"/><family val="2"/>';
    const styles = NAGL + '<styleSheet ' + NS + '>' + (formaty.length ? '<numFmts count="' + formaty.length + '">' + formaty.map((f, i) => '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + xml(f) + '"/>').join('') + '</numFmts>' : '') +
      '<fonts count="2"><font>' + cz + '</font><font><b/>' + cz + '</font></fonts><fills count="' + (2 + tla.length) + '"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      tla.map((t) => '<fill><patternFill patternType="solid"><fgColor rgb="FF' + t + '"/><bgColor indexed="64"/></patternFill></fill>').join('') + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ['left', 'right', 'top', 'bottom'].map(kr).join('') + '<diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + style.length + '">' + xf + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const PAK = 'http://schemas.openxmlformats.org/package/2006/', TYP = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', NAGL + '<Types xmlns="' + PAK + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + TYP + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + TYP + 'styles+xml"/>' +
        karty.map((k, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + TYP + 'worksheet+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', NAGL + '<Relationships xmlns="' + PAK + 'relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', NAGL + '<workbook ' + NS + ' xmlns:r="' + REL + '"><bookViews><workbookView activeTab="' + (aktywny || 0) + '"/></bookViews><sheets>' + karty.map((k, i) => '<sheet name="' + xml(k.nazwa) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', NAGL + '<Relationships xmlns="' + PAK + 'relationships">' + karty.map((k, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (karty.length + 1) + '" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', styles]
    ].concat(karty.map((k, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', k.tresc])));
  }

  return { plik, kol };
})();

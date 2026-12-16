/* FELIPE SANTOS — DANFE em PDF (retrato, A4) a partir do XML da NF-e modelo 55 */
(() => {
  'use strict';
  const tools = window.FSTools;
  if (!tools) return;
  const { $, out, jobs, loadPdf, filesFrom, readBatch, errorList, paragraph, plural, save, zip, setStatus, breathe, grid, fileSize, uniqueNames, brDate } = tools;
  const { at, val, all } = tools.nfe;

  /* ── Código de barras CODE-128 ── */

  const PATTERNS = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 '
    + '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 '
    + '131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 '
    + '213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 '
    + '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 '
    + '421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
  const CODE_B = 100;
  const CODE_C = 99;

  /* Pares de dígitos usam o conjunto C; letras do CNPJ alfanumérico usam o B. */
  function code128(text) {
    const digitsFrom = (index) => text.slice(index).match(/^\d*/)[0].length;
    const codes = [];
    let set = digitsFrom(0) >= 4 || digitsFrom(0) === text.length ? 'C' : 'B';
    if (text.length % 2 && digitsFrom(0) === text.length) set = 'B';
    codes.push(set === 'C' ? 105 : 104);
    let i = 0;
    while (i < text.length) {
      if (set === 'C') {
        if (digitsFrom(i) >= 2) { codes.push(+text.substr(i, 2)); i += 2; }
        else { codes.push(CODE_B); set = 'B'; }
      } else {
        const run = digitsFrom(i);
        if (run >= 4 && run % 2 === 0) { codes.push(CODE_C); set = 'C'; }
        else { codes.push(text.charCodeAt(i) - 32); i++; }
      }
    }
    codes.push(codes.reduce((sum, code, index) => sum + code * Math.max(1, index), 0) % 103, 106);
    return codes.map((code) => PATTERNS[code]).join('');
  }

  /* ── Formatação ── */

  const fixed = (text, digits = 2) => (text === '' ? '' : Number(text).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  const flexible = (text, min, max) => (text === '' ? '' : Number(text).toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }));
  const time = (text) => (text.match(/T(\d{2}:\d{2}:\d{2})/) || [])[1] || '';
  const documentId = (text) => (text.length === 14 ? text.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')
    : text.length === 11 ? text.replace(/^(.{3})(.{3})(.{3})(.{2})$/, '$1.$2.$3-$4') : text);
  const zipCode = (text) => text.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  const phone = (text) => text.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  const taxId = (node) => documentId(val(node, 'CNPJ') || val(node, 'CPF') || val(node, 'idEstrangeiro'));
  const street = (node) => [val(node, 'xLgr'), val(node, 'nro'), val(node, 'xCpl')].filter(Boolean).join(', ');
  /* A fonte padrão do PDF só tem caracteres latinos. */
  const latin = (text) => String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF€‚„…†‡‰Š‹ŒŽ‘’“”•–—™š›œžŸ]/g, '?');

  const FREIGHT = { 0: '0 - Remetente (CIF)', 1: '1 - Destinatário (FOB)', 2: '2 - Terceiros', 3: '3 - Próprio remetente', 4: '4 - Próprio destinatário', 9: '9 - Sem frete' };

  /* ── Desenho ── */

  const MM = 72 / 25.4;
  const LEFT = 5;
  const WIDTH = 200;
  const BOTTOM = 292;

  async function render(target, fonts, note) {
    const { rgb } = PDFLib;
    const black = rgb(0, 0, 0);
    const { regular, bold } = fonts;
    const { inf, key, protocol } = note;
    const ide = at(inf, 'ide');
    const emit = at(inf, 'emit');
    const dest = at(inf, 'dest');
    const totals = at(inf, 'total/ICMSTot');
    const issue = val(ide, 'dhEmi') || val(ide, 'dEmi');
    const exit = val(ide, 'dhSaiEnt') || val(ide, 'dSaiEnt');
    const invoice = val(ide, 'nNF').padStart(9, '0').replace(/(\d{3})(\d{3})(\d{3})$/, '$1.$2.$3');
    const test = val(ide, 'tpAmb') === '2';
    let page;

    const text = (value, x, y, options = {}) => {
      const { size = 8, font = regular, width, align = 'left', min = 4.5 } = options;
      let content = latin(value);
      if (!content) return;
      let actual = size;
      if (width) {
        while (actual > min && font.widthOfTextAtSize(content, actual) > width * MM) actual -= 0.25;
        while (content.length > 1 && font.widthOfTextAtSize(content, actual) > width * MM) content = content.slice(0, -2).trimEnd() + '…';
      }
      const used = font.widthOfTextAtSize(content, actual) / MM;
      const shift = align === 'center' ? ((width || 0) - used) / 2 : align === 'right' ? (width || 0) - used : 0;
      page.drawText(content, { x: (x + shift) * MM, y: (297 - y) * MM, size: actual, font, color: black });
    };
    const box = (x, y, width, height) => page.drawRectangle({ x: x * MM, y: (297 - y - height) * MM, width: width * MM, height: height * MM, borderWidth: 0.5, borderColor: black });
    const line = (x1, y1, x2, y2, dash) => page.drawLine({ start: { x: x1 * MM, y: (297 - y1) * MM }, end: { x: x2 * MM, y: (297 - y2) * MM }, thickness: 0.5, color: black, dashArray: dash });
    const field = (label, value, x, y, width, height = 8, options = {}) => {
      box(x, y, width, height);
      text(label, x + 1, y + 2.4, { size: 5, width: width - 2 });
      text(value, x + 1, y + height - 1.6, { size: 8.5, width: width - 2, ...options });
    };
    const fields = (y, items, height = 8) => {
      let x = LEFT;
      items.forEach(([label, value, width, options]) => { field(label, value, x, y, width, height, options); x += width; });
      return y + height;
    };
    const title = (value, y) => { text(value, LEFT, y + 2.8, { size: 6, font: bold }); return y + 3.6; };
    const wrap = (value, width, size, font = regular) => {
      const limit = width * MM;
      const lines = [];
      String(value ?? '').split(/\r?\n|\|/).forEach((block) => {
        let current = '';
        latin(block).trim().split(' ').forEach((word) => {
          let rest = word;
          const joined = current ? current + ' ' + rest : rest;
          if (font.widthOfTextAtSize(joined, size) <= limit) { current = joined; return; }
          if (current) lines.push(current);
          while (font.widthOfTextAtSize(rest, size) > limit) {
            let cut = rest.length;
            while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > limit) cut--;
            lines.push(rest.slice(0, cut));
            rest = rest.slice(cut);
          }
          current = rest;
        });
        if (current) lines.push(current);
      });
      return lines;
    };
    const right = { align: 'right' };

    /* ── Dados adicionais ── */
    const ibs = val(inf, 'total/IBSCBSTot/gIBS/vIBS');
    const cbs = val(inf, 'total/IBSCBSTot/gCBS/vCBS');
    const place = (label, node) => (node ? label + ': ' + [val(node, 'xNome'), taxId(node), street(node), val(node, 'xBairro'), val(node, 'xMun') + '/' + val(node, 'UF')].filter(Boolean).join(' - ') : '');
    const contingency = val(ide, 'dhCont');
    const extra = [
      contingency && 'Emitida em contingência em ' + brDate(contingency) + ' ' + time(contingency) + '. Motivo: ' + val(ide, 'xJust'),
      val(inf, 'infAdic/infCpl'),
      val(inf, 'infAdic/infAdFisco') && 'Informações ao fisco: ' + val(inf, 'infAdic/infAdFisco'),
      place('Local de retirada', at(inf, 'retirada')),
      place('Local de entrega', at(inf, 'entrega')),
      ibs || cbs ? 'Totais informados no XML: IBS R$ ' + (fixed(ibs) || '0,00') + ', CBS R$ ' + (fixed(cbs) || '0,00') : '',
      val(totals, 'vTotTrib') && 'Valor aproximado dos tributos: R$ ' + fixed(val(totals, 'vTotTrib'))
    ].filter(Boolean).join('\n');
    const INFO_WIDTH = 130;
    const INFO_LINE = 2.7;
    const infoLines = wrap(extra, INFO_WIDTH - 2, 6.5);

    /* ── Itens ── */
    const simple = ['1', '4'].includes(val(emit, 'CRT'));
    const columns = [
      ['CÓDIGO', 18], ['DESCRIÇÃO DO PRODUTO / SERVIÇO', 48], ['NCM/SH', 14], [simple ? 'CSOSN' : 'CST', 9], ['CFOP', 8], ['UN', 8], ['QUANT.', 15],
      ['VALOR UNIT.', 15], ['VALOR TOTAL', 16], ['BC ICMS', 15], ['V. ICMS', 12], ['V. IPI', 10], ['% ICMS', 6.5], ['% IPI', 5.5]
    ];
    const ROW_LINE = 2.6;
    const items = all(inf, 'det').map((det) => {
      const prod = at(det, 'prod');
      const icms = at(det, 'imposto/ICMS')?.firstElementChild;
      const ipi = at(det, 'imposto/IPI/IPITrib');
      const description = [val(prod, 'xProd'), val(det, 'infAdProd')].filter(Boolean).join('\n');
      const lines = [wrap(val(prod, 'cProd'), 16.4, 6), wrap(description, 46.4, 6)];
      return {
        lines,
        height: Math.max(lines[0].length, lines[1].length, 1) * ROW_LINE + 1.2,
        values: [val(prod, 'NCM'), val(icms, 'orig') + (val(icms, 'CST') || val(icms, 'CSOSN')), val(prod, 'CFOP'), val(prod, 'uCom'),
          flexible(val(prod, 'qCom'), 2, 4), flexible(val(prod, 'vUnCom'), 2, 10), fixed(val(prod, 'vProd')), fixed(val(icms, 'vBC') || '0'),
          fixed(val(icms, 'vICMS') || '0'), fixed(val(ipi, 'vIPI') || '0'), fixed(val(icms, 'pICMS') || '0'), fixed(val(ipi, 'pIPI') || '0')]
      };
    });

    /* ── Paginação: altura disponível na primeira folha e nas seguintes ── */
    const bills = all(at(inf, 'cobr'), 'dup');
    const billRows = Math.ceil(bills.length / 6);
    const bill = at(inf, 'cobr/fat');
    const billHeight = bills.length || bill ? 3.6 + (bill ? 5 : 0) + billRows * 8 : 0;
    const service = at(inf, 'total/ISSQNtot');
    const FIRST_TOP = 21 + 36 + 16 + 3.6 + 24 + billHeight + 3.6 + 16 + 3.6 + 24;
    const FOOTER = 34 + (service ? 11.6 : 0);
    const TABLE_HEAD = 3.6 + 5;
    const OTHER_TOP = LEFT + 36 + 16;
    const firstSpace = BOTTOM - FOOTER - LEFT - FIRST_TOP - TABLE_HEAD;
    const otherSpace = BOTTOM - OTHER_TOP - TABLE_HEAD;
    const firstInfo = infoLines.slice(0, 10);
    const restInfo = infoLines.slice(10);
    const pages = [{ items: [], space: firstSpace, info: [] }];
    items.forEach((item) => {
      let current = pages[pages.length - 1];
      if (item.height > current.space && (current.items.length || pages.length === 1)) { current = { items: [], space: otherSpace, info: [] }; pages.push(current); }
      current.items.push(item);
      current.space -= item.height;
    });
    if (restInfo.length) {
      if (pages.length === 1) pages.push({ items: [], space: otherSpace, info: [] });
      restInfo.forEach((content) => {
        let current = pages[pages.length - 1];
        const needed = INFO_LINE + (current.info.length ? 0 : 8);
        if (needed > current.space) { current = { items: [], space: otherSpace, info: [] }; pages.push(current); }
        current.space -= current.info.length ? INFO_LINE : 8 + INFO_LINE;
        current.info.push(content);
      });
    }

    const header = (top, number) => {
      box(LEFT, top, 80, 36);
      text('IDENTIFICAÇÃO DO EMITENTE', LEFT + 1, top + 2.6, { size: 5 });
      let y = top + 9;
      wrap(val(emit, 'xNome'), 76, 10, bold).slice(0, 3).forEach((content) => { text(content, LEFT + 2, y, { size: 10, font: bold, width: 76, align: 'center' }); y += 4; });
      const address = at(emit, 'enderEmit');
      y += 1;
      [street(address), [val(address, 'xBairro'), zipCode(val(address, 'CEP'))].filter(Boolean).join(' - '),
        [val(address, 'xMun'), val(address, 'UF')].filter(Boolean).join(' - ') + (val(address, 'fone') ? ' · Fone: ' + phone(val(address, 'fone')) : '')]
        .forEach((content) => { text(content, LEFT + 2, y, { size: 7.5, width: 76, align: 'center' }); y += 3.5; });

      box(85, top, 34, 36);
      text('DANFE', 85, top + 5, { size: 12, font: bold, width: 34, align: 'center' });
      ['Documento Auxiliar da', 'Nota Fiscal Eletrônica'].forEach((content, i) => text(content, 85, top + 8.5 + i * 3, { size: 7, width: 34, align: 'center' }));
      text('0 - ENTRADA', 88, top + 17, { size: 7 });
      text('1 - SAÍDA', 88, top + 20.5, { size: 7 });
      box(109, top + 14.5, 6, 6.5);
      text(val(ide, 'tpNF'), 109, top + 19, { size: 10, font: bold, width: 6, align: 'center' });
      text('Nº ' + invoice, 85, top + 26, { size: 9, font: bold, width: 34, align: 'center' });
      text('SÉRIE ' + val(ide, 'serie'), 85, top + 30, { size: 9, font: bold, width: 34, align: 'center' });
      text('FOLHA ' + number + '/' + pages.length, 85, top + 34, { size: 8, width: 34, align: 'center' });

      box(119, top, 86, 16);
      const widths = code128(key);
      const modules = [...widths].reduce((sum, width) => sum + +width, 0);
      const unit = 80 / modules;
      let x = 122;
      [...widths].forEach((width, index) => {
        if (index % 2 === 0) page.drawRectangle({ x: x * MM, y: (297 - top - 14) * MM, width: width * unit * MM, height: 12 * MM, color: black });
        x += width * unit;
      });
      box(119, top + 16, 86, 9);
      text('CHAVE DE ACESSO', 120, top + 18.5, { size: 5 });
      text(key.replace(/(.{4})(?=.)/g, '$1 '), 119.5, top + 23, { size: 8.5, font: bold, width: 85, align: 'center' });
      box(119, top + 25, 86, 11);
      text('Consulta de autenticidade no portal nacional da NF-e', 119, top + 29.5, { size: 7.5, width: 86, align: 'center' });
      text('www.nfe.fazenda.gov.br/portal ou no site da Sefaz autorizadora', 119, top + 33, { size: 7.5, width: 86, align: 'center' });

      const authorization = protocol ? val(protocol, 'nProt') + '  ' + brDate(val(protocol, 'dhRecbto')) + ' ' + time(val(protocol, 'dhRecbto')) : 'XML SEM PROTOCOLO DE AUTORIZAÇÃO';
      y = fields(top + 36, [['NATUREZA DA OPERAÇÃO', val(ide, 'natOp'), 114], ['PROTOCOLO DE AUTORIZAÇÃO DE USO', authorization, 86]]);
      return fields(y, [['INSCRIÇÃO ESTADUAL', val(emit, 'IE'), 66], ['INSCRIÇÃO ESTADUAL DO SUBST. TRIBUT.', val(emit, 'IEST'), 67], ['CNPJ / CPF', taxId(emit), 67]]);
    };

    const table = (top, list) => {
      let y = title('DADOS DOS PRODUTOS / SERVIÇOS', top);
      const start = y;
      let x = LEFT;
      columns.forEach(([label, width]) => { text(label, x + 0.4, y + 3.4, { size: 5, min: 3.2, width: width - 0.8, align: 'center' }); x += width; });
      y += 5;
      line(LEFT, y, LEFT + WIDTH, y);
      list.forEach((item, index) => {
        let columnX = LEFT;
        item.lines.forEach((content, column) => {
          content.forEach((value, i) => text(value, columnX + 0.8, y + 2.3 + i * ROW_LINE, { size: 6 }));
          columnX += columns[column][1];
        });
        item.values.forEach((value, i) => {
          const width = columns[i + 2][1];
          text(value, columnX + 0.5, y + 2.3, { size: 6, min: 4, width: width - 1, align: i < 4 ? 'center' : 'right' });
          columnX += width;
        });
        y += item.height;
        if (index < list.length - 1) line(LEFT, y, LEFT + WIDTH, y, [1, 1.5]);
      });
      return { start, end: y };
    };
    const closeTable = (start, end) => {
      box(LEFT, start, WIDTH, end - start);
      let x = LEFT;
      columns.slice(0, -1).forEach(([, width]) => { x += width; line(x, start, x, end); });
    };

    pages.forEach((content, index) => {
      page = target.addPage([210 * MM, 297 * MM]);
      if (test || !protocol) {
        const stamp = test ? 'SEM VALOR FISCAL' : 'SEM PROTOCOLO';
        page.drawText(stamp, { x: 95, y: 250, size: 54, font: bold, color: rgb(0.91, 0.91, 0.91), rotate: PDFLib.degrees(45) });
      }
      if (index) {
        let y = header(LEFT, index + 1);
        if (content.items.length) {
          const { start, end } = table(y, content.items);
          closeTable(start, end);
          y = end;
        }
        if (content.info.length) {
          y = title('CONTINUAÇÃO DAS INFORMAÇÕES COMPLEMENTARES', y + 1);
          box(LEFT, y, WIDTH, content.info.length * INFO_LINE + 2);
          content.info.forEach((value, i) => text(value, LEFT + 1, y + 2.8 + i * INFO_LINE, { size: 6.5 }));
        }
        return;
      }

      /* Canhoto */
      box(LEFT, LEFT, 160, 8);
      text('RECEBEMOS DE ' + val(emit, 'xNome') + ' OS PRODUTOS E/OU SERVIÇOS DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO.', LEFT + 1, LEFT + 3.2, { size: 6, width: 158 });
      text('EMISSÃO: ' + brDate(issue) + '  DESTINATÁRIO: ' + val(dest, 'xNome') + '  VALOR TOTAL: R$ ' + fixed(val(totals, 'vNF')), LEFT + 1, LEFT + 6.4, { size: 6, width: 158 });
      field('DATA DE RECEBIMENTO', '', LEFT, LEFT + 8, 40, 9);
      field('IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', '', LEFT + 40, LEFT + 8, 120, 9);
      box(LEFT + 160, LEFT, 40, 17);
      text('NF-e', 165, LEFT + 5, { size: 11, font: bold, width: 40, align: 'center' });
      text('Nº ' + invoice, 165, LEFT + 10, { size: 9, font: bold, width: 40, align: 'center' });
      text('SÉRIE ' + val(ide, 'serie'), 165, LEFT + 14, { size: 9, font: bold, width: 40, align: 'center' });
      line(LEFT, LEFT + 19, LEFT + WIDTH, LEFT + 19, [3, 2]);

      let y = header(LEFT + 21, 1);

      const address = at(dest, 'enderDest');
      y = title('DESTINATÁRIO / REMETENTE', y);
      y = fields(y, [['NOME / RAZÃO SOCIAL', val(dest, 'xNome'), 120], ['CNPJ / CPF', taxId(dest), 48], ['DATA DA EMISSÃO', brDate(issue), 32]]);
      y = fields(y, [['ENDEREÇO', street(address), 92], ['BAIRRO / DISTRITO', val(address, 'xBairro'), 50], ['CEP', zipCode(val(address, 'CEP')), 26], ['DATA DA SAÍDA/ENTRADA', brDate(exit), 32]]);
      y = fields(y, [['MUNICÍPIO', val(address, 'xMun'), 78], ['UF', val(address, 'UF'), 10], ['FONE / FAX', phone(val(address, 'fone')), 38], ['INSCRIÇÃO ESTADUAL', val(dest, 'IE'), 42], ['HORA DA SAÍDA/ENTRADA', time(exit), 32]]);

      if (billHeight) {
        y = title('FATURA / DUPLICATAS', y);
        if (bill) {
          box(LEFT, y, WIDTH, 5);
          text(['Fatura ' + val(bill, 'nFat'), 'Valor original R$ ' + fixed(val(bill, 'vOrig')), 'Desconto R$ ' + fixed(val(bill, 'vDesc') || '0'), 'Valor líquido R$ ' + fixed(val(bill, 'vLiq'))].join('   '), LEFT + 1, y + 3.4, { size: 7, width: 198 });
          y += 5;
        }
        bills.forEach((item, i) => {
          const x = LEFT + (i % 6) * (WIDTH / 6);
          const rowY = y + Math.floor(i / 6) * 8;
          field('Nº ' + val(item, 'nDup') + '  VENC. ' + brDate(val(item, 'dVenc')), 'R$ ' + fixed(val(item, 'vDup')), x, rowY, WIDTH / 6, 8, { size: 8 });
        });
        y += billRows * 8;
      }

      const total = (name) => fixed(val(totals, name) || '0');
      y = title('CÁLCULO DO IMPOSTO', y);
      y = fields(y, [['BASE DE CÁLC. DO ICMS', total('vBC'), 40, right], ['VALOR DO ICMS', total('vICMS'), 40, right], ['BASE DE CÁLC. ICMS S.T.', total('vBCST'), 40, right], ['VALOR DO ICMS SUBST.', total('vST'), 40, right], ['VALOR TOTAL DOS PRODUTOS', total('vProd'), 40, right]]);
      y = fields(y, [['VALOR DO FRETE', total('vFrete'), 32, right], ['VALOR DO SEGURO', total('vSeg'), 32, right], ['DESCONTO', total('vDesc'), 32, right], ['OUTRAS DESPESAS', total('vOutro'), 32, right], ['VALOR DO IPI', total('vIPI'), 32, right], ['VALOR TOTAL DA NOTA', total('vNF'), 40, { ...right, font: bold }]]);

      const carrier = at(inf, 'transp/transporta');
      const vehicle = at(inf, 'transp/veicTransp');
      const volumes = all(at(inf, 'transp'), 'vol');
      const sum = (name) => (volumes.some((item) => val(item, name)) ? String(volumes.reduce((acc, item) => acc + Number(val(item, name) || 0), 0)) : '');
      const join = (name) => [...new Set(volumes.map((item) => val(item, name)).filter(Boolean))].join(', ');
      y = title('TRANSPORTADOR / VOLUMES TRANSPORTADOS', y);
      y = fields(y, [['NOME / RAZÃO SOCIAL', val(carrier, 'xNome'), 66], ['FRETE POR CONTA', FREIGHT[val(inf, 'transp/modFrete')] || '', 36, { size: 7 }], ['CÓDIGO ANTT', val(vehicle, 'RNTC'), 22], ['PLACA', val(vehicle, 'placa'), 22], ['UF', val(vehicle, 'UF'), 10], ['CNPJ / CPF', taxId(carrier), 44]]);
      y = fields(y, [['ENDEREÇO', val(carrier, 'xEnder'), 92], ['MUNICÍPIO', val(carrier, 'xMun'), 54], ['UF', val(carrier, 'UF'), 10], ['INSCRIÇÃO ESTADUAL', val(carrier, 'IE'), 44]]);
      y = fields(y, [['QUANTIDADE', flexible(sum('qVol'), 0, 0), 24], ['ESPÉCIE', join('esp'), 36], ['MARCA', join('marca'), 36], ['NUMERAÇÃO', join('nVol'), 32], ['PESO BRUTO', fixed(sum('pesoB'), 3), 36, right], ['PESO LÍQUIDO', fixed(sum('pesoL'), 3), 36, right]]);

      const { start } = table(y, content.items);
      const tableEnd = BOTTOM - FOOTER;
      closeTable(start, tableEnd);

      let footer = tableEnd;
      if (service) {
        footer = title('CÁLCULO DO ISSQN', footer);
        footer = fields(footer, [['INSCRIÇÃO MUNICIPAL', val(emit, 'IM'), 50], ['VALOR TOTAL DOS SERVIÇOS', fixed(val(service, 'vServ') || '0'), 50, right], ['BASE DE CÁLCULO DO ISSQN', fixed(val(service, 'vBC') || '0'), 50, right], ['VALOR DO ISSQN', fixed(val(service, 'vISS') || '0'), 50, right]]);
      }
      footer = title('DADOS ADICIONAIS', footer);
      box(LEFT, footer, INFO_WIDTH, BOTTOM - footer);
      box(LEFT + INFO_WIDTH, footer, WIDTH - INFO_WIDTH, BOTTOM - footer);
      text('INFORMAÇÕES COMPLEMENTARES' + (restInfo.length ? ' (continua na última folha)' : ''), LEFT + 1, footer + 2.4, { size: 5 });
      text('RESERVADO AO FISCO', LEFT + INFO_WIDTH + 1, footer + 2.4, { size: 5 });
      firstInfo.forEach((value, i) => text(value, LEFT + 1, footer + 5.2 + i * INFO_LINE * 0.93, { size: 6.5 }));
    });
    return pages.length;
  }

  jobs['gerar-danfe'] = async () => {
    const files = filesFrom('files', 'um ou mais XMLs');
    const { notes, errors } = await readBatch(files, ['55']);
    await loadPdf();
    const { PDFDocument, StandardFonts } = PDFLib;
    const single = $('output').value === 'single' || notes.length === 1;
    const rows = [['Nota', 'Emitente', 'Destinatário', 'Folhas', 'Aviso']];
    const entries = [];
    const unique = uniqueNames();
    const create = async () => {
      const pdf = await PDFDocument.create();
      return { pdf, fonts: { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) } };
    };
    let current = single ? await create() : null;
    for (const [index, note] of notes.entries()) {
      setStatus('Gerando ' + (index + 1) + ' de ' + notes.length + '…');
      await breathe();
      if (!single) current = await create();
      const sheets = await render(current.pdf, current.fonts, note);
      const warning = val(note.inf, 'ide/tpAmb') === '2' ? 'Homologação, sem valor fiscal' : note.protocol ? '' : 'XML sem protocolo';
      rows.push([val(note.inf, 'ide/nNF'), val(note.inf, 'emit/xNome'), val(note.inf, 'dest/xNome'), sheets, warning]);
      if (!single) {
        current.pdf.setTitle('DANFE ' + val(note.inf, 'ide/nNF'));
        entries.push({ name: unique('danfe-' + (note.key || val(note.inf, 'ide/nNF'))) + '.pdf', bytes: await current.pdf.save() });
      }
    }
    let blob;
    let name;
    if (single) {
      current.pdf.setTitle(notes.length === 1 ? 'DANFE ' + val(notes[0].inf, 'ide/nNF') : 'DANFEs');
      blob = new Blob([await current.pdf.save()], { type: 'application/pdf' });
      name = notes.length === 1 ? 'danfe-' + (notes[0].key || 'nota') + '.pdf' : 'danfes.pdf';
    } else {
      blob = zip(entries);
      name = 'danfes.zip';
    }
    out.replaceChildren(paragraph(plural(notes.length, 'DANFE gerado', 'DANFEs gerados') + ' · ' + fileSize(blob.size), 'fs-tool-summary'), ...grid(rows), ...errorList(errors));
    save(blob, name);
  };
})();

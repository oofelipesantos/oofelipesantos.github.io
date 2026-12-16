/* FELIPE SANTOS — ferramentas gratuitas (tudo é processado no navegador) */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('utilityForm');
  if (!form) return;

  const out = $('utilityResult');
  const status = $('utilityStatus');
  const downloadButton = $('utilityDownload');
  const submitButton = form.querySelector('button[type=submit]');
  const kind = form.dataset.kind;
  let download = null;

  /* ── Utilidades gerais ── */

  const track = (event) => window.portfolioTrack?.(event, { tool: kind });

  function load(url, test) {
    if (test()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => (test() ? resolve() : reject(Error('Biblioteca indisponível.')));
      script.onerror = () => reject(Error('Falha ao carregar biblioteca. Verifique a conexão.'));
      document.head.append(script);
    });
  }

  const loadXlsx = () => load('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js', () => !!window.XLSX);
  const loadPdf = () => load('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', () => !!window.PDFLib);

  function fileFrom(id) {
    const file = $(id).files[0];
    if (!file) throw Error('Selecione o arquivo.');
    return file;
  }

  function filesFrom(id, label) {
    const files = [...$(id).files];
    if (!files.length) throw Error('Selecione ' + label + '.');
    return files;
  }

  function save(blob, name) {
    download = { blob, name };
    downloadButton.hidden = false;
  }

  function setStatus(text) {
    status.textContent = text;
  }

  /* Devolve o controle à tela para o texto de andamento aparecer. */
  const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

  function paragraph(text, className) {
    const p = document.createElement('p');
    p.textContent = text;
    if (className) p.className = className;
    return p;
  }

  function showText(text) {
    const pre = document.createElement('pre');
    pre.className = 'fs-tool-output';
    pre.textContent = text;
    return pre;
  }

  function grid(rows, limit = 200) {
    const wrapper = document.createElement('div');
    wrapper.className = 'fs-tool-table';
    wrapper.tabIndex = 0;
    const table = document.createElement('table');
    rows.slice(0, limit + 1).forEach((row, index) => {
      const tr = table.insertRow();
      row.forEach((value) => {
        const cell = document.createElement(index ? 'td' : 'th');
        cell.textContent = typeof value === 'number' ? decimal(value) : value ?? '';
        tr.append(cell);
      });
    });
    wrapper.append(table);
    const parts = [wrapper];
    if (rows.length > limit + 1) parts.push(paragraph('Prévia: ' + limit + ' linhas. Baixe o resultado completo.'));
    return parts;
  }

  const decimal = (number) => String(number).replace('.', ',');
  const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const pad = (number, size = 2) => String(number).padStart(size, '0');
  const plural = (count, one, many) => count + ' ' + (count === 1 ? one : many);
  const fileSize = (bytes) => (bytes >= 1e6 ? decimal((bytes / 1e6).toFixed(2)) + ' MB' : Math.max(1, Math.round(bytes / 1e3)) + ' KB');
  const baseName = (name) => name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} ._-]+/gu, '_') || 'arquivo';

  /* CSV para Excel em português: ponto e vírgula, decimal com vírgula e texto protegido contra fórmulas. */
  function csv(rows) {
    const cell = (value) => {
      let text = typeof value === 'number' ? decimal(value) : String(value ?? '');
      const isNumber = /^-?[\d.]+(,\d+)?$/.test(text);
      if (!isNumber && /^\s*[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    return new Blob(['﻿' + rows.map((row) => row.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }

  function xlsxBlob(rows, sheetName) {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = rows[0].map((_, column) => ({
      wch: Math.min(48, Math.max(...rows.slice(0, 200).map((row) => String(row[column] ?? '').length)) + 2)
    }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
    return new Blob([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  /* ZIP sem compressão: suficiente para reunir PDFs, que já são comprimidos. */
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zip(entries) {
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [];
    const directory = [];
    let offset = 0;
    for (const { name, bytes } of entries) {
      const encoded = new TextEncoder().encode(name);
      const common = new DataView(new ArrayBuffer(26));
      [[0, 20], [2, 0x0800], [4, 0], [6, time], [8, date], [22, encoded.length], [24, 0]].forEach(([at, v]) => common.setUint16(at, v, true));
      [[10, crc32(bytes)], [14, bytes.length], [18, bytes.length]].forEach(([at, v]) => common.setUint32(at, v, true));
      const shared = new Uint8Array(common.buffer);
      chunks.push(new Uint8Array([0x50, 0x4b, 3, 4]), shared, encoded, bytes);
      const tail = new DataView(new ArrayBuffer(14));
      tail.setUint32(10, offset, true);
      directory.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), shared, new Uint8Array(tail.buffer), encoded);
      offset += 30 + encoded.length + bytes.length;
    }
    const directorySize = directory.reduce((total, part) => total + part.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...directory, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  function uniqueNames() {
    const used = new Map();
    return (name) => {
      const count = used.get(name) || 0;
      used.set(name, count + 1);
      return count ? name + ' (' + (count + 1) + ')' : name;
    };
  }

  /* ── Leitura de planilhas ──
     Cada célula vira { t, v }: n número, d data, b lógico, s texto; célula vazia vira null. */

  async function readText(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }

  function parseCsv(text) {
    const source = text.replace(/^﻿/, '').replace(/^sep=.\r?\n/i, '');
    const firstLine = source.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
    const separator = [';', '\t', ','].reduce((best, candidate) =>
      firstLine.split(candidate).length > firstLine.split(best).length ? candidate : best);
    const rows = [];
    let row = [];
    let value = '';
    let quoted = false;
    for (let i = 0; i < source.length; i++) {
      const char = source[i];
      if (quoted) {
        if (char === '"' && source[i + 1] === '"') { value += '"'; i++; }
        else if (char === '"') quoted = false;
        else value += char;
      } else if (char === '"' && value === '') quoted = true;
      else if (char === separator) { row.push(value); value = ''; }
      else if (char === '\n' || char === '\r') {
        if (char === '\r' && source[i + 1] === '\n') i++;
        row.push(value); rows.push(row); row = []; value = '';
      } else value += char;
    }
    if (value !== '' || row.length) { row.push(value); rows.push(row); }
    return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
  }

  function parseDate(text) {
    const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
      || text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!match) return null;
    const iso = match[1].length === 4;
    const [y, m, d] = iso ? [match[1], match[2], match[3]] : [match[3], match[2], match[1]];
    const date = { y: +y, m: +m, d: +d, H: +(match[4] || 0), M: +(match[5] || 0), S: +(match[6] || 0) };
    const check = new Date(Date.UTC(date.y, date.m - 1, date.d));
    const valid = check.getUTCMonth() === date.m - 1 && check.getUTCDate() === date.d && date.H < 24 && date.M < 60 && date.S < 60;
    return valid ? date : null;
  }

  /* Decide o tipo pela coluna inteira. Na dúvida, mantém texto: é melhor do que alterar o valor. */
  function columnParser(values) {
    const filled = values.map((value) => value.trim()).filter(Boolean);
    const asText = (value) => ({ t: 's', v: value });
    if (!filled.length) return asText;
    if (filled.every((value) => parseDate(value))) return (value) => ({ t: 'd', v: parseDate(value.trim()) });

    const clean = (value) => value.trim().replace(/^(-?)\s*R\$\s*/, '$1');
    const list = filled.map(clean);
    const integer = /^-?(0|[1-9]\d{0,14})$/;
    const brazilian = /^-?(0|[1-9]\d{0,2}(\.\d{3})+|[1-9]\d*),\d+$/;
    const thousands = /^-?[1-9]\d{0,2}(\.\d{3})+$/;
    const point = /^-?(0|[1-9]\d*)\.\d+$/;
    const asNumber = (convert) => (value) => {
      const raw = convert(clean(value));
      return { t: 'n', v: Number(raw), raw };
    };
    if (list.every((value) => integer.test(value) || brazilian.test(value) || thousands.test(value))
      && list.some((value) => integer.test(value) || brazilian.test(value))
      && (list.every((value) => !thousands.test(value)) || list.some((value) => brazilian.test(value)))) {
      return asNumber((value) => value.replace(/\./g, '').replace(',', '.'));
    }
    if (list.every((value) => integer.test(value) || point.test(value)) && !list.some((value) => thousands.test(value))) {
      return asNumber((value) => value);
    }
    return asText;
  }

  async function readWorkbook(file) {
    await loadXlsx();
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellNF: true });
    const name = book.SheetNames[0];
    const sheet = book.Sheets[name];
    if (!sheet || !sheet['!ref']) throw Error('A primeira aba está vazia.');
    const date1904 = !!book.Workbook?.WBProps?.date1904;
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const rows = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        if (!cell || cell.v == null || cell.v === '' || cell.t === 'e' || cell.t === 'z') row.push(null);
        else if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
          const d = XLSX.SSF.parse_date_code(cell.v, { date1904 });
          if (cell.v >= 0 && cell.v < 1) row.push({ t: 's', v: pad(d.H) + ':' + pad(d.M) + ':' + pad(Math.floor(d.S)) });
          else row.push({ t: 'd', v: { y: d.y, m: d.m, d: d.d, H: d.H, M: d.M, S: Math.floor(d.S) } });
        } else if (cell.t === 'n') row.push({ t: 'n', v: cell.v });
        else if (cell.t === 'b') row.push({ t: 'b', v: cell.v });
        else row.push({ t: 's', v: String(cell.v) });
      }
      if (row.some(Boolean)) rows.push(row);
    }
    return { rows, sheetName: name, sheetCount: book.SheetNames.length };
  }

  async function readSheet(file, textOnly = false) {
    let rows;
    let note = '';
    if (/\.(csv|txt|tsv)$/i.test(file.name)) {
      const raw = parseCsv(await readText(file));
      const width = raw[0]?.length || 0;
      const extra = raw.findIndex((row) => row.slice(width).some((value) => value.trim()));
      if (extra > 0) throw Error('A linha ' + (extra + 1) + ' tem mais colunas que o cabeçalho. Confira o separador do CSV.');
      const parsers = Array.from({ length: width }, (_, c) => {
        const column = raw.slice(1).map((row) => row[c] ?? '');
        return textOnly ? (value) => ({ t: 's', v: value }) : columnParser(column);
      });
      rows = raw.map((row, index) => Array.from({ length: width }, (_, c) => {
        const value = row[c] ?? '';
        if (value.trim() === '') return null;
        return index ? parsers[c](value) : { t: 's', v: value };
      }));
    } else {
      const book = await readWorkbook(file);
      rows = book.rows;
      if (book.sheetCount > 1) note = 'Foi lida a primeira aba: ' + book.sheetName + '.';
      if (textOnly) rows = rows.map((row) => row.map((cell) => cell && { t: 's', v: display(cell) }));
    }
    if (rows.length < 2) throw Error('A planilha precisa de cabeçalho e dados.');
    const last = rows[0].reduce((position, cell, index) => (cell ? index : position), -1);
    const headers = rows[0].slice(0, last + 1).map((cell) => (cell ? display(cell).trim() : ''));
    if (headers.some((header) => !header)) throw Error('Há coluna sem cabeçalho na primeira linha.');
    const repeated = headers.find((header, index) => headers.indexOf(header) !== index);
    if (repeated) throw Error('Cabeçalho repetido: ' + repeated + '.');
    return { headers, rows: rows.slice(1).map((row) => row.slice(0, headers.length)), note };
  }

  function display(cell) {
    if (!cell) return '';
    if (cell.t === 'n') return decimal(cell.v);
    if (cell.t === 'b') return cell.v ? 'Verdadeiro' : 'Falso';
    if (cell.t === 'd') {
      const { y, m, d, H, M, S } = cell.v;
      return pad(d) + '/' + pad(m) + '/' + y + (H || M || S ? ' ' + pad(H) + ':' + pad(M) + (S ? ':' + pad(S) : '') : '');
    }
    return cell.v;
  }

  /* ── Comparar planilhas ── */

  async function compareSheets() {
    const before = await readSheet(fileFrom('fileA'));
    const after = await readSheet(fileFrom('fileB'));
    const wanted = $('key').value.trim().toLowerCase() || before.headers[0].toLowerCase();
    const keyA = before.headers.find((header) => header.toLowerCase() === wanted);
    const keyB = after.headers.find((header) => header.toLowerCase() === wanted);
    if (!keyA || !keyB) {
      throw Error('A coluna-chave não existe nas duas planilhas. Colunas da original: ' + before.headers.join(', ') + '.');
    }

    function index(sheet, key) {
      const position = sheet.headers.indexOf(key);
      const map = new Map();
      let empty = 0;
      for (const row of sheet.rows) {
        const id = display(row[position]).trim();
        if (!id) { empty++; continue; }
        const values = new Map(sheet.headers.map((header, i) => [header, display(row[i])]));
        map.set(id, [...(map.get(id) || []), values]);
      }
      return { map, empty };
    }

    const a = index(before, keyA);
    const b = index(after, keyB);
    const rows = [['Chave', 'Situação', 'Coluna', 'Antes', 'Depois']];
    const total = { incluidas: 0, removidas: 0, alteradas: 0, repetidas: 0 };
    const columns = new Set([...before.headers, ...after.headers].filter((header) => header !== keyA && header !== keyB));

    for (const id of new Set([...a.map.keys(), ...b.map.keys()])) {
      const left = a.map.get(id);
      const right = b.map.get(id);
      if (!left) { rows.push([id, 'Incluída', '', '', '']); total.incluidas++; continue; }
      if (!right) { rows.push([id, 'Removida', '', '', '']); total.removidas++; continue; }
      if (left.length > 1 || right.length > 1) {
        rows.push([id, 'Chave repetida, confira', '', plural(left.length, 'linha', 'linhas'), plural(right.length, 'linha', 'linhas')]);
        total.repetidas++;
        continue;
      }
      let changed = false;
      for (const header of columns) {
        const old = left[0].has(header) ? left[0].get(header) : '(coluna ausente)';
        const current = right[0].has(header) ? right[0].get(header) : '(coluna ausente)';
        if (old !== current) { rows.push([id, 'Alterada', header, old, current]); changed = true; }
      }
      if (changed) total.alteradas++;
    }

    const summary = paragraph(
      rows.length === 1
        ? 'Nenhuma diferença encontrada.'
        : [plural(total.incluidas, 'incluída', 'incluídas'), plural(total.removidas, 'removida', 'removidas'),
          plural(total.alteradas, 'alterada', 'alteradas'), plural(total.repetidas, 'chave repetida', 'chaves repetidas')].join(' · '),
      'fs-tool-summary');
    out.replaceChildren(summary, ...(rows.length > 1 ? grid(rows) : []));
    if (a.empty || b.empty) out.append(paragraph('Linhas sem chave, não comparadas: ' + a.empty + ' na original e ' + b.empty + ' na nova.'));
    [before.note && 'Original: ' + before.note, after.note && 'Nova: ' + after.note].filter(Boolean).forEach((note) => out.append(paragraph(note)));
    if (rows.length > 1) save(csv(rows), 'diferencas.csv');
  }

  /* ── Excel para SQL ── */

  const dialects = {
    sqlserver: {
      id: (name) => '[' + name.replace(/]/g, ']]') + ']',
      text: (value) => "N'" + value.replace(/'/g, "''") + "'",
      bool: (value) => (value ? '1' : '0'),
      /* Formatos que o SQL Server lê igual em qualquer idioma de sessão. */
      date: (d) => (d.H || d.M || d.S
        ? "'" + d.y + '-' + pad(d.m) + '-' + pad(d.d) + 'T' + pad(d.H) + ':' + pad(d.M) + ':' + pad(d.S) + "'"
        : "'" + d.y + pad(d.m) + pad(d.d) + "'")
    },
    mysql: {
      id: (name) => '`' + name.replace(/`/g, '``') + '`',
      text: (value) => "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'",
      bool: (value) => (value ? '1' : '0')
    },
    postgresql: {
      id: (name) => '"' + name.replace(/"/g, '""') + '"',
      text: (value) => "'" + value.replace(/'/g, "''") + "'",
      bool: (value) => (value ? 'TRUE' : 'FALSE')
    }
  };
  const isoDate = (d) => "'" + d.y + '-' + pad(d.m) + '-' + pad(d.d)
    + (d.H || d.M || d.S ? ' ' + pad(d.H) + ':' + pad(d.M) + ':' + pad(d.S) : '') + "'";

  async function excelToSql() {
    const table = $('table').value.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?$/.test(table)) throw Error('Informe o nome da tabela, como ESTOQUE ou dbo.ESTOQUE.');
    const sheet = await readSheet(fileFrom('files'), $('textOnly').checked);
    const dialect = dialects[$('dialect').value];
    const literal = (cell) => {
      if (!cell) return 'NULL';
      if (cell.t === 'n') return cell.raw ?? String(cell.v);
      if (cell.t === 'b') return dialect.bool(cell.v);
      if (cell.t === 'd') return (dialect.date || isoDate)(cell.v);
      return dialect.text(cell.v);
    };
    const head = 'INSERT INTO ' + table.split('.').map(dialect.id).join('.') + ' (' + sheet.headers.map(dialect.id).join(', ') + ') VALUES ';
    const lines = sheet.rows.map((row) => head + '(' + sheet.headers.map((_, i) => literal(row[i])).join(', ') + ');');

    const names = { n: 'Número', d: 'Data', b: 'Lógico', s: 'Texto' };
    const types = [['Coluna', 'Gravada como', 'Exemplo no SQL']];
    sheet.headers.forEach((header, i) => {
      const cells = sheet.rows.map((row) => row[i]).filter(Boolean);
      const kinds = [...new Set(cells.map((cell) => names[cell.t]))];
      types.push([header, kinds.join(' e ') || 'Vazia', cells.length ? literal(cells[0]) : 'NULL']);
    });

    const preview = lines.slice(0, 50).join('\n') + (lines.length > 50 ? '\n-- mais ' + (lines.length - 50) + ' linhas no arquivo' : '');
    out.replaceChildren(
      paragraph(plural(lines.length, 'INSERT gerado.', 'INSERTs gerados.') + ' Confira como cada coluna foi entendida:', 'fs-tool-summary'),
      ...grid(types), showText(preview));
    if (sheet.note) out.append(paragraph(sheet.note));
    save(new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }), table.replace('.', '_') + '.sql');
  }

  /* ── PDF ── */

  async function openPdf(file) {
    try {
      return await PDFLib.PDFDocument.load(await file.arrayBuffer());
    } catch (error) {
      if (/encrypt/i.test(error.message)) throw Error(file.name + ' está protegido por senha. Remova a proteção antes de usar.');
      throw Error(file.name + ' não é um PDF válido ou está danificado.');
    }
  }

  function pageRange(text, count) {
    if (!text.trim()) return Array.from({ length: count }, (_, i) => i);
    const pages = [];
    for (const part of text.split(',')) {
      const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!match) throw Error('Escreva as páginas assim: 1-3,5.');
      const first = +match[1];
      const last = match[2] ? +match[2] : first;
      if (first < 1 || last < first || last > count) throw Error('O PDF tem ' + plural(count, 'página', 'páginas') + '. Confira o intervalo.');
      for (let i = first; i <= last; i++) pages.push(i - 1);
    }
    return pages;
  }

  /* Lista reordenável dos PDFs escolhidos. */
  let pdfQueue = [];
  function renderQueue() {
    const list = $('fileOrder');
    list.hidden = pdfQueue.length < 2;
    list.replaceChildren(...pdfQueue.map((file, index) => {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = file.name;
      item.append(name);
      [[-1, '↑', 'Subir'], [1, '↓', 'Descer']].forEach(([step, symbol, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = symbol;
        button.setAttribute('aria-label', label + ' ' + file.name);
        button.disabled = index + step < 0 || index + step >= pdfQueue.length;
        button.onclick = () => {
          pdfQueue.splice(index + step, 0, pdfQueue.splice(index, 1)[0]);
          renderQueue();
        };
        item.append(button);
      });
      return item;
    }));
  }
  if (kind === 'juntar-pdf') {
    const sync = () => { pdfQueue = [...$('files').files]; renderQueue(); };
    $('files').addEventListener('change', sync);
    sync();
  }

  async function mergePdf() {
    if (!pdfQueue.length) throw Error('Selecione os PDFs.');
    const range = $('pages').value;
    if (range.trim() && pdfQueue.length !== 1) throw Error('Para escolher páginas, selecione um único PDF.');
    await loadPdf();
    const result = await PDFLib.PDFDocument.create();
    for (const file of pdfQueue) {
      setStatus('Lendo ' + file.name + '…');
      await breathe();
      const source = await openPdf(file);
      const pages = await result.copyPages(source, pageRange(range, source.getPageCount()));
      pages.forEach((page) => result.addPage(page));
    }
    const bytes = await result.save();
    out.replaceChildren(paragraph('Novo PDF com ' + plural(result.getPageCount(), 'página', 'páginas') + ' · ' + fileSize(bytes.length), 'fs-tool-summary'));
    save(new Blob([bytes], { type: 'application/pdf' }), pdfQueue.length > 1 ? 'documento-unido.pdf' : baseName(pdfQueue[0].name) + '-paginas.pdf');
  }

  async function splitPdf() {
    const file = fileFrom('files');
    const bySize = $('splitMode').value === 'size';
    const limit = Number($('limit').value.replace(',', '.'));
    if (!(limit > 0)) throw Error(bySize ? 'Informe o tamanho máximo em MB.' : 'Informe quantas páginas por parte.');
    if (!bySize && !Number.isInteger(limit)) throw Error('A quantidade de páginas deve ser um número inteiro.');
    await loadPdf();
    const source = await openPdf(file);
    const count = source.getPageCount();
    const maxBytes = limit * 1e6;

    const build = async (start, size) => {
      const part = await PDFLib.PDFDocument.create();
      const pages = await part.copyPages(source, Array.from({ length: size }, (_, i) => start + i));
      pages.forEach((page) => part.addPage(page));
      return part.save();
    };

    const parts = [];
    let start = 0;
    let guess = bySize ? Math.max(1, Math.floor(count * maxBytes / file.size)) : limit;
    while (start < count) {
      setStatus('Separando a partir da página ' + (start + 1) + ' de ' + count + '…');
      await breathe();
      const remaining = count - start;
      let best = null;
      if (!bySize) best = { size: Math.min(limit, remaining), bytes: await build(start, Math.min(limit, remaining)) };
      else {
        /* Busca a maior quantidade de páginas que cabe no limite. */
        let low = 1;
        let high = remaining;
        let next = Math.min(guess, remaining);
        while (low <= high) {
          const bytes = await build(start, next);
          if (bytes.length <= maxBytes) { best = { size: next, bytes }; low = next + 1; }
          else high = next - 1;
          const estimate = Math.floor(next * maxBytes / bytes.length);
          next = Math.min(high, Math.max(low, estimate > next ? estimate : Math.floor((low + high) / 2)));
        }
        best ||= { size: 1, bytes: await build(start, 1), over: true };
      }
      parts.push({ first: start + 1, last: start + best.size, bytes: best.bytes, over: best.over });
      start += best.size;
      guess = best.size;
    }

    const name = baseName(file.name);
    const digits = String(parts.length).length;
    parts.forEach((part, index) => { part.name = name + '-parte-' + pad(index + 1, digits) + '.pdf'; });
    const over = parts.filter((part) => part.over);
    out.replaceChildren(
      paragraph(plural(parts.length, 'parte', 'partes') + ' · ' + plural(count, 'página', 'páginas') + ' no total', 'fs-tool-summary'),
      ...grid([['Arquivo', 'Páginas', 'Tamanho'], ...parts.map((part) => [
        part.name,
        part.first === part.last ? String(part.first) : part.first + ' a ' + part.last,
        fileSize(part.bytes.length) + (part.over ? ' (acima do limite)' : '')
      ])]));
    if (over.length) {
      out.append(paragraph(plural(over.length, 'página sozinha já passa', 'páginas sozinhas já passam') + ' do limite. Para caber, é preciso reduzir a qualidade das imagens em um compressor de PDF.', 'fs-tool-warning'));
    }
    if (parts.length === 1) save(new Blob([parts[0].bytes], { type: 'application/pdf' }), parts[0].name);
    else save(zip(parts), name + '-partes.zip');
  }

  if (kind === 'dividir-pdf') {
    $('splitMode').addEventListener('change', () => {
      const bySize = $('splitMode').value === 'size';
      $('limitLabel').textContent = bySize ? 'Tamanho máximo de cada parte (MB)' : 'Páginas em cada parte';
      $('limit').value = bySize ? '5' : '10';
    });
  }

  /* ── NF-e ── */

  const child = (node, name) => (node ? [...node.children].find((item) => item.localName === name) : undefined);
  const at = (node, path) => path.split('/').reduce(child, node);
  const val = (node, path) => at(node, path)?.textContent.trim() || '';
  const all = (node, name) => (node ? [...node.children].filter((item) => item.localName === name) : []);

  async function readNfe(file, models) {
    const text = await readText(file);
    if (/<!DOCTYPE/i.test(text)) throw Error(file.name + ': formato não aceito.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw Error(file.name + ' não é um XML válido.');
    const inf = doc.getElementsByTagNameNS('*', 'infNFe')[0];
    if (!inf) throw Error(file.name + ' não é XML de NF-e.');
    const model = val(inf, 'ide/mod');
    if (!models.includes(model)) throw Error(file.name + ' é do modelo ' + model + ', que esta ferramenta não lê.');
    return {
      file: file.name,
      inf,
      model,
      key: (inf.getAttribute('Id') || '').replace(/^NFe/, ''),
      protocol: doc.getElementsByTagNameNS('*', 'infProt')[0]
    };
  }

  /* Lê todos os arquivos e separa os que falharam, sem interromper o lote. */
  async function readBatch(files, models) {
    const notes = [];
    const errors = [];
    const keys = new Set();
    for (const [index, file] of files.entries()) {
      if (index % 25 === 0) { setStatus('Lendo ' + (index + 1) + ' de ' + files.length + '…'); await breathe(); }
      try {
        const note = await readNfe(file, models);
        if (note.key && keys.has(note.key)) errors.push(file.name + ': nota repetida, ignorada.');
        else { keys.add(note.key); notes.push(note); }
      } catch (error) { errors.push(error.message); }
    }
    if (!notes.length) throw Error(errors[0] || 'Nenhuma nota encontrada.');
    return { notes, errors };
  }

  function errorList(errors) {
    if (!errors.length) return [];
    const title = paragraph(plural(errors.length, 'arquivo não foi usado:', 'arquivos não foram usados:'), 'fs-tool-warning');
    const list = document.createElement('ul');
    list.className = 'fs-tool-list';
    errors.slice(0, 20).forEach((error) => { const li = document.createElement('li'); li.textContent = error; list.append(li); });
    if (errors.length > 20) list.append(paragraph('e mais ' + (errors.length - 20) + '.'));
    return [title, list];
  }

  const number = (text) => (text === '' ? '' : Number(text));
  const brDate = (text) => { const m = text.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : text; };

  async function readInvoices() {
    const files = filesFrom('files', 'um ou mais XMLs');
    const { notes, errors } = await readBatch(files, ['55', '65']);
    const rows = [['Nota', 'Série', 'Emissão', 'Emitente', 'CNPJ/CPF emitente', 'Destinatário', 'CNPJ/CPF destinatário', 'Item', 'Código', 'Produto',
      'NCM', 'CFOP', 'UN', 'Quantidade', 'Valor unitário', 'Valor total', 'Desconto', 'CST/CSOSN', 'Base ICMS', '% ICMS', 'Valor ICMS', 'Valor IPI',
      'Valor PIS', 'Valor COFINS', 'Total da nota', 'Chave de acesso']];
    let total = 0;
    for (const { inf, key } of notes) {
      const totalNote = number(val(inf, 'total/ICMSTot/vNF'));
      total += totalNote || 0;
      const emit = at(inf, 'emit');
      const dest = at(inf, 'dest');
      const head = [val(inf, 'ide/nNF'), val(inf, 'ide/serie'), brDate(val(inf, 'ide/dhEmi') || val(inf, 'ide/dEmi')),
        val(emit, 'xNome'), val(emit, 'CNPJ') || val(emit, 'CPF'), val(dest, 'xNome'), val(dest, 'CNPJ') || val(dest, 'CPF') || val(dest, 'idEstrangeiro')];
      for (const det of all(inf, 'det')) {
        const prod = at(det, 'prod');
        const tax = at(det, 'imposto');
        const icms = at(tax, 'ICMS')?.firstElementChild;
        rows.push([...head, number(det.getAttribute('nItem') || ''), val(prod, 'cProd'), val(prod, 'xProd'), val(prod, 'NCM'), val(prod, 'CFOP'), val(prod, 'uCom'),
          number(val(prod, 'qCom')), number(val(prod, 'vUnCom')), number(val(prod, 'vProd')), number(val(prod, 'vDesc')),
          val(icms, 'orig') + (val(icms, 'CST') || val(icms, 'CSOSN')), number(val(icms, 'vBC')), number(val(icms, 'pICMS')), number(val(icms, 'vICMS')),
          number(val(tax, 'IPI/IPITrib/vIPI')), number(at(tax, 'PIS')?.firstElementChild ? val(at(tax, 'PIS').firstElementChild, 'vPIS') : ''),
          number(at(tax, 'COFINS')?.firstElementChild ? val(at(tax, 'COFINS').firstElementChild, 'vCOFINS') : ''), totalNote, key]);
      }
    }
    const summary = notes.length === 1
      ? 'Nota ' + val(notes[0].inf, 'ide/nNF') + ' · ' + val(notes[0].inf, 'emit/xNome') + ' · ' + money(total)
      : notes.length + ' notas · soma de ' + money(total);
    out.replaceChildren(paragraph(summary + ' · ' + plural(rows.length - 1, 'item', 'itens'), 'fs-tool-summary'), ...grid(rows, 100), ...errorList(errors));
    if ($('output').value === 'xlsx') {
      await loadXlsx();
      save(xlsxBlob(rows, 'Itens'), 'itens-nfe.xlsx');
    } else save(csv(rows), 'itens-nfe.csv');
  }

  /* ── CNPJ numérico e alfanumérico ──
     Valor de cada caractere = código ASCII − 48; módulo 11 com pesos de 2 a 9. */

  function cnpjDigits(base) {
    const digit = (text) => {
      let sum = 0;
      for (let i = text.length - 1, weight = 2; i >= 0; i--, weight = weight === 9 ? 2 : weight + 1) sum += (text.charCodeAt(i) - 48) * weight;
      const rest = sum % 11;
      return rest < 2 ? 0 : 11 - rest;
    };
    const first = digit(base);
    return '' + first + digit(base + first);
  }

  function checkCnpj(input) {
    const value = input.toUpperCase().replace(/[.\-/\s]/g, '');
    const format = (v) => v.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
    const type = /[A-Z]/.test(value) ? 'Alfanumérico' : 'Numérico';
    if (value.length !== 14) return [input, '', type, 'Inválido: tem ' + plural(value.length, 'caractere', 'caracteres') + ', deveria ter 14'];
    if (!/^[A-Z0-9]{12}\d{2}$/.test(value)) return [input, '', type, 'Inválido: os dois últimos devem ser números e só são aceitas letras sem acento'];
    if (/^(.)\1{13}$/.test(value)) return [input, format(value), type, 'Inválido: sequência repetida'];
    const expected = cnpjDigits(value.slice(0, 12));
    return value.slice(12) === expected ? [input, format(value), type, 'Válido'] : [input, format(value), type, 'Inválido: dígito deveria ser ' + expected];
  }

  async function validateCnpj() {
    const list = $('cnpjs').value.split(/[\n;,\t]+/).map((item) => item.trim()).filter(Boolean);
    if (!list.length) throw Error('Cole ao menos um CNPJ.');
    const rows = [['Informado', 'Formatado', 'Formato', 'Situação'], ...list.map(checkCnpj)];
    const valid = rows.filter((row) => row[3] === 'Válido').length;
    const letters = rows.filter((row) => row[2] === 'Alfanumérico').length;
    out.replaceChildren(
      paragraph(plural(valid, 'válido', 'válidos') + ' · ' + plural(list.length - valid, 'inválido', 'inválidos') + ' · ' + letters + ' com letras', 'fs-tool-summary'),
      ...grid(rows));
    save(csv(rows), 'cnpjs-conferidos.csv');
  }

  $('cnpjSample')?.addEventListener('click', () => {
    const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const random = crypto.getRandomValues(new Uint32Array(8));
    const base = String.fromCharCode(65 + (random[0] % 26)) + [...random].slice(1).map((n) => chars[n % 36]).join('') + '0001';
    const value = base + cnpjDigits(base);
    const field = $('cnpjs');
    field.value = (field.value.trim() ? field.value.trim() + '\n' : '') + checkCnpj(value)[1];
    setStatus('CNPJ fictício adicionado, só para testes.');
  });

  /* ── QR Code ── */

  async function qrCode() {
    let text = $('qrtext').value.trim();
    if (!text) throw Error('Informe o texto ou link.');
    /* Link com acento vai codificado, para ser lido por qualquer aplicativo. */
    if (/^https?:\/\/\S+$/i.test(text)) {
      try { text = new URL(text).href; } catch { throw Error('O link informado não é válido.'); }
    }
    await load('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js', () => !!window.QRCode);
    const holder = document.createElement('div');
    new QRCode(holder, { text, width: 800, height: 800, correctLevel: QRCode.CorrectLevel.M });
    const code = holder.querySelector('canvas');
    if (!code) throw Error('Não foi possível gerar o QR Code neste navegador.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1000;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 1000, 1000);
    context.drawImage(code, 100, 100);
    canvas.className = 'fs-tool-preview fs-tool-qr';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw Error('Falha ao criar a imagem.');
    out.replaceChildren(canvas, paragraph('Teste com a câmera do celular antes de imprimir.'));
    save(blob, 'qrcode.png');
  }

  /* ── Conversor de imagens ── */

  async function convertImage() {
    const file = fileFrom('files');
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(Error('Formato não suportado pelo navegador.'));
        image.src = url;
      });
      const scale = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      const mime = $('format').value;
      if (mime === 'image/jpeg') { context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, +$('quality').value / 100));
      if (!blob || blob.type !== mime) throw Error('Formato de saída não suportado.');
      canvas.className = 'fs-tool-preview';
      out.replaceChildren(canvas, paragraph(canvas.width + ' × ' + canvas.height + ' px · ' + fileSize(blob.size)));
      save(blob, baseName(file.name) + '.' + { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mime]);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ── Arquivos de exemplo ── */

  document.querySelectorAll('[data-example]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        for (const pair of button.dataset.example.split('|')) {
          const [id, ...paths] = pair.split(',');
          const transfer = new DataTransfer();
          for (const path of paths) {
            const response = await fetch(path);
            if (!response.ok) throw Error();
            transfer.items.add(new File([await response.blob()], path.split('/').pop()));
          }
          $(id).files = transfer.files;
          $(id).dispatchEvent(new Event('change'));
        }
        if (button.dataset.fill) {
          const [id, value] = button.dataset.fill.split('=');
          $(id).value = value;
        }
        form.requestSubmit();
      } catch {
        setStatus('Não foi possível carregar o exemplo.');
      }
    });
  });

  /* ── Execução ── */

  const jobs = {
    'juntar-pdf': mergePdf,
    'dividir-pdf': splitPdf,
    'leitor-nfe': readInvoices,
    'validador-cnpj': validateCnpj,
    'comparador-excel': compareSheets,
    'excel-para-sql': excelToSql,
    'gerador-qrcode': qrCode,
    'conversor-imagens': convertImage
  };

  window.FSTools = {
    $, out, jobs, loadPdf, filesFrom, readBatch, errorList, paragraph, plural, save, zip, setStatus, breathe, grid,
    fileSize, uniqueNames, brDate, nfe: { at, val, all }
  };

  downloadButton.addEventListener('click', () => {
    if (!download) return;
    const url = URL.createObjectURL(download.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = download.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    track('tool_download');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    download = null;
    downloadButton.hidden = true;
    out.replaceChildren();
    status.classList.remove('is-error');
    setStatus('Processando…');
    try {
      await jobs[kind]();
      setStatus('Concluído.');
      track('tool_use');
    } catch (error) {
      status.classList.add('is-error');
      setStatus(error.message || 'Falha ao processar.');
    } finally {
      submitButton.disabled = false;
    }
  });
})();

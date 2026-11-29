// Reads the first sheet of an Excel .xlsx workbook into rows of cells, with no library: an .xlsx file is a zip of XML
// parts, the browser inflates them (DecompressionStream) and parses the XML (DOMParser). Date cells come back as
// ISO dates.

const decoder = new TextDecoder();

export async function inflate(bytes, format) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The files inside a zip, as a Map of name to a function that reads that file's bytes. */
export function zipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This file is not a zip archive, so it is not an .xlsx workbook.');
  const entries = new Map();
  let at = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0 && view.getUint32(at, true) === 0x02014b50; count--) {
    const method = view.getUint16(at + 10, true);
    const packedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = bytes.subarray(start, start + packedSize);
      return method === 0 ? packed : inflate(packed, 'deflate-raw');
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function xmlPart(entries, name) {
  const read = entries.get(name);
  return read ? new DOMParser().parseFromString(decoder.decode(await read()), 'application/xml') : null;
}

/** "C7" as the column index 2. */
const columnIndex = (reference) => [...reference.replace(/\d+/g, '')].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** An Excel day count (1 = 1 January 1900) as an ISO date. */
export function serialToIso(serial) {
  return new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000).toISOString().slice(0, 10);
}

/** For each cell style, whether its number format shows a date. */
function dateStyles(styles) {
  if (!styles) return [];
  const custom = new Map([...styles.querySelectorAll('numFmts > numFmt')].map((format) => [format.getAttribute('numFmtId'), format.getAttribute('formatCode')]));
  return [...styles.querySelectorAll('cellXfs > xf')].map((style) => {
    const id = Number(style.getAttribute('numFmtId'));
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47)) return true;
    const code = (custom.get(String(id)) ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
    return /[dy]/i.test(code) || /m{3,}/i.test(code);
  });
}

export async function readXlsxRows(buffer) {
  const entries = zipEntries(buffer);
  const sheetName = [...entries.keys()].filter((name) => /^xl\/worksheets\/[^/]+\.xml$/.test(name)).sort()[0];
  if (!sheetName) throw new Error('No worksheet was found in this workbook.');
  const strings = [...((await xmlPart(entries, 'xl/sharedStrings.xml'))?.querySelectorAll('si') ?? [])].map((item) => [...item.querySelectorAll('t')].map((text) => text.textContent).join(''));
  const isDate = dateStyles(await xmlPart(entries, 'xl/styles.xml'));
  const sheet = await xmlPart(entries, sheetName);
  const rows = [];
  for (const row of sheet.querySelectorAll('sheetData > row')) {
    const cells = [];
    let next = 0;
    for (const cell of row.querySelectorAll('c')) {
      const at = cell.getAttribute('r') ? columnIndex(cell.getAttribute('r')) : next;
      next = at + 1;
      const type = cell.getAttribute('t');
      const value = cell.querySelector('v')?.textContent ?? '';
      let shown = value;
      if (type === 's') shown = strings[Number(value)] ?? '';
      else if (type === 'inlineStr') shown = [...cell.querySelectorAll('is t')].map((text) => text.textContent).join('');
      else if (value !== '' && !type && isDate[Number(cell.getAttribute('s'))]) shown = serialToIso(Number(value));
      cells[at] = shown.trim();
    }
    const filled = Array.from(cells, (value) => value ?? '');
    if (filled.some((value) => value !== '')) rows.push(filled);
  }
  return rows;
}

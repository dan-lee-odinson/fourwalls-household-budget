// Builds the statement files the import page is tested with, from statement.html and a small hand-made workbook:
//   node tools/fixtures/make-fixtures.mjs
// writes statement.pdf (text PDF printed by Chrome), statement.png (a picture of the same page, for OCR),
// scan.pdf (a PDF that holds only that picture) and card.xlsx (a workbook with date cells), beside this file.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const here = fileURLToPath(new URL('.', import.meta.url));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((place) => place && existsSync(place));
const page = pathToFileURL(join(here, 'statement.html')).href;
const profile = mkdtempSync(join(tmpdir(), 'fourwalls-fixtures-'));
const headless = (...flags) => spawnSync(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', ...flags, page], { stdio: 'ignore' });

headless(`--print-to-pdf=${join(here, 'statement.pdf')}`, '--no-pdf-header-footer');
headless(`--screenshot=${join(here, 'statement.png')}`, '--window-size=1000,620');

// scan.pdf: one page whose only content is the picture, as a scanner would save it.
writeFileSync(join(here, 'scan.html'), '<!doctype html><title>Scan</title><style>body{margin:0}img{width:100%}</style><img src="statement.jpg" alt="">');
spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(here, 'statement.png'), '-q:v', '3', join(here, 'statement.jpg')]);
spawnSync(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', `--print-to-pdf=${join(here, 'scan.pdf')}`, '--no-pdf-header-footer', pathToFileURL(join(here, 'scan.html')).href], { stdio: 'ignore' });

// card.xlsx: a zip of the four XML parts a workbook needs. Dates are day counts styled as dates (style 1).
const sheetRows = [
  ['Posted', 'Merchant', 'Amount'],
  [46347, 'GARDEN CENTRE', 41.2],
  [46349, 'CINEMA FOUR TICKETS', 36.5],
  [46352, 'PAYMENT RECEIVED - THANK YOU', -250],
  [46353, 'SHOE REPAIR & KEYS', 14],
];
const cell = (value, column, row) => {
  const at = `${'ABC'[column]}${row + 1}`;
  if (typeof value === 'string') return `<c r="${at}" t="inlineStr"><is><t>${value.replace(/&/g, '&amp;')}</t></is></c>`;
  return `<c r="${at}"${column === 0 ? ' s="1"' : ''}><v>${value}</v></c>`;
};
const parts = {
  '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml': '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Statement" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  'xl/styles.xml': '<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows.map((row, index) => `<row r="${index + 1}">${row.map((value, column) => cell(value, column, index)).join('')}</row>`).join('')}</sheetData></worksheet>`,
};

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => (bytes.reduce((crc, byte) => crcTable[(crc ^ byte) & 255] ^ (crc >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const locals = [];
const central = [];
let offset = 0;
for (const [name, xml] of Object.entries(parts)) {
  const raw = Buffer.from(xml);
  const packed = deflateRawSync(raw);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(crc32(raw), 14);
  header.writeUInt32LE(packed.length, 18);
  header.writeUInt32LE(raw.length, 22);
  header.writeUInt16LE(name.length, 26);
  locals.push(header, Buffer.from(name), packed);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(crc32(raw), 16);
  entry.writeUInt32LE(packed.length, 20);
  entry.writeUInt32LE(raw.length, 24);
  entry.writeUInt16LE(name.length, 28);
  entry.writeUInt32LE(offset, 42);
  central.push(entry, Buffer.from(name));
  offset += 30 + name.length + packed.length;
}
const directory = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(Object.keys(parts).length, 8);
end.writeUInt16LE(Object.keys(parts).length, 10);
end.writeUInt32LE(directory.length, 12);
end.writeUInt32LE(offset, 16);
writeFileSync(join(here, 'card.xlsx'), Buffer.concat([...locals, directory, end]));

for (const name of ['statement.pdf', 'statement.png', 'scan.pdf', 'card.xlsx']) console.log(name, existsSync(join(here, name)) ? readFileSync(join(here, name)).length : 'MISSING');

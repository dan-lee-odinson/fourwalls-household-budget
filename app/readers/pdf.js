// Reads the text of a PDF statement as lines, with no library. It walks the file's objects, inflates the page content
// streams, decodes each font's characters through its ToUnicode map, follows the text-positioning operators to find
// where every piece of text sits, and joins the pieces that share a baseline into a line. A scanned PDF has no text
// to read: pageImages() hands back its page pictures instead, for the OCR reader.

import { inflate } from './xlsx.js';

const latin1 = new TextDecoder('latin1');

/** Every object in the file as number -> { dict, stream }, objects packed inside object streams included. */
async function readObjects(bytes) {
  const text = latin1.decode(bytes);
  const objects = new Map();
  const start = /(\d+)\s+\d+\s+obj\b/g;
  let found;
  while ((found = start.exec(text))) {
    const bodyStart = start.lastIndex;
    const endAt = text.indexOf('endobj', bodyStart);
    const streamAt = text.indexOf('stream', bodyStart);
    const hasStream = streamAt !== -1 && (endAt === -1 || streamAt < endAt) && />>\s*$/.test(text.slice(bodyStart, streamAt));
    if (!hasStream) {
      objects.set(Number(found[1]), { dict: text.slice(bodyStart, endAt === -1 ? undefined : endAt), stream: null });
      if (endAt === -1) break;
      start.lastIndex = endAt;
      continue;
    }
    const dict = text.slice(bodyStart, streamAt);
    let dataStart = streamAt + 6;
    if (text[dataStart] === '\r') dataStart++;
    if (text[dataStart] === '\n') dataStart++;
    const length = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict)?.[1]);
    let dataEnd = dataStart + length;
    if (!Number.isFinite(length) || !/^\s*endstream/.test(text.slice(dataEnd, dataEnd + 20))) dataEnd = text.indexOf('endstream', dataStart);
    if (dataEnd === -1) break;
    objects.set(Number(found[1]), { dict, stream: bytes.subarray(dataStart, dataEnd) });
    start.lastIndex = dataEnd;
  }
  for (const packed of [...objects.values()].filter((object) => /\/Type\s*\/ObjStm\b/.test(object.dict))) {
    const inner = latin1.decode(await streamBytes(packed));
    const first = Number(/\/First\s+(\d+)/.exec(packed.dict)?.[1] ?? 0);
    const index = inner.slice(0, first).trim().split(/\s+/).map(Number);
    for (let pair = 0; pair + 1 < index.length; pair += 2) {
      const end = pair + 3 < index.length ? first + index[pair + 3] : inner.length;
      if (!objects.has(index[pair])) objects.set(index[pair], { dict: inner.slice(first + index[pair + 1], end), stream: null });
    }
  }
  return objects;
}

async function streamBytes(object) {
  if (!object?.stream) return new Uint8Array();
  if (!/\/Filter/.test(object.dict)) return object.stream;
  if (!/\/Filter\s*(\[\s*)?\/FlateDecode\s*\]?\s*(\/|>>|$)/.test(object.dict.replace(/\/DecodeParms\s*<<[^>]*>>/, ''))) return new Uint8Array();
  try {
    return await inflate(object.stream, 'deflate');
  } catch {
    return new Uint8Array();
  }
}

/** A ToUnicode CMap as code -> text. */
function readCharacterMap(source) {
  const map = new Map();
  const hexText = (hex) => {
    let out = '';
    for (let at = 0; at + 4 <= hex.length; at += 4) out += String.fromCharCode(parseInt(hex.slice(at, at + 4), 16));
    return hex.length < 4 ? String.fromCharCode(parseInt(hex, 16)) : out;
  };
  for (const block of source.match(/beginbfchar[\s\S]*?endbfchar/g) ?? []) {
    for (const pair of block.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) map.set(parseInt(pair[1], 16), hexText(pair[2]));
  }
  for (const block of source.match(/beginbfrange[\s\S]*?endbfrange/g) ?? []) {
    for (const range of block.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f]+)>|\[([^\]]*)\])/gi)) {
      const low = parseInt(range[1], 16);
      const high = Math.min(parseInt(range[2], 16), low + 65535);
      if (range[3]) {
        const base = parseInt(range[3], 16);
        for (let code = low; code <= high; code++) map.set(code, range[3].length > 4 ? hexText(range[3]) : String.fromCharCode(base + code - low));
      } else {
        [...range[4].matchAll(/<([0-9a-f]+)>/gi)].forEach((entry, offset) => map.set(low + offset, hexText(entry[1])));
      }
    }
  }
  return map;
}

const reference = (dict, key) => Number(new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`).exec(dict)?.[1] ?? NaN);

/** The inside of the array that `key` holds in a dictionary, whether written in place or kept in its own object. */
function arrayValue(objects, dict, key) {
  const open = new RegExp(`/${key}\\s*\\[`).exec(dict);
  if (!open) return (objects.get(reference(dict, key))?.dict ?? '').replace(/^\s*\[|\]\s*$/g, '');
  let depth = 0;
  for (let at = open.index + open[0].length - 1; at < dict.length; at++) {
    if (dict[at] === '[') depth++;
    else if (dict[at] === ']' && --depth === 0) return dict.slice(open.index + open[0].length, at);
  }
  return '';
}

/**
 * A font's glyph widths in thousandths of its size, as { widths: code -> width, usual }. Real widths are what let
 * two pieces of text be told apart as one word or two; `usual` stands in for a glyph the font does not list.
 */
function glyphWidths(objects, dict) {
  const widths = new Map();
  if (/\/Subtype\s*\/Type0\b/.test(dict)) {
    const child = objects.get(Number(/(\d+)\s+\d+\s+R/.exec(arrayValue(objects, dict, 'DescendantFonts'))?.[1]))?.dict ?? '';
    const parts = arrayValue(objects, child, 'W').match(/\[|\]|-?\d*\.?\d+/g) ?? [];
    for (let at = 0; at < parts.length; ) {
      let code = Number(parts[at++]);
      if (parts[at] === '[') {
        for (at++; at < parts.length && parts[at] !== ']'; at++) widths.set(code++, Number(parts[at]));
        at++;
      } else {
        const last = Math.min(Number(parts[at++]), code + 8000);
        const width = Number(parts[at++]);
        for (; code <= last; code++) widths.set(code, width);
      }
    }
    return { widths, usual: Number(/\/DW\s+(\d+)/.exec(child)?.[1] ?? 1000) };
  }
  const first = Number(/\/FirstChar\s+(\d+)/.exec(dict)?.[1] ?? 0);
  (arrayValue(objects, dict, 'Widths').match(/-?\d*\.?\d+/g) ?? []).forEach((width, index) => widths.set(first + index, Number(width)));
  return { widths, usual: 540 };
}

/** The fonts a page may name, as name -> { map, wide }: the page's own, then its parents' in the page tree. */
async function pageFonts(objects, page, cache) {
  const fonts = new Map();
  for (let node = page, depth = 0; node && depth < 8; node = objects.get(reference(node.dict, 'Parent')), depth++) {
    const resources = objects.get(reference(node.dict, 'Resources'))?.dict ?? node.dict;
    const fontDict = objects.get(reference(resources, 'Font'))?.dict ?? /\/Font\s*<<([\s\S]*?)>>/.exec(resources)?.[1] ?? '';
    for (const entry of fontDict.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)) {
      const id = Number(entry[2]);
      if (fonts.has(entry[1])) continue;
      if (!cache.has(id)) {
        const font = objects.get(id);
        const unicode = objects.get(reference(font?.dict ?? '', 'ToUnicode'));
        cache.set(id, { map: unicode ? readCharacterMap(latin1.decode(await streamBytes(unicode))) : null, wide: /\/Subtype\s*\/Type0\b/.test(font?.dict ?? ''), ...glyphWidths(objects, font?.dict ?? '') });
      }
      fonts.set(entry[1], cache.get(id));
    }
  }
  return fonts;
}

/** A shown string as [its text, its width in thousandths of the font size]. */
function decodeText(raw, font) {
  let out = '';
  let units = 0;
  const step = font?.wide ? 2 : 1;
  for (let at = 0; at + step <= raw.length; at += step) {
    const code = step === 2 ? (raw.charCodeAt(at) << 8) | raw.charCodeAt(at + 1) : raw.charCodeAt(at);
    out += font?.map?.get(code) ?? (step === 1 ? raw[at] : '');
    units += font?.widths?.get(code) ?? font?.usual ?? 540;
  }
  return [out, units];
}

const multiply = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];

/** A literal string's bytes, starting just inside its opening bracket; returns [text, index after the closing bracket]. */
function readLiteral(source, from) {
  const escapes = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
  let out = '';
  let depth = 1;
  let at = from;
  for (; at < source.length; at++) {
    const char = source[at];
    if (char === '\\') {
      const next = source[++at];
      const octal = /^[0-7]{1,3}/.exec(source.slice(at, at + 3));
      if (octal) {
        out += String.fromCharCode(parseInt(octal[0], 8) & 255);
        at += octal[0].length - 1;
      } else if (next === '\r' || next === '\n') {
        if (next === '\r' && source[at + 1] === '\n') at++;
      } else out += escapes[next] ?? next;
    } else if (char === '(') {
      depth++;
      out += char;
    } else if (char === ')') {
      if (--depth === 0) break;
      out += char;
    } else out += char;
  }
  return [out, at + 1];
}

const hexBytes = (hex) => (hex.length % 2 ? `${hex}0` : hex).replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16)));

/** Run a page's content stream and collect each shown string with where it sits on the page. */
function readPageText(content, fonts) {
  const pieces = [];
  const stack = [];
  const saved = [];
  let page = [1, 0, 0, 1, 0, 0];
  let line = [1, 0, 0, 1, 0, 0];
  let font = null;
  let size = 12;
  let leading = 0;
  let advance = 0;
  const token = /\/([^\s/<>[\]()%]*)|\(|<([0-9a-fA-F\s]*)>|(\[)|(\])|([-+]?(?:\d+\.?\d*|\.\d+))|([A-Za-z'"*]+)|%[^\n\r]*/g;

  // Text shown without the pen being moved in between belongs to one run: it is kept as one piece, so the spacing
  // inside a word is never guessed from estimated letter widths.
  let run = null;
  const show = (raw) => {
    const [text, units] = decodeText(raw, font);
    if (!text) return;
    const at = multiply([line[0], line[1], line[2], line[3], line[4] + advance * line[0], line[5] + advance * line[1]], page);
    const scale = Math.hypot(at[0], at[1]) || 1;
    const width = (units / 1000) * size;
    if (run) {
      run.text += text;
      run.width += width * scale;
    } else {
      run = { x: at[4], y: at[5], size: size * scale, width: width * scale, text };
      pieces.push(run);
    }
    advance += width;
  };
  const kern = (amount) => {
    advance -= (amount / 1000) * size;
    if (run && amount < -250 && !run.text.endsWith(' ')) run.text += ' ';
  };
  const moveLine = (x, y) => {
    line = multiply([1, 0, 0, 1, x, y], line);
    advance = 0;
    run = null;
  };

  let array = null;
  let found;
  while ((found = token.exec(content))) {
    if (found[0] === '(') {
      const [raw, next] = readLiteral(content, token.lastIndex);
      token.lastIndex = next;
      (array ?? stack).push({ text: raw });
    } else if (found[1] !== undefined) stack.push({ name: found[1] });
    else if (found[2] !== undefined) (array ?? stack).push({ text: hexBytes(found[2].replace(/\s/g, '')) });
    else if (found[3]) array = [];
    else if (found[4]) {
      stack.push({ array: array ?? [] });
      array = null;
    } else if (found[5] !== undefined) (array ?? stack).push(Number(found[5]));
    else if (found[6]) {
      const numbers = stack.filter((item) => typeof item === 'number');
      const last = stack[stack.length - 1];
      switch (found[6]) {
        case 'q': saved.push(page); break;
        case 'Q': page = saved.pop() ?? page; break;
        case 'cm': if (numbers.length >= 6) page = multiply(numbers.slice(-6), page); break;
        case 'BT': line = [1, 0, 0, 1, 0, 0]; advance = 0; run = null; break;
        case 'Tf': font = fonts.get(stack.find((item) => item?.name !== undefined)?.name) ?? null; size = numbers[numbers.length - 1] ?? size; break;
        case 'TL': leading = numbers[0] ?? leading; break;
        case 'Td': moveLine(numbers[0] ?? 0, numbers[1] ?? 0); break;
        case 'TD': leading = -(numbers[1] ?? 0); moveLine(numbers[0] ?? 0, numbers[1] ?? 0); break;
        case 'Tm': if (numbers.length >= 6) { line = numbers.slice(-6); advance = 0; run = null; } break;
        case 'T*': moveLine(0, -leading); break;
        case 'Tj': if (last?.text !== undefined) show(last.text); break;
        case "'": case '"': moveLine(0, -leading); if (last?.text !== undefined) show(last.text); break;
        case 'TJ': for (const part of last?.array ?? []) { if (typeof part === 'number') kern(part); else show(part.text); } break;
        default: break;
      }
      stack.length = 0;
    }
  }
  return pieces;
}

/** Join the pieces that share a baseline, left to right, with a space wherever there is a visible gap. */
function joinLines(pieces) {
  const rows = [];
  for (const piece of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((candidate) => Math.abs(candidate.y - piece.y) <= Math.max(2, piece.size * 0.3));
    if (row) row.pieces.push(piece);
    else rows.push({ y: piece.y, pieces: [piece] });
  }
  return rows.map((row) => {
    let text = '';
    let end = null;
    for (const piece of row.pieces.sort((a, b) => a.x - b.x)) {
      const gap = end === null ? 0 : piece.x - end;
      if (end !== null && gap > piece.size * 0.16 && !/\s$/.test(text) && !/^\s/.test(piece.text)) text += gap > piece.size * 1.4 ? '  ' : ' ';
      text += piece.text;
      end = Math.max(end ?? -Infinity, piece.x + piece.width);
    }
    return text.replace(/\s+$/, '');
  });
}

function pagesInOrder(objects) {
  const pages = [];
  const visit = (id, depth) => {
    const node = objects.get(id);
    if (!node || depth > 12) return;
    if (/\/Type\s*\/Pages\b/.test(node.dict)) {
      const kids = /\/Kids\s*\[([^\]]*)\]/.exec(node.dict)?.[1] ?? '';
      for (const kid of kids.matchAll(/(\d+)\s+\d+\s+R/g)) visit(Number(kid[1]), depth + 1);
    } else pages.push(node);
  };
  const catalog = [...objects.values()].find((object) => /\/Type\s*\/Catalog\b/.test(object.dict));
  if (catalog) visit(reference(catalog.dict, 'Pages'), 0);
  return pages.length ? pages : [...objects.values()].filter((object) => /\/Type\s*\/Page\b(?!s)/.test(object.dict));
}

/** The lines of text on every page of a PDF, top to bottom. Empty when the PDF holds only pictures of pages. */
export async function readPdfLines(buffer) {
  const bytes = new Uint8Array(buffer);
  if (latin1.decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('This file does not start like a PDF.');
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(latin1.decode(bytes.subarray(Math.max(0, bytes.length - 4096))))) throw new Error('This PDF is password-protected. Save an unlocked copy, or export a CSV from your bank instead.');
  const objects = await readObjects(bytes);
  const fontCache = new Map();
  const lines = [];
  for (const page of pagesInOrder(objects)) {
    const fonts = await pageFonts(objects, page, fontCache);
    const contents = /\/Contents\s*\[([^\]]*)\]/.exec(page.dict)?.[1] ?? /\/Contents\s+\d+\s+\d+\s+R/.exec(page.dict)?.[0] ?? '';
    let content = '';
    for (const part of contents.matchAll(/(\d+)\s+\d+\s+R/g)) content += `${latin1.decode(await streamBytes(objects.get(Number(part[1]))))}\n`;
    lines.push(...joinLines(readPageText(content, fonts)));
  }
  return lines.filter((line) => line.trim() !== '');
}

/** The JPEG pictures inside a PDF, largest first: the pages of a scanned statement, ready for OCR. */
export async function pageImages(buffer) {
  const objects = await readObjects(new Uint8Array(buffer));
  return [...objects.values()]
    .filter((object) => object.stream && /\/Subtype\s*\/Image\b/.test(object.dict) && /\/Filter\s*(\[\s*)?\/DCTDecode/.test(object.dict) && object.stream.length > 20000)
    .map((object) => new Blob([object.stream], { type: 'image/jpeg' }));
}

// Reads the text in a photo or scan of a statement as lines, on the device. The recogniser is Tesseract, an open-source
// OCR engine compiled to WebAssembly and kept in vendor/tesseract with its English model. Nothing here is fetched
// until a picture is chosen, and then only from this site's own files.

const siteFile = (path) => new URL(path, import.meta.url).href;

/** A picture drawn large enough for small print to be read: at least 1,800 pixels wide, never more than doubled. */
async function enlarged(image) {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(2, Math.max(1, 1800 / bitmap.width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Mend the slips OCR makes most often in money: an S or a 5 read for the dollar sign, a space before the cents. */
export function tidyOcrLine(line) {
  return line
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)S(?=\d[\d,]*\.\d{2}\b)/g, '$1$')
    .replace(/(\d)\s+\.(\d{2})\b/g, '$1.$2')
    .replace(/(\d),(\d{2})$/g, '$1.$2')
    .trim();
}

/** The lines of text in each picture, top to bottom. `onProgress` hears how far it has got, from 0 to 1. */
export async function readImageLines(images, onProgress = () => {}) {
  let page = 0;
  let worker;
  try {
    const { default: tesseract } = await import('../vendor/tesseract/tesseract.esm.min.js');
    worker = await tesseract.createWorker('eng', 1, {
      workerPath: siteFile('../vendor/tesseract/worker.min.js'),
      corePath: siteFile('../vendor/tesseract/tesseract-core-simd-lstm.wasm.min.js'),
      langPath: siteFile('../vendor/tesseract'),
      gzip: true,
      logger: (step) => {
        if (step.status === 'recognizing text') onProgress((page + step.progress) / images.length);
      },
    });
    // One block of text read row by row keeps each date beside its amount; the default layout analysis reads a
    // statement column by column.
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  } catch {
    throw new Error('The text reader could not start in this browser. Export a CSV from your bank instead.');
  }
  try {
    const lines = [];
    for (const image of images) {
      const { data } = await worker.recognize(await enlarged(image));
      lines.push(...data.text.split('\n'));
      page++;
      onProgress(page / images.length);
    }
    return lines.map(tidyOcrLine).filter(Boolean);
  } finally {
    await worker.terminate();
  }
}

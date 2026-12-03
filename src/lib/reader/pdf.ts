// PDF 읽기 (pdf.js).
// 글자 정보가 들어 있는 PDF는 그대로 꺼내고, 스캔본(그림만 있는 PDF)은 페이지를 그려서 OCR 한다.

import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PageImage, Row, Word } from '../../types';
import { canvasToPageImage, prepareForOcr } from './image';
import { rowsFromLines, rowsFromWords } from './layout';
import { recognize } from './ocr';

const MAX_PAGES = 3;
const RENDER_SCALE = 2;
const MIN_TEXT_CHARS = 20;

const vendor = (path: string) => new URL(`vendor/pdfjs/${path}`, document.baseURI).href;

export interface PdfResult {
  pages: PageImage[];
  rows: Row[];
  engine: string;
}

export async function readPdf(file: Blob, onProgress?: (ratio: number, message: string) => void): Promise<PdfResult> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({
    data,
    cMapUrl: vendor('cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: vendor('standard_fonts/'),
  }).promise;

  const pageCount = Math.min(pdf.numPages, MAX_PAGES);
  const pages: PageImage[] = [];
  const rows: Row[] = [];
  let usedOcr = false;

  for (let p = 1; p <= pageCount; p += 1) {
    const base = (p - 1) / pageCount;
    onProgress?.(base, `${p}쪽을 여는 중`);
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: RENDER_SCALE });

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
    pages.push(canvasToPageImage(canvas));

    const content = await page.getTextContent();
    const words: Word[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const m = pdfjs.Util.transform(viewport.transform, item.transform);
      const fontHeight = Math.hypot(m[2], m[3]) || item.height * RENDER_SCALE;
      const x0 = m[4];
      const y1 = m[5];
      words.push({
        text: item.str,
        bbox: { x0, y0: y1 - fontHeight, x1: x0 + item.width * RENDER_SCALE, y1 },
      });
    }

    const charCount = words.reduce((n, w) => n + w.text.replace(/\s/g, '').length, 0);
    if (charCount < MIN_TEXT_CHARS) {
      usedOcr = true;
      const lines = await recognize(prepareForOcr(canvas), (r) =>
        onProgress?.(base + r / pageCount, `${p}쪽 글자를 읽는 중`),
      );
      rows.push(...rowsFromLines(lines, p - 1, rows.length));
    } else {
      rows.push(...rowsFromWords(words, p - 1, rows.length, 0.25));
    }
  }

  return { pages, rows, engine: usedOcr ? 'PDF 스캔본 · 글자 인식(OCR)' : 'PDF 글자 정보' };
}

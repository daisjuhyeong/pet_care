// 1단계: 파일(사진·PDF·글) → 원문(RawDocument)

import type { RawDocument } from '../../types';
import type { AiClient } from '../ai/client';
import { canvasToPageImage, fileToCanvas, prepareForOcr } from './image';
import { rowsFromLines, rowsFromText } from './layout';

export interface ReadProgress {
  message: string;
  /** 0~1. 알 수 없으면 생략 */
  ratio?: number;
}

export type ProgressHandler = (progress: ReadProgress) => void;

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
const isText = (file: File) => file.type.startsWith('text/') || /\.txt$/i.test(file.name);
const isHeic = (file: File) => /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);

/**
 * @param ai 연결된 Claude. 글자 인식 엔진이 없는 환경(claude.ai 아티팩트)에서 사진을 읽을 때 쓴다
 */
export async function readFile(file: File, onProgress?: ProgressHandler, ai?: AiClient | null): Promise<RawDocument> {
  if (isHeic(file)) {
    throw new Error('HEIC 사진은 아직 읽을 수 없어요. JPG 또는 PNG로 바꿔서 올려 주세요.');
  }

  if (isText(file)) {
    return readText(await file.text(), file.name);
  }

  if (isPdf(file)) {
    onProgress?.({ message: 'PDF를 여는 중' });
    const { ocrAvailable } = await import('./ocr');
    if (!(await ocrAvailable())) throw new Error('이 화면에서는 PDF를 읽을 수 없어요. 문서를 사진(JPG·PNG)으로 올려 주세요.');
    const { readPdf } = await import('./pdf');
    const result = await readPdf(file, (ratio, message) => onProgress?.({ message, ratio }));
    return { source: 'pdf', fileName: file.name, engine: result.engine, pages: result.pages, rows: result.rows };
  }

  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) {
    onProgress?.({ message: '사진을 여는 중' });
    const canvas = await fileToCanvas(file);
    const { recognize, ocrAvailable } = await import('./ocr');
    if (!(await ocrAvailable())) {
      // 글자 인식 엔진이 없는 환경: Claude가 사진을 읽는다
      if (!ai) throw new Error('이 화면에서는 사진을 Claude가 읽어요. Claude가 연결되지 않아 읽지 못했어요. claude.ai 로그인을 확인하거나, 글을 붙여넣어 주세요.');
      if (!ai.canSendImages) throw new Error('이 화면에서는 사진을 Claude에 보낼 수 없어요. 문서의 글을 붙여넣거나 직접 입력해 주세요.');
      onProgress?.({ message: 'Claude가 사진을 읽는 중 (길면 1분쯤 걸려요)' });
      const { transcribeWithClaude } = await import('./claudeReader');
      const { lines, model } = await transcribeWithClaude(ai, canvas);
      return {
        source: 'image',
        fileName: file.name,
        engine: `사진 · Claude가 읽음 (${model})`,
        pages: [canvasToPageImage(canvas)],
        rows: rowsFromText(lines.join('\n')),
      };
    }
    onProgress?.({ message: '글자 인식 준비 중 (처음에는 조금 걸려요)' });
    const lines = await recognize(prepareForOcr(canvas), (ratio) => onProgress?.({ message: '글자를 읽는 중', ratio }));
    return {
      source: 'image',
      fileName: file.name,
      engine: '사진 · 글자 인식(OCR)',
      pages: [canvasToPageImage(canvas)],
      rows: rowsFromLines(lines, 0, 0),
    };
  }

  throw new Error('사진(JPG·PNG) 또는 PDF 파일을 올려 주세요.');
}

export function readText(text: string, fileName?: string): RawDocument {
  return { source: 'text', fileName, engine: '붙여넣은 글', pages: [], rows: rowsFromText(text) };
}

export function emptyRaw(): RawDocument {
  return { source: 'manual', engine: '직접 입력', pages: [], rows: [] };
}

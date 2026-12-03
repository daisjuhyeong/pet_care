// 이미지 속 글자 읽기 (Tesseract.js, 한국어+영어).
// 엔진·언어 파일은 public/vendor/ocr 에서 불러오므로 사진이 외부 서버로 전송되지 않는다.
// 한 파일 HTML 판에서는 같은 파일들을 HTML 안에서 꺼내 쓴다 (lib/inline.ts).

import type { BBox, Word } from '../../types';
import { hasInline, inlineBase64, inlineBytes } from '../inline';

type TesseractWorker = import('tesseract.js').Worker;

export interface OcrLine {
  words: Word[];
  bbox?: BBox;
}

let workerPromise: Promise<TesseractWorker> | null = null;
let progressListener: ((ratio: number) => void) | null = null;

const vendor = (path: string) => new URL(`vendor/ocr/${path}`, document.baseURI).href;

let available: Promise<boolean> | null = null;

/**
 * 글자 인식 엔진 파일이 함께 배포되어 있는지.
 * claude.ai 아티팩트로 올린 판에는 엔진(수 MB의 외부 라이브러리 파일)을 싣지 않으므로 false 가 되고,
 * 그때는 사진을 Claude가 읽는다 (reader/claudeReader.ts).
 */
export function ocrAvailable(): Promise<boolean> {
  available ??= inlineEngine()
    ? Promise.resolve(simdSupported())
    : fetch(vendor('worker.min.js'))
        .then((r) => r.ok)
        .catch(() => false);
  return available;
}

// ── 한 파일 HTML 판: HTML 안에 넣어 둔 엔진으로 워커를 만든다 ──

const inlineEngine = () => hasInline('ocr-worker') && hasInline('ocr-core');

/** 한 파일 판에는 용량 때문에 SIMD 용 엔진 하나만 싣는다. (2023년 이후 브라우저는 모두 지원) */
function simdSupported(): boolean {
  try {
    // v128.const 를 쓰는 가장 작은 WASM 모듈
    return WebAssembly.validate(
      new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]),
    );
  } catch {
    return false;
  }
}

/**
 * 워커 안에서 언어 데이터 요청(…/kor.traineddata.gz)을 가로채, 함께 넣어 둔 데이터로 답한다.
 * file:// 로 연 화면의 워커는 다른 파일이나 주소를 불러올 수 없기 때문이다.
 */
const LANGUAGE_INTERCEPTOR = `(function(){var f=self.fetch;self.fetch=function(u,o){var m=/([a-z_]+)\\.traineddata(\\.gz)?$/.exec(String(u&&u.url||u));var b=m&&self.__LANG[m[1]];if(!b)return f.call(self,u,o);var s=atob(b),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return Promise.resolve(new Response(a,{status:200}))}})();`;

/** 언어 데이터 + 엔진 코어 + 워커를 한 덩어리 스크립트로 묶는다. 코어가 이미 들어 있으므로 워커는 따로 내려받지 않는다 */
async function inlineWorkerUrl(): Promise<string> {
  const [core, worker] = await Promise.all([inlineBytes('ocr-core', { gunzip: true }), inlineBytes('ocr-worker', { gunzip: true })]);
  if (!core || !worker) throw new Error('글자 인식 엔진을 준비하지 못했어요.');
  const langs = ['kor', 'eng'].map((code) => `${JSON.stringify(code)}:"${inlineBase64(`lang-${code}`) ?? ''}"`).join(',');
  const blob = new Blob([`self.__LANG={${langs}};${LANGUAGE_INTERCEPTOR}\n`, core, '\n', worker], { type: 'text/javascript' });
  return URL.createObjectURL(blob);
}

function getWorker(): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import('tesseract.js');
      const paths = inlineEngine()
        ? // 언어 데이터는 워커 안에서 가로채 답하므로 langPath 는 자리만 채운다
          { workerPath: await inlineWorkerUrl(), workerBlobURL: false, langPath: 'https://inline.invalid', cacheMethod: 'none' }
        : { workerPath: vendor('worker.min.js'), corePath: vendor('core'), langPath: vendor('lang') };
      const worker = await createWorker(['kor', 'eng'], 1, {
        ...paths,
        gzip: true,
        logger: (m) => {
          if (m.status === 'recognizing text') progressListener?.(m.progress);
        },
      });
      // 서식 문서는 "한 덩어리의 글"로 읽게 해야 표 안의 칸을 건너뛰지 않는다
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      return worker;
    })();
    // 준비에 실패하면 다음 시도에서 다시 만들 수 있게 비운다
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

interface EnginePiece {
  text: string;
  confidence: number;
  bbox: BBox;
}

const union = (a: BBox, b: BBox): BBox => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

/**
 * 엔진이 준 줄 글(text)은 띄어쓰기가 맞지만, 낱말 목록은 한글을 글자 단위로 쪼개 주는 경우가 많다.
 * 줄 글의 낱말에 맞춰 조각들을 다시 합쳐 "띄어쓰기가 맞는 낱말 + 위치 + 신뢰도"를 만든다.
 */
export function alignWords(lineText: string, pieces: EnginePiece[], lineBox: BBox, lineConfidence: number): Word[] {
  const tokens = lineText.trim().split(/\s+/).filter(Boolean);
  const words: Word[] = [];
  let p = 0;
  for (const token of tokens) {
    let text = '';
    let box: BBox | undefined;
    let confidence = 100;
    while (p < pieces.length && text.length < token.length) {
      const piece = pieces[p];
      text += piece.text;
      box = box ? union(box, piece.bbox) : { ...piece.bbox };
      confidence = Math.min(confidence, piece.confidence);
      p += 1;
    }
    if (text !== token || !box) {
      // 조각이 줄 글과 맞지 않으면 줄 전체 위치로 대신한다
      return tokens.map((t) => ({ text: t, confidence: lineConfidence, bbox: { ...lineBox } }));
    }
    words.push({ text: token, confidence, bbox: box });
  }
  return words;
}

export async function recognize(canvas: HTMLCanvasElement, onProgress?: (ratio: number) => void): Promise<OcrLine[]> {
  const worker = await getWorker();
  progressListener = onProgress ?? null;
  try {
    const { data } = await worker.recognize(canvas, {}, { text: false, blocks: true });
    const lines: OcrLine[] = [];
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          const pieces = line.words
            .map((w) => ({ text: w.text.replace(/\s+/g, ''), confidence: w.confidence, bbox: w.bbox }))
            .filter((w) => w.text);
          if (!pieces.length) continue;
          lines.push({ words: alignWords(line.text, pieces, line.bbox, line.confidence), bbox: { ...line.bbox } });
        }
      }
    }
    return lines;
  } finally {
    progressListener = null;
  }
}

// OCR·PDF 엔진 파일을 node_modules에서 public/vendor 로 복사합니다.
// 외부 CDN 없이(오프라인, GitHub Pages) 동작하도록 하기 위한 준비 단계이며
// `npm install`, `npm run dev`, `npm run build` 때 자동으로 실행됩니다.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => join(root, 'node_modules', ...p);
const out = (...p) => join(root, 'public', 'vendor', ...p);

const jobs = [
  // tesseract.js 워커와 WASM 코어 (LSTM 전용 3종: 기기 SIMD 지원 여부에 따라 선택됨)
  [nm('tesseract.js', 'dist', 'worker.min.js'), out('ocr', 'worker.min.js')],
  [nm('tesseract.js-core', 'tesseract-core-lstm.wasm.js'), out('ocr', 'core', 'tesseract-core-lstm.wasm.js')],
  [nm('tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'), out('ocr', 'core', 'tesseract-core-simd-lstm.wasm.js')],
  [nm('tesseract.js-core', 'tesseract-core-relaxedsimd-lstm.wasm.js'), out('ocr', 'core', 'tesseract-core-relaxedsimd-lstm.wasm.js')],
  // 한국어·영어 인식 모델
  [nm('@tesseract.js-data', 'kor', '4.0.0_best_int', 'kor.traineddata.gz'), out('ocr', 'lang', 'kor.traineddata.gz')],
  [nm('@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), out('ocr', 'lang', 'eng.traineddata.gz')],
  // pdf.js 한글 폰트 매핑
  [nm('pdfjs-dist', 'cmaps'), out('pdfjs', 'cmaps')],
  [nm('pdfjs-dist', 'standard_fonts'), out('pdfjs', 'standard_fonts')],
];

let copied = 0;
for (const [from, to] of jobs) {
  if (!existsSync(from)) {
    console.warn(`[copy-assets] 찾을 수 없음: ${from}`);
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
  copied += 1;
}
console.log(`[copy-assets] ${copied}/${jobs.length}개 항목을 public/vendor 로 복사했습니다.`);

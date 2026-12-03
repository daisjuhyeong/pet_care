// 앱 전체를 HTML 파일 하나로 묶는다. (npm run build:single → single/pet-health-record.html)
//
// 이 파일 하나만 보내면 받는 사람은 설치 없이 더블클릭으로 열 수 있다.
// 더블클릭(file://)으로 연 화면은 옆에 있는 파일을 불러올 수 없으므로
//   - 앱 코드와 스타일은 HTML 안에 그대로 넣고
//   - 글자 인식 엔진·언어 데이터·예제 문서는 base64 글로 넣는다. (꺼내 쓰는 쪽: src/lib/inline.ts)
// PDF 엔진의 한글 글꼴 표(cmaps)는 싣지 않으므로, 글꼴이 들어 있지 않은 일부 PDF는 이 판에서 읽지 못할 수 있다.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = join(root, 'dist-single');
const outDir = join(root, 'single');
const outFile = join(outDir, 'pet-health-record.html');

// 1) 코드가 조각 파일로 나뉘지 않게 빌드한다 (PDF 워커 같은 부속 파일도 코드 안에 넣는다)
await build({
  root,
  logLevel: 'warn',
  build: {
    outDir: work,
    emptyOutDir: true,
    copyPublicDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    chunkSizeWarningLimit: 10000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});

const assets = readdirSync(join(work, 'assets'));
const scripts = assets.filter((n) => n.endsWith('.js') || n.endsWith('.mjs'));
const styles = assets.filter((n) => n.endsWith('.css'));
if (scripts.length !== 1 || styles.length !== 1 || assets.length !== 2) {
  throw new Error(`[make-single] 코드가 한 파일로 묶이지 않았습니다: ${assets.join(', ')}`);
}

// 2) HTML 안에 넣을 때 태그가 중간에 닫히지 않게 한다
const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const safeStyle = (css) => css.replace(/<\/style/gi, '<\\/style');
const base64 = (bytes) => Buffer.from(bytes).toString('base64');
const data = (id, bytes) => `<script type="application/octet-stream" id="inline-${id}">${base64(bytes)}</script>`;

const vendor = (...p) => readFileSync(join(root, 'public', 'vendor', 'ocr', ...p));
const sample = (name) => readFileSync(join(root, 'public', 'samples', name));

const inlined = [
  // 글자 인식 엔진: 워커 + SIMD 용 코어 (gzip 으로 줄여 넣고, 쓸 때 푼다)
  data('ocr-worker', gzipSync(vendor('worker.min.js'), { level: 9 })),
  data('ocr-core', gzipSync(vendor('core', 'tesseract-core-simd-lstm.wasm.js'), { level: 9 })),
  // 언어 데이터는 이미 gzip 파일이고, 엔진이 스스로 푼다
  data('lang-kor', vendor('lang', 'kor.traineddata.gz')),
  data('lang-eng', vendor('lang', 'eng.traineddata.gz')),
  // 예제 문서
  ...readdirSync(join(root, 'public', 'samples'))
    .filter((n) => /\.(png|pdf)$/.test(n))
    .map((n) => data(`sample-${n}`, sample(n))),
];

const html = readFileSync(join(work, 'index.html'), 'utf8')
  .replace(/^<!doctype html>/i, '<!DOCTYPE html>')
  .replace(/\s*<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, '')
  .replace('</head>', () => `  <style>${safeStyle(readFileSync(join(work, 'assets', styles[0]), 'utf8'))}</style>\n  </head>`)
  .replace(
    '</body>',
    () => `${inlined.join('\n')}\n<script type="module">${safeScript(readFileSync(join(work, 'assets', scripts[0]), 'utf8'))}</script>\n  </body>`,
  );

if (/<script[^>]+src=|<link[^>]+stylesheet/.test(html.slice(0, html.indexOf('<style>')))) {
  throw new Error('[make-single] 바깥 파일을 가리키는 태그가 남아 있습니다.');
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, html);
rmSync(work, { recursive: true, force: true });
console.log(`[make-single] single/pet-health-record.html (${(statSync(outFile).size / 1024 / 1024).toFixed(1)}MB)`);

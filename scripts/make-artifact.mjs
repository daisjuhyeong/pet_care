// claude.ai 아티팩트로 올릴 파일만 dist/ 에서 골라 artifact/ 폴더에 모은다. (npm run build:artifact)
//
// 아티팩트판에는 글자 인식 엔진·PDF 엔진 같은 외부 라이브러리 파일을 싣지 않는다.
// 그래서 이 판에서는 사진을 Claude가 읽고(보는 사람 본인 계정), PDF는 읽지 못한다.
// 게시한 뒤에는 Claude 호출 권한을 선언해야 한다: capabilities = { sample: { images: true } }
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'artifact');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
mkdirSync(join(out, 'samples'), { recursive: true });

writeFileSync(join(out, 'index.html'), readFileSync(join(dist, 'index.html'), 'utf8').replace(/^<!doctype html>/i, '<!DOCTYPE html>'));
const keep = (name) => /^(index-|claudeReader-).*\.(js|css)$/.test(name);
for (const name of readdirSync(join(dist, 'assets')).filter(keep)) cpSync(join(dist, 'assets', name), join(out, 'assets', name));
for (const name of readdirSync(join(dist, 'samples')).filter((n) => n.endsWith('.png'))) cpSync(join(dist, 'samples', name), join(out, 'samples', name));

console.log(`[make-artifact] artifact/ 에 ${readdirSync(join(out, 'assets')).length + readdirSync(join(out, 'samples')).length + 1}개 파일을 모았습니다.`);

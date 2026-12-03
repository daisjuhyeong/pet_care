// 한 파일 HTML 판(npm run build:single)에서, HTML 안에 함께 넣어 둔 파일을 꺼낸다.
//
// 한 파일 판은 더블클릭(file://)으로 열기 때문에 옆에 있는 파일을 불러올 수 없다.
// 그래서 글자 인식 엔진·언어 데이터·예제 문서를 <script type="application/octet-stream" id="inline-..."> 안에
// base64 글로 넣어 두고(scripts/make-single.mjs), 필요할 때 여기서 원래 바이트로 되돌린다.
// 개발 서버·GitHub Pages·아티팩트 판에는 이 요소가 없으므로 모든 함수가 "없음"으로 답한다.

const element = (id: string) => (typeof document === 'undefined' ? null : document.getElementById(`inline-${id}`));

export const hasInline = (id: string): boolean => !!element(id);

/** 넣어 둔 그대로의 base64 글 */
export function inlineBase64(id: string): string | null {
  return element(id)?.textContent?.trim() || null;
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** 원래 바이트. gzip 으로 줄여 넣은 파일은 gunzip: true 로 풀어서 받는다 */
export async function inlineBytes(id: string, options?: { gunzip?: boolean }): Promise<Uint8Array<ArrayBuffer> | null> {
  const text = inlineBase64(id);
  if (!text) return null;
  const bytes = decodeBase64(text);
  if (!options?.gunzip) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 넣어 둔 파일을 Blob 으로 (예제 문서용) */
export async function inlineBlob(id: string, type: string): Promise<Blob | null> {
  const bytes = await inlineBytes(id);
  return bytes ? new Blob([bytes], { type }) : null;
}

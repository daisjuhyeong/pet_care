// 이름 뒤에 붙는 조사 고르기 (받침 유무에 따라 은/는, 이/가, 으로/로 …)

function lastHangulJong(word: string): number | null {
  const ch = word.trim().slice(-1);
  if (!ch) return null;
  const code = ch.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28;
}

export type JosaPair = '은/는' | '이/가' | '을/를' | '으로/로' | '와/과';

export function josa(word: string, pair: JosaPair): string {
  const jong = lastHangulJong(word);
  const [withBatchim, without] = pair === '와/과' ? ['과', '와'] : (pair.split('/') as [string, string]);
  if (jong === null) return without; // 한글이 아니면 받침 없는 쪽으로
  if (pair === '으로/로') return jong === 0 || jong === 8 ? '로' : '으로'; // ㄹ 받침은 '로'
  return jong === 0 ? without : withBatchim;
}

export const withJosa = (word: string, pair: JosaPair) => `${word}${josa(word, pair)}`;

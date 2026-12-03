// 값 다듬기: 날짜 형식 통일, "값 없음" 표현 판별 등.
// 원칙: 읽은 내용을 바꾸거나 추측해서 채우지 않는다. 형식만 정리한다.

/** "2026년 11월 28일", "2026. 11. 28.", "2026/11/28" → "2026-11-28". 날짜만 적힌 경우에만 변환 */
export function normalizeDate(input: string): string {
  const s = input.trim();
  const m = s.match(/^(\d{4})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*[일.]?$/);
  if (!m) return s;
  const [, y, mo, d] = m;
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return s;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 값 안에서 날짜를 찾아 YYYY-MM-DD 로 돌려준다 (정렬용). 없으면 null */
export function findIsoDate(input: string): string | null {
  const m = input.match(/(\d{4})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})/);
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 문서에 칸은 있지만 실제 값이 아닌 표현들 → 미확인으로 둔다 */
const EMPTY_PATTERN =
  /^(?:[-–—_.·\s]*|년\s*월\s*일|미\s*상|불\s*명|모\s*름|미\s*기\s*재|판\s*독\s*(?:불\s*가|안\s*됨)|확\s*인\s*(?:불\s*가|안\s*됨)|제\s*호|\(\s*인\s*\)|\(\s*서명\s*(?:또는)?\s*인\s*\))$/;

export function isEmptyValue(value: string): boolean {
  return EMPTY_PATTERN.test(value.trim());
}

/** 값 앞뒤의 구분 기호와 표 테두리 잔여물 정리 */
export function cleanValue(value: string): string {
  return value
    .replace(/[|│┃]/g, ' ')
    .replace(/^[\s:：.;·\-–—_]+/, '') // 표 테두리가 '_' 로 읽혀 값 앞에 붙는 경우 포함
    .replace(/[\s:：·]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** "제 12345 호" → "12345" */
export function normalizeLicense(value: string): string {
  const m = value.match(/제?\s*([0-9][0-9\s-]*[0-9]|[0-9])\s*호?/);
  return m ? m[1].replace(/\s+/g, '') : value;
}

/** "박수의 (인)" → "박수의". 괄호로 표시된 날인 문구만 지운다 */
export function stripSeal(value: string): string {
  return value.replace(/\(\s*(?:서명\s*(?:또는)?\s*)?인\s*\)/g, '').trim();
}

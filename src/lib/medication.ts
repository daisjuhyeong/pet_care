// 복약 정보 확인 규칙 (P0: 미확인 값 유지와 복약 일정 제한).
//
// 복약 일정은 "약 이름 · 1회 용량 · 투여 횟수"가 모두 기록에 확인되어 있을 때만 만들 수 있다.
// 하나라도 미확인이면 만들지 않는다 — 모르는 용량·횟수를 앱이 임의로 채우지 않기 위해서다.
// 투여 기간은 없어도 일정을 만들 수 있지만 '기간 미확인'으로 표시한다.

import type { FieldKey, StructuredDoc } from '../types';
import { FIELD_BY_KEY } from './structurer/schema';

export const MED_FIELDS: FieldKey[] = ['medName', 'medDose', 'medFrequency', 'medDuration'];
export const MED_REQUIRED: FieldKey[] = ['medName', 'medDose', 'medFrequency'];

export interface MedicationCheck {
  /** 복약 일정을 만들 수 있는지 */
  canSchedule: boolean;
  /** 복약 정보가 하나라도 적혀 있는지 */
  hasAny: boolean;
  /** 일정에 꼭 필요한데 미확인인 항목 */
  missing: { key: FieldKey; label: string }[];
}

const filled = (doc: StructuredDoc, key: FieldKey) => (doc.fields[key]?.value ?? '').trim().length > 0;

export function checkMedication(doc: StructuredDoc): MedicationCheck {
  const missing = MED_REQUIRED.filter((key) => !filled(doc, key)).map((key) => ({ key, label: FIELD_BY_KEY[key].label }));
  return {
    canSchedule: missing.length === 0,
    hasAny: MED_FIELDS.some((key) => filled(doc, key)),
    missing,
  };
}

/** 기록에 적힌 복약 정보를 그대로 이어 붙인 한 줄. 없는 값은 '미확인'으로 적는다. */
export function medicationText(doc: StructuredDoc): string {
  return MED_FIELDS.map((key) => `${FIELD_BY_KEY[key].label} ${filled(doc, key) ? doc.fields[key].value.trim() : '미확인'}`).join(' · ');
}

/** "약 이름·1회 용량이 미확인이라 …" 같은 안내에 쓸 항목 이름 목록 */
export const missingLabels = (check: MedicationCheck) => check.missing.map((m) => m.label).join('·');

/* ───────────── 복약 달력 ───────────── */

/** "하루 2회", "1일 3회", "하루 두 번" → 하루에 먹이는 횟수. 읽지 못하면 1 */
export function timesPerDay(text: string): number {
  const digits = text.match(/(\d+)\s*(?:회|번)/);
  if (digits) return Math.min(6, Math.max(1, Number(digits[1])));
  const words: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4 };
  const word = text.match(/([한두세네])\s*(?:번|차례)/);
  return word ? words[word[1]] : 1;
}

/** "7일간", "5일 동안", "2주" → 먹이는 날 수. 적혀 있지 않으면 null (기간 미확인) */
export function durationDays(text: string): number | null {
  const weeks = text.match(/(\d+)\s*주/);
  if (weeks) return Math.min(60, Number(weeks[1]) * 7);
  const days = text.match(/(\d+)\s*일/);
  return days ? Math.min(60, Math.max(1, Number(days[1]))) : null;
}

/** 기간이 미확인인 일정은 달력에 우선 이만큼만 그린다 */
export const UNKNOWN_DURATION_DAYS = 7;

/** 하루 중 몇 번째 회차인지 보여 줄 이름 */
export function slotLabels(times: number): string[] {
  if (times === 1) return ['하루 1번'];
  if (times === 2) return ['아침', '저녁'];
  if (times === 3) return ['아침', '점심', '저녁'];
  return Array.from({ length: times }, (_, i) => `${i + 1}번째`);
}

/** 먹였다고 표시한 회차의 키. slot 은 1부터 */
export const doseKey = (date: string, slot: number) => `${date}#${slot}`;

/** YYYY-MM-DD 에 n일을 더한 날짜 */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + n);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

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

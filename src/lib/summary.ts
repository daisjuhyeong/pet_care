// 3단계: 정리한 항목 → 보호자가 한눈에 볼 요약.
//
// 요약 문장은 항목 값을 정해진 틀에 끼워 넣어 만든다.
// 문서에 없는 해석·진단·처방은 덧붙이지 않는다. 모든 줄은 근거 항목(fieldKey)을 가리킨다.

import type { FieldKey, StructuredDoc } from '../types';
import { withJosa } from './korean';
import { checkMedication, MED_REQUIRED, medicationText } from './medication';
import { findIsoDate } from './structurer/normalize';
import { FIELD_BY_KEY, FIELDS } from './structurer/schema';

export interface SummaryLine {
  label: string;
  text: string;
  fieldKey: FieldKey;
}

export interface PendingItem {
  fieldKey: FieldKey;
  label: string;
  /** 왜 확인이 필요한지 */
  reason: string;
}

export interface Summary {
  headline: string;
  lines: SummaryLine[];
  /** 비어 있어 확인이 필요한 핵심 항목 */
  missing: PendingItem[];
  /** 읽긴 했지만 글자가 흐려 원문 대조가 필요한 항목 */
  toCheck: PendingItem[];
  filledCount: number;
  totalCount: number;
}

const has = (doc: StructuredDoc, key: FieldKey) => doc.fields[key].value.trim().length > 0;
const val = (doc: StructuredDoc, key: FieldKey) => doc.fields[key].value.trim();

export function buildHeadline(doc: StructuredDoc, fallbackPetName: string): string {
  const pet = val(doc, 'petName') || fallbackPetName;
  if (doc.docType === 'medguide') {
    const when = has(doc, 'diagnosisDate') ? `${val(doc, 'diagnosisDate')}에 ` : '';
    return has(doc, 'medName')
      ? `${withJosa(pet, '은/는')} ${when}「${val(doc, 'medName')}」 복약 안내를 받았어요.`
      : `${withJosa(pet, '이/가')} 받은 복약안내문에서 약 이름을 아직 확인하지 못했어요. 원문을 보고 직접 확인해 주세요.`;
  }
  if (!has(doc, 'diseaseName')) {
    return `${withJosa(pet, '이/가')} 받은 문서에서 병명을 아직 확인하지 못했어요. 원문을 보고 직접 확인해 주세요.`;
  }
  const when = has(doc, 'diagnosisDate') ? `${val(doc, 'diagnosisDate')}에 ` : '';
  const where = has(doc, 'hospitalName') ? `${val(doc, 'hospitalName')}에서 ` : '';
  return `${withJosa(pet, '은/는')} ${when}${where}「${val(doc, 'diseaseName')}」 진단을 받았어요.`;
}

export function missingReason(rawText: string | undefined, hasEvidence: boolean): string {
  if (rawText && !/^년\s*월\s*일$/.test(rawText)) return `문서에 “${rawText}”(이)라고만 적혀 있어요`;
  if (hasEvidence) return '문서의 칸이 비어 있어요';
  return '문서에서 찾지 못했어요';
}

export function buildSummary(doc: StructuredDoc, fallbackPetName: string): Summary {
  const lines: SummaryLine[] = [];
  const add = (fieldKey: FieldKey, label: string) => {
    if (has(doc, fieldKey)) lines.push({ label, text: val(doc, fieldKey), fieldKey });
  };
  add('onsetDate', '증상이 시작된 때');
  add('prognosis', '수의사의 예후 소견');
  add('notes', '문서에 적힌 그 밖의 안내');
  const med = checkMedication(doc);
  if (med.hasAny) lines.push({ label: '문서에 적힌 복약 정보', text: medicationText(doc), fieldKey: 'medName' });
  if (has(doc, 'vetName')) {
    lines.push({ label: doc.docType === 'medguide' ? '안내한 수의사' : '진단한 수의사', text: val(doc, 'vetName'), fieldKey: 'vetName' });
  }

  const missing: PendingItem[] = [];
  const toCheck: PendingItem[] = [];
  for (const f of FIELDS) {
    const field = doc.fields[f.key];
    if (!field.value.trim()) {
      // 복약 정보는 일부만 적혀 있을 때에만 빠진 값을 확인 대상으로 안내한다 (진단서에는 원래 없는 항목)
      const medGap = med.hasAny && MED_REQUIRED.includes(f.key);
      // 복약안내문에는 진단 내용(발병일·예후 소견 등)이 원래 없으므로, 복약 정보와 날짜만 확인 대상으로 본다
      const essential = doc.docType === 'medguide' ? f.key === 'diagnosisDate' || MED_REQUIRED.includes(f.key) : f.essential;
      if (!essential && !medGap) continue;
      missing.push({
        fieldKey: f.key,
        label: f.label,
        reason: missingReason(field.rawText, field.evidenceRows.length > 0),
      });
    } else if (field.lowConfidence && field.status === 'extracted') {
      toCheck.push({ fieldKey: f.key, label: f.label, reason: field.aiRead ? 'Claude가 읽은 값이 글자 인식 결과와 달라요' : '글자가 흐릿하게 읽혔어요' });
    }
  }

  return {
    headline: buildHeadline(doc, fallbackPetName),
    lines,
    missing,
    toCheck,
    filledCount: FIELDS.filter((f) => has(doc, f.key)).length,
    totalCount: FIELDS.length,
  };
}

export const fieldLabel = (key: FieldKey) => FIELD_BY_KEY[key].label;

const DOC_TYPE_LABEL: Record<StructuredDoc['docType'], string> = {
  diagnosis: '진단서',
  prescription: '처방전',
  medguide: '복약안내문',
  unknown: '진료 기록',
};

export const docTypeLabel = (doc: StructuredDoc) => DOC_TYPE_LABEL[doc.docType];

/** 기록 제목 기본값: "두부 11월 진단서" */
export function defaultTitle(doc: StructuredDoc, petName: string, today = new Date()): string {
  const iso = findIsoDate(doc.fields.diagnosisDate.value);
  const month = iso ? Number(iso.slice(5, 7)) : today.getMonth() + 1;
  return `${petName} ${month}월 ${docTypeLabel(doc)}`;
}

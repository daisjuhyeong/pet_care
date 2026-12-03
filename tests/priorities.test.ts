// 중간 발표에서 정한 우선순위 항목(P0·P1)이 지켜지는지 확인한다.
import { describe, expect, it } from 'vitest';
import { rowsFromText } from '../src/lib/reader/layout';
import { checkMedication, medicationText } from '../src/lib/medication';
import { answerFromRecords } from '../src/lib/query';
import { structureRows } from '../src/lib/structurer/ruleBased';
import { buildSummary } from '../src/lib/summary';
import type { HealthRecord } from '../src/types';

function record(id: string, visitDate: string, text: string): HealthRecord {
  const rows = rowsFromText(text);
  return {
    id,
    petId: 'pet-dubu',
    title: `${visitDate} 기록`,
    visitDate,
    confirmedAt: `${visitDate}T00:00:00.000Z`,
    doc: structureRows(rows),
    raw: { source: 'text', engine: '붙여넣은 글', pages: [], rows },
  };
}

const DIAGNOSIS = '진단서\n동물명: 두부\n병명: 슬개골 내측 탈구\n진단 연월일: 2026년 11월 28일\n예후 소견: 경과는 양호할 것으로 판단됨.\n동물병원 명칭: 가상동물병원';
const FULL_MED = '병명: 외이염\n진단일: 2026.10.02\n약품명: 가상약A\n1회 용량: 1정\n투여 횟수: 하루 2회\n투여 기간: 7일';
const NO_DOSE = '병명: 피부염\n진단일: 2026.09.10\n약품명: 가상약B\n투여 횟수: 하루 1회';

describe('P0 미확인 값 유지와 복약 일정 제한', () => {
  it('복약 정보를 문서에 적힌 대로 읽는다', () => {
    const doc = structureRows(rowsFromText(FULL_MED));
    expect(doc.fields.medName.value).toBe('가상약A');
    expect(doc.fields.medDose.value).toBe('1정');
    expect(doc.fields.medFrequency.value).toBe('하루 2회');
    expect(doc.fields.medDuration.value).toBe('7일');
    expect(checkMedication(doc).canSchedule).toBe(true);
  });

  it('용량이 적혀 있지 않으면 채우지 않고, 복약 일정을 막는다', () => {
    const doc = structureRows(rowsFromText(NO_DOSE));
    expect(doc.fields.medDose.value).toBe('');
    expect(doc.fields.medDose.status).toBe('unconfirmed');
    const check = checkMedication(doc);
    expect(check.canSchedule).toBe(false);
    expect(check.missing.map((m) => m.key)).toEqual(['medDose']);
    expect(medicationText(doc)).toContain('1회 용량 미확인');
    // 빠진 용량은 "확인이 필요한 항목"으로 안내한다
    expect(buildSummary(doc, '두부').missing.map((m) => m.fieldKey)).toContain('medDose');
  });

  it('복약 정보가 없는 진단서는 복약 일정을 만들 수 없다', () => {
    const doc = structureRows(rowsFromText(DIAGNOSIS));
    const check = checkMedication(doc);
    expect(check.hasAny).toBe(false);
    expect(check.canSchedule).toBe(false);
    expect(check.missing).toHaveLength(3);
    // 진단서에는 원래 없는 항목이므로 확인 대상으로 재촉하지 않는다
    expect(buildSummary(doc, '두부').missing.some((m) => m.fieldKey.startsWith('med'))).toBe(false);
  });

  it('"복약 정보" 제목 아래의 표는 콜론이 없어도 읽는다 (예제 진단서 양식)', () => {
    const table = '그 밖의 사항 2주 후 재진 권장\n복약 정보\n약품명 가상정 10mg 1회 용량 1정\n투여 횟수 하루 2회 투여 기간 7일\n위와 같이 진단합니다.';
    const doc = structureRows(rowsFromText(table));
    expect(doc.fields.notes.value).toBe('2주 후 재진 권장');
    expect(doc.fields.medName.value).toBe('가상정 10mg');
    expect(doc.fields.medDose.value).toBe('1정');
    expect(doc.fields.medFrequency.value).toBe('하루 2회');
    expect(doc.fields.medDuration.value).toBe('7일');
  });

  it('표에서 용량 칸이 비어 있으면 옆 칸이나 아랫줄 값을 끌어오지 않는다', () => {
    const table = '복약 정보\n약품명 가상점이액 1회 용량\n투여 횟수 하루 1회 투여 기간 5일\n위와 같이 진단합니다.';
    const doc = structureRows(rowsFromText(table));
    expect(doc.fields.medName.value).toBe('가상점이액');
    expect(doc.fields.medDose.value).toBe('');
    expect(doc.fields.medDose.evidenceRows).toHaveLength(1); // 빈 칸의 위치는 남긴다
    expect(doc.fields.medFrequency.value).toBe('하루 1회');
    expect(checkMedication(doc).canSchedule).toBe(false);
  });

  it('제목 없이 콜론도 없는 줄은 복약 정보로 읽지 않는다', () => {
    const doc = structureRows(rowsFromText('병명: 외이염\n투여 횟수 하루 2회 투여 기간 7일'));
    expect(doc.fields.medFrequency.value).toBe('');
  });

  it('소견 문장 속의 "기간", "용량" 같은 낱말을 복약 정보로 착각하지 않는다', () => {
    const doc = structureRows(rowsFromText('병명: 외이염\n예후 소견: 투약 기간 동안 경과를 관찰하고\n용량 조절이 필요하면 재진할 것.'));
    expect(doc.fields.medDuration.value).toBe('');
    expect(doc.fields.medDose.value).toBe('');
    expect(doc.fields.prognosis.value).toContain('투약 기간 동안');
  });
});

describe('P1 답변에 날짜와 원문 근거 표시', () => {
  const records = [record('r1', '2026-11-28', DIAGNOSIS), record('r2', '2026-10-02', FULL_MED), record('r3', '2026-09-10', NO_DOSE)];

  it('답마다 기록 날짜와 원문 줄을 붙인다', () => {
    const answer = answerFromRecords('마지막 진단명이 뭐였지?', records);
    expect(answer.kind).toBe('found');
    expect(answer.groups).toHaveLength(1);
    const [group] = answer.groups;
    expect(group.visitDate).toBe('2026-11-28');
    const item = group.items.find((i) => i.fieldKey === 'diseaseName')!;
    expect(item.value).toBe('슬개골 내측 탈구');
    expect(item.evidence).toEqual(['병명: 슬개골 내측 탈구']);
  });

  it('미확인 항목은 지어내지 않고 미확인으로 답한다', () => {
    const answer = answerFromRecords('약 용량이 어떻게 돼?', [records[2]]);
    const dose = answer.groups[0].items.find((i) => i.fieldKey === 'medDose')!;
    expect(dose.value).toBe('');
    const onlyDiagnosis = answerFromRecords('약 용량이 어떻게 돼?', [records[0]]);
    expect(onlyDiagnosis.kind).toBe('unconfirmed');
  });

  it('기록에 없는 내용은 답하지 않는다', () => {
    expect(answerFromRecords('백신 접종 내역', records).kind).toBe('none');
    expect(answerFromRecords('마지막 진단명', []).kind).toBe('none');
  });

  it('항목을 알 수 없는 질문은 낱말을 기록에서 찾는다 (조사가 붙어도)', () => {
    const answer = answerFromRecords('슬개골이 있었나', records);
    expect(answer.kind).toBe('found');
    expect(answer.groups.map((g) => g.recordId)).toEqual(['r1']);
  });

  it('판단을 구하는 질문에는 수의사 확인을 안내한다', () => {
    expect(answerFromRecords('약을 더 먹여도 괜찮아?', records).needsVet).toBe(true);
    expect(answerFromRecords('언제 진단받았지?', records).needsVet).toBe(false);
  });

  it("'예약' 같은 낱말을 복약 질문으로 착각하지 않는다", () => {
    expect(answerFromRecords('예약 내역', records).kind).toBe('none');
  });
});

// Claude 연결 기능의 안전장치 테스트 (실제 Claude 호출 없이, 답을 다루는 부분만 확인한다)
import { describe, expect, it } from 'vitest';
import { parseJsonReply } from '../src/lib/ai/client';
import { buildGuidePrompt, looksLikeDosing, toCareGuide } from '../src/lib/ai/careGuide';
import { mergeReading } from '../src/lib/ai/readDocument';
import { rowsFromText } from '../src/lib/reader/layout';
import { structureRows } from '../src/lib/structurer/ruleBased';
import type { HealthRecord, Pet } from '../src/types';

const TEXT = `진단서
성명 김보호
주소 서울특별시 가상구 예제로 12
종류 개 품종 말티즈
동물명 두부 성별 수컷 (중성화)
연령 5세 모색 흰색
병명 슬개골 내측 탈구 (좌측, 2기)
진단 연월일 2026년 11월 28일
예후 소견 체중 관리를 병행하면 경과는 양호할 것으로 판단됨.
복약 정보
약품명 가상정 1회 용량
투여 횟수 하루 2회 투여 기간 7일간
위와 같이 진단합니다.
동물병원 명칭: 가상동물병원
수의사 성명: 박수의 (인)`;

const rows = rowsFromText(TEXT);
const record: HealthRecord = {
  id: 'r1',
  petId: 'pet-dubu',
  title: '두부 11월 진단서',
  visitDate: '2026-11-28',
  confirmedAt: '2026-11-28T00:00:00.000Z',
  doc: structureRows(rows),
  raw: { source: 'text', engine: 't', pages: [], rows },
};
const pet: Pet = { id: 'pet-dubu', name: '두부', species: 'dog', emoji: '🐶' };

describe('Claude 답 읽기', () => {
  it('앞뒤에 글이 붙거나 코드 블록에 싸여 있어도 JSON을 꺼낸다', () => {
    expect(parseJsonReply('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonReply('결과입니다.\n{"a":[1,2]}')).toEqual({ a: [1, 2] });
    expect(() => parseJsonReply('죄송하지만 답할 수 없어요')).toThrow();
  });
});

describe('관리 가이드', () => {
  it('Claude에 보호자·병원·수의사 정보를 보내지 않는다', () => {
    const prompt = buildGuidePrompt(record, pet);
    expect(prompt).toContain('말티즈');
    expect(prompt).toContain('슬개골 내측 탈구');
    for (const secret of ['김보호', '예제로 12', '가상동물병원', '박수의']) expect(prompt).not.toContain(secret);
  });

  it('미확인 항목을 Claude에 알려 지어내지 않게 한다', () => {
    const prompt = buildGuidePrompt(record, pet);
    expect(prompt).toMatch(/확인되지 않은 항목: .*1회 용량/);
  });

  it('투약 수치가 들어간 항목은 버린다', () => {
    expect(looksLikeDosing('하루 2정씩 먹이세요')).toBe(true);
    expect(looksLikeDosing('5mg으로 늘려 보세요')).toBe(true);
    expect(looksLikeDosing('산책은 10분 정도로 짧게')).toBe(false);
    expect(looksLikeDosing('2주 뒤 재진 때 물어보세요')).toBe(false);
    const guide = toCareGuide(
      {
        dos: [{ title: '미끄럼 방지 매트 깔기', detail: '바닥이 미끄러우면 무릎에 부담이 가요.' }, { title: '약 늘리기', detail: '아파 보이면 1정 더 주세요.' }],
        donts: [{ title: '높은 곳에서 뛰어내리기', detail: '' }],
        warningSigns: 'not an array',
        emergencySigns: ['숨쉬기 힘들어해요', 3],
        vetQuestions: ['1회 용량이 얼마인지'],
      },
      record,
      pet,
      'test-model',
    );
    expect(guide.dos.map((d) => d.title)).toEqual(['미끄럼 방지 매트 깔기']);
    expect(guide.donts).toHaveLength(1);
    expect(guide.warningSigns).toEqual([]);
    expect(guide.emergencySigns).toEqual(['숨쉬기 힘들어해요']);
    expect(guide.model).toBe('test-model');
  });

  it('쓸 내용이 없는 답은 저장하지 않는다', () => {
    expect(() => toCareGuide({}, record, pet, 'm')).toThrow();
  });
});

describe('Claude로 다시 읽기', () => {
  const current = record.doc.fields;

  it('글자 인식 결과에서 확인되는 값은 그대로 받아들인다', () => {
    const { fields, changed } = mergeReading({ fields: { diseaseName: { value: '슬개골 내측 탈구 (좌측, 2기)', rows: [6] } } }, record.raw, current);
    expect(fields.diseaseName.aiRead).toBe(true);
    expect(fields.diseaseName.lowConfidence).toBe(false);
    expect(changed).toEqual([]);
  });

  it('글자 인식 결과에 없는 값은 원문 대조 대상으로 표시한다', () => {
    const { fields, changed } = mergeReading({ fields: { medDose: { value: '1정', rows: [10] } } }, record.raw, current);
    expect(fields.medDose.value).toBe('1정');
    expect(fields.medDose.lowConfidence).toBe(true);
    expect(fields.medDose.evidenceRows).toEqual([10]);
    expect(changed).toEqual(['medDose']);
  });

  it('Claude가 비워 둔 항목을 지우지 않고, 보호자가 고친 값은 건드리지 않는다', () => {
    const edited = { ...current, breed: { ...current.breed, value: '몰티즈', status: 'edited' as const } };
    const { fields, changed } = mergeReading({ fields: { breed: { value: '말티즈', rows: [3] }, medDose: { value: '', rows: [] } } }, record.raw, edited);
    expect(fields.breed.value).toBe('몰티즈');
    expect(fields.medDose.value).toBe('');
    expect(changed).toEqual([]);
  });

  it('잘못된 줄 번호와 값 없음 표현을 걸러 낸다', () => {
    const { fields } = mergeReading({ fields: { onsetDate: { value: '미상', rows: [999] }, diagnosisDate: { value: '2026년 11월 28일', rows: [7, 999, -1] } } }, record.raw, current);
    expect(fields.onsetDate.value).toBe('');
    expect(fields.diagnosisDate.value).toBe('2026-11-28');
    expect(fields.diagnosisDate.evidenceRows).toEqual([7]);
  });
});

describe('Claude가 읽은 줄 목록', () => {
  it('줄 목록을 받아 기존 정리 규칙으로 항목을 나눈다', async () => {
    const { linesFromReply } = await import('../src/lib/reader/claudeReader');
    const lines = linesFromReply({ lines: ['진 단 서', '종류 개 품종 말티즈', '병명  외이염 (우측)', '', 3, '복약 정보', '약품명 가상점이액 1회 용량', '투여 횟수 하루 1회 투여 기간 5일 동안'] });
    expect(lines).toHaveLength(6);
    const doc = structureRows(rowsFromText(lines.join('\n')));
    expect(doc.fields.diseaseName.value).toBe('외이염 (우측)');
    expect(doc.fields.medName.value).toBe('가상점이액');
    expect(doc.fields.medDose.value).toBe('');
    expect(doc.fields.medDuration.value).toBe('5일 동안');
    expect(linesFromReply('엉뚱한 답')).toEqual([]);
  });
});

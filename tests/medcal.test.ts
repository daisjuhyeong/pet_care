import { describe, expect, it } from 'vitest';
import { buildMedPrompt, toMedAnswer } from '../src/lib/ai/medQuestion';
import { addDays, doseKey, durationDays, slotLabels, timesPerDay } from '../src/lib/medication';
import { rowsFromText } from '../src/lib/reader/layout';
import { structureRows } from '../src/lib/structurer/ruleBased';
import { buildHeadline, buildSummary } from '../src/lib/summary';
import type { HealthRecord, Pet, RawDocument } from '../src/types';

const MEDGUIDE = `복 약 안 내 문
(복약지도서) 약을 먹이기 전에 읽어 주세요
동물의 표시 종류 개 품종 말티즈
동물명 두부 연령 5세
병명 슬개골 내측 탈구 (좌측, 2기)
조제 연월일 2026년 12월 1일
복약 정보
약품명 가상보조정 1회 용량 1정
복용 횟수 하루 1회 복용 기간 5일 동안
주의사항 저녁 식사 뒤에 먹여 주세요.
동물병원 명칭: 가상동물병원`;

const raw = (text: string): RawDocument => ({ source: 'text', fileName: 'medguide.txt', engine: 'test', pages: [], rows: rowsFromText(text) });
const pet: Pet = { id: 'pet-dubu', name: '두부', species: 'dog', emoji: '🐶' };

describe('복약안내문', () => {
  const doc = structureRows(rowsFromText(MEDGUIDE));

  it('복약안내문으로 알아보고 복약 정보와 조제일을 옮긴다', () => {
    expect(doc.docType).toBe('medguide');
    expect(doc.fields.medName.value).toBe('가상보조정');
    expect(doc.fields.medDose.value).toBe('1정');
    expect(doc.fields.medFrequency.value).toBe('하루 1회');
    expect(doc.fields.medDuration.value).toBe('5일 동안');
    expect(doc.fields.diagnosisDate.value).toBe('2026-12-01');
  });

  it('진단을 받았다고 쓰지 않고, 진단서에만 있는 항목을 빠졌다고 하지 않는다', () => {
    expect(buildHeadline(doc, '두부')).toContain('복약 안내를 받았어요');
    const missing = buildSummary(doc, '두부').missing.map((m) => m.fieldKey);
    expect(missing).not.toContain('prognosis');
    expect(missing).not.toContain('onsetDate');
  });
});

describe('복약 달력 계산', () => {
  it('문서에 적힌 글에서 하루 횟수와 기간을 읽는다', () => {
    expect(timesPerDay('하루 2회')).toBe(2);
    expect(timesPerDay('1일 3회 식후')).toBe(3);
    expect(timesPerDay('하루 두 번')).toBe(2);
    expect(timesPerDay('필요할 때')).toBe(1);
    expect(durationDays('7일간')).toBe(7);
    expect(durationDays('5일 동안')).toBe(5);
    expect(durationDays('2주')).toBe(14);
    expect(durationDays('')).toBeNull();
  });

  it('회차 이름과 날짜 계산', () => {
    expect(slotLabels(2)).toEqual(['아침', '저녁']);
    expect(slotLabels(1)).toHaveLength(1);
    expect(addDays('2026-11-28', 6)).toBe('2026-12-04');
    expect(doseKey('2026-12-03', 2)).toBe('2026-12-03#2');
  });
});

describe('먹일 때 궁금한 점', () => {
  const record = { id: 'r', petId: pet.id, title: 't', visitDate: '2026-12-01', confirmedAt: '', doc: structureRows(rowsFromText(MEDGUIDE)), raw: raw(MEDGUIDE) } as HealthRecord;

  it('보호자·병원 정보는 보내지 않고 약 이름과 주의사항만 보낸다', () => {
    const prompt = buildMedPrompt(record, pet, '간식이나 사료와 같이 먹여도 되나요?');
    expect(prompt).toContain('가상보조정');
    expect(prompt).toContain('저녁 식사 뒤에');
    expect(prompt).not.toContain('가상동물병원');
    expect(prompt).not.toContain('1정');
  });

  it('투약 수치가 들어간 답은 버린다', () => {
    const answer = toMedAnswer(
      { summary: '사료와 함께 줘도 괜찮은 경우가 많아요.', ok: [{ title: '사료에 섞기', detail: '평소 먹던 사료에 섞어 주세요.' }, { title: '양 늘리기', detail: '하루 2정으로 늘려도 돼요.' }], avoid: [{ title: '포도', detail: '개에게 위험해요.' }], askVet: ['빈속에 줘도 되는지'] },
      '질문',
      'claude-sonnet-5-5',
    );
    expect(answer.ok.map((i) => i.title)).toEqual(['사료에 섞기']);
    expect(answer.avoid).toHaveLength(1);
    expect(answer.askVet).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { rowsFromText } from '../src/lib/reader/layout';
import { josa } from '../src/lib/korean';
import { fromRemoteResult, verifyAgainstSource } from '../src/lib/structurer/llm';
import { findIsoDate, isEmptyValue, normalizeDate } from '../src/lib/structurer/normalize';
import { structureRows } from '../src/lib/structurer/ruleBased';
import { buildSummary, defaultTitle } from '../src/lib/summary';

// OCR이 표 서식을 읽었을 때 나오는 모양 (라벨과 값이 한 줄에, 콜론 없이)
const FORM_TEXT = `
예제 문서 · 가상 데이터
진 단 서
성명 김보호
동물 소유자
주소 서울특별시 가상구 예제로 12
사육장소 위 주소와 같음
종류 개 품종 말티즈
동물명 두부 성별 수컷 (중성화)
동물의 표시
연령 5세 모색 흰색
특징 없음
병명 슬개골 내측 탈구 (좌측, 2기)
발병 연월일 년 월 일
진단 연월일 2026년 11월 28일
예후 소견 체중 관리를 병행하면 경과는 양호할 것으로 판단됨.
통증 반응이 보이면 재진이 필요함.
그 밖의 사항 2주 후 재진 권장
위와 같이 진단합니다.
2026년 11월 28일
동물병원 명칭: 가상동물병원
주소: 서울특별시 가상구 시연로 34
전화번호. 02-000-0000
면허번호: 제 00000 호
수의사 성명: 박수의 (인)
`;

const parse = (text: string) => structureRows(rowsFromText(text));

describe('규칙 기반 정리기', () => {
  const doc = parse(FORM_TEXT);
  const value = (key: keyof typeof doc.fields) => doc.fields[key].value;

  it('문서 종류를 알아본다', () => {
    expect(doc.docType).toBe('diagnosis');
  });

  it('한 줄에 여러 항목이 있어도 나눠 읽는다', () => {
    expect(value('species')).toBe('개');
    expect(value('breed')).toBe('말티즈');
    expect(value('petName')).toBe('두부');
    expect(value('sex')).toBe('수컷 (중성화)');
    expect(value('age')).toBe('5세');
    expect(value('coatColor')).toBe('흰색');
    expect(value('features')).toBe('없음');
  });

  it('진단 내용을 읽고 날짜 형식을 통일한다', () => {
    expect(value('diseaseName')).toBe('슬개골 내측 탈구 (좌측, 2기)');
    expect(value('diagnosisDate')).toBe('2026-11-28');
    expect(value('notes')).toBe('2주 후 재진 권장');
  });

  it('여러 줄에 걸친 소견을 이어 붙인다', () => {
    expect(value('prognosis')).toBe('체중 관리를 병행하면 경과는 양호할 것으로 판단됨. 통증 반응이 보이면 재진이 필요함.');
    expect(doc.fields.prognosis.evidenceRows).toHaveLength(2);
  });

  it('같은 라벨(주소·성명)을 문서 구역에 따라 구분한다', () => {
    expect(value('ownerName')).toBe('김보호');
    expect(value('ownerAddress')).toBe('서울특별시 가상구 예제로 12');
    expect(value('hospitalAddress')).toBe('서울특별시 가상구 시연로 34');
    expect(value('vetName')).toBe('박수의');
    expect(value('hospitalName')).toBe('가상동물병원');
    expect(value('hospitalPhone')).toBe('02-000-0000');
    expect(value('licenseNo')).toBe('00000');
  });

  it('값 안에 든 낱말을 라벨로 착각하지 않는다', () => {
    expect(value('housingPlace')).toBe('위 주소와 같음');
  });

  it('비어 있는 칸은 채우지 않고 미확인으로 두되, 근거 줄은 남긴다', () => {
    expect(doc.fields.onsetDate.status).toBe('unconfirmed');
    expect(value('onsetDate')).toBe('');
    expect(doc.fields.onsetDate.evidenceRows).toHaveLength(1);
  });

  it('모든 값에 근거 줄이 있다', () => {
    for (const field of Object.values(doc.fields)) {
      if (field.value) expect(field.evidenceRows.length).toBeGreaterThan(0);
    }
  });

  it('띄워 쓴 라벨과 콜론 서식도 읽는다', () => {
    const d = parse('진  단  서\n병    명 : 외이염\n진 단 일: 2026.11.03\n환자명: 콩이\n예후: 판독 불가');
    expect(d.fields.diseaseName.value).toBe('외이염');
    expect(d.fields.diagnosisDate.value).toBe('2026-11-03');
    expect(d.fields.petName.value).toBe('콩이');
    expect(d.fields.prognosis.status).toBe('unconfirmed');
    expect(d.fields.prognosis.rawText).toBe('판독 불가');
  });

  it('법정 서식(별지 제4호의2)의 라벨과 맺음말도 읽는다', () => {
    const d = parse(`■ 수의사법 시행규칙 [별지 제4호의2서식]
진단서
동물 소유자 (관리인) 성명 김보호
주소 서울특별시 가상구 예제로 12
종류 고양이 품종 코리안 쇼트헤어
동물명 콩이 성별 암컷 (중성화)
병명 만성 신장 질환
발병 연월일 (임신 연월일) 미상
진단 연월일 2026. 09. 12
예후 소견 정기적인 혈액 검사로 경과를 확인해야 함.
그 밖의 사항 3개월마다 혈액 검사 권장
복약 정보
약품명 가상캡슐 1회 용량
투여 횟수 하루 1회 투여 기간 계속 투여
「수의사법」 제12조 및 같은 법 시행규칙 제9조에 따라 위와 같이 증명합니다.
2026년 9월 12일
동물병원 명칭 가상동물병원
동물병원 주소: 서울특별시 가상구 시연로 34
수의사 면허번호: 제 00000 호 수의사 성명 박수의`);
    expect(d.docType).toBe('diagnosis');
    expect(d.fields.onsetDate.value).toBe('');
    expect(d.fields.onsetDate.rawText).toBe('미상');
    expect(d.fields.diagnosisDate.value).toBe('2026-09-12');
    expect(d.fields.notes.value).toBe('3개월마다 혈액 검사 권장');
    expect(d.fields.medName.value).toBe('가상캡슐');
    expect(d.fields.medDose.value).toBe('');
    expect(d.fields.medDuration.value).toBe('계속 투여');
    expect(d.fields.ownerAddress.value).toBe('서울특별시 가상구 예제로 12');
    expect(d.fields.hospitalName.value).toBe('가상동물병원');
    expect(d.fields.hospitalAddress.value).toBe('서울특별시 가상구 시연로 34');
    expect(d.fields.licenseNo.value).toBe('00000');
    expect(d.fields.vetName.value).toBe('박수의');
  });

  it('문서에 없는 항목은 만들어 내지 않는다', () => {
    const d = parse('오늘 병원에 다녀왔다. 수의사 선생님이 괜찮다고 하셨다.');
    expect(Object.values(d.fields).every((f) => f.value === '')).toBe(true);
    expect(d.docType).toBe('unknown');
  });
});

describe('요약', () => {
  it('문서 값으로만 한 줄 요약을 만든다', () => {
    const doc = parse(FORM_TEXT);
    const summary = buildSummary(doc, '두부');
    expect(summary.headline).toBe('두부는 2026-11-28에 가상동물병원에서 「슬개골 내측 탈구 (좌측, 2기)」 진단을 받았어요.');
    expect(summary.missing.map((m) => m.fieldKey)).toEqual(['onsetDate']);
    expect(defaultTitle(doc, '두부')).toBe('두부 11월 진단서');
  });

  it('병명이 없으면 없다고 말한다', () => {
    const summary = buildSummary(parse('동물명: 콩이'), '콩이');
    expect(summary.headline).toContain('병명을 아직 확인하지 못했어요');
  });
});

describe('보조 함수', () => {
  it('날짜', () => {
    expect(normalizeDate('2026년 1월 5일')).toBe('2026-01-05');
    expect(normalizeDate('2026. 11. 28.')).toBe('2026-11-28');
    expect(normalizeDate('2026년 11월 20일경')).toBe('2026년 11월 20일경'); // 덧붙은 말이 있으면 원문 유지
    expect(findIsoDate('2026년 11월 20일경')).toBe('2026-11-20');
    expect(normalizeDate('2026년 13월 40일')).toBe('2026년 13월 40일');
  });

  it('값 없음 표현', () => {
    for (const v of ['', '-', '미상', '판독 불가', '년 월 일', '제 호', '(인)']) expect(isEmptyValue(v)).toBe(true);
    for (const v of ['없음', '외이염', '5세']) expect(isEmptyValue(v)).toBe(false);
  });

  it('조사', () => {
    expect(josa('두부', '은/는')).toBe('는');
    expect(josa('콩이', '이/가')).toBe('가');
    expect(josa('초코볼', '으로/로')).toBe('로');
    expect(josa('봄', '으로/로')).toBe('으로');
  });

  it('모델이 낸 값은 원문에 있을 때만 받아들인다', () => {
    const raw = { source: 'text' as const, engine: 't', pages: [], rows: rowsFromText('병명: 외이염\n진단 연월일: 2026년 11월 3일') };
    expect(verifyAgainstSource('외이염', [0], raw.rows)).toBe(true);
    expect(verifyAgainstSource('2026-11-03', [1], raw.rows)).toBe(false); // 형식을 바꾼 값은 원문과 다르므로 서버가 원문 표기로 줘야 한다
    const doc = fromRemoteResult(
      { docType: 'diagnosis', fields: { diseaseName: { value: '외이염', rows: [0] }, prognosis: { value: '2주 내 완치 예상', rows: [0] } } },
      raw,
      'llm',
    );
    expect(doc.fields.diseaseName.value).toBe('외이염');
    expect(doc.fields.prognosis.value).toBe(''); // 원문에 없는 문장은 버린다
  });
});

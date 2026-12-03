// (아직 연결되지 않음) 언어 모델 기반 정리기를 붙일 자리.
//
// 규칙 기반 정리기는 서식이 조금만 달라져도 놓치는 항목이 생긴다.
// 다양한 병원 양식을 다루려면 "원문 줄 목록 → 항목별 값 + 근거 줄 번호"를 돌려주는
// 서버(API 키를 숨기는 프록시)를 두고 이 어댑터로 연결한다.
//
//   VITE_STRUCTURER_ENDPOINT=https://… 를 설정하면 이 정리기가 선택된다 (structurer/index.ts).
//
// 서버 응답 형식:
//   { "docType": "diagnosis", "fields": { "diseaseName": { "value": "…", "rows": [7] }, … } }
//
// 어떤 모델을 쓰든 아래 verifyAgainstSource 를 반드시 거친다:
// 모델이 낸 값이 근거 줄에 실제로 적혀 있지 않으면 버리고 '미확인'으로 둔다.
// (진단·처방을 새로 만들어 내지 않는다는 서비스 원칙을 코드로 강제하는 부분)

import type { FieldKey, RawDocument, Row, StructuredDoc } from '../../types';
import { emptyDoc, structureRaw } from './ruleBased';
import { FIELDS } from './schema';

interface RemoteField {
  value?: string;
  rows?: number[];
}

interface RemoteResult {
  docType?: StructuredDoc['docType'];
  fields?: Partial<Record<FieldKey, RemoteField>>;
}

const squash = (s: string) => s.replace(/[\s:：|│.,()\-–—년월일/]/g, '');

/** 값이 근거 줄에 실제로 들어 있는지 (띄어쓰기·날짜 구분 기호 차이는 허용) */
export function verifyAgainstSource(value: string, evidenceRows: number[], rows: Row[]): boolean {
  const needle = squash(value);
  if (!needle) return false;
  const haystack = squash(
    evidenceRows
      .map((i) => rows[i]?.text ?? '')
      .join(' '),
  );
  return haystack.includes(needle);
}

export function fromRemoteResult(result: RemoteResult, raw: RawDocument, name: string): StructuredDoc {
  const doc = emptyDoc(name);
  doc.docType = result.docType ?? 'unknown';
  for (const f of FIELDS) {
    const item = result.fields?.[f.key];
    const value = item?.value?.trim() ?? '';
    const rows = (item?.rows ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < raw.rows.length);
    if (value && rows.length && verifyAgainstSource(value, rows, raw.rows)) {
      doc.fields[f.key] = { value, status: 'extracted', evidenceRows: rows };
    }
  }
  return doc;
}

export async function structureWithEndpoint(endpoint: string, raw: RawDocument): Promise<StructuredDoc> {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: raw.rows.map((r) => ({ index: r.index, text: r.text })),
        fields: FIELDS.map((f) => ({ key: f.key, label: f.label, kind: f.kind })),
      }),
    });
    if (!response.ok) throw new Error(`정리 서버 응답 오류 (${response.status})`);
    return fromRemoteResult((await response.json()) as RemoteResult, raw, 'llm');
  } catch (error) {
    // 서버를 쓸 수 없으면 규칙 기반 결과로 대신한다
    console.warn('[structurer] 서버 정리 실패, 규칙 기반으로 대체합니다.', error);
    return structureRaw(raw);
  }
}

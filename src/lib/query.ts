// 기록 조회 (P1: 답변에 날짜와 원문 근거 표시).
//
// 생성형 상담이 아니다. 질문에서 어떤 항목을 묻는지 낱말로 알아내고,
// 저장한 기록의 값을 그대로 꺼내 "기록 날짜 + 원문 줄"과 함께 돌려준다.
//  - 기록에 없는 내용은 답하지 않는다 (kind: 'none').
//  - 기록에 미확인으로 남은 항목은 미확인이라고 답한다. 값을 지어내지 않는다.
//  - 판단을 구하는 질문(먹여도 되나, 괜찮은가 …)에는 기록만 보여 주고 수의사 확인을 안내한다.

import type { FieldKey, HealthRecord } from '../types';
import { FIELD_BY_KEY, FIELDS } from './structurer/schema';

export interface AnswerItem {
  /** 원문 줄에서만 찾은 경우에는 없음 */
  fieldKey?: FieldKey;
  label: string;
  /** 빈 문자열이면 기록에 미확인으로 남아 있는 항목 */
  value: string;
  /** 이 값의 근거가 된 원문 줄 */
  evidence: string[];
  /** 보호자가 직접 입력하거나 고친 값 */
  edited: boolean;
}

export interface AnswerGroup {
  recordId: string;
  recordTitle: string;
  /** 기록 날짜 (YYYY-MM-DD) */
  visitDate: string;
  /** 원문 출처 (파일 이름 또는 입력 방법) */
  source: string;
  items: AnswerItem[];
}

export interface Answer {
  /** found: 기록에서 찾음 / unconfirmed: 관련 항목이 모두 미확인 / none: 기록에 없음 */
  kind: 'found' | 'unconfirmed' | 'none';
  message: string;
  groups: AnswerGroup[];
  /** 진단·처방 판단을 구하는 질문이라 수의사 확인 안내가 필요한 경우 */
  needsVet: boolean;
}

const TOPICS: { keys: FieldKey[]; words: string[]; pattern?: RegExp }[] = [
  {
    keys: ['medName', 'medDose', 'medFrequency', 'medDuration'],
    words: ['복약', '복용', '용량', '투여', '투약', '처방', '먹'],
    // '약' 한 글자는 '예약', '요약' 같은 낱말에도 들어 있어 낱말 첫머리에 올 때만 본다
    pattern: /(^|\s)약(?=$|\s|[이은을도의명])/,
  },
  { keys: ['diseaseName'], words: ['병명', '진단명', '진단', '질환', '무슨 병', '어떤 병', '어디가 아'] },
  { keys: ['diagnosisDate'], words: ['언제', '진단일', '진료일', '날짜', '며칠'] },
  { keys: ['onsetDate'], words: ['발병', '언제부터', '증상이 시작'] },
  { keys: ['prognosis'], words: ['예후', '소견', '경과'] },
  { keys: ['notes'], words: ['재진', '주의', '안내', '그 밖', '기타'] },
  { keys: ['hospitalName', 'hospitalPhone', 'hospitalAddress'], words: ['병원', '전화', '연락처'] },
  { keys: ['vetName'], words: ['수의사', '선생님', '원장'] },
];

const LATEST_WORDS = ['마지막', '최근', '이번', '지난번'];
const ADVICE_WORDS = ['해도 돼', '해도 되', '먹여도', '줘도', '괜찮', '어떻게 해', '해야 해', '해야 하', '늘려', '줄여', '끊어', '대신', '치료법', '나을까', '위험'];
const STOP_WORDS = new Set(['뭐', '뭐였지', '뭐야', '알려줘', '보여줘', '있어', '있나', '어디', '어떤', '무슨', '기록', '내용', '대해', '관련']);

const squash = (s: string) => s.replace(/\s+/g, '');

/** 질문 낱말이 글 안에 있는지. 조사가 붙은 낱말("슬개골이")도 찾도록 앞부분부터 줄여 가며 본다 */
function tokenHits(token: string, text: string): boolean {
  for (let len = token.length; len >= 2; len -= 1) {
    if (text.includes(token.slice(0, len))) return true;
  }
  return false;
}

function toItem(record: HealthRecord, key: FieldKey): AnswerItem {
  const field = record.doc.fields[key];
  return {
    fieldKey: key,
    label: FIELD_BY_KEY[key].label,
    value: field.value.trim(),
    evidence: field.evidenceRows.map((i) => record.raw.rows[i]?.text).filter((t): t is string => !!t),
    edited: field.status === 'edited',
  };
}

function toGroup(record: HealthRecord, items: AnswerItem[]): AnswerGroup {
  return {
    recordId: record.id,
    recordTitle: record.title,
    visitDate: record.visitDate,
    source: record.raw.fileName ?? record.raw.engine,
    items,
  };
}

/**
 * @param records 한 반려동물의 기록 (다른 아이의 기록이 섞이지 않도록 호출하는 쪽에서 걸러서 넘긴다)
 */
export function answerFromRecords(question: string, records: HealthRecord[]): Answer {
  const q = question.trim();
  const needsVet = ADVICE_WORDS.some((w) => squash(q).includes(squash(w)));
  const none = (message: string): Answer => ({ kind: 'none', message, groups: [], needsVet });

  if (!q) return none('찾고 싶은 내용을 적어 주세요.');
  if (records.length === 0) return none('저장한 기록이 아직 없어요. 기록을 먼저 추가해 주세요.');

  const sorted = [...records].sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  const scope = LATEST_WORDS.some((w) => q.includes(w)) ? sorted.slice(0, 1) : sorted;

  // 1) 질문이 가리키는 항목
  const keys = new Set<FieldKey>();
  for (const topic of TOPICS) {
    if (topic.pattern?.test(q) || topic.words.some((w) => squash(q).includes(squash(w)))) topic.keys.forEach((k) => keys.add(k));
  }

  if (keys.size > 0) {
    const ordered = FIELDS.map((f) => f.key).filter((k) => keys.has(k));
    const groups = scope.map((record) => toGroup(record, ordered.map((k) => toItem(record, k))));
    const withValue = groups.filter((g) => g.items.some((item) => item.value));
    if (withValue.length === 0) {
      return {
        kind: 'unconfirmed',
        message: '기록에 미확인으로 남아 있는 항목이에요. 기록에 없는 값은 답하지 않아요.',
        groups,
        needsVet,
      };
    }
    return { kind: 'found', message: `저장한 기록 ${withValue.length}건에서 찾았어요.`, groups: withValue, needsVet };
  }

  // 2) 항목을 알 수 없으면 질문의 낱말을 기록 값과 원문에서 찾는다
  const tokens = q
    .split(/[\s,.?!·]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const groups: AnswerGroup[] = [];
  for (const record of scope) {
    const items: AnswerItem[] = [];
    for (const f of FIELDS) {
      const value = record.doc.fields[f.key].value;
      if (value && tokens.some((t) => tokenHits(t, value))) items.push(toItem(record, f.key));
    }
    if (items.length === 0) {
      const rows = record.raw.rows.filter((row) => tokens.some((t) => tokenHits(t, row.text))).slice(0, 3);
      for (const row of rows) items.push({ label: '원문에서 찾은 줄', value: row.text, evidence: [row.text], edited: false });
    }
    if (items.length > 0) groups.push(toGroup(record, items));
  }
  if (groups.length === 0) return none('저장한 기록에서 찾지 못했어요. 기록에 없는 내용은 답하지 않아요.');
  return { kind: 'found', message: `저장한 기록 ${groups.length}건에서 찾았어요.`, groups, needsVet };
}

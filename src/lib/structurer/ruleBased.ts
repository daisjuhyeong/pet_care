// 규칙 기반 정리기.
// 원문 줄에서 "라벨(병명, 진단 연월일 …)"을 찾고, 라벨 뒤에 적힌 글을 그 항목의 값으로 옮긴다.
//
// 지키는 원칙
//  1. 문서에 적힌 글만 옮긴다. 없는 값은 만들지 않고 '미확인'으로 둔다.
//  2. 모든 값에 근거가 된 원문 줄 번호를 남긴다 (화면에서 원문 대조에 사용).
//  3. OCR 신뢰도가 낮은 값은 표시해서 보호자가 원문과 대조하게 한다.

import type { DocType, FieldKey, FieldValue, RawDocument, Row, StructuredDoc } from '../../types';
import { cleanValue, isEmptyValue, normalizeDate, normalizeLicense, stripSeal } from './normalize';
import { CLOSING_PATTERN, FIELD_BY_KEY, FIELDS, LABELS, MED_SECTION_ROWS, MULTILINE, type LabelDef, type Section } from './schema';

const LOW_CONFIDENCE = 65;
const MAX_CONTINUATION_ROWS = 5;

/* ───────────── 라벨 찾기 ───────────── */

interface CompiledLabel extends LabelDef {
  regex: RegExp;
  size: number;
}

function escapeRegExp(ch: string): string {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "병명" → /병\s*명/ : 서식에서 "병    명"처럼 띄워 쓴 라벨도 찾는다 */
function compile(def: LabelDef): CompiledLabel {
  const chars = [...def.alias.replace(/\s+/g, '')];
  const body = chars.map(escapeRegExp).join('\\s*');
  const regex = new RegExp(`(?<=^|[\\s|│(\\[:：·,])${body}(?=\\s|[:：.;|│)\\]]|$)`, 'g');
  return { ...def, regex, size: chars.length };
}

const COMPILED = LABELS.map(compile).sort((a, b) => b.size - a.size);

interface Hit {
  start: number;
  end: number;
  def: CompiledLabel;
  colon: boolean;
}

/**
 * @param inMedTable 복약 정보 제목 바로 아래 줄인지. 이때는 용량·횟수·기간 라벨(strict)을 확실한 라벨로 본다
 */
export function findLabels(text: string, inMedTable = false): Hit[] {
  const isWeak = (h: Hit) => !!h.def.weak && !(inMedTable && h.def.strict);
  const candidates: Hit[] = [];
  for (const def of COMPILED) {
    def.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = def.regex.exec(text)) !== null) {
      const end = m.index + m[0].length;
      candidates.push({ start: m.index, end, def, colon: /^\s*[:：.;]/.test(text.slice(end)) });
    }
  }
  // 앞에서부터, 같은 자리면 긴 라벨 우선 ("수의사 성명" > "성명")
  candidates.sort((a, b) => a.start - b.start || b.def.size - a.def.size);
  const picked: Hit[] = [];
  for (const c of candidates) {
    const last = picked[picked.length - 1];
    if (last && c.start < last.end) continue;
    picked.push(c);
  }

  // weak 라벨 걸러내기 + 긴 글 항목 뒤는 모두 값으로 취급
  const lineStart = text.search(/[^\s|│]/);
  const hasStrong = picked.some((h) => !isWeak(h));
  const valid: Hit[] = [];
  for (const h of picked) {
    const prev = valid[valid.length - 1];
    if (prev && typeof prev.def.target === 'string' && MULTILINE.includes(prev.def.target)) break;
    if (isWeak(h)) {
      const atStart = !h.def.strict && h.start === lineStart;
      const rightAfterLabel = !!prev && /^[\s|│:：]*$/.test(text.slice(prev.end, h.start));
      if (!(h.colon || atStart || rightAfterLabel || hasStrong)) continue;
    }
    valid.push(h);
  }
  return valid;
}

/* ───────────── 줄 사이 관계 ───────────── */

/** 문서의 대표 글자 높이 (줄 높이의 중앙값). 줄 간격을 판단하는 단위로 쓴다 */
function typicalHeight(rows: Row[]): number {
  const heights = rows
    .filter((r) => r.bbox)
    .map((r) => r.bbox!.y1 - r.bbox!.y0)
    .sort((x, y) => x - y);
  return heights.length ? Math.max(1, heights[Math.floor(heights.length / 2)]) : 0;
}

const centerY = (row: Row) => (row.bbox!.y0 + row.bbox!.y1) / 2;

/**
 * 두 줄이 같은 칸(문단) 안에서 이어지는 줄인지.
 * 문단 안의 줄 간격은 글자 높이의 2배 안쪽이고, 표의 다른 칸은 그보다 멀리 떨어져 있다.
 */
function isCloseBelow(upper: Row, lower: Row, unit: number): boolean {
  if (!upper.bbox || !lower.bbox || !unit) return true; // 위치 정보가 없으면(붙여넣기) 이어진다고 본다
  if (upper.page !== lower.page) return false;
  return centerY(lower) - centerY(upper) < unit * 2.3;
}

/** 글자 위치(text 인덱스)가 속한 낱말의 오른쪽 끝 x좌표 */
function xAtOffset(row: Row, offset: number): number | undefined {
  let idx = -1;
  for (let i = 0; i < row.wordStarts.length; i += 1) {
    if (row.wordStarts[i] < offset) idx = i;
  }
  return idx >= 0 ? row.words[idx].bbox?.x1 : undefined;
}

/**
 * 이어지는 줄에서 값 칸(라벨 오른쪽)에 놓인 낱말만 모은다.
 * 라벨이 여러 줄짜리 칸의 가운데 높이에 있으면, 라벨 조각이 이웃 줄 앞머리에 섞여 읽히기 때문이다.
 */
function valuePart(row: Row, minX: number | undefined): { text: string; confidence?: number } {
  const words = row.words.filter((w) => typeof minX !== 'number' || !w.bbox || w.bbox.x0 >= minX - 4);
  const scores = words.map((w) => w.confidence).filter((c): c is number => typeof c === 'number');
  return { text: words.map((w) => w.text).join(' '), confidence: scores.length ? Math.min(...scores) : undefined };
}

function spanConfidence(row: Row, start: number, end: number): number | undefined {
  const values: number[] = [];
  row.words.forEach((w, i) => {
    const s = row.wordStarts[i];
    if (s >= start && s < end && typeof w.confidence === 'number') values.push(w.confidence);
  });
  if (!values.length) return undefined;
  return Math.min(...values);
}

/* ───────────── 정리 ───────────── */

function emptyField(): FieldValue {
  return { value: '', status: 'unconfirmed', evidenceRows: [] };
}

export function emptyDoc(structurer = 'manual'): StructuredDoc {
  const fields = {} as Record<FieldKey, FieldValue>;
  for (const f of FIELDS) fields[f.key] = emptyField();
  return { docType: 'unknown', fields, structurer };
}

function detectDocType(rows: Row[], doc: StructuredDoc): DocType {
  const all = rows
    .map((r) => r.text)
    .join('')
    .replace(/\s+/g, '');
  if (all.includes('복약안내문') || all.includes('복약지도서') || all.includes('복약안내서')) return 'medguide';
  if (all.includes('처방전')) return 'prescription';
  // 제목 "진 단 서"는 크고 띄워 쓴 글씨라 잘못 읽히기 쉽다. 본문 단서도 함께 본다.
  const hasDiagnosisBody = (['diseaseName', 'prognosis', 'diagnosisDate'] as FieldKey[]).some((k) => doc.fields[k].evidenceRows.length > 0);
  if (all.includes('진단서') || CLOSING_PATTERN.test(all) || hasDiagnosisBody) return 'diagnosis';
  return 'unknown';
}

function finalize(key: FieldKey, raw: string, evidenceRows: number[], minConfidence: number | undefined): FieldValue {
  let value = cleanValue(raw);
  if (key === 'vetName') value = stripSeal(value);
  if (isEmptyValue(value)) {
    // 칸은 있지만 값이 없거나 읽을 수 없다고 적힌 경우 → 미확인. 근거 줄은 남겨 둔다.
    return { value: '', status: 'unconfirmed', evidenceRows, rawText: value || undefined };
  }
  if (FIELD_BY_KEY[key].kind === 'date') value = normalizeDate(value);
  if (key === 'licenseNo') value = normalizeLicense(value);
  const field: FieldValue = { value, status: 'extracted', evidenceRows };
  if (typeof minConfidence === 'number' && minConfidence < LOW_CONFIDENCE) field.lowConfidence = true;
  return field;
}

export function structureRows(rows: Row[]): StructuredDoc {
  const doc = emptyDoc('rule-based');

  const isClosing = rows.map((r) => CLOSING_PATTERN.test(r.text));
  // "복약 정보" 제목을 만나면 그 아래 몇 줄은 복약 정보 표로 읽는다
  let medRowsLeft = 0;
  const hitsByRow = rows.map((r, i) => {
    if (isClosing[i]) medRowsLeft = 0;
    const hits = findLabels(r.text, medRowsLeft > 0);
    if (medRowsLeft > 0) medRowsLeft -= 1;
    for (const h of hits) {
      if (h.def.enters) medRowsLeft = h.def.enters === 'medication' ? MED_SECTION_ROWS : 0;
    }
    return hits;
  });
  const claimed = rows.map((_, i) => hitsByRow[i].length > 0 || isClosing[i]);
  const filled = new Set<FieldKey>();
  let section: Section = 'top';

  const unit = typicalHeight(rows);

  const isFreeRow = (i: number) => i >= 0 && i < rows.length && !claimed[i];

  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    if (isClosing[r]) section = 'hospital';
    const hits = hitsByRow[r];

    for (let h = 0; h < hits.length; h += 1) {
      const hit = hits[h];
      if (hit.def.enters) section = hit.def.enters;
      const target = hit.def.target;
      const key = target === null ? null : typeof target === 'string' ? target : (target[section] ?? null);
      if (!key || filled.has(key)) continue;

      const valueEnd = h + 1 < hits.length ? hits[h + 1].start : row.text.length;
      const parts: string[] = [row.text.slice(hit.end, valueEnd)];
      const evidence: number[] = [r];
      let confidence = spanConfidence(row, hit.end, valueEnd);
      const mergeConfidence = (c: number | undefined) => {
        if (typeof c !== 'number') return;
        confidence = typeof confidence === 'number' ? Math.min(confidence, c) : c;
      };
      const isLast = h === hits.length - 1;

      if (MULTILINE.includes(key) && isLast) {
        const labelRight = xAtOffset(row, hit.end);
        // 라벨이 여러 줄짜리 칸의 가운데 높이에 놓인 서식: 윗줄이 값의 첫 줄일 수 있다.
        // (라벨 조각만 읽힌 줄은 건너뛰고 그 위를 본다)
        if (row.bbox && typeof labelRight === 'number') {
          for (let n = r - 1; n >= Math.max(0, r - 2); n -= 1) {
            const above = rows[n];
            if (!isFreeRow(n) || !above.bbox || !isCloseBelow(above, row, unit)) break;
            const part = valuePart(above, labelRight);
            claimed[n] = true;
            if (!part.text) continue; // 라벨 칸에만 글자가 있는 줄
            // 라벨이 두 줄로 갈라져 읽힌 경우("예후" / "소견"): 남은 라벨 조각이므로 건너뛰고 그 위를 본다
            const fragment = part.text.replace(/\s+/g, '');
            const isLabelPiece = LABELS.some((l) => l.target === key && l.alias.replace(/\s+/g, '').length > fragment.length && l.alias.replace(/\s+/g, '').includes(fragment));
            if (isLabelPiece) continue;
            if (above.bbox.x0 >= labelRight - 4) {
              parts.unshift(part.text);
              evidence.unshift(n);
              mergeConfidence(part.confidence);
            } else {
              claimed[n] = false;
            }
            break;
          }
        }
        // 아래로 이어지는 줄
        let last = row;
        for (let n = r + 1; n < rows.length && n <= r + MAX_CONTINUATION_ROWS; n += 1) {
          if (isClosing[n] || !isCloseBelow(last, rows[n], unit)) break;
          // 다른 항목의 라벨이 있는 줄에서 멈춘다. 같은 라벨의 조각이 다시 읽힌 줄은 이어지는 줄로 본다.
          const otherLabel = hitsByRow[n].some((x) => x.def.target !== hit.def.target);
          if (otherLabel) break;
          const part = valuePart(rows[n], labelRight);
          claimed[n] = true;
          last = rows[n];
          if (!part.text) continue;
          const text = hitsByRow[n].length ? part.text.slice(findLabels(part.text).at(-1)?.end ?? 0) : part.text;
          parts.push(text);
          evidence.push(n);
          mergeConfidence(part.confidence);
        }
      } else if (isLast && !cleanValue(parts[0]) && isFreeRow(r + 1) && isCloseBelow(row, rows[r + 1], unit)) {
        // 라벨 아래 줄에 값이 적힌 서식
        const part = valuePart(rows[r + 1], undefined);
        parts.push(part.text);
        evidence.push(r + 1);
        claimed[r + 1] = true;
        mergeConfidence(part.confidence);
      }

      doc.fields[key] = finalize(key, parts.join(' '), evidence, confidence);
      filled.add(key);
    }
  }

  // 병원 이름이 라벨 없이 문서 머리글·직인 옆에만 적힌 경우: 적힌 그대로 옮긴다
  if (!filled.has('hospitalName')) {
    for (const row of rows) {
      const m = row.text.match(/[가-힣A-Za-z0-9]+\s?동물\s?(?:병원|의료센터|메디컬센터)/);
      if (m) {
        doc.fields.hospitalName = finalize('hospitalName', m[0], [row.index], spanConfidence(row, 0, row.text.length));
        break;
      }
    }
  }

  doc.docType = detectDocType(rows, doc);
  return doc;
}

export function structureRaw(raw: RawDocument): StructuredDoc {
  return structureRows(raw.rows);
}

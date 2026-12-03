// 앱 전체에서 쓰는 데이터 모델.
// 처리 흐름:  파일 ──(reader)──▶ RawDocument ──(structurer)──▶ StructuredDoc ──(summary)──▶ Summary

/* ───────────── 반려동물 ───────────── */

export interface Pet {
  id: string;
  name: string;
  species: 'dog' | 'cat';
  emoji: string;
}

/* ───────────── 1단계: 문서에서 읽은 원문 ───────────── */

/** 페이지 이미지 픽셀 기준 사각형 */
export interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 문서에서 읽어낸 낱말 하나 */
export interface Word {
  text: string;
  /** OCR 신뢰도 0~100. PDF 텍스트·붙여넣기처럼 글자가 확실하면 생략 */
  confidence?: number;
  bbox?: BBox;
}

/** 같은 줄에 놓인 낱말을 왼쪽→오른쪽으로 이은 한 줄. 원문 대조의 단위 */
export interface Row {
  index: number;
  page: number;
  text: string;
  /** words[i] 가 text 안에서 시작하는 위치 */
  wordStarts: number[];
  words: Word[];
  bbox?: BBox;
}

export interface PageImage {
  /** 화면 표시·저장을 위한 축소 이미지 (data URL) */
  dataUrl: string;
  /** bbox 좌표의 기준이 되는 원본 크기 */
  width: number;
  height: number;
}

export type SourceKind = 'image' | 'pdf' | 'text' | 'manual';

export interface RawDocument {
  source: SourceKind;
  fileName?: string;
  /** 어떤 방법으로 읽었는지 (화면·기록에 표시) */
  engine: string;
  pages: PageImage[];
  rows: Row[];
}

/* ───────────── 2단계: 항목별로 정리한 문서 ───────────── */

export type FieldKey =
  | 'petName'
  | 'species'
  | 'breed'
  | 'sex'
  | 'age'
  | 'coatColor'
  | 'features'
  | 'diseaseName'
  | 'onsetDate'
  | 'diagnosisDate'
  | 'prognosis'
  | 'notes'
  | 'medName'
  | 'medDose'
  | 'medFrequency'
  | 'medDuration'
  | 'hospitalName'
  | 'hospitalAddress'
  | 'hospitalPhone'
  | 'vetName'
  | 'licenseNo'
  | 'ownerName'
  | 'ownerAddress'
  | 'housingPlace';

export type FieldGroup = 'pet' | 'diagnosis' | 'medication' | 'hospital' | 'owner';

/**
 * extracted   : 문서에서 읽은 값 (보호자 확인 전)
 * unconfirmed : 문서에서 찾지 못했거나 읽을 수 없는 값 → 비워 둔다. 임의로 채우지 않는다.
 * edited      : 보호자가 직접 고치거나 입력한 값
 */
export type FieldStatus = 'extracted' | 'unconfirmed' | 'edited';

export interface FieldValue {
  value: string;
  status: FieldStatus;
  /** 이 값의 근거가 된 원문 줄 번호 (Row.index) */
  evidenceRows: number[];
  /** OCR 신뢰도가 낮거나, Claude가 읽은 값이 글자 인식 결과에서 확인되지 않아 원문 대조가 특히 필요한 값 */
  lowConfidence?: boolean;
  /** Claude가 문서를 다시 읽어 채운 값 (lib/ai/readDocument.ts) */
  aiRead?: boolean;
  /** 원문에는 적혀 있었지만 값으로 쓸 수 없었던 표현 (예: "판독 불가") */
  rawText?: string;
}

export type DocType = 'diagnosis' | 'prescription' | 'medguide' | 'unknown';

export interface StructuredDoc {
  docType: DocType;
  fields: Record<FieldKey, FieldValue>;
  /** 어떤 정리기를 썼는지 (rule-based / llm …) */
  structurer: string;
}

/* ───────────── 저장되는 건강 기록 ───────────── */

export interface HealthRecord {
  id: string;
  petId: string;
  title: string;
  /** 진단일(없으면 저장일). 정렬·표시용 YYYY-MM-DD */
  visitDate: string;
  confirmedAt: string;
  doc: StructuredDoc;
  raw: RawDocument;
}

/* ───────────── 관리 일정 ───────────── */

/**
 * 모든 일정은 근거가 되는 기록(recordId)을 가진다.
 *  - observation : 보호자가 적은 관찰 내용(note)
 *  - medication  : 내용을 따로 저장하지 않고, 근거 기록의 복약 정보를 그대로 보여 준다.
 *                  (약 이름·용량·횟수가 모두 확인된 기록에서만 만들 수 있다 → lib/medication.ts)
 */
export interface ScheduleItem {
  id: string;
  petId: string;
  recordId: string;
  kind: 'medication' | 'observation';
  note: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** 완료 표시한 날짜들 (YYYY-MM-DD). 복약 일정은 그날 먹일 회차를 모두 표시한 날 */
  doneDates: string[];
  /** 복약 일정: 먹였다고 표시한 회차들 ("YYYY-MM-DD#1" = 그날 첫 번째) → lib/medication.ts doseKey */
  doneDoses?: string[];
  /** 복약 일정: 보호자가 올린 알약 사진 (작게 줄인 data URL) */
  photo?: string;
  createdAt: string;
}

/* ───────────── AI 관리 가이드 ───────────── */

export interface GuideItem {
  title: string;
  detail: string;
}

/** Claude가 기록을 바탕으로 만든 일반 관리 정보 (lib/ai/careGuide.ts). 기록에서 옮긴 값과 구분해 보여 준다 */
export interface CareGuide {
  recordId: string;
  createdAt: string;
  /** 답한 모델 */
  model: string;
  /** Claude에 보낸 기록 항목 */
  basis: { label: string; value: string }[];
  traits: GuideItem[];
  dos: GuideItem[];
  donts: GuideItem[];
  warningSigns: GuideItem[];
  emergencySigns: string[];
  vetQuestions: string[];
}

/** 저장 전, 확인 단계에서 다루는 초안 */
export interface Draft {
  /** 기존 기록을 수정하는 경우 그 id */
  recordId?: string;
  title: string;
  doc: StructuredDoc;
  raw: RawDocument;
}

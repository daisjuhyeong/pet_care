// 진단서 항목 정의.
// 수의사법 시행규칙의 동물 진단서 서식에 나오는 항목을 기준으로 잡았습니다.
// 복약 정보(약 이름·용량·횟수·기간)는 진단서 서식에는 없지만, 복약 일정의 근거가 되므로 함께 둡니다.
// 새 문서 종류를 지원하려면 이 파일에 항목과 라벨을 추가하면 됩니다.

import type { FieldGroup, FieldKey } from '../../types';

export interface FieldDef {
  key: FieldKey;
  label: string;
  group: FieldGroup;
  kind: 'text' | 'date' | 'longtext';
  /** 요약과 "확인이 필요한 항목"에서 우선 안내할 핵심 항목 */
  essential?: boolean;
}

export const GROUPS: { key: FieldGroup; label: string; hint?: string }[] = [
  { key: 'diagnosis', label: '진단 내용' },
  { key: 'medication', label: '복약 정보', hint: '문서에 없으면 비워 두세요. 미확인이면 복약 일정을 만들 수 없어요.' },
  { key: 'pet', label: '반려동물' },
  { key: 'hospital', label: '동물병원 · 수의사' },
  { key: 'owner', label: '보호자', hint: '개인정보는 이 기기에만 저장됩니다.' },
];

export const FIELDS: FieldDef[] = [
  { key: 'diseaseName', label: '병명', group: 'diagnosis', kind: 'text', essential: true },
  { key: 'diagnosisDate', label: '진단일', group: 'diagnosis', kind: 'date', essential: true },
  { key: 'onsetDate', label: '발병일', group: 'diagnosis', kind: 'date', essential: true },
  { key: 'prognosis', label: '예후 소견', group: 'diagnosis', kind: 'longtext', essential: true },
  { key: 'notes', label: '그 밖의 사항', group: 'diagnosis', kind: 'longtext' },

  { key: 'medName', label: '약 이름', group: 'medication', kind: 'text' },
  { key: 'medDose', label: '1회 용량', group: 'medication', kind: 'text' },
  { key: 'medFrequency', label: '투여 횟수', group: 'medication', kind: 'text' },
  { key: 'medDuration', label: '투여 기간', group: 'medication', kind: 'text' },

  { key: 'petName', label: '동물명', group: 'pet', kind: 'text', essential: true },
  { key: 'species', label: '종류', group: 'pet', kind: 'text' },
  { key: 'breed', label: '품종', group: 'pet', kind: 'text' },
  { key: 'sex', label: '성별', group: 'pet', kind: 'text' },
  { key: 'age', label: '연령', group: 'pet', kind: 'text' },
  { key: 'coatColor', label: '모색', group: 'pet', kind: 'text' },
  { key: 'features', label: '특징', group: 'pet', kind: 'text' },

  { key: 'hospitalName', label: '동물병원', group: 'hospital', kind: 'text', essential: true },
  { key: 'vetName', label: '수의사', group: 'hospital', kind: 'text' },
  { key: 'licenseNo', label: '면허번호', group: 'hospital', kind: 'text' },
  { key: 'hospitalPhone', label: '전화번호', group: 'hospital', kind: 'text' },
  { key: 'hospitalAddress', label: '병원 주소', group: 'hospital', kind: 'text' },

  { key: 'ownerName', label: '보호자 성명', group: 'owner', kind: 'text' },
  { key: 'ownerAddress', label: '보호자 주소', group: 'owner', kind: 'text' },
  { key: 'housingPlace', label: '사육 장소', group: 'owner', kind: 'text' },
];

export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<FieldKey, FieldDef>;

/* ───────────── 문서 속 라벨 → 항목 매핑 ───────────── */

export type Section = 'top' | 'owner' | 'pet' | 'body' | 'medication' | 'hospital';

export interface LabelDef {
  alias: string;
  /** 고정 항목이거나, 문서의 구역에 따라 달라지는 항목 */
  target: FieldKey | Partial<Record<Section, FieldKey>> | null;
  /** 이 라벨을 만나면 문서 구역을 바꾼다 */
  enters?: Section;
  /**
   * weak 라벨은 일상 문장에도 흔히 나오는 낱말이라
   * 줄 맨 앞에 있거나 뒤에 ':' 이 붙어 있을 때만 라벨로 인정한다.
   */
  weak?: boolean;
  /**
   * strict 라벨은 줄 맨 앞에 있다는 것만으로는 라벨로 보지 않는다 (뒤에 ':' 이 있거나 같은 줄에 확실한 라벨이 있어야 한다).
   * 복약 정보에 쓴다: 줄바꿈된 소견 문장이 "용량 조절이 …"로 시작해도 용량 값으로 읽지 않기 위해서다.
   */
  strict?: boolean;
}

export const LABELS: LabelDef[] = [
  // 구역 표시 (값은 없음)
  { alias: '동물 소유자', target: null, enters: 'owner' },
  { alias: '동물소유자', target: null, enters: 'owner' },
  { alias: '소유자', target: null, enters: 'owner', weak: true },
  { alias: '보호자', target: null, enters: 'owner', weak: true },
  { alias: '동물의 표시', target: null, enters: 'pet' },
  { alias: '동물 표시', target: null, enters: 'pet' },
  { alias: '환자 정보', target: null, enters: 'pet' },

  // 구역에 따라 뜻이 달라지는 라벨
  { alias: '성명', target: { top: 'ownerName', owner: 'ownerName', pet: 'ownerName', body: 'vetName', medication: 'vetName', hospital: 'vetName' } },
  { alias: '주소', target: { top: 'ownerAddress', owner: 'ownerAddress', pet: 'ownerAddress', body: 'hospitalAddress', medication: 'hospitalAddress', hospital: 'hospitalAddress' } },
  { alias: '보호자 성명', target: 'ownerName', enters: 'owner' },
  { alias: '보호자명', target: 'ownerName', enters: 'owner' },
  { alias: '소유자 성명', target: 'ownerName', enters: 'owner' },
  { alias: '사육 장소', target: 'housingPlace' },
  { alias: '사육장소', target: 'housingPlace' },

  // 반려동물
  { alias: '동물명', target: 'petName' },
  { alias: '동물 이름', target: 'petName' },
  { alias: '환자명', target: 'petName' },
  { alias: '이름', target: 'petName', weak: true },
  { alias: '종류', target: 'species', weak: true },
  { alias: '축종', target: 'species' },
  { alias: '품종', target: 'breed' },
  { alias: '성별', target: 'sex' },
  { alias: '연령', target: 'age' },
  { alias: '나이', target: 'age', weak: true },
  { alias: '모색', target: 'coatColor' },
  { alias: '털색', target: 'coatColor' },
  { alias: '특징', target: 'features', weak: true },

  // 진단 내용
  { alias: '병명', target: 'diseaseName', enters: 'body' },
  { alias: '진단명', target: 'diseaseName', enters: 'body' },
  { alias: '상병명', target: 'diseaseName', enters: 'body' },
  // 법정 서식(수의사법 시행규칙 별지 제4호의2)은 라벨이 "발병 연월일 (임신 연월일)" 이다
  { alias: '발병 연월일 (임신 연월일)', target: 'onsetDate', enters: 'body' },
  { alias: '발병 연월일', target: 'onsetDate', enters: 'body' },
  { alias: '발병연월일', target: 'onsetDate', enters: 'body' },
  { alias: '발병일', target: 'onsetDate', enters: 'body' },
  { alias: '진단 연월일', target: 'diagnosisDate', enters: 'body' },
  { alias: '진단연월일', target: 'diagnosisDate', enters: 'body' },
  { alias: '진단일', target: 'diagnosisDate', enters: 'body' },
  { alias: '진료일', target: 'diagnosisDate', enters: 'body' },
  // 복약안내문(복약지도서)은 진단일 대신 약을 지은 날이 적혀 있다
  { alias: '조제 연월일', target: 'diagnosisDate', enters: 'body' },
  { alias: '조제연월일', target: 'diagnosisDate', enters: 'body' },
  { alias: '조제일', target: 'diagnosisDate', enters: 'body' },
  { alias: '예후 소견', target: 'prognosis', enters: 'body' },
  { alias: '예후소견', target: 'prognosis', enters: 'body' },
  { alias: '예후', target: 'prognosis', enters: 'body', weak: true },
  { alias: '그 밖의 사항', target: 'notes', enters: 'body' },
  { alias: '그밖의 사항', target: 'notes', enters: 'body' },
  { alias: '기타 사항', target: 'notes', enters: 'body' },
  { alias: '기타사항', target: 'notes', enters: 'body' },
  { alias: '주의사항', target: 'notes', enters: 'body' },
  { alias: '비고', target: 'notes', enters: 'body', weak: true },

  // 복약 정보. 용량·횟수·기간은 소견 문장 안에도 나오는 낱말이라 weak + strict 로 둔다.
  // 단, "복약 정보" 같은 제목 바로 아래 몇 줄(표)에서는 확실한 라벨로 본다 (MED_SECTION_ROWS).
  { alias: '복약 정보', target: null, enters: 'medication' },
  { alias: '투약 정보', target: null, enters: 'medication' },
  { alias: '처방 내역', target: null, enters: 'medication' },
  { alias: '처방 정보', target: null, enters: 'medication' },
  { alias: '약품명', target: 'medName' },
  { alias: '약 이름', target: 'medName' },
  { alias: '약물명', target: 'medName' },
  { alias: '처방약', target: 'medName', weak: true, strict: true },
  { alias: '1회 투여량', target: 'medDose', weak: true, strict: true },
  { alias: '1회 투약량', target: 'medDose', weak: true, strict: true },
  { alias: '1회 용량', target: 'medDose', weak: true, strict: true },
  { alias: '투여량', target: 'medDose', weak: true, strict: true },
  { alias: '투약량', target: 'medDose', weak: true, strict: true },
  { alias: '용량', target: 'medDose', weak: true, strict: true },
  { alias: '1일 투여 횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '1일 투약 횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '투여 횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '투약 횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '복용 횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '횟수', target: 'medFrequency', weak: true, strict: true },
  { alias: '총 투약 일수', target: 'medDuration', weak: true, strict: true },
  { alias: '투여 기간', target: 'medDuration', weak: true, strict: true },
  { alias: '투약 기간', target: 'medDuration', weak: true, strict: true },
  { alias: '복용 기간', target: 'medDuration', weak: true, strict: true },
  { alias: '투약 일수', target: 'medDuration', weak: true, strict: true },
  { alias: '기간', target: 'medDuration', weak: true, strict: true },

  // 동물병원 · 수의사
  { alias: '동물병원 명칭', target: 'hospitalName', enters: 'hospital' },
  { alias: '동물병원명', target: 'hospitalName', enters: 'hospital' },
  { alias: '병원명', target: 'hospitalName', enters: 'hospital' },
  { alias: '명칭', target: 'hospitalName', enters: 'hospital' },
  { alias: '전화번호', target: 'hospitalPhone' },
  { alias: '연락처', target: 'hospitalPhone' },
  { alias: '동물병원 주소', target: 'hospitalAddress', enters: 'hospital' },
  { alias: '수의사 면허번호', target: 'licenseNo', enters: 'hospital' },
  { alias: '면허번호', target: 'licenseNo', enters: 'hospital' },
  { alias: '수의사 성명', target: 'vetName', enters: 'hospital' },
  { alias: '담당 수의사', target: 'vetName', enters: 'hospital' },
  { alias: '수의사', target: 'vetName', enters: 'hospital', weak: true },
];

/** 복약 정보 제목 아래 몇 줄까지를 복약 정보 표로 볼지. 그 뒤의 문장은 다시 엄격하게 본다 */
export const MED_SECTION_ROWS = 4;

/** 여러 줄에 걸쳐 적히는 항목 */
export const MULTILINE: FieldKey[] = ['prognosis', 'notes'];

/** 이 문구가 나오면 본문이 끝나고 병원·수의사 정보가 시작된다 */
export const CLOSING_PATTERN = /위\s*와\s*같\s*이\s*(?:진\s*단|증\s*명)|상\s*기\s*와\s*같\s*이\s*(?:진\s*단|증\s*명)/;

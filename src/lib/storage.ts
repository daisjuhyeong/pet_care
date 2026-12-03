// 브라우저 저장소(localStorage)에 반려동물과 건강 기록을 보관한다.
// 뼈대 단계라 서버·계정 없이 이 기기에만 저장한다. (동기화는 이후 과제)

import type { CareGuide, FieldValue, HealthRecord, Pet, ScheduleItem } from '../types';
import { FIELDS } from './structurer/schema';

const KEY = 'pet-health-record/v1';

export interface AppData {
  pets: Pet[];
  currentPetId: string;
  records: HealthRecord[];
  schedules: ScheduleItem[];
  /** 기록 id → AI 관리 가이드 */
  guides: Record<string, CareGuide>;
}

const DEFAULT_PETS: Pet[] = [
  { id: 'pet-dubu', name: '두부', species: 'dog', emoji: '🐶' },
  { id: 'pet-kongi', name: '콩이', species: 'cat', emoji: '🐱' },
  { id: 'pet-bori', name: '보리', species: 'dog', emoji: '🐕' },
];

export function defaultData(): AppData {
  return { pets: DEFAULT_PETS, currentPetId: DEFAULT_PETS[0].id, records: [], schedules: [], guides: {} };
}

/** 예전 버전에서 저장한 기록에 새로 생긴 항목(복약 정보 등)을 '미확인'으로 채워 넣는다 */
function upgradeRecord(record: HealthRecord): HealthRecord {
  const fields = { ...record.doc.fields };
  let changed = false;
  for (const f of FIELDS) {
    if (!fields[f.key]) {
      fields[f.key] = { value: '', status: 'unconfirmed', evidenceRows: [] } satisfies FieldValue;
      changed = true;
    }
  }
  return changed ? { ...record, doc: { ...record.doc, fields } } : record;
}

export function loadData(): AppData {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return defaultData();
    const parsed = JSON.parse(text) as Partial<AppData>;
    const base = defaultData();
    const stored = Array.isArray(parsed.pets) ? parsed.pets : [];
    // 나중에 추가된 기본 반려동물(보리)은 예전에 저장된 목록에도 채워 넣는다
    const pets = [...stored, ...base.pets.filter((p) => !stored.some((s) => s.id === p.id))];
    return {
      pets,
      currentPetId: pets.some((p) => p.id === parsed.currentPetId) ? parsed.currentPetId! : pets[0].id,
      records: Array.isArray(parsed.records) ? parsed.records.map(upgradeRecord) : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      guides: parsed.guides && typeof parsed.guides === 'object' ? parsed.guides : {},
    };
  } catch {
    return defaultData();
  }
}

/** 저장에 성공하면 true. 용량 초과 등으로 실패하면 false */
export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

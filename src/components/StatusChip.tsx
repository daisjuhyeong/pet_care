import type { FieldValue } from '../types';

export function StatusChip({ field }: { field: FieldValue }) {
  if (!field.value.trim()) return <span className="chip chip-unconfirmed">미확인</span>;
  if (field.status === 'edited') return <span className="chip chip-edited">직접 입력</span>;
  if (field.aiRead) {
    return field.lowConfidence ? <span className="chip chip-check">Claude가 읽음 · 원문 대조 필요</span> : <span className="chip chip-ai">Claude가 읽음</span>;
  }
  if (field.lowConfidence) return <span className="chip chip-check">원문 대조 필요</span>;
  return <span className="chip chip-read">문서에서 읽음</span>;
}

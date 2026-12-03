// 저장한 기록 보기: 정리한 내용과 원문을 함께 보여 준다.

import { useEffect, useMemo, useState } from 'react';
import { CareGuideCard } from '../components/CareGuideCard';
import { OriginalPanel } from '../components/OriginalPanel';
import { StatusChip } from '../components/StatusChip';
import { Stepper } from '../components/Stepper';
import { SummaryCard } from '../components/SummaryCard';
import { FIELD_BY_KEY, FIELDS, GROUPS } from '../lib/structurer';
import { buildSummary, docTypeLabel } from '../lib/summary';
import type { AiState } from '../lib/ai/useAi';
import type { CareGuide, FieldKey, HealthRecord, Pet } from '../types';

interface Props {
  record: HealthRecord;
  pet: Pet;
  /** 기록 조회·관리 일정에서 넘어온 경우 처음부터 원문 위치를 표시할 항목 */
  initialField?: FieldKey;
  guide?: CareGuide;
  ai: AiState;
  onSaveGuide: (guide: CareGuide) => void;
  onDeleteGuide: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function RecordDetailPage({ record, pet, initialField, guide, ai, onSaveGuide, onDeleteGuide, onEdit, onDelete }: Props) {
  const [active, setActive] = useState<FieldKey | null>(initialField ?? null);

  useEffect(() => {
    if (initialField) document.getElementById(`detail-${initialField}`)?.scrollIntoView({ block: 'center' });
  }, [initialField]);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const summary = useMemo(() => buildSummary(record.doc, pet.name), [record.doc, pet.name]);
  const confirmedAt = new Date(record.confirmedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
  const justSaved = Date.now() - new Date(record.confirmedAt).getTime() < 15000;

  return (
    <>
      <a className="back" href="#/records">
        ‹ 건강 기록으로
      </a>
      <div className="title-row">
        <h1>{record.title}</h1>
        <span className="chip chip-read">보호자 확인</span>
      </div>
      <p className="lead">
        {record.visitDate} · {pet.emoji} {pet.name} · {docTypeLabel(record.doc)}
      </p>
      {justSaved && <Stepper current={3} />}

      <div className="review">
        <div className="review-left">
          <OriginalPanel
            raw={record.raw}
            highlightRows={active ? record.doc.fields[active].evidenceRows : []}
            highlightLabel={active ? FIELD_BY_KEY[active].label : undefined}
          />
        </div>

        <div className="stack">
          <SummaryCard summary={summary} onHover={setActive} onPick={setActive} />

          <CareGuideCard record={record} pet={pet} guide={guide} ai={ai} onSave={onSaveGuide} onDelete={onDeleteGuide} />

          <section className="card">
            <h2>확인한 내용</h2>
            {GROUPS.map((group) => (
              <div key={group.key} className="detail-group">
                <h3>{group.label}</h3>
                <dl className="detail">
                  {FIELDS.filter((f) => f.group === group.key).map((def) => {
                    const field = record.doc.fields[def.key];
                    return (
                      <div
                        key={def.key}
                        id={`detail-${def.key}`}
                        className={active === def.key ? 'is-active' : ''}
                        onMouseEnter={() => setActive(def.key)}
                        onClick={() => setActive(def.key)}
                      >
                        <dt>{def.label}</dt>
                        <dd>{field.value.trim() ? field.value : <StatusChip field={field} />}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            ))}
            <p className="muted small">
              출처: {record.raw.fileName ?? record.raw.engine} · 확인: {confirmedAt}
            </p>
          </section>

          <section className="card">
            <div className="btn-row">
              <button type="button" className="btn" onClick={onEdit}>
                수정
              </button>
              {confirmDelete ? (
                <>
                  <button type="button" className="btn danger" onClick={onDelete}>
                    정말 삭제
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                    취소
                  </button>
                </>
              ) : (
                <button type="button" className="btn danger-ghost" onClick={() => setConfirmDelete(true)}>
                  삭제
                </button>
              )}
              <a className="btn" href={`#/schedule/${record.id}`}>
                이 기록으로 일정 만들기
              </a>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

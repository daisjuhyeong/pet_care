// 관리 일정. 모든 일정은 저장한 기록을 근거로 만든다.
// P0: 근거 기록의 복약 정보(약 이름·1회 용량·투여 횟수)가 미확인이면 복약 일정은 만들 수 없고 관찰 일정만 만들 수 있다.

import { useState } from 'react';
import { MedAskDialog } from '../components/MedAskDialog';
import { MedCalendar, toMedPlan, type MedPlan } from '../components/MedCalendar';
import type { AiState } from '../lib/ai/useAi';
import { todayIso } from '../lib/dates';
import { josa } from '../lib/korean';
import { addDays, checkMedication, doseKey, MED_FIELDS, medicationText, missingLabels } from '../lib/medication';
import { FIELD_BY_KEY } from '../lib/structurer';
import type { HealthRecord, Pet, ScheduleItem } from '../types';

interface Props {
  pet: Pet;
  records: HealthRecord[];
  schedules: ScheduleItem[];
  /** 기록 상세에서 넘어온 경우 미리 골라 둘 기록 */
  initialRecordId?: string;
  onAdd: (item: Pick<ScheduleItem, 'recordId' | 'kind' | 'note' | 'startDate'>) => void;
  onToggleDone: (id: string, date: string) => void;
  /** 복약 달력의 한 칸(날짜·회차)을 먹였다고 표시하거나 되돌린다 */
  onToggleDose: (id: string, date: string, slot: number, times: number) => void;
  onSetPhoto: (id: string, photo: string | null) => void;
  ai: AiState;
  onDelete: (id: string) => void;
  onEditRecord: (recordId: string) => void;
}

export function SchedulePage({ pet, records, schedules, initialRecordId, onAdd, onToggleDone, onToggleDose, onSetPhoto, ai, onDelete, onEditRecord }: Props) {
  const today = todayIso();
  const [recordId, setRecordId] = useState(records.some((r) => r.id === initialRecordId) ? initialRecordId! : (records[0]?.id ?? ''));
  const [kind, setKind] = useState<ScheduleItem['kind']>('observation');
  const [note, setNote] = useState('');
  const [startDate, setStartDate] = useState(today);

  const [asking, setAsking] = useState<MedPlan | null>(null);

  /** 복약 일정의 시작일 기본값: 문서 날짜가 최근 2주 안이면 그날부터, 아니면 오늘 */
  const medStart = (r?: HealthRecord) => (r && r.visitDate <= today && r.visitDate >= addDays(today, -14) ? r.visitDate : today);
  const chooseKind = (next: ScheduleItem['kind'], r = records.find((x) => x.id === recordId)) => {
    setKind(next);
    setStartDate(next === 'medication' ? medStart(r) : today);
  };

  // 복약 달력에 올릴 일정: 근거 기록의 복약 정보가 지금도 모두 확인되어 있는 것만
  const plans = schedules
    .filter((s) => s.kind === 'medication')
    .map((s) => ({ item: s, record: records.find((r) => r.id === s.recordId) }))
    .filter((x): x is { item: ScheduleItem; record: HealthRecord } => !!x.record && checkMedication(x.record.doc).canSchedule)
    .map((x) => toMedPlan(x.item, x.record))
    .reverse();

  /** "1/2회" — 오늘 먹였다고 표시한 회차 수 */
  const todayDoses = (item: ScheduleItem) => {
    const times = plans.find((p) => p.item.id === item.id)?.times ?? 1;
    const taken = Array.from({ length: times }, (_, s) => doseKey(today, s + 1)).filter((k) => (item.doneDoses ?? []).includes(k)).length;
    return `${taken}/${times}회`;
  };

  const record = records.find((r) => r.id === recordId);
  const med = record ? checkMedication(record.doc) : null;
  // 복약 정보가 미확인인 기록을 고르면 복약 일정은 선택할 수 없다
  const effectiveKind: ScheduleItem['kind'] = kind === 'medication' && med?.canSchedule ? 'medication' : 'observation';
  const canAdd = !!record && !!startDate && (effectiveKind === 'medication' || note.trim().length > 0);

  const add = () => {
    if (!record || !canAdd) return;
    onAdd({ recordId: record.id, kind: effectiveKind, note: effectiveKind === 'observation' ? note.trim() : '', startDate });
    setNote('');
  };

  return (
    <>
      <p className="eyebrow">CARE ROUTINE</p>
      <h1>{pet.name}의 관리 일정</h1>
      <p className="lead">저장한 기록을 근거로 관찰·복약 일정을 만들어요. 기록에 확인되지 않은 복약 정보로는 복약 일정을 만들지 않습니다.</p>

      <div className="grid-2">
        <section className="card">
          <h2>일정 추가</h2>
          {records.length === 0 ? (
            <div className="empty">
              <p>근거가 될 기록이 아직 없어요.</p>
              <a className="btn primary" href="#/add">
                + 진료 기록 추가
              </a>
            </div>
          ) : (
            <div className="fields">
              <label className="field">
                <span className="field-label">근거 기록</span>
                <select id="schedule-record" value={recordId} onChange={(e) => {
                    setRecordId(e.target.value);
                    chooseKind(kind, records.find((x) => x.id === e.target.value));
                  }}
                >
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.visitDate} · {r.title}
                    </option>
                  ))}
                </select>
              </label>

              {record && med && (
                <div className="med-box">
                  <p className="field-label">이 기록의 복약 정보</p>
                  <dl className="med-list">
                    {MED_FIELDS.map((key) => {
                      const value = record.doc.fields[key].value.trim();
                      return (
                        <div key={key}>
                          <dt>{FIELD_BY_KEY[key].label}</dt>
                          <dd>{value || <span className="chip chip-unconfirmed">미확인</span>}</dd>
                        </div>
                      );
                    })}
                  </dl>
                  {!med.canSchedule && (
                    <div className="banner warn" role="note" id="med-blocked">
                      <p>
                        <strong>{missingLabels(med)}</strong>
                        {josa(med.missing[med.missing.length - 1].label, '이/가')} 미확인이라 복약 일정은 만들 수 없어요. 모르는 값을 임의로 채우지 않습니다.
                      </p>
                      <p>수의사에게 확인한 뒤 기록에 입력하면 복약 일정을 만들 수 있어요. 관찰 일정은 지금도 만들 수 있습니다.</p>
                      <button type="button" className="btn" onClick={() => onEditRecord(record.id)}>
                        기록에 복약 정보 입력하기
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="field">
                <span className="field-label">일정 종류</span>
                <div className="btn-row">
                  <label className="check">
                    <input type="radio" name="kind" checked={effectiveKind === 'observation'} onChange={() => chooseKind('observation')} />
                    관찰 일정
                  </label>
                  <label className={`check${med?.canSchedule ? '' : ' disabled'}`}>
                    <input
                      type="radio"
                      name="kind"
                      disabled={!med?.canSchedule}
                      checked={effectiveKind === 'medication'}
                      onChange={() => chooseKind('medication')}
                    />
                    복약 일정
                    {!med?.canSchedule && <span className="chip chip-unconfirmed">복약 정보 미확인</span>}
                  </label>
                </div>
              </div>

              {effectiveKind === 'observation' ? (
                <label className="field">
                  <span className="field-label">무엇을 관찰할까요?</span>
                  <input id="schedule-note" value={note} placeholder="예) 걸음걸이, 식욕, 다리를 저는지" onChange={(e) => setNote(e.target.value)} />
                </label>
              ) : (
                record && (
                  <div className="field">
                    <span className="field-label">일정 내용 (기록에 적힌 그대로)</span>
                    <p className="quote">{medicationText(record.doc)}</p>
                  </div>
                )
              )}

              <label className="field">
                <span className="field-label">시작일</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>

              <button type="button" className="btn primary" disabled={!canAdd} onClick={add}>
                {pet.name}의 {effectiveKind === 'medication' ? '복약' : '관찰'} 일정 추가
              </button>
            </div>
          )}
        </section>

        <section className="card">
          <h2>진행 중인 일정</h2>
          {schedules.length === 0 ? (
            <div className="empty">
              <p>아직 일정이 없어요.</p>
              <p className="muted">기록을 고르고 일정을 추가해 보세요.</p>
            </div>
          ) : (
            <ul className="schedule-list">
              {schedules.map((item) => {
                const source = records.find((r) => r.id === item.recordId);
                // 복약 일정은 근거 기록을 매번 다시 확인한다. 기록이 고쳐져 미확인이 되면 일정도 멈춘다.
                const paused = item.kind === 'medication' && !(source && checkMedication(source.doc).canSchedule);
                const done = item.doneDates.includes(today);
                const text = item.kind === 'medication' ? (source ? medicationText(source.doc) : '근거 기록 없음') : item.note;
                return (
                  <li key={item.id} className={paused ? 'paused' : ''}>
                    <div className="schedule-main">
                      <span className={`chip ${item.kind === 'medication' ? 'chip-edited' : 'chip-read'}`}>{item.kind === 'medication' ? '복약' : '관찰'}</span>
                      <strong>{text}</strong>
                    </div>
                    <p className="muted small">
                      근거:{' '}
                      {source ? (
                        <a className="link" href={`#/records/${source.id}${item.kind === 'medication' ? '/medDose' : ''}`}>
                          {source.visitDate} · {source.title}
                        </a>
                      ) : (
                        '삭제된 기록'
                      )}{' '}
                      · 시작 {item.startDate} · 완료 {item.doneDates.length}일
                    </p>
                    {paused && <p className="field-note">근거 기록의 복약 정보가 미확인이라 일정을 멈췄어요. 기록을 확인해 주세요.</p>}
                    <div className="btn-row">
                      {paused ? (
                        <span />
                      ) : item.kind === 'medication' ? (
                        <a
                          className="link small"
                          href="#med-calendar"
                          onClick={(e) => {
                            e.preventDefault();
                            document.getElementById('med-calendar')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                        >
                          오늘 {todayDoses(item)} · 달력에서 표시
                        </a>
                      ) : (
                        <label className="check">
                          <input type="checkbox" checked={done} onChange={() => onToggleDone(item.id, today)} />
                          오늘({today}) 완료
                        </label>
                      )}
                      <button type="button" className="btn danger-ghost small-btn" onClick={() => onDelete(item.id)}>
                        삭제
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <MedCalendar plans={plans} today={today} onToggleDose={onToggleDose} onSetPhoto={onSetPhoto} onAsk={setAsking} />

      {asking && (
        <MedAskDialog ai={ai} pet={pet} record={asking.record} medName={asking.name} photo={schedules.find((s) => s.id === asking.item.id)?.photo} onClose={() => setAsking(null)} />
      )}
    </>
  );
}

// 2단계: 내용 확인. 읽어 온 값을 원문과 나란히 놓고 보호자가 고치거나 비워 둔 뒤 저장한다.

import { useMemo, useRef, useState } from 'react';
import { OriginalPanel } from '../components/OriginalPanel';
import { StatusChip } from '../components/StatusChip';
import { Stepper } from '../components/Stepper';
import { SummaryCard } from '../components/SummaryCard';
import { AiError } from '../lib/ai/client';
import { rereadWithClaude } from '../lib/ai/readDocument';
import type { AiState } from '../lib/ai/useAi';
import { todayIso } from '../lib/dates';
import { withJosa } from '../lib/korean';
import { newId } from '../lib/storage';
import { FIELD_BY_KEY, FIELDS, GROUPS } from '../lib/structurer';
import { findIsoDate } from '../lib/structurer/normalize';
import { buildSummary, docTypeLabel, missingReason } from '../lib/summary';
import type { Draft, FieldKey, FieldValue, HealthRecord, Pet } from '../types';

interface Props {
  pet: Pet;
  pets: Pet[];
  draft: Draft;
  ai: AiState;
  onSelectPet: (petId: string) => void;
  onSave: (record: HealthRecord) => void;
}

export function ReviewPage({ pet, pets, draft, ai, onSelectPet, onSave }: Props) {
  const [title, setTitle] = useState(draft.title);
  const [fields, setFields] = useState<Record<FieldKey, FieldValue>>(draft.doc.fields);
  // 원문에서 위치를 표시할 항목: 입력 중인 항목이 우선, 없으면 마지막으로 마우스를 올린 항목
  const [focused, setFocused] = useState<FieldKey | null>(null);
  const [hovered, setHovered] = useState<FieldKey | null>(null);
  const active = focused ?? hovered;
  const [checked, setChecked] = useState(false);
  const [petConfirmed, setPetConfirmed] = useState(false);
  const readValues = useRef(draft.doc.fields); // 문서에서 읽어 온 처음 값 (수정 여부 판단용)
  const [reread, setReread] = useState<{ busy: boolean; note: string; error: string }>({ busy: false, note: '', error: '' });

  // Claude로 다시 읽기: 글자 인식이 놓치거나 잘못 읽은 값을 바로잡는다. 결과는 아래에서 보호자가 다시 확인한다.
  const rereadDocument = async () => {
    if (!ai.client || reread.busy) return;
    setReread({ busy: true, note: '', error: '' });
    try {
      const result = await rereadWithClaude(ai.client, draft.raw, fields);
      readValues.current = result.fields;
      setFields(result.fields);
      setChecked(false);
      const names = result.changed.map((k) => FIELD_BY_KEY[k].label).join(', ');
      setReread({ busy: false, error: '', note: result.changed.length ? `Claude가 ${result.changed.length}개 항목을 다르게 읽었어요: ${names}. 원문과 대조해 주세요.` : 'Claude가 읽은 결과도 같았어요.' });
    } catch (e) {
      setReread({ busy: false, note: '', error: e instanceof AiError && e.code === 'cancelled' ? '' : e instanceof Error ? e.message : 'Claude 호출에 실패했어요.' });
    }
  };

  const doc = useMemo(() => ({ ...draft.doc, fields }), [draft.doc, fields]);
  const summary = useMemo(() => buildSummary(doc, pet.name), [doc, pet.name]);
  const isManual = draft.raw.source === 'manual';

  const change = (key: FieldKey, value: string) => {
    const read = readValues.current[key];
    const untouched = read.status === 'extracted' && read.value === value;
    setFields((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        value,
        status: !value.trim() ? 'unconfirmed' : untouched ? 'extracted' : 'edited',
      },
    }));
  };

  // 문서에 적힌 동물명과 지금 선택한 아이가 다르면 저장 전에 한 번 더 확인한다 (다른 아이에게 저장하는 실수 방지)
  const docPetName = fields.petName.value.trim();
  const mismatch = !!docPetName && docPetName !== pet.name;
  const otherPet = mismatch ? pets.find((p) => p.name === docPetName) : undefined;
  const canSave = checked && (!mismatch || petConfirmed);

  const save = () => {
    onSave({
      id: draft.recordId ?? newId('rec'),
      petId: pet.id,
      title: title.trim() || draft.title,
      visitDate: findIsoDate(fields.diagnosisDate.value) ?? todayIso(),
      confirmedAt: new Date().toISOString(),
      doc,
      raw: draft.raw,
    });
  };

  const activeField = active ? fields[active] : null;

  return (
    <>
      <p className="eyebrow">REVIEW BEFORE SAVE</p>
      <h1>옮긴 내용을 확인해 주세요</h1>
      <p className="lead">
        <span className="pet-pill">
          {pet.emoji} {pet.name}의 기록
        </span>
        {isManual ? ' 으로 직접 입력합니다. 모르는 값은 비워 두세요.' : ` 으로 저장돼요. 원문과 대조하고, 틀린 값은 고치고, 모르는 값은 비워 두세요.`}
      </p>
      <Stepper current={2} />

      {mismatch && (
        <div className="banner warn" role="alert">
          <p>
            문서의 동물명은 <strong>{docPetName}</strong>인데, 지금 <strong>{pet.name}</strong>의 기록으로 저장하려고 해요.
          </p>
          <div className="btn-row">
            {otherPet && (
              <button type="button" className="btn" onClick={() => onSelectPet(otherPet.id)}>
                {withJosa(otherPet.name, '으로/로')} 바꾸기
              </button>
            )}
            <label className="check">
              <input type="checkbox" checked={petConfirmed} onChange={(e) => setPetConfirmed(e.target.checked)} />
              {pet.name}의 기록이 맞아요
            </label>
          </div>
        </div>
      )}

      {!isManual && draft.doc.docType !== 'diagnosis' && draft.doc.docType !== 'medguide' && (
        <p className="banner info">
          {draft.doc.docType === 'prescription'
            ? '처방전으로 보여요. 복약 정보는 약 한 가지만 나눠 읽고, 표로 된 처방 내역은 잘 읽지 못해요. 원문을 보고 직접 확인해 주세요.'
            : '진단서 양식인지 확실히 알아보지 못했어요. ‘읽은 글자’를 보면서 항목을 직접 확인해 주세요.'}
        </p>
      )}

      <div className="review">
        <div className="review-left">
          <OriginalPanel
            raw={draft.raw}
            highlightRows={activeField?.evidenceRows ?? []}
            highlightLabel={active ? FIELD_BY_KEY[active].label : undefined}
          />
        </div>

        <div className="stack">
          <SummaryCard
            summary={summary}
            onHover={setHovered}
            onPick={(key) => {
              const input = document.getElementById(`field-${key}`);
              input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              input?.focus({ preventScroll: true });
            }}
          />

          {!isManual && ai.status === 'ready' && ai.client && (
            <section className="card reread">
              <div className="btn-row">
                <button type="button" className="btn" id="reread" disabled={reread.busy} onClick={() => void rereadDocument()}>
                  {reread.busy ? 'Claude가 문서를 읽는 중…' : 'Claude로 다시 읽기'}
                </button>
                <span className="muted small">글자 인식이 틀린 곳을 Claude가 바로잡아요.</span>
              </div>
              <p className="muted small">
                누르면 {draft.raw.pages.length > 0 && ai.client.canSendImages ? '문서 사진과 ' : ''}읽은 글자 전체가 Claude로 전송돼요. 문서에 적힌 보호자 이름·주소도 함께 전송됩니다.
              </p>
              {reread.note && <p className="banner info">{reread.note}</p>}
              {reread.error && (
                <p className="banner warn" role="alert">
                  {reread.error}
                </p>
              )}
            </section>
          )}

          <section className="card">
            <label className="field">
              <span className="field-label">기록 제목</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <p className="muted small">문서 종류: {docTypeLabel(doc)}</p>
          </section>

          {GROUPS.map((group) => (
            <section className="card" key={group.key}>
              <div className="card-head">
                <h2>{group.label}</h2>
                {group.hint && <span className="muted small">{group.hint}</span>}
              </div>
              <div className={group.key === 'diagnosis' ? 'fields' : 'fields two'}>
                {FIELDS.filter((f) => f.group === group.key).map((def) => {
                  const field = fields[def.key];
                  const empty = !field.value.trim();
                  const common = {
                    id: `field-${def.key}`,
                    value: field.value,
                    placeholder: empty ? '확인되지 않으면 비워 두기' : undefined,
                    onFocus: () => setFocused(def.key),
                    onBlur: () => setFocused(null),
                    onChange: (e: { target: { value: string } }) => change(def.key, e.target.value),
                  };
                  return (
                    <label
                      key={def.key}
                      className={`field${empty ? ' is-empty' : ''}${active === def.key ? ' is-active' : ''}${def.kind === 'longtext' ? ' wide' : ''}`}
                      onMouseEnter={() => setHovered(def.key)}
                    >
                      <span className="field-label">
                        {def.label}
                        <StatusChip field={field} />
                      </span>
                      {def.kind === 'longtext' ? <textarea rows={3} {...common} /> : <input {...common} />}
                      {empty && field.evidenceRows.length > 0 && (
                        <span className="field-note">{missingReason(field.rawText, true)}. 모르면 비워 두세요.</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="card save">
            <label className="check">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              {isManual ? '입력한 내용을 확인했습니다' : '원문과 대조하고, 미확인 항목은 비워 두었습니다'}
            </label>
            <button type="button" className="btn primary big" disabled={!canSave} onClick={save}>
              {pet.name}의 기록으로 저장
            </button>
            {mismatch && !petConfirmed && <p className="muted small">위쪽의 동물명 확인을 먼저 해 주세요.</p>}
          </section>
        </div>
      </div>
    </>
  );
}

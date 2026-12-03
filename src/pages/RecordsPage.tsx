import { FIELDS } from '../lib/structurer';
import type { HealthRecord, Pet } from '../types';

export function RecordList({ records, petName }: { records: HealthRecord[]; petName: string }) {
  if (records.length === 0) {
    return (
      <div className="empty">
        <p>아직 저장된 기록이 없어요.</p>
        <p className="muted">{petName}의 첫 진료 문서를 올려 보세요.</p>
      </div>
    );
  }
  return (
    <ul className="record-list">
      {records.map((record) => {
        const pending = FIELDS.filter((f) => f.essential && !record.doc.fields[f.key].value.trim()).length;
        const disease = record.doc.fields.diseaseName.value;
        const hospital = record.doc.fields.hospitalName.value;
        return (
          <li key={record.id}>
            <a href={`#/records/${record.id}`}>
              <span className="record-date">{record.visitDate}</span>
              <span className="record-main">
                <strong>{record.title}</strong>
                <small>{[disease, hospital].filter(Boolean).join(' · ') || '병명 미확인'}</small>
              </span>
              {pending > 0 ? <span className="chip chip-unconfirmed">미확인 {pending}</span> : <span className="chip chip-read">보호자 확인</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function RecordsPage({ pet, records }: { pet: Pet; records: HealthRecord[] }) {
  return (
    <>
      <p className="eyebrow">HEALTH RECORD</p>
      <div className="title-row">
        <h1>{pet.name}의 건강 기록</h1>
        <a className="btn primary" href="#/add">
          + 진료 기록 추가
        </a>
      </div>
      <p className="lead">진단일 순으로 보여 드려요. 기록을 누르면 정리한 내용과 원문을 함께 볼 수 있어요.</p>
      <section className="card">
        <RecordList records={records} petName={pet.name} />
      </section>
    </>
  );
}

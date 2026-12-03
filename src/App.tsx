import { useEffect, useMemo, useState } from 'react';
import { Layout } from './components/Layout';
import { navigate, useRoute } from './lib/router';
import { loadData, newId, saveData, type AppData } from './lib/storage';
import { useAi } from './lib/ai/useAi';
import { todayIso } from './lib/dates';
import { checkMedication } from './lib/medication';
import { AddPage } from './pages/AddPage';
import { AskPage } from './pages/AskPage';
import { ClaudePage } from './pages/ClaudePage';
import { HomePage } from './pages/HomePage';
import { RecordDetailPage } from './pages/RecordDetailPage';
import { RecordsPage } from './pages/RecordsPage';
import { ReviewPage } from './pages/ReviewPage';
import { SchedulePage } from './pages/SchedulePage';
import type { CareGuide, Draft, FieldKey, HealthRecord, ScheduleItem } from './types';

export function App() {
  const route = useRoute();
  const [data, setData] = useState<AppData>(loadData);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState('');
  const ai = useAi();

  const pet = useMemo(() => data.pets.find((p) => p.id === data.currentPetId) ?? data.pets[0], [data]);
  const petRecords = useMemo(
    () => data.records.filter((r) => r.petId === pet.id).sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    [data.records, pet.id],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const update = (next: AppData): boolean => {
    const ok = saveData(next);
    if (ok) setData(next);
    return ok;
  };

  const selectPet = (petId: string) => update({ ...data, currentPetId: petId });

  const startDraft = (next: Draft) => {
    setDraft(next);
    navigate('/review');
  };

  const saveRecord = (record: HealthRecord) => {
    const others = data.records.filter((r) => r.id !== record.id);
    let saved = update({ ...data, records: [record, ...others] });
    let note = '';
    if (!saved) {
      // 저장 공간이 부족하면 문서 이미지를 빼고 글자만 저장한다
      const light = { ...record, raw: { ...record.raw, pages: [] } };
      saved = update({ ...data, records: [light, ...others] });
      note = ' (저장 공간이 부족해 문서 이미지는 빼고 저장했어요)';
    }
    if (!saved) {
      setToast('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
      return;
    }
    setDraft(null);
    setToast(`${pet.name}의 기록을 저장했어요${note}`);
    navigate(`/records/${record.id}`);
  };

  const deleteRecord = (id: string) => {
    // 근거 기록이 사라지면 그 기록으로 만든 일정도 함께 지운다
    const linked = data.schedules.filter((s) => s.recordId === id).length;
    const guides = { ...data.guides };
    delete guides[id];
    update({ ...data, records: data.records.filter((r) => r.id !== id), schedules: data.schedules.filter((s) => s.recordId !== id), guides });
    setToast(linked ? `기록과 연결된 일정 ${linked}개를 함께 삭제했어요` : '기록을 삭제했어요');
    navigate('/records');
  };

  const editRecord = (recordId: string) => {
    const record = data.records.find((r) => r.id === recordId);
    if (record) startDraft({ recordId: record.id, title: record.title, doc: record.doc, raw: record.raw });
  };

  const addSchedule = (input: Pick<ScheduleItem, 'recordId' | 'kind' | 'note' | 'startDate'>) => {
    const record = data.records.find((r) => r.id === input.recordId);
    if (!record) return;
    // 화면에서 막고 있지만 저장 직전에 한 번 더 확인한다: 복약 정보가 미확인이면 복약 일정을 만들지 않는다
    if (input.kind === 'medication' && !checkMedication(record.doc).canSchedule) {
      setToast('복약 정보가 미확인이라 복약 일정을 만들 수 없어요');
      return;
    }
    const item: ScheduleItem = { ...input, id: newId('sch'), petId: record.petId, doneDates: [], createdAt: new Date().toISOString() };
    if (update({ ...data, schedules: [item, ...data.schedules] })) {
      setToast(`${pet.name}의 ${input.kind === 'medication' ? '복약' : '관찰'} 일정을 추가했어요`);
    }
  };

  const toggleScheduleDone = (id: string, date = todayIso()) => {
    update({
      ...data,
      schedules: data.schedules.map((s) =>
        s.id !== id ? s : { ...s, doneDates: s.doneDates.includes(date) ? s.doneDates.filter((d) => d !== date) : [...s.doneDates, date] },
      ),
    });
  };

  /** 복약 달력의 한 칸을 표시한다. 그날 회차를 모두 표시하면 그날을 완료한 날로도 센다 */
  const toggleDose = (id: string, date: string, slot: number, times: number) => {
    if (date > todayIso()) return;
    update({
      ...data,
      schedules: data.schedules.map((s) => {
        if (s.id !== id) return s;
        const key = `${date}#${slot}`;
        const doneDoses = (s.doneDoses ?? []).includes(key) ? (s.doneDoses ?? []).filter((k) => k !== key) : [...(s.doneDoses ?? []), key];
        const allDone = Array.from({ length: times }, (_, i) => `${date}#${i + 1}`).every((k) => doneDoses.includes(k));
        const doneDates = allDone ? [...new Set([...s.doneDates, date])] : s.doneDates.filter((d) => d !== date);
        return { ...s, doneDoses, doneDates };
      }),
    });
  };

  const setSchedulePhoto = (id: string, photo: string | null) => {
    const ok = update({ ...data, schedules: data.schedules.map((s) => (s.id !== id ? s : { ...s, photo: photo ?? undefined })) });
    if (ok && photo) setToast('알약 사진을 넣었어요');
  };

  const saveGuide = (guide: CareGuide) => {
    if (update({ ...data, guides: { ...data.guides, [guide.recordId]: guide } })) setToast('관리 가이드를 만들었어요');
  };

  const deleteGuide = (recordId: string) => {
    const guides = { ...data.guides };
    delete guides[recordId];
    update({ ...data, guides });
  };

  const deleteSchedule = (id: string) => {
    update({ ...data, schedules: data.schedules.filter((s) => s.id !== id) });
    setToast('일정을 삭제했어요');
  };

  let page;
  const recordMatch = route.match(/^\/records\/([^/]+)(?:\/([A-Za-z]+))?$/);
  const scheduleMatch = route.match(/^\/schedule(?:\/([^/]+))?$/);
  if (route === '/add') {
    page = <AddPage pet={pet} ai={ai} onReady={startDraft} />;
  } else if (route === '/review') {
    page = draft ? (
      <ReviewPage key={draft.recordId ?? 'new'} pet={pet} pets={data.pets} draft={draft} ai={ai} onSelectPet={selectPet} onSave={saveRecord} />
    ) : (
      <AddPage pet={pet} ai={ai} onReady={startDraft} />
    );
  } else if (recordMatch) {
    const record = data.records.find((r) => r.id === recordMatch[1]);
    page = record ? (
      <RecordDetailPage
        key={`${record.id}-${recordMatch[2] ?? ''}`}
        record={record}
        initialField={recordMatch[2] && recordMatch[2] in record.doc.fields ? (recordMatch[2] as FieldKey) : undefined}
        pet={data.pets.find((p) => p.id === record.petId) ?? pet}
        guide={data.guides[record.id]}
        ai={ai}
        onSaveGuide={saveGuide}
        onDeleteGuide={() => deleteGuide(record.id)}
        onEdit={() => editRecord(record.id)}
        onDelete={() => deleteRecord(record.id)}
      />
    ) : (
      <RecordsPage pet={pet} records={petRecords} />
    );
  } else if (route === '/records') {
    page = <RecordsPage pet={pet} records={petRecords} />;
  } else if (scheduleMatch) {
    page = (
      <SchedulePage
        key={`${pet.id}-${scheduleMatch[1] ?? ''}`}
        pet={pet}
        records={petRecords}
        schedules={data.schedules.filter((s) => s.petId === pet.id)}
        initialRecordId={scheduleMatch[1]}
        onAdd={addSchedule}
        onToggleDone={toggleScheduleDone}
        onToggleDose={toggleDose}
        onSetPhoto={setSchedulePhoto}
        ai={ai}
        onDelete={deleteSchedule}
        onEditRecord={editRecord}
      />
    );
  } else if (route === '/claude') {
    page = <ClaudePage ai={ai} onChanged={ai.reconnect} />;
  } else if (route === '/ask') {
    page = <AskPage key={pet.id} pet={pet} records={petRecords} />;
  } else {
    page = <HomePage pet={pet} records={petRecords} />;
  }

  return (
    <Layout route={route} pets={data.pets} pet={pet} aiStatus={ai.status} aiLabel={ai.client?.label} onSelectPet={selectPet}>
      {page}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Layout>
  );
}

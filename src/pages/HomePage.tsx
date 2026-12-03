import { RecordList } from './RecordsPage';
import type { HealthRecord, Pet } from '../types';

export function HomePage({ pet, records }: { pet: Pet; records: HealthRecord[] }) {
  return (
    <>
      <p className="eyebrow">DAILY CARE, TOGETHER</p>
      <h1>오늘도 건강하게, {pet.name}</h1>
      <p className="lead">흩어진 진료 기록을 모으고, 다음 진료 때 꺼내 볼 수 있게 정리해요.</p>

      <div className="grid-2">
        <section className="card hero">
          <div>
            <h2>진단서를 올리면 내용을 읽어 정리해 드려요</h2>
            <p className="muted">사진이나 PDF를 올리고, 읽은 내용을 원문과 대조한 뒤 {pet.name}의 기록으로 저장합니다.</p>
            <a className="btn primary" href="#/add">
              + 진료 기록 추가
            </a>
          </div>
          <span className="hero-emoji" aria-hidden="true">
            {pet.emoji}
          </span>
        </section>

        <section className="card">
          <h2>이렇게 정리해요</h2>
          <ol className="how">
            <li>
              <strong>읽기</strong> 사진이나 PDF에 적힌 글자를 읽습니다.
            </li>
            <li>
              <strong>정리</strong> 병명·진단일·예후 소견 같은 항목으로 나눕니다.
            </li>
            <li>
              <strong>확인</strong> 원문과 대조하고, 모르는 값은 미확인으로 둡니다.
            </li>
          </ol>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>최근 건강 기록</h2>
          <a href="#/records" className="link">
            전체 보기
          </a>
        </div>
        <RecordList records={records.slice(0, 3)} petName={pet.name} />
      </section>
    </>
  );
}

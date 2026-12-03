// 관리 가이드 카드 (기록 상세 화면).
//  - Claude가 연결돼 있으면: 기록을 바탕으로 한 일반 관리 정보(해도 되는 것·피할 것·아프다는 신호 등)를 만든다.
//  - 연결이 없어도: 개·고양이의 일반적인 "아프다는 신호"는 항상 보여 준다.
// 기록에서 옮긴 값과 섞이지 않도록 "AI가 만든 일반 정보"라는 표시와 안내 문구를 붙인다.

import { useRef, useState } from 'react';
import { AiError } from '../lib/ai/client';
import { createCareGuide, guideBasis } from '../lib/ai/careGuide';
import type { AiState } from '../lib/ai/useAi';
import { emergencySigns, painSigns } from '../lib/painSigns';
import type { CareGuide, GuideItem, HealthRecord, Pet } from '../types';

interface Props {
  record: HealthRecord;
  pet: Pet;
  guide?: CareGuide;
  ai: AiState;
  onSave: (guide: CareGuide) => void;
  onDelete: () => void;
}

function Items({ title, tone, items }: { title: string; tone: string; items: GuideItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className={`guide-block ${tone}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((item, i) => (
          <li key={i}>
            <strong>{item.title}</strong>
            {item.detail && <span> — {item.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Lines({ title, tone, lines }: { title: string; tone: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className={`guide-block ${tone}`}>
      <h3>{title}</h3>
      <ul>
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function CareGuideCard({ record, pet, guide, ai, onSave, onDelete }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const stale = !!guide && guide.createdAt < record.confirmedAt;
  const sent = guideBasis(record, pet).filter((b) => b.value).map((b) => b.label.replace('(앱에 등록된 정보)', ''));

  const generate = async () => {
    if (!ai.client || busy) return;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      onSave(await createCareGuide(ai.client, record, pet, controller.current.signal));
    } catch (e) {
      if (!(e instanceof AiError && e.code === 'cancelled')) {
        setError(e instanceof Error ? e.message : 'Claude 호출에 실패했어요.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card guide" id="care-guide">
      <div className="card-head">
        <h2>관리 가이드</h2>
        {guide && <span className="chip chip-ai">AI가 만든 일반 정보</span>}
      </div>

      {guide ? (
        <>
          {stale && <p className="banner warn">가이드를 만든 뒤에 기록이 바뀌었어요. 다시 만들어 주세요.</p>}
          <Items title={`${pet.name}에게서 살펴볼 점`} tone="neutral" items={guide.traits} />
          <Items title="해도 되는 것" tone="good" items={guide.dos} />
          <Items title="피해야 할 것" tone="bad" items={guide.donts} />
          <Items title="이런 모습이 보이면 아프거나 나빠진 신호일 수 있어요" tone="warn" items={guide.warningSigns} />
          <Lines title="바로 병원에 가야 하는 신호" tone="bad" lines={guide.emergencySigns.length ? guide.emergencySigns : emergencySigns(pet.species)} />
          <Lines title="다음 진료 때 물어볼 것" tone="neutral" lines={guide.vetQuestions} />
          <p className="guide-foot">
            진단·처방이 아니에요. 기록에 적힌 수의사의 지시가 항상 우선이고, 내용이 다르거나 걱정되는 점이 있으면 수의사에게 확인해 주세요.
            <br />
            근거로 보낸 항목: {guide.basis.map((b) => b.label.replace('(앱에 등록된 정보)', '')).join(' · ')} · {guide.model} ·{' '}
            {new Date(guide.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </>
      ) : (
        <>
          <p className="muted">
            이 기록의 병명과 {pet.name}의 품종·나이를 바탕으로, 집에서 해도 되는 것과 피해야 할 것, 아프다는 신호의 예를 Claude가 정리해 드려요.
          </p>
          <details className="guide-basic" open={ai.status !== 'ready'}>
            <summary>{pet.species === 'cat' ? '고양이' : '개'}가 아플 때 흔히 보이는 신호 (기본 안내)</summary>
            <Items title="이런 모습을 살펴보세요" tone="warn" items={painSigns(pet.species)} />
            <Lines title="바로 병원에 가야 하는 신호" tone="bad" lines={emergencySigns(pet.species)} />
            <p className="guide-foot">일반적으로 알려진 신호예요. 진단이 아니며, 해당하는 모습이 보이면 수의사와 상담해 주세요.</p>
          </details>
        </>
      )}

      {error && (
        <p className="banner warn" role="alert">
          {error}
        </p>
      )}

      {ai.status === 'ready' && ai.client ? (
        <>
          <div className="btn-row">
            {busy ? (
              <>
                <span className="thinking" role="status">
                  Claude가 기록을 읽고 정리하는 중… (길면 1분쯤 걸려요)
                </span>
                <button type="button" className="btn small-btn" onClick={() => controller.current?.abort()}>
                  취소
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn primary" id="guide-generate" onClick={() => void generate()}>
                  {guide ? '다시 만들기' : 'Claude로 관리 가이드 만들기'}
                </button>
                {guide && (
                  <button type="button" className="btn danger-ghost small-btn" onClick={onDelete}>
                    가이드 삭제
                  </button>
                )}
              </>
            )}
          </div>
          <p className="muted small">
            {ai.client.label}으로 연결됨 · Claude에 보내는 항목: {sent.join(' · ') || '없음'}. 보호자·병원 정보는 보내지 않아요.
          </p>
        </>
      ) : (
        <p className="muted small">
          {ai.status === 'checking' ? (
            'Claude 연결을 확인하는 중…'
          ) : (
            <>
              맞춤 가이드는 Claude를 연결하면 만들 수 있어요.{' '}
              <a className="link" href="#/claude">
                Claude 연결 방법 보기
              </a>
            </>
          )}
        </p>
      )}
    </section>
  );
}

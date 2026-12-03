// "먹일 때 궁금한 점" 창. 간식·사료와 같이 먹여도 되는지 같은 질문을 Claude에게 묻는다.
// Claude가 연결되어 있지 않아도 기본 안내는 보여 준다.

import { useEffect, useRef, useState } from 'react';
import { AiError } from '../lib/ai/client';
import { askAboutMedication, MED_BASIC_TIPS, MED_QUESTIONS, type MedAnswer } from '../lib/ai/medQuestion';
import type { AiState } from '../lib/ai/useAi';
import type { GuideItem, HealthRecord, Pet } from '../types';

interface Props {
  ai: AiState;
  pet: Pet;
  record: HealthRecord;
  medName: string;
  photo?: string;
  onClose: () => void;
}

function Items({ title, tone, items }: { title: string; tone: string; items: GuideItem[] }) {
  if (!items.length) return null;
  return (
    <div className={`guide-block ${tone}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item.title + item.detail}>
            <strong>{item.title}</strong>
            {item.detail && ` — ${item.detail}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MedAskDialog({ ai, pet, record, medName, photo, onClose }: Props) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<MedAnswer | null>(null);
  const controller = useRef<AbortController | null>(null);
  const ready = ai.status === 'ready' && !!ai.client;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      controller.current?.abort();
    };
  }, [onClose]);

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || !ai.client || busy) return;
    setQuestion(q);
    setBusy(true);
    setError('');
    setAnswer(null);
    controller.current = new AbortController();
    try {
      setAnswer(await askAboutMedication(ai.client, record, pet, q, controller.current.signal));
    } catch (e) {
      if (!(e instanceof AiError && e.code === 'cancelled')) setError(e instanceof Error ? e.message : 'Claude 호출에 실패했어요.');
    } finally {
      setBusy(false);
    }
  };

  const empty = answer && !answer.summary && !answer.ok.length && !answer.avoid.length && !answer.askVet.length;

  return (
    <div className="modal-back" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal guide" role="dialog" aria-modal="true" aria-label={`${medName} 먹일 때 궁금한 점`} id="med-ask">
        <div className="card-head">
          <h2>
            {photo && <img className="modal-pill" src={photo} alt="" />}
            {medName} · 먹일 때 궁금한 점
          </h2>
          <button type="button" className="btn small-btn" onClick={onClose}>
            닫기
          </button>
        </div>
        <p className="muted small">
          {pet.name}의 기록({record.visitDate} {record.title})을 바탕으로 한 일반 정보예요. 문서에 적힌 지시가 항상 우선입니다.
        </p>

        {ready ? (
          <>
            <div className="btn-row examples">
              {MED_QUESTIONS.map((q) => (
                <button key={q} type="button" className="btn small-btn" disabled={busy} onClick={() => void ask(q)}>
                  {q}
                </button>
              ))}
            </div>
            <form
              className="ask-form"
              onSubmit={(e) => {
                e.preventDefault();
                void ask(question);
              }}
            >
              <input value={question} placeholder="예) 치즈에 싸서 줘도 되나요?" onChange={(e) => setQuestion(e.target.value)} />
              <button type="submit" className="btn primary" disabled={busy || !question.trim()}>
                Claude에게 묻기
              </button>
            </form>
          </>
        ) : (
          <p className="banner">
            Claude를 연결하면 이 약과 {pet.name}의 기록에 맞춰 물어볼 수 있어요.{' '}
            <a className="link" href="#/claude" onClick={onClose}>
              Claude 연결 방법 보기
            </a>
          </p>
        )}

        {busy && (
          <p className="thinking" role="status">
            Claude가 답을 정리하는 중…
          </p>
        )}
        {error && (
          <p className="banner warn" role="alert">
            {error}
          </p>
        )}

        {answer ? (
          <div id="med-answer">
            <p className="answer-q">
              “{answer.question}” <span className="chip chip-ai">AI가 만든 일반 정보</span>
            </p>
            {empty ? (
              <p className="banner">보여 드릴 수 있는 답을 받지 못했어요. 병원이나 약국에 직접 물어봐 주세요.</p>
            ) : (
              <>
                {answer.summary && <p className="answer-summary">{answer.summary}</p>}
                <Items title="같이 줘도 되는 것" tone="good" items={answer.ok} />
                <Items title="피해야 할 것" tone="bad" items={answer.avoid} />
                {answer.askVet.length > 0 && (
                  <div className="guide-block">
                    <h3>병원이나 약국에 확인할 것</h3>
                    <ul>
                      {answer.askVet.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            <p className="guide-foot">
              진단·처방이 아니에요. 용량·횟수는 바꾸지 말고 문서와 수의사의 지시를 따르세요. · 보낸 항목: 종·품종·나이·병명·약 이름·문서의 주의사항 · {answer.model}
            </p>
          </div>
        ) : (
          !busy && <Items title="약을 먹일 때 기본 안내" tone="warn" items={MED_BASIC_TIPS} />
        )}
      </div>
    </div>
  );
}

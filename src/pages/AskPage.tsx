// 기록 조회. 저장한 기록 안에서만 찾아, 답마다 기록 날짜와 원문 근거를 함께 보여 준다. (P1)
// 생성형 상담이 아니다 — 기록에 없는 내용은 답하지 않고 진단·처방을 만들지 않는다.

import { useState, type FormEvent } from 'react';
import { answerFromRecords, type Answer } from '../lib/query';
import type { HealthRecord, Pet } from '../types';

const EXAMPLES = ['마지막 진단명이 뭐였지?', '언제 진단받았지?', '예후 소견 알려줘', '약 용량이 어떻게 돼?'];

export function AskPage({ pet, records }: { pet: Pet; records: HealthRecord[] }) {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);

  const ask = (q: string) => {
    setQuestion(q);
    setAsked(q.trim());
    setAnswer(answerFromRecords(q, records));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <>
      <p className="eyebrow">RECORD-BASED</p>
      <h1>{pet.name}의 기록 조회</h1>
      <p className="lead">저장한 {pet.name}의 기록 안에서만 찾아요. 답마다 기록 날짜와 원문을 함께 보여 드리고, 기록에 없는 내용은 답하지 않습니다.</p>

      <section className="card">
        <form className="ask-form" onSubmit={submit}>
          <input
            id="ask-input"
            value={question}
            placeholder="예) 마지막 진단명이 뭐였지?"
            aria-label="기록에서 찾을 내용"
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button type="submit" className="btn primary">
            기록에서 찾기
          </button>
        </form>
        <div className="btn-row examples">
          {EXAMPLES.map((q) => (
            <button key={q} type="button" className="btn small-btn" onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
      </section>

      {answer && (
        <section className="answer" aria-live="polite">
          <p className="asked">“{asked}”</p>
          <p className={`banner ${answer.kind === 'found' ? 'info' : 'warn'}`} id="answer-message">
            {answer.message}
          </p>
          {answer.needsVet && (
            <p className="banner warn" id="answer-vet">
              이 질문은 진단·처방에 관한 판단이 필요해요. 이 화면은 기록에 적힌 내용만 보여 드리며, 판단은 수의사에게 확인해 주세요.
            </p>
          )}

          {answer.groups.map((group) => (
            <article className="card answer-card" key={group.recordId}>
              <div className="card-head">
                <h2>
                  <span className="record-date">{group.visitDate}</span> {group.recordTitle}
                </h2>
                <a className="link" href={`#/records/${group.recordId}`}>
                  기록 열기
                </a>
              </div>
              <dl className="answer-items">
                {group.items.map((item, i) => (
                  <div key={`${item.fieldKey ?? 'row'}-${i}`}>
                    <dt>{item.label}</dt>
                    <dd>
                      {item.value ? <strong>{item.value}</strong> : <span className="chip chip-unconfirmed">미확인</span>}
                      {item.evidence.length > 0 ? (
                        <blockquote className="quote">
                          <span className="quote-label">원문{item.edited ? ' (보호자가 값을 고침)' : ''}</span>
                          {item.evidence.map((line, n) => (
                            <span key={n} className="quote-line">
                              {line}
                            </span>
                          ))}
                        </blockquote>
                      ) : (
                        <p className="muted small">
                          {item.value ? '보호자가 직접 입력한 값이라 대조할 원문이 없어요.' : '문서에서 찾지 못해 비워 둔 항목이에요.'}
                        </p>
                      )}
                      {item.fieldKey && (
                        <a className="link small" href={`#/records/${group.recordId}/${item.fieldKey}`}>
                          {item.evidence.length > 0 ? '원문에서 위치 보기 ›' : '기록에서 보기 ›'}
                        </a>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="muted small">
                기록 날짜 {group.visitDate} · 출처 {group.source}
              </p>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

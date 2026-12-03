// Claude 연결 안내·설정.

import { useState } from 'react';
import { AI_MODEL, isInsideClaude, loadApiKey, saveApiKey } from '../lib/ai/client';
import type { AiState } from '../lib/ai/useAi';

export function ClaudePage({ ai, onChanged }: { ai: AiState; onChanged: () => void }) {
  const inside = isInsideClaude();
  const [key, setKey] = useState('');
  const hasKey = loadApiKey().length > 0;

  return (
    <>
      <p className="eyebrow">AI ASSIST</p>
      <h1>Claude 연결</h1>
      <p className="lead">Claude를 연결하면 기록을 바탕으로 한 관리 가이드와, 문서를 더 정확하게 다시 읽는 기능을 쓸 수 있어요.</p>

      <section className="card">
        <div className="card-head">
          <h2>연결 상태</h2>
          {ai.status === 'ready' ? (
            <span className="chip chip-read" id="ai-status">
              연결됨 · {ai.client?.label}
            </span>
          ) : ai.status === 'checking' ? (
            <span className="chip chip-edited" id="ai-status">
              확인 중
            </span>
          ) : (
            <span className="chip chip-unconfirmed" id="ai-status">
              연결 안 됨
            </span>
          )}
        </div>
        {inside ? (
          <>
            <p>
              이 페이지는 claude.ai 안에서 열려 있어요. <strong>claude.ai에 로그인한 본인 계정</strong>으로 Claude를 사용하며, 따로 키를 넣을 필요가 없습니다.
            </p>
            <ul className="plain-list">
              <li>처음 사용할 때 claude.ai가 “이 페이지가 Claude를 사용하도록 허용할지” 물어봐요. 허용하면 그 뒤로는 바로 동작합니다.</li>
              <li>사용량은 보고 있는 사람 본인의 Claude 사용량에서 차감돼요.</li>
              <li>요청 모델은 {AI_MODEL}이에요. 계정에서 쓸 수 없는 모델이면 기본 등급 모델이 대신 답합니다.</li>
              {ai.status === 'none' && <li>연결 안 됨으로 보이면 claude.ai에 로그인돼 있는지 확인하고 페이지를 새로 열어 주세요.</li>}
            </ul>
          </>
        ) : (
          <>
            <p>
              가장 쉬운 방법은 이 앱을 <strong>claude.ai에 게시된 페이지</strong>로 여는 거예요. claude.ai에 (구글 계정 등으로) 로그인만 돼 있으면 키 없이 본인 계정의 Claude가 연결됩니다.
            </p>
            <p className="muted">
              지금처럼 내 컴퓨터나 GitHub Pages에서 실행할 때는 그 방식을 쓸 수 없어요. 대신 Claude Console에서 발급한 API 키를 아래에 넣으면 됩니다. (Claude 구독과 API 요금은 별개예요.)
            </p>
            <label className="field">
              <span className="field-label">Claude API 키 {hasKey && <span className="chip chip-read">저장됨</span>}</span>
              <input
                id="api-key"
                type="password"
                autoComplete="off"
                value={key}
                placeholder={hasKey ? '새 키를 넣으면 바뀝니다' : 'sk-ant-…'}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <div className="btn-row">
              <button
                type="button"
                className="btn primary"
                disabled={!key.trim()}
                onClick={() => {
                  saveApiKey(key);
                  setKey('');
                  onChanged();
                }}
              >
                키 저장
              </button>
              {hasKey && (
                <button
                  type="button"
                  className="btn danger-ghost"
                  onClick={() => {
                    saveApiKey('');
                    onChanged();
                  }}
                >
                  키 지우기
                </button>
              )}
              <a className="link" href="https://console.anthropic.com/" target="_blank" rel="noreferrer">
                Claude Console 열기
              </a>
            </div>
            <p className="muted small">키는 이 브라우저에만 저장되고 Claude API를 부를 때만 쓰여요. 브라우저에 키가 남으므로 시연·개인 용도로만 쓰고, 공용 컴퓨터에서는 넣지 마세요.</p>
          </>
        )}
      </section>

      <section className="card">
        <h2>Claude에 보내는 것과 하지 않는 것</h2>
        <ul className="plain-list">
          <li>
            <strong>관리 가이드</strong>: 종류·품종·나이·성별·병명·소견·복약 정보만 보내요. 보호자와 병원 정보는 보내지 않습니다.
          </li>
          <li>
            <strong>문서 다시 읽기</strong>: 문서 사진과 읽은 글자 전체를 보내요. 사진에는 보호자 이름·주소가 들어 있을 수 있으니, 누를 때마다 안내합니다.
          </li>
          <li>
            <strong>사진 읽기</strong>: 내 컴퓨터에서 실행한 앱은 사진을 기기 안에서 읽어요. claude.ai에 게시된 페이지에서는 글자 인식 엔진이 없어 Claude가 사진을 읽으며, 이때 사진이 Claude로 전송됩니다.
          </li>
          <li>관리 가이드는 일반 관리 정보예요. 진단을 내리거나 약·용량을 정하지 않고, 기록에 적힌 수의사 지시를 우선합니다.</li>
        </ul>
      </section>
    </>
  );
}

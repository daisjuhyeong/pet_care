// 원문 패널: 문서 이미지(근거 위치 강조)와 읽은 글자를 보여 준다.
// 오른쪽 항목을 고르면 그 값의 근거가 된 줄을 여기서 표시한다 — "어디서 나온 값인지" 바로 대조할 수 있게.

import { useEffect, useRef, useState } from 'react';
import type { RawDocument } from '../types';

interface Props {
  raw: RawDocument;
  highlightRows: number[];
  /** 강조 중인 항목 이름 (안내 문구용) */
  highlightLabel?: string;
}

export function OriginalPanel({ raw, highlightRows, highlightLabel }: Props) {
  const hasImage = raw.pages.length > 0;
  // 줄의 위치 정보가 없으면(Claude가 읽은 문서) 사진 위에 표시할 수 없으므로 ‘읽은 글자’를 먼저 보여 준다
  const hasPositions = raw.rows.some((row) => row.bbox);
  const [tab, setTab] = useState<'image' | 'text'>(hasImage && hasPositions ? 'image' : 'text');
  const scrollRef = useRef<HTMLDivElement>(null);
  const marked = new Set(highlightRows);

  // 강조된 위치가 패널 안에서 보이도록 스크롤 (페이지 전체는 움직이지 않는다)
  useEffect(() => {
    const box = scrollRef.current;
    const target = box?.querySelector<HTMLElement>('[data-hl="1"]');
    if (!box || !target) return;
    const boxRect = box.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (rect.top < boxRect.top + 8 || rect.bottom > boxRect.bottom - 8) {
      box.scrollTop += rect.top - boxRect.top - box.clientHeight / 2 + rect.height / 2;
    }
  }, [highlightRows, tab]);

  if (raw.source === 'manual') {
    return (
      <section className="card original">
        <h2>원문</h2>
        <p className="muted">직접 입력한 기록이라 대조할 원문이 없어요.</p>
      </section>
    );
  }

  return (
    <section className="card original">
      <div className="original-head">
        <h2>원문</h2>
        {hasImage && (
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'image'} className={tab === 'image' ? 'on' : ''} onClick={() => setTab('image')}>
              문서
            </button>
            <button role="tab" aria-selected={tab === 'text'} className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>
              읽은 글자
            </button>
          </div>
        )}
      </div>
      <p className="original-meta">
        {raw.fileName ? `${raw.fileName} · ` : ''}
        {raw.engine}
      </p>
      <p className={highlightRows.length ? 'hl-note on' : 'hl-note'}>
        {highlightRows.length
          ? `‘${highlightLabel}’ 값을 읽어 온 위치예요.`
          : highlightLabel
            ? `‘${highlightLabel}’ 값은 문서에서 찾지 못했어요.`
            : '오른쪽 항목을 누르면 문서에서 읽어 온 위치를 표시해요.'}
      </p>

      <div className="original-scroll" ref={scrollRef}>
        {tab === 'image' && hasImage
          ? raw.pages.map((page, p) => (
              <div className="page" key={p}>
                <img src={page.dataUrl} alt={`문서 ${p + 1}쪽`} />
                {raw.rows
                  .filter((row) => row.page === p && row.bbox && marked.has(row.index))
                  .map((row) => (
                    <span
                      key={row.index}
                      className="hl-box"
                      data-hl="1"
                      style={{
                        left: `${(row.bbox!.x0 / page.width) * 100}%`,
                        top: `${(row.bbox!.y0 / page.height) * 100}%`,
                        width: `${((row.bbox!.x1 - row.bbox!.x0) / page.width) * 100}%`,
                        height: `${((row.bbox!.y1 - row.bbox!.y0) / page.height) * 100}%`,
                      }}
                    />
                  ))}
              </div>
            ))
          : (
              <ol className="rows">
                {raw.rows.map((row) => (
                  <li key={row.index} className={marked.has(row.index) ? 'hl' : ''} data-hl={marked.has(row.index) ? '1' : undefined}>
                    {row.text}
                  </li>
                ))}
                {raw.rows.length === 0 && <li className="muted">읽은 글자가 없어요.</li>}
              </ol>
            )}
      </div>
    </section>
  );
}

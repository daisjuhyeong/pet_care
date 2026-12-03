// "한눈에 정리" 카드. 문서에 적힌 내용만 틀에 맞춰 보여 주고, 확인이 필요한 항목과 다음 행동을 안내한다.

import type { Summary } from '../lib/summary';
import type { FieldKey } from '../types';

interface Props {
  summary: Summary;
  /** 요약 줄에 마우스를 올렸을 때 (원문 위치 표시용) */
  onHover?: (key: FieldKey) => void;
  /** 확인이 필요한 항목을 눌렀을 때 (그 항목으로 이동) */
  onPick?: (key: FieldKey) => void;
}

export function SummaryCard({ summary, onHover, onPick }: Props) {
  const pick = (key: FieldKey) => () => onPick?.(key);
  const hover = (key: FieldKey) => () => onHover?.(key);
  return (
    <section className="card summary">
      <p className="eyebrow">한눈에 정리</p>
      <p className="headline">{summary.headline}</p>

      {summary.lines.length > 0 && (
        <dl className="summary-lines">
          {summary.lines.map((line) => (
            <div key={line.fieldKey} onMouseEnter={hover(line.fieldKey)} onClick={hover(line.fieldKey)}>
              <dt>{line.label}</dt>
              <dd>{line.text}</dd>
            </div>
          ))}
        </dl>
      )}

      {(summary.missing.length > 0 || summary.toCheck.length > 0) && (
        <div className="pending">
          <p className="pending-title">확인이 필요한 항목 {summary.missing.length + summary.toCheck.length}개</p>
          <ul>
            {summary.toCheck.map((item) => (
              <li key={item.fieldKey}>
                <button type="button" className="link" onClick={pick(item.fieldKey)}>
                  {item.label}
                </button>
                <span> — {item.reason}. 원문과 같은지 봐 주세요.</span>
              </li>
            ))}
            {summary.missing.map((item) => (
              <li key={item.fieldKey}>
                <button type="button" className="link" onClick={pick(item.fieldKey)}>
                  {item.label}
                </button>
                <span> — {item.reason}.</span>
              </li>
            ))}
          </ul>
          {summary.missing.length > 0 && (
            <p className="pending-help">
              모르는 값은 <strong>비워 둔 채 저장</strong>해도 돼요. 추측해서 채우지 말고, 다음 진료 때 수의사에게 확인해 주세요.
            </p>
          )}
        </div>
      )}

      <p className="summary-foot">
        문서에 적힌 내용만 옮겨 정리했어요 · 전체 {summary.totalCount}개 항목 중 {summary.filledCount}개 확인
      </p>
    </section>
  );
}

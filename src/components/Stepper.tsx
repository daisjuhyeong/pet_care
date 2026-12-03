const STEPS = ['문서 선택', '내용 확인', '기록 저장'];

export function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="stepper">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = n === current ? 'now' : n < current ? 'done' : '';
        return (
          <li key={label} className={state} aria-current={n === current ? 'step' : undefined}>
            <span>{n}</span> {label}
          </li>
        );
      })}
    </ol>
  );
}

interface Props {
  eyebrow: string;
  title: string;
  lead: string;
  items: string[];
}

/** 아직 만들지 않은 화면의 자리. 무엇이 들어올지 적어 둔다. */
export function PlaceholderPage({ eyebrow, title, lead, items }: Props) {
  return (
    <>
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
      <section className="card placeholder">
        <span className="chip chip-unconfirmed">준비 중</span>
        <h2>이 화면에 들어올 내용</h2>
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

// 복약 달력. 복약 일정마다 날짜 × 회차 칸을 그리고, 먹였는지를 알약 사진으로 표시한다.
//
// 달력에 올라오는 일정은 "약 이름·1회 용량·투여 횟수가 모두 확인된 기록"에서 만든 것뿐이다 (lib/medication.ts).
// 횟수와 기간은 기록에 적힌 글에서 읽는다. 기간이 미확인이면 우선 7일만 그리고 그렇게 표시한다.

import { useRef } from 'react';
import { addDays, doseKey, durationDays, slotLabels, timesPerDay, UNKNOWN_DURATION_DAYS } from '../lib/medication';
import type { HealthRecord, ScheduleItem } from '../types';

export interface MedPlan {
  item: ScheduleItem;
  record: HealthRecord;
  name: string;
  times: number;
  days: number;
  durationKnown: boolean;
  end: string;
}

export function toMedPlan(item: ScheduleItem, record: HealthRecord): MedPlan {
  const f = record.doc.fields;
  const known = durationDays(f.medDuration.value);
  const days = known ?? UNKNOWN_DURATION_DAYS;
  return { item, record, name: f.medName.value.trim(), times: timesPerDay(f.medFrequency.value), days, durationKnown: known !== null, end: addDays(item.startDate, days - 1) };
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const TONES = ['#2b5b47', '#b24f2c', '#2d5876', '#85560f'];

/** 사진이 없을 때 그리는 알약 그림 */
function PillIcon({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="8" width="18" height="8" rx="4" fill="#fff" stroke={tone} strokeWidth="1.6" />
      <path d="M12 8v8" stroke={tone} strokeWidth="1.6" />
      <rect x="3.8" y="8.8" width="8.2" height="6.4" rx="3.2" fill={tone} opacity=".85" />
    </svg>
  );
}

/** 올린 사진을 작은 정사각형 JPEG 로 줄인다 (저장 공간을 아끼려고) */
async function shrinkPhoto(file: Blob, size = 200): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

interface Props {
  plans: MedPlan[];
  today: string;
  onToggleDose: (id: string, date: string, slot: number, times: number) => void;
  onSetPhoto: (id: string, photo: string | null) => void;
  onAsk: (plan: MedPlan) => void;
}

export function MedCalendar({ plans, today, onToggleDose, onSetPhoto, onAsk }: Props) {
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  if (plans.length === 0) return null;

  const first = plans.map((p) => p.item.startDate).sort()[0];
  const last = plans.map((p) => p.end).sort().slice(-1)[0];
  // 첫 주의 일요일부터 마지막 주의 토요일까지
  const [fy, fm, fd] = first.split('-').map(Number);
  const gridStart = addDays(first, -new Date(fy, fm - 1, fd).getDay());
  const dates: string[] = [];
  for (let d = gridStart; d <= last || dates.length % 7 !== 0; d = addDays(d, 1)) dates.push(d);

  return (
    <section className="card med-calendar" id="med-calendar">
      <div className="card-head">
        <h2>복약 달력</h2>
        <span className="muted small">알약을 누르면 먹였다고 표시해요. 오늘 이후의 칸은 누를 수 없어요.</span>
      </div>

      <ul className="med-legend">
        {plans.map((plan, i) => {
          const f = plan.record.doc.fields;
          const total = plan.days * plan.times;
          const done = (plan.item.doneDoses ?? []).length;
          return (
            <li key={plan.item.id}>
              <button type="button" className="pill-photo big" title="알약 사진 추가" onClick={() => inputs.current[plan.item.id]?.click()}>
                {plan.item.photo ? <img src={plan.item.photo} alt={`${plan.name} 알약 사진`} /> : <PillIcon tone={TONES[i % TONES.length]} />}
              </button>
              <div className="med-legend-text">
                <strong>{plan.name}</strong>
                <span className="muted small">
                  {f.medDose.value.trim()} · {f.medFrequency.value.trim()} · {plan.durationKnown ? f.medDuration.value.trim() : '기간 미확인 (우선 7일만 표시)'}
                </span>
                <span className="muted small">
                  먹인 횟수 {done}/{total}회 · 근거 {plan.record.visitDate} {plan.record.title}
                </span>
              </div>
              <div className="btn-row">
                <input
                  ref={(el) => {
                    inputs.current[plan.item.id] = el;
                  }}
                  type="file"
                  accept="image/*"
                  hidden
                  data-photo-input={plan.name}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) onSetPhoto(plan.item.id, await shrinkPhoto(file));
                  }}
                />
                <button type="button" className="btn small-btn" onClick={() => inputs.current[plan.item.id]?.click()}>
                  {plan.item.photo ? '사진 바꾸기' : '알약 사진 추가'}
                </button>
                <button type="button" className="btn small-btn" data-ask={plan.name} onClick={() => onAsk(plan)}>
                  먹일 때 궁금한 점
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="cal" role="grid" aria-label="복약 달력">
        {WEEKDAYS.map((w) => (
          <div key={w} className="cal-head" role="columnheader">
            {w}
          </div>
        ))}
        {dates.map((date) => {
          const active = plans.filter((p) => date >= p.item.startDate && date <= p.end);
          const [, m, d] = date.split('-').map(Number);
          return (
            <div key={date} role="gridcell" className={`cal-day${date === today ? ' today' : ''}${active.length ? '' : ' off'}`} data-date={date}>
              <span className="cal-date">{d === 1 || date === dates[0] ? `${m}/${d}` : d}{date === today && <em> 오늘</em>}</span>
              {active.map((plan) => {
                const tone = TONES[plans.indexOf(plan) % TONES.length];
                const labels = slotLabels(plan.times);
                return (
                  <div key={plan.item.id} className="cal-row">
                    {labels.map((label, s) => {
                      const taken = (plan.item.doneDoses ?? []).includes(doseKey(date, s + 1));
                      return (
                        <button
                          key={label}
                          type="button"
                          className={`pill-photo dose${taken ? ' taken' : ''}`}
                          disabled={date > today}
                          aria-pressed={taken}
                          aria-label={`${date} ${plan.name} ${label}${taken ? ' 먹임' : ''}`}
                          title={`${plan.name} · ${label}`}
                          onClick={() => onToggleDose(plan.item.id, date, s + 1, plan.times)}
                        >
                          {plan.item.photo ? <img src={plan.item.photo} alt="" /> : <PillIcon tone={tone} />}
                          {taken && <span className="tick">✓</span>}
                          <span className="slot">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { addDays, formatDay, weekStart } from "../logic/dates";
import type { Day } from "../types";

/** The same day in another month, or the last day of it: 31.01. plus one month is 28.02. */
function addMonths(day: Day, n: number): Day {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  return `${last.toISOString().slice(0, 8)}${String(Math.min(d, last.getUTCDate())).padStart(2, "0")}`;
}

const STEPS: Record<string, (day: Day) => Day> = {
  ArrowLeft: (d) => addDays(d, -1),
  ArrowRight: (d) => addDays(d, 1),
  ArrowUp: (d) => addDays(d, -7),
  ArrowDown: (d) => addDays(d, 7),
  PageUp: (d) => addMonths(d, -1),
  PageDown: (d) => addMonths(d, 1),
};

interface Props {
  selected: Day | null;
  now: Day;
  max?: Day;
  onPick: (day: Day) => void;
}

/** One month, Monday first. Arrows move by a day or a week, Page Up and Page Down by a month. */
export function Calendar({ selected, now, max, onPick }: Props) {
  const { t } = useI18n();
  const [cursor, setCursor] = useState(selected ?? now);
  const grid = useRef<HTMLDivElement>(null);
  const [year, month] = cursor.split("-").map(Number);
  const first = weekStart(`${cursor.slice(0, 8)}01`);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const inMonth = (day: Day) => day.slice(0, 7) === cursor.slice(0, 7);

  // focus follows the arrows, and starts on the chosen day
  useEffect(() => {
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [cursor]);

  return (
    <div className="calendar" role="dialog" aria-label={`${t.date.months[month - 1]} ${year}`}>
      <div className="calendar-head">
        <button type="button" className="icon" aria-label={t.date.previousMonth} onClick={() => setCursor(addMonths(cursor, -1))}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m12 5-5 5 5 5" />
          </svg>
        </button>
        <span aria-live="polite">
          {t.date.months[month - 1]} {year}
        </span>
        <button type="button" className="icon" aria-label={t.date.nextMonth} onClick={() => setCursor(addMonths(cursor, 1))}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m8 5 5 5-5 5" />
          </svg>
        </button>
      </div>
      <div
        ref={grid}
        className="calendar-days"
        onKeyDown={(e) => {
          const step = STEPS[e.key];
          if (!step) return;
          e.preventDefault();
          setCursor(step(cursor));
        }}
      >
        {t.date.weekdays.map((name) => (
          <span key={name} className="weekday" aria-hidden="true">
            {name}
          </span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            tabIndex={day === cursor ? 0 : -1}
            aria-label={formatDay(day)}
            aria-pressed={day === selected}
            aria-current={day === now ? "date" : undefined}
            // not the disabled attribute: focus would get lost on the way past these days
            aria-disabled={max !== undefined && day > max ? true : undefined}
            data-outside={inMonth(day) ? undefined : ""}
            onClick={() => (max === undefined || day <= max) && onPick(day)}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
      <button type="button" className="link" onClick={() => onPick(now)}>
        {t.date.today[0].toUpperCase() + t.date.today.slice(1)}
      </button>
    </div>
  );
}

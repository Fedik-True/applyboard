import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, formatDay } from "../logic/dates";
import { computeStats, type WeekCount } from "../logic/stats";
import { CLOSED_LABEL, type Application } from "../types";

const percent = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)} %`);
const whole = (x: number | null) => (x === null ? "–" : String(Math.round(x * 100)));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function StatsView({ apps, now }: { apps: Application[]; now: string }) {
  const stats = useMemo(() => computeStats(apps, now), [apps, now]);
  const { funnel } = stats;

  if (funnel.applied === 0) {
    return (
      <div className="stats-empty">
        <h2>No stats yet</h2>
        <p>They start once you've sent an application. Move a card to Applied, or add one there.</p>
      </div>
    );
  }

  const steps = [
    { label: "Applied", value: funnel.applied },
    { label: "Heard back", value: funnel.heardBack },
    { label: "Interview", value: funnel.interview },
    { label: "Offer", value: funnel.offer },
  ];

  return (
    <div className="stats">
      <section className="tiles" aria-label="Summary">
        <Tile
          label="Applications sent"
          value={String(funnel.applied)}
          note={plural(stats.waiting, "still waiting", "still waiting")}
        />
        <Tile
          label="Heard back"
          value={whole(stats.responseRate)}
          unit="%"
          note={`${funnel.heardBack} of ${funnel.applied}, rejections included`}
        />
        <Tile
          label="Got an interview"
          value={whole(stats.interviewRate)}
          unit="%"
          note={`${funnel.interview} of ${funnel.applied}`}
        />
        <Tile
          label="Typical wait for an answer"
          value={stats.medianDaysToAnswer === null ? "–" : String(Math.round(stats.medianDaysToAnswer))}
          unit={Math.round(stats.medianDaysToAnswer ?? 0) === 1 ? "day" : "days"}
          note="the median, for the ones that answered"
        />
      </section>

      <section className="panel weeks-panel" aria-labelledby="weeks-heading">
        <h2 id="weeks-heading">Applications per week</h2>
        <WeekChart weeks={stats.perWeek} now={now} />
      </section>

      <div className="stack">
        <section className="panel" aria-labelledby="funnel-heading">
          <h2 id="funnel-heading">How far they got</h2>
          <ol className="funnel">
            {steps.map((s) => (
              <li key={s.label}>
                <span className="funnel-label">{s.label}</span>
                <span className="funnel-track">
                  <span className="funnel-bar" style={{ width: `${(s.value / funnel.applied) * 100}%` }} />
                </span>
                <span className="funnel-value">
                  {s.value}
                  {s.label !== "Applied" && <span className="muted"> · {percent(s.value / funnel.applied)}</span>}
                </span>
              </li>
            ))}
          </ol>
          <p className="muted small">
            Counts every application that ever reached the stage, including the ones that ended later.
          </p>
        </section>
        {stats.closed.length > 0 && (
          <section className="panel" aria-labelledby="closed-heading">
            <h2 id="closed-heading">How they ended</h2>
            <ul className="closed-list">
              {stats.closed.map((c) => (
                <li key={c.reason}>
                  <span>{c.reason === "unknown" ? "No reason given" : CLOSED_LABEL[c.reason]}</span>
                  <strong>{c.count}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="panel" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Where the interviews came from</h2>
        <table className="sources">
          <thead>
            <tr>
              <th scope="col">Found on</th>
              <th scope="col" className="num">
                Applied
              </th>
              <th scope="col" className="num">
                Interviews
              </th>
              <th scope="col" className="rate-col">
                <span className="visually-hidden">Interview rate</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.bySource.map((row) => (
              <tr key={row.source}>
                <th scope="row">{row.source}</th>
                <td className="num">{row.applied}</td>
                <td className="num">{row.interview}</td>
                <td className="rate-col">
                  <span className="rate">
                    <span className="rate-track">
                      <span className="rate-bar" style={{ width: `${(row.interview / row.applied) * 100}%` }} />
                    </span>
                    <span className="muted">{percent(row.interview / row.applied)}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {stats.bySource.length > 1 && (
          <p className="muted small">
            With a handful of applications per source, one interview more or less changes the rate a lot.
          </p>
        )}
      </section>
    </div>
  );
}

function Tile({ label, value, unit, note }: { label: string; value: string; unit?: string; note: string }) {
  return (
    <div className="tile">
      <p className="tile-label">{label}</p>
      <p className="tile-value">
        {value}
        {unit && value !== "–" && <span className="unit">{unit}</span>}
      </p>
      <p className="tile-note">{note}</p>
    </div>
  );
}

const H = 200;
const PAD = { top: 12, right: 8, bottom: 28, left: 28 };

/** Draws at the real pixel width, so text stays 11px instead of growing with the chart. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function WeekChart({ weeks, now }: { weeks: WeekCount[]; now: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, W] = useWidth(640);
  const max = Math.max(4, ...weeks.map((w) => w.count));
  const step = max <= 6 ? 1 : max <= 12 ? 2 : 5;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / weeks.length;
  const barW = Math.min(32, slot * 0.5);
  // every week labelled when there's room, every other one when there isn't
  const labelEvery = slot < 48 ? 2 : 1;
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const label = (w: WeekCount, i: number) => (i === weeks.length - 1 ? "This week" : `Week of ${formatDay(w.week, now)}`);
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  // the most recent of the busiest weeks
  const peak = weeks.reduce((best, w, i) => (w.count >= weeks[best].count ? i : best), 0);

  return (
    <figure className="week-chart">
      <div className="chart-wrap" ref={wrapRef}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label={`Applications per week for the last ${weeks.length} weeks, ${total} in total.`}
        >
          {ticks.map((t) => (
            <g key={t} className="grid">
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {weeks.map((w, i) => {
            const x = PAD.left + slot * i + (slot - barW) / 2;
            return (
              <g key={w.week}>
                {w.count > 0 && (
                  <rect
                    className={i === weeks.length - 1 ? "bar current" : "bar"}
                    data-active={hover === i ? "" : undefined}
                    x={x}
                    y={y(w.count)}
                    width={barW}
                    height={y(0) - y(w.count)}
                  />
                )}
                {/* direct labels only where they matter: this week and the busiest one */}
                {w.count > 0 && (i === weeks.length - 1 || i === peak) && (
                  <text className="value" x={x + barW / 2} y={y(w.count) - 6} textAnchor="middle">
                    {w.count}
                  </text>
                )}
                {(weeks.length - 1 - i) % labelEvery === 0 && (
                  <text className="axis-label" x={x + barW / 2} y={H - 8} textAnchor="middle">
                    {i === weeks.length - 1 ? "this week" : formatDay(w.week, now)}
                  </text>
                )}
                {/* the whole column is the hover target, not just the bar */}
                <rect
                  className="hit"
                  x={PAD.left + slot * i}
                  y={PAD.top}
                  width={slot}
                  height={plotH}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover((h) => (h === i ? null : h))}
                />
              </g>
            );
          })}
          <line className="baseline" x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} />
        </svg>
        {hover !== null && (
          <div
            className="tooltip"
            style={{
              left: `${((PAD.left + slot * hover + slot / 2) / W) * 100}%`,
              top: `${(y(weeks[hover].count) / H) * 100}%`,
            }}
          >
            <span>{label(weeks[hover], hover)}</span>
            <strong>{plural(weeks[hover].count, "application", "applications")}</strong>
          </div>
        )}
      </div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Week starting</th>
              <th scope="col" className="num">
                Applications
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <td>
                  {formatDay(w.week, now)} – {formatDay(addDays(w.week, 6), now)}
                </td>
                <td className="num">{w.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

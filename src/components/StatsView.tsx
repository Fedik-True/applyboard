import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, formatDay } from "../logic/dates";
import { computeStats, type WeekCount } from "../logic/stats";
import { useI18n } from "../i18n";
import type { Application } from "../types";

const percent = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)} %`);
const whole = (x: number | null) => (x === null ? "–" : String(Math.round(x * 100)));

export function StatsView({ apps, now }: { apps: Application[]; now: string }) {
  const { t } = useI18n();
  const stats = useMemo(() => computeStats(apps, now), [apps, now]);
  const { funnel } = stats;

  if (funnel.applied === 0) {
    return (
      <div className="stats-empty">
        <h2>{t.stats.emptyTitle}</h2>
        <p>{t.stats.emptyText}</p>
      </div>
    );
  }

  const steps = ["applied", "heardBack", "interview", "offer"] as const;
  const wait = stats.medianDaysToAnswer === null ? null : Math.round(stats.medianDaysToAnswer);

  return (
    <div className="stats">
      <section className="tiles" aria-label={t.stats.summary}>
        <Tile label={t.stats.sent} value={String(funnel.applied)} note={t.stats.waiting(stats.waiting)} />
        <Tile
          label={t.stats.heardBack}
          value={whole(stats.responseRate)}
          unit="%"
          note={t.stats.heardBackNote(funnel.heardBack, funnel.applied)}
        />
        <Tile
          label={t.stats.gotInterview}
          value={whole(stats.interviewRate)}
          unit="%"
          note={t.stats.ofTotal(funnel.interview, funnel.applied)}
        />
        <Tile
          label={t.stats.wait}
          value={wait === null ? "–" : String(wait)}
          unit={t.stats.dayUnit(wait ?? 0)}
          note={t.stats.waitNote}
        />
      </section>

      <section className="panel weeks-panel" aria-labelledby="weeks-heading">
        <h2 id="weeks-heading">{t.stats.perWeek}</h2>
        <WeekChart weeks={stats.perWeek} />
      </section>

      <div className="stack">
        <section className="panel" aria-labelledby="funnel-heading">
          <h2 id="funnel-heading">{t.stats.howFar}</h2>
          <ol className="funnel">
            {steps.map((step) => (
              <li key={step}>
                <span className="funnel-label">{t.stats.funnel[step]}</span>
                <span className="funnel-track">
                  <span className="funnel-bar" style={{ width: `${(funnel[step] / funnel.applied) * 100}%` }} />
                </span>
                <span className="funnel-value">
                  {funnel[step]}
                  {step !== "applied" && <span className="muted"> · {percent(funnel[step] / funnel.applied)}</span>}
                </span>
              </li>
            ))}
          </ol>
          <p className="muted small">{t.stats.howFarNote}</p>
        </section>
        {stats.closed.length > 0 && (
          <section className="panel" aria-labelledby="closed-heading">
            <h2 id="closed-heading">{t.stats.howEnded}</h2>
            <ul className="closed-list">
              {stats.closed.map((c) => (
                <li key={c.reason}>
                  <span>{c.reason === "unknown" ? t.stats.noReason : t.closedReason[c.reason]}</span>
                  <strong>{c.count}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="panel" aria-labelledby="sources-heading">
        <h2 id="sources-heading">{t.stats.sources}</h2>
        <table className="sources">
          <thead>
            <tr>
              <th scope="col">{t.stats.foundOn}</th>
              <th scope="col" className="num">
                {t.stats.applied}
              </th>
              <th scope="col" className="num">
                {t.stats.interviews}
              </th>
              <th scope="col" className="rate-col">
                <span className="visually-hidden">{t.stats.interviewRate}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.bySource.map((row) => (
              <tr key={row.source}>
                <th scope="row">{row.source || t.stats.unknownSource}</th>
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
        {stats.bySource.length > 1 && <p className="muted small">{t.stats.sourcesNote}</p>}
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

/** 1, 2, 5, 10, 20, 50…: the first that keeps the axis to about six lines, however many applications there are. */
function tickStep(max: number): number {
  for (let size = 1; ; size *= 10) {
    const step = [size, 2 * size, 5 * size].find((s) => max / s <= 6);
    if (step) return step;
  }
}

function WeekChart({ weeks }: { weeks: WeekCount[] }) {
  const { t } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, W] = useWidth(640);
  const max = Math.max(4, ...weeks.map((w) => w.count));
  const step = tickStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / weeks.length;
  const barW = Math.min(32, slot * 0.5);
  // a full date takes about 60 pixels: label every week when there's room, fewer when there isn't
  const labelEvery = Math.ceil(68 / slot);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const label = (w: WeekCount, i: number) => (i === weeks.length - 1 ? t.stats.thisWeek : t.stats.weekOf(formatDay(w.week)));
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  // the most recent of the busiest weeks
  const peak = weeks.reduce((best, w, i) => (w.count >= weeks[best].count ? i : best), 0);

  return (
    <figure className="week-chart">
      <div className="chart-wrap" ref={wrapRef}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t.stats.chartLabel(weeks.length, total)}>
          {ticks.map((tick) => (
            <g key={tick} className="grid">
              <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} />
              <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {tick}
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
                    {i === weeks.length - 1 ? t.stats.thisWeek : formatDay(w.week)}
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
            <strong>{t.stats.applications(weeks[hover].count)}</strong>
          </div>
        )}
      </div>
      <details className="as-table">
        <summary>{t.stats.asTable}</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{t.stats.weekStarting}</th>
              <th scope="col" className="num">
                {t.stats.applicationsColumn}
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <td>
                  {formatDay(w.week)} – {formatDay(addDays(w.week, 6))}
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

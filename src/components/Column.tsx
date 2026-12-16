import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useI18n } from "../i18n";
import { STAGES, type Application, type Stage } from "../types";
import { Card } from "./Card";

interface Props {
  id: string;
  stage: Stage;
  apps: Application[];
  total: number;
  filtered: boolean;
  now: string;
  onOpen: (id: string) => void;
  onAdd: (stage: Stage) => void;
}

export function Column({ id, stage, apps, total, filtered, now, onOpen, onAdd }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: filtered });
  const { t } = useI18n();
  const info = t.stage[stage];
  const headingId = `${id}-heading`;

  return (
    <section className="column" data-stage={stage} data-over={isOver ? "" : undefined} aria-labelledby={headingId}>
      <header className="column-head">
        <h2 id={headingId}>
          <span className="num" aria-hidden="true">
            {String(STAGES.indexOf(stage) + 1).padStart(2, "0")}
          </span>
          <span>{info.label}</span>
        </h2>
        <span className="right">
          <span className="total" aria-label={filtered ? t.column.shown(apps.length, total) : t.column.cards(total)}>
            {filtered && <span className="of">{t.column.of(apps.length)}</span>}
            {total}
          </span>
          <button type="button" className="icon" onClick={() => onAdd(stage)} aria-label={t.column.addTo(info.label)}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 4v12M4 10h12" />
            </svg>
          </button>
        </span>
      </header>
      <SortableContext id={id} items={apps.map((a) => a.id)} strategy={verticalListSortingStrategy} disabled={filtered}>
        <ol ref={setNodeRef} className="cards">
          {apps.map((app) => (
            <Card key={app.id} app={app} now={now} onOpen={onOpen} />
          ))}
          {apps.length === 0 && <li className="empty">{filtered ? t.column.noMatches : info.empty}</li>}
        </ol>
      </SortableContext>
    </section>
  );
}

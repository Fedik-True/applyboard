import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo } from "react";
import { attentionFor } from "../logic/attention";
import { daysBetween } from "../logic/dates";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";
import type { Application } from "../types";

function footnote(app: Application, now: string, t: Messages): string {
  if (app.stage === "closed") return app.closedReason ? t.closedReason[app.closedReason] : t.card.closed;
  if (app.stage === "wishlist") return t.card.added(daysBetween(app.createdOn, now));
  return app.appliedOn ? t.card.applied(daysBetween(app.appliedOn, now)) : "";
}

export function CardBody({ app, now }: { app: Application; now: string }) {
  const { t } = useI18n();
  const attention = attentionFor(app, now, t);
  return (
    <>
      <p className="company">{app.company}</p>
      <p className="role">{app.role}</p>
      {app.location && <p className="meta">{app.location}</p>}
      {attention && (
        <p className="due" data-kind={attention.kind}>
          <span className="mark" aria-hidden="true" />
          <span>
            {attention.label}
            {attention.what && <span className="what">: {attention.what}</span>}
          </span>
        </p>
      )}
      <p className="foot" data-reason={app.closedReason ?? undefined}>
        {footnote(app, now, t)}
      </p>
    </>
  );
}

interface Props {
  app: Application;
  now: string;
  onOpen: (id: string) => void;
}

export const Card = memo(function Card({ app, now, onOpen }: Props) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: app.id });
  const style = { transform: CSS.Translate.toString(transform), transition };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="card"
      data-stage={app.stage}
      data-dragging={isDragging ? "" : undefined}
      {...attributes}
      {...listeners}
      // while searching a card can't be dragged, but it still opens, so it isn't disabled
      aria-disabled={undefined}
      aria-roledescription={t.card.role}
      aria-label={`${app.company}, ${app.role}`}
      onClick={() => onOpen(app.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !isDragging) {
          e.preventDefault();
          onOpen(app.id);
          return;
        }
        listeners?.onKeyDown?.(e);
      }}
    >
      <CardBody app={app} now={now} />
    </li>
  );
});

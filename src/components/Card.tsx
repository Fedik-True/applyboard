import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo } from "react";
import { attentionFor } from "../logic/attention";
import { daysBetween, duration } from "../logic/dates";
import { CLOSED_LABEL, type Application } from "../types";

function ago(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${duration(days)} ago`;
}

function footnote(app: Application, now: string): string {
  if (app.stage === "closed") return app.closedReason ? CLOSED_LABEL[app.closedReason] : "Closed";
  if (app.stage === "wishlist") return `Added ${ago(daysBetween(app.createdOn, now))}`;
  return app.appliedOn ? `Applied ${ago(daysBetween(app.appliedOn, now))}` : "";
}

export function CardBody({ app, now }: { app: Application; now: string }) {
  const attention = attentionFor(app, now);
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
        {footnote(app, now)}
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
      aria-roledescription="application card"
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

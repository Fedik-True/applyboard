import { useState } from "react";
import { FOLLOW_UP_AFTER, type UpNextItem } from "../logic/attention";

interface Props {
  items: UpNextItem[];
  now: string;
  onOpen: (id: string) => void;
  onFollowedUp: (id: string) => void;
  onNoReply: (id: string) => void;
}

const SHOWN = 4;

export function UpNext({ items, onOpen, onFollowedUp, onNoReply }: Props) {
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, SHOWN);

  return (
    <section className="upnext" aria-labelledby="upnext-heading">
      <h2 id="upnext-heading">Up next {items.length > 0 && <span className="count">{items.length}</span>}</h2>
      {items.length === 0 ? (
        <p className="calm">
          Nothing due. A nudge shows up here when an application has had no reply for {FOLLOW_UP_AFTER} days, or a step you
          planned is coming up.
        </p>
      ) : (
        <ul>
          {list.map(({ app, attention }) => (
            <li key={app.id} data-kind={attention.kind}>
              <button type="button" className="upnext-open" onClick={() => onOpen(app.id)}>
                <span className="mark" aria-hidden="true" />
                <span className="when">{attention.label}</span>
                <span className="who">
                  <strong>{app.company}</strong>
                  {attention.what ? ` · ${attention.what}` : ` · ${app.role}`}
                </span>
              </button>
              {attention.kind === "follow-up" && (
                <button
                  type="button"
                  className="small"
                  onClick={() => onFollowedUp(app.id)}
                  title={`Hides this for another ${FOLLOW_UP_AFTER} days`}
                >
                  I followed up
                </button>
              )}
              {attention.kind === "stale" && (
                <span className="stale-actions">
                  <button type="button" className="small" onClick={() => onFollowedUp(app.id)}>
                    I followed up
                  </button>
                  <button type="button" className="small" onClick={() => onNoReply(app.id)}>
                    Close as no reply
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && (
        <button type="button" className="link more" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

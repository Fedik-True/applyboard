import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoardView } from "./components/BoardView";
import { Editor, type EditorTarget } from "./components/Editor";
import { DataMenu } from "./components/DataMenu";
import { StatsView } from "./components/StatsView";
import { UpNext } from "./components/UpNext";
import { upNext } from "./logic/attention";
import { matches } from "./logic/board";
import { today } from "./logic/dates";
import { demoApps } from "./demo";
import { useBoard } from "./logic/storage";
import type { Stage } from "./types";

type View = "board" | "stats";

/** The date changes at midnight even if the tab stays open. */
function useToday(): string {
  const [day, setDay] = useState(() => today());
  useEffect(() => {
    const timer = window.setInterval(() => setDay(today()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return day;
}

export default function App() {
  const now = useToday();
  const [state, dispatch] = useBoard(now);
  const [view, setView] = useState<View>("board");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => state.apps.filter((a) => matches(a, query)), [state.apps, query]);
  const attention = useMemo(() => upNext(state.apps, now), [state.apps, now]);
  const sources = useMemo(
    () => [...new Set(state.apps.map((a) => a.source.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [state.apps],
  );

  const open = useCallback((id: string) => setEditing({ kind: "edit", id }), []);
  const addTo = useCallback((stage: Stage) => setEditing({ kind: "new", stage }), []);

  // n: new application, /: search. Not while typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || editing) return;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "n") {
        e.preventDefault();
        addTo("wishlist");
      } else if (e.key === "/") {
        e.preventDefault();
        setView("board");
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addTo, editing]);

  const editingApp = editing?.kind === "edit" ? state.apps.find((a) => a.id === editing.id) : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="logo">
            <rect className="bar" x="0" y="0" width="6" height="24" />
            <rect className="bar" x="9" y="0" width="6" height="16" />
            <rect className="bar hot" x="18" y="0" width="6" height="9" />
          </svg>
          <h1>applyboard</h1>
        </div>

        <nav className="tabs" aria-label="View">
          <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}>
            Board
          </button>
          <button type="button" aria-pressed={view === "stats"} onClick={() => setView("stats")}>
            Stats
          </button>
        </nav>

        <div className="actions">
          {view === "board" && (
            <label className="search">
              <span className="visually-hidden">Search applications</span>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.2 13.2 3.8 3.8" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              />
            </label>
          )}
          <DataMenu
            apps={state.apps}
            now={now}
            onImport={(apps) => {
              dispatch({ type: "replace", apps, demo: false });
              setNotice(`Imported ${apps.length} ${apps.length === 1 ? "application" : "applications"}.`);
            }}
            onExampleData={() => dispatch({ type: "replace", apps: demoApps(now), demo: true })}
            onClear={() => dispatch({ type: "replace", apps: [], demo: false })}
            onNotice={setNotice}
          />
          <button type="button" className="primary" onClick={() => addTo("wishlist")} aria-keyshortcuts="n">
            <span aria-hidden="true">+</span> Add
          </button>
        </div>
      </header>

      {state.demo && (
        <div className="banner" role="note">
          <p>
            <strong>This is example data</strong> so you can see how it works. Your own board is saved in this browser and nowhere
            else.
          </p>
          <div className="banner-actions">
            <button type="button" className="primary" onClick={() => dispatch({ type: "replace", apps: [], demo: false })}>
              Start my own board
            </button>
            <button type="button" onClick={() => dispatch({ type: "keepExamples" })}>
              Keep the examples
            </button>
          </div>
        </div>
      )}

      <main>
        {view === "board" ? (
          <>
            <UpNext
              items={attention}
              now={now}
              onOpen={open}
              onFollowedUp={(id) => dispatch({ type: "followedUp", id, today: now })}
              onNoReply={(id) =>
                dispatch({ type: "update", id, patch: { stage: "closed", closedReason: "no-reply" }, today: now })
              }
            />
            {query && (
              <p className="search-result" role="status">
                {visible.length === 0
                  ? `Nothing matches “${query}”.`
                  : `${visible.length} of ${state.apps.length} match “${query}”.`}{" "}
                <button type="button" className="link" onClick={() => setQuery("")}>
                  Clear
                </button>
              </p>
            )}
            <BoardView
              apps={state.apps}
              visible={visible}
              now={now}
              onOpen={open}
              onAdd={addTo}
              onMove={(id, stage, beforeId) => dispatch({ type: "move", id, stage, beforeId, today: now })}
            />
          </>
        ) : (
          <StatsView apps={state.apps} now={now} />
        )}
      </main>

      <footer className="footer">
        Saved in this browser only. Export a backup from the menu now and then, and before clearing browser data.
      </footer>

      {editing && (
        <Editor
          target={editing}
          app={editingApp}
          now={now}
          sources={sources}
          onClose={() => setEditing(null)}
          onSave={(draft) => {
            if (editing.kind === "new") dispatch({ type: "add", draft, today: now });
            else dispatch({ type: "update", id: editing.id, patch: draft, today: now });
            setEditing(null);
          }}
          onDelete={() => {
            if (editing.kind === "edit") dispatch({ type: "remove", id: editing.id });
            setEditing(null);
          }}
        />
      )}

      <div className="toasts" aria-live="polite">
        {state.deleted && (
          <Toast key={state.deleted.app.id} onTimeout={() => dispatch({ type: "dismissUndo" })}>
            Deleted {state.deleted.app.company}.
            <button type="button" className="link" onClick={() => dispatch({ type: "undoRemove" })}>
              Undo
            </button>
          </Toast>
        )}
        {notice && (
          <Toast key={notice} onTimeout={() => setNotice(null)}>
            {notice}
          </Toast>
        )}
      </div>
    </div>
  );
}

function Toast({ children, onTimeout }: { children: React.ReactNode; onTimeout: () => void }) {
  const callback = useRef(onTimeout);
  callback.current = onTimeout;
  useEffect(() => {
    const timer = window.setTimeout(() => callback.current(), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className="toast">{children}</div>;
}

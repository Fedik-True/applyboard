import { Component } from "react";
import { initialLang, MESSAGES } from "../i18n/languages";

/**
 * Without this, an error while drawing leaves a blank page. The board is saved after every change,
 * so a reload is all it takes, and the page should say so.
 */
export class ErrorBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const t = MESSAGES[initialLang()].app;
    return (
      <main role="alert">
        <div className="stats-empty">
          <h2>{t.crashedTitle}</h2>
          <p>{t.crashedText}</p>
          <p className="small">
            <button type="button" className="primary" onClick={() => window.location.reload()}>
              {t.reload}
            </button>
          </p>
        </div>
      </main>
    );
  }
}

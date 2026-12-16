import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { AI, type AiName } from "../logic/ai";
import { openLogin, type AiState } from "../logic/helper";
import { Dialog } from "./Dialog";

function Command({ text }: { text: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="command">
      <code>{text}</code>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => {}, // not allowed: the text can still be selected
          )
        }
      >
        {copied ? t.ai.copied : t.ai.copy}
      </button>
    </div>
  );
}

/** Whether a terminal with the sign-in has been opened: null when nobody has tried yet. */
export type Opened = boolean | null;

interface StepsProps {
  ai: AiName;
  state: AiState;
  opened: Opened;
  onOpened: (opened: Opened) => void;
  /** Looks again whether it's signed in. */
  onCheck: () => Promise<unknown>;
}

/** How to install the assistant and sign in to it from a terminal. Notices by itself once it's done. */
export function ConnectionSteps({ ai, state, opened, onOpened, onCheck }: StepsProps) {
  const { t } = useI18n();
  const info = AI[ai];
  const { problem, platform } = state;
  const missing = problem === "ai-missing";
  const windows = platform === "win32";

  useEffect(() => {
    if (!problem) return;
    // the next look waits for the last one: a slow program would pile up otherwise
    let timer = 0;
    const look = () => {
      timer = window.setTimeout(() => void onCheck().finally(() => timer && look()), 4000);
    };
    look();
    return () => {
      window.clearTimeout(timer);
      timer = 0;
    };
  }, [problem, onCheck]);

  return (
    <>
      <ol className="steps">
        {missing && (
          <li>
            <p>{windows ? t.ai.installWindows(info) : t.ai.install(info)}</p>
            <Command text={windows ? info.install.windows : info.install.other} />
          </li>
        )}
        <li>
          <p>{problem === "no-subscription" ? t.ai.loginPlan(info) : t.ai.login}</p>
          <Command text={info.login} />
          {!missing && (
            <button type="button" className="primary" data-first onClick={() => void openLogin(ai).then(onOpened)}>
              {t.ai.openTerminal}
            </button>
          )}
          {opened !== null && !missing && (
            <p className="hint" role="status">
              {opened ? t.ai.opened : t.ai.byHand}
            </p>
          )}
        </li>
        <li>
          <p>{t.ai.browser}</p>
        </li>
      </ol>
      <p className="hint">
        {t.ai.needs(info)} {t.ai.privacy(info)}
      </p>
    </>
  );
}

interface DialogProps extends StepsProps {
  onClose: () => void;
}

export function ConnectionDialog({ onClose, ...steps }: DialogProps) {
  const { t } = useI18n();
  const [checking, setChecking] = useState(false);
  const info = AI[steps.ai];

  if (!steps.state.problem) {
    return (
      <Dialog
        title={t.ai.title(info)}
        onClose={onClose}
        onSubmit={onClose}
        footer={
          <>
            <span className="spacer" />
            <button type="submit" className="primary" data-first>
              {t.ai.done}
            </button>
          </>
        }
      >
        <p role="status">{t.ai.ready(info)}</p>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={t.ai.title(info)}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t.ai.later}
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => {
              setChecking(true);
              void steps.onCheck().finally(() => setChecking(false));
            }}
          >
            {checking ? t.ai.checking : t.ai.check}
          </button>
        </>
      }
    >
      <p>{t.ai.why(info)}</p>
      <ConnectionSteps {...steps} />
    </Dialog>
  );
}

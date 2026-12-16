import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { Account, Sync } from "../logic/account";
import { clockTime, formatDay, today } from "../logic/dates";
import { changePassword, register, resetPassword, ServerError, signIn, type AccountError } from "../logic/server";
import { Dialog } from "./Dialog";

interface Props {
  account: Account;
  sync: Sync;
  onClose: () => void;
  onNotice: (text: string) => void;
}

/** Shorter ones are too easy to guess; the server asks for the same. */
export const MIN_PASSWORD = 10;

export function AccountButton({ account, sync, onClick }: { account: Account; sync: Sync; onClick: () => void }) {
  const { t } = useI18n();
  const trouble = account.user && sync.state !== "synced" && sync.state !== "syncing";
  const label = account.user ? `${t.account.title}: ${account.user.email}` : t.account.signIn;
  return (
    <button
      type="button"
      className="icon account-button"
      aria-label={trouble ? `${label}. ${t.account.notSynced}` : label}
      title={label}
      onClick={onClick}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="6.8" r="3.2" />
        <path d="M3.8 17c.6-3.4 3-5 6.2-5s5.6 1.6 6.2 5" />
      </svg>
      {account.user && <span className={trouble ? "dot trouble" : "dot"} aria-hidden="true" />}
    </button>
  );
}

/** Runs something that talks to the server: one at a time, and says what went wrong. */
function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      if (!(e instanceof ServerError)) console.error(e);
      setError(e instanceof ServerError ? e.kind : "server");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function Failure({ error }: { error: AccountError | null }) {
  const { t } = useI18n();
  return error ? (
    <p className="error" role="alert">
      {t.account.errors[error]}
    </p>
  ) : null;
}

interface PasswordProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  kind: "current-password" | "new-password";
  first?: boolean;
  hint?: string;
}

function Password({ label, value, onChange, kind, first, hint }: PasswordProps) {
  return (
    <label>
      {label}
      <input
        type="password"
        name={kind}
        autoComplete={kind}
        value={value}
        maxLength={72}
        data-first={first || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function AccountDialog({ account, sync, onClose, onNotice }: Props) {
  return account.user ? (
    <Profile account={account} sync={sync} onClose={onClose} onNotice={onNotice} />
  ) : (
    <SignIn account={account} onClose={onClose} />
  );
}

type Mode = "signIn" | "register" | "reset";

function SignIn({ account, onClose }: Pick<Props, "account" | "onClose">) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const { busy, error, setError, run } = useRequest();
  const closed = useRef(false);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword("");
  };

  function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("email");
    if (mode === "signIn" && !password) return setError("credentials");
    if (mode !== "signIn" && password.length < MIN_PASSWORD) return setError("password");
    if (mode !== "signIn" && !code.trim()) return setError("invite");
    void run(async () => {
      const work = { signIn, register, reset: resetPassword }[mode];
      const user = await work(email.trim(), password, code);
      if (!closed.current) account.signedIn(user);
    });
  }

  const close = () => {
    closed.current = true;
    onClose();
  };

  return (
    <Dialog
      title={t.account[mode]}
      onClose={close}
      onSubmit={submit}
      footer={
        <>
          <span className="spacer" />
          <button type="button" onClick={close}>
            {t.account.without}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t.account.working : t.account[mode]}
          </button>
        </>
      }
    >
      <p className="hint">{t.account.about[mode]}</p>
      <label>
        {t.account.email}
        <input
          type="email"
          name="email"
          autoComplete="username"
          maxLength={200}
          data-first
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <Password
        label={mode === "reset" ? t.account.newPassword : t.account.password}
        kind={mode === "signIn" ? "current-password" : "new-password"}
        value={password}
        onChange={setPassword}
        hint={mode === "signIn" ? undefined : t.account.passwordHint(MIN_PASSWORD)}
      />
      {mode !== "signIn" && (
        <label>
          {t.account.code}
          <input
            name="code"
            autoComplete="off"
            spellCheck={false}
            maxLength={60}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <Failure error={error} />
      <p className="account-links">
        {(["signIn", "register", "reset"] as const)
          .filter((other) => other !== mode)
          .map((other) => (
            <button key={other} type="button" className="link" onClick={() => go(other)}>
              {t.account.switchTo[other]}
            </button>
          ))}
      </p>
    </Dialog>
  );
}

function Profile({ account, sync, onClose, onNotice }: Props) {
  const { t } = useI18n();
  const [panel, setPanel] = useState<"password" | "delete" | "leave" | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, error, setError, run } = useRequest();
  const email = account.user?.email ?? "";

  const show = (which: typeof panel) => {
    setPanel(which);
    setError(null);
    setCurrent("");
    setNext("");
  };

  const signOut = () =>
    run(async () => {
      // what isn't on the server yet would be lost with the copy on this device
      if (sync.waiting && !(await sync.run())) return show("leave");
      await account.signOut();
    });

  function submit() {
    if (panel === "password") {
      if (next.length < MIN_PASSWORD) return setError("password");
      void run(async () => {
        await changePassword(email, current, next);
        show(null);
        onNotice(t.account.passwordChanged);
      });
    } else if (panel === "delete") {
      void run(() => account.remove(current));
    }
  }

  const state =
    sync.state === "synced" && sync.at && !sync.waiting
      ? t.account.synced(`${formatDay(today(sync.at))} ${clockTime(sync.at)}`)
      : sync.state === "synced" || sync.state === "syncing"
        ? t.account.syncing
        : t.account.errors[sync.state];

  return (
    <Dialog
      title={t.account.title}
      onClose={onClose}
      onSubmit={submit}
      footer={
        panel === "password" || panel === "delete" ? (
          <>
            <span className="spacer" />
            <button type="button" onClick={() => show(null)}>
              {t.editor.cancel}
            </button>
            <button type="submit" className={panel === "delete" ? "danger" : "primary"} disabled={busy}>
              {busy ? t.account.working : panel === "delete" ? t.account.remove : t.account.changePassword}
            </button>
          </>
        ) : panel === "leave" ? (
          <>
            <span className="spacer" />
            <button type="button" onClick={() => show(null)}>
              {t.editor.cancel}
            </button>
            <button type="button" className="danger" onClick={() => run(account.signOut)}>
              {t.account.leaveAnyway}
            </button>
          </>
        ) : (
          <>
            <span className="spacer" />
            <button type="button" onClick={onClose} data-first>
              {t.editor.close}
            </button>
            <button type="button" onClick={signOut} disabled={busy}>
              {busy ? t.account.working : t.account.signOut}
            </button>
          </>
        )
      }
    >
      <p>
        <strong>{email}</strong>
      </p>
      <p role="status">
        {state}
        {sync.waiting > 0 && sync.state !== "syncing" && ` ${t.account.waiting(sync.waiting)}`}
      </p>
      {panel === "password" && (
        <>
          <Password label={t.account.currentPassword} kind="current-password" value={current} onChange={setCurrent} />
          <Password
            label={t.account.newPassword}
            kind="new-password"
            value={next}
            onChange={setNext}
            hint={t.account.passwordHint(MIN_PASSWORD)}
          />
        </>
      )}
      {panel === "delete" && (
        <>
          <p>{t.account.removeWarning}</p>
          <Password label={t.account.currentPassword} kind="current-password" value={current} onChange={setCurrent} />
        </>
      )}
      {panel === "leave" && <p role="alert">{t.account.leaveWarning(sync.waiting)}</p>}
      <Failure error={error} />
      {panel === null && (
        <p className="account-links">
          {sync.state === "expired" && (
            <button type="button" className="link" onClick={signOut}>
              {t.account.signInAgain}
            </button>
          )}
          <button type="button" className="link" onClick={() => void sync.run()}>
            {t.account.syncNow}
          </button>
          <button type="button" className="link" onClick={() => show("password")}>
            {t.account.changePassword}
          </button>
          <button type="button" className="link danger-text" onClick={() => show("delete")}>
            {t.account.remove}
          </button>
        </p>
      )}
    </Dialog>
  );
}

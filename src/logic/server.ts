import type { SupabaseClient } from "@supabase/supabase-js";
import type { Change, Item } from "./sync";

/*
 * The account server (Supabase). The client library is loaded with the first request, so somebody who
 * only uses the board never downloads it and never contacts the server.
 */

const URL = import.meta.env.VITE_SUPABASE_URL ?? "";
const KEY = import.meta.env.VITE_SUPABASE_KEY ?? "";

export const accountsAvailable = Boolean(URL && KEY);

export interface User {
  id: string;
  email: string;
}

export const ACCOUNT_ERRORS = [
  "offline",
  "credentials",
  "invite",
  "exists",
  "no-account",
  "email",
  "password",
  "too-often",
  "expired",
  "server",
] as const;
export type AccountError = (typeof ACCOUNT_ERRORS)[number];

export class ServerError extends Error {
  constructor(
    public kind: AccountError,
    detail = "",
  ) {
    super(`${kind}${detail ? `: ${detail}` : ""}`);
  }
}

let loading: Promise<SupabaseClient> | null = null;

function client(): Promise<SupabaseClient> {
  loading ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL, KEY, { auth: { detectSessionInUrl: false } }),
  );
  // without a connection the library itself may fail to load; the next attempt has to try again
  loading.catch(() => (loading = null));
  return loading.catch(() => {
    throw new ServerError("offline");
  });
}

interface Failure {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

export function explain(error: Failure, status = error.status): ServerError {
  const { code = "", message = "", name = "" } = error;
  if (code === "invalid_credentials") return new ServerError("credentials");
  if (code === "weak_password" || code === "same_password") return new ServerError("password", message);
  if (status === 429) return new ServerError("too-often");
  if (status === 401 || /session|refresh_token|PGRST30|bad_jwt/i.test(`${code} ${name}`))
    return new ServerError("expired", message);
  if (name === "AuthRetryableFetchError" || !status) return new ServerError("offline", message);
  return new ServerError("server", `${status} ${code} ${message}`);
}

/** Calls the "account" function, for what needs an invitation or the password again. */
async function callAccount(body: object, token = KEY): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${URL}/functions/v1/account`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: KEY, authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ServerError("offline");
  }
  if (response.ok) return;
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  if (error === "signed-out") throw new ServerError("expired");
  const known = ACCOUNT_ERRORS.find((kind) => kind === error);
  throw new ServerError(known ?? (response.status === 429 ? "too-often" : "server"), `${response.status} ${error ?? ""}`);
}

export async function signIn(email: string, password: string): Promise<User> {
  const { data, error } = await (await client()).auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw explain(error);
  return { id: data.user.id, email: data.user.email ?? email.trim() };
}

/** Both need an invitation code and end up signed in. */
export async function register(email: string, password: string, code: string): Promise<User> {
  await callAccount({ action: "register", email, password, code });
  return signIn(email, password);
}

export async function resetPassword(email: string, password: string, code: string): Promise<User> {
  await callAccount({ action: "reset", email, password, code });
  return signIn(email, password);
}

/** Of this very account: another tab may have signed in as somebody else a moment ago. */
async function token(account: string): Promise<string> {
  const { data, error } = await (await client()).auth.getSession();
  if (error) throw explain(error);
  if (data.session?.user.id !== account) throw new ServerError("expired");
  return data.session.access_token;
}

/** Asks for the current password too: an app left open isn't enough to take over the account. */
export async function changePassword(email: string, current: string, next: string): Promise<void> {
  await signIn(email, current);
  const { error } = await (await client()).auth.updateUser({ password: next });
  if (error) throw explain(error);
}

export async function deleteAccount(account: string, password: string): Promise<void> {
  await callAccount({ action: "delete", password }, await token(account));
}

/** On this device only; the others stay signed in. */
export async function signOut(): Promise<void> {
  await (await client()).auth.signOut({ scope: "local" });
}

const PAGE = 500;

/** Everything that has changed on the server since. */
export async function pull(account: string, cursor: number): Promise<Item[]> {
  await token(account);
  const supabase = await client();
  const items: Item[] = [];
  for (;;) {
    const { data, error, status } = await supabase
      .from("items")
      .select("id, data, position, deleted, rev")
      .gt("rev", items.at(-1)?.rev ?? cursor)
      .order("rev")
      .limit(PAGE)
      // the app tries again by itself, and says so in the meantime
      .retry(false);
    if (error) throw explain(error, status);
    items.push(...(data as Item[]));
    if (data.length < PAGE) return items;
  }
}

/** Stores the changes nobody else was faster with, and says which those were. */
export async function push(account: string, changes: Change[]): Promise<{ id: string; rev: number }[]> {
  await token(account);
  const supabase = await client();
  const accepted: { id: string; rev: number }[] = [];
  for (let i = 0; i < changes.length; i += PAGE) {
    const part = changes.slice(i, i + PAGE).map(({ id, data, position, deleted, rev }) => ({ id, data, position, deleted, rev }));
    const { data, error, status } = await supabase.rpc("push_items", { changes: part });
    if (error) throw explain(error, status);
    accepted.push(...(data as { id: string; rev: number }[]));
  }
  return accepted;
}

/*
 * Who may do what on the account server. Runs against the local copy only:
 *   npx supabase start && node tests/accounts.local.mjs
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const info = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const { API_URL: url, PUBLISHABLE_KEY: key } = info;
assert.match(url, /^http:\/\/(127\.0\.0\.1|localhost):/, "only ever against this computer");

const sql = (query) =>
  execFileSync("docker", ["exec", "supabase_db_applyboard", "psql", "-U", "postgres", "-tAc", query], {
    encoding: "utf8",
  }).trim();
const invite = (email) => sql(`select private.new_invite(${email ? `'${email}'` : ""})`);
const account = async (body, token = key) => {
  const response = await fetch(`${url}/functions/v1/account`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return [response.status, (await response.json()).error ?? "ok"];
};
const client = () => createClient(url, key, { auth: { persistSession: false } });
const run = Math.random().toString(36).slice(2, 8);
const [anna, boris] = ["anna", "boris"].map((name) => `${name}-${run}@example.test`);
const password = `test-${run}-password`;
const card = (name) => ({ id: `card:${name}`, data: { company: name }, position: 1, deleted: false, rev: 0 });
let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed++;
  console.log(`ok  ${name}`);
};

// ---------------------------------------------------------------- signing up
check("no account with a made-up code", await account({ action: "register", email: anna, password, code: "AAAA-BBBB" }), [
  403,
  "invite",
]);
const code = invite();
check("short password", await account({ action: "register", email: anna, password: "short", code }), [400, "password"]);
const both = await Promise.all([anna, boris].map((email) => account({ action: "register", email, password, code })));
check("a code works once, even used twice at the same moment", both.map(([status]) => status).sort(), [200, 403]);
const [first, second] = both[0][0] === 200 ? [anna, boris] : [boris, anna];
const spare = invite();
check("an address has one account", await account({ action: "register", email: first, password, code: spare }), [409, "exists"]);
check(
  "a code typed sloppily still works, and survives the failure before",
  await account({ action: "register", email: second, password, code: ` ${spare.toLowerCase().replaceAll("-", " ")} ` }),
  [200, "ok"],
);
const expired = invite();
sql("update public.invites set expires_at = now() - interval '1 minute' where used_at is null");
check("expired code", await account({ action: "register", email: `x-${run}@example.test`, password, code: expired }), [
  403,
  "invite",
]);
const direct = await client().auth.signUp({ email: `direct-${run}@example.test`, password });
check("no signing up past the invitation", Boolean(direct.error), true);

// ---------------------------------------------------------------- whose data
const a = client();
const b = client();
check(
  "sign in",
  [
    (await a.auth.signInWithPassword({ email: anna, password })).error,
    (await b.auth.signInWithPassword({ email: boris, password })).error,
  ],
  [null, null],
);
const pushed = await a.rpc("push_items", { changes: [card("one"), card("two")] });
check("store two cards", [pushed.error, pushed.data.length], [null, 2]);
check("nobody else sees them", (await b.from("items").select("*")).data, []);
const {
  data: { user: annaUser },
} = await a.auth.getUser();
const forged = await b.from("items").insert({ user_id: annaUser.id, id: "card:forged", data: {}, position: 0 });
check("nobody can write into another account", forged.error?.code, "42501");
await b
  .from("items")
  .update({ data: { company: "stolen" } })
  .eq("user_id", annaUser.id);
check("or change it", (await a.from("items").select("data").eq("id", "card:one")).data, [{ data: { company: "one" } }]);
check("or delete it", Boolean((await b.from("items").delete().eq("user_id", annaUser.id)).error), true);
const same = await b.rpc("push_items", { changes: [card("one")] });
check("two people may have cards with the same id", same.data.length, 1);
const nobody = client();
check(
  "nothing without signing in",
  [(await nobody.from("items").select("*")).error?.code, (await nobody.rpc("push_items", { changes: [card("x")] })).error?.code],
  ["42501", "42501"],
);
for (const who of [nobody, a]) {
  check("invitations are out of reach", (await who.from("invites").select("*")).error?.code, "42501");
  check("so is claiming one", (await who.rpc("claim_invite", { hash: "x", for_email: "x", reset: false })).error?.code, "42501");
}
check("nobody lets themselves in", (await a.from("members").insert({ user_id: annaUser.id })).error?.code, "42501");

// ---------------------------------------------------------------- changing the same card on two devices
const rev = pushed.data.find((row) => row.id === "card:one").rev;
const change = { ...card("one"), data: { company: "changed" }, rev };
const race = await Promise.all([a.rpc("push_items", { changes: [change] }), a.rpc("push_items", { changes: [change] })]);
check("the second change of the same version is turned down", race.map((r) => r.data.length).sort(), [0, 1]);
const now = (await a.from("items").select("rev").eq("id", "card:one").single()).data.rev;
check("delete", (await a.rpc("push_items", { changes: [{ ...change, data: null, deleted: true, rev: now }] })).data.length, 1);
check("a deleted card leaves no contents", (await a.from("items").select("data, deleted").eq("id", "card:one").single()).data, {
  data: null,
  deleted: true,
});
check("and can come back", (await a.rpc("push_items", { changes: [card("one")] })).data.length, 1);

// ---------------------------------------------------------------- password and the end of an account
check(
  "a general code can't take over an account",
  await account({ action: "reset", email: anna, password: `${password}2`, code: invite() }),
  [403, "invite"],
);
check(
  "neither can one for somebody else",
  await account({ action: "reset", email: anna, password: `${password}2`, code: invite(boris) }),
  [403, "invite"],
);
check(
  "a code for this address sets a new password",
  await account({ action: "reset", email: anna, password: `${password}2`, code: invite(anna) }),
  [200, "ok"],
);
check(
  "the old one is over",
  (await client().auth.signInWithPassword({ email: anna, password })).error?.code,
  "invalid_credentials",
);
const {
  data: { session },
} = await client().auth.signInWithPassword({ email: anna, password: `${password}2` });
check("deleting needs the password", await account({ action: "delete", password: "wrong" }, session.access_token), [
  403,
  "credentials",
]);
check("deleting needs a session", await account({ action: "delete", password }), [401, "signed-out"]);
check("delete the account", await account({ action: "delete", password: `${password}2` }, session.access_token), [200, "ok"]);
check("its cards are gone", sql(`select count(*) from public.items where user_id = '${annaUser.id}'`), "0");
check("the other account still has its own", (await b.from("items").select("id")).data, [{ id: "card:one" }]);
console.log(`\n${passed} checks passed`);

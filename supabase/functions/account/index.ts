// Everything about accounts that needs more rights than the app has: signing up with an invitation,
// setting a forgotten password with one, and deleting an account. Signing in goes straight to Supabase Auth.
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
};
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function hash(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function findUser(email: string): Promise<string | null> {
  // a handful of people, so going through the list is fine
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 200) return null;
  }
}

async function withInvite(reset: boolean, email: string, password: string, code: string): Promise<Response> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return reply(400, { error: "email" });
  // bcrypt ignores everything after 72 bytes
  if (password.length < 10 || new TextEncoder().encode(password).length > 72) return reply(400, { error: "password" });
  const codeHash = await hash(code);
  const claim = await admin.rpc("claim_invite", { hash: codeHash, for_email: email, reset });
  if (claim.error) throw claim.error;
  if (!claim.data) return reply(403, { error: "invite" });

  // it didn't work out: the code can be used again
  const giveBack = async (status: number, error: string) => {
    await admin.from("invites").update({ used_at: null }).eq("code_hash", codeHash);
    return reply(status, { error });
  };
  try {
    if (reset) {
      const id = await findUser(email);
      if (!id) return await giveBack(404, "no-account");
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return await giveBack(400, "password");
      return reply(200, { ok: true });
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) {
      if (error.code === "email_exists") return await giveBack(409, "exists");
      if (error.code === "weak_password") return await giveBack(400, "password");
      throw error;
    }
    const member = await admin.from("members").insert({ user_id: data.user.id });
    if (member.error) {
      await admin.auth.admin.deleteUser(data.user.id);
      throw member.error;
    }
    return reply(200, { ok: true });
  } catch (e) {
    console.error(e);
    return await giveBack(500, "server");
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reply(405, { error: "method" });
  try {
    const body = await request.json().catch(() => null);
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    if (body?.action === "register" || body?.action === "reset") {
      return await withInvite(
        body.action === "reset",
        text(body.email).trim().toLowerCase(),
        text(body.password),
        text(body.code),
      );
    }
    if (body?.action === "delete") {
      const token = (request.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return reply(401, { error: "signed-out" });
      // the password again, so that an app left open isn't enough
      const check = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const signIn = await check.auth.signInWithPassword({ email: data.user.email!, password: text(body.password) });
      if (signIn.error) return reply(403, { error: "credentials" });
      const gone = await admin.auth.admin.deleteUser(data.user.id);
      if (gone.error) throw gone.error;
      return reply(200, { ok: true });
    }
    return reply(400, { error: "action" });
  } catch (e) {
    console.error(e);
    return reply(500, { error: "server" });
  }
});

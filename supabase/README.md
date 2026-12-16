# The server for accounts

Accounts are kept in [Supabase](https://supabase.com): sign-in, one table of cards, and one function for invitations. The free plan is enough for a few people.

## Inviting someone

Open the project on supabase.com → **SQL Editor** and run:

```sql
select private.new_invite();
```

The result is the code to send. It works once, for 14 days, for any address. The database keeps only its hash, so it can't be shown again; if it gets lost, make another.

A code made for one address also sets a new password, for someone who has forgotten theirs:

```sql
select private.new_invite('friend@example.com');
```

Give such a code only to the person the address belongs to: it opens their account.

## Good to know

- A free project is paused after about a week without use. The app keeps working on each device and syncs once the project is restored (supabase.com → the project → **Restore**). It can be restored this way for 90 days.
- The free plan makes no backups. Every signed-in device has a full copy of its own cards, and the app exports backups from the menu.
- Signing up without an invitation through Supabase directly gives an account that can't store anything. To close that door as well, switch off **Authentication → Sign In / Providers → Allow new users to sign up**; invitations keep working.

## Setting up your own

1. Create a project on supabase.com.
2. `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`
3. `npx supabase functions deploy account --no-verify-jwt` (the function does its own checks)
4. Copy `.env.example` to `.env` and fill in the project's URL and publishable key. Both are public by design: they're part of every copy of the app. Never put the secret key there.
5. `.env` isn't in the repository. For releases and the web page, GitHub takes the same two values from **Settings → Secrets and variables → Actions**: `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`. Without them a release stops with an error, because the update would take accounts away.

This folder holds only the empty tables, their rules and the function. Nobody's cards, addresses or invitations are in the repository; they exist only in the database.

## Testing locally

`npx supabase start` (needs Docker), then `npm run test:accounts`. The tests make their own accounts in the local database and never touch the real one.

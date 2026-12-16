-- Accounts and what's stored in them. The app keeps a full copy on every device and syncs changes here.

-- ---------------------------------------------------------------- who may use it

-- Having signed up isn't enough: only someone let in by an invitation may store anything.
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;
create policy "see yourself" on public.members for select to authenticated using (user_id = (select auth.uid()));

-- Invitations are handled by the "account" function alone, so there are no policies on purpose.
-- Only a hash of the code is kept.
create table public.invites (
  code_hash text primary key,
  -- set: the code works for this address only, and can also give its account a new password
  email text check (email = lower(email)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;

grant select, insert, delete on public.members to service_role;
grant select, update on public.invites to service_role;

create schema private;
revoke all on schema private from public;

-- Run in the SQL editor:  select private.new_invite();  or  select private.new_invite('friend@example.com');
create function private.new_invite(for_email text default null, valid_for interval default '14 days') returns text
language plpgsql set search_path = '' as $$
declare
  code text := encode(extensions.gen_random_bytes(10), 'hex');
begin
  insert into public.invites (code_hash, email, expires_at)
  values (encode(sha256(convert_to(code, 'UTF8')), 'hex'), lower(trim(for_email)), now() + valid_for);
  return upper(regexp_replace(code, '(.{4})(?=.)', '\1-', 'g'));
end $$;
revoke all on function private.new_invite from public;

-- Takes a code, so that two people can't use it at the same moment. False: wrong, used or expired.
create function public.claim_invite(hash text, for_email text, reset boolean) returns boolean
language sql set search_path = '' as $$
  with claimed as (
    update public.invites set used_at = now()
    where code_hash = hash and used_at is null and expires_at > now()
      -- a new password only with a code made for that very address
      and (email = lower(for_email) or (email is null and not reset))
    returning 1
  )
  select exists (select 1 from claimed);
$$;
revoke all on function public.claim_invite from public, anon, authenticated;
grant execute on function public.claim_invite to service_role;

-- ---------------------------------------------------------------- what's stored

create sequence public.items_rev;

create table public.items (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  -- "card:<id>" for an application, "search" for the saved job search
  id text not null check (length(id) <= 120),
  data jsonb check (pg_column_size(data) <= 1000000),
  -- where the card is on the board; sorts ascending
  position double precision not null default 0,
  -- deleted items stay as a note for the other devices, without their contents
  deleted boolean not null default false,
  -- grows with every change, so a device can ask for what's new since last time
  rev bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  check (deleted = (data is null))
);
create unique index items_by_rev on public.items (user_id, rev);

alter table public.items enable row level security;
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;
revoke all on sequence public.items_rev from anon, authenticated;
grant usage on sequence public.items_rev to authenticated;

create policy "read your own" on public.items for select to authenticated using (user_id = (select auth.uid()));
create policy "add your own" on public.items for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy "change your own" on public.items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.members m where m.user_id = (select auth.uid())));

create function private.stamp_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := nextval('public.items_rev');
  new.updated_at := now();
  return new;
end $$;
create trigger stamp before insert or update on public.items for each row execute function private.stamp_item();

-- Stores changes, each only if nobody has changed the item since the device last saw it ("rev", 0 for a
-- new one). Returns the stored ones; for the rest the device has to fetch what's new and merge first.
create function public.push_items(changes jsonb) returns table (id text, rev bigint)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  change record;
  stored bigint;
begin
  -- one device of a user at a time: without it, a higher rev could become visible before a lower one,
  -- and a device reading in between would never see the lower one
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 0));
  for change in
    select * from jsonb_to_recordset(changes) as c (id text, data jsonb, "position" double precision, deleted boolean, rev bigint)
  loop
    if change.rev = 0 then
      insert into public.items as i (id, data, position) values (change.id, change.data, change."position")
      on conflict (user_id, id) do update set data = excluded.data, position = excluded.position, deleted = false
        where i.deleted
      returning i.rev into stored;
    else
      update public.items i
      set data = case when change.deleted then null else change.data end,
          position = change."position", deleted = change.deleted
      where i.user_id = (select auth.uid()) and i.id = change.id and i.rev = change.rev
      returning i.rev into stored;
    end if;
    if found then
      return query select change.id, stored;
    end if;
  end loop;
end $$;
revoke all on function public.push_items from public, anon;
grant execute on function public.push_items to authenticated;

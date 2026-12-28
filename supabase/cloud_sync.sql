-- Run this once in the Supabase SQL Editor. It replaces the old files in supabase/migrations
-- (do not run those). One shop, one Supabase Auth user shared by the shop PCs.

create sequence if not exists public.record_seq;

create table if not exists public.records (
  collection text not null,
  id text not null,
  data jsonb not null,
  deleted boolean not null default false,
  seq bigint not null default nextval('public.record_seq'),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists records_seq_idx on public.records (seq);

-- Operations already applied, so a retry after a lost connection is not applied twice.
create table if not exists public.applied_ops (
  op_id text primary key,
  applied_at timestamptz not null default now()
);

alter table public.records enable row level security;
alter table public.applied_ops enable row level security;
drop policy if exists "shop read" on public.records;
create policy "shop read" on public.records for select to authenticated using (true);

-- All changes of one operation are saved together or not at all.
-- change: { c, id, del?, data?, inc?: { field: amount } }
create or replace function public.apply_changes(p_op text, p_changes jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ch jsonb;
  f record;
  cur jsonb;
  merged jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  -- One writer at a time keeps seq in commit order and counters exact.
  perform pg_advisory_xact_lock(7421);
  insert into applied_ops(op_id) values (p_op) on conflict do nothing;
  if not found then return; end if;

  for ch in select * from jsonb_array_elements(p_changes) loop
    if coalesce((ch->>'del')::boolean, false) then
      update records set deleted = true, seq = nextval('record_seq'), updated_at = now()
        where collection = ch->>'c' and id = ch->>'id';
      continue;
    end if;
    select data into cur from records where collection = ch->>'c' and id = ch->>'id';
    merged := coalesce(cur, '{}'::jsonb) || coalesce(ch->'data', '{}'::jsonb);
    -- Another PC already sold it: refuse the whole operation (nothing in it is saved)
    if ch->>'c' = 'products' and coalesce((ch->'inc'->>'quantity')::numeric, 0) < 0
       and coalesce((cur->>'quantity')::numeric, 0) + (ch->'inc'->>'quantity')::numeric < 0 then
      raise exception 'OUT_OF_STOCK %', coalesce(cur->>'name', ch->>'id');
    end if;
    for f in select key, value from jsonb_each_text(coalesce(ch->'inc', '{}'::jsonb)) loop
      merged := jsonb_set(merged, array[f.key],
        to_jsonb(coalesce((cur->>f.key)::numeric, 0) + f.value::numeric));
    end loop;
    insert into records(collection, id, data) values (ch->>'c', ch->>'id', merged)
      on conflict (collection, id) do update
      set data = excluded.data, deleted = false, seq = nextval('record_seq'), updated_at = now();
  end loop;
end;
$$;

revoke all on function public.apply_changes(text, jsonb) from public, anon;
grant execute on function public.apply_changes(text, jsonb) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null;
end $$;

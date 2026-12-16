begin;
create table if not exists public.crm_idea_balloons (
  id uuid primary key,
  workspace_id text not null references public.crm_workspaces(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  lane text not null check (lane in ('personal', 'suba')),
  body text not null check (char_length(btrim(body)) between 1 and 1600),
  created_at timestamptz not null default now()
);
create index if not exists crm_idea_balloons_own on public.crm_idea_balloons(workspace_id, author_id, lane, created_at desc);
alter table public.crm_idea_balloons enable row level security;
revoke all on public.crm_idea_balloons from public, anon, authenticated;
grant select, insert on public.crm_idea_balloons to service_role;
notify pgrst, 'reload schema';
commit;

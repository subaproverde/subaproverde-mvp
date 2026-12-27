begin;
-- No training account is an auth.users user. Never grant auth tokens or seller roles.
create table if not exists public.spv_training_courses (
 id text primary key check(id='onboarding-v1'),
 title text not null,
 modules jsonb not null check(jsonb_typeof(modules)='array'),
 pdf_base64 text not null check(char_length(pdf_base64) between 10 and 2800000),
 created_at timestamptz not null default now()
);
create table if not exists public.spv_training_learners (
 id uuid primary key default gen_random_uuid(),
 username text unique not null check(username ~ '^[a-z0-9._-]{3,40}$'),
 display_name text not null check(char_length(display_name) between 1 and 100),
 password_hash text not null,
 course_id text not null references public.spv_training_courses(id),
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.spv_training_sessions (
 token_hash text primary key check(char_length(token_hash)=64),
 learner_id uuid not null references public.spv_training_learners(id) on delete cascade,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create table if not exists public.spv_training_progress (
 learner_id uuid not null references public.spv_training_learners(id) on delete cascade,
 module_id text not null,
 completed_at timestamptz not null default now(),
 primary key(learner_id,module_id)
);
create table if not exists public.spv_training_questions (
 id uuid primary key,
 learner_id uuid not null references public.spv_training_learners(id) on delete cascade,
 module_id text not null,
 question text not null check(char_length(question) between 1 and 1500),
 status text not null check(status in ('processing','answered','needs_review','outside','resolved')),
 answer text,
 proof_module text,
 approved_by uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists spv_training_questions_inbox on public.spv_training_questions(status,created_at desc);
create index if not exists spv_training_questions_learner on public.spv_training_questions(learner_id,created_at desc);
create table if not exists public.spv_training_limits (
 key text primary key,
 bucket_at timestamptz not null,
 used integer not null
);

do $$
declare n text;
begin
 foreach n in array array['spv_training_courses','spv_training_learners','spv_training_sessions','spv_training_progress','spv_training_questions','spv_training_limits'] loop
  execute format('alter table public.%I enable row level security', n);
  execute format('revoke all on public.%I from public, anon, authenticated', n);
  execute format('grant select, insert, update, delete on public.%I to service_role', n);
 end loop;
end $$;

-- Atomic, service-only limiter. There is no anonymous RPC.
create or replace function public.spv_training_take_limit(p_key text, p_max int, p_minutes int)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare current_used integer;
begin
 if p_max < 1 or p_max > 100 or p_minutes < 1 or p_minutes > 60 or length(p_key)>100 then return false; end if;
 insert into public.spv_training_limits(key,bucket_at,used)
 values(p_key,now(),1)
 on conflict(key) do update set
 used=case when spv_training_limits.bucket_at <= now()-make_interval(mins=>p_minutes) then 1 else least(spv_training_limits.used+1,1000) end,
 bucket_at=case when spv_training_limits.bucket_at <= now()-make_interval(mins=>p_minutes) then now() else spv_training_limits.bucket_at end
 returning used into current_used;
 return current_used<=p_max;
end $$;
revoke all on function public.spv_training_take_limit(text,int,int) from public,anon,authenticated;
grant execute on function public.spv_training_take_limit(text,int,int) to service_role;

-- Atomic provisioning; do not change existing learner/password on a duplicate request.
create or replace function public.spv_training_setup(p_title text,p_modules jsonb,p_pdf text,p_user text,p_name text,p_hash text)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare new_id uuid;
begin
 insert into public.spv_training_courses(id,title,modules,pdf_base64)
 values('onboarding-v1',p_title,p_modules,p_pdf)
 on conflict(id) do nothing;
 insert into public.spv_training_learners(username,display_name,password_hash,course_id)
 values(p_user,p_name,p_hash,'onboarding-v1') returning id into new_id;
 return new_id;
end $$;
revoke all on function public.spv_training_setup(text,jsonb,text,text,text,text) from public,anon,authenticated;
grant execute on function public.spv_training_setup(text,jsonb,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;

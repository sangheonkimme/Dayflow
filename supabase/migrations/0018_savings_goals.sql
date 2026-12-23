create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  target bigint not null check (target between 1 and 999999999999),
  saved bigint not null default 0 check (saved between 0 and 999999999999),
  deadline date not null check (deadline between date '2000-01-01' and date '9999-12-31'),
  created_at timestamptz not null default clock_timestamp()
);
create index savings_goals_owner on public.savings_goals(user_id,created_at,id);
alter table public.savings_goals enable row level security;
revoke all on public.savings_goals from public,anon,authenticated;
grant select,delete,insert(name,target,saved,deadline),update(name,target,saved,deadline)
  on public.savings_goals to authenticated;
create policy savings_goals_owner on public.savings_goals for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.check_savings_limit() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,18));
  if not exists(select 1 from public.profiles where id=new.user_id and plan='pro')
    and (select count(*) from public.savings_goals where user_id=new.user_id)>1 then
    raise exception '무료 플랜은 저축 목표를 하나까지 등록할 수 있어요.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_savings_limit() from public,anon,authenticated;
create trigger savings_limit after insert on public.savings_goals
  for each row execute function public.check_savings_limit();

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('in','out')),
  party text not null check (length(party) between 1 and 80 and party = lower(btrim(party)) and party !~ '[*＊○●]'),
  category text not null check (length(btrim(category)) between 1 and 80),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,kind,party)
);
alter table public.category_rules enable row level security;
revoke all on public.category_rules from public, anon, authenticated;
grant select, delete, insert(kind,party,category), update(category) on public.category_rules to authenticated;
create policy category_rules_owner on public.category_rules for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.check_category_rule_limit() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,17));
  if not exists(select 1 from public.profiles where id=new.user_id and plan='pro')
    and (select count(*) from public.category_rules where user_id=new.user_id) > 5 then
    raise exception '무료 플랜은 자동 분류를 5개까지 등록할 수 있어요.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_category_rule_limit() from public, anon, authenticated;
create trigger category_rule_limit after insert on public.category_rules
  for each row execute function public.check_category_rule_limit();

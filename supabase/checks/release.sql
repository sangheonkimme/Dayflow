-- 읽기 전용 배포 점검. 0006, 0012, 0013, 0015~0018의 구조를 카탈로그에서 대조한다.
-- 사용자 레코드를 조회하지 않는다. 정책 식과 역할은 결과에서 별도로 확인한다.
with expected(table_name) as (
  values ('profiles'), ('sticky_notes'), ('notes'), ('checklist_items'),
    ('daily_logs'), ('pinned_info'), ('accounts'), ('categories'),
    ('transactions'), ('subscriptions'), ('calendar_events'), ('webhook_events'),
    ('ledger_rules'), ('category_rules'), ('savings_goals')
), inventory as (
  select e.table_name, c.oid, c.relrowsecurity,
    coalesce(p.commands, '{}'::text[]) as commands,
    coalesce(p.policy_count, 0) as policy_count,
    p.details
  from expected e
  left join pg_catalog.pg_class c
    on c.relnamespace = 'public'::regnamespace and c.relname = e.table_name
    and c.relkind in ('r', 'p')
  left join lateral (
    select array_agg(distinct cmd::text order by cmd::text) as commands,
      count(*) as policy_count,
      jsonb_agg(jsonb_build_object(
        'operation', cmd, 'roles', roles, 'using', qual, 'check', with_check
      ) order by cmd, policyname) as details
    from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = e.table_name
  ) p on true
)
select table_name,
  case
    when oid is null then 'missing table'
    when not relrowsecurity then 'RLS disabled'
    when table_name = 'webhook_events' and policy_count <> 0 then 'unexpected policy'
    when table_name = 'webhook_events' and not exists (
      select 1 from pg_catalog.pg_constraint k
      where k.conrelid = i.oid and k.contype = 'p'
        and pg_get_constraintdef(k.oid) = 'PRIMARY KEY (provider, event_id)'
    ) then 'check webhook primary key'
    when table_name in ('ledger_rules','category_rules','savings_goals') and
      (policy_count <> 1 or commands <> array['ALL'])
      then 'check rule policy'
    when table_name in ('ledger_rules','category_rules','savings_goals') and not exists (
      select 1 from pg_catalog.pg_trigger t
      where t.tgrelid = i.oid and t.tgenabled in ('O','A') and t.tgtype = 5
        and t.tgfoid = case when i.table_name = 'ledger_rules'
          then to_regprocedure('public.check_ledger_quota()')
          when i.table_name = 'category_rules' then to_regprocedure('public.check_category_rule_limit()')
          else to_regprocedure('public.check_savings_limit()') end
    ) then 'check rule limit trigger'
    when table_name not in ('webhook_events','ledger_rules','category_rules','savings_goals') and
      (policy_count <> 4 or commands <> array['DELETE','INSERT','SELECT','UPDATE'])
      then 'check policy coverage'
    when table_name = 'profiles' and not exists (
      select 1 from pg_catalog.pg_trigger t
      where t.tgrelid = i.oid and t.tgname = 'profiles_protect_plan'
        and t.tgenabled in ('O', 'A')
        and t.tgfoid = to_regprocedure('public.protect_profile_plan()')
    ) then 'check plan trigger'
    when table_name = 'sticky_notes' and not exists (
      select 1 from pg_catalog.pg_trigger t
      where t.tgrelid = i.oid and t.tgname = 'sticky_notes_check_plan_limit'
        and t.tgenabled in ('O', 'A') and t.tgtype = 5
        and t.tgfoid = to_regprocedure('public.check_sticky_plan_limit()')
    ) then 'check sticky limit trigger'
    else 'expected structure'
  end as structural_check, details
from inventory i
order by table_name;

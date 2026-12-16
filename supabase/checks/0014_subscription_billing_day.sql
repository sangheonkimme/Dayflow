-- 0014 배포 점검. 시스템 카탈로그만 조회한다.
with billing_day as (
  select target.table_oid, a.attnum, a.atttypid, a.attnotnull, a.atthasdef
  from (select to_regclass('public.subscriptions') as table_oid) target
  left join pg_catalog.pg_attribute a
    on a.attrelid = target.table_oid and a.attname = 'billing_day'
    and a.attnum > 0 and not a.attisdropped
), day_checks as (
  select count(*) as constraint_count,
    bool_or(c.convalidated and regexp_replace(
      lower(pg_get_expr(c.conbin, c.conrelid)), '[[:space:]()]', '', 'g'
    ) = 'billing_day>=1andbilling_day<=31') as expected_range,
    array_agg(pg_get_constraintdef(c.oid) order by c.conname) as definitions
  from billing_day b
  join pg_catalog.pg_constraint c
    on c.conrelid = b.table_oid and c.contype = 'c' and b.attnum = any(c.conkey)
)
select 'public.subscriptions.billing_day' as column_name,
  case
    when b.table_oid is null then 'missing table'
    when b.attnum is null then 'missing column'
    when b.atttypid <> 'pg_catalog.int2'::regtype then 'expected smallint'
    when b.attnotnull then 'expected nullable column'
    when b.atthasdef then 'expected no default'
    when d.constraint_count <> 1 or d.expected_range is not true
      then 'expected validated check from 1 through 31'
    else 'expected structure'
  end as structural_check,
  format_type(b.atttypid, null) as column_type,
  not b.attnotnull as nullable,
  b.atthasdef as has_default,
  coalesce(d.definitions, '{}'::text[]) as check_constraints
from billing_day b cross join day_checks d;

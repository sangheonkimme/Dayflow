-- AFTER INSERT는 ON CONFLICT DO UPDATE로 편집한 기존 메모에는 실행되지 않는다.
-- 동시에 여러 기기에서 추가해도 같은 계정의 수량 검사를 순서대로 실행한다.
create or replace function public.check_sticky_plan_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  max_notes integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 15));
  select case when exists (
    select 1 from public.profiles where id = new.user_id and plan = 'pro'
  ) then 12 else 3 end into max_notes;

  if (select count(*) from public.sticky_notes where user_id = new.user_id) > max_notes then
    raise exception '스티커는 최대 %장까지 붙일 수 있어요.', max_notes using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists sticky_notes_check_plan_limit on public.sticky_notes;
create trigger sticky_notes_check_plan_limit
  after insert on public.sticky_notes
  for each row execute function public.check_sticky_plan_limit();

-- 0013_protect_profile_plan.sql
-- profiles.plan / plan_updated_at 은 결제 webhook(service_role)만 바꿀 수 있게 한다.
--
-- 배경: 0006 의 profiles_insert_own / profiles_update_own 정책은 행 단위라서,
-- 로그인한 사용자가 자기 행의 plan 을 'pro' 로 직접 바꾸는 요청을 막지 못한다.
-- 컬럼 단위 권한(revoke update(plan))은 컬럼이 늘 때마다 grant 를 다시 맞춰야 해서
-- 트리거로 막는다. 일반 사용자(authenticated/anon) 요청이면 두 컬럼을 기존 값으로 되돌리고,
-- service_role(결제 webhook)·DB 소유자(대시보드 SQL, handle_new_user 트리거)는 그대로 통과한다.
-- 오류를 내지 않고 조용히 되돌리는 이유: 클라이언트가 행 전체를 upsert 해도 깨지지 않게 하려고.

create or replace function public.protect_profile_plan()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.plan := 'free';
    new.plan_updated_at := null;
  else
    new.plan := old.plan;
    new.plan_updated_at := old.plan_updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_plan on public.profiles;
create trigger profiles_protect_plan
  before insert or update on public.profiles
  for each row execute function public.protect_profile_plan();

comment on function public.protect_profile_plan() is
  'profiles.plan / plan_updated_at 을 일반 사용자 요청에서 보호. 결제 webhook(service_role)만 변경 가능.';

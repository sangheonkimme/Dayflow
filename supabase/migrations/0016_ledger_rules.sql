create table public.ledger_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('budget','in','out')),
  label text not null check (length(btrim(label)) between 1 and 80),
  category text not null check (length(btrim(category)) between 1 and 80),
  amount bigint not null check (amount between 1 and 999999999999),
  billing_day integer not null check (billing_day between 1 and 31),
  next_month date not null default date_trunc('month', now() at time zone 'Asia/Seoul')::date
    check (extract(day from next_month)=1 and next_month between date '2000-01-01' and date '9999-12-01'),
  created_at timestamptz not null default clock_timestamp()
);
create index ledger_rules_owner on public.ledger_rules(user_id,created_at,id);
create unique index ledger_budget_category on public.ledger_rules(user_id,category) where kind='budget';
create unique index ledger_repeat_name on public.ledger_rules(user_id,kind,lower(btrim(label)),billing_day) where kind<>'budget';
alter table public.ledger_rules enable row level security;
revoke all on public.ledger_rules from anon, authenticated;
grant select, delete, insert(kind,label,category,amount,billing_day,next_month), update(amount,next_month)
  on public.ledger_rules to authenticated;
create policy ledger_owner on public.ledger_rules for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.check_ledger_quota() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,16));
  if not exists(select 1 from public.profiles where id=new.user_id and plan='pro')
     and (select count(*) from public.ledger_rules where user_id=new.user_id
          and (kind='budget')=(new.kind='budget')) > 3 then
    raise exception '무료 플랜은 종류별로 3개까지 등록할 수 있어요.' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger ledger_limit after insert on public.ledger_rules
  for each row execute function public.check_ledger_quota();

-- 처리한 달과 거래를 한 트랜잭션에서 저장한다. 나중에 삭제한 거래는 다시 만들지 않는다.
create function public.post_due_ledger_rules() returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Seoul')::date;
  r public.ledger_rules%rowtype;
  m date;
  due date;
  cid uuid;
  direction text;
  item public.transactions%rowtype;
  posted jsonb := '[]';
  position_no int := 0;
  pro boolean;
begin
  if owner_id is null then raise exception '로그인이 필요해요.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,16));
  select exists(select 1 from public.profiles where id=owner_id and plan='pro') into pro;
  for r in select * from public.ledger_rules where user_id=owner_id and kind<>'budget'
    order by created_at,id for update loop
    position_no := position_no+1;
    m := r.next_month;
    direction := case when r.kind='in' then 'income' else 'expense' end;
    cid := null;
    while m <= today loop
      due := least(m+r.billing_day-1,(m+interval '1 month - 1 day')::date);
      exit when due > today;
      if (pro or position_no<=3) and not exists(
        select 1 from public.transactions t where t.user_id=owner_id and t.kind=direction
          and t.amount=r.amount and lower(btrim(t.description))=lower(btrim(r.label))
          and t.occurred_at >= (due::timestamp at time zone 'Asia/Seoul')
          and t.occurred_at < ((due+1)::timestamp at time zone 'Asia/Seoul')
      ) then
        if cid is null then
          insert into public.categories(user_id,kind,name) values(owner_id,direction,r.category)
            on conflict (user_id,kind,name) do nothing;
          select id into strict cid from public.categories where user_id=owner_id and kind=direction and name=r.category;
        end if;
        insert into public.transactions(user_id,kind,amount,description,category_id,occurred_at)
          values(owner_id,direction,r.amount,r.label,cid,(due::timestamp at time zone 'Asia/Seoul'))
          returning * into item;
        posted := posted || jsonb_build_array(jsonb_build_object('id',item.id,'date',due,'time','00:00',
          'type',r.kind,'label',r.label,'cat',r.category,'amount',case when r.kind='in' then r.amount else -r.amount end));
      end if;
      m := (m+interval '1 month')::date;
    end loop;
    if m<>r.next_month then
      update public.ledger_rules set next_month=m where id=r.id and user_id=owner_id;
    end if;
  end loop;
  return posted;
end;
$$;
revoke execute on function public.post_due_ledger_rules() from public,anon;
grant execute on function public.post_due_ledger_rules() to authenticated;

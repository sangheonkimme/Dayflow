-- 평년에 2월 28일로 조정한 다음 결제일만으로는 원래 29일을 복원할 수 없다.
-- 기존 행의 선택일은 추정하지 않고 다음 결제일을 그대로 사용한다.
alter table public.subscriptions
  add column billing_day smallint check (billing_day between 1 and 31);

comment on column public.subscriptions.billing_day is
  '사용자가 선택한 연간 결제일(일). NULL이면 next_billing_at의 일을 사용한다.';

# Supabase 배포 전 읽기 전용 점검

- [release.sql](release.sql)은 테이블, RLS 정책, 웹훅 기본 키, 플랜 보호 트리거를 확인한다. 결과 12행에서 `structural_check`가 모두 `expected structure`인지 확인한다.
- [0014_subscription_billing_day.sql](0014_subscription_billing_day.sql)은 [마이그레이션 0014](../migrations/0014_subscription_billing_day.sql)의 개인 구독 결제일 컬럼을 확인한다. 결과는 1행이며 `structural_check`가 `expected structure`이면 `billing_day`가 기본값 없는 nullable `smallint`이고 유효한 값은 1일부터 31일까지다.

0014를 적용한 뒤 앱을 배포하기 전에 대상 프로젝트의 Supabase SQL Editor에서 점검 SQL을 실행한다. 로컬 Supabase의 PostgreSQL 포트가 54322인 경우에는 저장소 루트에서 다음 명령을 실행할 수 있다.

```sh
psql --no-psqlrc --set=ON_ERROR_STOP=1 --host=127.0.0.1 --port=54322 \
  --username=postgres --dbname=postgres \
  --file=supabase/checks/0014_subscription_billing_day.sql
```

`missing column`이면 0014 적용 대상과 적용 여부를 확인한다. 다른 결과가 나오면 `column_type`, `nullable`, `has_default`, `check_constraints`를 마이그레이션과 대조한다. `psql`의 성공 종료는 쿼리 실행만 확인하므로 결과 행도 확인한다. 두 점검은 시스템 카탈로그만 읽으며 사용자 기록을 조회하거나 변경하지 않는다.

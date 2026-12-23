# Supabase 배포 전 읽기 전용 점검

[release.sql](release.sql)은 테이블, RLS 정책, 웹훅 기본 키, 플랜 보호 및 스티커·반복 거래·분류별 예산·자동 분류·저축 목표 한도 트리거를 확인한다. 결과 15행에서 `structural_check`가 모두 `expected structure`인지 확인한다.

앱을 배포하기 전에 대상 프로젝트의 Supabase SQL Editor에서 점검 SQL을 실행한다. 로컬 Supabase의 PostgreSQL 포트가 54322인 경우에는 저장소 루트에서 다음 명령을 실행할 수 있다.

```sh
psql --no-psqlrc --set=ON_ERROR_STOP=1 --host=127.0.0.1 --port=54322 \
  --username=postgres --dbname=postgres \
  --file=supabase/checks/release.sql
```

`psql`의 성공 종료는 쿼리 실행만 확인하므로 결과 행도 확인한다. 이 점검은 시스템 카탈로그만 읽으며 사용자 기록을 조회하거나 변경하지 않는다.

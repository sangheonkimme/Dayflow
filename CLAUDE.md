# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stack snapshot (2026-12-15)

**Next.js 16 (App Router, Turbopack 기본) + React 19 + TypeScript + Supabase (`@supabase/ssr`) + TanStack Query + Zustand + Tailwind v3 (preflight off) + CSS Modules.** 메모 에디터는 TipTap(+tiptap-markdown), tools 페이지는 react-easy-crop / pdf-lib. 결제는 LemonSqueezy(Toss 는 webhook 수신 stub 만). 배포는 Vercel (`vercel.json`, region icn1) — `main` 푸시가 운영 배포, 그 외 브랜치는 Preview. 운영 도메인은 `https://www.dayflow.cloud`.

UI 는 2026-12 "Paper 2.0" 리디자인 기준이다. 토큰·공용 컴포넌트·화면별 규칙은 **`docs/redesign-2026-12.md` 가 단일 스펙**이다.

## Commands

> 패키지 매니저는 **pnpm 10** (corepack 으로 활성화). `package.json` 의 `packageManager` 필드가 진실. npm/yarn 사용 금지.

- `pnpm dev` — Next.js dev server (기본 포트 3000). `NODE_OPTIONS=--max-http-header-size=32768` (Supabase 대용량 auth 쿠키 대비).
- `pnpm build` — `next build`. Type errors fail the build.
- `pnpm start` — production 서버.
- `pnpm typecheck` — `tsc --noEmit`.
- `pnpm lint` — `eslint . --ext .js,.jsx,.ts,.tsx --max-warnings 0`.
- `pnpm verify` — typecheck + lint + test + build 일괄 실행. **커밋 전 게이트로 이걸 돌릴 것.** (스크립트가 `pnpm` 을 직접 부르므로 `corepack enable` 로 pnpm 이 PATH 에 있어야 한다.)
- `pnpm verify:pricing` — 표시가 ↔ LemonSqueezy 실청구액 대조 (수동 실행).

- `pnpm test` — Node 내장 테스트 러너와 tsx로 회귀 테스트를 실행한다.
- `pnpm dev:demo` — 로컬 설정 파일을 유지하면서 Supabase 연결 없이 데모 데이터로 개발 서버를 띄운다.

Path alias `@/*` → `src/*`. `app/`, `proxy.ts` 는 레포 루트에 위치.

## Environment

`.env` (`.env.example` 참고):

- 필수: `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`. (`VITE_SUPABASE_*` 는 레거시 fallback.)
- 결제: `LEMONSQUEEZY_API_KEY` / `_STORE_ID` / `_VARIANT_ID` / `_VARIANT_ID_YEARLY` / `_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` (webhook 이 plan 갱신에 사용, 클라 노출 금지). 비우면 `/api/checkout` 은 501.
- 선택: `NEXT_PUBLIC_SITE_URL` (기본 `https://www.dayflow.cloud`), `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_*`, `TOSS_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_VERSION`.
- `NEXT_PUBLIC_SHOW_TWEAKS=1` — production 빌드에서도 Tweaks 패널(데모 데이터 전환)을 띄운다. QA·미리보기 빌드용.

시드 데이터로 화면을 확인할 때는 `pnpm dev:demo`를 쓴다. 일반 `pnpm dev`에서 Supabase 키가 비어 있으면 모의 로그인 후 빈 임시 저장소를 사용한다. 실 연동 중 초기화가 실패하면 재시도 화면을 표시한다.

`WLD (4)/` 디렉토리는 시안 모음 — `tsconfig` exclude + `.eslintrc.cjs` ignorePatterns. **읽거나 grep 하지 말 것.**

## Architecture

### 라우트 (Next App Router)

```
app/
├ layout.tsx           — 루트(html/body, fonts, Providers, 글로벌 CSS import)
├ page.tsx             — 랜딩 (로그인 사용자는 proxy 가 /dashboard 로 보냄. 데모 모드 전환만 클라에서 처리)
├ (auth)/
│  ├ login/ signup/ forgot/ reset-password/ page.tsx   (+ _actions.ts)
│  └ onboarding/page.tsx — /dashboard 로 redirect (온보딩 화면은 없앰)
├ auth/callback/route.ts — Supabase 콜백. code(PKCE)·token_hash 교환 → 내부 경로 next 로 redirect.
│                          실패하면 사유 코드를 붙여 /forgot 또는 /login 으로.
├ api/
│  ├ checkout/route.ts            — LemonSqueezy 체크아웃 시작
│  └ webhooks/{lemonsqueezy,toss} — 결제 webhook (서명 검증 → profiles.plan 갱신)
├ tools/ crop/ pdf/     — 로그인 없이 쓰는 무료 도구
├ dashboard/
│  ├ layout.tsx        — 인증 확인 → PC 셸(AppFrame+Sidebar) 또는 MobileApp. 모달·검색·Tweaks 마운트
│  ├ page.tsx          — 홈의 HomeClient 진입점
│  ├ txns/ calendar/ memo/ subs/ : page.tsx 에서 *Client.tsx 를 내보낸다
│  ├ ledger/           — /dashboard/txns 로 redirect (가계부·거래내역 통합)
│  ├ settings/         — 단일 라우트, 8개 섹션을 탭으로 전환
│  └ salary/ loan/ cash/ — 계산기 (클라 전용)
├ manifest.ts robots.ts sitemap.ts icon.tsx apple-icon.tsx icons/*
└ (레포 루트) proxy.ts — `/` 와 `/dashboard/*` 만 대상
```

### 화면 구성 (`src/screens/`)

- `landing/LandingPage.tsx`는 서버 컴포넌트다. 메뉴는 `LandingNav`, 체험 영역은 `InteractiveDemo`, 로그인·데모 이동은 `LandingRedirect`에서 처리한다.
- `auth/` — `PcLogin`/`MobileLogin`, `PcSignup`/`MobileSignup`, `PcForgot`/`MobileForgot`(`mode="request" | "reset"`), 공유 `useAuthForms`·`authRoute`·`AuthField`·`SignupForm`·`PasswordStrength`·`AgreeCheck`·`SignupSent`
- `home/` — `HomePage`, `BudgetHero`, `Upcoming`, `RecentTxns`, `Checklist`, `StickyNotes.tsx`의 `DeskBoard`, PC·모바일이 공유하는 `DailyLogCard.tsx`·`PinnedInfoCard.tsx` 및 `BoardPanel.tsx`, `MiniCalendar`, `FocusTimer`, `timers/*`
- `txns/TxnsPage.tsx` (내역 | 분석 탭) + `ledger/TxnModal.tsx`
- `calendar/` — `CalendarPage`, `EventModal`
  - 두 모달 모두 "한 줄 입력 + 폼 하나(추가·수정 공용)" 구조. 폼 뼈대는 `src/components/ModalForm.module.css` 공용.
- `memo/` — `MemoPage`(선택·저장), `MemoListPane`(목록), `MemoQuickSearch`(빠른 검색), `memoSearch.ts`(필터와 순위), `MemoEditor`(PC·모바일 공용)
- `subs/` — `SubsPage`, `SubFormModal`(추가·수정 공용)
- `settings/` — `SettingsPage` + `sections/*`. 저장 로직이 없는 항목은 `SettingRow` 의 `comingSoon` 으로 "준비중" 표시 + 비활성.
- `salary/`, `loan/`, `tools/`
- `mobile/` — `MobileApp`(탭 홈/거래/＋/캘린더/메모), `useMobileNavigation`(경로·방문 기록), `sheets/MobileSheets`(시트 대상과 열림 상태), `tabs/*`, `sheets/*`(공용 `Sheet`·`useSheet`·`useSheetAction`), `screens/*`, `shared/*`. 내 메뉴에서 구독·테마·월급일·계산기(PC 화면 재사용)·프로필(계정 삭제 포함)로 들어간다.

공용: `src/components/ui/`(Button, IconButton, Segmented, Chip, Card, PageHeader, Amount, Badge, Field, EmptyState), `Shell.tsx`(AppFrame/Sidebar/Topbar), `Modal.tsx`, `Icon.tsx`, `SearchOverlay/`.

### 데이터 레이어 (3-tier)

```
DataSource (mock | supabase) → Repository.store → useSyncExternalStore → useXxx() → component
```

- 대시보드 레이아웃에서 인증과 클라이언트 저장소 초기화를 마친 뒤 화면을 마운트한다. PC와 모바일이 같은 저장소 스냅샷을 구독한다.
- `src/server/keys.ts` 의 플랜 캐시 키는 플랜 조회와 결제 복귀 확인에서 공유한다.
- 클라: `src/data/` — `store.ts`(불변 스냅샷 store), `source/{types,mock,supabase,index}.ts`, `source/mappers/*`(row ↔ 도메인), `useRepositoryQuery.ts`, 도메인 훅 파일들.
- 모든 도메인 훅은 `upsert` / `remove` 를 돌려준다. **폼·모달의 저장·삭제 버튼은 반드시 이 둘로 끝나야 한다** (`onClose` 만 부르면 입력이 사라진다).

**데이터 규칙 (어기면 실데이터에서만 깨진다):**

- **새 항목을 만들 때 `id` 를 보내지 않는다.** id 는 저장소가 정한다(Supabase 는 uuid, mock 은 순번). `id: Date.now()` 로 만들면 저장된 행과 id 가 달라진다. 만든 직후 그 항목을 열어야 하면 `const saved = await upsert(draft)` 의 `saved.id` 를 쓴다.
- 수정은 `upsert({ ...기존, ...변경 })`.
- DB 에 없는 상태·필드를 UI 에 두지 않는다. 예: 구독 상태는 `active | paused` 뿐(해지 = 삭제), 구독 색은 카테고리를 따라감, 거래의 결제수단은 저장되지 않음.
- 구독 결제일: `day` 는 일(1~31). 연 결제의 결제 월은 `next`("MM.DD")에 담는다. 표기는 `formatBillingRule(sub)`, 카테고리는 `SUB_CATEGORY_OPTIONS` (`src/data/subscriptions.ts`).
- 반복 일정은 `src/lib/event-occurrences.ts` 로 펼쳐서 그린다. 월급일은 `src/lib/payday.ts` + `inferPayday`.

### 인증 / 보호

- `proxy.ts` — `/dashboard/*` 진입 전 세션 갱신 + 미인증 시 `/login?next=...`. `/` 는 세션 쿠키가 있는 요청만 검사해 로그인 사용자를 `/dashboard` 로 보낸다(쿠키 없으면 Supabase 호출 없이 통과). env 미설정 시 통과.
- 클라: `useAuth()` — status `'unknown' | 'authed' | 'guest'`.
- Google OAuth·가입 확인 메일·비밀번호 재설정 메일 모두 `/auth/callback` 으로 돌아온다. 재설정은 `next=/reset-password`.
- `next` 는 내부 경로만 허용(`src/lib/auth/flow.ts`). Supabase 오류 메시지는 `src/lib/auth/errors.ts` 에서 한국어로 바꾼다.
- Supabase 대시보드의 Site URL / Redirect URLs 에 없는 주소로는 돌아오지 못한다(Site URL 로 떨어짐).

### 플랜 · 결제

- `profiles.plan` (`free | pro`) 은 결제 webhook(service_role)만 바꾼다. `0013_protect_profile_plan.sql` 트리거가 일반 사용자 요청의 변경을 막는다.
- 현재 Pro 로 잠긴 기능은 없다. 판매 문구에 없는 기능을 적지 않는다.

### Tweaks / 데모

- `usePreferences()` (Zustand persist) — 다크모드 / 액센트 컬러 / 월급일 등 환경설정.
- 다크 모드는 `body.dark`, 액센트는 CSS 변수 `--yellow`(`--highlight`) 를 런타임에 바꾼다.
- `<TweaksPanel>` 은 개발용. dev 빌드와 `NEXT_PUBLIC_SHOW_TWEAKS=1` 빌드에서만 마운트.
- `useDataModeStore` — `live | mock`. persist 안 함.

## 스타일

- 토큰은 `src/styles/styles.css` 에 정의: `--paper/--surface/--sunken/--line/--line-strong/--ink/--ink-2/--ink-3/--on-ink/--highlight/--on-highlight/--income/--alert`, 글자 `--text-hero…--text-xs`, 모서리 `--radius-sm/md/lg/pill`, 간격 `--space-1…7`. 옛 이름(`--bg`, `--card`, `--ink-mute`, `--red` …)은 별칭으로 남아 있다.
- 글꼴: Pretendard(`next/font/local`, `--font-sans`). Gaegu(`--hand`)는 로고에만(스티커 메모도 본문 글꼴). 숫자는 `tabular-nums`. 실제 고정폭은 `--code`.
- 공용 디자인 토큰은 `styles.css`에서 관리한다. 셸과 캘린더는 CSS 모듈을 쓰고, 랜딩 전용 `landing.css`는 랜딩 화면에서만 불러온다.
- **새 글로벌 클래스 금지.** 컴포넌트 옆 `*.module.css` 를 쓴다. 새 CSS 에 hex 를 직접 쓰지 않고 토큰을 쓴다.
- 화면 머리는 `PageHeader`, 버튼·칩·세그먼트·입력은 `src/components/ui` 를 쓴다. 아이콘은 `Icon`. UI 에 이모지를 아이콘처럼 쓰지 않는다.

## 컨벤션

- 모든 UI 카피는 한국어, **해요체**(`-요`). 기존 문구 톤에 맞춘다.
- 실제로 동작하지 않는 것을 화면에 두지 않는다: 빈 핸들러 버튼, 가짜 수치·후기, 저장 안 되는 입력 금지. 아직 없으면 빼거나 "준비중" 으로 비활성 표시.
- TypeScript: `@ts-nocheck` 추가 금지. 정 필요하면 `@ts-expect-error` + 사유. 신규 코드는 `any` 없이 실 타입.
- 라우트 page.tsx 는 가능한 RSC. 인터랙션 leaf 만 `'use client'`.
- 첫 렌더에서 `window` 를 읽어 분기하지 않는다(hydration 오류). `useMediaQuery` 는 hydration 뒤에 실제 값을 준다.
- **a11y (jsx-a11y, `--max-warnings 0`)**: 클릭 가능한 요소는 진짜 `<button>` / `<a href>`. 전환이 어려운 div/span 은 `src/lib/a11y.ts` 의 `pressable()`. 모달은 `Modal`(role="dialog") 을 쓴다. `no-autofocus` 는 off — 모달 첫 입력 포커스는 허용.

## Commit message convention

- 작업 단위마다 검증 결과를 확인하고 관련 파일만 묶어 로컬 커밋한다. 푸시와 배포는 별도 요청이 있을 때 진행한다.
- **본문은 한국어.** Conventional Commits 접두사(`feat:`, `fix:`, `chore:`, `refactor:`, `docs:` 등)는 영어. 예: `fix(subs): 구독 수정·삭제가 저장되지 않던 문제 수정`.
- `Co-Authored-By` / `🤖 Generated with` 풋터 추가 안 함 (전역 룰).

## 도메인 ↔ DB 스키마

- **`supabase/migrations/*.sql`** — 스키마 변경은 새 파일로 추가(현재 0003~0014). 원격 적용은 수동(Supabase CLI 또는 SQL Editor).
- `src/data/source/db.types.ts` 는 0009·0011·0012 의 컬럼/테이블이 빠져 있다. 스키마를 건드릴 때 `supabase gen types` 로 다시 만든다.
- `docs/schema-alignment.md` — 도메인 타입 vs 컬럼 매핑.
- `docs/supabase-plan.md` — 테이블 DDL, RLS, 트리거.
- `docs/supabase-e2e-checklist.md` — Supabase 연동 수동 검증 체크리스트.
- `docs/redesign-2026-12.md` — UI 스펙(토큰·공용 컴포넌트·화면별 규칙·진행 상황).
- `docs/monetization-plan.md` — 수익화 기획.
- 그 밖의 `docs/*-handoff.md`, `nextjs-migration-plan.md`, `css-global-audit.md`, `*-audit-*.md` 는 지난 단계의 기록이다. 현재 상태의 근거로 쓰지 않는다.

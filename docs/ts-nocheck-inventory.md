# 타입 안전성 우회 인벤토리 (`@ts-*` · `eslint-disable` · `any`)

> 전면 재작성: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)

타입 검사·린트를 우회하는 코드가 몇 개, 어디에 있는지, 그리고 그것을 막는(또는 못 막는) ESLint·tsconfig·빌드 설정을 정리한다. 숫자를 갱신할 때는 §2 명령을 그대로 다시 돌린다.

## 1. 현재 상태 요약

| 항목 | 개수 | 파일 | 막는 설정 |
|---|---|---|---|
| `@ts-nocheck` | 0 | — | `ban-ts-comment` error |
| `@ts-ignore` | 0 | — | `ban-ts-comment` error |
| `@ts-expect-error` | 0 | — | 설명 3자 이상이면 허용 |
| `eslint-disable*` | 13 (그중 미사용 4) | 9 | 없음 |
| `: any` | 61 | 48 | 없음 (`no-explicit-any: off`) |
| `as any` | 2 | 2 | 없음 |
| 제네릭·배열 위치 `any` (`Record<…, any>`, `any[]`) | 3 | 3 | 없음 |
| 암묵적 any (`noImplicitAny: false` 라 허용) | 145 | 33 | 없음 |

- 측정 시각: 2026-12-14 12:29–12:38 KST, 작업 트리. `src/styles`·`src/components`·`app/layout.tsx`(측정 중 `app/dashboard/layout.tsx` 도)는 UI 개편 작업이 수정 중이라 이 시각 기준 숫자다. 커밋 33a7cf4 에 `git grep` 으로 세어도 `@ts-*`·`eslint-disable`·`: any`·`as any` 는 같은 숫자였다.
- 문서의 줄 번호는 커밋 33a7cf4 기준. 개편 중인 `app/dashboard/layout.tsx`·`src/components/SearchOverlay/SearchOverlay.tsx` 는 작업 트리에서 줄이 이미 움직였다(건수는 같음).
- 같은 시각 `tsc --noEmit` 에러 0. `pnpm lint` 와 같은 명령에 `no-explicit-any` 만 켠 실행(§2)에서 그 규칙 외 문제 0 → lint 통과 상태.
- `: any`·`as any` 는 화면 레이어(`src/screens/**`), `app/dashboard/layout.tsx`, `src/data/source/supabase.ts`(1건)에만 있다. `src/server`·`src/lib`·`src/store`·`app/api`·`proxy.ts`·`scripts/` 는 0.

## 2. 측정 범위와 명령

범위: `src/` `app/` `scripts/` + 레포 루트 `*.ts`(proxy.ts, next.config.ts, instrumentation*.ts, sentry.*.config.ts, tailwind.config.ts, next-env.d.ts). 제외: `node_modules`, `.next`, `WLD (4)/`. `supabase/functions/` 는 따로 grep 해서 0건.

```sh
# 레포 루트에서
F="--include=*.ts --include=*.tsx --exclude-dir=node_modules --exclude-dir=.next"
T="src app scripts *.ts"
grep -rnI   $F '@ts-nocheck' $T | wc -l                       # 0
grep -rnI   $F '@ts-ignore' $T | wc -l                        # 0
grep -rnI   $F '@ts-expect-error' $T | wc -l                  # 0
grep -rnI   $F '@ts-check' $T | wc -l                         # 0
grep -rnI   $F 'eslint-disable' $T | wc -l                    # 13  (-l 로 바꾸면 파일 9)
grep -rnIoE $F ':\s*any\b' $T | wc -l                         # 61  (파일 48)
grep -rnIoE $F '\bas any\b' $T | wc -l                        # 2
grep -rnIoE $F '\bany\[\]|[<,]\s*any\s*[>,]' $T | wc -l       # 3
grep -rnIoE $F '\}:\s*any\)' $T | wc -l                       # 53  (props 구조분해)
grep -rnIoE $F ':\s*any\b|\bas any\b' $T | cut -d: -f1 | sort | uniq -c | sort -rn   # 파일별
grep -rnIE '@ts-|eslint-disable|\bany\b' supabase/functions | wc -l                  # 0
```

grep 이 아닌 측정 (파일을 바꾸지 않는 실행):

```sh
# 끌 경고가 없는데 남은 disable 주석
node_modules/.bin/eslint --report-unused-disable-directives $(grep -rlI $F eslint-disable $T)   # 4건 보고
# no-explicit-any 를 켰을 때 위반 수 (설정 파일은 그대로)
node_modules/.bin/eslint . --ext .js,.jsx,.ts,.tsx \
  --rule '{"@typescript-eslint/no-explicit-any":"error"}' --format unix | grep -c no-explicit-any   # 66 (파일 50)
# noImplicitAny 를 켰을 때 암묵적 any 수 (--incremental false: tsbuildinfo 안 씀)
node_modules/.bin/tsc --noEmit --incremental false --noImplicitAny -p tsconfig.json | grep -c 'error TS'   # 145
```

## 3. 막는 설정

### 3.1 ESLint — `.eslintrc.cjs`, `package.json` 의 `lint`

| 설정 | 값 | 효과 |
|---|---|---|
| `@typescript-eslint/ban-ts-comment` | `error` — `ts-nocheck: true`, `ts-ignore: true`, `ts-expect-error: "allow-with-description"`, `ts-check: false` | `@ts-nocheck`·`@ts-ignore` 는 에러, `@ts-expect-error` 는 설명 3자 이상일 때만 통과. 값은 `plugin:@typescript-eslint/recommended`(설치본 8.59.2) 기본값과 같다 — 명시 선언은 고정 용도 (`node_modules/@typescript-eslint/eslint-plugin/dist/rules/ban-ts-comment.js` 의 `defaultOptions`, `minimumDescriptionLength` 3) |
| `@typescript-eslint/no-explicit-any` | `off` | recommended 의 `error` 를 끈다. 위 주석: "시안 기반 코드 — 점진 정리 중. TS 도입 후 단계적 강화." |
| disable 주석 통제 | 없음 | `noInlineConfig`·`reportUnusedDisableDirectives` 미설정, lint 스크립트에 `--report-unused-disable-directives` 없음, eslint-comments 류 플러그인 미설치 |
| `--max-warnings 0` | `pnpm lint` | `warn` 규칙(`react-hooks/exhaustive-deps`, jsx-a11y 3종, `@typescript-eslint/no-unused-vars`)도 실패 → disable 주석은 주로 이 경고들을 끄는 데 쓰인다 (§4.2) |
| `ignorePatterns` | `dist`, `node_modules`, `WLD (4)`, `archive`, `.next`, `*.cjs`, `supabase/functions` | 이 경로는 검사 밖. `dist`·`archive` 디렉토리는 현재 없음 |
| `--ext .js,.jsx,.ts,.tsx` | `pnpm lint` | `.mjs`(`postcss.config.mjs`) 는 검사 밖 |

**빈틈 — disable 주석으로 `ban-ts-comment` 자체를 끌 수 있다.** stdin 으로 확인한 결과(파일 생성 없음):

| 입력 (`--stdin --stdin-filename src/__probe.ts`) | 결과 |
|---|---|
| `// @ts-nocheck` | error |
| `/* eslint-disable @typescript-eslint/ban-ts-comment */` + `// @ts-nocheck` | **통과** |
| `// @ts-ignore` | error (`@ts-expect-error` 권고) |
| `// @ts-expect-error` (설명 없음) | error |
| `// @ts-expect-error 라이브러리 타입 누락` | 통과 |

2026-05 의 `@ts-nocheck` 27개 파일이 바로 이 형태(`/* eslint-disable @typescript-eslint/ban-ts-comment */` + `// @ts-nocheck`)였다 (`git show 27a6e3b:src/components/IosFrame.tsx`). 현재 파일 단위 `/* eslint-disable … */` 는 0건이다.

### 3.2 TypeScript — `tsconfig.json`

| 옵션 | 값 | 의미 |
|---|---|---|
| `strict` | `true` | |
| `noImplicitAny` | `false` | strict 계열 중 끈 것은 이 하나. 타입 없는 파라미터·구조분해·인덱싱이 조용히 `any` 가 된다 → §4.4 |
| `noUncheckedIndexedAccess` | `false` | 인덱스 접근 결과에 `undefined` 를 넣지 않음 |
| `skipLibCheck` | `true` | `.d.ts` 검사 생략 |
| `allowJs` / `checkJs` | `true` / `false` | `include` 가 `**/*.ts`·`**/*.tsx` 뿐이고 src·app·scripts 에 JS 파일이 없어 현재 영향 없음 |
| `exclude` | `node_modules`, `dist`, `.next`, `WLD (4)`, `archive`, `supabase/functions` | `supabase/functions/`(Deno Edge Function)는 tsc·ESLint 둘 다 밖. 현재 우회 패턴 0건 |

### 3.3 언제 검사되나

| 경로 | 타입 검사 | ESLint |
|---|---|---|
| `pnpm typecheck` (`tsc --noEmit`) | O | — |
| `pnpm lint` | — | O |
| `pnpm verify` (typecheck + lint + build) | O | O |
| `next build` (Next 16.2.6) | O — `next.config.ts` 의 `typescript.ignoreBuildErrors: false` | X — `next.config.ts` 주석 "Next 16: next lint 제거. lint 는 npm run lint 가 담당", `node_modules/next/dist/build/index.js` 에 lint 호출 없음 |

- 저장소에 CI 워크플로(`.github/`)와 git hook(husky, lint-staged)이 없다. 따라서 `ban-ts-comment` 는 누군가 `pnpm lint`/`pnpm verify` 를 돌릴 때만 작동한다. `CLAUDE.md` 가 `pnpm verify` 를 커밋 전 게이트로 지정하지만, 실제로 돌리는지는 저장소에서 확인 불가.
- Vercel: `vercel.json` 에 `buildCommand` 가 없다(`framework: "nextjs"`). 대시보드에서 빌드 명령에 lint 를 넣었는지는 저장소에서 확인 불가.

## 4. 재고 상세

### 4.1 TS 지시 주석 — 0건

`@ts-nocheck`·`@ts-ignore`·`@ts-expect-error`·`@ts-check` 모두 0. 문자열로는 `.eslintrc.cjs:27` 주석의 `@ts-nocheck` 언급 하나뿐이다(지시 아님, `*.cjs` 라 §2 범위 밖).

### 4.2 `eslint-disable` — 13건 / 9파일

전부 `eslint-disable-next-line` 형식이다. 파일 단위 `/* eslint-disable */` 와 인라인 규칙 설정 주석은 없다.

| 위치 | 끄는 규칙 | 사유 표기 | 상태 |
|---|---|---|---|
| `src/screens/memo/MemoPage.tsx:169` | jsx-a11y `click-events-have-key-events`, `no-noninteractive-element-interactions` | `--` 인라인 (li 시맨틱 유지, "내부 button 전환 리팩토링에서 처리 예정") | 사용 중 |
| `src/screens/memo/MemoPage.tsx:472` | `react-hooks/exhaustive-deps` | 없음 | **미사용** |
| `src/screens/tools/PdfEditor.tsx:76` | `react-hooks/exhaustive-deps` | 앞줄 주석 ("initialFiles 참조 변경 시에만 재실행") | **미사용** |
| `src/screens/tools/PdfEditor.tsx:84` | `react-hooks/exhaustive-deps` | 앞 블록 주석 ("unmount 시 URL 정리") | 사용 중 — 아래 주의 |
| `src/screens/settings/sections/Profile.tsx:18` | `react-hooks/exhaustive-deps` | 앞 블록 주석 | 사용 중 |
| `src/screens/mobile/tabs/Home.tsx:114` | `react-hooks/exhaustive-deps` | 없음 | 사용 중 |
| `src/screens/tools/ImageTools.tsx:94`, `:212` | jsx-a11y `no-static-element-interactions`, `click-events-have-key-events` | 앞줄 JSX 주석 (키보드는 내부 '파일 선택' 버튼) | 사용 중 |
| `src/screens/home/Checklist.tsx:108`, `:138` | jsx-a11y `click-events-have-key-events`, `no-noninteractive-element-interactions` | `--` 인라인 (시맨틱 li 유지) | 사용 중 |
| `src/components/SearchOverlay/SearchOverlay.tsx:207` | 위와 같음 | `--` 인라인 (다이얼로그 클릭 전파 차단) | 사용 중 |
| `app/tools/pdf/page.tsx:48`, `app/tools/crop/page.tsx:48` | `react/no-danger` | 없음 | **미사용** — `react/no-danger` 는 `plugin:react/recommended` 에 없고 따로 켜지도 않았다 |

- 규칙별: `react-hooks/exhaustive-deps` 5, jsx-a11y 6, `react/no-danger` 2.
- "미사용" = `--report-unused-disable-directives` 가 보고한 4건. 끌 경고가 없는데 주석만 남아 있다.
- `PdfEditor.tsx:84` 주의: 의존성 `[]` 인 effect 의 cleanup 이 첫 렌더의 `items`(초기값 `[]`, `:29`)를 캡처한다. 언마운트 때 revoke 대상이 비어 있어, 같은 파일 `:69` 주석("제거 시점은 onClear 또는 unmount")의 의도와 어긋난다.

### 4.3 명시적 `any` — 63건 (`: any` 61 + `as any` 2) / 49파일

형태별:

| 형태 | 건수 | 위치 |
|---|---|---|
| 컴포넌트 props 구조분해 `({ … }: any)` | 53 | `src/screens/**` 컴포넌트 |
| 콜백 파라미터·필드 `: any` | 8 | `app/dashboard/layout.tsx:199,200,207,208` (TxnModal/EventModal `onSave`·`onDelete`), `:231,232` (`Tweaks` props), `src/screens/home/HomePage.tsx:23`, `src/screens/calendar/CalendarPage.tsx:62` |
| `as any` | 2 | `src/data/source/supabase.ts:71` (`makeRepo` upsert — `client.from(cfg.table as never) as any`), `src/screens/mobile/sheets/AddEventSheet.tsx:71` (upsert 인자 객체 전체) |

디렉토리별:

| 디렉토리 | 건수 |
|---|---|
| `src/screens/mobile` | 21 |
| `src/screens/auth` | 18 |
| `app/dashboard` | 6 |
| `src/screens/settings` | 5 |
| `src/screens/ledger` | 4 |
| `src/screens/home` | 4 |
| `src/screens/calendar` | 4 |
| `src/data` | 1 |

파일별 상위 (2건 이상. 나머지 40개 파일은 1건씩):

| 파일 | 건수 |
|---|---|
| `app/dashboard/layout.tsx` | 6 |
| `src/screens/mobile/sheets/TimerSettingsSheet.tsx` | 3 |
| `src/screens/mobile/sheets/AddEventSheet.tsx` | 2 |
| `src/screens/ledger/TxnModal.tsx` | 2 |
| `src/screens/calendar/EventModal.tsx` | 2 |
| `src/screens/calendar/CalendarPage.tsx` | 2 |
| `src/screens/auth/PcSignup.tsx` | 2 |
| `src/screens/auth/PcForgot.tsx` | 2 |
| `src/screens/auth/MobileSignup.tsx` | 2 |

제네릭·배열 위치 3건: `src/screens/calendar/CalendarPage.tsx:43`·`src/screens/mobile/tabs/Calendar.tsx:74` (`Record<number, any[]>`), `src/components/TweaksPanel.tsx:148` (`T extends Record<string, any>`). `no-explicit-any` 를 켜면 63 + 3 = 66건이 보고된다(§2).

### 4.4 암묵적 any — 145건 / 33파일 (`noImplicitAny` 를 켰을 때)

타입 표기가 아예 없는 자리라 §4.3 과 겹치지 않는다.

| 코드 | 뜻 | 건수 |
|---|---|---|
| TS7006 | 파라미터 타입 없음 | 90 |
| TS7031 | 구조분해 바인딩 타입 없음 | 37 |
| TS7053 | 인덱싱 결과가 any | 18 |

전부 `src/screens/` 안이다 (`app/`·`src/data`·`src/server`·`src/lib` 0). 디렉토리별: auth 48 · mobile 26 · subs 20 · home 18 · ledger 10 · loan 6 · calendar 6 · txns 4 · salary 3 · settings 2 · memo 2.

| 파일 (상위 10) | 건수 |
|---|---|
| `src/screens/subs/SubsPage.tsx` | 20 |
| `src/screens/mobile/shared/SwipeRow.tsx` | 11 |
| `src/screens/auth/MobileSignup.tsx` | 10 |
| `src/screens/ledger/TxnModal.tsx` | 8 |
| `src/screens/home/StickyNotes.tsx` | 8 |
| `src/screens/auth/MobileOnboarding.tsx` | 8 |
| `src/screens/home/ToolCard.tsx` | 7 |
| `src/screens/auth/MobileLogin.tsx` | 7 |
| `src/screens/loan/LoanSearch.tsx` | 6 |
| `src/screens/calendar/EventModal.tsx` | 6 |

### 4.5 참고 — 그 밖의 타입 단언

| 패턴 | 건수 | 위치 · 이유 |
|---|---|---|
| `as never` | 14 | `src/data/source/supabase.ts` 8건 (`:57,71,82` — `makeRepo` 의 `cfg.table: string` 을 Supabase 테이블명 타입에 넣으려고; `:205,213,220,228,236` — `makeRepo<…, never>` 의 mapper 입력). `src/server/{events,subscriptions,pinned-info,memos,checklist,sticky-notes}.ts:15` 6건 — `src/lib/supabase/server.ts` 의 `createServerClient` 에 `Database` 제네릭이 없어 RSC 쿼리 행이 타입 없이 나오고, mapper 로 넘길 때 단언 |
| `as unknown as` | 3 | `src/data/source/mappers/memos.ts:13`, `sticky-notes.ts:17`, `checklist.ts:25` — DB `id: string`(`src/data/source/db.types.ts`)을 도메인 `id: number`(`src/types.ts` 의 `MemoDoc`·`StickyNote`·`ChecklistTask`)로 단언. 런타임 값은 문자열 |

명령: `grep -rnIoE $F '\bas never\b' $T | wc -l` (14), `grep -rnIoE $F '\bas unknown as\b' $T | wc -l` (3).

## 5. 남은 일 (근거 있는 것만)

| 항목 | 근거 |
|---|---|
| 미사용 disable 주석 4건 정리 — `MemoPage.tsx:472`, `PdfEditor.tsx:76`, `app/tools/{pdf,crop}/page.tsx:48` | §2 `--report-unused-disable-directives` 결과 |
| 메모 폴더 `li` 키보드 접근을 내부 button 으로 전환 | `src/screens/memo/MemoPage.tsx:169` 주석 "내부 button 전환 리팩토링에서 처리 예정" |
| `no-explicit-any` 단계적 강화 (현재 off, 켜면 66건) | `.eslintrc.cjs` 주석 "TS 도입 후 단계적 강화", `CLAUDE.md` "`: any` 는 마이그레이션 잔재용으로만 허용 … 신규 코드는 실 타입", `docs/ux-audit-2026-07-11.md` C10 "라운드별 `any` 정리 spike" |
| `PdfEditor` 언마운트 시 object URL revoke 가 실제로 되는지 확인 | §4.2 주의 — `src/screens/tools/PdfEditor.tsx:29,69,79-85` |

`noImplicitAny` 활성화 계획은 코드·문서 어디에도 없다. §4.4 숫자는 현황 측정으로만 둔다.

## 6. 이전 기록

이 문서의 이전 판(2026-05-08 작성, `git show 27a6e3b:docs/ts-nocheck-inventory.md`)에서 지금도 유효한 내용.

| 날짜 | 기록 | 근거 |
|---|---|---|
| 2026-05-08 | Phase 0 인벤토리: `@ts-nocheck` 27개 파일을 P0(진입점)~P4(테스트)로 분류, "Phase 5 에서 전부 제거" 목표. 신규 `@ts-nocheck` 금지는 당시 코드리뷰 규칙이었다. | 커밋 27a6e3b |
| 2026-05-08 | 사고: LandingPage(현 `src/screens/landing/LandingPage.tsx`) 마지막 줄 시안 잔재 `window.Landing = Landing;` 이 `@ts-nocheck` 때문에 typecheck 에 안 잡히고 런타임 `ReferenceError` 로 메인 화면을 깨뜨림. 같은 날 수정. `@ts-nocheck` 금지의 직접 근거. | 커밋 69574d1 |
| 2026-05-09 | Phase 5 에서 27 → 0 회복 완료. 파일마다 붙어 있던 `/* eslint-disable @typescript-eslint/ban-ts-comment */` 도 함께 사라졌고(직전 커밋 1 → 0), `.eslintrc.cjs` 에 `ban-ts-comment` 를 `error` 로 명시. | 커밋 8bd8796 |

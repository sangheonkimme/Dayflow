# Dayflow UI/UX 리디자인 명세 (2026-12)

> 작성일: 2026-12-14 · 상태: 구현 진행 중 (브랜치 `feature/sangheon/ui-redesign`)
> 시안 캔버스: https://claude.ai/artifact/RN7eBpunbCBRoh1T4BaWYy
> 이 문서가 리디자인 구현의 **단일 기준**이다. 화면별 작업자는 여기 적힌 토큰·컴포넌트·범위만 따른다.

## 0. 한 줄 방향

**종이 책상 브랜드는 유지하되, 돈 흐름을 첫 화면 맨 위로, 메모는 보드로.**
장식(테이프·노이즈·손글씨 부제·이모지)은 걷어내고 위계를 세운다. 종이 감성은 스티커 메모와 로고, 형광펜 한 줄에만 남긴다.

## 1. 점검에서 확인한 문제 (2026-12-14, 데모 모드 실행 + 코드 대조)

| # | 문제 | 근거 |
|---|---|---|
| A1 | 홈에서 돈이 가장 아래 | 홈 높이 2,719px. 가계부 요약은 스티커·도구 카드·타이머 3개 다음(약 1,800px 지점) |
| A2 | 다크모드에서 홈 깨짐 | 스티커 영역이 밝은 배경 + 밝은 글자. 하드코딩 색이 토큰을 안 탐 |
| A3 | 모바일: 닫힌 시트로 포커스 진입 | Tab 포커스가 숨은 시트 버튼으로 들어가고 `.dfm` 이 722px 스크롤됨. 시트 7개가 항상 마운트 |
| A4 | 하드코딩 문구 | `Shell.tsx` Topbar "좋은 아침이에요 … 4개의 일정과 1개의 포모도로", `LedgerPage.tsx` "2026년 11월 · 4주차", `TxnModal.tsx`·`EventModal.tsx` 의 "⚡ B+C" 배지 |
| A5 | 거래내역 전량 렌더 | 276건 → 페이지 높이 25,869px, 페이징 없음. 필터 칩 4줄 |
| A6 | 가계부/거래내역 중복 | 두 메뉴가 같은 데이터의 요약/목록을 나눠 보여줌 |
| A7 | PC 구독 추가가 모바일 시트 | `app/dashboard/subs/SubsClient.tsx` 가 `mobile/sheets/AddSubSheet` import |
| A8 | 스타일 값 미통제 | 글자 크기 42종, 모서리 25종, hex 640곳, 인라인 style 1,110곳. 캡션색 `#8a8479` 대비 3.6:1 |
| A9 | 한글 폰트 미지정 | Plus Jakarta Sans 에 한글 없음 → OS 기본 폰트 |
| A10 | 모바일에 메모 없음 | 탭·메뉴 어디에도 메모 진입점 없음 |
| A11 | 사이드바 잘림 | 2줄 내비 항목 때문에 높이 900px 에서 마지막 항목이 잘림 |
| A12 | 데모 시드가 과거 고정 | 시드가 2025-06~2026-05 라 이번 달 수치가 전부 ₩0 |
| A13 | 설정 아바타 깨짐 | 프로필 섹션 아바타 대체 문자가 사각형 좌상단에 붙음 |

## 2. 범위 원칙 (모든 작업자 공통)

- **기능을 없애지 않는다.** 위치와 모양만 바꾼다. 옮기는 기능은 §5 에 적힌 자리로.
- **새 도메인·스키마·API 를 만들지 않는다.** 예산 설정, 월간 리포트, 명세서 가져오기는 아직 없는 기능이다. 메뉴·버튼을 만들지 않는다.
- **데이터 레이어(`src/data`, `src/server`, `supabase/`)는 건드리지 않는다.** 예외는 §6 에 명시한 작업뿐.
- 새 글로벌 클래스 금지. 화면 스타일은 컴포넌트 옆 `*.module.css`. 색·크기는 §3 토큰만 쓴다(hex 직접 금지, 인라인 style 은 동적 값에만).
- UI 문구는 한국어 해요체, 기존 톤. 이모지를 UI 글리프로 쓰지 않는다(아이콘은 `Icon` 컴포넌트).
- 클릭 요소는 실제 `<button>`/`<a href>`. 터치 타깃 44px 이상(모바일), PC 는 최소 36px.
- 자기 담당 파일만 수정한다. 다른 담당 파일에 문제가 보이면 고치지 말고 보고한다.
- git commit/push/branch 조작 금지. 패키지 매니저는 `corepack pnpm` (PATH 에 pnpm 없음).

## 3. 디자인 토큰

`src/styles/styles.css` 의 `:root` / `body.dark` 가 단일 원천. 기존 변수명은 별칭으로 유지해 기존 화면이 자동으로 따라오게 한다.

### 3.1 색

| 토큰 | 라이트 | 다크 | 용도 | 기존 별칭 |
|---|---|---|---|---|
| `--paper` | `#F6F3EC` | `#171614` | 페이지 바탕 | `--bg` |
| `--surface` | `#FFFDF8` | `#1F1E1B` | 카드, 입력 | `--card`, `--card-elev` |
| `--sunken` | `#EFEBE1` | `#2A2824` | 트랙, 세그먼트 바탕, 칩 | `--bg-paper` |
| `--line` | `#E4DFD2` | `#34312C` | 구분선, 카드 테두리 | `--line` |
| `--line-strong` | `#CFC8B6` | `#4A463F` | 입력·버튼 테두리 | `--line-strong` |
| `--ink` | `#1D1B16` | `#F2EEE4` | 본문, 지출 금액, 주 버튼 바탕 | `--ink`, `--accent` |
| `--ink-2` | `#55514A` | `#C9C3B6` | 보조 글 | `--ink-soft` |
| `--ink-3` | `#6E695F` | `#A09A8D` | 캡션·라벨 (대비 4.5:1 이상) | `--ink-mute` |
| `--on-ink` | `#FFFDF8` | `#171614` | 주 버튼 글자 | — |
| `--highlight` | `var(--yellow)` | 동일 | 형광펜, 선택 칩, D-day 배지 | `--yellow` (포인트 컬러 설정이 런타임에 바꿈) |
| `--on-highlight` | `#1D1B16` | `#1D1B16` | 형광·스티커 위 글자 (다크에서도 어두운 색) | — |
| `--income` | `#2456C7` | `#7FA8F5` | 수입·입금 | — |
| `--alert` | `#C2410C` | `#F0895A` | 예산 초과, 삭제 | `--red` |
| `--pink` / `--blue` | `#FFC1CE` / `#B9DCEC` | 동일 | 스티커 메모 전용 | 기존 유지 |

- 지출 금액은 `--ink` + `−` 기호, 수입은 `--income` + `+` 기호. 색만으로 구분하지 않는다.
- `--green` 은 남겨 두되 신규 사용 금지. 포인트 컬러 4종(yellow/coral/mint/lilac)은 그대로 `--yellow` 를 바꾼다.
- 그림자: 카드는 테두리만(그림자 없음). 떠 있는 것(모달·시트·스티커)만 `--shadow-md` / `--shadow-paper`.
- 바탕의 노이즈 텍스처·방사형 그라디언트 제거.

### 3.2 글자

- 본문 폰트: **Pretendard** 한 벌(`--font-sans`). 숫자는 `font-variant-numeric: tabular-nums`.
- `--mono` 는 금액 표시에 쓰이고 있으므로 sans + 고정폭 숫자로 바꾸고, 진짜 고정폭이 필요한 곳(코드, kbd)은 `--code`.
- 손글씨(`--hand`, Gaegu)는 **로고에만**. 스티커 메모도 본문 글꼴을 쓴다(계정·명령어 같은 내용이 읽혀야 해서 2026-12-15 에 바꿈). 페이지 제목 옆 손글씨 부제는 전부 제거.

| 토큰 | 크기/굵기 | 용도 |
|---|---|---|
| `--text-hero` | 56 / 700, 자간 −0.03em | 홈의 핵심 숫자 하나 |
| `--text-2xl` | 36 / 700, 자간 −0.02em | 상세 패널·모바일 핵심 숫자 |
| `--text-xl` | 24 / 700, 자간 −0.01em | 화면 제목 |
| `--text-lg` | 18 / 700 | 모달·시트 제목 |
| `--text-md` | 15 / 600 | 카드 제목 |
| `--text-base` | 14 / 400–600 | 본문, 표 |
| `--text-sm` | 13 / 400 | 보조 설명 |
| `--text-xs` | 12 / 600 | 라벨, 배지 |

### 3.3 모서리 · 간격

- 모서리: `--radius-sm` 8 (작은 버튼, 배지) · `--radius-md` 12 (버튼, 입력, 작은 카드) · `--radius-lg` 16 (카드) · `--radius-pill` 999 (칩).
- 간격: 4 · 8 · 12 · 16 · 20 · 24 · 32 (`--space-1` … `--space-7`). 카드 안쪽 24, 카드 사이 20.

## 4. 공용 컴포넌트 (`src/components/ui/`)

화면 작업자는 아래를 가져다 쓴다. 없는 변형이 필요하면 화면 쪽 module.css 로 해결하고 보고한다.

| 컴포넌트 | 요약 |
|---|---|
| `Button` | `variant: "primary" \| "secondary" \| "ghost" \| "danger"`, `size: "md"(44px) \| "sm"(36px)`, 실제 `<button>`; `href` 주면 `<a>` |
| `IconButton` | 정사각 44/36px, `aria-label` 필수 |
| `Segmented` | `options`, `value`, `onChange`. `role="group"` + `aria-pressed` |
| `Chip` | 선택형 알약. `selected` 면 `--highlight` 바탕 + `--ink` 테두리 |
| `Card` | `--surface` + 1px `--line` + `--radius-lg`, `padding` prop |
| `PageHeader` | 제목(`h1`, `--text-xl`) + 선택적 보조줄 + 우측 액션 슬롯. 손글씨 부제 없음 |
| `Amount` | `value`, `type: "in" \| "out"`, 기호·색·고정폭 숫자·`₩` 표기 일괄 처리 |
| `Badge` | 작은 라벨(`결제`, `입금`, D-day). `tone: "neutral" \| "highlight" \| "income"` |
| `Field` | `label` + 입력 슬롯 + 오류 문구. 44px 높이 |
| `EmptyState` | 제목 + 한 줄 설명 + 선택적 액션 |

## 5. 정보 구조와 화면별 명세

### 5.1 PC 셸 (`src/components/Shell.*`, `app/dashboard/layout.tsx`)

- 사이드바 내비는 **한 줄 항목**(44px, 아이콘 + 라벨). 보조 설명 줄 제거.
  - 홈
  - 머니: 거래(`/dashboard/txns`), 정기구독
  - 일상: 캘린더, 메모
  - 도구: 연봉 계산기, 대출 이자 계산기, (플래그 켜진 경우) 이미지 자르기, 이미지 → PDF
- "가계부" 항목은 없앤다. `/dashboard/ledger` 는 `/dashboard/txns` 로 리다이렉트.
- 하단: 사용자 행(아바타·이름·플랜) + 환경설정 + 로그아웃. 무료 플랜 로그인 사용자에게만 Pro 안내 카드(설정의 계정 탭으로 이동, 가격은 `src/lib/payments/pricing.ts` 에서 읽음).
- 높이 700px 에서도 내비가 잘리지 않아야 한다(넘치면 내비 영역만 스크롤).
- 초기 로딩 화면은 로고 + 뼈대(스켈레톤).

### 5.2 홈 (`src/screens/home/`)

위에서부터:

1. **상단 줄**: 날짜 + 데이터 기반 제목(예산 사용률에 따라 "이번 달은 예산 안쪽이에요" / "예산이 얼마 안 남았어요" / "이번 달 예산을 넘었어요", 거래가 없으면 "오늘도 차근차근 적어봐요"). 오른쪽에 빠른 기록 입력(Enter → 기존 빠른 기록 모달에 내용 전달), 검색 버튼(⌘K), 집중 타이머 버튼(누르면 기존 타이머 3종을 담은 팝오버).
2. **1행**: `BudgetHero`(넓게) + `Upcoming`.
   - `BudgetHero`: 남은 예산(= 이번 달 월급 실수령 − 지출, 기존 MoneyFlow 계산 유지), 월급일까지 D-day, 하루 사용 가능 금액, 사용률 막대 + "오늘" 표시(급여 주기 경과율), 분류별 지출 상위 5, 수입/지출/고정비(활성 구독 월 합계) 요약.
   - `Upcoming`: 앞으로 14일의 일정(`useEvents`) + 구독 결제일(`useSubscriptions`) + 다음 월급일을 날짜별로 묶어 최대 6줄.
3. **2행**: 왼쪽 열에 `RecentTxns`(최근 5건, 실제 `<table>`, 행 클릭 시 수정 모달, "전체 거래" 링크) + `DeskBoard`, 오른쪽 열에 `Checklist`(압축형) + 설정에서 켠 경우 미니 달력.
4. **`DeskBoard` "내 보드"**: 스티커 메모(최대 3장) · 오늘의 한 줄(daily-log) · 자주 쓰는 정보(pinned-info)를 카드 하나 안의 점 무늬 판에 붙여 둔다. 윗줄은 스티커 3장, 아랫줄은 종이 두 장. 따로 떨어진 카드 세 장으로 나누지 않는다(한 판에 모여 있는 밀도가 이 영역의 성격이다). 테이프 장식은 판에 붙은 것에만 쓴다.
   - 자주 쓰는 정보는 한 줄에 정보 하나(제목·구분선 없음). 비워 두고 나가면 지워진다.
   - 오늘의 한 줄은 종이에 바로 적는다(상자 안에 상자를 두지 않는다).
   - 모바일은 홈 탭 끝에 `DailyLogCard` · `PinnedInfoCard` 를 카드로 둔다.

- 홈의 도구 홍보 카드 3장은 제거(사이드바와 중복). 타이머 3장은 상단 팝오버로 이동.
- `MiniCalendar` 안의 저장되지 않는 "한 줄 메모"(HomePage 로컬 state)는 제거.
- 1440×900 에서 1·2행이 스크롤 없이 대부분 보여야 한다.

### 5.3 거래 (`src/screens/txns/`, `src/screens/ledger/`)

- 가계부 + 거래내역을 `/dashboard/txns` 하나로 합친다.
- 상단: 제목 "거래" + 월 이동(‹ 2026년 12월 ›) + 액션(CSV 내보내기, 영수증 첨부, ＋ 기록).
- 합계 띠: 수입 / 지출 / 남은 돈 / 건수 (선택한 달 기준).
- 탭 `내역 | 분석`.
  - 내역: 필터 한 줄(유형 세그먼트, 분류 선택, 결제수단 선택, 검색) → `<table>`(날짜·내역·분류·결제수단·금액, 같은 날은 날짜 한 번만) → 페이징(25건) → 오른쪽 상세 패널(기존 기능 유지).
  - 분석: 기존 가계부의 월별 추이 막대 + 분류별 지출.
- `TxnModal` 의 "⚡ B+C" 배지 제거, 칩의 이모지 제거.

### 5.4 메모 (`src/screens/memo/`)

- 보기 방식 `보드 | 목록` 세그먼트.
  - 목록: 기존 3단(폴더 · 목록 · 에디터) 그대로, 새 토큰으로 정돈.
  - 보드: 왼쪽 폴더, 위쪽 "고정한 메모" 줄, 아래 점 격자 보드에 메모 카드를 자유 배치(끌어서 이동). 본문에 이미지가 있으면 첫 장을 카드 위에 표시. 스티커 메모(sticky-notes 도메인, 최대 3장)도 보드에 함께 놓인다.
  - 카드 위치는 서버에 컬럼이 없으므로 **브라우저에만 저장**(`src/store/memoBoard.ts`, zustand persist). 위치가 없는 메모는 자동 격자 배치.
- 에디터는 `src/screens/memo/MemoEditor.tsx` 로 분리해 export(모바일 메모가 재사용).

### 5.5 정기구독 · 캘린더 · 설정 · 계산기

- 정기구독: PC 추가를 모바일 시트 대신 기존 `SubEditModal` 의 생성 모드로. `SubsClient.tsx` 의 `AddSubSheet` import 제거.
- 캘린더: `EventModal` 의 "⚡ B+C" 배지·이모지 제거, 토큰 정돈.
- 설정: 프로필 아바타 대체 문자 정렬 수정, 공용 컴포넌트로 정돈.
- 연봉·대출 계산기: 토큰 정돈, 손글씨 부제 제거.

### 5.6 모바일 (`src/screens/mobile/`)

- 탭: **홈 / 거래 / ＋ / 캘린더 / 메모**. 기존 "메뉴"는 상단 오른쪽 프로필 버튼으로 이동(구독·알림·프로필·테마·도구 그대로).
- 홈: 남은 예산 카드 → 다가오는 일 → 최근 거래 → 스티커 한 줄 → (아래로) 오늘 할 일.
- 빠른 기록 시트: 유형 세그먼트 → 한 줄 입력 → 해석 결과(금액 + 분류·날짜·결제수단 칩) → 자주 쓰는 기록 → 자세히 입력 / 저장.
- 시트는 **열릴 때만 마운트**하거나 닫힌 동안 `inert` + `visibility: hidden`. `.dfm` 은 `overflow: clip`.
- 메모 탭: 폴더 칩 + 고정 먼저 정렬된 목록 → 메모 열면 `MemoEditor` 재사용.

## 6. 데이터 관련 예외 작업

- 데모 시드(`src/data/*.ts` 의 seed 생성부)를 **오늘 기준 최근 12개월**로 굴린다. mock 모드에만 영향. 타입·저장 로직은 그대로.

## 7. 검증

- 게이트: `corepack pnpm verify` (typecheck + lint + build) 초록.
- 화면 확인: Supabase env 없이 `next dev` → localStorage `dayflow.auth.mock` 에 임의 사용자 JSON → `/dashboard` 에서 `window.postMessage({type:"__activate_edit_mode"})` 로 Tweaks 를 열고 "데모(시드)" 선택. 라이트·다크, 1440px·390px.

## 8. 1단계 구현 결과 — 화면 작업자가 지켜야 할 계약 (2026-12-14)

토큰·글꼴, 공용 컴포넌트, 공용 chrome, PC 셸은 구현이 끝났고 typecheck·lint·build 를 통과했다. 아래는 그 작업자들이 남긴 사용법이다. 화면 작업자는 이 절의 이름·props 를 그대로 쓴다.

### 8.1 토큰과 글꼴

## 글꼴 결정
- Pretendard 적용 성공 (npm pretendard@1.3.9). app/layout.tsx 에서 next/font/local 로 `../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2`(weight 45–920)를 `--font-sans` 로 넣습니다. Noto_Sans_KR 대체는 쓰지 않았습니다.
- `--font-hand` 는 Gaegu, `--font-mono` 는 JetBrains Mono(preload:false). html 에 주입되는 변수명은 그대로입니다.
- CSS 에서 쓰는 이름은 다음과 같습니다.
  - `--sans`: 본문. Pretendard 다음에 Apple SD Gothic Neo, Noto Sans KR, Malgun Gothic, system-ui 순으로 대체합니다.
  - `--hand`: 손글씨. 로고에만 씁니다(스티커 메모는 본문 글꼴).
  - `--code`: 진짜 고정폭이 필요한 곳에만 씁니다.
  - `--mono`: 레거시. 이제 `var(--sans)` 와 같습니다. 숫자 고정폭은 body 의 `font-variant-numeric: tabular-nums` 상속으로 처리합니다. 신규 코드는 --sans 를 쓰세요.

## 색 토큰 (라이트 / 다크)
- `--paper` #F6F3EC / #171614: 페이지 바탕
- `--surface` #FFFDF8 / #1F1E1B: 카드, 입력, 모달
- `--sunken` #EFEBE1 / #2A2824: 트랙, 세그먼트 바탕, 칩, 배지 바탕
- `--line` #E4DFD2 / #34312C: 구분선, 카드 테두리
- `--line-strong` #CFC8B6 / #4A463F: 입력·버튼 테두리
- `--ink` #1D1B16 / #F2EEE4: 본문, 지출 금액, 주 버튼 바탕
- `--ink-2` #55514A / #C9C3B6: 보조 글
- `--ink-3` #6E695F / #A09A8D: 캡션·라벨 (대비 4.5:1 이상)
- `--on-ink` #FFFDF8 / #171614: --ink 바탕 위 글자. 바탕을 --income 이나 --alert 로 채운 버튼·배지 위 글자도 이걸 씁니다.
- `--highlight` = var(--yellow): 형광펜, 선택 칩, D-day 배지. 포인트 컬러 런타임 변경을 따라갑니다.
- `--on-highlight` #1D1B16 (다크도 같음): 형광·스티커(yellow/pink/blue/highlight) 위 글자. 스티커 안에서 var(--ink) 를 쓰면 다크에서 밝아지니 반드시 이걸 쓰세요.
- `--income` #2456C7 / #7FA8F5: 수입·입금 (+ 기호와 함께)
- `--alert` #C2410C / #F0895A: 예산 초과, 삭제
- `--yellow` #FFE27A: 실제 값. app/dashboard/layout.tsx 가 html 인라인으로 덮어씁니다.
- `--yellow-edge`, `--pink`, `--pink-edge`, `--blue`, `--blue-edge`, `--tape`, `--tape-edge`: 스티커 전용. 다크에서도 같은 값입니다.
- `--green`: 레거시. 신규 사용 금지입니다.
- `--scrim` rgba 45% / 60%: 모달·시트 뒤에 까는 막

## 기존 이름 별칭 (`:root, body` 에 선언, 다크 자동 추종)
- `--bg` → --paper
- `--bg-paper` → --sunken. 예전보다 어두운 쪽으로 바뀝니다.
- `--card`, `--card-elev` → --surface
- `--ink-soft` → --ink-2
- `--ink-mute` → --ink-3
- `--accent` → --ink
- `--red` → --alert
- `--highlight` → --yellow
- `--ink`, `--line`, `--line-strong` 은 원래부터 정식 이름입니다.

## 그림자 (떠 있는 것만, 카드에는 쓰지 않음)
- `--shadow-sm`: 세그먼트 선택 칸
- `--shadow-md`: 팝오버, 보드 위 메모 카드
- `--shadow-paper`: 스티커
- `--shadow-lift`: 모달·시트

다크에서는 검정 계열로 다시 정의했습니다.

## 글자 (§3.2)
- 크기
  - `--text-hero` 56: 700 + `--tracking-hero` -0.03em
  - `--text-2xl` 36: 700 + `--tracking-2xl` -0.02em
  - `--text-xl` 24: 700 + `--tracking-xl` -0.01em
  - `--text-lg` 18: 700
  - `--text-md` 15: 600
  - `--text-base` 14: 400–600
  - `--text-sm` 13: 400
  - `--text-xs` 12: 600
- 굵기: `--weight-regular` 400, `--weight-medium` 500, `--weight-semibold` 600, `--weight-bold` 700
- 행간: `--leading-tight` 1.1 (hero·2xl 숫자), `--leading-snug` 1.3 (제목), `--leading-normal` 1.5 (본문)
- body 의 font-size·line-height 는 일부러 바꾸지 않았습니다(UA 기본 16px / normal). 화면 쪽에서 `font-size: var(--text-base)` 를 직접 지정하세요.

## 모서리·간격 (§3.3)
- 모서리: `--radius-sm` 8, `--radius-md` 12, `--radius-lg` 16, `--radius-pill` 999px. 기존 md 14 → 12, lg 22 → 16 으로 값이 바뀌었습니다.
- 간격: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 20, `--space-6` 24, `--space-7` 32. 카드 안쪽은 --space-6, 카드 사이는 --space-5 입니다.

## Tailwind
- colors 추가: paper, surface, sunken, ink-2, ink-3, on-ink, highlight, on-highlight, income, alert. 기존 키는 유지했습니다.
- fontSize 추가: hero, 2xl, xl, lg, md, base, sm, xs (토큰 var + 행간·자간·굵기).
- borderRadius 추가: sm, md, lg, pill. fontFamily 에 code 추가.
- `font-mono` 는 기존대로 JetBrains Mono 입니다.
- 간격은 Tailwind 기본값이 토큰과 같습니다: 1–6 = 4–24, 8 = 32.

## 바뀐 글로벌 클래스 동작 (이름은 유지)
- `.card`: 그림자 없음, --radius-lg. `.card-pad` 는 24, `.grid` 간격은 20.
- `.timer-btn`: 보조 버튼 모양. 36px, --line-strong 테두리, color --ink 명시.
- `.timer-btn.primary`: 바탕 --ink, 글자 --on-ink. 예전의 노란 글자가 아닙니다.
- `.icon-btn`: 36px 정사각.
- `.field` 입력: 44px, --surface 바탕, --line-strong 테두리.
- `.seg`: --sunken 트랙 위에 선택 칸만 --surface + --shadow-sm.
- `.cat-chip`: 36px 알약. 선택(`.on`)은 --highlight 바탕, --on-highlight 글자, --ink 테두리.
- `.modal`: --radius-lg, --shadow-lift. 머리 구분선은 실선, 바닥 영역은 --surface.
- `.tag`: 12/600, --sunken 바탕, --radius-sm. 대문자 변환 없음.
- `.section-h h2` 앞의 막대 장식을 없앴습니다.
- 다크에서는 `color-scheme: dark` 입니다. 그래서 글자색을 지정하지 않은 button·input 은 글자가 밝아집니다. 밝은 바탕(스티커·형광) 위 컨트롤은 color 를 꼭 명시하세요.

## var(--code) 로 바꿔야 할 곳 (담당 밖이라 고치지 않음)
- 반드시 바꿀 곳
  - src/screens/memo/MemoPage.module.css:637 `.memoBody :global(code)`
  - src/screens/memo/MemoPage.module.css:644 `.memoBody :global(pre)`
  - src/components/Modal.css:97 `.quick-tip code`
- kbd(Shell.module.css:324, SearchOverlay.module.css:51·185, MemoPage.module.css:794)는 시안이 `font: inherit` 라서 sans 그대로 둬도 됩니다.
- 영수증 흉내 영역(ReceiptUploadModal.module.css:518 `.rcptOcrCard`, mobile.module.css:1426 `.dfmReceipt`)은 고정폭 느낌을 원할 때만 --code 를 쓰세요.
- 나머지 --mono 용처(금액·숫자 약 140곳)는 그대로 두면 됩니다.

### 8.2 공용 컴포넌트 (`src/components/ui`)

Import everything from one path: `import { Button, IconButton, Segmented, Chip, Card, PageHeader, Amount, formatAmount, MINUS_SIGN, Badge, Field, EmptyState } from "@/components/ui";`. Each Props type is exported too, e.g. `import type { ButtonProps } from "@/components/ui"`. Every component merges a `className` prop and passes the remaining native props to its root element. Button, IconButton, Chip and Segmented also pass `ref` through.

1) Button — <button type="button"> by default, or next/link <a> when href is given
  variant?: "primary" | "secondary" | "ghost" | "danger"   (default "secondary")
  size?: "lg" | "md" | "sm"   (52 / 44 / 36px, default "md")
  block?: boolean   (full width)
  children?: ReactNode; className?: string
  + button props (onClick, disabled, type="submit", aria-*, ref ...), or href: string + anchor props (target, rel ...; no disabled)
  Looks: primary = --ink fill with --on-ink text. secondary = --surface with 1px --line-strong border and --ink text. ghost = no border, --ink-2 text, --sunken on hover. danger = secondary look with --alert text. md is --radius-md; sm is --radius-sm. Icon-plus-text works directly (gap 8px).

2) IconButton — square
  "aria-label": string   (required, enforced by the type)
  children: ReactNode   (the icon, e.g. <Icon name="search" />)
  size?: "md" | "sm"   (44 / 36px, default "md")
  variant?: "secondary" | "ghost"   (with border / without, default "secondary")
  className?: string; + button props, or href: string + anchor props
  aria-pressed={true} gives the pressed look (--sunken background).

3) Segmented — "use client", generic T extends string | number
  options: ReadonlyArray<{ value: T; label: ReactNode; disabled?: boolean }>
  value: T; onChange: (value: T) => void   (not called when the selected item is clicked again)
  "aria-label": string  or  "aria-labelledby": string   (one is required)
  size?: "lg" | "md" | "sm"   (item 44 / 38 / 30px, track = item + 6px, default "md")
  block?: boolean   (full width, items share it equally); disabled?: boolean; className?: string; + div props
  Example: <Segmented aria-label="유형" value={type} onChange={setType} options={[{value:"all",label:"전체"},{value:"out",label:"지출"},{value:"in",label:"수입"}]} />

4) Chip — pill <button type="button">
  selected?: boolean   (true/false sets aria-pressed; leaving it out makes a plain button)
  size?: "md" | "sm"   (44 / 36px, default "md")
  children?: ReactNode; className?: string; + button props
  Selected = --highlight background, --ink border, --on-highlight text, weight 600.

5) Card — --surface, 1px --line, --radius-lg, no shadow
  as?: "div" | "section" | "article" | "aside" | "li"   (default "div")
  padding?: "none" | "sm" | "md" | "lg"   (0 / 16 / 24 / 32px, default "md" = 24)
  heading?: ReactNode   (card title, 15/600)
  headingLevel?: 2 | 3   (default 2)
  actions?: ReactNode   (right side of the header row, e.g. a "전체 거래" link)
  children?: ReactNode; className?: string; + HTML props
  The prop is called heading, not title, because title would clash with the native tooltip attribute.

6) PageHeader — <header>
  title: ReactNode   (renders as h1, --text-xl/700)
  sub?: ReactNode   (small line ABOVE the title, 13px --ink-3, e.g. "12월 14일 월요일")
  actions?: ReactNode   (right-side button group, wraps on narrow screens)
  children?: ReactNode   (same row, right after the h1, e.g. the ‹ 2026년 12월 › month switcher)
  className?: string; + HTML props
  There is no handwritten subtitle slot.

7) Amount — <span>
  value: number   (stored sign is ignored when type is given)
  type?: "in" | "out"
  signed?: boolean   (default: true when type is given, false otherwise)
  size?: "xs" | "sm" | "base" | "md" | "lg" | "xl" | "2xl" | "hero"   (matches the §3.2 token names; leave it out to inherit the parent's font size)
  className?: string; + span props (no children)
  Output: out → "−₩4,900" (U+2212); in → "+₩120,000" in --income colour. With no type, a negative value always gets "−" and a positive value gets "+" only when signed. Zero is always "₩0" with no sign.
  Weight is 600; lg and larger are 700. xl, 2xl and hero apply the matching tracking/leading tokens. Spending and neutral amounts inherit the parent's text colour.
  For strings: formatAmount(value: number, opts?: { type?: "in" | "out"; signed?: boolean }): string follows the same rules (use it for aria-label, title and similar). MINUS_SIGN = "−".

8) Badge — <span>, 12/600, --radius-sm
  tone?: "neutral" | "highlight" | "income" | "alert"   (default "neutral")
  neutral = --sunken background, --ink text ("결제"). highlight = --highlight with --on-highlight ("D-11"). income = --income with --on-ink ("입금"). alert = --alert with --on-ink.
  children?: ReactNode; className?: string; + span props

9) Field — label + 44px input box + hint/error text
  label: ReactNode   (required)
  hideLabel?: boolean   (visually hidden, still read by screen readers; for search boxes)
  hint?: ReactNode; error?: ReactNode   (when error is set: --alert border, aria-invalid, and the error replaces the hint)
  leading?: ReactNode; trailing?: ReactNode   (inside the box, left/right: icon, "원" unit, ⌘K hint, etc.)
  children: ReactElement   (exactly one input / select / textarea; more than one is a type error)
  className?: string   (outer wrapper); + div props
  Field fills in id (keeps the child's id if it has one), aria-describedby (merged with any existing value) and aria-invalid on the child. Do not style the child's border or background yourself: the box draws the border, background and focus ring. A textarea gets a minimum height of 88px.
  Example: <Field label="금액" error={err}><input inputMode="numeric" value={v} onChange={e => setV(e.target.value)} /></Field>

10) EmptyState — centred
  title: ReactNode   (rendered as <p>, 15/600; does not affect the heading outline)
  description?: ReactNode   (13px --ink-2)
  action?: ReactNode   (e.g. a Button)
  compact?: boolean   (smaller padding for small cards)
  className?: string; + div props (no children)

### 8.3 공용 chrome (pages.css · Modal · DemoBanner · SearchOverlay)

Global class behaviour that screen owners will see (names unchanged):
- Page head:
  - .page-head: flex-wrap, centred vertically, gap 16, margin-bottom 20.
  - .crumb: 13px, --ink-3, normal case.
  - .page-title: --text-xl/700.
  - .page-title .hand-sub: plain sans 14px --ink-3. Delete it from markup.
  - .page-sub: 13px --ink-3.
- .filter-tabs / .filter-tab(.on): look like the shared Segmented sm (--sunken track, selected cell --surface + --shadow-sm).
- Money colours:
  - .txn-amount.in and .bar.in use --income.
  - .txn-amount.out and .bar.out use --ink, no longer red. Markup must add the − sign itself.
  - .stat-card .delta.up is --income, .down is --ink-2.
- Calendar:
  - .big-event: the inline background shows only as a 3px left stripe. The rest gets a --surface overlay and --ink text, so do not set color:white.
  - .today-pill: looks like Badge highlight.
  - .cal-nav: 36px tall.
- Hover edit buttons (.txn-edit-btn, .upc-edit-btn, .cal-event-edit-btn) and .upc rows are defined only in pages.css. The buttons are at least 36px, absolutely positioned, and appear on row hover or :focus-visible.
- Modal close button: `.modal-head > .icon-btn` and `.modal-head > .modal-close` become a 44px borderless close button. min-width/min-height override the inline width/height 32 in the markup.
- Danger buttons:
  - .timer-btn.danger-btn and .timer-btn.ghost-danger look like Button danger.
  - .timer-btn.danger is filled --alert with --on-ink text.
- Selected chips: .cat-tile.on, .time-chip.on and .duration-row button.on use --highlight + --on-highlight with an --ink border (no more ink background with yellow text).
- .seg.big no longer fixes the track height. Its buttons are 38px, so the track is 44px.
- Search: SearchEntry ids are now home/txns/subs/calendar/memo/salary/loan/crop/pdf/settings. Transaction results use id "txns" (was "ledger"); the SearchEntry type itself is unchanged.
- DemoBanner: uses `<Button variant="primary" size="sm">`. The `.banner .cta` rule in DemoBanner.module.css keeps it dark (--on-highlight background, --highlight text) in both light and dark mode, and 44px on touch screens.
- The modal and the search overlay use --shadow-lift, following styles.css and the token stage.

### 8.4 PC 셸 (Shell · Icon · nav)

[Topbar] import { Topbar, type TopbarProps } from "@/components/Shell";
props: { headline?: string; onQuickEntry?: (text: string) => void; onSearch?: () => void; dark?: boolean; onToggleDark?: () => void; timerSlot?: React.ReactNode }
- headline 이 없거나 "" 이면 "오늘도 차근차근 적어봐요" 를 씁니다. 날짜("12월 14일 월요일")는 Topbar 가 직접 그립니다(<time>, h1 위).
- 빠른 기록 입력칸은 onQuickEntry 를 줄 때만 보입니다(숨은 라벨 "빠른 기록", 폭 320px, Field 사용). Enter 를 누르면 trim 한 내용으로 onQuickEntry(text) 를 호출하고 칸을 비웁니다. 빈 문자열과 한글 조합 중의 Enter 는 무시합니다.
- 검색 버튼("검색 ⌘K", aria-keyshortcuts 지정)은 onSearch 를 줄 때만 보입니다. 테마 버튼(aria-label "다크 모드로 바꾸기"/"라이트 모드로 바꾸기")은 onToggleDark 를 줄 때만 보입니다. timerSlot 은 오른쪽 끝에 그대로 놓입니다.
- 루트는 <header>, 제목은 h1(--text-xl/700) 입니다. 아래 여백은 --space-5 입니다.

[Icon] import { Icon } from "@/components/Icon"; props { name: string; size?: number (기본 18); className?: string }. 24 격자, 선 굵기 1.6, currentColor, 항상 aria-hidden.
전체 이름: home, wallet, repeat, crop, pdf, coin, cash, note, settings, bell, moon, sun, plus, check, x, play, pause, reset, arrow, arrowUp, arrowDown, search, trash, cal, sparkle, zap, coffee, target, flame, copy, folder, star, starFilled, pin, pinFilled, tag, bold, italic, list, image, link, more, history, quote, h1, logout, close, arrowRight, chevronLeft, chevronRight, chevronDown, chevronUp, filter, download, upload, receipt, board, timer, user, edit, calculator, alert
(close 는 x 와 모양이 같습니다. more 는 가로 점 3개입니다.)

[Sidebar] <Sidebar active={NavKey | null} />. 예전 onSelect prop 은 없앴고, 항목이 next/link 로 직접 이동합니다.
active 키(NavKey, src/lib/nav.ts 의 NAV_KEYS): "home" | "txns" | "subs" | "calendar" | "memo" | "salary" | "loan" | "crop" | "pdf" | "settings". "settings" 이면 하단 환경설정 버튼이 눌린 모양이 됩니다.
pathToNavKey(pathname) 대응: /dashboard → home, /dashboard/ledger → txns, /dashboard/cash → loan, /tools/crop·/tools/pdf → crop·pdf, 그 밖의 경로는 null.

[기타 export] Shell.tsx 의 AppFrame({ sidebar, top?, children }) 는 .app 2단 틀이고 top 은 본문 칸 맨 위 띠(데모 배너) 자리입니다. LoadingScreen 은 전체 화면 로고 + 뼈대, PageSkeleton 은 본문 자리 뼈대입니다. 두 화면 모두 role=status, 0.15초 늦게 나타나며 prefers-reduced-motion 을 따릅니다. 타입 AppFrameProps, SidebarProps, TopbarProps.
nav.ts 의 export 는 NAV_KEYS, type NavKey, navKeyToHref(key)(기존과 동일), pathToNavKey(pathname) 입니다.

### 8.5 공용 연결부 (이미 구현됨 — 그대로 쓴다)

- **빠른 기록 전달**: `useModalStore().openTxn(undefined, text)` 를 부르면 거래 모달이 빠른 기록 모드로 열리고 입력칸에 `text` 가 들어간 채 시작한다. (`src/store/modal.ts`, `ModalState.quickText`, `TxnModal` 의 `initialQuickText` → `TxnQuick` 의 `initialText`)
- **검색 열기**: `useSearchStore((s) => s.setOpen)(true)` (`src/store/search.ts`). dashboard layout 과 `HomeClient` 는 이미 이 store 를 쓴다.
- **금액 포맷**: `formatWon` / `formatSignedWon` 은 `ko-KR` 로 고정됐다. 금액 표시는 공용 `Amount` 를 우선 쓴다.

### 8.6 문서 대조에서 확인된 기능 결함 — 해당 화면 작업자가 함께 고친다

- **정기구독 수정·삭제·상태 변경이 저장되지 않는다.** `SubsPage.tsx` 의 `SubEditModal` 저장·삭제 버튼이 `onClose` 만 부른다. `useSubscriptions()` 의 `upsert` / `remove` 로 실제 저장되게 한다(추가는 `AddSubSheet` 가 하는 방식 참고).
- **모바일 스티커 메모는 조회만 된다.** 추가·수정·삭제 경로가 없고 "전체 →" 가 동작하지 않는다.
- **모바일 메뉴의 이미지 도구 항목은 route 가 null** 이라 눌러도 이동하지 않는다.
- 정의되지 않은 CSS 변수 사용: `--shadow-lg`(MemoPage.module.css), `--mint`(mobile/screens/Notifications.tsx), `--serif`(mobile/screens/Theme.tsx) → §3 토큰으로 바꾼다.

### 8.7 검증 명령

`package.json` 의 `verify` 는 안에서 `pnpm` 을 다시 부르는데 이 환경의 PATH 에는 pnpm 이 없다. 아래처럼 PATH 를 잡고 쓴다.

```bash
export PATH="/tmp/claude-1000/s/001589154349/scratchpad/bin:$PATH"   # corepack pnpm 실행 파일
pnpm exec tsc --noEmit
pnpm exec eslint <내 파일들> --ext .ts,.tsx --max-warnings 0
```

## 8.9 입력 모달 (일정 · 거래)

- 모드는 둘뿐이다: **한 줄 입력**(자연어 해석) 과 **폼 하나**(추가·수정 공용). 단계별 마법사는 두지 않는다.
- 한 줄 입력의 "자세히 입력"은 해석한 내용을 폼에 채워서 넘긴다. 폼의 "한 줄로 적기"로 되돌아가면 적던 문장이 남아 있다.
- 폼에는 네이티브 `<select>` 대신 `Segmented` · `Chip` 을 쓴다. 선택 항목(장소·메모)은 "＋ … 적기"로 접어 둔다.
- 일정 색은 분류를 따라간다(범례와 같게). 거래의 결제 수단, 일정 알림처럼 저장·동작하지 않는 입력은 두지 않는다.
- 폼 뼈대 스타일은 `src/components/ModalForm.module.css` 를 같이 쓴다.

## 9. 진행 상황 (2026-12-15 기준)

1차분(홈·거래·메모 목록·모바일 탭, 토큰·공용 컴포넌트)은 `main` 에 올라가 운영 배포됐다(`de5e76e`). 그 뒤 "실제 사용자가 막히지 않게" 정리한 2차분은 아래와 같다. typecheck · lint · build 통과, 데모 데이터로 PC 6개 화면과 모바일 3개 화면을 눈으로 확인했다. 실제 Supabase 로그인 상태에서의 확인은 하지 않았다.

### 끝난 것

| 영역 | 내용 |
|---|---|
| 기반 | 토큰·다크 토큰, Pretendard, 공용 컴포넌트 10종(`src/components/ui`), PC 셸, `Modal` 에 role="dialog" |
| 홈 | 남은 예산 · 다가오는 일 · 최근 거래 · 오늘 할 일 · 스티커 · 집중 타이머. 환경설정의 월급일 반영, 반복 일정 표시, 할 일 개수 제한 제거 |
| 거래 | 가계부+거래내역 통합(`/dashboard/ledger` 리다이렉트), 합계 띠, 필터, 페이징, `내역 \| 분석` 탭. 동작하지 않던 영수증 첨부 제거 |
| 메모 | `MemoEditor` 분리, 목록 보기. 새 메모가 바로 열림, 메모 링크(`?id=`)로 열기, 비어 있던 휴지통 폴더 숨김 |
| 정기구독 | `SubsPage` + `SubFormModal` 로 다시 작성. 추가·수정·삭제·일시정지가 저장됨. 결제일이 없는 달 처리, 연 결제 월·일. 가짜 사용량 기반 "절약 분석" 제거 |
| 캘린더 | `PageHeader`, 달 이동, "오늘", 날짜 칸 버튼, 반복 일정 펼쳐 그리기. `EventModal` 의 배지·동작 안 하던 알림 선택 제거 |
| 설정 | 아바타 정렬, 실제 플랜 표시, 저장 안 되는 항목은 "준비중" 비활성, 비밀번호·계정 삭제 폼 정돈 |
| 계산기·도구 | 연봉(연봉↔월급 전환 시 금액 환산, 2025년 요율 표기), 대출(거치기간 상한, 마지막 회차 잔액 정리), 이미지 자르기(프리셋 크기대로 내보내기), PDF(추가 시 순서 유지) |
| 인증 | 비밀번호 재설정 끝까지 동작(`/reset-password`), 가입 확인 메일 화면, 오류 문구 한국어, `next` 내부 경로만 허용, 온보딩 화면 제거 |
| 랜딩 | 가짜 사용자 수·통계·후기, 없는 기능 문구, 죽은 링크 제거. CTA 는 `/signup`·`/login` 링크 |
| 모바일 | 탭 `홈/거래/＋/캘린더/메모`. 모든 시트가 `Sheet`·`useSheetAction` 공용 틀로 저장·삭제. 빠른 기록(한 줄 입력 → 해석 결과 → 저장), 거래 수정·삭제, 일정·구독·스티커·프로필 저장. 가짜 검색 결과·가짜 수입 제거 |
| 데이터 | 새 항목은 id 없이 저장, 급여 추정에 "월급" 분류 포함, `profiles.plan` 보호 마이그레이션(0013) |

### 남은 것

- 메모 **보드 보기**(§5.4) — 미구현. 목록 보기만 있다.
- **알림** — 푸시·이메일·일정 알림 모두 없다. 설정에는 "준비중" 으로만 보인다.
- **이용약관·개인정보처리방침 페이지가 없다.** 가입 화면이 동의를 받고 있으므로 사용자 초대 전에 만들어 연결해야 한다. 문의 메일 주소(`help@dayflow.app`)도 실제 수신함인지 확인 필요.
- Supabase 대시보드 설정(Site URL · Redirect URLs · SMTP · 메일 템플릿)과 마이그레이션 0013 적용 — README "운영 전 Supabase 설정".
- Pro 로 잠긴 기능이 아직 없다. 결제를 열기 전에 무엇을 Pro 로 둘지 정해야 한다(`docs/monetization-plan.md`).
- 연봉 계산기 요율은 2025년 기준이다. 2026년 공식 요율로 갱신 필요.
- 인증 화면에 이모지 아이콘이 남아 있다. `landing.css` 의 일부 클래스(`.section`, `.footer`, `.hero` …)가 아직 전역이다.
- `db.types.ts` 재생성(0009·0011·0012 반영).
- 실제 로그인 상태 점검: `docs/supabase-e2e-checklist.md`.

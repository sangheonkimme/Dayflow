import type { Config } from "tailwindcss";

// 토큰은 :root CSS 변수와 1:1 매핑. styles.css 의 --bg 등을 단일 진실 원천으로
// 두고 Tailwind 가 var() 로 참조하면 다크모드/액센트 토글이 그대로 동작.
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
    "!./src/screens/mobile/community/**", // 시안 잔재 — 점진 정리
  ],
  darkMode: "class", // body.dark 토글과 호환
  theme: {
    extend: {
      colors: {
        // 정식 토큰 (docs/redesign-2026-12.md §3.1) — 신규 코드는 이쪽.
        paper: "var(--paper)",
        surface: "var(--surface)",
        sunken: "var(--sunken)",
        "ink-2": "var(--ink-2)",
        "ink-3": "var(--ink-3)",
        "on-ink": "var(--on-ink)",
        highlight: "var(--highlight)",
        "on-highlight": "var(--on-highlight)",
        income: "var(--income)",
        alert: "var(--alert)",
        // 기존 키 (styles.css 에서 정식 토큰의 별칭).
        bg: "var(--bg)",
        "bg-paper": "var(--bg-paper)",
        ink: "var(--ink)",
        "ink-soft": "var(--ink-soft)",
        "ink-mute": "var(--ink-mute)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        card: "var(--card)",
        "card-elev": "var(--card-elev)",
        accent: "var(--accent)",
        yellow: "var(--yellow)",
        "yellow-edge": "var(--yellow-edge)",
        pink: "var(--pink)",
        "pink-edge": "var(--pink-edge)",
        blue: "var(--blue)",
        "blue-edge": "var(--blue-edge)",
        green: "var(--green)",
        red: "var(--red)",
      },
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "Apple SD Gothic Neo",
          "Noto Sans KR",
          "system-ui",
          "sans-serif",
        ],
        hand: ["var(--font-hand)", "cursive"],
        mono: ["var(--font-mono)", "monospace"],
        code: ["var(--font-mono)", "monospace"],
      },
      // §3.2 글자 토큰. [크기, { 행간, 자간, 굵기 }]
      fontSize: {
        hero: [
          "var(--text-hero)",
          { lineHeight: "1.1", letterSpacing: "-0.03em", fontWeight: "700" },
        ],
        "2xl": [
          "var(--text-2xl)",
          { lineHeight: "1.1", letterSpacing: "-0.02em", fontWeight: "700" },
        ],
        xl: [
          "var(--text-xl)",
          { lineHeight: "1.3", letterSpacing: "-0.01em", fontWeight: "700" },
        ],
        lg: ["var(--text-lg)", { lineHeight: "1.3", fontWeight: "700" }],
        md: ["var(--text-md)", { lineHeight: "1.3", fontWeight: "600" }],
        base: ["var(--text-base)", { lineHeight: "1.5" }],
        sm: ["var(--text-sm)", { lineHeight: "1.5" }],
        xs: ["var(--text-xs)", { lineHeight: "1.5", fontWeight: "600" }],
      },
      // §3.3 모서리. 간격은 Tailwind 기본 스케일 1–6·8 이 --space-1…--space-7 과 같은 값.
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        pill: "var(--radius-pill)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        paper: "var(--shadow-paper)",
        lift: "var(--shadow-lift)",
      },
    },
  },
  // Phase 4b 마무리 후 활성화 (2026-05-09).
  // Tailwind reset(margin/padding/heading 0, border-box, button default 등) 적용.
  // 기존 styles.css 의 reset 과 일부 중복되지만 cascade 는 Tailwind 가 우선.
  // 시각 회귀 가능성 — h1~h6/p/button/ul 의 unstyled 사용처는 별도 클래스로 명시 필요.
};

export default config;

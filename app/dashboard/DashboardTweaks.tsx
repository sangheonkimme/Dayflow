"use client";

import {
  TweaksPanel,
  TweakSection,
  TweakToggle,
  TweakRadio,
} from "@/components/TweaksPanel";
import { useAuth } from "@/data/auth";
import type { SetPreference } from "@/data/preferences";
import { useDataModeStore } from "@/store/dataMode";
import type { AccentColor, Tweaks } from "@/types";

export default function DashboardTweaks({
  tweaks,
  setTweak,
}: {
  tweaks: Tweaks;
  setTweak: SetPreference;
}) {
  const auth = useAuth();
  const mode = useDataModeStore((s) => s.mode);
  const setDataMode = useDataModeStore((s) => s.setMode);
  return (
    <TweaksPanel title="Tweaks">
      <TweakSection title="모양">
        <TweakToggle
          label="다크 모드"
          value={tweaks.dark}
          onChange={(v: boolean) => setTweak("dark", v)}
        />
        <TweakRadio
          label="포인트 컬러"
          value={tweaks.accent}
          options={[
            { value: "yellow", label: "노랑" },
            { value: "coral", label: "코랄" },
            { value: "mint", label: "민트" },
            { value: "lilac", label: "라일락" },
          ]}
          onChange={(v: string) => setTweak("accent", v as AccentColor)}
        />
      </TweakSection>
      <TweakSection title="레이아웃">
        <TweakToggle
          label="달력 표시"
          value={tweaks.showCalendar}
          onChange={(v: boolean) => setTweak("showCalendar", v)}
        />
        <TweakToggle
          label="모바일 강제 (프리뷰)"
          value={tweaks.forceMobile}
          onChange={(v: boolean) => setTweak("forceMobile", v)}
        />
      </TweakSection>
      <TweakSection title="데이터 모드">
        <TweakRadio
          label="소스"
          value={mode}
          options={[
            { value: "mock", label: "데모(시드)" },
            { value: "live", label: "실데이터" },
          ]}
          onChange={(v: string) => setDataMode(v as "live" | "mock")}
        />
        <div
          style={{ fontSize: 11, color: "var(--ink-mute)", padding: "4px 0" }}
        >
          {mode === "mock"
            ? "in-memory 시드 — 새로고침 시 리셋"
            : "Supabase 연결 — 로그인 필요"}
        </div>
      </TweakSection>
      <TweakSection title="인증">
        <div
          style={{ fontSize: 12, color: "var(--ink-mute)", padding: "4px 0" }}
        >
          {auth.user ? auth.user.email : "비로그인"}
        </div>
        {auth.user && (
          <button
            type="button"
            className="tweak-btn"
            onClick={() => auth.signOut()}
            style={{
              background: "transparent",
              border: "1px solid var(--line)",
              borderRadius: 8,
              padding: "6px 10px",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            로그아웃
          </button>
        )}
      </TweakSection>
    </TweaksPanel>
  );
}

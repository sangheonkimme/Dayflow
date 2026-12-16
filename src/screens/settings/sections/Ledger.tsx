import { useState } from "react";
import { Button, Field } from "@/components/ui";
import styles from "@/screens/settings/SettingsPage.module.css";
import { SettingRow } from "@/screens/settings/SettingRow";
import { ToggleSwitch } from "@/screens/settings/ToggleSwitch";
import type { SetPreference } from "@/data/preferences";
import { DEFAULT_PAYDAY } from "@/lib/payday";
import type { Tweaks } from "@/types";

type PaydayType = NonNullable<Tweaks["paydayType"]>;

export interface LedgerSettingsSectionProps {
  tweaks: Tweaks;
  setTweak: SetPreference;
}

// 월급일은 홈의 남은 예산 카드(D-day · 하루 사용 가능 금액 · 다가오는 일의 월급 행)가 쓴다
// (lib/payday · screens/home/BudgetHero). 나머지 항목은 아직 읽는 곳이 없어 "준비중" 으로 둔다.
export const LedgerSettingsSection = ({ tweaks, setTweak }: LedgerSettingsSectionProps) => {
  const paydayType = tweaks.paydayType ?? "";
  const payday = tweaks.payday ?? DEFAULT_PAYDAY;
  const [draft, setDraft] = useState<string | null>(null);
  const [paydayError, setPaydayError] = useState("");

  const commitPayday = () => {
    if (draft === null) return;
    const value = draft.trim();
    const day = Number(value);
    if (!/^\d{1,2}$/.test(value) || day < 1 || day > 31) {
      setPaydayError("1일부터 31일 사이의 날짜를 입력해 주세요.");
      return;
    }
    if (day !== payday) setTweak("payday", day);
    setDraft(null);
    setPaydayError("");
  };

  return (
    <>
      <div className={styles.group}>
        <h3>월급일 · 가계부 주기</h3>
        <SettingRow
          label="월급일"
          sub="홈의 월급일 D-day 와 하루에 쓸 수 있는 금액을 이 날짜로 계산해요"
        >
          <select
            className={styles.setInput}
            aria-label="월급일"
            value={paydayType}
            onChange={(e) => {
              setDraft(null);
              setPaydayError("");
              setTweak(
                "paydayType",
                e.target.value === "" ? undefined : (e.target.value as PaydayType),
              );
            }}
          >
            <option value="">급여 입금 기록으로 추정</option>
            <option value="fixed">매월 고정일</option>
            <option value="lastDay">매월 말일</option>
            <option value="firstDay">매월 1일</option>
          </select>
        </SettingRow>
        {paydayType === "fixed" && (
          <SettingRow label="고정 월급일" sub="그 달에 없는 날이면 말일로 계산해요">
            <Field
              label="고정 월급일 (일)"
              hideLabel
              className={styles.paydayField}
              trailing="일"
              error={paydayError ? <span role="alert">{paydayError}</span> : undefined}
            >
              <input
                type="text"
                inputMode="numeric"
                value={draft ?? String(payday)}
                onBlur={commitPayday}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setPaydayError("");
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitPayday();
                  } else if (event.key === "Escape") {
                    setDraft(null);
                    setPaydayError("");
                  }
                }}
              />
            </Field>
          </SettingRow>
        )}
        <SettingRow label="가계부 주기 시작일" sub="한 달 통계의 시작점" comingSoon>
          <select className={styles.setInput} defaultValue="1st" aria-label="가계부 주기 시작일">
            <option value="1st">매월 1일</option>
            <option value="payday">월급일 기준</option>
          </select>
        </SettingRow>
        <SettingRow label="주말일 때 처리" sub="월급일이 주말/공휴일이면" comingSoon>
          <select className={styles.setInput} defaultValue="prev" aria-label="주말일 때 처리">
            <option value="prev">앞당겨서 입금</option>
            <option value="next">뒤로 미뤄서 입금</option>
            <option value="exact">그대로 표시</option>
          </select>
        </SettingRow>
      </div>

      <div className={styles.group}>
        <h3>예산 · 표기</h3>
        <SettingRow label="월 예산 알림" sub="예산의 80% 도달 시 알림" comingSoon>
          <ToggleSwitch label="월 예산 알림" on={false} />
        </SettingRow>
        <SettingRow label="기본 통화" sub="지금은 원(₩)만 지원해요" comingSoon>
          <select className={styles.setInput} defaultValue="KRW" aria-label="기본 통화">
            <option value="KRW">원 (₩)</option>
            <option value="USD">달러 ($)</option>
            <option value="JPY">엔 (¥)</option>
            <option value="EUR">유로 (€)</option>
          </select>
        </SettingRow>
        <SettingRow label="천 단위 표기" sub="₩1,000,000 vs 1백만" comingSoon>
          <select className={styles.setInput} defaultValue="comma" aria-label="천 단위 표기">
            <option value="comma">콤마 (1,000,000)</option>
            <option value="korean">한글 (1백만)</option>
            <option value="short">단축 (1M)</option>
          </select>
        </SettingRow>
      </div>

      <div className={styles.group}>
        <h3>카테고리 · 자동 분류</h3>
        <SettingRow
          label="자동 카테고리 인식"
          sub="가맹점명으로 카테고리 자동 분류"
          comingSoon
        >
          <ToggleSwitch label="자동 카테고리 인식" on={false} />
        </SettingRow>
        <SettingRow
          label="정기 결제 자동 등록"
          sub="동일 금액 반복 시 구독으로 추정"
          comingSoon
        >
          <ToggleSwitch label="정기 결제 자동 등록" on={false} />
        </SettingRow>
        <SettingRow label="카테고리 관리" comingSoon>
          <Button size="sm">편집</Button>
        </SettingRow>
      </div>
    </>
  );
};

import { Fragment, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { usePreferences } from "@/data/preferences";
import { useLedgerRules } from "@/data/LedgerProvider";
import { homeLayout, moveWidget, widgetNames, type HomeLayout, type Widget } from "@/lib/home-widgets";
import styles from "./HomePage.module.css";

export function HomeWidgets({ mobile = false, cards }: { mobile?: boolean; cards: Partial<Record<Widget, ReactNode>> }) {
  const { pro } = useLedgerRules();
  const [prefs, setPref] = usePreferences();
  const key = mobile ? "mobileWidgets" : "desktopWidgets";
  const layout = homeLayout(mobile, pro ? prefs[key] : undefined);
  const [draft, setDraft] = useState<HomeLayout>();
  const visible = layout.order.filter((id) => !layout.hidden.includes(id) && cards[id]);
  const render = (ids: Widget[]) => ids.map((id) => <Fragment key={id}>{cards[id]}</Fragment>);
  const standard = !mobile && !layout.hidden.length && layout.order.join() === homeLayout(false).order.join();
  return <>
    <div className={styles.controls}>
      <Button size="sm" variant="ghost" aria-expanded={!!draft} onClick={() => setDraft(draft ? undefined : layout)}>
        홈 위젯 편집{!pro && " · Pro"}
      </Button>
      {draft && <section aria-label="홈 위젯 설정" className={styles.editor}>
        {!pro ? <p>Pro에서는 홈 위젯의 순서를 바꾸거나 숨길 수 있어요. PC와 모바일 배치는 따로 저장돼요.</p> : <>
          <p>{mobile ? "모바일" : "PC"} 홈에 표시할 위젯과 순서를 선택하세요. 내용이 없는 위젯은 표시되지 않을 수 있어요.</p>
          {draft.order.map((id, i) => (
            <div key={id} className={styles.widget}>
              <label><input type="checkbox" checked={!draft.hidden.includes(id)}
                onChange={(e) => setDraft({ ...draft, hidden: e.target.checked ?
                  draft.hidden.filter((item) => item !== id) : [...draft.hidden, id] })} /> {widgetNames[id]}</label>
              <Button size="sm" aria-label={widgetNames[id] + " 위로"} disabled={!i}
                onClick={() => setDraft(moveWidget(draft, id, -1))}>↑</Button>
              <Button size="sm" aria-label={widgetNames[id] + " 아래로"} disabled={i === draft.order.length - 1}
                onClick={() => setDraft(moveWidget(draft, id, 1))}>↓</Button>
            </div>
          ))}
          {!draft.order.some((id) => !draft.hidden.includes(id) && cards[id]) &&
            <p role="alert">표시할 수 있는 위젯을 하나 이상 선택해 주세요.</p>}
          {!mobile && !prefs.showCalendar && <p>미니 캘린더는 화면 설정에서 켜야 표시됩니다.</p>}
          <div className={styles.widget}>
            <Button size="sm" onClick={() => setDraft(homeLayout(mobile))}>기본 배치</Button>
            <Button size="sm" onClick={() => setDraft(undefined)}>취소</Button>
            <Button size="sm" variant="primary" disabled={!draft.order.some((id) => !draft.hidden.includes(id) && cards[id])}
              onClick={() => { setPref(key, draft); setDraft(undefined); }}>배치 저장</Button>
          </div>
        </>}
      </section>}
    </div>
    {mobile ? render(visible) : standard ? <>
      <div className={styles.row + " " + styles.rowStretch}>{render(["budget", "upcoming"])}</div>
      <div className={styles.row}>
        <div className={styles.side}>{render(["board", "recent"])}</div>
        <div className={styles.side}>{render(["tasks", "calendar"])}</div>
      </div>
    </> : <div className={styles.custom}>
      {visible.map((id) => <div key={id} className={styles.slot}>{cards[id]}</div>)}
    </div>}
  </>;
}

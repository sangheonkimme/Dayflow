import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useFormAction } from "@/hooks/useFormAction";

// 브라우저 없이 첫 렌더의 핸들러를 연속 호출해 리렌더 전 중복 제출도 검사한다.
function initialAction(onClose: () => void) {
  let action!: ReturnType<typeof useFormAction>;
  function Probe() {
    action = useFormAction(onClose);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return action;
}

test("저장 중에는 다시 제출하거나 닫을 수 없고 성공 후 한 번만 닫는다", async () => {
  let calls = 0;
  let closes = 0;
  const action = initialAction(() => { closes++; });
  const save = async () => { calls++; };
  const first = action.run(save, "실패");
  action.close();
  const second = action.run(save, "실패");
  assert.equal(closes, 0);
  await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.equal(closes, 1);
});

test("실패하면 성공 알림과 닫기를 건너뛰고 다시 저장할 수 있다", async () => {
  const log: string[] = [];
  const action = initialAction(() => log.push("닫기"));
  const toast = () => log.push("성공");
  await action.run(async () => { throw new Error("offline"); }, "실패", toast);
  assert.deepEqual(log, []);
  await action.run(async () => undefined, "실패", toast);
  assert.deepEqual(log, ["성공", "닫기"]);
});

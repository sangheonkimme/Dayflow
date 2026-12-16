import assert from "node:assert/strict";
import test from "node:test";
import { getPlanAccess, requirePlanRow } from "@/data/plan/types";

const confirmedFree = {
  liveAccount: true,
  checkingAccount: false,
  tier: "free",
  fetching: false,
  error: false,
} as const;

test("실제 계정의 확인된 무료 플랜만 결제 진입을 허용한다", () => {
  assert.equal(getPlanAccess(confirmedFree), "free");
  assert.equal(getPlanAccess({ ...confirmedFree, liveAccount: false }), "unavailable");
  assert.equal(getPlanAccess({ ...confirmedFree, liveAccount: false, checkingAccount: true }), "checking");
  assert.equal(getPlanAccess({ ...confirmedFree, tier: undefined }), "checking");
});

test("무료 캐시를 재확인 중이거나 조회에 실패하면 결제 진입을 막는다", () => {
  assert.equal(getPlanAccess({ ...confirmedFree, fetching: true }), "checking");
  assert.equal(getPlanAccess({ ...confirmedFree, error: true }), "error");
  assert.equal(getPlanAccess({ ...confirmedFree, fetching: true, error: true }), "checking");
});

test("Pro 캐시가 있으면 새 조회가 실패해도 결제 진입을 막는다", () => {
  assert.equal(getPlanAccess({ ...confirmedFree, tier: "pro", error: true }), "pro");
  assert.equal(getPlanAccess({ ...confirmedFree, tier: "pro", fetching: true }), "pro");
});

test("프로필이나 플랜 값이 없으면 결제용 플랜 조회에 실패한다", () => {
  for (const row of [null, {}, { plan: null }, { plan: "unknown" }]) {
    assert.throws(() => requirePlanRow(row));
  }
  assert.equal(requirePlanRow({ plan: "free" }).tier, "free");
  assert.equal(requirePlanRow({ plan: "pro" }).tier, "pro");
});

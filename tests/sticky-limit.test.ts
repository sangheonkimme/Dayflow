import assert from "node:assert/strict";
import test from "node:test";
import { stickyQuota } from "@/data/plan/sticky-limit";

test("무료는 3장, Pro는 12장까지 추가하고 재가입하면 한도를 복구한다", () => {
  for (const [tier, limit] of [["free", 3], ["pro", 12]] as const) {
    assert.equal(stickyQuota(limit - 1, tier).canAdd, true);
    assert.equal(stickyQuota(limit, tier).canAdd, false);
    assert.equal(stickyQuota(limit, tier).limit, limit);
  }
  assert.match(stickyQuota(8, "free").message, /계속 수정/);
  assert.equal(stickyQuota(8, "free").canAdd, false);
  assert.equal(stickyQuota(8, "pro").canAdd, true);
});

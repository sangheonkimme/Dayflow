import assert from "node:assert/strict";
import test from "node:test";
import { createMockAuthSession, MOCK_AUTH_KEY } from "@/lib/auth/mock-session";

const account = { id: "mock-user", email: "demo@example.invalid" };

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

test("로그인 폼과 인증 경로가 같은 mock 로그인과 로그아웃 상태를 받는다", () => {
  const storage = memoryStorage();
  const auth = createMockAuthSession(() => storage);
  const route: unknown[] = [];
  const header: unknown[] = [];
  const unsubscribe = auth.subscribe(() => route.push(auth.getSnapshot()));
  auth.subscribe(() => header.push(auth.getSnapshot()));

  assert.equal(auth.getSnapshot(), null);
  auth.setUser(account);
  assert.deepEqual(createMockAuthSession(() => storage).getSnapshot(), account);
  auth.setUser(null);
  assert.deepEqual(route, [account, null]);
  assert.deepEqual(header, [account, null]);
  assert.equal(storage.getItem(MOCK_AUTH_KEY), null);
  unsubscribe();
  auth.setUser(account);
  assert.deepEqual(route, [account, null]);
});

test("mock 로그인은 저장소를 사용할 수 없어도 현재 탭에서 동작한다", () => {
  const auth = createMockAuthSession(() => { throw new Error("storage disabled"); });
  assert.equal(auth.getSnapshot(), null);
  auth.setUser(account);
  assert.deepEqual(auth.getSnapshot(), account);
  auth.setUser(null);
  assert.equal(auth.getSnapshot(), null);
});

test("다른 탭의 mock 로그아웃을 반영한다", () => {
  const storage = memoryStorage();
  const first = createMockAuthSession(() => storage);
  first.setUser(account);
  const second = createMockAuthSession(() => storage);
  assert.deepEqual(second.getSnapshot(), account);
  const states: unknown[] = [];
  second.subscribe(() => states.push(second.getSnapshot()));
  first.setUser(null);
  second.syncFromStorage();
  assert.deepEqual(states, [null]);
});

import type { AuthUser } from "@/data/auth";

export const MOCK_AUTH_KEY = "dayflow.auth.mock";
type MockStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function createMockAuthSession(storage: () => MockStorage) {
  let user: AuthUser | null = null;
  let loaded = false;
  const listeners = new Set<() => void>();

  const readUser = (): AuthUser | null => {
    try {
      const raw = storage().getItem(MOCK_AUTH_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw) as AuthUser | null;
      return typeof saved?.id === "string" && typeof saved.email === "string" ? saved : null;
    } catch {
      return null;
    }
  };

  return {
    getSnapshot() {
      if (!loaded) {
        user = readUser();
        loaded = true;
      }
      return user;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setUser(next: AuthUser | null) {
      loaded = true;
      user = next;
      try {
        if (user) storage().setItem(MOCK_AUTH_KEY, JSON.stringify(user));
        else storage().removeItem(MOCK_AUTH_KEY);
      } catch {
        // 브라우저 저장소에 쓸 수 없어도 현재 탭의 인증은 유지한다.
      }
      listeners.forEach((listener) => listener());
    },
    syncFromStorage() {
      user = readUser();
      loaded = true;
      listeners.forEach((listener) => listener());
    },
  };
}

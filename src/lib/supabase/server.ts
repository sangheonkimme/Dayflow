// Server-side Supabase — RSC, Route Handler, Server Action 에서 사용.
// 쿠키 기반 세션. middleware 가 토큰을 갱신해 두면 RSC 에서 그대로 읽힘.

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/data/source/db.types";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // RSC 에서 호출되면 쿠키 set 불가 — 미들웨어가 갱신을 보장하므로 무시.
          }
        },
      },
    },
  );
}

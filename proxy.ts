// 보호 라우트 Edge proxy. /dashboard/* 진입 전 세션 갱신 + 미인증 시 /login 리다이렉트.
// 랜딩(/)은 세션 쿠키가 있는 요청만 검사해, 로그인 사용자를 랜딩을 그리기 전에 /dashboard 로 보냄.
// Next 16: middleware 컨벤션이 proxy 로 리네임됨. 동작은 동일.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_CALLBACK_PATH, authLoginUrl, DEFAULT_AFTER_AUTH } from "@/lib/auth/flow";

const PROTECTED_PREFIX = "/dashboard";
// Supabase 세션 쿠키: sb-<project-ref>-auth-token (크면 .0/.1 로 쪼개짐).
// OAuth 진행 중에만 있는 -code-verifier 쿠키는 세션이 아니므로 제외.
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // env 미설정 시 통과 — dev/guest 워크플로 보존.
  if (!url || !anon) return response;

  const { pathname } = request.nextUrl;
  const isLanding = pathname === "/";
  // Supabase가 OAuth redirectTo 대신 사이트 루트로 돌려보낸 경우,
  // 랜딩의 브라우저 클라이언트보다 먼저 기존 콜백에서 코드를 한 번만 교환한다.
  // 복구 요청 쿠키도 /auth/callback 경로에만 전송되므로 실제로 이동한다.
  if (isLanding && request.method === "GET") {
    const params = request.nextUrl.searchParams;
    if (params.get("code") || params.get("token_hash") || params.get("error_code") || params.get("error")) {
      const callback = new URL(AUTH_CALLBACK_PATH, request.url);
      for (const name of ["code", "token_hash", "type", "error", "error_code", "next"]) {
        const value = params.get(name);
        if (value) callback.searchParams.set(name, value);
      }
      return NextResponse.redirect(callback, { headers: { "Cache-Control": "no-store" } });
    }
  }

  // 쿠키 없는 랜딩 방문자는 Supabase 왕복 없이 통과 — 랜딩 응답 속도 보존.
  if (
    isLanding &&
    !request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name))
  ) {
    return response;
  }

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // getUser() 도중 토큰이 rotate 됐다면 갱신 쿠키를 redirect 에도 실어야 함.
  // 누락 시 브라우저에 폐기된 refresh token 이 남아 다음 갱신에서 강제 로그아웃됨.
  const redirectTo = (target: URL) => {
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => {
      redirect.cookies.set(cookie);
    });
    return redirect;
  };

  if (isLanding) {
    // 만료·위조 쿠키면 user 가 없으므로 랜딩을 그대로 보여 줌.
    return user ? redirectTo(new URL(DEFAULT_AFTER_AUTH, request.url)) : response;
  }

  if (pathname.startsWith(PROTECTED_PREFIX) && !user) {
    const { origin, search } = request.nextUrl;
    return redirectTo(authLoginUrl(origin, pathname + search));
  }

  return response;
}

export const config = {
  // / 와 /dashboard/* 만 대상. 나머지(/login, /tools/* 등)는 proxy 를 통과시켜
  // 매 요청마다 Supabase auth 왕복이 붙는 비용을 제거.
  matcher: ["/", "/dashboard/:path*"],
};

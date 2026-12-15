// 사이트 절대 URL — sitemap/robots/metadataBase(OG·canonical) 공통. 서버 전용으로 쓴다.
// 우선순위: NEXT_PUBLIC_SITE_URL > 프로덕션 배포면 정식 도메인 > Vercel 프리뷰 URL > 정식 도메인.
//
// 프로덕션에서 VERCEL_URL 을 쓰면 배포마다 바뀌는 *.vercel.app 주소가 canonical·OG·sitemap 에
// 박히므로, 프로덕션 배포(VERCEL_ENV=production)는 정식 도메인으로 고정한다.

export const PRODUCTION_SITE_URL = "https://www.dayflow.cloud";

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production") return PRODUCTION_SITE_URL;
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return PRODUCTION_SITE_URL;
}

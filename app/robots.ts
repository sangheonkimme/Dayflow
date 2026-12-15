import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /auth/callback 은 메일·OAuth 링크 전용, /reset-password 는 메일 링크로만 들어오는 화면.
        disallow: ["/dashboard/", "/api/", "/auth/", "/reset-password"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}

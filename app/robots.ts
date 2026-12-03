import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/public/paths";
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account/",
        "/creator/",
        "/viewer/",
        "/hq",
        "/admin",
        "/overlay/",
        "/source/",
        "/claim/",
        "/auth/",
        "/invite/",
        "/demo",
        "/offline",
      ],
    },
    ...(origin ? { sitemap: origin + "/sitemap.xml" } : {}),
  };
}

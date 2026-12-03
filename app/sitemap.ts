import type { MetadataRoute } from "next";
import { database } from "@/lib/server/database";
import { languages } from "@/lib/i18n/locale";
import {
  siteOrigin,
  indexablePages,
  languagePath,
  alternatesFor,
} from "@/lib/public/paths";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteOrigin();
  if (!base) return [];
  const pages = indexablePages.flatMap((page) =>
    languages.map((lang) => ({
      url: base + languagePath(page, lang),
      alternates: { languages: alternatesFor(base, page) },
    })),
  );
  const channels = await (
    await database()
  ).rows<{ slug: string }>(
    "SELECT slug FROM workspace WHERE page_layout->>'indexable'='true' ORDER BY slug",
  );
  return [
    ...pages,
    ...channels.map(({ slug }) => ({
      url: base + "/c/" + encodeURIComponent(slug),
    })),
  ];
}

import { languages, type Language } from "@/lib/i18n/locale";

export const pageNames = [
  "",
  "creators",
  "viewers",
  "features",
  "pricing",
  "integrations",
  "about",
  "help",
  "status",
] as const;
export type PageName = (typeof pageNames)[number];
export const indexablePages = pageNames.filter((page) => page !== "status");
export const aliases: Record<string, string> = {
  login: "/auth/login",
  register: "/auth/register",
  discover: "/viewer/discover",
};
export function isPublicPage(slug: string) {
  return (
    pageNames.some((name) => name === slug) || Object.hasOwn(aliases, slug)
  );
}
export function resolvePublicRoute(
  segments: string[],
): { slug: string; lang?: Language } | null {
  if (segments.length <= 1 && isPublicPage(segments[0] || ""))
    return { slug: segments[0] || "" };
  if (
    segments.length <= 2 &&
    languages.includes(segments[0] as Language) &&
    pageNames.some((p) => p === (segments[1] || ""))
  )
    return { slug: segments[1] || "", lang: segments[0] as Language };
  return null;
}
export function languagePath(slug: string, lang?: Language) {
  return (lang ? "/" + lang : "") + (slug ? "/" + slug : lang ? "" : "/");
}
export function siteOrigin() {
  try {
    const url = new URL(process.env.AUTH_PUBLIC_ORIGIN || "");
    return url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
      ? url.origin
      : undefined;
  } catch {
    return undefined;
  }
}
export function alternatesFor(base: string, slug: string) {
  return Object.fromEntries([
    ...languages.map((lang) => [lang, base + languagePath(slug, lang)]),
    ["x-default", base + languagePath(slug)],
  ]);
}

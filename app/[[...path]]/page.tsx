import { resolvePublicRoute } from "@/lib/public/paths";
import PublicSite, { publicMetadata } from "@/lib/public/Site";
import { requestLanguage } from "@/lib/i18n/request";
import WorkspacePage from "@/components/WorkspacePage";
export const dynamic = "force-dynamic";
const pages = {
  en: () => import("@/generated/i18n/en/components/WorkspacePage"),
  es: () => import("@/generated/i18n/es/components/WorkspacePage"),
  fr: () => import("@/generated/i18n/fr/components/WorkspacePage"),
  de: () => import("@/generated/i18n/de/components/WorkspacePage"),
  pt: () => import("@/generated/i18n/pt/components/WorkspacePage"),
};
export default async function Page(props: Parameters<typeof WorkspacePage>[0]) {
  const segments = (await props.params).path || [];
  const route = resolvePublicRoute(segments);
  if (route) {
    const q = await props.searchParams;
    return (
      <PublicSite
        {...route}
        next={typeof q.next === "string" ? q.next : undefined}
      />
    );
  }
  const language = await requestLanguage();
  const LocalPage =
    language === "ru" ? WorkspacePage : (await pages[language]()).default;
  return <LocalPage {...props} />;
}

export async function generateMetadata(
  props: Parameters<typeof WorkspacePage>[0],
) {
  const parts = (await props.params).path || [];
  const route = resolvePublicRoute(parts);
  if (route) return publicMetadata(route.slug, route.lang);
  return (await import("@/lib/public/seo")).resourceMetadata(parts);
}

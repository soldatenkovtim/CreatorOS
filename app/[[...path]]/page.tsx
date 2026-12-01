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
  const language = await requestLanguage();
  const LocalPage =
    language === "ru" ? WorkspacePage : (await pages[language]()).default;
  return <LocalPage {...props} />;
}

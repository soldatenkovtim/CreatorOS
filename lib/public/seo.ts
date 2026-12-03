import type { Metadata } from "next";
import { database } from "@/lib/server/database";
import { requestLanguage } from "@/lib/i18n/request";
import { languages, type Language } from "@/lib/i18n/locale";
import { siteOrigin } from "./paths";

const kinds = {
  channel: "Сообщество|Community|Comunidad|Communauté|Community|Comunidade",
  poll: "Голосование|Poll|Encuesta|Vote|Abstimmung|Enquete",
  queue:
    "Очередь зрителей|Viewer queue|Cola de espectadores|File du public|Warteschlange|Fila de espectadores",
  roulette: "Рулетка|Prize wheel|Ruleta|Roue des lots|Glücksrad|Roleta",
  giveaway: "Розыгрыш|Giveaway|Sorteo|Tirage au sort|Verlosung|Sorteio",
};
export type ShareInfo = {
  kind: keyof typeof kinds;
  title: string;
  host: string;
  summary: string;
  indexable: boolean;
  slug: string;
};
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export const kindLabel = (kind: ShareInfo["kind"], lang: Language) =>
  kinds[kind].split("|")[languages.indexOf(lang)];
export async function shareInfo(parts: string[]): Promise<ShareInfo | null> {
  const [scope, id] = parts;
  if (
    parts.length !== 2 ||
    !["c", "a", "r"].includes(scope) ||
    !(scope === "c" ? /^[a-z0-9][a-z0-9-]{0,47}$/ : uuid).test(id)
  )
    return null;
  const db = await database();
  if (scope === "c") {
    const [row] = await db.rows<ShareInfo>(
      `SELECT 'channel' AS kind,name AS title,name AS host,
      CASE WHEN page_layout IS NULL OR (page_layout->'sections') ? 'about' THEN description ELSE '' END AS summary,
      coalesce(page_layout->>'indexable','false')='true' AS indexable,slug FROM workspace WHERE slug=$1`,
      [id],
    );
    return row ?? null;
  }
  const query =
    scope === "a"
      ? "SELECT s.kind,s.title,w.name AS host,'' AS summary,false AS indexable,w.slug FROM activity_session s JOIN workspace w ON w.id=s.workspace_id WHERE s.id=$1 AND s.status<>'draft'"
      : "SELECT CASE WHEN s.settings->>'method'='roulette' THEN 'roulette' ELSE 'giveaway' END AS kind,s.title,w.name AS host,'' AS summary,false AS indexable,w.slug FROM live_session s JOIN workspace w ON w.id=s.workspace_id WHERE s.id=$1 AND s.settings->>'source'='public'";
  const [row] = await db.rows<ShareInfo>(query, [id]);
  return row ?? null;
}
export async function shareArt(slug: string) {
  const [row] = await (
    await database()
  ).rows<{ jpeg: string | null }>(
    `SELECT CASE
    WHEN cover='/media/studio/'||slug||'/cover' THEN page_images->>'cover'
    WHEN avatar='/media/studio/'||slug||'/avatar' THEN page_images->>'avatar'
    END AS jpeg FROM workspace WHERE slug=$1`,
    [slug],
  );
  return row?.jpeg ? Buffer.from(row.jpeg, "base64") : null;
}
export async function resourceMetadata(parts: string[]): Promise<Metadata> {
  const resource = await shareInfo(parts);
  if (!resource) return { robots: { index: false, follow: false } };
  const lang = await requestLanguage(),
    type = kindLabel(resource.kind, lang);
  const title = resource.title + " · Backstage",
    description =
      resource.summary.slice(0, 200) || [type, resource.host].join(" · ");
  const base = siteOrigin(),
    url = base && base + "/" + parts.join("/"),
    image = base && base + "/social/" + lang + "/" + parts.join("/");
  return {
    title,
    description,
    robots: { index: resource.indexable, follow: resource.indexable },
    ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "Backstage",
      ...(url ? { url } : {}),
      ...(image
        ? {
            images: [
              { url: image, width: 1200, height: 630, alt: resource.title },
            ],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

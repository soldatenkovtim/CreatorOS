import sharp from "sharp";
import { z } from "zod";
import type { Connection } from "../server/database";
import { check, identity, record, staff } from "../server/model";
import { sections, type StudioState } from "./types";
const https = z.union([
  z.literal(""),
  z.url({ protocol: /^https$/ }).max(1600),
]);
const photo = z.string().max(65000);
const draftSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(2000),
  url: https,
  indexable: z.boolean().default(false),
  theme: z.enum(["backstage", "paper", "night"]),
  sections: z
    .array(z.enum(sections))
    .min(1)
    .max(3)
    .refine(
      (items) =>
        items.includes("activities") && new Set(items).size === items.length,
    ),
  avatar: photo,
  cover: photo,
});
export async function readStudio(
  db: Connection,
  token?: string,
): Promise<StudioState> {
  const user = await identity(db, token);
  check(user?.workspaceId, "Недостаточно прав", 403);
  staff(user.role);
  const [row] = await db.rows<StudioState>(
    `SELECT w.page_draft AS draft,w.page_revision AS revision,
    coalesce(t.display_name,i.profile_login) AS "twitchName",i.profile_login AS "twitchLogin"
    FROM workspace w LEFT JOIN integration i ON i.workspace_id=w.id AND i.provider='twitch' AND i.validated_at>now()-interval '1 hour'
    LEFT JOIN twitch_identity t ON t.twitch_id=i.external_id AND t.account_id=w.owner_id WHERE w.id=$1`,
    [user.workspaceId],
  );
  return row;
}
export async function saveStudio(
  db: Connection,
  space: string,
  user: string,
  action: string,
  payload: unknown,
) {
  const { revision, page } = z
    .object({ revision: z.number().int().nonnegative(), page: draftSchema })
    .parse(payload);
  const [w] = await db.rows<{
    slug: string;
    avatar: string;
    cover: string;
    revision: number;
    images: Record<string, string>;
  }>(
    "SELECT slug,avatar,cover,page_revision AS revision,page_images AS images FROM workspace WHERE id=$1 FOR UPDATE",
    [space],
  );
  check(
    w && w.revision === revision,
    "Страница уже изменена. Обновите редактор.",
    409,
  );
  const images = { ...w.images };
  for (const slot of ["avatar", "cover"] as const) {
    const value = page[slot];
    if (value.startsWith("data:image/jpeg;base64,")) {
      const encoded = value.slice(23);
      check(
        /^[A-Za-z0-9+/]+={0,2}$/.test(encoded) &&
          Buffer.from(encoded, "base64")
            .subarray(0, 3)
            .equals(Buffer.from([255, 216, 255])),
        "Проверьте изображение",
      );
      if (action === "studioPublish") {
        try {
          images[slot] = (
            await sharp(Buffer.from(encoded, "base64"), {
              limitInputPixels: 2_000_000,
            })
              .resize({
                width: slot === "cover" ? 900 : 240,
                withoutEnlargement: true,
              })
              .jpeg({ quality: 82 })
              .toBuffer()
          ).toString("base64");
        } catch {
          check(false, "Проверьте изображение");
        }
        page[slot] = "/media/studio/" + w.slug + "/" + slot;
      }
    } else {
      check(
        value === w[slot] || https.safeParse(value).success,
        "Проверьте изображение",
      );
      if (value !== w[slot]) delete images[slot];
    }
  }
  if (action === "studioDraft")
    await db.rows(
      "UPDATE workspace SET page_draft=$2::jsonb,page_revision=page_revision+1 WHERE id=$1",
      [space, JSON.stringify(page)],
    );
  else {
    await db.rows(
      `UPDATE workspace SET name=$2,description=$3,url=$4,avatar=$5,cover=$6,page_layout=$7::jsonb,
      page_images=$8::jsonb,page_draft=NULL,page_revision=page_revision+1 WHERE id=$1`,
      [
        space,
        page.name,
        page.description,
        page.url,
        page.avatar,
        page.cover,
        JSON.stringify({
          theme: page.theme,
          sections: page.sections,
          ...(page.indexable ? {indexable:true} : {}),
        }),
        JSON.stringify(images),
      ],
    );
    await record(db, space, user, "community", page.name);
  }
  return { id: String(revision + 1) };
}

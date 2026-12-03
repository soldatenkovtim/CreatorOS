import { database } from "@/lib/server/database";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ slug: string; slot: string }> },
) {
  const { slug, slot } = await params;
  if (!["avatar", "cover"].includes(slot))
    return new Response(null, { status: 404 });
  const [row] = await (
    await database()
  ).rows<{ image: string | null }>(
    "SELECT page_images->>$2::text AS image FROM workspace WHERE slug=$1 AND (CASE WHEN $2='avatar' THEN avatar ELSE cover END)='/media/studio/'||slug||'/'||$2",
    [slug, slot],
  );
  if (!row?.image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.image, "base64")), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

import { readFrame } from "@/lib/overlays/snapshot";
export const dynamic = "force-dynamic";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const data = await readFrame((await params).token);
  return Response.json(data ?? {}, {
    status: data ? 200 : 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}

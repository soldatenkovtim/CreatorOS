import { json, failure } from "@/lib/live/http";
import { readAnnouncement } from "@/lib/activities/announcements";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    return json({ data: await readAnnouncement((await params).slug) });
  } catch (e) {
    return failure(e);
  }
}

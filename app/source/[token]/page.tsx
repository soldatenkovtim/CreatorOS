import { notFound } from "next/navigation";
import { readFrame } from "@/lib/overlays/snapshot";
import { requestLanguage } from "@/lib/i18n/request";
import Player from "./Player";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Backstage · OBS",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function Source({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const data = await readFrame((await params).token);
  if (!data) notFound();
  return <Player initial={data} language={await requestLanguage()} />;
}

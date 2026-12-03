import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { ServiceError } from "@/lib/server/model";
import { requestLanguage } from "@/lib/i18n/request";
import { studio } from "@/lib/overlays/service";
import Editor from "./Editor";
import "./studio.css";
export const metadata = {
  title: "Overlay Studio · Backstage",
  robots: { index: false, follow: false },
};
export default async function Studio() {
  let data;
  try {
    data = await studio((await cookies()).get("bs_session")?.value);
  } catch (e) {
    if (e instanceof ServiceError) {
      if (e.status === 401) redirect("/auth/login?next=/creator/overlays");
      if (e.status === 403) notFound();
    }
    throw e;
  }
  return <Editor {...data} language={await requestLanguage()} />;
}

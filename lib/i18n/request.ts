import { headers, cookies } from "next/headers";
import { browserLanguage, languages, type Language } from "./locale";
export async function requestLanguage() {
  const header = await headers();
  const pathLanguage = header.get("x-backstage-public-language") as Language;
  if (languages.includes(pathLanguage)) return pathLanguage;
  const saved = (await cookies()).get("bs_language")?.value as Language;
  if (languages.includes(saved)) return saved;
  return browserLanguage(header.get("accept-language"));
}

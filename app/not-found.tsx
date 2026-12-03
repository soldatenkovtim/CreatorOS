import { message } from "@/lib/i18n/messages";
import { requestLanguage } from "@/lib/i18n/request";
import Link from "next/link";
export default async function Missing() {
  const language = await requestLanguage();
  return (
    <main className="standalone system-state">
      <h1>{message(language, "Страница не найдена")}</h1>
      <Link className="lightbtn" href="/">
        {message(language, "Вернуться в Backstage")}
      </Link>
    </main>
  );
}

import { message } from "@/lib/i18n/messages";
import { requestLanguage } from "@/lib/i18n/request";
export default async function Loading() {
  return (
    <main className="standalone system-state" role="status">
      <i className="load-pass" aria-hidden="true" />{" "}
      {message(await requestLanguage(), "Загружаем пространство…")}
    </main>
  );
}

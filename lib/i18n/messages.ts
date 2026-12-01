import business from "./business.json";
import studio from "./studio.json";
import viewer from "./viewer.json";
import live from "./live.json";
import demo from "./demo.json";
import { languages, type Language } from "./locale";
// For system-owned copy returned by server operations. Never call this on
// community names, announcements, chat, award codes or viewer submissions.
const messages: Record<string, string[]> = {
  ...business,
  ...studio,
  ...viewer,
  ...live,
  ...demo,
};
export function message(language: Language, source: string) {
  if (language === "ru") return source;
  const index = languages.indexOf(language) - 1;
  if (Object.hasOwn(messages, source)) return messages[source][index] ?? source;
  for (const prefix of ["Проверьте параметры:", "Проверьте поля формы:"]) {
    if (source.startsWith(prefix))
      return (
        (messages[prefix]?.[index] ?? prefix) + source.slice(prefix.length)
      );
  }
  return source;
}

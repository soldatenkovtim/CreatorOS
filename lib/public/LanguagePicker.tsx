"use client";
import { Select } from "@/components/Select";
import { languages, type Language } from "@/lib/i18n/locale";
import { authText } from "@/lib/auth/text";
import { languagePath } from "./paths";
export function LanguagePicker({
  slug,
  lang,
}: {
  slug: string;
  lang: Language;
}) {
  return (
    <Select
      aria-label={authText(lang)("language")}
      value={lang}
      onChange={(event) => {
        const selected = event.currentTarget.value as Language;
        document.cookie =
          "bs_language=" +
          selected +
          "; Path=/; Max-Age=31536000; SameSite=Lax" +
          (location.protocol === "https:" ? "; Secure" : "");
        location.assign(languagePath(slug, selected));
      }}
    >
      {[
        "Русский",
        "English",
        "Español",
        "Français",
        "Deutsch",
        "Português",
      ].map((name, i) => (
        <option key={languages[i]} value={languages[i]}>
          {name}
        </option>
      ))}
    </Select>
  );
}

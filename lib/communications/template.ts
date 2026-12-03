import { authText } from "../auth/text";
import type { Language } from "../i18n/locale";
export type Template =
  "verify" | "reset" | "add" | "change" | "link" | "unlink";
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function renderMail(type: Template, lang: Language, href: string) {
  const t = authText(lang),
    security = ["change", "link", "unlink"].includes(type),
    subject = t(
      type === "reset" ? "resetTitle" : security ? "security" : "verify",
    );
  const body = security
    ? t(type === "change" ? "change" : type === "link" ? "link" : "unlink") +
      " · " +
      t("done")
    : (type === "reset" ? "" : t("checkMail") + "\n") + t("mailBody");
  return {
    subject,
    text: body + "\n\n" + href,
    html:
      '<!doctype html><html lang="' +
      lang +
      '"><body style="margin:0;background:#100e12;color:#fcf4ff;font:16px/1.5 Arial,sans-serif"><main style="max-width:520px;padding:36px 24px;margin:auto"><b style="color:#d4a9ff">Backstage</b><h1 style="font-size:30px">' +
      escape(subject) +
      "</h1><p>" +
      escape(body).replaceAll("\n", "<br>") +
      '</p><p><a style="color:#e1c4ff" href="' +
      escape(href) +
      '">' +
      escape(subject) +
      "</a></p></main></body></html>",
  };
}

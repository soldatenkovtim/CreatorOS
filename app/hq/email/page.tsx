import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { platformAccess } from "@/lib/business/core";
import { database } from "@/lib/server/database";
import { authText } from "@/lib/auth/text";
import { requestLanguage } from "@/lib/i18n/request";
import { languages, type Language } from "@/lib/i18n/locale";
import { renderMail, type Template } from "@/lib/communications/template";
import { Select } from "@/components/Select";
export default async function MailPreview({
  searchParams,
}: {
  searchParams: Promise<{
    template?: Template;
    language?: Language;
    width?: string;
  }>;
}) {
  const db = await database(),
    access = await platformAccess(
      db,
      (await cookies()).get("bs_session")?.value,
    ).catch(() => null);
  if (!access?.permissions.includes("platform.health.read")) notFound();
  const p = await searchParams,
    ui = await requestLanguage(),
    t = authText(ui),
    lang = languages.includes(p.language!) ? p.language! : ui,
    variants = ["reset", "verify", "add", "change", "link", "unlink"] as const,
    kind = p.template && variants.includes(p.template) ? p.template : "verify";
  const mail = renderMail(kind, lang, "https://backstage.example/preview"),
    rows = await db.rows<{ template: string; state: string; n: number }>(
      "SELECT template,state,count(*)::int AS n FROM email_delivery GROUP BY template,state ORDER BY template,state",
    );
  return (
    <main className="business-page">
      <a href="/hq?section=health">← HQ</a>
      <h1>Email Studio</h1>
      <form>
        <Select name="template" aria-label="Template" defaultValue={kind}>
          {variants.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select name="language" aria-label={t("language")} defaultValue={lang}>
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </Select>
        <Select name="width" aria-label="Viewport" defaultValue={p.width}>
          <option>Desktop</option>
          <option>Mobile</option>
        </Select>
        <button>Preview</button>
      </form>
      <iframe
        title="Email preview"
        sandbox=""
        style={{
          width: p.width === "Mobile" ? 375 : 700,
          maxWidth: "100%",
          height: 325,
          border: 0,
        }}
        srcDoc={mail.html}
      />
      <pre style={{ whiteSpace: "pre-wrap" }}>{mail.text}</pre>
      <dl>
        {rows.map((r) => (
          <div key={r.template + r.state}>
            <dt>
              {r.template} · {r.state}
            </dt>
            <dd>{r.n}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { LanguagePicker } from "./LanguagePicker";
import { requestLanguage } from "@/lib/i18n/request";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
import { returnPath } from "@/lib/auth/return";
import { publicText, type PublicKey } from "./copy";
import "./site.css";

import {
  aliases,
  alternatesFor,
  isPublicPage,
  languagePath,
  pageNames,
  siteOrigin,
  type PageName,
} from "./paths";
import type { Language } from "@/lib/i18n/locale";
export { isPublicPage };

const descriptions: Record<PageName, PublicKey> = {
  "": "hero",
  creators: "creatorsDesc",
  viewers: "viewersDesc",
  features: "featuresDesc",
  pricing: "priceDesc",
  integrations: "integrationsDesc",
  about: "aboutDesc",
  help: "helpDesc",
  status: "statusDesc",
};
export async function publicMetadata(
  slug: string,
  language?: Language,
): Promise<Metadata> {
  if (!pageNames.some((p) => p === slug))
    return { robots: { index: false, follow: false } };
  const page = slug as PageName,
    lang = language ?? (await requestLanguage()),
    t = publicText(lang),
    base = siteOrigin();
  const title = page
    ? t(page) + " · Backstage"
    : "Backstage — Beyond the stream.";
  const description = t(descriptions[page]);
  return {
    title,
    description,
    ...(base
      ? {
          metadataBase: new URL(base),
          alternates: {
            canonical: base + languagePath(page, language || lang),
            languages: alternatesFor(base, page),
          },
        }
      : {}),
    robots: { index: page !== "status", follow: true },
    openGraph: {
      type: "website",
      siteName: "Backstage",
      title,
      description,
      ...(base
        ? {
            url: base + languagePath(page, language || lang),
            images: [
              {
                url: base + "/site/share.png",
                width: 1200,
                height: 630,
                alt: "Backstage",
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(base ? { images: [base + "/site/share.png"] } : {}),
    },
  };
}
type Translate = ReturnType<typeof publicText>;
function Brand({ lang }: { lang?: Language }) {
  return (
    <a className="pub-brand" href={languagePath("", lang)}>
      <img src="/brand.svg" width="32" height="32" alt="" />
      Backstage
    </a>
  );
}
function RouteLinks({
  items,
  t,
  lang,
}: {
  items: PublicKey[];
  t: Translate;
  lang?: Language;
}) {
  return (
    <>
      {items.map((k) => (
        <a
          key={k}
          href={
            pageNames.some((p) => p === k) ? languagePath(k, lang) : "/" + k
          }
        >
          {t(k)}
        </a>
      ))}
    </>
  );
}
function ProductImage({
  image,
  name,
  t,
}: {
  image: "console" | "viewer" | "studio";
  name: string;
  t: Translate;
}) {
  return (
    <figure className="pub-shot">
      <img
        src={"/site/" + image + ".webp"}
        alt={name}
        width="1440"
        height="900"
        loading="lazy"
      />
      <figcaption>
        {name} <span>· {t("preview")}</span>
      </figcaption>
    </figure>
  );
}
function Chapter({ title, body }: { title: string; body: string }) {
  return (
    <div className="pub-chapter">
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}
async function Plans({ lang, t }: { lang: string; t: Translate }) {
  const plans = await (
    await database()
  ).rows<{
    code: string;
    currency: string;
    sandbox_monthly_cents: number | null;
    monthly_activity_limit: number | null;
    team_limit: number | null;
    advanced_reports: boolean;
  }>(
    "SELECT code,currency,sandbox_monthly_cents,monthly_activity_limit,team_limit,advanced_reports FROM business_plan ORDER BY sandbox_monthly_cents NULLS LAST,code",
  );
  const count = (n: number | null) =>
    n === null ? t("unset") : new Intl.NumberFormat(lang).format(n);
  return (
    <div
      className="pub-scroll"
      tabIndex={0}
      role="region"
      aria-label={t("pricing")}
    >
      <table className="pub-plans">
        <thead>
          <tr>
            {(
              ["plan", "monthly", "activities", "seats", "reports"] as const
            ).map((k) => (
              <th key={k} scope="col">
                {t(k)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.code}>
              <th scope="row">{p.code}</th>
              <td>
                {p.sandbox_monthly_cents === null
                  ? t("unset")
                  : new Intl.NumberFormat(lang, {
                      style: "currency",
                      currency: p.currency,
                    }).format(p.sandbox_monthly_cents / 100)}
              </td>
              <td>{count(p.monthly_activity_limit)}</td>
              <td>{count(p.team_limit)}</td>
              <td>{t(p.advanced_reports ? "yes" : "no")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
async function Status({ lang, t }: { lang: string; t: Translate }) {
  let up = false;
  try {
    await (await database()).rows("SELECT 1");
    up = true;
  } catch {}
  return (
    <div className="pub-health">
      <h2>{t("db")}</h2>
      <strong>{t(up ? "up" : "down")}</strong>
      <p>
        {t("now")} ·{" "}
        {new Intl.DateTimeFormat(lang, {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "UTC",
        }).format(new Date())}{" "}
        UTC
      </p>
    </div>
  );
}
export default async function PublicSite({
  slug,
  next,
  lang: language,
}: {
  slug: string;
  next?: string;
  lang?: Language;
}) {
  if (Object.hasOwn(aliases, slug)) {
    const dest = returnPath(next);
    redirect(
      aliases[slug] +
        (dest && slug !== "discover"
          ? "?next=" + encodeURIComponent(dest)
          : ""),
    );
  }
  if (!pageNames.some((name) => name === slug)) notFound();
  const page = slug as PageName,
    lang = language ?? (await requestLanguage()),
    t = publicText(lang);
  const token = (await cookies()).get("bs_session")?.value;
  const account =
    token && page !== "status" ? await identity(await database(), token) : null;
  const workspace = account?.workspaceId ? "/creator/overview" : "/viewer/home";
  const cta = account ? workspace : "/auth/register",
    ctaLabel = t(account ? "workspace" : "register");
  const nav: PublicKey[] = [
    "features",
    "creators",
    "viewers",
    "pricing",
    "integrations",
  ];
  const links = (
    <div className="pub-actions">
      <a className="pub-primary" href={cta}>
        {ctaLabel} <span aria-hidden="true">↗</span>
      </a>
      <a href="/demo">
        {t("demo")} <span aria-hidden="true">→</span>
      </a>
    </div>
  );
  const description = t(descriptions[page]);
  return (
    <div className={"pub-site pub-" + (page || "home")}>
      <a className="pub-skip" href="#site-content">
        {t("skip")}
      </a>
      <header className="pub-nav">
        <Brand lang={language} />
        <nav className="pub-navlinks" aria-label={t("menu")}>
          <RouteLinks items={nav} t={t} lang={language} />
        </nav>
        <div className="pub-account">
          <LanguagePicker slug={slug} lang={lang} />
          <a href={account ? workspace : "/auth/login"}>
            {t(account ? "workspace" : "login")} ↗
          </a>
        </div>
        <details className="pub-mobile">
          <summary>{t("menu")}</summary>
          <nav>
            <RouteLinks
              lang={language}
              items={[...nav, "demo", "discover", "help", "about"]}
              t={t}
            />
          </nav>
        </details>
      </header>
      <main id="site-content" lang={lang}>
        {!page ? (
          <>
            <section className="pub-hero">
              <div className="pub-hero-copy">
                <h1 lang="en">
                  Beyond
                  <br />
                  <em>the stream.</em>
                </h1>
                <p>{description}</p>
                {links}
              </div>
              <div className="pub-cover" aria-hidden="true">
                <img src="/art/mixtape.jpg" alt="" fetchPriority="high" />
              </div>
            </section>
            <section className="pub-product">
              <div>
                <h2>{t("featuresTitle")}</h2>
                <p>{t("creatorsDesc")}</p>
                <a
                  className="pub-textlink"
                  href={languagePath("features", language)}
                >
                  {t("features")} →
                </a>
              </div>
              <ProductImage image="console" name="Live Console" t={t} />
            </section>
            <section className="pub-roles">
              <a href={languagePath("creators", language)}>
                <h2>{t("creators")} ↗</h2>
                <p>{t("prep")}</p>
              </a>
              <a href={languagePath("viewers", language)}>
                <h2>{t("viewers")} ↗</h2>
                <p>{t("viewersDesc")}</p>
              </a>
            </section>
          </>
        ) : (
          <>
            <section className="pub-intro">
              <h1>
                {page === "creators"
                  ? t("creatorTitle")
                  : page === "viewers"
                    ? t("viewerTitle")
                    : page === "features"
                      ? t("featuresTitle")
                      : t(page)}
              </h1>
              <p>{description}</p>
              {page === "creators" ? (
                links
              ) : page === "viewers" ? (
                <a className="pub-primary" href="/viewer/discover">
                  {t("discover")} ↗
                </a>
              ) : null}
            </section>
            {(page === "creators" ||
              page === "viewers" ||
              page === "features") && (
              <section className="pub-detail">
                <ProductImage
                  image={
                    page === "viewers"
                      ? "viewer"
                      : page === "creators"
                        ? "studio"
                        : "console"
                  }
                  name={
                    page === "viewers"
                      ? "Viewer Hub"
                      : page === "creators"
                        ? "Creator Studio"
                        : "Live Console"
                  }
                  t={t}
                />
                <div>
                  {page !== "viewers" && (
                    <Chapter title={t("before")} body={t("prep")} />
                  )}
                  <Chapter
                    title={t("live")}
                    body={t(page === "viewers" ? "queueDesc" : "controlDesc")}
                  />
                  <Chapter title={t("after")} body={t("results")} />
                  {page === "features" && (
                    <Chapter title={t("trust")} body={t("trustDesc")} />
                  )}
                </div>
              </section>
            )}
            {page === "pricing" && <Plans lang={lang} t={t} />}
            {page === "integrations" && (
              <div className="pub-index">
                <Chapter title="Twitch" body={t("twitch")} />
                <Chapter title="OBS Studio" body={t("obs")} />
                <a className="pub-textlink" href="/creator/integrations">
                  {t("sources")} ↗
                </a>
              </div>
            )}
            {page === "help" && (
              <div className="pub-index">
                {(
                  [
                    ["security", "/account/security"],
                    ["reset", "/auth/forgot"],
                    ["sources", "/creator/integrations"],
                    ["discover", "/viewer/discover"],
                    ["status", "/status"],
                  ] as const
                ).map(([k, url]) => (
                  <a className="pub-directory" href={url} key={k}>
                    {t(k)} <span>↗</span>
                  </a>
                ))}
              </div>
            )}
            {page === "about" && (
              <section className="pub-about-story">
                <ProductImage image="viewer" name="Viewer Hub" t={t} />
                {links}
              </section>
            )}
            {page === "status" && <Status lang={lang} t={t} />}
          </>
        )}
      </main>
      <footer className="pub-foot">
        <Brand lang={language} />
        <nav>
          <RouteLinks
            lang={language}
            items={[
              "about",
              "help",
              "status",
              "integrations",
              "pricing",
              "demo",
            ]}
            t={t}
          />
        </nav>
      </footer>
    </div>
  );
}

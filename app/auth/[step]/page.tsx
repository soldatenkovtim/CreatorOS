import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requestLanguage } from "@/lib/i18n/request";
import { authText, type AuthKey } from "@/lib/auth/text";
import { returnPath } from "@/lib/auth/return";
import { mailReady } from "@/lib/auth/mail";
import { viewerOAuthAvailable } from "@/lib/integrations/twitch-viewer";
import { database } from "@/lib/server/database";
import { identity } from "@/lib/server/model";
import { LanguageMenu, IdentityForm, Password, TwitchButton } from "./Controls";
import "./identity.css";
const titles: Record<string, AuthKey> = {
  login: "login",
  register: "register",
  forgot: "resetTitle",
  reset: "resetTitle",
  verify: "verify",
  add: "add",
  welcome: "welcome",
  continue: "welcome",
};
export const metadata = { referrer: "no-referrer" as const };
export default async function Authentication({
  params,
  searchParams,
}: {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ next?: string; twitch?: string }>;
}) {
  const { step } = await params;
  if (!Object.hasOwn(titles, step)) notFound();
  const lang = await requestLanguage(),
    t = authText(lang),
    q = await searchParams,
    requested = returnPath(q.next),
    next =
      requested || (step === "register" ? "/auth/welcome" : "/auth/continue");
  const auth = step === "login" || step === "register",
    other =
      "/auth/" +
      (step === "login" ? "register" : "login") +
      (requested ? "?next=" + encodeURIComponent(requested) : "");
  if (step === "continue") {
    const user = await identity(
      await database(),
      (await cookies()).get("bs_session")?.value,
    );
    redirect(
      !user
        ? "/auth/login"
        : user.workspaceId
          ? "/creator/overview"
          : "/viewer/home",
    );
  }
  if (
    step === "welcome" &&
    !(await identity(
      await database(),
      (await cookies()).get("bs_session")?.value,
    ))
  )
    redirect("/auth/login?next=/auth/welcome");
  const email = (
    <label>
      {t("email")}
      <input
        type="email"
        name="email"
        autoComplete="email"
        maxLength={254}
        required
      />
    </label>
  );
  const issue =
    q.twitch &&
    ([
      "cancelled",
      "unavailable",
      "conflict",
      "unverified",
      "invalid",
      "busy",
    ].includes(q.twitch)
      ? (q.twitch as AuthKey)
      : "failed");
  return (
    <main className="identity">
      <aside className="id-poster" aria-label="Backstage">
        <a href="/" className="id-brand">
          <img width="35" height="32" src="/brand.svg" alt="" />
          Backstage
        </a>
        <div className="id-print" aria-hidden="true">
          <svg viewBox="-12 -9 63 55" preserveAspectRatio="xMidYMid meet">
            <defs>
              <path
                id="signal"
                d="M8 3h16l-4 6H5zM4 11h22l-5 6H1zM9 19h24l-7 10H3z m18-16 6 6-4 6h-6l4-6-3-3z"
              />
            </defs>
            {Array.from({ length: 44 }, (_, i) => (
              <use
                key={i}
                href="#signal"
                transform={
                  "translate(" + (43 - i) * 0.205 + " " + (43 - i) * 0.175 + ")"
                }
                fill={i === 43 ? "#d8ff87" : "#482584"}
                stroke={i === 43 ? "#e1ffae" : "#b18be4"}
                strokeWidth=".085"
              />
            ))}
          </svg>
        </div>
        <div className="id-slogan" lang="en">
          Beyond
          <br />
          <i>the stream.</i>
        </div>
      </aside>
      <section className="id-access">
        <header>
          <a className="id-mini" href="/">
            <img src="/brand.svg" width="25" alt="" />
            Backstage
          </a>
          <LanguageMenu lang={lang} />
        </header>
        <div className="id-body">
          <h1>{t(titles[step])}</h1>
          {issue && <p role="alert">{t(issue)}</p>}
          {auth ? (
            <>
              <TwitchButton
                lang={lang}
                available={viewerOAuthAvailable()}
                next={next}
              />
              <div className="id-or">{t("or")}</div>
              <IdentityForm
                action={step}
                lang={lang}
                label={step === "login" ? "enter" : "register"}
                next={next}
              >
                {step === "register" && (
                  <label>
                    {t("nickname")}
                    <input
                      name="name"
                      autoComplete="nickname"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </label>
                )}
                {email}
                <Password lang={lang} fresh={step === "register"} />
                {step === "login" && (
                  <a
                    className="id-forgot"
                    href={
                      "/auth/forgot" +
                      (requested
                        ? "?next=" + encodeURIComponent(requested)
                        : "")
                    }
                  >
                    {t("forgot")}
                  </a>
                )}
              </IdentityForm>
              <footer>
                {t(step === "login" ? "noAccount" : "hasAccount")}{" "}
                <a href={other}>{t(step === "login" ? "register" : "enter")}</a>
              </footer>
            </>
          ) : step === "welcome" ? (
            <div className="id-choices">
              <a href="/creator/overview">{t("creator")} ↗</a>
              <a href="/viewer/home">{t("viewer")} ↗</a>
            </div>
          ) : (
            <>
              {step === "forgot" && !mailReady() ? (
                <p role="status">{t("mailOff")}</p>
              ) : (
                <IdentityForm
                  lang={lang}
                  action={step}
                  label={step === "forgot" ? "send" : titles[step]}
                  next={
                    step === "forgot"
                      ? undefined
                      : step === "reset"
                        ? "/auth/login"
                        : "/account/security"
                  }
                >
                  {step === "forgot" ? (
                    email
                  ) : ["reset", "add"].includes(step) ? (
                    <Password lang={lang} fresh />
                  ) : null}
                </IdentityForm>
              )}
              <footer>
                <a
                  href={
                    "/auth/login" +
                    (requested ? "?next=" + encodeURIComponent(requested) : "")
                  }
                >
                  {t("back")}
                </a>
              </footer>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

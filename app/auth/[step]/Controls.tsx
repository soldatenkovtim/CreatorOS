"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {Select} from "@/components/Select";
import { Eye, EyeOff } from "lucide-react";
import { authText, type AuthKey } from "@/lib/auth/text";
import { languages, type Language } from "@/lib/i18n/locale";
export function LanguageMenu({ lang }: { lang: Language }) {
  return (
    <Select
      className="id-language"
      aria-label={authText(lang)("language")}
      value={lang}
      onChange={(e) => {
        document.cookie =
          "bs_language=" +
          e.target.value +
          "; Path=/; Max-Age=31536000; SameSite=Lax" +
          (location.protocol === "https:" ? "; Secure" : "");
        location.reload();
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
        <option value={languages[i]} key={name}>
          {name}
        </option>
      ))}
    </Select>
  );
}
export function Password({
  lang,
  fresh = false,
}: {
  lang: Language;
  fresh?: boolean;
}) {
  const [visible, show] = useState(false),
    t = authText(lang);
  return (
    <label>
      {t(fresh ? "newPassword" : "password")}
      <span className="id-password">
        <input
          name={fresh ? "newPassword" : "password"}
          required
          maxLength={128}
          minLength={fresh ? 10 : 1}
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
        />
        <button
          type="button"
          aria-label={t(visible ? "hide" : "show")}
          aria-pressed={visible}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}
export function IdentityForm({
  lang,
  action,
  label,
  children,
  next,
}: {
  lang: Language;
  action: string;
  label: AuthKey;
  children?: ReactNode;
  next?: string;
}) {
  const [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(""),
    [error, setError] = useState(false),
    [token, setToken] = useState("");
  const t = authText(lang);
  useEffect(() => {
    setToken(location.hash.slice(1));
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const auth = action === "login" || action === "register";
    try {
      if (action === "register") data.password = data.newPassword;
      const res = await fetch(auth ? "/api/action" : "/api/identity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          auth ? { action, payload: data, next } : { action, ...data, token },
        ),
      });
      const result = await res.json();
      if (!res.ok)
        throw Error(
          auth
            ? t(
                res.status === 429
                  ? "busy"
                  : res.status === 401
                    ? "wrong"
                    : "failed",
              )
            : result.message || t("failed"),
        );
      setError(false);
      if (next) {
        location.assign(next);
        return;
      }
      setFeedback(result.message || t("done"));
    } catch (e) {
      setError(true);
      setFeedback(e instanceof Error ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="id-form" onSubmit={submit}>
      {children}
      <button disabled={busy} className="id-submit">
        {t(busy ? "wait" : label)}
      </button>
      {feedback && <p role={error ? "alert" : "status"}>{feedback}</p>}
    </form>
  );
}
export function TwitchButton({
  lang,
  available,
  next,
}: {
  lang: Language;
  available: boolean;
  next: string;
}) {
  const [pending, setPending] = useState(false),
    t = authText(lang);
  const body = (
    <>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
      </svg>
      {t(pending ? "wait" : "twitch")}
    </>
  );
  return available ? (
    <a
      className="id-twitch"
      onClick={() => setPending(true)}
      href={"/api/twitch/viewer?next=" + encodeURIComponent(next)}
    >
      {body}
    </a>
  ) : (
    <>
      <button className="id-twitch" disabled>
        {body}
      </button>
      <p className="id-note">{t("unavailable")}</p>
    </>
  );
}

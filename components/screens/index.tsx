import Link from "next/link";
import Image from "next/image";
import { viewerOAuthAvailable } from "@/lib/integrations/twitch-viewer";
import { Creator } from "./creator";
import { Viewer, Public } from "./viewer";
import { ActionForm } from "./forms";
import { Field, type Props } from "./shared";
import "./screens.css";

function Auth({ section, query = {} }: Props) {
  const register = section === "register";
  const next =
    query.next &&
    /^\/(?:account\/center|c\/[a-z0-9-]+|creator\/[a-z]+|viewer\/[a-z]+)$/.test(query.next)
      ? query.next
      : undefined;
  const to = next || (register ? "/creator/overview" : "/viewer/home");
  const other =
    (register ? "/auth/login" : "/auth/register") +
    (next ? "?next=" + encodeURIComponent(next) : "");
  return (
    <section className="bs-auth">
      <Link href="/" className="bs-auth-brand">
        <Image width={28} height={28} src="/brand.svg" alt="" />
        Backstage
      </Link>
      <h1>{register ? "Создать аккаунт" : "Вход в Backstage"}</h1>
      <p>
        {register
          ? "Один аккаунт для кабинета автора и зрителя."
          : "Войдите, чтобы продолжить."}
      </p>
      {viewerOAuthAvailable() && (
        <a
          className="bs-btn bs-btn-alt"
          href={
            "/api/twitch/viewer?next=" +
            encodeURIComponent(
              next?.startsWith("/creator/") ? "/creator/overview" : to,
            )
          }
        >
          Войти через Twitch
        </a>
      )}
      <ActionForm
        action={register ? "register" : "login"}
        to={to}
        label={register ? "Зарегистрироваться" : "Войти"}
      >
        {register && (
          <Field
            label="Никнейм"
            autoComplete="nickname"
            name="name"
            required
            min={2}
            max={80}
          />
        )}
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          name="email"
          required
          max={254}
        />
        <Field
          label={register ? "Пароль · от 10 символов" : "Пароль"}
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          name="password"
          required
          min={register ? 10 : undefined}
          max={128}
        />
      </ActionForm>
      <footer>
        {register ? "Уже есть аккаунт?" : "Впервые в Backstage?"}{" "}
        <Link href={other}>{register ? "Войти" : "Создать аккаунт"}</Link>
      </footer>
    </section>
  );
}
export function Screen({
  space,
  ...props
}: Props & { space: "creator" | "viewer" | "public" | "auth" }) {
  return (
    <div className={"bs-screen bs-" + space}>
      {space === "creator" ? (
        <Creator {...props} />
      ) : space === "viewer" ? (
        <Viewer {...props} />
      ) : space === "public" ? (
        <Public {...props} />
      ) : (
        <Auth {...props} />
      )}
    </div>
  );
}
export default Screen;

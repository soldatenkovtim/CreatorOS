import { systemLabel } from "@/components/system-copy";
import Link from "next/link";
import { Mark } from "@/components/Mark";
import type { ReactNode } from "react";
import type { AppState, Reward, Workspace } from "../../lib/contract";
export type Props = {
  activityFeed?: import("@/lib/activities/types").FeedItem[];
  liveDashboard?: import("@/lib/live/dashboard").LiveDashboard;
  data: AppState;
  query?: Record<string, string | undefined>;
  demo?: boolean;
  twitch?: {
    available: boolean;
    connected: boolean;
    chatAvailable?: boolean;
    chatConnected?: boolean;
  };
  section: string;
};
export const roleNames = {
  creator: "Владелец",
  manager: "Менеджер",
  moderator: "Модератор",
  admin: "Администратор",
  viewer: "Зритель",
};
export function Title({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children?: ReactNode;
}) {
  return (
    <header className="bs-title">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children}
    </header>
  );
}
export function Empty({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children?: ReactNode;
}) {
  return (
    <section className="bs-empty">

      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children}
    </section>
  );
}
export function Field({
  label,
  name,
  type = "text",
  value,
  required = false,
  min,
  max,
  pattern,
  placeholder,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  min?: number;
  max?: number;
  pattern?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="bs-field">
      <span>{label}</span>
      <input
        autoComplete={autoComplete}
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        min={type === "number" ? min : undefined}
        minLength={type !== "number" ? min : undefined}
        max={type === "number" ? max : undefined}
        maxLength={type !== "number" ? max : undefined}
        pattern={pattern}
        placeholder={placeholder}
      />
    </label>
  );
}
export function ButtonLink({
  href,
  children,
  secondary = false,
}: {
  href: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  return (
    <Link className={"bs-btn " + (secondary ? "bs-btn-alt" : "")} href={href}>
      {children}
    </Link>
  );
}
export function date(value: string) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Moscow",
      }).format(d);
}
export function status(reward: Reward) {
  if (reward.status === "published")
    return Date.parse(reward.starts) > Date.now()
      ? "Предстоит"
      : Date.parse(reward.ends) <= Date.now()
        ? "Ожидает итогов"
        : "Идёт приём";
  return { draft: "Черновик", ended: "Завершён", archived: "В архиве" }[
    reward.status
  ];
}
export function safeUrl(url: string) {
  try {
    if (/^\/media\/studio\/[a-z0-9-]+\/(avatar|cover)$/.test(url)) return url;
    if (/^\/art\/[a-z0-9-]+\.jpg$/.test(url)) return url;
    const u = new URL(url);
    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}
export function Portrait({ ws }: { ws: Workspace }) {
  const url = safeUrl(ws.avatar);
  return (
    <span className="bs-portrait">
      {url ? (
        <span
          role="img"
          aria-label={ws.name}
          style={{ backgroundImage: "url(" + JSON.stringify(url) + ")" }}
        />
      ) : (
        <Mark name="community" size={25} />
      )}
    </span>
  );
}
export function Communities({ items }: { items: Workspace[] }) {
  return (
    <div className="bs-list">
      {items.map((ws) => (
        <Link className="bs-item bs-link" key={ws.id} href={"/c/" + ws.slug}>
          <Portrait ws={ws} />
          <div>
            <h3>{ws.name}</h3>
            <p>{ws.description || "@" + ws.slug}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
export function ActivityList({ items }: { items: Reward[] }) {
  return (
    <div className="bs-list">
      {items.map((r) => (
        <Link
          className="bs-item bs-link"
          href={"/c/" + r.slug + "#reward-" + r.id}
          key={r.id}
        >
          <div>
            <small>
              {r.community} · {systemLabel(r.kind)}
            </small>
            <h3>{r.title}</h3>
            <p>
              {status(r)} ·{" "}
              {status(r) === "Предстоит"
                ? "с " + date(r.starts)
                : "до " + date(r.ends)}{" "}
              МСК
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}

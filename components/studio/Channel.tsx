import type { ReactNode } from "react";
import type { PageContent } from "@/lib/studio/types";
import "./studio.css";

export const sectionNames = {
  about: "О сообществе",
  activities: "Розыгрыши сообщества",
  channel: "Канал автора",
};
export function Channel({
  page,
  slug,
  actions,
  activities,
  edit,
}: {
  page: PageContent;
  slug: string;
  actions?: ReactNode;
  activities: ReactNode;
  edit?: (key: "profile" | "about" | "activities" | "channel") => void;
}) {
  const Title = edit ? "h2" : "h1";
  const editButton = (key: Parameters<NonNullable<typeof edit>>[0]) =>
    edit && (
      <button type="button" className="ch-edit" onClick={() => edit(key)}>
        Редактировать
      </button>
    );
  return (
    <article className={"channel-page theme-" + page.theme}>
      <header className="ch-cover">
        {page.cover && <img className="ch-backdrop" alt="" src={page.cover} />}
        {editButton("profile")}
        <div className="ch-identity">
          {page.avatar && (
            <img className="ch-avatar" alt="" src={page.avatar} />
          )}
          <div>
            <small>@{slug}</small>
            <Title>{page.name}</Title>
          </div>
        </div>
      </header>
      {actions && <div className="ch-actions">{actions}</div>}
      {page.sections.map((key) => {
        if (
          !edit &&
          ((key === "about" && !page.description) ||
            (key === "channel" && !page.url))
        )
          return null;
        return (
          <section className={"ch-block block-" + key} key={key}>
            <header>
              <h3>{sectionNames[key]}</h3>
              {editButton(key)}
            </header>
            {key === "about" ? (
              <p>{page.description || "Добавить описание"}</p>
            ) : key === "activities" ? (
              activities
            ) : page.url ? (
              <a
                href={/^https:\/\//i.test(page.url) ? page.url : undefined}
                target="_blank"
                rel="noopener noreferrer"
              >
                {page.url}
              </a>
            ) : (
              <p>Добавить ссылку</p>
            )}
          </section>
        );
      })}
    </article>
  );
}

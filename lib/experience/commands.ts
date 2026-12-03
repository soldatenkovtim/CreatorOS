import { creatorNav, viewerNav } from "../navigation";
import { message } from "../i18n/messages";
import type { Language } from "../i18n/locale";
export interface Command {
  href: string;
  label: string;
  group: string;
  keywords?: string;
}
export function navigationCommands(
  viewer: boolean,
  manager: boolean,
  lang: Language,
): Command[] {
  const nav = viewer ? viewerNav : creatorNav,
    group = viewer ? "Viewer Hub" : "Creator Workspace";
  const items = Object.entries(nav)
    .filter(
      ([id]) =>
        manager || !["settings", "integrations", "overlays"].includes(id),
    )
    .map(([id, label]) => ({
      href: (viewer ? "/viewer/" : "/creator/") + id,
      label: message(lang, label),
      group,
    }));
  const account = [
    {
      href: "/account/security",
      label: message(lang, "Центр аккаунта"),
      group: "Backstage",
    },
    {
      href: viewer ? "/creator/overview" : "/viewer/home",
      label: viewer ? "Creator Workspace" : "Viewer Hub",
      group: "Backstage",
    },
  ];
  if (!viewer && manager)
    items.push(
      ...[["poll","Голосование"],["queue","Очередь зрителей"],["roulette","Рулетка"]].map(([key,title])=>({href:"/creator/live?launch="+key,label:message(lang,title),group:"Live Console"})),
      {
        href: "/creator/audience/insights",
        label: "Audience Intelligence",
        group,
      },
      {
        href: "/creator/rewards?new=1",
        label: message(lang, "Новый розыгрыш"),
        group,
      },
      {
        href: "/account/center#billing",
        label: message(lang, "Тариф и оплата"),
        group,
      },
    );
  return [...items, ...account];
}

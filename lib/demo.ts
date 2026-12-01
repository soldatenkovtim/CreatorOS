import type { AppState, Reward, Workspace } from "./contract";
export function demoState(): AppState {
  const now = Date.now(),
    day = 86400000,
    date = (offset: number) => new Date(now + offset).toISOString();
  const space: Workspace = {
    id: "preview",
    slug: "orbit-studio",
    name: "Orbit Studio",
    description:
      "Космическая станция для тех, кто любит игры, стримы и вечерние встречи в чате.",
    avatar: "",
    cover: "/art/orbital-pass.jpg",
    url: "",
    following: true,
  };
  function reward(
    id: string,
    title: string,
    kind: string,
    days: number,
    winners: number,
    participants: number,
  ): Reward {
    return {
      id,
      title,
      kind,
      winners,
      participants,
      workspaceId: space.id,
      slug: space.slug,
      community: space.name,
      description: "Розыгрыш для участников сообщества Orbit Studio.",
      starts: date(-day),
      ends: date(days * day),
      status: "published",
      followRequired: true,
      minAge: 0,
      awarded: 0,
      claimed: 0,
      joined: false,
      stock: winners,
    };
  }
  const rewards = [
    reward("orbital", "Орбитальный пропуск", "Цифровой пропуск", 2, 12, 128),
    reward("keys", "Ключи для кооператива", "Игровые ключи", 4, 8, 64),
    {
      ...reward("night", "Ночная смена", "Промокоды", 7, 5, 0),
      starts: date(day * 2),
    },
  ];
  const names = ["luna.wav", "neonfox", "astral_k", "mira.exe"];
  const events = names.map((user, i) => ({
    id: String(i),
    user,
    action: [
      "Участие в розыгрыше",
      "Подписка на сообщество",
      "Получение награды",
      "Участие в розыгрыше",
    ][i],
    detail: [
      "Орбитальный пропуск",
      "Orbit Studio",
      "Ключи для кооператива",
      "Орбитальный пропуск",
    ][i],
    created: date(-[3, 12, 26, 48][i] * 60000),
  }));
  return {
    user: null,
    workspace: space,
    publicSpace: space,
    communities: [space],
    rewards,
    inventory: [],
    events,
    viewerEvents: [],
    audience: names.map((name, i) => ({
      name,
      id: String(i),
      entries: i + 1,
      awards: i === 2 ? 1 : 0,
      joined: date(-12 * day),
      blocked: false,
      following: true,
    })),
    team: [],
    entrants: [],
  };
}

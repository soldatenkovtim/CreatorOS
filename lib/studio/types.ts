export const sections = ["about", "activities", "channel"] as const;
export type Section = (typeof sections)[number];
export type PageLayout = {
  theme: "backstage" | "paper" | "night";
  sections: Section[];
  indexable?: boolean;
};
export type PageContent = PageLayout & {
  name: string;
  description: string;
  url: string;
  avatar: string;
  cover: string;
};
export type StudioState = {
  draft: PageContent | null;
  revision: number;
  twitchName?: string;
  twitchLogin?: string;
};
export const defaultLayout: PageLayout = {
  theme: "backstage",
  sections: ["about", "activities", "channel"],
};

export type Kind = "poll" | "queue";
export type Phase =
  | "draft"
  | "scheduled"
  | "open"
  | "paused"
  | "closed"
  | "completed"
  | "cancelled";
export type EntryStatus =
  | "waiting"
  | "called"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "skipped"
  | "withdrawn"
  | "removed"
  | "voted"
  | "review";
export interface Config {
  duration: number; // seconds, 0 for manual
  options: string[];
  maxChoices: number;
  changeVote: boolean;
  showResults: boolean;
  batch: number;
  capacity: number;
  readySeconds: number;
  fields: string[];
  minAge: number;
  protect: boolean;
  purpose: string;
}
export interface Item {
  id: string;
  kind: Kind;
  title: string;
  status: Phase;
  community: string;
  created: string;
  starts: string | null;
  ends: string | null;
  count: number;
}
export interface Entry {
  id: string;
  name: string;
  status: EntryStatus;
  position: number;
  deadline: string | null;
  fields: Record<string, string>;
  choices: number[];
}
export interface Snapshot extends Item {
  slug?: string;
  avatar?: string;
  config: Config;
  canManage: boolean;
  verified: boolean;
  signedIn: boolean;
  me: Entry | null;
  entries: Entry[];
  totals: number[] | null;
  now: string;
  events: { type: string; created: string }[];
  chat: boolean;
}
export interface ConsoleData {
  announcement?: import("./announcements").Announcement | null;
  items: Item[];
  presets: {
    id: string;
    name: string;
    kind: Kind;
    config: Config;
    title: string;
  }[];
  legacy: {
    id: string;
    title: string;
    status: string;
    count: number;
    ends: string | null;
  }[];
  attention: { label: string; href: string }[];
  stream: null | {
    title: string;
    category: string;
    viewers: number;
    started: string;
  };
  connected: boolean;
  chat: boolean;
  canManage: boolean;
  demo: boolean;
}
export const defaults: Config = {
  duration: 0,
  options: [],
  maxChoices: 1,
  changeVote: false,
  showResults: true,
  batch: 1,
  capacity: 100,
  readySeconds: 0,
  fields: [],
  minAge: 0,
  protect: true,
  purpose: "",
};
export interface FeedItem {
  starts?: string | null;
  id: string;
  title: string;
  kind: string;
  status: string;
  community: string;
  slug: string;
  mine: string | null;
  followed: boolean;
}

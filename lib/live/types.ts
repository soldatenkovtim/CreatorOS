export type LiveSource = "public" | "chat" | "manual";
export type LiveMethod = "roulette" | "instant" | "manual";
export interface LiveSettings {
  source: LiveSource;
  method: LiveMethod;
  winners: number;
  duration: number;
  protect: "off" | "standard" | "strict";
  keyword: string;
  spinSeconds: number;
  confirmSeconds: number;
  autoReroll: boolean;
  excludePrevious: boolean;
  minAge: number;
  poolId: string;
  rewardLabel: string;
}
export const liveDefaults: LiveSettings = {
  source: "public",
  method: "roulette",
  winners: 1,
  duration: 60,
  protect: "standard",
  keyword: "!участвую",
  spinSeconds: 6,
  confirmSeconds: 0,
  autoReroll: false,
  excludePrevious: false,
  minAge: 0,
  poolId: "",
  rewardLabel: "",
};
export interface LiveEntry {
  id: string;
  name: string;
  status: "admitted" | "review" | "rejected";
  reason: string;
  created: string;
}
export interface LiveResult {
  id: string;
  entryId: string;
  name: string;
  slot: number;
  created: string;
  revealAt: string;
  expires: string | null;
  status: "pending" | "confirmed" | "replaced";
}
export interface LiveSummary {
  id: string;
  title: string;
  status: "open" | "closed" | "drawing" | "ended" | "cancelled";
  created: string;
  ends: string | null;
  settings: LiveSettings;
}
export interface LiveState extends LiveSummary {
  serverNow: string;
  workspace: { name: string; slug: string; avatar: string };
  counts: { total: number; admitted: number; review: number };
  entries: LiveEntry[];
  wheelEntries: LiveEntry[];
  results: LiveResult[];
  me: {
    authenticated: boolean;
    twitch: boolean;
    entryId: string | null;
    status: LiveEntry["status"] | null;
  };
  canManage: boolean;
  canReview: boolean;
}
export interface LiveWorkspace {
  sessions: LiveSummary[];
  presets: { id: string; name: string; settings: LiveSettings }[];
  last: LiveSettings | null;
}

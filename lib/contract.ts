export type Role = "creator" | "manager" | "moderator" | "admin" | "viewer";
export interface User {
  id: string;
  name: string;
  email: string | null;
  avatar: string;
  privateProfile: boolean;
  role: Role;
}
export interface Workspace {
  layout?: import("./studio/types").PageLayout | null;
  id: string;
  slug: string;
  name: string;
  description: string;
  avatar: string;
  cover: string;
  url: string;
  following: boolean;
}
export interface Reward {
  id: string;
  workspaceId: string;
  slug: string;
  community: string;
  title: string;
  description: string;
  kind: string;
  winners: number;
  starts: string;
  ends: string;
  status: "draft" | "published" | "ended" | "archived";
  followRequired: boolean;
  minAge: number;
  participants: number;
  awarded: number;
  claimed: number;
  joined: boolean;
  stock: number;
}
export interface EventItem {
  id: string;
  user: string;
  action: string;
  detail: string;
  created: string;
}
export interface Member {
  id: string;
  name: string;
  recentEntries?: number;
  entries: number;
  awards: number;
  joined: string;
  blocked: boolean;
  following: boolean;
}
export interface Award {
  manual?: boolean;
  id: string;
  title: string;
  kind: string;
  community: string;
  created: string;
  claimed: boolean;
}
export interface AppState {
  liveHistory?: {
    id: string;
    title: string;
    status: string;
    community: string;
    entered: string;
    winner: boolean;
  }[];
  user: User | null;
  workspace: Workspace | null;
  publicSpace: Workspace | null;
  communities: Workspace[];
  rewards: Reward[];
  inventory: Award[];
  events: EventItem[];
  viewerEvents?: EventItem[];
  audience: Member[];
  team: { name: string; role: Role }[];
  entrants: { rewardId: string; userId: string; name: string; won: boolean }[];
}

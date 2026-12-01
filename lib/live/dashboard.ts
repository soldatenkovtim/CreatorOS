import { database } from "../server/database";
import { identity, check } from "../server/model";
import { liveWorkspace } from "./engine";
import type { LiveWorkspace } from "./types";
import { listPools, type PoolSummary } from "./stock";
import { twitchChatStatus } from "../integrations/twitch-chat";
export interface LiveDashboard extends LiveWorkspace {
  pools: PoolSummary[];
  chat: { available: boolean; connected: boolean; canSend: boolean };
}
export const previewDashboard: LiveDashboard = {
  last: null,
  presets: [],
  sessions: [],
  pools: [],
  chat: { available: false, connected: false, canSend: false },
};
export async function dashboard(token?: string): Promise<LiveDashboard> {
  const db = await database(),
    user = await identity(db, token);
  check(user?.workspaceId, "Сначала создайте пространство автора", 403);
  const [summary, pools, chat] = await Promise.all([
    liveWorkspace(token),
    listPools(db, user.workspaceId),
    twitchChatStatus(user.workspaceId),
  ]);
  return { ...summary, pools, chat };
}

export const sectionPermissions = {
  overview: "platform.overview.read",
  users: "platform.users.read",
  workspaces: "platform.workspaces.read",
  analytics: "platform.analytics.read",
  growth: "platform.growth.read",
  finance: "platform.billing.read",
  support: "platform.support.manage",
  trust: "platform.trust.review",
  audit: "platform.audit.read",
  flags: "platform.flags.manage",
  health: "platform.health.read",
  staff: "platform.staff.manage",
} as const;
export type Permission =
  | (typeof sectionPermissions)[keyof typeof sectionPermissions]
  | "platform.users.manage";
export const permissions: Record<string, readonly Permission[]> = {
  owner: [...Object.values(sectionPermissions), "platform.users.manage"],
  administrator: [
    "platform.overview.read",
    "platform.users.read",
    "platform.users.manage",
    "platform.workspaces.read",
    "platform.support.manage",
    "platform.health.read",
    "platform.audit.read",
  ],
  support: ["platform.support.manage"],
  trust: ["platform.trust.review"],
  analyst: ["platform.analytics.read"],
  finance: ["platform.billing.read"],
  growth: ["platform.growth.read"],
};

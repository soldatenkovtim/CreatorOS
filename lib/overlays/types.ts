import { z } from "zod";
import type { LiveEntry, LiveResult } from "../live/types";
export const themes = [
  "signature",
  "minimal",
  "broadcast",
  "arcade",
  "editorial",
] as const;
export const kinds = ["auto", "poll", "queue", "roulette", "giveaway"] as const;
export const configSchema = z
  .object({
    theme: z.enum(themes),
    kind: z.enum(kinds),
    activity: z.union([z.literal(""), z.uuid()]),
    format: z.enum(["1920x1080", "1280x720", "1080x1920", "800x600"]),
    position: z.enum(["top", "center", "bottom"]),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    scale: z.number().int().min(65).max(130),
    opacity: z.number().int().min(0).max(100),
    padding: z.number().int().min(0).max(64),
    timer: z.boolean(),
    brand: z.boolean(),
    wheel: z.enum(["wheel", "strip"]),
    font: z.enum(["sans", "mono", "serif"]),
    motion: z.enum(["0", "200", "500"]),
    clock: z.enum(["mmss", "seconds"]),
  })
  .strict();
export type Config = z.infer<typeof configSchema>;
export const defaults: Config = {
  theme: "signature",
  kind: "auto",
  activity: "",
  format: "1920x1080",
  position: "bottom",
  accent: "#AB6BFF",
  scale: 100,
  opacity: 92,
  padding: 24,
  timer: true,
  brand: true,
  wheel: "wheel",
  font: "sans",
  motion: "200",
  clock: "mmss",
};
export interface Binding {
  id: string;
  kind: Exclude<Config["kind"], "auto">;
  title: string;
}
export interface Source {
  id: string;
  title: string;
  config: Config;
  revision: number;
  token: string;
}
export interface Shot {
  kind: Binding["kind"];
  title: string;
  community: string;
  status: string;
  ends: string | null;
  count: number;
  options: { label: string; votes: number | null }[];
  names: string[];
  wheel: LiveEntry[];
  results: LiveResult[];
  avatar: string | null;
}
export interface PublicFrame {
  config: Config;
  shot: Shot | null;
  now: number;
}

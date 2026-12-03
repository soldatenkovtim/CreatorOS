"use server";
import { cookies } from "next/headers";
import { ServiceError } from "@/lib/server/model";
import { publish, revoke } from "@/lib/overlays/service";
import type { Config, Source } from "@/lib/overlays/types";
type Result =
  | { ok: true; source?: Source }
  | { ok: false; error: "changed" | "unavailable" };
export async function saveSource(input: {
  id?: string;
  title: string;
  config: Config;
  revision: number;
}): Promise<Result> {
  try {
    return {
      ok: true,
      source: await publish((await cookies()).get("bs_session")?.value, input),
    };
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof ServiceError && e.status === 409
          ? "changed"
          : "unavailable",
    };
  }
}
export async function removeSource(
  id: string,
  revision: number,
): Promise<Result> {
  try {
    await revoke((await cookies()).get("bs_session")?.value, id, revision);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof ServiceError && e.status === 409
          ? "changed"
          : "unavailable",
    };
  }
}

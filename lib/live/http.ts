import { requestLanguage } from "../i18n/request";
import { message } from "../i18n/messages";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ServiceError } from "../server/model";
export async function json(value: unknown, status = 200) {
  if (
    value &&
    typeof value === "object" &&
    "error" in value &&
    typeof value.error === "string"
  )
    value = { ...value, error: message(await requestLanguage(), value.error) };
  return NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function failure(e: unknown) {
  if (e instanceof ServiceError) return json({ error: e.message }, e.status);
  if (e instanceof ZodError)
    return json(
      {
        error:
          "Проверьте параметры: " +
          e.issues
            .map((i) => i.path.join("."))
            .filter(Boolean)
            .join(", "),
      },
      400,
    );
  console.error("Live request failed", e instanceof Error ? e.name : "unknown");
  return json({ error: "Запрос не выполнен. Попробуйте ещё раз." }, 500);
}

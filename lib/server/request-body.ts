import type { NextRequest } from "next/server";
import { ServiceError } from "./model";
export async function readBody(req: NextRequest) {
  const max = 160_000;
  if (!req.body || Number(req.headers.get("content-length")) > max)
    throw new ServiceError(413, "Превышен размер запроса");
  const reader = req.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new ServiceError(413, "Превышен размер запроса");
    }
    chunks.push(part.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ServiceError(400, "Некорректный JSON");
  }
}

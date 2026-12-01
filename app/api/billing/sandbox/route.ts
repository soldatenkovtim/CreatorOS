import { NextRequest } from "next/server";
import { receivePayment } from "@/lib/business/billing";
import { database } from "@/lib/server/database";
import { ServiceError } from "@/lib/server/model";
import { ZodError } from "zod";
export async function POST(req: NextRequest) {
  const stream = req.body?.getReader();
  if (!stream) return new Response(null, { status: 400 });
  const bytes: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await stream.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > 4096) {
      await stream.cancel();
      return new Response(null, { status: 413 });
    }
    bytes.push(part.value);
  }
  try {
    await (
      await database()
    ).transaction((tx) =>
      receivePayment(
        tx,
        Buffer.concat(bytes).toString("utf8"),
        req.headers.get("x-backstage-time") || "",
        req.headers.get("x-backstage-signature") || "",
      ),
    );
    return new Response(null, { status: 204 });
  } catch (e) {
    if (
      e instanceof ServiceError ||
      e instanceof SyntaxError ||
      e instanceof ZodError
    )
      return new Response(null, {
        status: e instanceof ServiceError ? e.status : 400,
      });
    throw e;
  }
}

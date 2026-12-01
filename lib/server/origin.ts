import type { NextRequest } from "next/server";

/** In standalone Next.js the internal hostname can differ from the browser Host. */
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  if (origin === req.nextUrl.origin) return true;
  try {
    const url = new URL(origin);
    return (
      url.origin === origin &&
      url.protocol === req.nextUrl.protocol &&
      url.host === req.headers.get("host")
    );
  } catch {
    return false;
  }
}

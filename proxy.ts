import { NextResponse, type NextRequest } from "next/server";

// The root layout and the public page must agree even on a crawler's first request.
export function proxy(request: NextRequest) {
  const language = request.nextUrl.pathname.split("/")[1];
  const headers = new Headers(request.headers);
  headers.set("x-backstage-public-language", language);
  return NextResponse.next({ request: { headers } });
}
export const config = {
  matcher: ["/:language(ru|en|es|fr|de|pt)/:path*"],
};

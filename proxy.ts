import { NextResponse, type NextRequest } from "next/server";
import { baseContentSecurityPolicy } from "./security-policy.mjs";

export function proxy(request: NextRequest) {
  if (process.env.PTC_CSP_COMPILED !== "enforce") return NextResponse.next();
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const policy = `${baseContentSecurityPolicy}; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; script-src-attr 'none'`;
  const forwarded = new Headers(request.headers);
  forwarded.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: forwarded } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Keep in sync with nonDocumentPaths in next.config.mjs.
export const config = {
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|icon(?:/|$)|opengraph-image(?:/|$)|.*\\.[^/]+$).*)"],
};

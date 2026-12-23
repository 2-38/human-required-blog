import { type NextRequest, NextResponse } from "next/server";

const LEGACY_HOST = "human-required-blog.ninomiya.run";
const CANONICAL_HOST = "human-required-blog.2-38.com";
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;

export function proxy(request: NextRequest) {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",", 1)[0]?.trim();
  const hostname = (forwardedHost || request.headers.get("host") || request.nextUrl.hostname)
    .split(":", 1)[0]
    .toLowerCase();

  if (hostname !== LEGACY_HOST) return NextResponse.next();

  const safePathname = `/${request.nextUrl.pathname.replace(/^[/\\]+/, "")}`;
  const destination = new URL(CANONICAL_ORIGIN);
  destination.pathname = safePathname;
  destination.search = request.nextUrl.search;
  return NextResponse.redirect(destination, 308);
}

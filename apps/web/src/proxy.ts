import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  type NextFetchEvent,
  type NextRequest,
  NextResponse,
} from "next/server";

import {
  getRootDomain,
  getStorefrontPath,
  getStorePathFromPathname,
  getStoreSegment,
  getStoreSlugFromHost,
} from "@/lib/tenancy";

const clerk = clerkMiddleware();

const publicImagePrefix = "/images/";

const staticFilePattern =
  /\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)$/;

function rewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;

  const host = request.headers.get("host") ?? "";
  const rootDomain = getRootDomain();
  const slug = getStoreSlugFromHost(host, rootDomain);
  if (slug) {
    if (pathname.startsWith(publicImagePrefix)) return NextResponse.next();
    const segment = getStoreSegment(slug, host, rootDomain);
    if (pathname === "/favicon.ico") {
      return rewrite(request, getStorefrontPath(segment, "/meta/icon"));
    }
    return rewrite(request, getStorefrontPath(segment, pathname));
  }

  if (pathname === "/favicon.ico") return NextResponse.next();

  const storePath = getStorePathFromPathname(pathname);
  if (storePath) {
    return rewrite(
      request,
      getStorefrontPath(
        getStoreSegment(storePath.slug, host, rootDomain),
        storePath.pathname,
      ),
    );
  }

  if (staticFilePattern.test(pathname)) return NextResponse.next();

  return clerk(request, event);
}

export const config = {
  matcher: ["/((?!_next/|_vercel/).*)"],
};

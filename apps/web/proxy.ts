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
  getStoreSlugFromHost,
} from "@/lib/tenancy";

const clerk = clerkMiddleware();

const staticFilePattern =
  /\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)$/;

function rewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  if (pathname === "/favicon.ico") return NextResponse.next();

  const slug = getStoreSlugFromHost(
    request.headers.get("host") ?? "",
    getRootDomain(),
  );
  const storePath = getStorePathFromPathname(pathname);
  if (slug) {
    const storePathname =
      storePath?.slug === slug ? storePath.pathname : pathname;
    return rewrite(request, getStorefrontPath(slug, storePathname));
  }

  if (storePath) {
    return rewrite(
      request,
      getStorefrontPath(storePath.slug, storePath.pathname),
    );
  }

  if (staticFilePattern.test(pathname)) return NextResponse.next();

  return clerk(request, event);
}

export const config = {
  matcher: ["/((?!_next/|_vercel/).*)"],
};

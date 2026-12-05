import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  type NextFetchEvent,
  type NextRequest,
  NextResponse,
} from "next/server";

import {
  getDeploymentHostnames,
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
    getDeploymentHostnames(),
  );
  if (slug) return rewrite(request, getStorefrontPath(slug, pathname));

  const storePath = getStorePathFromPathname(pathname);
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
  matcher: ["/((?!_next/).*)"],
};

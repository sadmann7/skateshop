import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  type NextFetchEvent,
  type NextRequest,
  NextResponse,
} from "next/server";

import { getStoreSlugForDomain } from "@/lib/domain-routes";
import { resolveStoreRoute, withoutTenantHeaders } from "@/lib/store-routing";
import { getDeploymentHostnames, getRootDomain } from "@/lib/tenancy";

const clerk = clerkMiddleware((_auth, request) => {
  const headers = withoutTenantHeaders(request.headers);
  return headers ? NextResponse.next({ request: { headers } }) : undefined;
});

export default async function proxy(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const route = await resolveStoreRoute({
    host: request.headers.get("host") ?? "",
    pathname: request.nextUrl.pathname,
    rootDomain: getRootDomain(),
    deploymentHostnames: getDeploymentHostnames(),
    getStoreSlugForDomain,
  });

  if (route.type === "platform") return clerk(request, event);
  if (route.type === "not-found") {
    return new NextResponse("Not found", { status: 404 });
  }

  const headers = withoutTenantHeaders(request.headers);
  const init = headers ? { request: { headers } } : undefined;
  if (route.type === "static") return NextResponse.next(init);

  const url = request.nextUrl.clone();
  url.pathname = route.pathname;
  return NextResponse.rewrite(url, init);
}

export const config = {
  matcher: ["/((?!_next/|_vercel/).*)"],
};

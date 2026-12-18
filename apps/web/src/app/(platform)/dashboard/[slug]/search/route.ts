import { auth } from "@clerk/nextjs/server";
import { searchOwnerStore } from "@skateshop/db/search";

import { getDb } from "@/lib/db";
import { findStoreAccess } from "@/lib/store-access";

const maxQueryLength = 100;

export async function GET(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/search">,
) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });

  const { slug } = await params;
  const store = await findStoreAccess(slug, "orders");
  const db = await getDb();
  if (!store) return new Response(null, { status: 404 });

  const query = (new URL(request.url).searchParams.get("q") ?? "").slice(
    0,
    maxQueryLength,
  );
  const results = await searchOwnerStore(db, store.id, {
    query,
    locale: store.defaultLocale,
  });

  return Response.json(results, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

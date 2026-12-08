import { auth } from "@clerk/nextjs/server";
import { getOwnerStore } from "@skateshop/db/dashboard";
import { searchOwnerStore } from "@skateshop/db/search";

import { getDb } from "@/lib/db";

const maxQueryLength = 100;

export async function GET(
  request: Request,
  { params }: RouteContext<"/dashboard/[slug]/search">,
) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });

  const { slug } = await params;
  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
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

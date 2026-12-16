"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

// Links made before settings split into pages point at a section of one page.
const pageForHash: Record<string, string> = {
  "#policies": "checkout",
};

export function LegacySettingsHash() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();

  useEffect(() => {
    const page = pageForHash[window.location.hash];
    if (page) {
      router.replace(
        `/dashboard/${slug}/settings/${page}${window.location.hash}`,
      );
    }
  }, [router, slug]);

  return null;
}
